// Eklavya's coffee mug, as a live 3D object on the paper: a jumbo cappuccino mug in glossy navy
// with an amber glaze inside and a gold line on the lip, traced from their photos. It's full of
// cappuccino. The mug never moves, but the coffee does: a pointer crossing into the mug, a tap, or
// something knocking into it or landing on it sets it sloshing away from that side, ripples spread
// from under the pointer, and the latte art drifts with it. It settles in about two seconds.
//
// Seen from straight above, a mug is only a ring, so the things that make it read as a mug are the
// ones a photo from above has: the glossy lip catching the light, the coffee sitting below the rim
// with the rim's shadow across it, the handle, and a long shadow cast from every height of the mug
// with the handle's loop showing as a hole in it.
//
// The world is laid out like the other objects': one world unit is one CSS px of the sheet at the
// size the page opened at, the origin is the sheet's top-left corner, x runs right, y up (so the
// sheet lies at negative y), z towards the viewer, and the paper is z = 0.

import * as THREE from 'three';
import { createDeskObject } from './desk-object';
import { foamMaterial } from './coffee-mug/foam';
import { handleGeometry, turned } from './coffee-mug/geometry';
import { paperTexture as makePaper } from './coffee-mug/paper';
import { addDeskLight, createStudios, NOT_OURS, sheetCursor, sheetReady, sunShadow, type SheetView } from './desk';
import type { Impact } from '../canvas/physics';
import { loadImage } from '../shared/images';
import { readLength, readValue, rootRem } from '../shared/tokens';
import { SHEET_PRESS_ORDER } from '../../config/canvas';
import { STUDIO_SIZE } from '../../config/desk-objects';
import {
  MUG_ANTIALIAS_BELOW,
  MUG_DRIFT,
  MUG_FILL_DEPTH,
  MUG_STIR,
  MUG_FOV,
  MUG_GLAZE_ROUGHNESS,
  MUG_GOLD_ARC,
  MUG_GOLD_ROUGHNESS,
  MUG_HANDLE,
  MUG_HANDLE_BEARING,
  MUG_INNER_SHADE,
  MUG_LANDING,
  MUG_MAX_BUFFER_PIXELS,
  MUG_MAX_PIXEL_RATIO,
  MUG_MAX_PIXEL_RATIO_TOUCH,
  MUG_METAL_STUDIO,
  MUG_PAN_QUIET,
  MUG_PROFILE,
  MUG_RIPPLE,
  MUG_SLEEP,
  MUG_SLOSH,
  MUG_IMPACT,
  MUG_STAIN,
  MUG_STEP_RATE,
  MUG_STUDIO,
  MUG_TAP,
} from '../../config/coffee-mug';

interface Options {
  /** The sheet the mug stands on and how it's panned. */
  view: SheetView;
  /** Where the mug's middle stands, in rem from the sheet's top-left corner. */
  place: { x: number; y: number };
  /**
   * The coffee's surface, baked ahead of time: its own colour, unlit, with
   * how white the foam is in the alpha, from 0.5 (none) to 1.
   */
  latte: string;
}

const rad = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;

export async function mountCoffeeMug(canvas: HTMLCanvasElement, options: Options) {
  const { view } = options;
  const [latteImage] = await Promise.all([loadImage(options.latte), sheetReady(view)]);
  const D = readLength('--mug-diameter');
  const H = readLength('--mug-height');
  const R = D / 2;
  const wall = D * MUG_PROFILE.wall;
  const lip = wall / 2;
  const footR = R * MUG_PROFILE.foot;
  const lipZ = H - lip;

  /** The outside of the wall's radius at height z, from the foot up to the lip's middle. */
  const outerAt = (z: number) => {
    const u = clamp(z / lipZ, 0, 1);
    const p = MUG_PROFILE.power;
    return footR + (R - footR) * (1 - (1 - u) ** p) ** (1 / p);
  };

  // The renderer, the frame loop, the pixel ratio and a lost graphics context are the host's. The
  // functions it calls are declared below.
  const obj = createDeskObject({
    canvas,
    view,
    name: 'coffee-mug',
    place: options.place,
    antialiasBelow: MUG_ANTIALIAS_BELOW,
    maxRatio: MUG_MAX_PIXEL_RATIO,
    maxRatioTouch: MUG_MAX_PIXEL_RATIO_TOUCH,
    maxBufferPixels: MUG_MAX_BUFFER_PIXELS,
    panQuiet: MUG_PAN_QUIET,
    fit: () => frameView(),
    step: (dt, now) => step(dt, now),
    draw: () => renderer.render(scene, camera),
    restore: () => restoreStudios(),
    adaptive: false,
    // Any ripples already running stop where they are.
    onReduced: (reduced) => {
      if (reduced) for (const r of uniforms.uRipples.value) r.w = 0;
    },
  });
  const { renderer, wake } = obj;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(MUG_FOV, 1, 1, 10);
  const light = addDeskLight(scene);

  // The side, as one run of points: up the outside, over the lip, and down the inside to just under
  // the coffee. It's split where the materials change, so each part is its own turned mesh.
  const outside: THREE.Vector2[] = [];
  for (let i = 0; i <= MUG_PROFILE.samples; i++) {
    const z = (i / MUG_PROFILE.samples) * lipZ;
    outside.push(new THREE.Vector2(outerAt(z), z));
  }
  const arc = (from: number, to: number, steps: number) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = from + ((to - from) * i) / steps;
      pts.push(new THREE.Vector2(R - lip + Math.cos(a) * lip, lipZ + Math.sin(a) * lip));
    }
    return pts;
  };
  const gold = rad(MUG_GOLD_ARC);
  const coffeeZ = H - D * MUG_FILL_DEPTH;
  const insideWall: THREE.Vector2[] = [];
  const insideSteps = 12;
  const insideBottom = coffeeZ - wall * 2;
  for (let i = 0; i <= insideSteps; i++) {
    const z = lipZ - ((lipZ - insideBottom) * i) / insideSteps;
    insideWall.push(new THREE.Vector2(outerAt(z) - wall, z));
  }
  const navyPoints = [...outside, ...arc(0, Math.PI / 2 - gold, 8).slice(1)];
  const goldPoints = arc(Math.PI / 2 - gold, Math.PI / 2 + gold, 8);
  const amberPoints = [...arc(Math.PI / 2 + gold, Math.PI, 8), ...insideWall.slice(1)];

  const glazeMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color(readValue('--mug-glaze')), roughness: MUG_GLAZE_ROUGHNESS });
  const goldMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--mug-gold')),
    metalness: 1,
    roughness: MUG_GOLD_ROUGHNESS,
  });
  // The glaze reflects the card's dark room, and the gold band a brighter one of its own.
  const restoreStudios = createStudios(
    renderer,
    {
      glaze: { background: readValue('--id-card-studio'), panels: MUG_STUDIO, size: STUDIO_SIZE['coffee-mug'] },
      metal: { background: readValue('--id-card-studio-metal'), panels: MUG_METAL_STUDIO, size: STUDIO_SIZE['coffee-mug'] },
    },
    (maps) => {
      scene.environment = maps.glaze;
      goldMaterial.envMap = maps.metal;
      goldMaterial.needsUpdate = true;
    },
  );
  const amberMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--mug-inner-glaze')),
    roughness: MUG_GLAZE_ROUGHNESS,
    vertexColors: true,
  });

  const amberGeometry = turned(amberPoints);
  // Less of the room reaches down inside the mug, so the glaze darkens towards the coffee.
  {
    const pos = amberGeometry.attributes.position;
    const colours = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const depth = clamp((lipZ - pos.getZ(i)) / (lipZ - coffeeZ), 0, 1);
      const v = 1 - (1 - MUG_INNER_SHADE) * depth ** 1.5;
      colours.set([v, v, v], i * 3);
    }
    amberGeometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  }

  // The handle meets the wall a little inside it, so there's no seam.
  const hTop = H * MUG_HANDLE.top;
  const hBottom = H * MUG_HANDLE.bottom;
  const reach = D * MUG_HANDLE.reach;
  const handleCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(outerAt(hTop) - wall, 0, hTop),
    new THREE.Vector3(outerAt(hTop) + reach * 1.3, 0, hTop + H * 0.06),
    new THREE.Vector3(outerAt(hBottom) + reach * 1.25, 0, hBottom - H * 0.1),
    new THREE.Vector3(outerAt(hBottom) - wall, 0, hBottom),
  );
  const handleHalfWidth = (D * MUG_HANDLE.width) / 2;
  const handleHalfDepth = (D * MUG_HANDLE.depth) / 2;

  const mug = new THREE.Group();
  mug.add(
    new THREE.Mesh(turned(navyPoints), glazeMaterial),
    new THREE.Mesh(turned(goldPoints), goldMaterial),
    new THREE.Mesh(amberGeometry, amberMaterial),
    new THREE.Mesh(handleGeometry(handleCurve, handleHalfWidth, handleHalfDepth), glazeMaterial),
  );
  mug.rotation.z = rad(MUG_HANDLE_BEARING);
  scene.add(mug);

  // The coffee. Its radius reaches a hair into the glaze, so when it tilts its edge stays hidden
  // inside the wall instead of opening a gap.
  const coffeeR = outerAt(coffeeZ) - wall + 1.5;
  const { material: foam, uniforms } = foamMaterial({ latte: latteImage, radius: coffeeR, sun: light, lip: R - wall, lipAbove: H - coffeeZ });
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(coffeeR, 96), foam);
  coffee.position.z = coffeeZ;
  scene.add(coffee);

  // The mug's shadow and the old ring stain, drawn once into one texture on the paper
  // (coffee-mug/paper.ts).
  const stainAt = {
    x: Math.sin(rad(MUG_STAIN.bearing)) * R * MUG_STAIN.distance,
    y: Math.cos(rad(MUG_STAIN.bearing)) * R * MUG_STAIN.distance,
  };
  const stainR = footR * MUG_STAIN.size;
  const handleOut = outerAt(hTop) + reach * 1.3 + handleHalfWidth;
  const castFar = (z: number) => {
    const c = sunShadow(z);
    return Math.hypot(c.x, c.y) + c.blur;
  };
  // A square centred on the mug, so the camera sits straight over it and no side of the wall shows.
  const half = Math.ceil(Math.max(handleOut + castFar(hTop), R + castFar(H), Math.hypot(stainAt.x, stainAt.y) + stainR + 4) + 8);
  const paperTexture = makePaper({ half, D, H, footR, lipZ, outerAt, handleCurve, handleHalfWidth, handleHalfDepth, stainAt, stainR });
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2, half * 2),
    new THREE.MeshBasicMaterial({ map: paperTexture, transparent: true, depthWrite: false }),
  );
  paper.position.z = 0.05;
  paper.renderOrder = -1;
  scene.add(paper);

  // Built at the token sizes when the page opened. A later font size change scales the drawing.
  let k = 1;
  const measure = () => (k = readLength('--mug-diameter') / D || 1);
  measure();
  const rem = rootRem();
  const at = { x: options.place.x * rem, y: -options.place.y * rem };
  for (const o of [mug, coffee, paper]) o.position.set(at.x, at.y, o.position.z);

  // The canvas: a fixed square round the mug, its shadow and the stain. The mug never moves, so the
  // box only changes with the font size or the pixel ratio.
  function frameView() {
    const side = half * 2 * k;
    const r = Math.min(obj.ratio(), obj.maxBuffer / side, Math.sqrt(obj.maxBufferPixels) / side);
    const buffer = Math.round(side * r);
    canvas.style.width = canvas.style.height = `${side}px`;
    canvas.style.transform = `translate(${(at.x - half) * k}px, ${(-at.y - half) * k}px)`;
    renderer.setPixelRatio(1);
    renderer.setSize(buffer, buffer, false);
    obj.resetBox();
    camera.aspect = 1;
    const distance = half / Math.tan(rad(MUG_FOV / 2));
    camera.position.set(at.x, at.y, distance);
    camera.near = distance - H * 2;
    camera.far = distance + H;
    camera.updateProjectionMatrix();
    return true;
  }

  // The slosh: the surface's tilt as a damped spring in two directions, pulled towards the tilt
  // the mug's own movement asks for (only while it slides in), and kicked by the pointer.
  const slope = new THREE.Vector2();
  const slopeSpeed = new THREE.Vector2();
  const lean = new THREE.Vector2();
  const omega = Math.PI * 2 * MUG_SLOSH.frequency;
  const ripples = uniforms.uRipples.value;
  let nextRipple = 0;
  // The stir: how far the milk has turned and how fast it's turning. A pointer drawn round the
  // coffee drags it round. The turn stays where it stops, as a stirred cup does.
  let spin = 0;
  let spinSpeed = 0;
  const kick = (dx: number, dy: number, strength: number) => {
    if (obj.reduced()) return;
    const l = Math.hypot(dx, dy);
    if (!l) return;
    slopeSpeed.x += (dx / l) * strength;
    slopeSpeed.y += (dy / l) * strength;
  };
  const addRipple = (x: number, y: number, strength = 1) => {
    // Ripples move the surface and push the milk about, so they're motion too.
    if (obj.reduced() || Math.hypot(x, y) > coffeeR) return;
    ripples[nextRipple].set(x, y, 0, strength);
    nextRipple = (nextRipple + 1) % ripples.length;
  };

  // Sliding in with the opening: the canvas is moved by a CSS transition, so its real position is
  // read each frame and its slowing down tips the coffee forwards.
  let sliding = false;
  let slide = { x: NaN, v: NaN, t: 0 };
  const slideX = () => {
    const t = getComputedStyle(canvas).translate;
    return t && t !== 'none' ? parseFloat(t) / k : 0;
  };
  canvas.addEventListener('transitionrun', (e) => {
    if (e.propertyName !== 'translate') return;
    sliding = true;
    slide = { x: NaN, v: NaN, t: 0 };
    wake();
  });
  const stopSliding = (e: TransitionEvent) => {
    if (e.propertyName !== 'translate') return;
    sliding = false;
    obj.resetBox();
    lean.set(0, 0);
    wake();
  };
  canvas.addEventListener('transitionend', stopSliding);
  canvas.addEventListener('transitioncancel', stopSliding);

  function readSlide(now: number) {
    const x = slideX();
    if (Number.isNaN(slide.x)) {
      slide = { x, v: NaN, t: now };
      return;
    }
    const dt = (now - slide.t) / 1000;
    if (dt <= 0) return;
    const v = (x - slide.x) / dt;
    // The first speed comes from nowhere: the mug arrives already moving, as if slid across, so only
    // its slowing down counts.
    if (!Number.isNaN(slide.v)) {
      const a = (v - slide.v) / dt;
      // A cup slowing to the right tips its coffee up on the right: the tilt is minus the
      // acceleration over gravity.
      lean.set(clamp((-a / MUG_LANDING.gravity) * MUG_LANDING.gain, -MUG_SLOSH.max, MUG_SLOSH.max), 0);
    }
    slide = { x, v, t: now };
  }

  function step(dt: number, now: number) {
    // While it slides in, the canvas's place on screen is read fresh each frame and not kept, so
    // hovers afterwards aren't measured against where the canvas was partway through the slide.
    if (sliding) {
      obj.resetBox();
      readSlide(now);
    }
    const h = 1 / MUG_STEP_RATE;
    for (let t = 0; t < dt; t += h) {
      const s = Math.min(h, dt - t);
      const ax = -omega * omega * (slope.x - lean.x) - 2 * MUG_SLOSH.damping * omega * slopeSpeed.x;
      const ay = -omega * omega * (slope.y - lean.y) - 2 * MUG_SLOSH.damping * omega * slopeSpeed.y;
      slopeSpeed.x += ax * s;
      slopeSpeed.y += ay * s;
      slope.x += slopeSpeed.x * s;
      slope.y += slopeSpeed.y * s;
    }
    const l = slope.length();
    if (l > MUG_SLOSH.max) {
      slope.multiplyScalar(MUG_SLOSH.max / l);
      slopeSpeed.multiplyScalar(0.5);
    }
    if (obj.reduced()) {
      slope.set(0, 0);
      slopeSpeed.set(0, 0);
    }
    let rippling = false;
    for (const r of ripples) {
      if (r.z >= MUG_RIPPLE.life) continue;
      r.z += dt;
      if (r.z < MUG_RIPPLE.life) rippling = true;
      else r.w = 0;
    }
    spinSpeed *= Math.exp(-MUG_STIR.friction * dt);
    if (obj.reduced() || Math.abs(spinSpeed) < MUG_STIR.sleep) spinSpeed = 0;
    spin += spinSpeed * dt;
    uniforms.uSpin.value = spin;
    uniforms.uTwist.value = spinSpeed * MUG_STIR.twist;
    uniforms.uSlope.value.copy(slope);
    uniforms.uDrift.value.copy(slope).multiplyScalar(MUG_DRIFT);
    const still = slope.length() < MUG_SLEEP && slopeSpeed.length() < MUG_SLEEP * omega && lean.lengthSq() === 0 && !spinSpeed;
    if (still) {
      slope.set(0, 0);
      slopeSpeed.set(0, 0);
      uniforms.uSlope.value.set(0, 0);
      uniforms.uDrift.value.set(0, 0);
    }
    return !still || rippling || sliding;
  }

  // The pointer, in the mug's own coordinates: world px from its middle, y up.
  const toMug = (e: { clientX: number; clientY: number }) => {
    const r = obj.box();
    return {
      x: ((e.clientX - r.left) / r.width - 0.5) * half * 2,
      y: (0.5 - (e.clientY - r.top) / r.height) * half * 2,
    };
  };
  const over = (p: { x: number; y: number }) => Math.hypot(p.x, p.y) <= R;
  let inside = false;
  // The mug doesn't open or move, so it shows the plain arrow instead of the sheet's grab hand.
  const setCursor = sheetCursor(view.viewport);
  let lastRipple: { x: number; y: number } | null = null;
  let lastPoint: { x: number; y: number } | null = null;

  obj.pointer.on('move', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || obj.quiet()) return;
    const p = toMug(e);
    const free = view.viewport.contains(e.target as Node) && !(e.target as Element).closest(NOT_OURS);
    const now = free && over(p);
    if (now && !inside) {
      // Coming in over the rim pushes the coffee away from that side.
      kick(-p.x, -p.y, MUG_SLOSH.enter);
      lastRipple = null;
      lastPoint = null;
    }
    if (now !== inside) setCursor(now ? 'default' : null);
    inside = now;
    if (!now) return;
    // Moving round the middle stirs: the turn this move makes about the middle, eased near the
    // middle, where a small move would otherwise make a big turn.
    if (lastPoint && !obj.reduced()) {
      const turnBy = (lastPoint.x * p.y - lastPoint.y * p.x) / (p.x * p.x + p.y * p.y + (R * 0.4) ** 2);
      spinSpeed = clamp(spinSpeed + turnBy * MUG_STIR.gain, -MUG_STIR.max, MUG_STIR.max);
    }
    lastPoint = p;
    if (!lastRipple || Math.hypot(p.x - lastRipple.x, p.y - lastRipple.y) >= MUG_RIPPLE.spacing) {
      addRipple(p.x, p.y);
      lastRipple = p;
    }
    wake();
  });
  view.viewport.addEventListener('pointerleave', () => {
    inside = false;
    setCursor(null);
  });

  // A tap sloshes it too. The press isn't taken, so a drag that starts on the mug still pans.
  let press: { id: number; x: number; y: number; t: number } | null = null;
  obj.press(SHEET_PRESS_ORDER.coffeeMug, (e) => {
    if (e.defaultPrevented || e.button !== 0 || (e.target as Element).closest(NOT_OURS)) return;
    if (!over(toMug(e))) return;
    // The press may become a pan, and the sheet's grabbing hand should show for it. The arrow
    // comes back on the next plain move over the mug.
    inside = false;
    setCursor(null);
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  });
  obj.pointer.on('up', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const tap = Math.hypot(e.clientX - press.x, e.clientY - press.y) < MUG_TAP.distance && performance.now() - press.t < MUG_TAP.time;
    press = null;
    if (!tap) return;
    const p = toMug(e);
    // A tap near the middle has no side to push from, so it pushes from the pointer's last side.
    if (Math.hypot(p.x, p.y) < R * 0.15) kick(1, 0, MUG_SLOSH.tap);
    else kick(-p.x, -p.y, MUG_SLOSH.tap);
    addRipple(p.x, p.y, 1.4);
    wake();
  });
  obj.pointer.on('cancel', () => (press = null));

  // A disc, the ID card or a print hitting the side or landing on the rim sloshes the coffee away
  // from where it hit, and a ripple starts at the coffee's edge on that side.
  view.sheet.addEventListener('desk-impact', (e) => {
    const { x, y, strength } = (e as CustomEvent<Impact>).detail;
    const p = { x: (x - options.place.x) * rem, y: -(y - options.place.y) * rem };
    const d = Math.hypot(p.x, p.y);
    if (d < 1e-6) kick(1, 0, strength * MUG_IMPACT.slosh);
    else {
      kick(-p.x, -p.y, strength * MUG_IMPACT.slosh);
      const edge = Math.min(d, coffeeR * MUG_IMPACT.edge) / d;
      addRipple(p.x * edge, p.y * edge, strength * MUG_IMPACT.ripple);
    }
    wake();
  });

  // Only a change of font size resizes the mug. The observer also reports once when it starts and
  // on every window resize, and remaking the buffer then would clear it and draw it again for
  // nothing, since setting a canvas's size reallocates it even when the size is the same.
  new ResizeObserver(() => {
    const was = k;
    measure();
    if (k !== was) obj.remake();
  }).observe(document.documentElement);

  frameView();
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  await obj.start();
}
