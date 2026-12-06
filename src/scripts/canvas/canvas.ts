// Panning for a bounded sheet inside a fixed viewport. The sheet opens at the opening scale the page
// passes in (CANVAS_SCALE, or less on a small screen). With a mouse or trackpad it never zooms, and browser zoom (Ctrl + scroll, Ctrl + plus) is left alone, so it keeps
// working. On touch screens two fingers can pinch it larger, up to CANVAS_TOUCH_MAX_SCALE.
// The sheet is real DOM moved with a CSS transform, so text stays selectable and focus stays visible.
//
// Input:
//   wheel / two-finger scroll   pan (Shift turns vertical wheel into horizontal)
//   drag (mouse, pen, touch)    pan, with a little momentum on release. A press that starts on a
//                               work card drags the card instead (cards.ts)
//   two-finger touch            pan, and pinch between the opening scale and CANVAS_TOUCH_MAX_SCALE
//   arrow keys                  pan (Shift pans further)
//   0 or Home                   back to the middle at the opening scale

import { CANVAS_NO_PAN, CANVAS_SCALE, CANVAS_TOUCH_MAX_SCALE, PAN_PHYSICS } from '../../config/canvas';
import { onTokensChange, readLength } from '../shared/tokens';
import { band, glideAt, glideDistance, releaseVelocity, springAt, unband, type Sample } from './pan-physics';

export interface CanvasState {
  x: number;
  y: number;
  scale: number;
}

export interface CanvasOptions {
  /** How much black may show past the sheet edge, in px. Defaults to the --canvas-edge token. */
  edge?: number;
  /** Element to centre on at load and on "back to the middle". Defaults to the sheet centre. */
  start?: HTMLElement | null;
  onChange?: (state: CanvasState) => void;
  /**
   * Remember where the visitor was in sessionStorage under this key when they leave, and put
   * them back there when they return. The spot is kept as a point on the sheet, so it still
   * lands in the right place if the window has been resized, along with any pinch.
   */
  restoreKey?: string;
  /** The saved spot is only used when this returns true. Anything else opens on the start element. */
  restoreWhen?: () => boolean;
  /**
   * On a trial page, the places a flick can come to rest on, as boxes in viewport px (the name, each
   * section of work). Asked for at each release.
   */
  snapTo?: () => DOMRect[];
  /** The scale the sheet opens at, and the smallest a pinch can go. Defaults to CANVAS_SCALE. Small screens open smaller. */
  scale?: number;
}

export function createCanvas(viewport: HTMLElement, sheet: HTMLElement, options: CanvasOptions = {}) {
  // Lengths written in rem in tokens.css, read back as pixels. They're read again whenever the
  // window or the browser font size changes.
  let edge = 0;
  let keyStep = 0;
  let keyStepLarge = 0;
  let fitMargin = 0;
  const readTokens = () => {
    edge = options.edge ?? readLength('--canvas-edge');
    keyStep = readLength('--canvas-key-step');
    keyStepLarge = readLength('--canvas-key-step-large');
    fitMargin = readLength('--canvas-fit-margin');
  };
  readTokens();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const openScale = options.scale ?? CANVAS_SCALE;

  let x = 0;
  let y = 0;
  let scale = openScale;
  let vw = 0;
  let vh = 0;
  let sw = 0;
  let sh = 0;

  const measure = () => {
    vw = viewport.clientWidth;
    vh = viewport.clientHeight;
    sw = sheet.offsetWidth;
    sh = sheet.offsetHeight;
  };

  // Keep the sheet on screen. If it fits the screen on this axis, centre it.
  const clampAxis = (pos: number, view: number, size: number) => {
    const scaled = size * scale;
    if (scaled <= view) return (view - scaled) / 2;
    return Math.min(edge, Math.max(view - scaled - edge, pos));
  };

  // Wheel and pointer events can fire several times a frame, so only write the transform once per frame.
  // Positions are rounded to whole device pixels: a sheet sitting between pixels gets resampled
  // every frame, and its text and images shimmer while it moves.
  let frame = 0;
  const snap = (v: number) => Math.round(v * devicePixelRatio) / devicePixelRatio;
  const render = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    sheet.style.transform = `translate3d(${snap(x)}px, ${snap(y)}px, 0) scale(${scale})`;
    options.onChange?.({ x, y, scale });
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(render);
  };

  // The sheet stays on its own GPU layer for good, through will-change in the CSS of each page
  // that uses this (Home.astro), so panning only moves a picture that was drawn
  // once. Switching the layer off between pans, as this used to,
  // made the browser redraw the whole sheet at the start of every pan, which is what stuttered.
  // The one time it must be redrawn is after a pinch changes the scale, or the text stays blurry
  // at the old size. Dropping the layer for a frame makes the browser draw it again, sharp.
  let resharpen = 0;
  const redrawSharp = () => {
    clearTimeout(resharpen);
    resharpen = window.setTimeout(() => {
      sheet.style.willChange = 'auto';
      // Two frames: the first draws without the layer, the second puts it back at the new scale.
      requestAnimationFrame(() => requestAnimationFrame(() => (sheet.style.willChange = '')));
    }, 150);
  };

  const set = (nx: number, ny: number) => {
    x = clampAxis(nx, vw, sw);
    y = clampAxis(ny, vh, sh);
    schedule();
  };

  /** Pinch zoom by a factor, keeping the point (cx, cy) in viewport px still. Touch only. */
  const zoomAt = (factor: number, cx: number, cy: number) => {
    const ns = Math.min(CANVAS_TOUCH_MAX_SCALE, Math.max(openScale, scale * factor));
    const k = ns / scale;
    scale = ns;
    // The pinch works on the pull, so a sheet stretched past its edge stays stretched under the
    // fingers instead of jumping back to the edge.
    follow(cx - (cx - pull.x) * k, cy - (cy - pull.y) * k);
    redrawSharp();
  };

  /** Put sheet point (px, py) in the middle of the screen, optionally gliding there on a spring. */
  const centreOn = (px: number, py: number, smooth = false) => {
    const tx = clampAxis(vw / 2 - px * scale, vw, sw);
    const ty = clampAxis(vh / 2 - py * scale, vh, sh);
    if (!smooth || reduceMotion.matches) return set(tx, ty);
    const now = performance.now();
    runMotion(springTo(tx, x, 0, now, P.snapResponse), springTo(ty, y, 0, now, P.snapResponse));
  };

  const sheetPointOf = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const v = viewport.getBoundingClientRect();
    return {
      x: (r.left + r.width / 2 - v.left - x) / scale,
      y: (r.top + r.height / 2 - v.top - y) / scale,
    };
  };

  const recentre = (smooth = false) => {
    stopMomentum();
    // Measure first, at whatever scale is showing, then go back to the opening scale.
    const p = options.start ? sheetPointOf(options.start) : { x: sw / 2, y: sh / 2 };
    const scaled = scale !== openScale;
    scale = openScale;
    centreOn(p.x, p.y, smooth && !scaled);
    if (scaled) redrawSharp();
  };

  // After a drag or wheel notch the sheet glides on closed-form physics (pan-physics.ts). Each
  // axis moves on its own: gliding, springing to a spot, or at rest. Each motion is worked out
  // from when it started, so a slow frame doesn't change where it lands.
  let momentum = 0;
  const stopMomentum = () => {
    cancelAnimationFrame(momentum);
    momentum = 0;
    wheelTo = null;
  };
  const P = PAN_PHYSICS;
  type Motion = { kind: 'glide'; t0: number; p0: number; v0: number } | { kind: 'spring'; t0: number; to: number; x0: number; v0: number; response: number } | null;
  const bounds = (view: number, size: number) => {
    const scaled = size * scale;
    if (scaled <= view) return [(view - scaled) / 2, (view - scaled) / 2];
    return [view - scaled - edge, edge];
  };
  const springTo = (to: number, p: number, v: number, now: number, response: number): Motion => ({ kind: 'spring', t0: now, to, x0: p - to, v0: v, response });
  // A glide, or a spring back if the sheet is already past its edge.
  const motionFrom = (p: number, v: number, lo: number, hi: number, now: number): Motion => {
    if (p > hi) return springTo(hi, p, v, now, P.bounceResponse);
    if (p < lo) return springTo(lo, p, v, now, P.bounceResponse);
    return Math.abs(v) < P.stopSpeed ? null : { kind: 'glide', t0: now, p0: p, v0: v };
  };
  const advance = (m: Motion, now: number, lo: number, hi: number, set: (p: number) => void): Motion => {
    if (!m) return null;
    const t = Math.max(0, now - m.t0);
    if (m.kind === 'glide') {
      const { p, v } = glideAt(m.p0, m.v0, t, P.decay);
      set(p);
      // Past the edge the glide hands its speed to the spring back, as a scroll view bounces.
      if (p > hi || p < lo) return springTo(p > hi ? hi : lo, p, v, now, P.bounceResponse);
      return Math.abs(v) < P.stopSpeed ? null : m;
    }
    const { p, v } = springAt(m.to, m.x0, m.v0, t, m.response);
    if (Math.abs(p - m.to) < 0.25 && Math.abs(v) < P.stopSpeed) {
      set(m.to);
      return null;
    }
    set(p);
    return m;
  };
  const runMotion = (mx: Motion, my: Motion) => {
    stopMomentum();
    if (!mx && !my) return;
    const step = (now: number) => {
      const [lx, hx] = bounds(vw, sw);
      const [ly, hy] = bounds(vh, sh);
      mx = advance(mx, now, lx, hx, (p) => (x = p));
      my = advance(my, now, ly, hy, (p) => (y = p));
      render();
      momentum = mx || my ? requestAnimationFrame(step) : 0;
    };
    momentum = requestAnimationFrame(step);
  };

  /** Let go of the sheet at `vx`, `vy` px per ms: glide, snap to a spot, or spring back from the edge. */
  const releaseTrial = (vx: number, vy: number) => {
    // Draw any move still waiting for its frame first. The snap spots are measured from the page
    // as drawn, and they're combined with x and y, so the two must agree.
    if (frame) render();
    const [lx, hx] = bounds(vw, sw);
    const [ly, hy] = bounds(vh, sh);
    if (reduceMotion.matches) return set(x, y);
    const now = performance.now();
    const speed = Math.hypot(vx, vy);
    if (speed > P.maxSpeed) {
      vx *= P.maxSpeed / speed;
      vy *= P.maxSpeed / speed;
    }
    const inside = x >= lx && x <= hx && y >= ly && y <= hy;
    // Where the flick would come to rest, and whether a spot is close enough to carry on into.
    const short = Math.min(vw, vh);
    const ex = x + glideDistance(vx, P.decay);
    const ey = y + glideDistance(vy, P.decay);
    if (inside && options.snapTo && Math.hypot(ex - x, ey - y) > short * P.snapMinTravel) {
      const clamp = (p: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, p));
      let best: { x: number; y: number; d: number } | null = null;
      for (const r of options.snapTo()) {
        // The sheet position that centres this box. Its box moves with the sheet, so it's measured
        // from where the sheet is now.
        const tx = clamp(x + vw / 2 - (r.left + r.width / 2), lx, hx);
        const ty = clamp(y + vh / 2 - (r.top + r.height / 2), ly, hy);
        const d = Math.hypot(tx - ex, ty - ey);
        if (d < short * P.snapRadius && (!best || d < best.d)) best = { x: tx, y: ty, d };
      }
      if (best) return runMotion(springTo(best.x, x, vx, now, P.snapResponse), springTo(best.y, y, vy, now, P.snapResponse));
    }
    runMotion(motionFrom(x, vx, lx, hx, now), motionFrom(y, vy, ly, hy, now));
  };

  // A mouse wheel's notches glide to their spot instead of jumping 100 px at a time (trial).
  let wheelTo: { x: number; y: number } | null = null;
  const wheelGlide = (dx: number, dy: number) => {
    const base = wheelTo ?? { x, y };
    const [lx, hx] = bounds(vw, sw);
    const [ly, hy] = bounds(vh, sh);
    wheelTo = { x: Math.min(hx, Math.max(lx, base.x - dx)), y: Math.min(hy, Math.max(ly, base.y - dy)) };
    if (reduceMotion.matches) {
      x = wheelTo.x;
      y = wheelTo.y;
      wheelTo = null;
      return schedule();
    }
    if (momentum) return;
    let last = performance.now();
    const step = (now: number) => {
      const target = wheelTo;
      if (!target) return;
      const k = 1 - Math.exp(-Math.max(0, now - last) / P.wheelSmoothing);
      last = now;
      x += (target.x - x) * k;
      y += (target.y - y) * k;
      if (Math.abs(target.x - x) < 0.25 && Math.abs(target.y - y) < 0.25) {
        x = target.x;
        y = target.y;
        wheelTo = null;
      }
      render();
      momentum = wheelTo ? requestAnimationFrame(step) : 0;
    };
    momentum = requestAnimationFrame(step);
  };

  // Wheel and trackpad scroll pan. Ctrl or Cmd + wheel (and trackpad pinch, which browsers send
  // the same way) is browser zoom, so it's left for the browser to handle.
  viewport.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      // deltaMode is read before the deltas: Firefox then reports a wheel's notches in lines.
      const mode = e.deltaMode;
      const unit = mode === 1 ? 16 : mode === 2 ? vh : 1;
      let dx = e.deltaX * unit;
      let dy = e.deltaY * unit;
      if (e.shiftKey && dx === 0) {
        dx = dy;
        dy = 0;
      }
      if (mode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= P.wheelNotch)) {
        // A wheel notch joins any glide already going, so spinning the wheel keeps adding to it.
        if (!wheelTo) stopMomentum();
        return wheelGlide(dx, dy);
      }
      // A trackpad's step while a notch is still gliding (a fast swipe can send both kinds) moves the
      // sheet and the glide's goal alike, so the rest of the glide isn't lost.
      if (wheelTo) {
        const [lx, hx] = bounds(vw, sw);
        const [ly, hy] = bounds(vh, sh);
        wheelTo = { x: Math.min(hx, Math.max(lx, wheelTo.x - dx)), y: Math.min(hy, Math.max(ly, wheelTo.y - dy)) };
        set(x - dx, y - dy);
        return;
      }
      stopMomentum();
      set(x - dx, y - dy);
    },
    { passive: false },
  );

  // Pointer events cover mouse, pen and touch in one go. Two fingers pan by their midpoint.
  // A finger on a card is noted too (`onCard`) but never pans alone, since cards.ts drags the card
  // with it. It's only there so a second finger makes a pinch: a print is two thirds of a phone's
  // width, so a pinch often starts on one. cards.ts drops the finger here once it lifts the card.
  const pointers = new Map<number, { x: number; y: number; touch: boolean; onCard: boolean }>();
  // The pointer's recent positions for the least-squares velocity fit, and the pull behind a drag
  // past the edge, which the rubber band shows less of.
  let track: Sample[] = [];
  let pull = { x: 0, y: 0 };


  // The pull that shows the sheet where it is now, so a press on a sheet that's springing back
  // from its edge picks it up there without a jump.
  const grab = () => {
    const [lx, hx] = bounds(vw, sw);
    const [ly, hy] = bounds(vh, sh);
    pull = { x: unband(x, lx, hx, vw, P.rubber), y: unband(y, ly, hy, vh, P.rubber) };
  };
  /** Follow a pull to (nx, ny), shown through the rubber band past the edges. */
  const follow = (nx: number, ny: number) => {
    const [lx, hx] = bounds(vw, sw);
    const [ly, hy] = bounds(vh, sh);
    pull = { x: nx, y: ny };
    x = band(nx, lx, hx, vw, P.rubber);
    y = band(ny, ly, hy, vh, P.rubber);
    schedule();
  };

  viewport.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Any press stops a glide, even one on a card or a button. Otherwise the sheet keeps sliding
    // under a card that's being dragged, and the card drifts away from the pointer.
    stopMomentum();
    // A press the sheet doesn't follow still stopped any spring back from the edge above, so send
    // the sheet back inside its edges rather than leaving it over the black.
    const notMine = () => {
      releaseTrial(0, 0);
    };
    // A 3D object on the sheet, such as the ID card, cancels the press it takes for itself. It
    // still reaches here so the glide above stops under it.
    if (e.defaultPrevented) return notMine();
    // A press on a card drags the card, so the sheet doesn't pan with it.
    const blocker = (e.target as Element).closest(CANVAS_NO_PAN);
    const onCard = e.pointerType === 'touch' && !!blocker?.matches('[data-card]');
    if (blocker && !onCard) return notMine();
    if (!onCard) viewport.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', onCard });
    track = [];
    grab();
    viewport.classList.add('is-panning');
  });

  viewport.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;

    if (pointers.size === 1) {
      if (prev.onCard) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });
      follow(pull.x + dx, pull.y + dy);
      // Browsers can merge several moves into one event. The merged ones give the fit the
      // pointer's real path, at its own timings.
      const moves = e.getCoalescedEvents?.() ?? [];
      for (const m of moves.length ? moves : [e]) track.push({ t: m.timeStamp, x: m.clientX, y: m.clientY });
      const newest = track[track.length - 1].t;
      track = track.filter((s) => newest - s.t <= P.velocityWindow);
      return;
    }

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const midBefore = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distBefore = Math.hypot(a.x - b.x, a.y - b.y);
      pointers.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });
      const [c, d] = [...pointers.values()];
      const midAfter = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
      follow(pull.x + midAfter.x - midBefore.x, pull.y + midAfter.y - midBefore.y);
      // Only fingers zoom. A mouse and a pen together shouldn't.
      if (c.touch && d.touch && distBefore > 0) {
        const v = viewport.getBoundingClientRect();
        zoomAt(Math.hypot(c.x - d.x, c.y - d.y) / distBefore, midAfter.x - v.left, midAfter.y - v.top);
      }
    }
  });

  const release = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size > 0) {
      track = [];
      grab();
      return;
    }
    viewport.classList.remove('is-panning');
    // A pointer that rested before lifting has stopped, so the sheet stays put, and springs back
    // if it was pulled past its edge.
    const last = track[track.length - 1];
    const moving = last && e.timeStamp - last.t <= P.stoppedAfter;
    const v = moving ? releaseVelocity(track) : { x: 0, y: 0 };
    track = [];
    releaseTrial(v.x, v.y);
  };
  viewport.addEventListener('pointerup', release);
  viewport.addEventListener('pointercancel', release);

  // Keyboard controls. These stay out of the way while someone is typing in a field.
  window.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, select, textarea, [contenteditable]')) return;
    // While a work is open full screen, the arrows and Home belong to it, not the sheet behind.
    if (target.closest('dialog[open]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || pointers.size > 0) return;
    const step = e.shiftKey ? keyStepLarge : keyStep;
    const keyPan = (dx: number, dy: number) => {
      if (!wheelTo) stopMomentum();
      wheelGlide(dx, dy);
      return true;
    };
    const handled = (() => {
      switch (e.key) {
        case 'ArrowLeft': return keyPan(-step, 0);
        case 'ArrowRight': return keyPan(step, 0);
        case 'ArrowUp': return keyPan(0, -step);
        case 'ArrowDown': return keyPan(0, step);
        case '0':
        case 'Home': recentre(true); return true;
        default: return false;
      }
    })();
    if (handled) e.preventDefault();
  });

  // Tabbing to something off screen brings it smoothly into view.
  // Only keyboard focus counts. Pressing a card with the mouse focuses it too, and the sheet
  // jumping away just as someone grabs a card would be wrong.
  sheet.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement;
    if (!el.matches(':focus-visible')) return;
    const r = el.getBoundingClientRect();
    const v = viewport.getBoundingClientRect();
    const pad = fitMargin;
    const visible = r.left >= v.left + pad && r.right <= v.right - pad && r.top >= v.top + pad && r.bottom <= v.bottom - pad;
    if (!visible) {
      const p = sheetPointOf(el);
      centreOn(p.x, p.y, true);
    }
  });

  // Focusing something inside an overflow:hidden box makes the browser scroll that box,
  // which fights the transform. Undo it straight away.
  viewport.addEventListener('scroll', () => {
    viewport.scrollTop = 0;
    viewport.scrollLeft = 0;
  });

  onTokensChange(() => {
    readTokens();
    measure();
    set(x, y);
  });

  measure();
  // When the window or a foldable's screen changes size, the spot that was in the middle stays in
  // the middle. Without this the sheet kept its old offset from the top-left corner, so a narrower
  // screen lost the name off its right side.
  // It keeps its own record of the last size, since other listeners measure the new one first.
  let lastW = vw;
  let lastH = vh;
  new ResizeObserver(() => {
    const mx = (lastW / 2 - x) / scale;
    const my = (lastH / 2 - y) / scale;
    measure();
    if (vw === lastW && vh === lastH) return;
    lastW = vw;
    lastH = vh;
    centreOn(mx, my);
  }).observe(viewport);
  sheet.style.transformOrigin = '0 0';
  // Apply the scale before the first centring, so the start element is measured at the size it will show.
  render();
  recentre();

  if (options.restoreKey) {
    const key = options.restoreKey;
    // The spot is kept from the opening's middle, which the home page sets per screen as it cuts the
    // sheet, so coming back on a screen cut differently still lands on the same work.
    const origin = () => {
      const css = getComputedStyle(document.documentElement);
      const rem = parseFloat(css.fontSize) || 16;
      return { x: (Number(css.getPropertyValue('--opening-start-x')) || 0) * rem, y: (Number(css.getPropertyValue('--opening-start-y')) || 0) * rem };
    };
    try {
      const saved = options.restoreWhen && !options.restoreWhen() ? null : JSON.parse(sessionStorage.getItem(key) ?? 'null');
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        // ReturnSpot.astro clamps the pinch the same way, so nothing moves when this takes over.
        if (Number.isFinite(saved.scale)) scale = Math.min(CANVAS_TOUCH_MAX_SCALE, Math.max(openScale, saved.scale));
        const o = origin();
        centreOn(saved.x + o.x, saved.y + o.y);
      }
    } catch {
      // A missing or broken saved spot just means the opening view.
    }
    window.addEventListener('pagehide', () => {
      try {
        const o = origin();
        sessionStorage.setItem(key, JSON.stringify({ x: (vw / 2 - x) / scale - o.x, y: (vh / 2 - y) / scale - o.y, scale }));
      } catch {
        // Storage can be blocked. The visitor just lands in the middle next time.
      }
    });
  }
  // Draw the opening spot now, not on the next frame. Centring only schedules a frame, and the
  // browser could paint the page in between with the sheet still at its corner.
  render();

  return {
    recentre,
    /** How many pointers the sheet is following. A finger that lands while one is down pinches. */
    pointerCount: () => pointers.size,
    /** Stop following this pointer, with no glide afterwards. A card calls it when it lifts. */
    dropPointer: (id: number) => {
      if (!pointers.delete(id)) return;
      track = [];
      if (pointers.size > 0) return grab();
      viewport.classList.remove('is-panning');
      // A sheet pulled past its edge goes back once nothing holds it.
      releaseTrial(0, 0);
    },
    remeasure: () => {
      measure();
      set(x, y);
    },
    state: (): CanvasState => ({ x, y, scale }),
  };
}
