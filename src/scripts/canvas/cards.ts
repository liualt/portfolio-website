// Picking up, dragging and dropping the work cards on the canvas.
//
// A card is a real link or button, so a click still opens it. What decides between a click and
// a drag is movement:
//   mouse or pen   press and move CARD_DRAG_THRESHOLD px and the card lifts. Let go without moving
//                  and it's a click.
//   finger         move TOUCH_SLOP px and the card lifts, with no hold first. A tap is a click. A
//                  finger that starts on a card never pans the sheet, so a pan starts on the paper.
//                  A finger is less steady than a mouse, hence the larger distance.
// A card has a height off the paper, and the height decides everything else: a lifted card grows
// a little, as things nearer the eye do, and casts the site's one shadow for that height. It
// tilts with its speed while it's dragged, and settles back down on a spring when dropped. Let go
// mid-flick, it slides on across the paper and slows to a stop. It stays where it ends up for the
// rest of the visit, and the last card touched is always on top. The same drop sets the cards
// down when the page first opens (present.ts).

import {
  CARD_DRAG_THRESHOLD,
  CARD_SPRING,
  PRINT_EDGE_BOUNCE,
  PRINT_FRICTION,
  PRINT_MAX_SPEED,
  PRINT_MUG_BOUNCE,
  PRINT_RIM_MARGIN,
  PRINT_SLEEP_SPEED,
  PRINT_TIP_ACCEL,
  PRINT_TIP_SPEED,
  TOUCH_SLOP,
} from '../../config/canvas';
import { DRAG_TILT_MAX, DRAG_TILT_PER_SPEED, THROW_WINDOW } from '../../config/handling';
import { readLength, readNumber, readTime, rootRem } from '../shared/tokens';
import { impact, mugFootprint, mugSolid, pushBoxOffCircle, type Box, type Circle } from './physics';
import { Spring } from './spring';

interface CanvasControl {
  state: () => { scale: number };
  pointerCount: () => number;
  dropPointer: (id: number) => void;
}

interface Card {
  el: HTMLElement;
  slug: string;
  /** Where it has been moved to, in rem from where the layout put it. */
  dx: number;
  dy: number;
  rest: number;
  angle: Spring;
  /** How high it stands off the paper, in rem. */
  height: Spring;
  /** The height it settles at when let go: 0 on the paper, or the mug's height on its rim. */
  ground: number;
  /** On the rim without enough mug under it, so it's sliding off. */
  tipping: boolean;
  /** Its speed across the paper after a flick, in rem a second. */
  vx: number;
  vy: number;
  /**
   * Where the layout put it and how big it is, in rem, read once and again when the sheet
   * resizes, so nothing reads the layout while a print moves. The picture is the top part of
   * the box: `artH` of the box's `elH`, with the caption under it.
   */
  cx: number;
  cy: number;
  artW: number;
  artH: number;
  elH: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * The speed of a flick, in rem a second, from where the print was over the last moments. A
 * pointer that stopped before letting go throws nothing.
 */
function throwVelocity(trail: { x: number; y: number; t: number }[], now: number) {
  const a = trail[0];
  const b = trail[trail.length - 1];
  if (!a || !b || a === b || now - b.t > THROW_WINDOW / 2) return { x: 0, y: 0 };
  const dt = Math.max(b.t - a.t, 1) / 1000;
  const v = { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
  return Number.isFinite(v.x) && Number.isFinite(v.y) ? v : { x: 0, y: 0 };
}

export function createCards(sheet: HTMLElement, canvas: CanvasControl, storageKey = 'card-positions-v2') {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const liftScale = readNumber('--card-lift-scale') || 1;
  const rem = rootRem;
  // The two heights a print has a shadow drawn for, in rem. Length tokens come back in px.
  const liftHeight = readLength('--lift-height') / rem() || 3.5;
  const mugHeight = readLength('--mug-height') / rem() || 7.2;
  // Carried over the mug, a print rises above the rim, so it never looks to pass through it.
  const carryHeight = mugHeight + readLength('--mug-carry-clearance') / rem();

  let saved: Record<string, { dx: number; dy: number; z: number; h?: number }> = {};
  try {
    saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}') ?? {};
  } catch {
    // Nothing saved, or storage is blocked. Every card starts where the layout put it.
  }

  // Cards start above the name block and the headings. Each pick-up goes one higher.
  let topZ = 3;
  const cards = [...sheet.querySelectorAll<HTMLElement>('[data-card]')].map((el): Card => {
    const slug = el.dataset.card!;
    const rest = Number(el.dataset.rotate) || 0;
    const s = saved[slug];
    if (s?.z) {
      el.style.zIndex = String(s.z);
      topZ = Math.max(topZ, s.z);
    }
    return { el, slug, dx: s?.dx ?? 0, dy: s?.dy ?? 0, rest, angle: new Spring(rest), height: new Spring(s?.h ?? 0), ground: s?.h ?? 0, tipping: false, vx: 0, vy: 0, cx: 0, cy: 0, artW: 0, artH: 0, elH: 0 };
  });

  // The sheet's size and each print's layout box, in rem. A ResizeObserver catches font size
  // changes too, which don't fire a window resize.
  let sheetW = 0;
  let sheetH = 0;
  let mug: Circle[] = [];
  const measure = () => {
    const r = rem();
    mug = mugFootprint();
    sheetW = sheet.offsetWidth / r;
    sheetH = sheet.offsetHeight / r;
    for (const c of cards) {
      const art = c.el.querySelector<HTMLElement>('[data-card-art]') ?? c.el;
      c.cx = (c.el.offsetLeft + c.el.offsetWidth / 2) / r;
      c.cy = (c.el.offsetTop + c.el.offsetHeight / 2) / r;
      c.artW = art.offsetWidth / r;
      c.artH = art.offsetHeight / r;
      c.elH = c.el.offsetHeight / r;
    }
  };
  measure();
  new ResizeObserver(measure).observe(sheet);
  // The home page places its phone stack again once the fonts load, which moves prints without
  // resizing the sheet (FitSheet.astro).
  window.addEventListener('home-placed', measure);

  // A print's middle may not leave the sheet, so it can't be lost past the edge.
  const bounds = (c: Card) => ({ minX: -c.cx, maxX: sheetW - c.cx, minY: -c.cy, maxY: sheetH - c.cy });

  const scaleAt = (h: number) => 1 + ((liftScale - 1) * h) / liftHeight;

  /**
   * The picture part of a print as it's drawn, in sheet rem. The box turns and grows around its
   * own middle, caption included, so the picture's middle swings round that point.
   */
  const artBox = (c: Card): Box => {
    const s = scaleAt(c.height.value);
    const a = (c.angle.value * Math.PI) / 180;
    const off = ((c.artH - c.elH) / 2) * s;
    return { x: c.cx + c.dx - Math.sin(a) * off, y: c.cy + c.dy + Math.cos(a) * off, hw: (c.artW / 2) * s, hh: (c.artH / 2) * s, radius: 0, angle: a };
  };

  /** Push a print on the paper out of the mug's side, and bounce it off if it slid in. */
  const pushOffMug = (c: Card) => {
    if (!mugSolid()) return;
    for (const m of mug) {
      const p = pushBoxOffCircle(artBox(c), m);
      if (!p) continue;
      c.dx += p.nx * p.depth;
      c.dy += p.ny * p.depth;
      const into = c.vx * p.nx + c.vy * p.ny;
      if (into < 0) {
        c.vx -= (1 + PRINT_MUG_BOUNCE) * into * p.nx;
        c.vy -= (1 + PRINT_MUG_BOUNCE) * into * p.ny;
        // It touched the mug at the point of the circle nearest the print.
        impact(sheet, m.x + p.nx * m.r, m.y + p.ny * m.r, -into);
      }
    }
  };

  /** Whether any of the picture is over the mug, its handle included. */
  const overMug = (c: Card) => mugSolid() && mug.some((m) => pushBoxOffCircle(artBox(c), m));

  /** Whether the picture's middle is far enough inside the rim for the print to rest there. */
  const onRim = (c: Card) => {
    if (!mugSolid()) return false;
    const b = artBox(c);
    const body = mug[0];
    return Math.hypot(b.x - body.x, b.y - body.y) < body.r - PRINT_RIM_MARGIN;
  };

  /** Move a print clear of the mug. A few passes, since pushing off one circle can touch another. */
  const clearMug = (c: Card) => {
    for (let i = 0; i < 4; i++) pushOffMug(c);
  };

  /** Which way is off the mug from the picture's middle, as a unit vector. */
  const awayFromMug = (c: Card) => {
    const b = artBox(c);
    const body = mug[0];
    const d = Math.hypot(b.x - body.x, b.y - body.y);
    return d > 1e-6 ? { x: (b.x - body.x) / d, y: (b.y - body.y) / d } : { x: 0, y: 1 };
  };

  /**
   * Where a print that's let go settles: on the rim if there's enough mug under it, on the paper if
   * none of it is over the mug, and anywhere between it rests on the rim and tips off outwards.
   * Without motion there's no tipping, so it's moved clear straight away.
   */
  const settle = (c: Card) => {
    c.tipping = false;
    if (onRim(c)) {
      c.ground = mugHeight;
    } else if (overMug(c) && !reduceMotion.matches) {
      c.ground = mugHeight;
      c.tipping = true;
      const out = awayFromMug(c);
      c.vx += out.x * PRINT_TIP_SPEED;
      c.vy += out.y * PRINT_TIP_SPEED;
    } else {
      if (overMug(c)) clearMug(c);
      c.ground = 0;
    }
    c.height.target = c.ground;
  };

  /** Slide a flicked or tipping print on by dt seconds, slowing, and bouncing off the sheet's edges. */
  const glide = (c: Card, dt: number) => {
    // On the rim, a print slid out past the margin starts to tip, and one slid back in is balanced again.
    if (c.ground === mugHeight) c.tipping = !onRim(c);
    if (c.tipping) {
      if (overMug(c)) {
        const out = awayFromMug(c);
        c.vx += out.x * PRINT_TIP_ACCEL * dt;
        c.vy += out.y * PRINT_TIP_ACCEL * dt;
      } else {
        // Clear of the mug, it has nothing under it at all and drops to the paper.
        c.tipping = false;
        c.ground = c.height.target = 0;
      }
    }
    const speed = Math.hypot(c.vx, c.vy);
    if (speed > PRINT_MAX_SPEED) {
      c.vx *= PRINT_MAX_SPEED / speed;
      c.vy *= PRINT_MAX_SPEED / speed;
    }
    c.dx += c.vx * dt;
    c.dy += c.vy * dt;
    if (!c.tipping) {
      const slow = Math.exp(-PRINT_FRICTION * dt);
      c.vx *= slow;
      c.vy *= slow;
    }
    const b = bounds(c);
    if (c.dx < b.minX || c.dx > b.maxX) {
      c.dx = clamp(c.dx, b.minX, b.maxX);
      c.vx = -c.vx * PRINT_EDGE_BOUNCE;
    }
    if (c.dy < b.minY || c.dy > b.maxY) {
      c.dy = clamp(c.dy, b.minY, b.maxY);
      c.vy = -c.vy * PRINT_EDGE_BOUNCE;
    }
    // Below the rim, the mug's side is in the way. Higher up, a print can pass over it, and one
    // on its way onto the rim or off it is already over the top.
    if (c.ground === 0 && c.height.value < mugHeight) pushOffMug(c);
    if (!c.tipping && Math.hypot(c.vx, c.vy) < PRINT_SLEEP_SPEED) c.vx = c.vy = 0;
  };

  const draw = (c: Card) => {
    const h = c.height.value;
    // Higher is bigger, at the same rate the lift uses: --card-lift-scale at --lift-height.
    const size = scaleAt(h);
    c.el.style.transform = `translate(${c.dx}rem, ${c.dy}rem) rotate(${c.angle.value}deg) scale(${size})`;
    // Three shadows are drawn once, for resting flat, for the lift and for the mug's rim, and only
    // their opacity changes. Off the paper the lifted one fades in as the resting one fades out.
    // Between the two heights they cross-fade, and above the rim the higher one stays on. Moving a
    // shadow instead would mean painting it.
    const high = clamp((h - liftHeight) / (mugHeight - liftHeight), 0, 1);
    const lift = clamp(h / liftHeight, 0, 1) * (1 - high);
    c.el.style.setProperty('--lift', lift.toFixed(3));
    c.el.style.setProperty('--lift-high', high.toFixed(3));
  };

  // A print saved partly over the mug, or saved on the rim when the layout has since moved, is
  // put where it can rest before anything is drawn.
  for (const c of cards) {
    if (c.ground === mugHeight && onRim(c)) continue;
    c.ground = 0;
    c.height.value = c.height.target = 0;
    if (overMug(c)) clearMug(c);
    c.vx = c.vy = 0;
  }
  cards.forEach(draw);

  const save = () => {
    const out: typeof saved = {};
    for (const c of cards) {
      if (c.dx || c.dy || c.el.style.zIndex) out[c.slug] = { dx: c.dx, dy: c.dy, z: Number(c.el.style.zIndex) || 0, h: c.ground };
    }
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(out));
    } catch {
      // Storage can be blocked. The cards just go back to the layout next time.
    }
  };

  // The height spring works in rem rather than a scale near 1, so it's settled at a looser
  // tolerance: a hundredth of a rem is well under a pixel.
  const heightAt = (c: Card, h: number) => Math.abs(c.height.value - h) < 0.01 && Math.abs(c.height.velocity) < 0.1;

  // One animation loop for every card that is still moving. It stops when they've all settled.
  const moving = new Set<Card>();
  let frame = 0;
  let last = 0;
  const tick = (now: number) => {
    // The first frame's timestamp can be a touch earlier than the performance.now() that
    // started the loop. A negative step would push the springs the wrong way for a frame.
    const dt = Math.max(0, Math.min(0.032, (now - last) / 1000));
    last = now;
    for (const c of moving) {
      // When the pointer stops, the tilt eases back, as if the card swings level under the hand.
      if (c.el.classList.contains('is-held')) c.angle.target = c.rest + (c.angle.target - c.rest) * Math.pow(0.9, dt * 60);
      const held = c.el.classList.contains('is-held');
      // Reduced motion switched on mid-slide stops the print where it is, and one tipping off
      // the mug is moved clear, the same as a drop without motion.
      if (reduceMotion.matches && (c.vx || c.vy)) {
        c.vx = c.vy = 0;
        if (c.tipping && !held) settle(c);
      }
      if (!held && (c.vx || c.vy)) glide(c, dt);
      const before = c.height.value;
      if (reduceMotion.matches) {
        c.angle.snap();
        c.height.snap();
      } else {
        c.angle.step(dt, CARD_SPRING.stiffness, CARD_SPRING.damping);
        c.height.step(dt, CARD_SPRING.stiffness, CARD_SPRING.damping);
      }
      // A print coming down onto the rim stops there. The spring would carry it on down into the
      // mug. One let go before it had risen that high is still on its way up, so it isn't caught.
      if (!held && c.ground === mugHeight && before >= mugHeight && c.height.value < mugHeight) {
        const b = artBox(c);
        impact(sheet, b.x, b.y, -c.height.velocity);
        c.height.value = mugHeight;
        c.height.velocity = Math.max(0, c.height.velocity);
      }
      draw(c);
      if (c.angle.settled && heightAt(c, c.height.target) && !held && !c.vx && !c.vy) {
        c.angle.snap();
        c.height.snap();
        draw(c);
        moving.delete(c);
        c.el.style.willChange = '';
        c.el.classList.remove('is-moving');
        // A glide can end after a click has opened the work, so the spot is kept here too.
        save();
      }
    }
    frame = moving.size ? requestAnimationFrame(tick) : 0;
  };
  const animate = (c: Card) => {
    moving.add(c);
    c.el.style.willChange = 'transform';
    c.el.classList.add('is-moving');
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  const lift = (c: Card) => {
    c.el.classList.add('is-held');
    c.el.style.zIndex = String(++topZ);
    c.height.target = overMug(c) ? carryHeight : liftHeight;
    animate(c);
  };

  const drop = (c: Card, vx = 0, vy = 0) => {
    c.el.classList.remove('is-held');
    c.vx = reduceMotion.matches ? 0 : vx;
    c.vy = reduceMotion.matches ? 0 : vy;
    settle(c);
    c.angle.target = c.rest;
    animate(c);
    save();
  };

  // A click that ends a drag or a hold mustn't open the work.
  let swallowClickUntil = 0;

  // A work's prints answer a hover together, so pointing at Pizzaloca's logo underlines the
  // Pizzaloca caption beside its business cards.
  const prints = (el: HTMLElement) => sheet.querySelectorAll<HTMLElement>(`[data-work="${el.dataset.work}"]`);

  for (const c of cards) {
    const { el } = c;

    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') prints(el).forEach((p) => p.classList.add('is-hover'));
    });
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') prints(el).forEach((p) => p.classList.remove('is-hover'));
    });

    el.addEventListener('dragstart', (e) => e.preventDefault());
    // Long-pressing a link opens the system menu on Android, which would interrupt a slow drag.
    el.addEventListener('contextmenu', (e) => {
      if (el.classList.contains('is-held') || matchMedia('(pointer: coarse)').matches) e.preventDefault();
    });
    el.addEventListener(
      'click',
      (e) => {
        if (performance.now() < swallowClickUntil) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      { capture: true },
    );

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (moving.has(c) && el.classList.contains('is-held')) return;
      // A press on a sliding print catches it, and doesn't count as a click to open it. One
      // tipping off the mug is falling, so it carries on unless it's picked up.
      if (c.vx || c.vy) {
        if (!c.tipping) c.vx = c.vy = 0;
        swallowClickUntil = Infinity;
      }

      const touch = e.pointerType === 'touch';
      // A finger landing while another is already on the sheet is the second half of a pinch.
      if (touch && canvas.pointerCount() > 0) return;
      const id = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      let lastX = startX;
      let lastY = startY;
      let lastT = e.timeStamp;
      let speed = 0;
      let state: 'waiting' | 'held' | 'gone' = 'waiting';
      const threshold = touch ? TOUCH_SLOP : CARD_DRAG_THRESHOLD;

      let b = bounds(c);
      // Where the print was over the last moments, in sheet rem, for the speed of a flick.
      const trail: { x: number; y: number; t: number }[] = [];
      // The root font size, read once per drag. Reading it on every move would make the browser
      // recalculate styles each time, straight after draw() has changed a transform.
      let r = rem();

      const pickUp = () => {
        state = 'held';
        b = bounds(c);
        r = rem();
        el.setPointerCapture(id);
        canvas.dropPointer(id);
        lift(c);
      };

      el.setPointerCapture(id);

      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return;
        const moved = Math.hypot(ev.clientX - startX, ev.clientY - startY);

        if (state === 'waiting') {
          if (moved <= threshold) return;
          pickUp();
        }
        if (state !== 'held') return;

        const scale = canvas.state().scale;
        c.dx = clamp(c.dx + (ev.clientX - lastX) / scale / r, b.minX, b.maxX);
        c.dy = clamp(c.dy + (ev.clientY - lastY) / scale / r, b.minY, b.maxY);
        // Over the mug, the print rises clear of the rim. Off it, it comes back to the usual lift.
        c.height.target = overMug(c) ? carryHeight : liftHeight;

        // Smooth the horizontal speed a little, so the tilt doesn't flicker with every event.
        const dt = Math.max(1, ev.timeStamp - lastT);
        speed = speed * 0.75 + ((ev.clientX - lastX) / dt) * 0.25;
        if (!reduceMotion.matches) {
          c.angle.target = c.rest + clamp(speed * DRAG_TILT_PER_SPEED, -DRAG_TILT_MAX, DRAG_TILT_MAX);
        }
        lastX = ev.clientX;
        lastY = ev.clientY;
        lastT = ev.timeStamp;
        trail.push({ x: c.dx, y: c.dy, t: ev.timeStamp });
        while (trail.length > 2 && ev.timeStamp - trail[0].t > THROW_WINDOW) trail.shift();
        draw(c);
      };

      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return;
        if (state === 'held') {
          swallowClickUntil = performance.now() + 100;
          const v = ev.type === 'pointerup' ? throwVelocity(trail, ev.timeStamp) : { x: 0, y: 0 };
          drop(c, v.x, v.y);
        }
        end();
      };

      // A second finger means a pinch, so a press that hasn't lifted the card yet is off.
      // The finger joins the pinch instead, and lifting it afterwards mustn't open the print.
      const other = (ev: PointerEvent) => {
        if (ev.pointerId === id || state !== 'waiting') return;
        end();
        const lifted = (u: PointerEvent) => {
          if (u.pointerId !== id) return;
          swallowClickUntil = performance.now() + 100;
          window.removeEventListener('pointerup', lifted);
          window.removeEventListener('pointercancel', lifted);
        };
        window.addEventListener('pointerup', lifted);
        window.addEventListener('pointercancel', lifted);
      };

      const end = () => {
        state = 'gone';
        // A press that only caught a sliding print keeps the click that follows from opening it.
        if (swallowClickUntil === Infinity) swallowClickUntil = performance.now() + 100;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        window.removeEventListener('pointerdown', other);
      };

      window.addEventListener('pointerdown', other);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
  }

  return {
    // The full-screen view grows out of the card, so it needs to find it.
    cardFor: (slug: string) => cards.find((c) => c.slug === slug)?.el ?? null,
    /**
     * Lift a print before it opens, so a click picks it up the way a drag does. Resolves once the
     * lift has settled or --duration-pick-up has passed, whichever is first. Reduced motion, a
     * print already held and one already higher than the lift (on the mug's rim) don't wait.
     */
    pickUp: (el: HTMLElement) =>
      new Promise<void>((resolve) => {
        const c = cards.find((card) => card.el === el);
        if (!c || reduceMotion.matches || el.classList.contains('is-held') || c.height.target >= liftHeight) return resolve();
        // Like a drag, the print comes up over its neighbours.
        c.el.style.zIndex = String(++topZ);
        c.height.target = liftHeight;
        animate(c);
        const started = performance.now();
        const limit = readTime('--duration-pick-up');
        const wait = (now: number) => {
          if (heightAt(c, liftHeight) || now - started >= limit) resolve();
          else requestAnimationFrame(wait);
        };
        requestAnimationFrame(wait);
      }),
    /** Show a print at the lift height at once, so it can be measured there before it's set down. */
    hold: (el: HTMLElement) => {
      const c = cards.find((card) => card.el === el);
      if (!c || reduceMotion.matches || el.classList.contains('is-held') || c.ground > liftHeight) return;
      c.el.style.zIndex = String(++topZ);
      c.height.value = c.height.target = liftHeight;
      c.height.velocity = 0;
      draw(c);
    },
    /**
     * Set a card down as if it had just been let go a little above the paper: it starts lifted,
     * leaning `tilt` degrees off its resting angle, and lands on the same spring as a drop.
     */
    setDown: (el: HTMLElement, tilt: number) => {
      const c = cards.find((card) => card.el === el);
      if (!c || el.classList.contains('is-held')) return;
      if (!reduceMotion.matches) {
        // A print on the rim starts a little above it, so it never rises to land.
        c.height.value = c.ground > liftHeight ? c.ground + 0.5 : liftHeight;
        c.angle.value = c.rest + tilt;
      }
      c.height.target = c.ground;
      c.angle.target = c.rest;
      draw(c);
      animate(c);
    },
  };
}
