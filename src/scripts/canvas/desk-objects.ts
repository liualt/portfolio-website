// The 3D objects need three.js, which is large, so each shows its still picture first and the
// live canvas takes over once it has drawn (present.ts decides when they start). Without WebGL,
// or if a script fails to load, the canvas is hidden and the still stays.

import type { SheetView } from '../objects/desk';
import type { createPresentation } from './present';
import { HOME_CARD_ANGLE } from '../../config/home-layout';
import { OBJECT_FRUGAL_MEMORY, OBJECT_INTENT, STILL_ON_PHONE } from '../../config/desk-objects';
import { isOff } from '../shared/tuning';
import { loadImage } from '../shared/images';

type Place = { x: number; y: number };

/** Hand each object on the home sheet to the presentation, which starts it when its turn comes. */
export function mountDeskObjects(
  presentation: ReturnType<typeof createPresentation>,
  view: SheetView,
  places: { idCard: Place; coffeeMug: Place; figmaBadge: Place },
) {
  const stillOf = (name: string) => document.querySelector<HTMLImageElement>(`[data-still="${name}"]`);
  const failed = (scene: HTMLCanvasElement) => () => {
    scene.hidden = true;
    return false;
  };

  // The ID card starts first. The badge and the mug are only decoration, so a reader skips them.
  // The mug starts last. `textures` are the pictures each one is drawn from, which are fetched
  // along with its code.
  const card = document.querySelector<HTMLCanvasElement>('[data-id-card]');
  const mug = document.querySelector<HTMLCanvasElement>('[data-coffee-mug]');
  const objects = [
    {
      name: 'id-card',
      arrive: 'slide' as const,
      canvas: card,
      textures: [card?.dataset.front, card?.dataset.strap],
      loadModule: () => import('../objects/id-card'),
      mount: (mod: typeof import('../objects/id-card'), canvas: HTMLCanvasElement) =>
        mod.mountIdCard(canvas, {
          front: canvas.dataset.front ?? '',
          strap: canvas.dataset.strap ?? '',
          view,
          place: places.idCard,
          angle: HOME_CARD_ANGLE,
        }),
    },
    {
      name: 'figma-badge',
      arrive: 'set-down' as const,
      canvas: document.querySelector<HTMLCanvasElement>('[data-figma-badge]'),
      textures: [] as (string | undefined)[],
      loadModule: () => import('../objects/figma-badge'),
      mount: (mod: typeof import('../objects/figma-badge'), canvas: HTMLCanvasElement) =>
        mod.mountFigmaBadge(canvas, { view, place: places.figmaBadge }),
    },
    {
      name: 'coffee-mug',
      arrive: 'set-down' as const,
      canvas: mug,
      textures: [mug?.dataset.latte],
      loadModule: () => import('../objects/coffee-mug'),
      mount: (mod: typeof import('../objects/coffee-mug'), canvas: HTMLCanvasElement) =>
        mod.mountCoffeeMug(canvas, { view, place: places.coffeeMug, latte: canvas.dataset.latte ?? '' }),
    },
  ];
  /** Start fetching and decoding an object's textures. The object picks up the same images when it mounts. */
  const fetchTextures = (obj: (typeof objects)[number]) =>
    Promise.all(obj.textures.filter((src): src is string => !!src).map((src) => loadImage(src).catch(() => null)));
  // A still-only object still joins the opening, so its picture is set down with the rest. Its
  // mount loads nothing and reports that nothing went live.
  // ?off=objects on /test keeps every object as its still, and so does Save-Data or low memory.
  const stillOnly = isOff('objects') || frugal() ? objects.map((o) => o.name) : document.documentElement.dataset.screen === 'phone' ? STILL_ON_PHONE : [];

  // Each object lands as its crisp still picture so the opening and loading bar finish right away.
  // Once the page is loaded and the opening has landed, the background queue downloads and mounts
  // them one by one during idle while the sheet is still. Reaching for an object before its turn
  // jumps it to the front; on slow connections objects mount only when reached for.
  type QueueEntry = { started: () => boolean; prefetch: () => Promise<unknown>; start: () => Promise<boolean> };
  const queue: QueueEntry[] = [];
  for (const obj of objects) {
    const { name, arrive, canvas } = obj;
    if (!canvas) continue;
    const still = stillOf(name);
    if (stillOnly.includes(name)) {
      presentation.addObject(still, canvas, () => Promise.resolve(false), arrive, !!still);
      continue;
    }
    let trigger!: () => void;
    let triggered = false;
    let prefetched: Promise<unknown> | null = null;
    let mounting: Promise<boolean> | null = null;
    let reach: { cancel: () => void } | null = null;
    const ready = new Promise<void>((resolve) => (trigger = resolve));
    // Download code and textures together before initializing WebGL, so background mounting can
    // re-check idle and pan quietness right before compiling shaders.
    const prefetch = () => {
      if (!prefetched) {
        const textures = fetchTextures(obj);
        prefetched = obj
          .loadModule()
          .then(async (mod) => {
            await textures;
            return mod;
          })
          .catch((err) => {
            prefetched = null;
            throw err;
          });
      }
      return prefetched;
    };
    const start = () => {
      if (!triggered) {
        triggered = true;
        reach?.cancel();
        reach = null;
        trigger();
      }
      if (!mounting) {
        mounting = prefetch()
          .then((mod) => (obj.mount as (m: unknown, c: HTMLCanvasElement) => Promise<unknown>)(mod, canvas))
          .then(() => true, failed(canvas));
      }
      return mounting;
    };
    const waits = !!still;
    const mount = waits
      ? async () => {
          if (!triggered) reach = watchReach(still, () => start());
          await ready;
          return start();
        }
      : start;
    presentation.addObject(still, canvas, mount, arrive, waits);
    if (waits) queue.push({ started: () => triggered, prefetch, start });
  }

  // Wait until the browser's load event has finished (progress bar done) and the opening has
  // landed, then mount the 3D objects one by one during idle while the sheet isn't panning.
  if (!slowNetwork() && queue.length) {
    let lastPan = 0;
    const stopPanWatch = view.onChange(() => (lastPan = performance.now()));
    const pageLoaded =
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>((resolve) => window.addEventListener('load', () => resolve(), { once: true }));
    const nextIdle = () =>
      new Promise<void>((resolve) => {
        if ('requestIdleCallback' in window) requestIdleCallback(() => resolve(), { timeout: OBJECT_INTENT.idleTimeout });
        else setTimeout(resolve, OBJECT_INTENT.fallbackDelay);
      });
    const sheetQuiet = () =>
      new Promise<void>((resolve) => {
        const check = () => {
          const left = OBJECT_INTENT.panQuiet - (performance.now() - lastPan);
          if (left <= 0) resolve();
          else setTimeout(check, left);
        };
        check();
      });
    const waitIdleQuiet = async (stopWhen: () => boolean) => {
      while (!stopWhen()) {
        await sheetQuiet();
        if (stopWhen()) return;
        await nextIdle();
        if (stopWhen()) return;
        if (performance.now() - lastPan >= OBJECT_INTENT.panQuiet) return;
      }
    };
    Promise.all([pageLoaded, presentation.landed])
      .then(async () => {
        for (const entry of queue) {
          if (entry.started()) continue;
          await waitIdleQuiet(entry.started);
          if (entry.started()) continue;
          await entry.prefetch().catch(() => null);
          if (entry.started()) continue;
          await waitIdleQuiet(entry.started);
          if (entry.started()) continue;
          await entry.start();
        }
      })
      .finally(() => stopPanWatch?.());
  }
}

/**
 * Whether the visitor's browser asks for less: Save-Data is on, or the device reports
 * OBJECT_FRUGAL_MEMORY GB of memory or less. Both are Chromium-only, so elsewhere this is false.
 */
function frugal() {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  return !!nav.connection?.saveData || (nav.deviceMemory ?? Infinity) <= OBJECT_FRUGAL_MEMORY;
}

/** Whether the network is slow enough that eagerly preloading three.js would waste bandwidth. */
function slowNetwork() {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  const type = nav.connection?.effectiveType;
  return !!nav.connection?.saveData || type === 'slow-2g' || type === '2g' || type === '3g';
}

/**
 * Calls `onReach` the first time someone reaches for the object whose picture is `target`: a mouse
 * moving within OBJECT_INTENT.reach px of it, or a press on it. Returns `cancel` so the background
 * mount can drop the listeners once the object starts on its own.
 */
function watchReach(target: HTMLElement, onReach: () => void) {
  const viewport = document.querySelector<HTMLElement>('[data-viewport]') ?? document.body;
  // Measuring the picture forces the browser to finish styling the frame, which made every mouse
  // move during a pan cost a style pass per object. So a held button skips the check (the press
  // was already checked), and a hovering mouse reuses a measurement for OBJECT_INTENT.remeasure ms.
  let r = target.getBoundingClientRect();
  let measured = performance.now();
  const near = (e: PointerEvent) => {
    if (e.type === 'pointermove' && e.timeStamp - measured > OBJECT_INTENT.remeasure) {
      r = target.getBoundingClientRect();
      measured = e.timeStamp;
    } else if (e.type === 'pointerdown') r = target.getBoundingClientRect();
    const m = e.type === 'pointermove' ? OBJECT_INTENT.reach : 0;
    return e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m;
  };
  const cancel = () => {
    viewport.removeEventListener('pointermove', check);
    viewport.removeEventListener('pointerdown', check, true);
  };
  const check = (e: PointerEvent) => {
    if (e.type === 'pointermove' && (e.pointerType !== 'mouse' || e.buttons)) return;
    if (!near(e)) return;
    cancel();
    onReach();
  };
  viewport.addEventListener('pointermove', check, { passive: true });
  // Capture, so a press that the sheet or a print takes for itself still counts.
  viewport.addEventListener('pointerdown', check, true);
  return { cancel };
}
