// The Figma badge: a die-cast souvenir magnet in the shape of Figma's logo. Thin black metal walls
// run round the edge and between the colours, and each colour is poured enamel, glossy and a little
// richer than the logo file's. It's a symbol of a tool Eklavya uses, so it opens nothing. It can be
// picked up, leaned and thrown like a disc.
//
// The look is in the walls and the gloss. The enamel lies sunk between metal walls that stand
// sharp above it. Their tops are rounded over, so the side facing the light catches the bright
// window in the room (BADGE_STUDIO) as a white line and the far side falls dark, and each wall
// shades the pool beside it on the side away from the sun. The enamel climbs the walls a little
// at its edge, where its gloss runs. The face is also very slightly domed as a whole, so a lean
// sweeps the reflections across it.
//
// It rests on the magnet on its back, so it stands a little off the paper and tips onto one edge.
// Its shadow is drawn for that height.
//
// The body is built from the logo file's own curves, so the edge is as smooth as the file. The enamel is the file drawn into a picture.
// The world is laid out like the other desk objects': one unit is one CSS px of the sheet at the
// size the page opened at, origin at the sheet's top-left, y up, z towards the viewer, and the
// paper at z = 0.

import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import logoSource from '../../assets/objects/figma-logo.svg?raw';
import { Spring } from '../canvas/spring';
import { mugSolid, pushBoxOffCircle } from '../canvas/physics';
import { createDeskObject } from './desk-object';
import { dome, drawLoop, inside, outline, readLogo, type Point } from './figma-badge/shape';
import { blurredFill, onSheetResize, sheetReady, studioEnvironment, sun as sunDirection, sunShadow, type SheetView } from './desk';
import { createViewBox } from './view-box';
import { createDrag, hoverLean, land, stepSprings } from './drag';
import { bounceOffMug, glide, keepInside, mugCircles, sheetArea } from './glide';
import { readLength, readNumber, readValue, type Shadow } from '../shared/tokens';
import { SHEET_PRESS_ORDER } from '../../config/canvas';
import { ID_CARD_LIGHT } from '../../config/id-card';
import { STUDIO_SIZE } from '../../config/desk-objects';
import {
  BADGE_ANGLE,
  BADGE_ANTIALIAS_BELOW,
  BADGE_CAMERA_DEPTH,
  BADGE_BOUNCE,
  BADGE_CURVE_STEPS,
  BADGE_DRAG_SMOOTHING,
  BADGE_EDGE_BOUNCE,
  BADGE_ENAMEL,
  BADGE_ENAMEL_ANISOTROPY,
  BADGE_ENAMEL_RASTER,
  BADGE_FILLET,
  BADGE_FOV,
  BADGE_FRICTION,
  BADGE_MAX_BUFFER_PIXELS,
  BADGE_MAX_PIXEL_RATIO,
  BADGE_MAX_PIXEL_RATIO_TOUCH_TRIAL,
  BADGE_MAX_SPEED,
  BADGE_METAL_ROUGHNESS,
  BADGE_MUG_BOUNCE,
  BADGE_PAN_QUIET,
  BADGE_POOL,
  BADGE_REST_TILT,
  BADGE_SHADOW,
  BADGE_SHADOW_PAD,
  BADGE_SLEEP_SPEED,
  BADGE_STUDIO,
  BADGE_VIEW_BLOCK,
  BADGE_VIEW_SPARE,
  BADGE_WALL,
  BADGE_WALL_SHADOW,
} from '../../config/figma-badge';

const rad = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;

export interface FigmaBadgeOptions {
  view: SheetView;
  /** Where its middle lies on the sheet, in rem from the sheet's top-left. */
  place: { x: number; y: number };
}

export async function mountFigmaBadge(canvas: HTMLCanvasElement, options: FigmaBadgeOptions) {
  const { view } = options;
  await sheetReady(view);
  const H = readLength('--badge-height');
  const T = readLength('--badge-thickness');
  const margin = readLength('--badge-margin');
  const line = readLength('--badge-line');
  const raise = readLength('--badge-raise');
  const liftScale = readNumber('--card-lift-scale') || 1;
  const liftHeight = readLength('--lift-height');

  const logo = readLogo(logoSource);
  // World units per logo unit, so the logo plus its metal border is --badge-height tall.
  const s = (H - margin * 2) / logo.height;
  const W = logo.width * s + margin * 2;
  // The traced outline is only for what doesn't need to be exact: what counts as a press on the
  // badge, and its soft shadow. The body itself is built from the file's curves below.
  const edge = outline(logo, s, margin, H * BADGE_FILLET);

  const obj = createDeskObject({
    canvas,
    view,
    name: 'figma-badge',
    place: options.place,
    antialiasBelow: BADGE_ANTIALIAS_BELOW,
    maxRatio: BADGE_MAX_PIXEL_RATIO,
    maxRatioTouch: BADGE_MAX_PIXEL_RATIO_TOUCH_TRIAL,
    maxBufferPixels: BADGE_MAX_BUFFER_PIXELS,
    panQuiet: BADGE_PAN_QUIET,
    fit: (_ratio, { settled, force }) => box.frame(settled, force),
    step: (dt) => step(dt),
    draw: () => renderer.render(scene, camera),
    restore: () => restoreStudio(),
    // A carried badge follows the pointer, which a pan has just moved; a hover lean is dropped.
    onPan: () => {
      if (held) {
        drag.follow();
        wake();
      } else if (hover) {
        hover = false;
        wake();
      }
    },
  });
  const { renderer, wake } = obj;
  const scene = new THREE.Scene();
  const makeStudio = () => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = studioEnvironment(pmrem, readValue('--badge-studio'), BADGE_STUDIO, STUDIO_SIZE['figma-badge']);
    pmrem.dispose();
    return target;
  };
  let studio = makeStudio();
  scene.environment = studio.texture;
  const camera = new THREE.PerspectiveCamera(BADGE_FOV, 1, 1, 10);
  // The same light as the other objects: it adds up to π on a face looking up, which shows the
  // printed colours exactly as the logo file has them.
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI * ID_CARD_LIGHT.ambient));
  const sunLight = new THREE.DirectionalLight(0xffffff, Math.PI * ID_CARD_LIGHT.sun);
  const light = sunDirection();
  sunLight.position.set(light.x, light.y, light.z);
  scene.add(sunLight);

  // The body, from the logo file's own curves. Each shape is a pool: a flat metal floor sunk below
  // the top, with a wall standing round it. Where two shapes meet, each wall reaches half a line
  // into its neighbour, so between colours there's one wall a line wide. Round the outside the
  // wall reaches out by the border instead, and its outer side runs down to the back.
  const rise = T * BADGE_WALL.rise;
  const floor = T / 2 - rise;
  const toWorld = (p: THREE.Vector2) => new THREE.Vector2((p.x - logo.width / 2) * s, (logo.height / 2 - p.y) * s);
  const shapes = new SVGLoader().parse(logoSource).paths.map((path) => path.toShapes()[0]);
  const cellPaths = logo.paths.map((p) => new Path2D(p.d));
  const probe = document.createElement('canvas').getContext('2d')!;
  const inAnotherCell = (own: number, p: THREE.Vector2) =>
    cellPaths.some((path, i) => i !== own && probe.isPointInPath(path, p.x / s + logo.width / 2, logo.height / 2 - p.y / s));
  const floors: THREE.BufferGeometry[] = [];
  const positions: number[] = [];
  const normals: number[] = [];
  shapes.forEach((shape, own) => {
    const ring = shape.getPoints(BADGE_CURVE_STEPS).map(toWorld);
    if (ring.length > 1 && ring[0].distanceTo(ring[ring.length - 1]) < 1e-6) ring.pop();
    const points = ring.filter((p, i) => p.distanceTo(ring[(i + 1) % ring.length]) > 1e-4);

    const floorPart = new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: floor + T / 2, bevelEnabled: false, curveSegments: BADGE_CURVE_STEPS });
    floorPart.translate(0, 0, -T / 2);
    floorPart.deleteAttribute('uv');
    floors.push(floorPart);

    // Outward is to the right of the line's direction when it runs anticlockwise.
    const n = points.length;
    const turn = THREE.ShapeUtils.isClockWise(points) ? -1 : 1;
    const outward = points.map((p, i) => {
      const a = points[(i - 1 + n) % n];
      const b = points[(i + 1) % n];
      const n1 = new THREE.Vector2(p.y - a.y, a.x - p.x).normalize().multiplyScalar(turn);
      const n2 = new THREE.Vector2(b.y - p.y, p.x - b.x).normalize().multiplyScalar(turn);
      const mid = n1.clone().add(n2).normalize();
      // A corner's offset is longer than the wall is wide, so both its sides stay the same width.
      const stretch = Math.min(BADGE_WALL.miter, 1 / Math.max(1e-3, mid.dot(n1)));
      return { dir: mid, stretch };
    });
    const shared = points.map((p, i) => inAnotherCell(own, p.clone().addScaledVector(outward[i].dir, line)));
    // How far out the wall reaches at each point, eased along the line so it doesn't step where
    // the outside meets a neighbour.
    let reach = shared.map((inside) => (inside ? line / 2 : margin));
    for (let pass = 0; pass < 2; pass++) reach = reach.map((r, i) => (reach[(i - 1 + n) % n] + r * 2 + reach[(i + 1) % n]) / 4);

    // The wall's cross-section, from the pool's side to the outside, as offsets from the line and
    // heights, each with its normal: straight up from the floor, over a rounded top, and down.
    const arc = rad(BADGE_WALL.arc);
    const section = (r: number) => {
      const half = (r + line / 2) / 2;
      const centre = r - half;
      const radius = half / Math.sin(arc);
      const drop = radius * (1 - Math.cos(arc));
      const out: { d: number; z: number; nd: number; nz: number }[] = [];
      const shoulder = T / 2 - drop;
      out.push({ d: -line / 2, z: floor, nd: -1, nz: 0 }, { d: -line / 2, z: shoulder, nd: -1, nz: 0 });
      for (let k = 0; k <= BADGE_WALL.steps; k++) {
        const a = -arc + (2 * arc * k) / BADGE_WALL.steps;
        out.push({ d: centre + radius * Math.sin(a), z: T / 2 - radius * (1 - Math.cos(a)), nd: Math.sin(a), nz: Math.cos(a) });
      }
      out.push({ d: r, z: shoulder, nd: 1, nz: 0 }, { d: r, z: -T / 2, nd: 1, nz: 0 });
      return out;
    };
    const vertex = (i: number, v: { d: number; z: number; nd: number; nz: number }) => {
      const { dir, stretch } = outward[i];
      const p = points[i];
      positions.push(p.x + dir.x * v.d * stretch, p.y + dir.y * v.d * stretch, v.z);
      normals.push(dir.x * v.nd, dir.y * v.nd, v.nz);
    };
    const sections = reach.map(section);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = sections[i];
      const b = sections[j];
      for (let k = 0; k < a.length - 1; k++) {
        // Skip the zero-width step where a side meets the rounded top: the two share a point.
        if (a[k].d === a[k + 1].d && a[k].z === a[k + 1].z) continue;
        // Wound so the faces look out of the wall whichever way the line runs.
        const [p0, p1] = turn > 0 ? [j, i] : [i, j];
        const [s0, s1] = turn > 0 ? [b, a] : [a, b];
        vertex(p0, s0[k]);
        vertex(p1, s1[k]);
        vertex(p1, s1[k + 1]);
        vertex(p0, s0[k]);
        vertex(p1, s1[k + 1]);
        vertex(p0, s0[k + 1]);
      }
    }
  });
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  walls.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  const bodyGeometry = mergeGeometries([...floors, walls]);
  floors.forEach((g) => g.dispose());
  walls.dispose();
  dome(bodyGeometry, H / 2);
  const metal = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--badge-metal')),
    metalness: 1,
    roughness: BADGE_METAL_ROUGHNESS,
  });
  const body = new THREE.Mesh(bodyGeometry, metal);

  // The enamel: each shape in its own colour, a little richer than the file's flat colour, the way
  // glossy enamel looks. Each is drawn shrunk by half a line so the black metal shows between them.
  const enamelCanvas = document.createElement('canvas');
  const er = BADGE_ENAMEL_RASTER;
  enamelCanvas.width = Math.ceil(logo.width * s * er);
  enamelCanvas.height = Math.ceil(logo.height * s * er);
  const drawCells = (ctx: CanvasRenderingContext2D, fill: (colour: string) => string) => {
    ctx.save();
    ctx.scale(ctx.canvas.width / logo.width, ctx.canvas.height / logo.height);
    ctx.lineWidth = line / s;
    ctx.lineJoin = 'round';
    for (const p of logo.paths) {
      const path = new Path2D(p.d);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = fill(p.fill);
      ctx.fill(path);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.stroke(path);
    }
    ctx.restore();
  };
  const hsl = { h: 0, s: 0, l: 0 };
  const richer = (colour: string) => {
    const c = new THREE.Color().setStyle(colour, THREE.SRGBColorSpace);
    c.getHSL(hsl, THREE.SRGBColorSpace);
    c.setHSL(hsl.h, Math.min(1, hsl.s * BADGE_ENAMEL.saturate), hsl.l, THREE.SRGBColorSpace);
    return c.getStyle(THREE.SRGBColorSpace);
  };
  const enamelCtx = enamelCanvas.getContext('2d')!;
  drawCells(enamelCtx, richer);
  // Each wall shades the pool on its far side from the sun, as far as its height throws a shadow,
  // and the pool's edge against the wall facing the sun is tinted white.
  // The walls are everything that isn't a cell, padded past the picture so the outer rim casts too.
  // Their shadow is drawn from off the canvas so only the shadow lands, then laid over the enamel.
  {
    const w = enamelCanvas.width;
    const h = enamelCanvas.height;
    const pad = Math.ceil((rise + BADGE_WALL_SHADOW.blur * 2) * er);
    const walls = document.createElement('canvas');
    walls.width = w + pad * 2;
    walls.height = h + pad * 2;
    const wctx = walls.getContext('2d')!;
    wctx.fillRect(0, 0, walls.width, walls.height);
    wctx.globalCompositeOperation = 'destination-out';
    wctx.translate(pad, pad);
    wctx.scale(w / logo.width, h / logo.height);
    for (const path of cellPaths) wctx.fill(path);
    // Casts the walls onto the enamel in `colour`, shifted by (dx, dy) picture px and blurred.
    const cast = (colour: string, dx: number, dy: number, blur: number) => {
      const shade = document.createElement('canvas');
      shade.width = w;
      shade.height = h;
      const sctx = shade.getContext('2d')!;
      const away = walls.width * 2;
      sctx.shadowColor = colour;
      sctx.shadowBlur = blur * er;
      sctx.shadowOffsetX = away + dx;
      sctx.shadowOffsetY = dy;
      sctx.drawImage(walls, -away - pad, -pad);
      enamelCtx.save();
      enamelCtx.globalCompositeOperation = 'source-atop';
      enamelCtx.drawImage(shade, 0, 0);
      enamelCtx.restore();
    };
    // A wall `rise` tall throws its shadow rise times the sun's lean, away from the sun.
    cast(readValue('--badge-wall-shadow'), -light.x * rise * er, light.y * rise * er, BADGE_WALL_SHADOW.blur);
    // On the walls' other side the enamel climbs to meet them and faces the sun, so it carries a
    // white tint along that edge.
    const g = BADGE_WALL_SHADOW.glint;
    cast(readValue('--badge-wall-glint'), light.x * rise * g.reach * er, -light.y * rise * g.reach * er, g.blur);
  }
  const enamelMap = new THREE.CanvasTexture(enamelCanvas);
  enamelMap.colorSpace = THREE.SRGBColorSpace;
  enamelMap.anisotropy = Math.min(BADGE_ENAMEL_ANISOTROPY, renderer.capabilities.getMaxAnisotropy());

  // Poured enamel settles below the walls and climbs them a little at its edge, which is where its
  // gloss comes from: the reflection runs along the curved rim of each pool. The pools are a blurred
  // copy of the cells, read as heights and turned into a normal map.
  const poolNormals = (() => {
    const pr = BADGE_POOL.raster;
    const w = Math.ceil(logo.width * s * pr);
    const h = Math.ceil(logo.height * s * pr);
    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = h;
    drawCells(mask.getContext('2d')!, () => 'white');
    const blurred = document.createElement('canvas');
    blurred.width = w;
    blurred.height = h;
    const ctx = blurred.getContext('2d', { willReadFrequently: true })!;
    // Blurred by its shadow, drawn from off the canvas, since Safari ignores ctx.filter.
    const away = w * 2;
    ctx.shadowColor = 'white';
    ctx.shadowBlur = BADGE_POOL.radius * pr;
    ctx.shadowOffsetX = away;
    ctx.drawImage(mask, -away, 0);
    const height = ctx.getImageData(0, 0, w, h).data;
    const at = (x: number, y: number) => height[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4 + 3] / 255;
    const out = ctx.createImageData(w, h);
    // Height in sheet px is the blurred value times the pool's depth. The slope is per sheet px.
    const k = (BADGE_POOL.depth * pr) / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // The pool is lowest in the middle and climbs where the blur fades, at the walls, so its
        // height is one less the blurred value. The picture's y runs down and the face's up.
        const nx = (at(x + 1, y) - at(x - 1, y)) * k;
        const ny = -(at(x, y + 1) - at(x, y - 1)) * k;
        const len = Math.hypot(nx, ny, 1);
        const i = (y * w + x) * 4;
        out.data[i] = (nx / len) * 127.5 + 127.5;
        out.data[i + 1] = (ny / len) * 127.5 + 127.5;
        out.data[i + 2] = (1 / len) * 127.5 + 127.5;
        out.data[i + 3] = 255;
      }
    }
    ctx.shadowColor = 'transparent';
    ctx.putImageData(out, 0, 0);
    const map = new THREE.CanvasTexture(blurred);
    map.colorSpace = THREE.NoColorSpace;
    return map;
  })();

  const enamelGeometry = new THREE.PlaneGeometry(logo.width * s, logo.height * s, BADGE_ENAMEL.grid, BADGE_ENAMEL.grid);
  dome(enamelGeometry, H / 2);
  const enamel = new THREE.Mesh(
    enamelGeometry,
    new THREE.MeshStandardMaterial({
      map: enamelMap,
      normalMap: poolNormals,
      roughness: BADGE_ENAMEL.roughness,
      envMapIntensity: BADGE_ENAMEL.shine,
      transparent: true,
      depthWrite: false,
    }),
  );
  enamel.position.z = floor + BADGE_ENAMEL.above;
  enamel.renderOrder = 3;

  const badge = new THREE.Group();
  badge.add(body, enamel);
  scene.add(badge);

  // Resting, it stands on the clutch and tips onto one edge, so its middle is this far off the
  // paper: the clutch, plus what the tip lifts the far side by.
  const restTilt = { x: rad(BADGE_REST_TILT.x), y: rad(BADGE_REST_TILT.y) };
  const tipLift = (Math.abs(Math.sin(restTilt.x)) * H + Math.abs(Math.sin(restTilt.y)) * W) / 2;

  // Its shadow, drawn once for resting and once for lifted, and cross-faded as it lifts.
  const pad = BADGE_SHADOW_PAD;
  const shadowZ = BADGE_SHADOW.z;
  const shadowGeometry = new THREE.PlaneGeometry(W + pad * 2, H + pad * 2);
  const shadowLayer = (layer: Shadow) => {
    const scale = BADGE_SHADOW.raster;
    const c = document.createElement('canvas');
    c.width = Math.ceil((W + pad * 2) * scale);
    c.height = Math.ceil((H + pad * 2) * scale);
    const ctx = c.getContext('2d')!;
    ctx.scale(scale, scale);
    // The loop is in world units round the middle, y up.
    const toCanvas = (loop: Point[]) => loop.map((p) => ({ x: pad + W / 2 + p.x, y: pad + H / 2 - p.y }));
    blurredFill(ctx, layer.color, layer.blur / 2, scale, () => drawLoop(ctx, toCanvas(edge)));
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(shadowGeometry, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    mesh.renderOrder = 1;
    scene.add(mesh);
    return { mesh, x: layer.x, y: layer.y };
  };
  const contact = shadowLayer(sunShadow(raise + tipLift + T / 2));
  const lifted = shadowLayer(sunShadow(liftHeight));

  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const angle = rad(BADGE_ANGLE);
  const b = { x: options.place.x * rem, y: -options.place.y * rem, vx: 0, vy: 0 };
  const lift = new Spring(0);
  const grow = new Spring(1);
  const leanX = new Spring(0);
  const leanY = new Spring(0);

  // The canvas is a box on the sheet round the badge, like the other objects'. Everything is built
  // at the token sizes the page opened with, and the box scales it by k after a font size change.
  const room = (Math.hypot(W, H) / 2) * Math.max(1, liftScale) + pad;
  const box = createViewBox({
    canvas,
    view,
    obj,
    camera,
    fov: BADGE_FOV,
    depth: BADGE_CAMERA_DEPTH,
    block: BADGE_VIEW_BLOCK,
    spare: BADGE_VIEW_SPARE,
    token: '--badge-height',
    size: H,
    content: () => [b.x - room, b.x + room, b.y - room, b.y + room],
  });

  // How far it reaches from its middle along the sheet's axes, at its largest.
  const reachX = ((Math.abs(Math.cos(angle)) * W + Math.abs(Math.sin(angle)) * H) / 2) * Math.max(1, liftScale);
  const reachY = ((Math.abs(Math.sin(angle)) * W + Math.abs(Math.cos(angle)) * H) / 2) * Math.max(1, liftScale);
  const area = () => sheetArea(box.sheetW, box.sheetH, reachX, reachY);

  // The mug, which the badge meets as a rounded box: the logo's ends are round, so the corner
  // radius is the logo's own curve plus the border.
  const mug = mugCircles(rem);
  const cornerR = Math.min(W / 2, (logo.width / 4) * s + margin);
  function pushOffMug() {
    if (!mugSolid()) return;
    for (const c of mug) {
      const p = pushBoxOffCircle({ x: b.x, y: b.y, hw: W / 2, hh: H / 2, radius: cornerR, angle }, c);
      if (p) bounceOffMug(view.sheet, rem, b, p, c, BADGE_MUG_BOUNCE);
    }
  }
  const glideRules = { friction: BADGE_FRICTION, maxSpeed: BADGE_MAX_SPEED, edgeBounce: BADGE_EDGE_BOUNCE, sleepSpeed: BADGE_SLEEP_SPEED };

  // The pointer, caught on the viewport on the way down like the other objects'.
  const drag = createDrag(view, obj, box, BADGE_DRAG_SMOOTHING);
  let pending: { x: number; y: number; dx: number; dy: number } | null = null;
  let held: { dx: number; dy: number } | null = null;
  let hover = false;

  /** Whether a point on the paper is on the badge, by its real outline. */
  const onBadge = (x: number, y: number) => {
    const c = Math.cos(-angle);
    const sn = Math.sin(-angle);
    const dx = (x - b.x) / grow.value;
    const dy = (y - b.y) / grow.value;
    return inside(edge, dx * c - dy * sn, dx * sn + dy * c);
  };

  obj.press(SHEET_PRESS_ORDER.figmaBadge, (e) => {
    const pt = drag.take(e, (pt) => onBadge(pt.x, pt.y) && pt);
    if (pt) pending = { x: e.clientX, y: e.clientY, dx: b.x - pt.x, dy: b.y - pt.y };
  });

  obj.pointer.on('move', (e) => {
    const pt = drag.move(e);
    if (!pt) return;
    if (pending && drag.moved(e, pending)) {
      held = { dx: pending.dx, dy: pending.dy };
      pending = null;
      b.vx = b.vy = 0;
      lift.target = liftHeight;
      grow.target = liftScale;
      hover = false;
      drag.setCursor('grabbing');
    }
    if (held) {
      drag.track();
    } else if (!pending) {
      if (!drag.canHover(e)) return;
      const was = hover;
      hover = drag.free(e) && onBadge(pt.x, pt.y);
      drag.setCursor(hover ? 'grab' : null);
      if (!was && !hover) return;
    }
    wake();
  });

  drag.onRelease((e) => {
    if (!drag.release(e)) return;
    // A press that never became a drag does nothing: the badge opens nothing.
    if (held) {
      b.x = drag.pointer.x + held.dx;
      b.y = drag.pointer.y + held.dy;
      keepInside(b, area());
      pushOffMug();
      lift.target = 0;
      grow.target = 1;
      held = null;
      const v = obj.reduced() ? { x: 0, y: 0 } : drag.throwSpeed(e, BADGE_MAX_SPEED);
      b.vx = v.x;
      b.vy = v.y;
    }
    pending = null;
    drag.end();
    wake();
  });
  view.viewport.addEventListener('pointerleave', () => {
    if (held || !hover) return;
    hover = false;
    wake();
  });

  function springs(dt: number) {
    const lean = held ? drag.lean(dt) : hover ? hoverLean(drag.pointer.x - b.x, drag.pointer.y - b.y, W / 2, H / 2) : { x: 0, y: 0 };
    leanX.target = rad(lean.x);
    leanY.target = rad(lean.y);
    const moving = stepSprings([lift, grow, leanX, leanY], dt, obj.reduced());
    land(lift, BADGE_BOUNCE);
    return moving;
  }

  function place() {
    const g = grow.value;
    // Picked up, it comes off the clutch and levels out, so the resting tip fades as it lifts.
    const up = clamp(lift.value / liftHeight, 0, 1);
    const tiltX = leanX.value + restTilt.x * (1 - up);
    const tiltY = leanY.value + restTilt.y * (1 - up);
    // Leaning, it rises by its lowest edge's depth so it never dips into the paper.
    const clearance = ((Math.abs(Math.sin(tiltX)) * H + Math.abs(Math.sin(tiltY)) * W) / 2) * g;
    badge.position.set(b.x, b.y, shadowZ + raise * (1 - up) + (T / 2) * g + lift.value + clearance);
    // Turned on the paper first, then leaned along the sheet's own axes.
    badge.rotation.set(tiltX, tiltY, angle);
    badge.scale.setScalar(g);
    for (const sh of [contact, lifted]) {
      sh.mesh.position.set(b.x + sh.x * g, b.y - sh.y * g, shadowZ);
      sh.mesh.rotation.z = angle;
      sh.mesh.scale.setScalar(g);
    }
    contact.mesh.material.opacity = 1 - up;
    lifted.mesh.material.opacity = up;
    contact.mesh.visible = up < 0.999;
    lifted.mesh.visible = up > 0.001;
  }

  function step(dt: number) {
    let moving = !!held;
    if (held) {
      b.x = drag.pointer.x + held.dx;
      b.y = drag.pointer.y + held.dy;
      keepInside(b, area());
      // Carried low, it stops against the mug's side.
      pushOffMug();
    } else if (obj.reduced() && (b.vx || b.vy)) {
      // Reduced motion stops a sliding badge where it is, still on the sheet and off the mug.
      b.vx = b.vy = 0;
      keepInside(b, area());
      pushOffMug();
    } else if ((b.vx || b.vy) && glide(b, dt, glideRules, area(), pushOffMug) > 0) {
      moving = true;
    }
    const springing = springs(dt);
    place();
    box.frame();
    if (!moving && !springing) box.frame(true);
    return moving || springing;
  }

  // A font size change resizes the sheet. A badge past its new edges comes back inside.
  onSheetResize(view, () => {
    box.measure();
    keepInside(b, area());
    pushOffMug();
    box.frame(true, true);
    wake();
  });

  // A lost graphics context comes back with the studio reflection blank, so it's drawn again.
  const restoreStudio = () => {
    studio.dispose();
    studio = makeStudio();
    scene.environment = studio.texture;
  };

  keepInside(b, area());
  pushOffMug();
  place();
  box.frame(true, true);
  await renderer.compileAsync(scene, camera);
  wake();

  await obj.start();
}
