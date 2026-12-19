// Helpers shared by the 3D objects that lie on the paper. Each object builds its own scene, but
// they draw shadows, rounded outlines and studio reflections the same way, so they look like they
// sit on the same desk under the same light.

import * as THREE from 'three';
import { readLength, readNumber, readValue, type Shadow } from '../shared/tokens';
import { DESK_LIGHT, SHADOW_RASTER } from '../../config/desk-objects';
import { CANVAS_NO_PAN } from '../../config/canvas';

const rad = THREE.MathUtils.degToRad;

/**
 * Fill a shape blurred by `deviation` px. Safari ignores the canvas `filter`, so the blur comes
 * from the canvas shadow instead: the shape is drawn far off to the side and only its shadow is
 * cast back into place. Shadows ignore the canvas transform, so `scale` sizes them by hand.
 */
export function blurredFill(ctx: CanvasRenderingContext2D, color: string, deviation: number, scale: number, shape: () => void) {
  const away = 10000;
  ctx.save();
  ctx.translate(-away, 0);
  ctx.shadowColor = color;
  ctx.shadowBlur = deviation * 2 * scale;
  ctx.shadowOffsetX = away * scale;
  ctx.fillStyle = 'black';
  ctx.beginPath();
  shape();
  ctx.fill();
  ctx.restore();
}

/**
 * The one sun over the sheet, from --sun-x and --sun-y in tokens.css: a direction with x right,
 * y up the page and z up off the paper. It isn't normalised.
 */
export function sun() {
  return { x: readNumber('--sun-x'), y: readNumber('--sun-y'), z: 1 };
}

/**
 * Light a scene the way every object on the desk is lit: a little from all round and the rest
 * from the one sun, adding up to π (DESK_LIGHT). The sun is a direction, so it never needs to
 * follow the object. Returns the sun's direction for anything shaded by hand.
 */
export function addDeskLight(scene: THREE.Scene) {
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI * DESK_LIGHT.ambient));
  const light = sun();
  const directional = new THREE.DirectionalLight(0xffffff, Math.PI * DESK_LIGHT.sun);
  directional.position.set(light.x, light.y, light.z);
  scene.add(directional);
  return light;
}

/** Presses and hovers on these belong to them, even where an object lies underneath. */
export const NOT_OURS = `${CANVAS_NO_PAN}, [data-card], dialog`;

/**
 * The one shadow on the sheet, read from the tokens once: shadowRule()(height) is what something
 * `height` CSS px off the paper casts. It falls away from the sun by the height (plus
 * --shadow-rest) times --shadow-length, and its blur grows with the height. x and y are in screen
 * directions (y down), and the blur is a CSS blur radius, as in a box-shadow, so it matches the
 * --shadow-lifted token the prints use. Keep the rule when it's needed every frame, since reading
 * the tokens again each time is slow.
 */
export function shadowRule() {
  const light = sun();
  const rest = readLength('--shadow-rest');
  const length = readNumber('--shadow-length');
  const blur = readLength('--shadow-blur');
  const soften = readNumber('--shadow-soften');
  const color = readValue('--shadow-color');
  return (height: number): Shadow => {
    // Nothing lies perfectly flat, so everything casts from a little higher than it is.
    const h = height + rest;
    return { x: (-light.x / light.z) * length * h, y: (light.y / light.z) * length * h, blur: blur + soften * h, spread: 0, color };
  };
}

/** The one shadow for a single height, for things drawn once. */
export const sunShadow = (height: number) => shadowRule()(height);

/**
 * Any CSS colour, such as the shadow's, split into a three.js colour and its alpha. The browser
 * reads it by painting one pixel, so hex, rgb() with percentages and named colours all work.
 */
export function splitAlpha(css: string) {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  ctx.canvas.width = ctx.canvas.height = 1;
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return { color: new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace), alpha: a / 255 };
}

/** A rounded rectangle path centred on (cx, cy). */
export function roundedRect(path: THREE.Path, w: number, h: number, r: number, cx = 0, cy = 0) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  // Circular corners drawn with cubic curves, so they're round rather than the slightly pinched
  // shape a quadratic curve gives.
  const k = r * 0.4477;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.bezierCurveTo(x + w - k, y, x + w, y + k, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.bezierCurveTo(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.bezierCurveTo(x + k, y + h, x, y + h - k, x, y + h - r);
  path.lineTo(x, y + r);
  path.bezierCurveTo(x, y + k, x + k, y, x + r, y);
  return path;
}

/**
 * Traces an object's outline for its shadow: centred on (0, 0) in CSS px, y down, grown by `grow`
 * (a shadow's spread).
 */
export type ShadowOutline = (ctx: CanvasRenderingContext2D, grow: number) => void;

/** A rounded rectangle's outline, for a shadow. */
export const roundedOutline =
  (w: number, h: number, r: number): ShadowOutline =>
  (ctx, grow) =>
    ctx.roundRect(-w / 2 - grow, -h / 2 - grow, w + grow * 2, h + grow * 2, Math.max(0, r + grow));

/**
 * How far a shadow's blur reaches past its outline. A CSS blur radius is two standard deviations,
 * and three deviations out the blur adds less than a tenth of a grey level, so nothing past that
 * shows.
 */
const shadowFeather = (s: Shadow) => s.spread + s.blur * 1.5;

/** How far a shadow reaches past its object's outline on the paper, its offset from the sun included. */
export const shadowReach = (s: Shadow) => Math.max(Math.abs(s.x), Math.abs(s.y)) + shadowFeather(s);

/**
 * Texture pixels per CSS px for a shadow this soft. A blur has no fine detail, so drawn with a
 * pixel or so per standard deviation and smoothed back up by the GPU, it looks the same as one
 * drawn at full resolution. A lifted shadow is soft enough to need a sixteenth of the pixels.
 */
const shadowRaster = (layers: Shadow[]) =>
  THREE.MathUtils.clamp(SHADOW_RASTER.perDeviation / Math.min(...layers.map((s) => Math.max(s.blur / 2, 1e-3))), SHADOW_RASTER.min, SHADOW_RASTER.max);

/**
 * A shadow drawn once into a texture, the same way the lifted prints' CSS shadow is drawn once.
 * Only its opacity changes as the object lifts. The texture leaves just enough room round the
 * outline for the blur and the offsets, and `width` and `height` are the CSS px it covers, centred
 * on the object. Everything outside the outline's blur would only be transparent pixels for the
 * GPU to blend on every frame.
 */
export function shadowTexture(w: number, h: number, layers: Shadow[], outline: ShadowOutline) {
  const pad = Math.ceil(Math.max(...layers.map(shadowReach)));
  const width = w + pad * 2;
  const height = h + pad * 2;
  const raster = shadowRaster(layers);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * raster);
  canvas.height = Math.ceil(height * raster);
  const ctx = canvas.getContext('2d')!;
  // The exact scale after rounding the canvas up to whole pixels. blurredFill casts the shadow
  // back from 10000 px away by hand, so even a hair's difference from the drawing's own scale
  // would land it pixels off.
  const scale = canvas.width / width;
  ctx.setTransform(scale, 0, 0, canvas.height / height, canvas.width / 2, canvas.height / 2);
  for (const s of layers) {
    blurredFill(ctx, s.color, s.blur / 2, scale, () => {
      ctx.save();
      ctx.translate(s.x, s.y);
      outline(ctx, s.spread);
      ctx.restore();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // A blur has nothing fine enough to flicker when it's drawn smaller, so it needs no mipmaps.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return { texture, width, height };
}

/** A flat shadow on the paper that doesn't turn, as a mesh ready to place. */
export function shadowMesh(w: number, h: number, layers: Shadow[], outline: ShadowOutline) {
  const { texture, width, height } = shadowTexture(w, h, layers, outline);
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
}

/**
 * A drawn shadow for an object that turns. The sun doesn't turn with the object, so each layer is
 * drawn centred and moved by its own offset on the paper, not inside the picture: the shadow falls
 * down and to the right however the object lies, the way the prints' CSS shadows do. One quad per
 * layer, so the cost is a quad or two more than a single picture.
 */
export class TurningShadow {
  readonly meshes: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  /** How far the shadow reaches past the object's outline, at rest size. */
  readonly reach: number;
  private readonly offsets: { x: number; y: number }[];

  constructor(w: number, h: number, layers: Shadow[], outline: ShadowOutline) {
    this.offsets = layers.map((s) => ({ x: s.x, y: s.y }));
    this.reach = Math.max(...layers.map(shadowReach));
    this.meshes = layers.map((s) => shadowMesh(w, h, [{ ...s, x: 0, y: 0 }], outline));
  }

  /** Put it under an object whose middle is at (x, y) in the world, turned by `angle`. */
  place(x: number, y: number, z: number, angle = 0, scale = 1) {
    this.meshes.forEach((m, i) => {
      // Down the page on screen is down in y in the world.
      m.position.set(x + this.offsets[i].x * scale, y - this.offsets[i].y * scale, z);
      m.rotation.z = angle;
      m.scale.setScalar(scale);
    });
  }

  set opacity(value: number) {
    for (const m of this.meshes) m.material.opacity = value;
  }

  set visible(value: boolean) {
    for (const m of this.meshes) m.visible = value;
  }

  set renderOrder(value: number) {
    for (const m of this.meshes) m.renderOrder = value;
  }
}

/**
 * One soft box in a studio: `angle` degrees off straight up, towards `bearing` degrees (0 is up
 * the page, 90 is to the right), `w` by `h` degrees in size, at `power` times white at its
 * brightest, turned by `spin` degrees.
 */
export interface Panel {
  angle: number;
  bearing: number;
  w: number;
  h: number;
  power: number;
  spin?: number;
}

/**
 * One soft box's picture, drawn once for every room: bright in the middle and feathered out to
 * the dark room, so a reflection crossing a surface fades in and out instead of cutting across it.
 */
let glow: HTMLCanvasElement | null = null;
function softBox() {
  if (glow) return glow;
  glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  const ctx = glow.getContext('2d')!;
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, 128, 128);
  blurredFill(ctx, 'white', 22, 1, () => ctx.roundRect(40, 40, 48, 48, 18));
  return glow;
}

/**
 * What glossy plastic and metal reflect. Real product shots are lit with a few soft boxes in a
 * dark room, so a glossy surface only shines where a box is reflected and keeps its true colour
 * everywhere else. Built in code, so there's no image to download. `background` is the room's
 * colour, and the panels are added in the order given. `size` is the px per cube face it's drawn at.
 */
export function studioEnvironment(pmrem: THREE.PMREMGenerator, background: string, panels: Panel[], size = 256) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(background);
  const plane = new THREE.PlaneGeometry(1, 1);
  const materials: THREE.Material[] = [];
  const glowMap = new THREE.CanvasTexture(softBox());
  for (const { angle, bearing, w, h, power, spin = 0 } of panels) {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), map: glowMap, side: THREE.DoubleSide });
    materials.push(material);
    const mesh = new THREE.Mesh(plane, material);
    const a = rad(angle);
    const b = rad(bearing);
    const d = 20;
    mesh.position.set(Math.sin(a) * Math.sin(b) * d, Math.sin(a) * Math.cos(b) * d, Math.cos(a) * d);
    mesh.scale.set(d * rad(w), d * rad(h), 1);
    mesh.lookAt(0, 0, 0);
    mesh.rotateZ(rad(spin));
    room.add(mesh);
  }
  try {
    return pmrem.fromScene(room, 0.02, 0.1, 100, { size });
  } finally {
    plane.dispose();
    glowMap.dispose();
    materials.forEach((m) => m.dispose());
  }
}

/** A studio room, as studioEnvironment draws it: its colour, its soft boxes and px per cube face. */
export interface Studio {
  background: string;
  panels: Panel[];
  size: number;
}

/**
 * Draw an object's studio reflections with one generator and hand them to `apply`, which puts
 * them on the scene and the materials. Returns a function that draws them again: a lost graphics
 * context comes back with them blank, since they were drawn on the GPU.
 */
export function createStudios<K extends string>(renderer: THREE.WebGLRenderer, rooms: Record<K, Studio>, apply: (maps: Record<K, THREE.Texture>) => void) {
  let targets: THREE.WebGLRenderTarget[] = [];
  const draw = () => {
    targets.forEach((t) => t.dispose());
    targets = [];
    const pmrem = new THREE.PMREMGenerator(renderer);
    const names = Object.keys(rooms) as K[];
    const built: THREE.WebGLRenderTarget[] = [];
    try {
      for (const name of names) built.push(studioEnvironment(pmrem, rooms[name].background, rooms[name].panels, rooms[name].size));
    } catch (err) {
      built.forEach((t) => t.dispose());
      throw err;
    } finally {
      pmrem.dispose();
    }
    targets = built;
    apply(Object.fromEntries(names.map((name, i) => [name, targets[i].texture])) as Record<K, THREE.Texture>);
  };
  draw();
  return draw;
}

/**
 * The sheet a desk object lies on and how it's panned. On the canvas page it's the panned sheet;
 * on a test page it's the page itself.
 */
export interface SheetView {
  /** The fixed box the sheet is panned inside. Presses on the object are caught here. */
  viewport: HTMLElement;
  /** The sheet itself, which the canvas sits in. The object stays inside it. */
  sheet: HTMLElement;
  /** The sheet's pan in viewport px and its scale. */
  state: () => { x: number; y: number; scale: number };
  /** Calls back on every pan, pinch and resize, in the frame the sheet moves. May return an unsubscribe function. */
  onChange: (callback: () => void) => (() => void) | void;
}

/** Wait until the sheet and viewport have a size. A sheet that isn't laid out yet has none. */
export async function sheetReady(view: SheetView) {
  const ready = () => view.sheet.offsetWidth && view.viewport.clientWidth;
  if (ready()) return;
  await new Promise<void>((resolve) => {
    const wait = new ResizeObserver(() => {
      if (!ready()) return;
      wait.disconnect();
      resolve();
    });
    wait.observe(view.sheet);
    wait.observe(view.viewport);
  });
}

const pressQueues = new WeakMap<HTMLElement, { order: number; handle: (e: PointerEvent) => void }[]>();

/**
 * Catch presses on the viewport on their way down, for an object on the sheet. Where objects
 * overlap, the one drawn on top must win, and a capture listener's place in line would otherwise
 * be whichever object finished loading first. So every object goes through one listener, in
 * `order`, highest first. An object that takes a press calls `preventDefault()`, and the rest
 * leave a press that's already taken.
 */
export function onSheetPress(viewport: HTMLElement, order: number, handle: (e: PointerEvent) => void) {
  let queue = pressQueues.get(viewport);
  if (!queue) {
    const list: { order: number; handle: (e: PointerEvent) => void }[] = [];
    queue = list;
    pressQueues.set(viewport, list);
    viewport.addEventListener(
      'pointerdown',
      (e) => {
        // One object going wrong mustn't stop the others under it hearing the press.
        for (const q of list) {
          try {
            q.handle(e);
          } catch (err) {
            reportError(err);
          }
        }
      },
      { capture: true },
    );
  }
  queue.push({ order, handle });
  queue.sort((a, b) => b.order - a.order);
}

const cursors = new WeakMap<HTMLElement, { rest: string; owner: object | null }>();

/**
 * The viewport's cursor, shared by the objects on the sheet. Each sets it for its own parts and
 * hands it back with `null`, which only puts back the sheet's own cursor if this object was the one
 * that last set it. Without this, an object the pointer had just left reset the cursor another had
 * just set.
 */
export function sheetCursor(viewport: HTMLElement) {
  let shared = cursors.get(viewport);
  if (!shared) {
    shared = { rest: viewport.style.cursor, owner: null };
    cursors.set(viewport, shared);
  }
  const s = shared;
  const me = {};
  return (cursor: string | null) => {
    if (cursor) {
      s.owner = me;
      if (viewport.style.cursor !== cursor) viewport.style.cursor = cursor;
    } else if (s.owner === me) {
      s.owner = null;
      viewport.style.cursor = s.rest;
    }
  };
}

/** Call `resized` when the sheet changes size, as it does with the browser's font size. */
export function onSheetResize(view: SheetView, resized: () => void) {
  let size = `${view.sheet.offsetWidth}x${view.sheet.offsetHeight}`;
  // The observer also reports once when it starts, which is skipped, since nothing has changed.
  new ResizeObserver(() => {
    const now = `${view.sheet.offsetWidth}x${view.sheet.offsetHeight}`;
    if (now === size) return;
    size = now;
    resized();
  }).observe(view.sheet);
}

/** Turn an angle difference into the short way round, between -π and π. */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
