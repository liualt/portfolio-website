// Picking up, carrying and throwing, shared by the objects that can be thrown about the sheet.
//
// The canvases take no clicks, so everything under them still works. Presses are caught on the
// viewport on their way down instead, and an object takes only the ones that land on it. Prints,
// links and buttons keep theirs, even where an object lies underneath them.

import * as THREE from 'three';
import type { Spring } from '../canvas/spring';
import type { DeskObject } from './desk-object';
import { NOT_OURS, sheetCursor, type SheetView } from './desk';
import type { ViewBox } from './view-box';
import { CARD_DRAG_THRESHOLD, CARD_SPRING } from '../../config/canvas';
import { DRAG_TILT_FADE, DRAG_TILT_MAX, DRAG_TILT_PER_SPEED, HOVER_LEAN, THROW_WINDOW } from '../../config/handling';

const clamp = THREE.MathUtils.clamp;

type Point = { x: number; y: number };

export type Drag = ReturnType<typeof createDrag>;

export function createDrag(view: SheetView, obj: DeskObject, box: ViewBox, smoothing: number) {
  let lastMove = { x: 0, y: 0, t: 0 };
  // The pointer's recent path, for how hard it threw what it let go.
  const trail: { x: number; y: number; t: number }[] = [];
  // Pointers already down on the sheet and not holding this object. A second finger joining a pan
  // is the start of a pinch, so the object leaves it to the sheet even when it lands on it.
  const others = new Set<number>();

  const drag = {
    /** The pointer holding the object, or -1. */
    pressed: -1,
    /** Where the pointer is on the paper, in world units. */
    pointer: { x: 0, y: 0 } as Point,
    /** How fast the pointer drags, smoothed, in world units a ms. */
    speed: { x: 0, y: 0 },
    setCursor: sheetCursor(view.viewport),

    /** Whether a pointer event landed on the sheet itself rather than on a print, link or button. */
    free(e: Event) {
      return !(e.target as Element).closest(NOT_OURS);
    },

    /**
     * Take a press if it's free and `hit` finds something of the object's under it. Returns what it
     * found, or null when the press is left to the sheet or another object.
     */
    take<T>(e: PointerEvent, hit: (pt: Point) => T | null | false): T | null {
      // A press another object on the sheet has already taken is left to it.
      const open = e.button === 0 && !e.defaultPrevented && drag.pressed < 0 && others.size === 0;
      const pt = box.toPaper(e);
      const target = open && drag.free(e) ? hit(pt) : null;
      if (!target) {
        // Only fingers can pinch. A mouse press that opens a context menu may never send its
        // release, and would leave the object refusing every later press.
        if (e.pointerType === 'touch' && e.pointerId !== drag.pressed) others.add(e.pointerId);
        return null;
      }
      try {
        view.viewport.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is already gone, so its release may never arrive. Leave it to the sheet.
        return null;
      }
      // Cancelling the press tells the sheet underneath not to pan. It isn't stopped, so the sheet
      // still halts its glide.
      e.preventDefault();
      drag.pressed = e.pointerId;
      drag.pointer = pt;
      lastMove = { x: pt.x, y: pt.y, t: performance.now() };
      trail.length = 0;
      return target;
    },

    /** Follow a move. Returns the point on the paper, or null if the move is another pointer's. */
    move(e: PointerEvent) {
      // Only the pointer holding the object moves it. Any other just leans it on hover.
      if (drag.pressed >= 0 && e.pointerId !== drag.pressed) return null;
      if (drag.pressed < 0 && !view.viewport.contains(e.target as Node)) return null;
      drag.pointer = box.toPaper(e);
      return drag.pointer;
    },

    /** Whether a press that started at `from`, on screen, has moved far enough to be a drag. */
    moved(e: PointerEvent, from: { x: number; y: number }) {
      return Math.hypot(e.clientX - from.x, e.clientY - from.y) >= CARD_DRAG_THRESHOLD;
    },

    /** Note a move while carrying, for the lean and the throw. */
    track() {
      const pt = drag.pointer;
      const now = performance.now();
      const dt = Math.max(1, now - lastMove.t);
      // Smooth the speed a little so one jittery event doesn't flick the object.
      drag.speed.x = drag.speed.x * smoothing + ((pt.x - lastMove.x) / dt) * (1 - smoothing);
      drag.speed.y = drag.speed.y * smoothing + ((pt.y - lastMove.y) / dt) * (1 - smoothing);
      lastMove = { x: pt.x, y: pt.y, t: now };
      trail.push(lastMove);
      while (trail.length > 2 && now - trail[0].t > THROW_WINDOW) trail.shift();
    },

    /**
     * Whether a move with nothing held may change the hover. While the sheet pans under a resting
     * pointer, the browser sends it moves, and the object sliding under it shouldn't lean and draw
     * every frame of the pan, so hover waits until the pan has been still a moment. Another object,
     * or the sheet, with a button held down is left alone too.
     */
    canHover(e: PointerEvent) {
      return !obj.quiet() && !e.buttons;
    },

    /** Put the pointer back where it is over the sheet after a pan, which sends no moves. */
    follow() {
      drag.pointer = box.toPaper(box.client);
    },

    /** Call `release` when the holding pointer lets go, is cancelled, or loses its capture. */
    onRelease(release: (e: PointerEvent) => void) {
      obj.pointer.on('up', release);
      obj.pointer.on('cancel', release);
      // A release outside the window may never arrive, but losing the capture always does.
      view.viewport.addEventListener('lostpointercapture', release);
    },

    /** Start a release. Returns whether it's the pointer holding the object. */
    release(e: PointerEvent) {
      others.delete(e.pointerId);
      if (e.pointerId !== drag.pressed) return false;
      drag.pressed = -1;
      if (view.viewport.hasPointerCapture(e.pointerId)) view.viewport.releasePointerCapture(e.pointerId);
      return true;
    },

    /** Finish a release. */
    end() {
      drag.speed = { x: 0, y: 0 };
      drag.setCursor(null);
    },

    /**
     * How fast the pointer was moving when it let go, in px a second, no faster than `max`. Held
     * still first, it threw nothing. A drag the browser cancelled, or whose capture was lost,
     * drops the object where it is instead of throwing it.
     */
    throwSpeed(e: PointerEvent, max: number) {
      if (e.type !== 'pointerup') return { x: 0, y: 0 };
      const now = performance.now();
      const a = trail[0];
      const b = trail[trail.length - 1];
      if (!a || !b || a === b || now - b.t > THROW_WINDOW / 2) return { x: 0, y: 0 };
      // Two moves can share a timestamp, so the time between them is never taken as less than a ms.
      const dt = Math.max(b.t - a.t, 1) / 1000;
      const v = { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) return { x: 0, y: 0 };
      const speed = Math.hypot(v.x, v.y);
      const cap = speed > max ? max / speed : 1;
      return { x: v.x * cap, y: v.y * cap };
    },

    /**
     * The lean of a carried object, in degrees about its x and y, from the drag speed. The speed
     * fades with time, so an object held still settles flat even with no new pointer moves. The
     * speed is across the screen, so for an object turned by `angle` it's turned into its own axes.
     */
    lean(dt: number, angle = 0) {
      const fade = Math.exp((-dt * 1000) / DRAG_TILT_FADE);
      drag.speed.x *= fade;
      drag.speed.y *= fade;
      const c = Math.cos(-angle);
      const s = Math.sin(-angle);
      const vx = drag.speed.x * c - drag.speed.y * s;
      const vy = drag.speed.x * s + drag.speed.y * c;
      // The same lean as a dragged print at the opening zoom.
      return {
        x: clamp(-vy * DRAG_TILT_PER_SPEED, -DRAG_TILT_MAX, DRAG_TILT_MAX),
        y: clamp(vx * DRAG_TILT_PER_SPEED, -DRAG_TILT_MAX, DRAG_TILT_MAX),
      };
    },
  };
  return drag;
}

/**
 * The lean towards a hovering pointer, in degrees about x and y, from where it is on the object
 * (lx, ly, in its own axes) and the object's half width and height.
 */
export function hoverLean(lx: number, ly: number, hw: number, hh: number) {
  return { x: -clamp(ly / hh, -1, 1) * HOVER_LEAN, y: clamp(lx / hw, -1, 1) * HOVER_LEAN };
}

/** Step springs with the shared feel, or snap them for reduced motion. Returns whether any still moves. */
export function stepSprings(springs: Spring[], dt: number, reduced: boolean) {
  for (const s of springs) {
    if (reduced) s.snap();
    else s.step(dt, CARD_SPRING.stiffness, CARD_SPRING.damping);
  }
  return springs.some((s) => !s.settled);
}

/** The paper stops a dropped object, which bounces back up by `bounce` of its speed. */
export function land(lift: Spring, bounce: number) {
  if (lift.value >= 0) return;
  lift.value = 0;
  lift.velocity = -lift.velocity * bounce;
}
