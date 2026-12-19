// The club ID card on its lanyard, as a live 3D object lying on the paper. The card is a thin
// slab of white PVC with the print under a glossy laminate, so a leaning card catches the light
// and a flat one shows its print. The lanyard is satin tape.
//
// Both move like things on a desk. The card is a flat body with speed and spin: held by a corner
// it swings round behind the hand, and thrown it slides on and slows to a stop. The strap is a
// chain of points with a little momentum and a lot of drag, stiff enough to bend in wide loops.
// Once everything has gone still it stops drawing.
//
// The card can go anywhere on the sheet, but a canvas the size of the sheet would be far too big
// to draw. So the canvas is a box that travels with the card and strap (see view-box.ts). The world is
// the whole sheet: one world unit is one CSS px of the sheet at the size the page
// opened at, the origin is the sheet's top-left corner, x runs right, y up (so the sheet lies at
// negative y), z towards the viewer, and the paper is z = 0. The camera looks almost straight
// down at that box.

import * as THREE from 'three';
import { Spring } from '../canvas/spring';
import { createDeskObject } from './desk-object';
import { buildClip, cardStudio } from './id-card/parts';
import { createStrap } from './id-card/strap';
import { createViewBox } from './view-box';
import { createDrag, hoverLean, land, stepSprings } from './drag';
import { bounceOffEdges, capSpeed, mugCircles, sheetArea, within } from './glide';
import { onSheetResize, roundedOutline, roundedRect, shadowMesh, sheetReady, sun as sunDirection, sunShadow, TurningShadow, wrap, type SheetView } from './desk';
import { loadImage } from '../shared/images';
import { readLength, readNumber, readValue, type Shadow } from '../shared/tokens';
import { impact, mugSolid, pushBoxOffCircle, pushCircleOffCircle } from '../canvas/physics';
import { SHEET_PRESS_ORDER } from '../../config/canvas';
import {
  ID_CARD_ANTIALIAS_BELOW,
  ID_CARD_ASPECT,
  ID_CARD_BOUNCE,
  ID_CARD_CORNER,
  ID_CARD_DRAG_SMOOTHING,
  ID_CARD_EDGE_BOUNCE,
  ID_CARD_MUG_BOUNCE,
  ID_CARD_MUG_SPIN,
  ID_CARD_EDGE_ROUGHNESS,
  ID_CARD_CAMERA_DEPTH,
  ID_CARD_FOV,
  ID_CARD_FRICTION,
  ID_CARD_HELD_SPIN_SMOOTHING,
  ID_CARD_HELD_STILL,
  ID_CARD_HELD_TURN,
  ID_CARD_MAX_BUFFER_PIXELS,
  ID_CARD_MAX_PIXEL_RATIO,
  ID_CARD_MAX_PIXEL_RATIO_TOUCH,
  ID_CARD_MAX_SPEED,
  ID_CARD_MAX_SPIN,
  ID_CARD_MAX_STEPS_PER_FRAME,
  ID_CARD_PAN_QUIET,
  ID_CARD_ROUGHNESS,
  ID_CARD_SLEEP_AFTER,
  ID_CARD_SLEEP_LIMIT,
  ID_CARD_SLEEP_SPEED,
  ID_CARD_SLOT,
  ID_CARD_SPIN_FRICTION,
  ID_CARD_STEPS_PER_SECOND,
  ID_CARD_LIGHT,
  ID_CARD_THROW_SPIN,
  ID_CARD_VIEW_BLOCK,
  ID_CARD_VIEW_SPARE,
  LANYARD_GRIP,
  LANYARD_ITERATIONS,
  LANYARD_KEEP,
  LANYARD_LENGTH,
  LANYARD_MAX_TURN,
  LANYARD_POINTS,
  LANYARD_RESETTLE_STEPS,
  LANYARD_SETTLE_STEPS,
  LANYARD_SLACK,
  LANYARD_SPREAD,
  LANYARD_SPREAD_STRENGTH,
  LANYARD_SPRING_BACK,
} from '../../config/id-card';

interface Options {
  /** The card front exported from Figma. */
  front: string;
  /** One repeat of the strap's print, with the strap running left to right. */
  strap: string;
  /** The sheet the card lies on and how it's panned. */
  view: SheetView;
  /** Where the card's middle starts, in rem from the sheet's top-left corner. */
  place: { x: number; y: number };
  /** How far the card starts turned, in degrees, anticlockwise as seen on screen. Its strap turns with it. */
  angle?: number;
}

const rad = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;

export async function mountIdCard(canvas: HTMLCanvasElement, options: Options) {
  const { view } = options;
  // A sheet with no size yet, hidden or not laid out, would squeeze the whole strap into one
  // corner, so the build waits until it has one.
  await sheetReady(view);
  const [frontImage, strapImage] = await Promise.all([
    loadImage(options.front).catch(() => null),
    loadImage(options.strap).catch(() => null),
  ]);
  // The card takes its shape from the Figma export.
  const aspect = frontImage ? frontImage.naturalHeight / frontImage.naturalWidth : ID_CARD_ASPECT;

  const cardW = readLength('--id-card-width');
  const cardH = cardW * aspect;
  const thick = readLength('--id-card-thickness');
  const ribbonW = readLength('--lanyard-width');
  const corner = cardW * ID_CARD_CORNER;
  const liftHeight = readLength('--lift-height');
  const liftScale = readNumber('--card-lift-scale') || 1;

  // The renderer, the frame loop, the pixel ratio, the adaptive resolution and a lost graphics
  // context are the host's. The functions it calls are declared below.
  const obj = createDeskObject({
    canvas,
    view,
    name: 'id-card',
    place: options.place,
    antialiasBelow: ID_CARD_ANTIALIAS_BELOW,
    maxRatio: ID_CARD_MAX_PIXEL_RATIO,
    maxRatioTouch: ID_CARD_MAX_PIXEL_RATIO_TOUCH,
    maxBufferPixels: ID_CARD_MAX_BUFFER_PIXELS,
    panQuiet: ID_CARD_PAN_QUIET,
    fit: (_ratio, { settled, force }) => box.frame(settled, force),
    step: (dt, now) => advance(dt, now),
    draw,
    restore: () => restoreStudios(),
    atStart: () => atStart(),
    onPan: () => {
      if (grab) {
        // A wheel pan slides the sheet from under a carried card, so it's moved back under the pointer.
        drag.follow();
        wake();
      } else if (hover) {
        // The sheet moved away from under the pointer, so the card stops leaning towards it.
        hover = null;
        wake();
      }
    },
  });
  const { renderer, wake } = obj;
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  // One generator for both reflection maps, released once the second is made.
  const pmrem = new THREE.PMREMGenerator(renderer);
  let studio = cardStudio(pmrem);
  scene.environment = studio.texture;
  const camera = new THREE.PerspectiveCamera(ID_CARD_FOV, 1, 1, 10);

  // Direct light. In three.js a light of strength π lights a surface facing it to exactly its own
  // colour, so these two add up to about π on the flat card: the print shows the colours it was
  // designed in. The sun comes from above and a little left, the direction the lifted prints'
  // shadow implies. It's a direction, so it never needs to follow the card. Nothing casts a live
  // shadow: every shadow here is drawn once into a texture, which costs no extra pass per frame.
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI * ID_CARD_LIGHT.ambient));
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI * ID_CARD_LIGHT.sun);
  const light = sunDirection();
  sun.position.set(light.x, light.y, light.z);
  scene.add(sun);

  // The canvas is a box on the sheet round the card and strap, so panning moves it with the paper
  // as a finished picture and draws nothing. A resting card and loop needs a box far smaller than
  // the screen. Everything is built at the card's size when the page opened, and the box scales it
  // by k after a font size change.
  let cardRoom = 0;
  let strapRoom = 0;
  const box = createViewBox({
    canvas,
    view,
    obj,
    camera,
    fov: ID_CARD_FOV,
    depth: ID_CARD_CAMERA_DEPTH,
    block: ID_CARD_VIEW_BLOCK,
    spare: ID_CARD_VIEW_SPARE,
    token: '--id-card-width',
    size: cardW,
    content: () => {
      let x0 = shown.x - cardRoom;
      let x1 = shown.x + cardRoom;
      let y0 = shown.y - cardRoom;
      let y1 = shown.y + cardRoom;
      for (let i = 0; i < n; i++) {
        x0 = Math.min(x0, shownX[i] - strapRoom);
        x1 = Math.max(x1, shownX[i] + strapRoom);
        y0 = Math.min(y0, shownY[i] - strapRoom);
        y1 = Math.max(y1, shownY[i] + strapRoom);
      }
      return [x0, x1, y0, y1];
    },
  });

  // The card. The body is a rounded slab with a hairline bevel and the slot punched through it,
  // in plain white PVC. The print sits on its own flat face just above it, so it never smears
  // round the edge.
  const outline = roundedRect(new THREE.Shape(), cardW, cardH, corner) as THREE.Shape;
  const slotW = cardW * ID_CARD_SLOT.width;
  const slotH = cardW * ID_CARD_SLOT.height;
  const slotY = cardH / 2 - cardW * ID_CARD_SLOT.fromTop;
  outline.holes.push(roundedRect(new THREE.Path(), slotW, slotH, slotH / 2, 0, slotY));
  const bevel = Math.min(0.6, thick * 0.25);
  const bodyGeometry = new THREE.ExtrudeGeometry(outline, {
    depth: thick - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: 24,
  });
  bodyGeometry.translate(0, 0, bevel - thick / 2);

  const faceGeometry = new THREE.ShapeGeometry(outline, 24);
  {
    const pos = faceGeometry.attributes.position;
    const uv = faceGeometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + cardW / 2) / cardW, (pos.getY(i) + cardH / 2) / cardH);
    uv.needsUpdate = true;
  }

  const imageTexture = (img: HTMLImageElement) => {
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
    return t;
  };
  const pvc = new THREE.Color(readValue('--id-card-edge'));
  // Printed PVC under a glossy laminate, which is all the light sees. One smooth layer, not a
  // satin print under a separate clear coat: it looks the same from above and costs half the
  // shading. The card never turns over, so its underside is the body's plain white plastic.
  const plastic = (map: THREE.Texture | null) =>
    new THREE.MeshStandardMaterial({ color: map ? 0xffffff : pvc, map, roughness: ID_CARD_ROUGHNESS });
  const frontMaterial = plastic(frontImage ? imageTexture(frontImage) : null);
  // The cut edge is the PVC core: white, a little less glossy than the faces.
  const edgeMaterial = new THREE.MeshStandardMaterial({ color: pvc, roughness: ID_CARD_EDGE_ROUGHNESS });

  const bodyMesh = new THREE.Mesh(bodyGeometry, edgeMaterial);
  const frontMesh = new THREE.Mesh(faceGeometry, frontMaterial);
  frontMesh.position.z = thick / 2 + 0.02;

  // The clip (see id-card/parts.ts) is polished nickel, with its own brighter room to reflect.
  const metal = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--id-card-metal')),
    metalness: 1,
    roughness: 0.25,
  });
  let metalStudio = cardStudio(pmrem, true);
  metal.envMap = metalStudio.texture;
  pmrem.dispose();
  const { clip, ringR, ringTube, crimpW, crimpH, crimpDepth, crimpY } = buildClip(metal, { slotW, slotY, slotH, cardW, ribbonW, thick });

  // Group order: position and turn on the paper, then the lean, then the card itself. The lean
  // pivots on the card's middle.
  const cardRoot = new THREE.Group();
  const cardLean = new THREE.Group();
  cardLean.add(bodyMesh, frontMesh, clip);
  cardRoot.add(cardLean);
  scene.add(cardRoot);

  // Shadows drawn once, both the sheet's one shadow: for the card's thickness at rest, and for the
  // lift height the prints use, which fades in as the card rises.
  const shadowZ = 2;
  // The card turns, so its shadows on the paper keep their fall towards the bottom right by
  // moving each layer along the sun rather than turning with the card.
  const turningShadow = (layers: Shadow[]) => {
    const shadow = new TurningShadow(cardW, cardH, layers, roundedOutline(cardW, cardH, corner));
    // Above the strap, so a lifted card shades the strap under it as well as the paper.
    shadow.renderOrder = 1;
    scene.add(...shadow.meshes);
    return shadow;
  };
  const contactShadow = turningShadow([sunShadow(thick)]);
  const liftedShadow = turningShadow([sunShadow(liftHeight)]);
  // The clip's shadow, the same one round the crimp and ring: they stand only a hair off the card.
  const clipTop = crimpY + crimpH / 2;
  const clipBottom = slotY - ringR;
  const clipShadow = shadowMesh(crimpW, clipTop - clipBottom, [sunShadow(crimpDepth)], roundedOutline(crimpW, clipTop - clipBottom, crimpH * 0.3));
  clipShadow.renderOrder = 1;
  const clipMiddle = (clipTop + clipBottom) / 2;
  // It falls on the card, so it rides with it.
  clipShadow.position.set(0, clipMiddle, thick / 2 + 0.06);
  cardLean.add(clipShadow);

  // Where the card sits. x, y and angle are on the paper, lift is height above it.
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  // vx and vy are its speed in px a second, spin its turn in radians a second.
  const card = { x: options.place.x * rem, y: -options.place.y * rem, angle: rad(options.angle ?? -6), vx: 0, vy: 0, spin: 0 };
  const lift = new Spring(0);
  const scale = new Spring(1);
  const leanX = new Spring(0);
  const leanY = new Spring(0);
  // The card lies on top of the strap where they cross.
  const restZ = shadowZ + 0.6 + thick / 2;

  // The crimp stands out past the card's top, so it counts as part of the card here.
  const fitH = 2 * Math.max(cardH / 2, crimpY + crimpH / 2 + ringTube);
  /** The card's turned half size, clip included, for keeping it on the sheet. */
  const halfExtent = () => {
    const c = Math.abs(Math.cos(card.angle));
    const s = Math.abs(Math.sin(card.angle));
    const half = Math.max(scale.value, 1) / 2;
    return { fx: (c * cardW + s * fitH) * half, fy: (s * cardW + c * fitH) * half };
  };
  /** Put the card's middle at (x, y), or as near as it can go with all of it on the sheet. */
  const fitCard = (x: number, y: number) => {
    const { fx, fy } = halfExtent();
    card.x = within(x, fx, box.sheetW - fx);
    card.y = within(y, -box.sheetH + fy, -fy);
  };
  fitCard(card.x, card.y);

  const mug = mugCircles(rem);
  /**
   * Push the card out of the mug, wherever it's being worked out or drawn (`at`). The mug is
   * taller than a lifted card, so even a card in the hand stops against its side. With `bounce`,
   * the card's speed into the mug turns round, and a hit off its middle sets it turning.
   */
  const pushCardOffMug = (at: { x: number; y: number; angle: number }, bounce: boolean) => {
    if (!mugSolid()) return;
    const grown = Math.max(scale.value, 1);
    for (const m of mug) {
      const box = { x: at.x, y: at.y, hw: (cardW / 2) * grown, hh: (fitH / 2) * grown, radius: corner, angle: at.angle };
      const p = pushBoxOffCircle(box, m);
      if (!p) continue;
      at.x += p.nx * p.depth;
      at.y += p.ny * p.depth;
      const into = card.vx * p.nx + card.vy * p.ny;
      if (!bounce || into >= 0) continue;
      const j = -(1 + ID_CARD_MUG_BOUNCE) * into;
      card.vx += j * p.nx;
      card.vy += j * p.ny;
      // Where it touched, from the card's middle: the point of the mug nearest the card, which is
      // out from the mug's middle the way the card is pushed.
      const tx = m.x + p.nx * m.r;
      const ty = m.y + p.ny * m.r;
      const rx = tx - at.x;
      const ry = ty - at.y;
      const inertia = (cardW * cardW + fitH * fitH) / 12;
      card.spin += ((rx * p.ny - ry * p.nx) * j * ID_CARD_MUG_SPIN) / inertia;
      // Back in sheet rem, y down, for the mug: where it touched and how fast it came in.
      impact(view.sheet, tx / rem, -ty / rem, -into / rem);
    }
  };

  /** A point on the card, from card coordinates to the paper. */
  const toWorld = (lx: number, ly: number, at: { x: number; y: number; angle: number } = card) => {
    const c = Math.cos(at.angle);
    const s = Math.sin(at.angle);
    return { x: at.x + lx * c - ly * s, y: at.y + lx * s + ly * c };
  };
  const toCard = (wx: number, wy: number, at: { x: number; y: number; angle: number } = card) => {
    const c = Math.cos(-at.angle);
    const s = Math.sin(-at.angle);
    const dx = wx - at.x;
    const dy = wy - at.y;
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  };

  // The strap. Both ends are sewn into the crimp, one over the other, and the rest lies in a
  // loose loop beside the card.
  const n = LANYARD_POINTS;
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const ox = new Float32Array(n);
  const oy = new Float32Array(n);
  const endOffset = ribbonW * 0.06;
  const endTop = crimpY + crimpH / 2;
  const totalLength = cardH * LANYARD_LENGTH;
  const segment = totalLength / (n - 1);
  // Room the canvas leaves round the card's middle: its turned corners and clip at the lifted size,
  // plus the further of its two shadows. And round each point of strap: its width.
  cardRoom = (Math.hypot(cardW, fitH) / 2 + Math.max(contactShadow.reach, liftedShadow.reach)) * Math.max(liftScale, 1);
  strapRoom = ribbonW;

  /**
   * The shape the strap is dropped in: out of the crimp, up and round to the left in a wide loop,
   * crossing itself once on the way back the way a put-down lanyard does. Given in card heights
   * from the crimp, with the card's up as up. It's scaled until it's exactly the strap's length.
   */
  const dropShape: [number, number][] = [
    [-0.02, 0.12],
    [-0.12, 0.42],
    [-0.42, 0.66],
    [-0.9, 0.7],
    [-1.35, 0.5],
    [-1.55, 0.12],
    [-1.4, -0.24],
    [-1.0, -0.36],
    [-0.62, -0.18],
    [-0.42, 0.18],
    [-0.18, 0.46],
    [0.1, 0.5],
    [0.2, 0.28],
    [0.02, 0.12],
  ];
  {
    const a = toWorld(-endOffset, endTop);
    const b = toWorld(endOffset, endTop);
    const pathAt = (k: number) => {
      const points = [new THREE.Vector3(a.x, a.y, 0)];
      for (const [sx, sy] of dropShape) {
        const w = toWorld(sx * cardH * k, endTop + sy * cardH * k);
        points.push(new THREE.Vector3(w.x, w.y, 0));
      }
      points.push(new THREE.Vector3(b.x, b.y, 0));
      return new THREE.CatmullRomCurve3(points, false, 'centripetal');
    };
    // Grow or shrink the shape until its length matches the strap's.
    let lo = 0.2;
    let hi = 4;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (pathAt(mid).getLength() < totalLength) lo = mid;
      else hi = mid;
    }
    const path = pathAt((lo + hi) / 2);
    for (let i = 0; i < n; i++) {
      const p = path.getPointAt(i / (n - 1));
      px[i] = p.x;
      py[i] = p.y;
    }
  }
  ox.set(px);
  oy.set(py);

  /** Keep a point of strap on the sheet, so it's never cut off at its edge. */
  const keepOnSheet = (i: number) => {
    const m = ribbonW * 0.6;
    px[i] = within(px[i], m, box.sheetW - m);
    py[i] = within(py[i], -box.sheetH + m, -m);
  };

  /**
   * Keep a point of strap out of the mug. Its last position moves with it, so the push doesn't
   * turn into speed and set the strap trembling against the mug.
   */
  const keepOffMug = (i: number) => {
    for (const m of mug) {
      const p = pushCircleOffCircle(px[i], py[i], ribbonW / 2, m);
      if (!p) continue;
      px[i] += p.nx * p.depth;
      py[i] += p.ny * p.depth;
      ox[i] += p.nx * p.depth;
      oy[i] += p.ny * p.depth;
    }
  };

  // The first two points of each strand are fixed to the crimp, so both leave it straight up the
  // card, the way they're sewn in.
  const pins: [number, number, number][] = [
    [0, -endOffset, endTop],
    [1, -endOffset, endTop + segment],
    [n - 2, endOffset, endTop + segment],
    [n - 1, endOffset, endTop],
  ];
  const pinEnds = () => {
    for (const [i, lx, ly] of pins) {
      const w = toWorld(lx, ly);
      px[i] = ox[i] = w.x;
      py[i] = oy[i] = w.y;
    }
  };
  pinEnds();

  // The physics steps 60 times a second, but a 120 Hz screen draws twice as often. What's drawn is
  // the card and strap part way from where they were before the last step to where they are now,
  // so they move on every frame instead of in 60 Hz jumps. That trails by up to a step, so a card
  // in the hand is drawn under the pointer instead, where any lag would show.
  const before = { x: card.x, y: card.y, angle: card.angle };
  const beforeX = Float32Array.from(px);
  const beforeY = Float32Array.from(py);
  const shown = { ...before };
  const shownX = Float32Array.from(px);
  const shownY = Float32Array.from(py);
  /** Remember the card and strap as they are, before a step moves them. */
  const remember = () => {
    before.x = card.x;
    before.y = card.y;
    before.angle = card.angle;
    beforeX.set(px);
    beforeY.set(py);
  };
  /** Work out what to draw, `t` of the way from before the last step to now. */
  const blend = (t: number) => {
    shown.x = before.x + (card.x - before.x) * t;
    shown.y = before.y + (card.y - before.y) * t;
    shown.angle = before.angle + wrap(card.angle - before.angle) * t;
    if (grab?.kind === 'card') {
      // The point it was picked up by goes where the pointer is now, kept on the sheet.
      const c = Math.cos(shown.angle);
      const s = Math.sin(shown.angle);
      const lx = grab.dx * scale.value;
      const ly = grab.dy * scale.value;
      const { fx, fy } = halfExtent();
      shown.x = within(drag.pointer.x - (lx * c - ly * s), fx, box.sheetW - fx);
      shown.y = within(drag.pointer.y - (lx * s + ly * c), -box.sheetH + fy, -fy);
      // Drawn under the pointer, it still can't go into the mug.
      pushCardOffMug(shown, false);
    }
    for (let i = 2; i < n - 2; i++) {
      shownX[i] = beforeX[i] + (px[i] - beforeX[i]) * t;
      shownY[i] = beforeY[i] + (py[i] - beforeY[i]) * t;
    }
    // The sewn ends follow the card as it's drawn, so the strap never comes away from the crimp.
    for (const [i, lx, ly] of pins) {
      const w = toWorld(lx, ly, shown);
      shownX[i] = w.x;
      shownY[i] = w.y;
    }
  };

  const strap = createStrap(scene, { n, ribbonW, strapImage, texture: imageTexture });
  const { samples, perSegment, sampleX, sampleY } = strap;

  // Interaction state
  // Both kinds keep where under the pointer they were picked up, so nothing jumps to centre on it.
  // For the card, (dx, dy) is the point held, on the card. For the strap, it's the offset from the
  // point of strap held to the pointer.
  type Grab = { kind: 'card' | 'ribbon'; index: number; dx: number; dy: number };
  const drag = createDrag(view, obj, box, ID_CARD_DRAG_SMOOTHING);
  let grab: Grab | null = null;
  let pending: { x: number; y: number; target: Grab } | null = null;
  let hover: { x: number; y: number } | null = null;

  /**
   * The point on the card under (x, y), in the card's own units at its resting size, or null. It's
   * the card as drawn, which can be a step behind the physics, since that's the card being pressed.
   */
  const onCard = (x: number, y: number) => {
    const l = toCard(x, y, shown);
    const s = scale.value;
    return Math.abs(l.x) <= (cardW / 2) * s && Math.abs(l.y) <= (cardH / 2) * s ? { x: l.x / s, y: l.y / s } : null;
  };

  const onRibbon = (x: number, y: number) => {
    let best = -1;
    let bestD = (ribbonW / 2 + 4) ** 2;
    for (let s = 0; s < samples; s++) {
      const d = (sampleX[s] - x) ** 2 + (sampleY[s] - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (best < 0) return -1;
    return clamp(Math.round(best / perSegment), 2, n - 3);
  };

  function hitTest(x: number, y: number): Grab | null {
    const l = onCard(x, y);
    if (l) return { kind: 'card', index: -1, dx: l.x, dy: l.y };
    const i = onRibbon(x, y);
    return i >= 0 ? { kind: 'ribbon', index: i, dx: shownX[i] - x, dy: shownY[i] - y } : null;
  }

  obj.press(SHEET_PRESS_ORDER.idCard, (e) => {
    const target = drag.take(e, (pt) => hitTest(pt.x, pt.y));
    if (target) pending = { x: e.clientX, y: e.clientY, target };
  });

  obj.pointer.on('move', (e) => {
    const pt = drag.move(e);
    if (!pt) return;
    if (pending && drag.moved(e, pending)) {
      grab = pending.target;
      pending = null;
      hover = null;
      if (grab.kind === 'card') {
        lift.target = liftHeight;
        scale.target = liftScale;
      }
      drag.setCursor('grabbing');
    }
    if (grab) {
      drag.track();
    } else if (!pending) {
      if (!drag.canHover(e)) return;
      const was = hover;
      const free = drag.free(e);
      hover = free ? onCard(pt.x, pt.y) : null;
      drag.setCursor(hover || (free && onRibbon(pt.x, pt.y) >= 0) ? 'grab' : null);
      // Moving about the rest of the sheet draws nothing.
      if (!was && !hover) return;
    }
    wake();
  });

  drag.onRelease((e) => {
    if (!drag.release(e)) return;
    if (grab?.kind === 'card') {
      // The physics runs a step behind the pointer, so the card is first put where it was let go.
      const c = Math.cos(card.angle);
      const s = Math.sin(card.angle);
      const lx = grab.dx * scale.value;
      const ly = grab.dy * scale.value;
      fitCard(drag.pointer.x - (lx * c - ly * s), drag.pointer.y - (lx * s + ly * c));
      pushCardOffMug(card, false);
      // That's a jump, not a move, so it isn't drawn part way.
      remember();
      // The card flies on at the speed it was thrown and slides to a stop.
      const v = drag.throwSpeed(e, ID_CARD_MAX_SPEED);
      card.vx = v.x;
      card.vy = v.y;
      lift.target = 0;
      scale.target = 1;
    }
    if (grab) {
      // Let go by the card or by its strap, it keeps only some of the spin it had, so it doesn't spin off.
      // Towed by the strap, it slides on at the speed it was being pulled.
      card.spin = clamp(card.spin * ID_CARD_THROW_SPIN, -maxSpin, maxSpin);
      if (obj.reduced()) card.vx = card.vy = card.spin = 0;
    }
    releasedAt = performance.now();
    grab = null;
    pending = null;
    drag.end();
    wake();
  });
  view.viewport.addEventListener('pointerleave', () => {
    if (grab || !hover) return;
    hover = null;
    wake();
  });

  // Physics, stepped at a fixed rate so it behaves the same at any frame rate.
  const STEP = 1 / ID_CARD_STEPS_PER_SECOND;
  let carry = 0;
  const maxSpin = ID_CARD_MAX_SPIN * Math.PI * 2;
  const maxBend = Math.sin(rad(LANYARD_MAX_TURN) / 2);
  const spreadMin = ribbonW * LANYARD_SPREAD;
  let releasedAt = 0;
  let stillFor = 0;
  // How freely each point of strap moves when it's pulled back into shape, set at the start of each
  // pass by setWeights: the held point and the sewn ends not at all, unless a held strap is dragging
  // the card by its ends, when they give half way.
  const weights = new Float32Array(n);
  const setWeights = (held: number, ends: number) => {
    weights.fill(1);
    weights[0] = weights[1] = weights[n - 2] = weights[n - 1] = ends;
    if (held >= 0) weights[held] = 0;
  };

  /**
   * Hold the point (lx, ly) on the card, as it's drawn now, at (tx, ty). A card held off-centre
   * turns, a little each step, until its middle trails behind the hand, the way a card held by its
   * corner swings round. The held point stays under the hand unless the sheet's edge stops the card.
   */
  const holdCard = (lx: number, ly: number, tx: number, ty: number) => {
    const was = card.angle;
    let angle = was;
    if (!obj.reduced() && Math.hypot(lx, ly) > cardW * ID_CARD_HELD_STILL) {
      // Which way the middle would point, from the hold, if it trailed straight behind.
      const behind = Math.atan2(card.y - ty, card.x - tx) - Math.atan2(-ly, -lx);
      angle += wrap(behind - angle) * ID_CARD_HELD_TURN;
    }
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    // The sheet's edge is measured with the card at its new angle.
    card.angle = angle;
    const { fx, fy } = halfExtent();
    const x = within(tx - (lx * c - ly * s), fx, box.sheetW - fx);
    const y = within(ty - (lx * s + ly * c), -box.sheetH + fy, -fy);
    const smooth = ID_CARD_HELD_SPIN_SMOOTHING;
    card.spin = card.spin * smooth + (wrap(angle - was) / STEP) * (1 - smooth);
    card.vx = (x - card.x) / STEP;
    card.vy = (y - card.y) / STEP;
    card.x = x;
    card.y = y;
    pushCardOffMug(card, false);
  };

  /** A loose card slides on, slowing, and bounces off the sheet's edges. Returns how far it moved. */
  const slideCard = () => {
    if (obj.reduced()) card.vx = card.vy = card.spin = 0;
    if (!card.vx && !card.vy && !card.spin) return 0;
    capSpeed(card, ID_CARD_MAX_SPEED);
    card.spin = clamp(card.spin, -maxSpin, maxSpin);
    const x0 = card.x;
    const y0 = card.y;
    card.x += card.vx * STEP;
    card.y += card.vy * STEP;
    card.angle += card.spin * STEP;
    const slow = Math.exp(-ID_CARD_FRICTION * STEP);
    card.vx *= slow;
    card.vy *= slow;
    card.spin *= Math.exp(-ID_CARD_SPIN_FRICTION * STEP);
    const { fx, fy } = halfExtent();
    bounceOffEdges(card, sheetArea(box.sheetW, box.sheetH, fx, fy), ID_CARD_EDGE_BOUNCE);
    pushCardOffMug(card, true);
    const moved = Math.hypot(card.x - x0, card.y - y0) + Math.abs(card.spin * STEP) * cardH;
    if (moved < ID_CARD_SLEEP_SPEED) card.vx = card.vy = card.spin = 0;
    return moved;
  };

  /** One step of everything. `settling` is for laying the strap down unseen: no momentum, no card. */
  function step(settling = false) {
    const held = grab?.kind === 'ribbon' ? grab.index : -1;
    let moved = 0;
    if (!settling) {
      if (grab?.kind === 'card') {
        const x0 = card.x;
        const y0 = card.y;
        // The held point grows with the lifted card, so it stays under the pointer as it lifts.
        holdCard(grab.dx * scale.value, grab.dy * scale.value, drag.pointer.x, drag.pointer.y);
        moved = Math.hypot(card.x - x0, card.y - y0);
      } else if (held < 0) moved = slideCard();
    }

    // The strap: each point carries on with most of its last move, then the strap is pulled back
    // into shape. That little momentum is what lets it whip behind a thrown card and then lie still.
    const keep = settling || obj.reduced() ? 0 : LANYARD_KEEP;
    const pulled = !settling && (!!grab || !!(card.vx || card.vy || card.spin));
    for (let i = 2; i < n - 2; i++) {
      let vx = (px[i] - ox[i]) * keep;
      let vy = (py[i] - oy[i]) * keep;
      if (!pulled && Math.abs(vx) + Math.abs(vy) < LANYARD_GRIP) vx = vy = 0;
      ox[i] = px[i];
      oy[i] = py[i];
      px[i] += vx;
      py[i] += vy;
    }
    if (held > 0) {
      px[held] = ox[held] = drag.pointer.x + grab!.dx;
      py[held] = oy[held] = drag.pointer.y + grab!.dy;
    }
    // A held strap can drag its ends, and the card with them. Otherwise the card leads them.
    setWeights(held, held > 0 ? 0.5 : 0);
    pinEnds();
    const e0x = (px[0] + px[n - 1]) / 2;
    const e0y = (py[0] + py[n - 1]) / 2;
    const pull = (a: number, b: number, length: number, shorter: boolean, longer: boolean, k = 1) => {
      const dx = px[b] - px[a];
      const dy = py[b] - py[a];
      const d = Math.hypot(dx, dy) || 0.0001;
      if ((d < length && !shorter) || (d > length && !longer)) return;
      const wa = weights[a];
      const wb = weights[b];
      if (wa + wb === 0) return;
      const f = ((d - length) / d / (wa + wb)) * k;
      px[a] += dx * f * wa;
      py[a] += dy * f * wa;
      px[b] -= dx * f * wb;
      py[b] -= dy * f * wb;
    };
    for (let it = 0; it < LANYARD_ITERATIONS; it++) {
      // Tape doesn't stretch, resists bending, and the strands don't fold onto each other.
      for (let i = 0; i < n - 1; i++) {
        pull(i, i + 1, segment, false, true);
        pull(i, i + 1, segment * LANYARD_SLACK, true, false);
      }
      for (let i = 0; i < n - 2; i++) unbend(i);
      // Only while it's being pulled. Left alone, the friction of the paper holds a loop where it lies.
      if (pulled && it === 0) for (let i = 2; i < n - 2; i++) springBack(i);
      if (spreadMin > 0) for (let i = 3; i < n / 2 - 1; i++) pull(i, n - 1 - i, spreadMin, true, false, LANYARD_SPREAD_STRENGTH);
      for (let i = 2; i < n - 2; i++) keepOnSheet(i);
      if (mugSolid()) for (let i = 2; i < n - 2; i++) keepOffMug(i);
    }

    if (held > 0 && !settling) {
      // Where the strap has dragged its ends is where the crimp is pulled to. The card hangs off the
      // crimp like off a hand, so a pull from the side turns it to follow.
      const mx = (px[0] + px[n - 1]) / 2;
      const my = (py[0] + py[n - 1]) / 2;
      if (Math.hypot(mx - e0x, my - e0y) > 0.01) {
        const crimpAt = toWorld(0, endTop);
        holdCard(0, endTop, crimpAt.x + (mx - e0x), crimpAt.y + (my - e0y));
        moved = Math.max(moved, Math.hypot(mx - e0x, my - e0y));
      } else {
        card.vx = card.vy = card.spin = 0;
      }
    }
    pinEnds();
    // A few passes can't always undo a fast pull, so finally each point is drawn in to at most a
    // segment from its neighbour, from each end towards the held point or the middle. Tape doesn't stretch.
    setWeights(held, 0);
    for (let i = 0; i < n - 2; i++) unbend(i);
    const meet = held > 0 ? held : n >> 1;
    for (let i = 2; i < meet; i++) tether(i, i - 1);
    for (let i = n - 3; i > meet; i--) tether(i, i + 1);
    // The point where the two sweeps meet is drawn in from both sides. If that's the held point, the
    // strap has reached as far as it goes, because the card is stuck at the sheet's edge or the hand
    // moved faster than it could follow. The held point lags behind the hand rather than stretch it.
    for (let pass = 0; pass < 2; pass++) {
      tether(meet, meet - 1);
      tether(meet, meet + 1);
    }
    // The sweep can pull a point back into the mug. Better a strap a touch stretched than one through it.
    if (mugSolid()) for (let i = 2; i < n - 2; i++) keepOffMug(i);
    if (held > 0) {
      ox[held] = px[held];
      oy[held] = py[held];
    }
    let strap = 0;
    for (let i = 2; i < n - 2; i++) strap = Math.max(strap, Math.abs(px[i] - ox[i]) + Math.abs(py[i] - oy[i]));
    return Math.max(moved, strap);
  }

  /**
   * Straighten the strap at point i + 1 if it turns sharper than it can. The middle point moves
   * towards the line between its neighbours and they move a little the other way, which keeps the
   * strap where it was overall.
   */
  const unbend = (i: number) => {
    const a = i;
    const m = i + 1;
    const b = i + 2;
    const cx = (px[a] + px[b]) / 2;
    const cy = (py[a] + py[b]) / 2;
    const hx = px[m] - cx;
    const hy = py[m] - cy;
    const h = Math.hypot(hx, hy);
    const side = (Math.hypot(px[m] - px[a], py[m] - py[a]) + Math.hypot(px[b] - px[m], py[b] - py[m])) / 2;
    const most = side * maxBend;
    if (h <= most) return;
    const wa = weights[a];
    const wm = weights[m];
    const wb = weights[b];
    const total = wa + wm * 2 + wb;
    if (!total) return;
    const f = (1 - most / h) / total;
    px[m] -= hx * f * wm * 2;
    py[m] -= hy * f * wm * 2;
    px[a] += hx * f * wa;
    py[a] += hy * f * wa;
    px[b] += hx * f * wb;
    py[b] += hy * f * wb;
  };

  /** Move point i a little towards the line between its neighbours. */
  const springBack = (i: number) => {
    if (!weights[i]) return;
    px[i] += ((px[i - 1] + px[i + 1]) / 2 - px[i]) * LANYARD_SPRING_BACK;
    py[i] += ((py[i - 1] + py[i + 1]) / 2 - py[i]) * LANYARD_SPRING_BACK;
  };

  /** Draw point i in to at most a segment from point j. */
  const tether = (i: number, j: number) => {
    const dx = px[i] - px[j];
    const dy = py[i] - py[j];
    const d = Math.hypot(dx, dy);
    if (d <= segment) return;
    px[i] = px[j] + (dx / d) * segment;
    py[i] = py[j] + (dy / d) * segment;
  };

  /** Stop everything dead: no speed, no spin, the strap where it lies, and drawn where it is. */
  const sleep = () => {
    card.vx = card.vy = card.spin = 0;
    ox.set(px);
    oy.set(py);
    remember();
  };

  function springs(dt: number) {
    // Lean: with the drag speed while carried, towards the pointer while hovered, flat otherwise.
    // The lean turns with the card, so it's worked out in the card's own axes.
    let lean = { x: 0, y: 0 };
    if (grab?.kind === 'card') lean = drag.lean(dt, card.angle);
    else if (hover && !grab) {
      const l = toCard(drag.pointer.x, drag.pointer.y, shown);
      lean = hoverLean(l.x, l.y, cardW / 2, cardH / 2);
    }
    leanX.target = rad(lean.x);
    leanY.target = rad(lean.y);
    const moving = stepSprings([lift, scale, leanX, leanY], dt, obj.reduced());
    land(lift, ID_CARD_BOUNCE);
    return moving;
  }

  // The strap and lift the strap mesh was last built at.
  const builtX = new Float32Array(n).fill(NaN);
  const builtY = new Float32Array(n);
  let ribbonLift = NaN;
  const strapChanged = () => {
    for (let i = 0; i < n; i++) if (shownX[i] !== builtX[i] || shownY[i] !== builtY[i]) return true;
    return false;
  };
  function place() {
    blend(carry / STEP);
    // A card can't lean into the paper, so leaning raises it until its lowest corner clears it.
    const clearance =
      (Math.abs(Math.sin(leanX.value)) * cardH + Math.abs(Math.sin(leanY.value)) * cardW) * 0.5 * scale.value;
    cardRoot.position.set(shown.x, shown.y, restZ + lift.value + clearance);
    cardRoot.rotation.z = shown.angle;
    cardLean.rotation.set(leanX.value, leanY.value, 0);
    cardLean.scale.setScalar(scale.value);
    const up = clamp(lift.value / liftHeight, 0, 1);
    for (const s of [contactShadow, liftedShadow]) s.place(shown.x, shown.y, shadowZ, shown.angle, scale.value);
    contactShadow.opacity = 1 - up;
    liftedShadow.opacity = up;
    // A shadow faded out is still a full quad to draw, so it's hidden instead.
    contactShadow.visible = up < 0.999;
    liftedShadow.visible = up > 0.001;
    // The canvas follows the card and strap.
    box.frame();
    // The strap only needs rebuilding when it moved, or when the card's lift moved its ends up or down.
    if (strapChanged() || lift.value !== ribbonLift) {
      strap.update(shownX, shownY, restZ + lift.value + thick / 2 + crimpDepth / 2);
      builtX.set(shownX);
      builtY.set(shownY);
      ribbonLift = lift.value;
    }
  }

  function draw() {
    renderer.render(scene, camera);
  }

  /** Advance the card and strap by `dt` seconds. Returns whether anything still moves. */
  function advance(dt: number, now: number) {
    carry += dt;
    let moved = 0;
    // At most a few steps a frame, so a slow frame doesn't snowball into a slower one.
    for (let i = 0; carry >= STEP && i < ID_CARD_MAX_STEPS_PER_FRAME; i++) {
      remember();
      moved = Math.max(moved, step());
      carry -= STEP;
    }
    carry = Math.min(carry, STEP);
    // Everything stops once it has barely moved for a moment, or a while after it was let go,
    // whichever comes first. Without this a strap can tremble by hairs for ever and never stop drawing.
    stillFor = moved < ID_CARD_SLEEP_SPEED ? stillFor + dt * 1000 : 0;
    const asleep = !grab && (stillFor > ID_CARD_SLEEP_AFTER || now - releasedAt > ID_CARD_SLEEP_LIMIT);
    if (asleep) sleep();
    const moving = !asleep || !!grab;
    const springing = springs(dt);
    place();
    // Everything has stopped, so the canvas shrinks back round it.
    if (!moving && !springing) box.frame(true);
    return moving || springing;
  }

  // A font size change resizes the sheet, which is sized in rem, and can leave the card and strap
  // past its new edges, so they're brought back inside. The strap then settles round the moved card.
  onSheetResize(view, () => {
    box.measure();
    fitCard(card.x, card.y);
    pinEnds();
    for (let i = 2; i < n - 2; i++) keepOnSheet(i);
    for (let i = 0; i < LANYARD_RESETTLE_STEPS; i++) step(true);
    sleep();
    place();
    box.frame(true, true);
    wake();
  });

  // A lost graphics context comes back with the two reflection maps blank, so they're drawn again.
  const restoreStudios = () => {
    studio.dispose();
    metalStudio.dispose();
    const generator = new THREE.PMREMGenerator(renderer);
    studio = cardStudio(generator);
    metalStudio = cardStudio(generator, true);
    generator.dispose();
    scene.environment = studio.texture;
    metal.envMap = metalStudio.texture;
    metal.needsUpdate = true;
  };

  // Let the strap settle on the paper before it's first drawn, so it doesn't move on its own
  // when the page opens.
  for (let i = 0; i < LANYARD_SETTLE_STEPS; i++) step(true);
  sleep();

  // Compile every shader before the first draw, so it doesn't stall the page doing it there. Both
  // shadows are shown for it, since three.js skips anything hidden.
  contactShadow.visible = liftedShadow.visible = true;
  // Where the still picture shows the card. A lost graphics context only puts the picture back
  // while the card is still there.
  const opening = { x: card.x, y: card.y, angle: card.angle };
  const atStart = () =>
    !grab && Math.hypot(card.x - opening.x, card.y - opening.y) < 1 && Math.abs(card.angle - opening.angle) < 0.01;
  await renderer.compileAsync(scene, camera);
  wake();

  await obj.start();
}
