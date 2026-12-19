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
      preload: () => import('../objects/id-card'),
      load: (canvas: HTMLCanvasElement) =>
        import('../objects/id-card').then(({ mountIdCard }) =>
          mountIdCard(canvas, {
            front: canvas.dataset.front ?? '',
            strap: canvas.dataset.strap ?? '',
            view,
            place: places.idCard,
            angle: HOME_CARD_ANGLE,
          }),
        ),
    },
    {
      name: 'figma-badge',
      arrive: 'set-down' as const,
      canvas: document.querySelector<HTMLCanvasElement>('[data-figma-badge]'),
      textures: [] as (string | undefined)[],
      preload: () => import('../objects/figma-badge'),
      load: (canvas: HTMLCanvasElement) =>
        import('../objects/figma-badge').then(({ mountFigmaBadge }) => mountFigmaBadge(canvas, { view, place: places.figmaBadge })),
    },
    {
      name: 'coffee-mug',
      arrive: 'set-down' as const,
      canvas: mug,
      textures: [mug?.dataset.latte],
      preload: () => import('../objects/coffee-mug'),
      load: (canvas: HTMLCanvasElement) =>
        import('../objects/coffee-mug').then(({ mountCoffeeMug }) =>
          mountCoffeeMug(canvas, { view, place: places.coffeeMug, latte: canvas.dataset.latte ?? '' }),
        ),
    },
  ];
  /** Start fetching and decoding an object's textures. The object picks up the same images when it mounts. */
  const fetchTextures = (obj: (typeof objects)[number]) =>
    Promise.all(obj.textures.filter((src): src is string => !!src).map((src) => loadImage(src).catch(() => null)));
  // A still-only object still joins the opening, so its picture is set down with the rest. Its
  // mount loads nothing and reports that nothing went live. The canvas isn't hidden, because a
  // hidden mug canvas tells the physics there's no mug to bump into (mugSolid).
  // ?off=objects on /test keeps every object as its still, and so does Save-Data or low memory.
  const stillOnly = isOff('objects') || frugal() ? objects.map((o) => o.name) : document.documentElement.dataset.screen === 'phone' ? STILL_ON_PHONE : [];
  // Each object waits as its crisp still picture until someone reaches for it, so three.js and
  // WebGL shader compilation never stall the opening or the first pan.
  for (const obj of objects) {
    const { name, arrive, canvas, load } = obj;
    if (!canvas) continue;
    const still = stillOf(name);
    // The textures download while the code does, rather than after it.
    const live = () => {
      void fetchTextures(obj);
      return load(canvas).then(() => true, failed(canvas));
    };
    // Only an object with a picture can wait for a reach: the picture is what gets reached for.
    const waits = !!still;
    const mount = stillOnly.includes(name) ? () => Promise.resolve(false) : waits ? () => reachFor(still).then(live) : live;
    presentation.addObject(still, canvas, mount, arrive, waits);
  }

  // Wait until the browser's load event has finished (progress bar done) and the opening has
  // landed, then download the 3D modules and their textures one by one during idle on fast
  // connections. That keeps the initial load fast while ensuring the first tap or hover on a 3D
  // object doesn't stall waiting for the 590 KB three.js download or its pictures.
  if (!slowNetwork() && stillOnly.length < objects.length) {
    const pageLoaded =
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>((resolve) => window.addEventListener('load', () => resolve(), { once: true }));
    const nextIdle = () =>
      new Promise<void>((resolve) => {
        if ('requestIdleCallback' in window) requestIdleCallback(() => resolve(), { timeout: OBJECT_INTENT.preloadAfter * 2 });
        else setTimeout(resolve, OBJECT_INTENT.preloadAfter);
      });
    const queue = objects.filter((o) => !stillOnly.includes(o.name));
    Promise.all([pageLoaded, presentation.landed]).then(async () => {
      for (const obj of queue) {
        await nextIdle();
        await Promise.all([obj.preload().catch(() => {}), fetchTextures(obj)]);
      }
    });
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
 * Resolves the first time someone reaches for the object whose picture is `target`: a mouse moving
 * within OBJECT_INTENT.reach px of it, or a press on it. The objects take no keyboard input, so
 * there's no keyboard reach.
 */
function reachFor(target: HTMLElement) {
  const viewport = document.querySelector<HTMLElement>('[data-viewport]') ?? document.body;
  return new Promise<void>((resolve) => {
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
    const check = (e: PointerEvent) => {
      if (e.type === 'pointermove' && (e.pointerType !== 'mouse' || e.buttons)) return;
      if (near(e)) done();
    };
    const done = () => {
      viewport.removeEventListener('pointermove', check);
      viewport.removeEventListener('pointerdown', check, true);
      resolve();
    };
    viewport.addEventListener('pointermove', check, { passive: true });
    // Capture, so a press that the sheet or a print takes for itself still counts.
    viewport.addEventListener('pointerdown', check, true);
  });
}
