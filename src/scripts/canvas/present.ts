// The opening on a fresh visit. The page shows the paper and the name on their own while the
// prints and still pictures in the opening view decode. Ones off screen don't hold it up: on a
// phone the opening view is the name alone, so it hardly waits at all. Then the prints are set down on the
// paper one after another from the name outwards, each landing like a print dropped by hand, and
// the objects slide in last.
//
// The 3D objects don't hold the opening up. three.js starts loading once the pictures have
// decoded, so it doesn't compete with them on a slow connection. An object that has drawn its
// first frame by the time it lands slides in live. One that hasn't slides in as its still picture
// (still.ts), and the live canvas fades in over it once it's ready. Without WebGL the picture stays.
//
// An inline script in ChooseComposition.astro decides whether this runs, before anything is painted: it adds
// .is-presenting to <html>, which hides everything marked [data-present]. Coming back from a case
// study it doesn't, so everything is already there, the objects as pictures until they've loaded.
// Without JavaScript nothing is hidden, and if this script never runs, a CSS fallback shows the
// work after --present-fallback.
//
// Until the prints have landed the sheet can't be panned, so nobody wanders off onto empty paper.

import { PRESENT_MAX_WAIT, PRESENT_STAGGER, PRESENT_TILT, PRINT_LATER_DELAY } from '../../config/canvas';
import { OBJECT_LOAD_DELAY } from '../../config/desk-objects';
import { readTime } from '../shared/tokens';

interface Options {
  viewport: HTMLElement;
  sheet: HTMLElement;
  /** The name block. Prints land in order of their distance from it. */
  start: HTMLElement;
  /** Lands a print on the drop spring (cards.ts). */
  setDown: (el: HTMLElement, tilt: number) => void;
}

const frames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

interface DeskObject {
  /** The still picture, shown until the canvas has drawn. */
  still: HTMLImageElement | null;
  canvas: HTMLElement;
  /** Loads and builds the live object. Resolves true once it has drawn, false if it failed. */
  mount: () => Promise<boolean>;
  /** Whether the mount worked, once it has settled. */
  ok?: boolean;
  /** Whether it's on the paper yet, as a picture or live. */
  landed: boolean;
  /** How it arrives: the card is thrown in from the side, the player and the mug are set down. */
  arrive: Arrival;
  /** When the picture's arrival ends, so a canvas that takes over partway can finish it. */
  slideEnd: number;
  /** Mounts only when someone reaches for it, so nothing waits on it. */
  lazy: boolean;
}

type Arrival = 'slide' | 'set-down';

export function createPresentation({ viewport, sheet, start, setDown }: Options) {
  const root = document.documentElement;
  // The wait is counted from when the page opened, not from when this script arrived. On a
  // connection so slow that the wait is already over, the work just shows, with no landing.
  const late = performance.now() >= PRESENT_MAX_WAIT;
  if (late) root.classList.remove('is-presenting');
  const active = root.classList.contains('is-presenting');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const objects: DeskObject[] = [];
  let revealed = false;
  // Settles once every object has mounted or failed, so the rest of the page can load after them.
  const mounts: Promise<void>[] = [];
  let settled!: () => void;
  const settledPromise = new Promise<void>((resolve) => (settled = resolve));
  // Settles when the 3D objects land, the last step of the opening, or at once without it.
  let landedAll!: () => void;
  const landedPromise = new Promise<void>((resolve) => (landedAll = resolve));
  const allMounted = () => {
    Promise.allSettled(mounts).then(() => settled());
    setTimeout(settled, PRINT_LATER_DELAY.cap);
  };

  // Every way of moving the sheet is stopped before the canvas script sees it. Listening on the
  // window in the capture phase comes first, ahead of the canvas and the ID card.
  const stop = (e: Event) => {
    if (!viewport.contains(e.target as Node)) return;
    // Ctrl or Cmd + wheel is the browser's own zoom, which the canvas never takes either.
    if (e instanceof WheelEvent && (e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const PAN_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', '0']);
  const stopKeys = (e: KeyboardEvent) => {
    // Modified keys are the browser's (Alt + Left is Back, Ctrl + 0 resets zoom), and keys in a
    // field or an open dialog aren't panning.
    if (!PAN_KEYS.has(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement).closest('input, select, textarea, [contenteditable], dialog[open]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const lockEvents = ['pointerdown', 'wheel'] as const;
  const lock = () => {
    lockEvents.forEach((type) => window.addEventListener(type, stop, { capture: true, passive: false }));
    window.addEventListener('keydown', stopKeys, { capture: true });
  };
  const unlock = () => {
    lockEvents.forEach((type) => window.removeEventListener(type, stop, { capture: true }));
    window.removeEventListener('keydown', stopKeys, { capture: true });
  };

  // Clears the inline transition once the element's own transition of `property` has ended.
  // Children transition too (a caption's underline), and their events bubble up here.
  const clearAfter = (el: HTMLElement, property: string) => {
    const done = (e: TransitionEvent) => {
      if (e.target !== el || e.propertyName !== property) return;
      el.style.transition = '';
      el.removeEventListener('transitionend', done);
    };
    el.addEventListener('transitionend', done);
  };

  // A print fades in as it lands. Until then it's at opacity 0 and takes no clicks, so nobody
  // opens a work they can't see yet.
  const fadeIn = (el: HTMLElement) => {
    el.style.transition = 'opacity var(--duration-present-fade) var(--ease-out)';
    el.style.opacity = '';
    el.style.pointerEvents = '';
    clearAfter(el, 'opacity');
  };

  // The objects are thrown, not dropped: each slides in from the left a short way and stops, as
  // the card does when let go while moving.
  const slideIn = (el: HTMLElement) => {
    if (reduceMotion) {
      el.style.transition = 'opacity var(--duration-present-fade) var(--ease-out)';
      clearAfter(el, 'opacity');
    } else {
      el.style.translate = 'calc(var(--present-card-slide) * -1) 0';
      void el.offsetWidth;
      el.style.transition = 'opacity var(--duration-present-fade) var(--ease-out), translate var(--duration-present-slide) var(--ease-out)';
      el.style.translate = '';
      clearAfter(el, 'translate');
    }
    el.style.opacity = '';
  };

  // The player and the mug never move, so they aren't thrown in. They're set down: they fade in a
  // little raised, as a picked-up thing is, and settle. This uses `scale`, since the object
  // scripts set `transform` on the canvas.
  const setDownObject = (el: HTMLElement) => {
    if (reduceMotion) {
      el.style.transition = 'opacity var(--duration-present-fade) var(--ease-out)';
      clearAfter(el, 'opacity');
    } else {
      el.style.scale = 'var(--card-lift-scale)';
      void el.offsetWidth;
      el.style.transition = 'opacity var(--duration-present-fade) var(--ease-out), scale var(--duration-present-slide) var(--ease-out)';
      el.style.scale = '';
      clearAfter(el, 'scale');
    }
    el.style.opacity = '';
  };

  const reveal = () => {
    if (revealed) return;
    revealed = true;

    // The prints and section headings, nearest the name first, measured where they show now, so
    // a print dragged on an earlier visit counts from where it lies.
    const centre = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const o = centre(start);
    const distance = (el: HTMLElement) => {
      const c = centre(el);
      return Math.hypot(c.x - o.x, c.y - o.y);
    };
    const objectEls = new Set<HTMLElement>(objects.flatMap((obj) => (obj.still ? [obj.still, obj.canvas] : [obj.canvas])));
    const flat = [...sheet.querySelectorAll<HTMLElement>('[data-present]')]
      .filter((el) => !objectEls.has(el))
      .map((el) => ({ el, d: distance(el) }))
      .sort((a, b) => a.d - b.d)
      .map((it) => it.el);

    // Hide them by opacity before the class comes off, so nothing flashes on in between, then
    // make the browser take that in before any of them starts to fade.
    flat.forEach((el) => {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
    });
    objects.forEach((obj) => obj.still && (obj.still.style.opacity = '0'));
    root.classList.remove('is-presenting');
    void sheet.offsetWidth;

    const stagger = reduceMotion ? 0 : PRESENT_STAGGER;
    flat.forEach((el, i) => {
      // Lean each print a different way, a different amount, so the set doesn't look stamped.
      const tilt = (i % 2 ? 1 : -1) * PRESENT_TILT * (0.5 + ((i * 0.618) % 1) * 0.5);
      setTimeout(() => {
        fadeIn(el);
        if (el.matches('[data-card]')) setDown(el, tilt);
      }, i * stagger);
    });

    // The 3D objects land after the last print. The sheet unlocks then too: an object can only
    // be picked up once it's live, and its canvas is shown as soon as it is.
    const after = flat.length * stagger;
    setTimeout(() => {
      unlock();
      objects.forEach(land);
      landedAll();
    }, after);
  };

  // Puts an object on the paper: live if it has drawn by now, as its picture if not.
  const land = (obj: DeskObject) => {
    obj.landed = true;
    if (obj.ok) {
      if (obj.still) obj.still.hidden = true;
      (obj.arrive === 'slide' ? slideIn : setDownObject)(obj.canvas);
    } else if (obj.still) {
      (obj.arrive === 'slide' ? slideIn : setDownObject)(obj.still);
      obj.slideEnd = performance.now() + (reduceMotion ? 0 : readTime('--duration-present-slide'));
    }
  };

  // The live canvas fades in over the picture, which goes once it's covered. They show the same
  // thing, so the fade only hides small differences in the light. If the picture is still sliding
  // in, the canvas takes over the rest of the slide, so it's never live but unseen.
  const goLive = (obj: DeskObject) => {
    const { still, canvas } = obj;
    const property = obj.arrive === 'slide' ? 'translate' : 'scale';
    // Without a picture there's nothing on the paper yet, so the canvas lands as it would have.
    if (!still) {
      (obj.arrive === 'slide' ? slideIn : setDownObject)(canvas);
      return;
    }
    const left = Math.round(obj.slideEnd - performance.now());
    if (left > 0) {
      canvas.style[property] = getComputedStyle(still)[property];
      void canvas.offsetWidth;
      canvas.style.transition = `opacity var(--duration-quick) var(--ease-out), ${property} ${left}ms var(--ease-out)`;
      canvas.style[property] = '';
      // Clear the transition after whichever of the two ends last, or the other is cut short.
      clearAfter(canvas, left >= readTime('--duration-quick') ? property : 'opacity');
    } else {
      canvas.style.transition = 'opacity var(--duration-quick) var(--ease-out)';
      clearAfter(canvas, 'opacity');
    }
    canvas.style.opacity = '';
    setTimeout(() => {
      if (!canvas.dataset.contextLost) still.hidden = true;
    }, readTime('--duration-quick'));
  };

  const mountObject = (obj: DeskObject) =>
    obj
      .mount()
      .then((ok) => (ok ? frames().then(() => true) : false))
      .then((ok) => {
        obj.ok = ok;
        if (!ok) {
          // The picture stays in its place, and takes over describing the object.
          const label = obj.canvas.getAttribute('aria-label');
          if (obj.still && label) obj.still.alt = label;
          return;
        }
        if (obj.landed) goLive(obj);
      });

  if (active) lock();

  return {
    active,
    /** Resolves once every 3D object has loaded or failed, or after PRINT_LATER_DELAY.cap ms. */
    objectsSettled: settledPromise,
    /** Resolves once the opening has set everything down, or straight away when there's no opening. */
    landed: landedPromise,
    /**
     * A 3D object with a still picture that shows until it has drawn. Its canvas stays clear
     * until then. `mount` is called when it's time to load it.
     */
    addObject(still: HTMLImageElement | null, canvas: HTMLElement, mount: () => Promise<boolean>, arrive: Arrival, lazy = false) {
      canvas.style.opacity = '0';
      // Without the opening, the pictures are already on the paper.
      objects.push({ still, canvas, mount, arrive, landed: !active, slideEnd: 0, lazy });
    },
    /** Start, once every object has been added. */
    begin() {
      if (!active) {
        landedAll();
        // Nothing is waiting on the objects, so they load once the page has settled, one after another.
        objects.forEach((obj, i) => {
          // A lazy object's mount waits for a reach by itself, and nothing waits for it.
          if (obj.lazy) return void mountObject(obj);
          mounts.push(
            new Promise<void>((resolve) => {
              const go = () => mountObject(obj).then(resolve, resolve);
              const { idle, idleStep, timer, timerStep } = OBJECT_LOAD_DELAY;
              if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: idle + i * idleStep });
              else setTimeout(go, timer + i * timerStep);
            }),
          );
        });
        allMounted();
        return;
      }
      // Only what shows in the opening view is waited for. The rest lands anyway and finishes
      // loading off screen.
      const v = viewport.getBoundingClientRect();
      const onScreen = (img: HTMLImageElement) => {
        const r = img.getBoundingClientRect();
        return r.right > v.left && r.left < v.right && r.bottom > v.top && r.top < v.bottom;
      };
      const images = [...sheet.querySelectorAll<HTMLImageElement>('[data-present] img, img[data-present]')]
        .filter(onScreen)
        .map((img) => img.decode().catch(() => {}));
      let begun = false;
      const go = () => {
        if (begun) return;
        begun = true;
        clearTimeout(cap);
        reveal();
        objects.forEach((obj) => (obj.lazy ? void mountObject(obj) : mounts.push(mountObject(obj))));
        allMounted();
      };
      // The prints wait for the paper cover too (PaperCover.astro and LiftCover.astro), so they're set down on a finished
      // sheet rather than under the cover. It lifts well inside PRESENT_MAX_WAIT.
      const sheetShown = (window as Window & { sheetShown?: Promise<void> }).sheetShown;
      const cap = setTimeout(go, PRESENT_MAX_WAIT - performance.now());
      Promise.all([...images, sheetShown]).then(go);
    },
  };
}
