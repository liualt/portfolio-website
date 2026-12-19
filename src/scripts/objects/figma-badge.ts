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
import logoSource from '../../assets/objects/figma-logo.svg?raw';
import { Spring } from '../canvas/spring';
import { mugSolid, pushBoxOffCircle } from '../canvas/physics';
import { createDeskObject } from './desk-object';
import { buildBadge } from './figma-badge/model';
import { drawLoop, inside, outline, readLogo } from './figma-badge/shape';
import { addDeskLight, createStudios, onSheetResize, sheetReady, sunShadow, TurningShadow, type SheetView } from './desk';
import { createViewBox } from './view-box';
import { createDrag, hoverLean, land, stepSprings } from './drag';
import { bounceOffMug, glide, keepInside, mugCircles, sheetArea } from './glide';
import { readLength, readNumber, readValue, rootRem, type Shadow } from '../shared/tokens';
import { SHEET_PRESS_ORDER } from '../../config/canvas';
import { STUDIO_SIZE } from '../../config/desk-objects';
import {
  BADGE_ANGLE,
  BADGE_ANTIALIAS_BELOW,
  BADGE_CAMERA_DEPTH,
  BADGE_BOUNCE,
  BADGE_DRAG_SMOOTHING,
  BADGE_EDGE_BOUNCE,
  BADGE_FILLET,
  BADGE_FOV,
  BADGE_FRICTION,
  BADGE_MAX_BUFFER_PIXELS,
  BADGE_MAX_PIXEL_RATIO,
  BADGE_MAX_PIXEL_RATIO_TOUCH,
  BADGE_MAX_SPEED,
  BADGE_MUG_BOUNCE,
  BADGE_PAN_QUIET,
  BADGE_REST_TILT,
  BADGE_SHADOW_Z,
  BADGE_SLEEP_SPEED,
  BADGE_STUDIO,
  BADGE_VIEW_BLOCK,
  BADGE_VIEW_SPARE,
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
    maxRatioTouch: BADGE_MAX_PIXEL_RATIO_TOUCH,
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
  const restoreStudio = createStudios(
    renderer,
    { badge: { background: readValue('--badge-studio'), panels: BADGE_STUDIO, size: STUDIO_SIZE['figma-badge'] } },
    (maps) => {
      scene.environment = maps.badge;
    },
  );
  const camera = new THREE.PerspectiveCamera(BADGE_FOV, 1, 1, 10);
  // The same light as the other objects: it adds up to π on a face looking up, which shows the
  // printed colours exactly as the logo file has them.
  const light = addDeskLight(scene);

  // The body and the enamel, from the logo file's own curves (figma-badge/model.ts).
  const badge = buildBadge(renderer, logo, { s, H, T, margin, line }, light);
  scene.add(badge);

  // Resting, it stands on the clutch and tips onto one edge, so its middle is this far off the
  // paper: the clutch, plus what the tip lifts the far side by.
  const restTilt = { x: rad(BADGE_REST_TILT.x), y: rad(BADGE_REST_TILT.y) };
  const tipLift = (Math.abs(Math.sin(restTilt.x)) * H + Math.abs(Math.sin(restTilt.y)) * W) / 2;

  // Its shadow, drawn once for resting and once for lifted, and cross-faded as it lifts. It falls
  // from the traced outline, which is in world units round the middle with y up, so it's flipped
  // for the picture.
  const shadowZ = BADGE_SHADOW_Z;
  const shadowOutline = edge.map((p) => ({ x: p.x, y: -p.y }));
  const shadowLayer = (layer: Shadow) => {
    const shadow = new TurningShadow(W, H, [layer], (ctx) => drawLoop(ctx, shadowOutline));
    shadow.renderOrder = 1;
    scene.add(...shadow.meshes);
    return shadow;
  };
  const contact = shadowLayer(sunShadow(raise + tipLift + T / 2));
  const lifted = shadowLayer(sunShadow(liftHeight));

  const rem = rootRem();
  const angle = rad(BADGE_ANGLE);
  const b = { x: options.place.x * rem, y: -options.place.y * rem, vx: 0, vy: 0 };
  const lift = new Spring(0);
  const grow = new Spring(1);
  const leanX = new Spring(0);
  const leanY = new Spring(0);

  // The canvas is a box on the sheet round the badge, like the other objects'. Everything is built
  // at the token sizes the page opened with, and the box scales it by k after a font size change.
  const room = (Math.hypot(W, H) / 2 + Math.max(contact.reach, lifted.reach)) * Math.max(1, liftScale);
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
    for (const sh of [contact, lifted]) sh.place(b.x, b.y, shadowZ, angle, g);
    contact.opacity = 1 - up;
    lifted.opacity = up;
    contact.visible = up < 0.999;
    lifted.visible = up > 0.001;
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

  keepInside(b, area());
  pushOffMug();
  place();
  box.frame(true, true);
  await renderer.compileAsync(scene, camera);
  wake();

  await obj.start();
}
