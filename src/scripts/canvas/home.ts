// The home page's script: it wires the canvas, the prints, the ink, the 3D objects and the opening
// together. Home.astro renders the sheet, and /test shows the same sheet, so both run this.

import { createCanvas } from './canvas';
import { createCards } from './cards';
import { createViewer } from './viewer';
import { createResumeView } from './resume';
import { createInk, tuneInkFilters } from './ink';
import { createPresentation } from './present';
import { createPrints } from './prints';
import { CANVAS_RESTORE_KEY, CANVAS_SCALE, DRAG_HINT_DISMISS, RECENTRE_SHOW_DISTANCE } from '../../config/canvas';
import { HOME_LAYOUT, HOME_START } from '../../config/home-layout';
import printMask from '../../assets/textures/paper-recycled-print.webp?url';
import { setMugPlace } from './physics';
import { mountDeskObjects } from './desk-objects';
import { reloadOnResize } from './recompose';
import { isOff, onTuningPage } from '../shared/tuning';
import { hideCutCaptions } from './captions';
import { createFrameMeter } from './frame-meter';

export function startHome() {
  const viewport = document.querySelector<HTMLElement>('[data-viewport]')!;
  const sheet = document.querySelector<HTMLElement>('[data-sheet]')!;
  const start = document.querySelector<HTMLElement>('[data-start]')!;
  const nameBlock = document.querySelector<HTMLElement>('[data-name-block]')!;

  // ChooseComposition has set the scale and the objects' places for this screen on the html
  // element. Read them back here, so the sums live in one place.
  const rootStyle = getComputedStyle(document.documentElement);
  const cssNumber = (name: string) => parseFloat(rootStyle.getPropertyValue(name));
  const placeOf = (name: string) => {
    const x = cssNumber(`--${name}-x`);
    const y = cssNumber(`--${name}-y`);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : { x: cssNumber('--opening-start-x') || HOME_START.x, y: cssNumber('--opening-start-y') || HOME_START.y };
  };
  const openScale = cssNumber('--opening-scale') || CANVAS_SCALE;
  const places = {
    idCard: placeOf('id-card'),
    coffeeMug: placeOf('coffee-mug'),
    figmaBadge: placeOf('figma-badge'),
  };
  setMugPlace(places.coffeeMug);
  // Once the real fonts are in, FitSheet places everything again (home-placed), and on a phone the
  // stack can move the objects. They read their places when they go live, which on /test can be
  // long after, so the places follow.
  window.addEventListener('home-placed', () => {
    places.idCard = placeOf('id-card');
    places.coffeeMug = placeOf('coffee-mug');
    places.figmaBadge = placeOf('figma-badge');
    setMugPlace(places.coffeeMug);
  });

  reloadOnResize(viewport);
  tuneInkFilters();

  // The sheet opens on the name, except coming back from a case study, where ReturnSpot has
  // already put it back on the print and marked it.
  // Things on the sheet that follow its pan, such as the ID card's canvas.
  const onPan: (() => void)[] = [];
  const canvas = createCanvas(viewport, sheet, {
    start,
    scale: openScale,
    restoreKey: CANVAS_RESTORE_KEY,
    restoreWhen: () => 'restore' in sheet.dataset,
    onChange: () => onPan.forEach((f) => f()),
    // A flick can come to rest on the name or on a section of work, the outline of its prints.
    snapTo: () => [
      nameBlock.getBoundingClientRect(),
      ...[...sheet.querySelectorAll('.area')].map((area) => {
        const boxes = [...area.querySelectorAll('[data-card-art]')].map((a) => a.getBoundingClientRect());
        const left = Math.min(...boxes.map((b) => b.left));
        const top = Math.min(...boxes.map((b) => b.top));
        return new DOMRect(left, top, Math.max(...boxes.map((b) => b.right)) - left, Math.max(...boxes.map((b) => b.bottom)) - top);
      }),
    ],
  });
  // The résumé's turn depends on the composition, and cards.ts reads a print's resting turn from
  // data-rotate.
  const resume = document.querySelector<HTMLElement>('[data-resume-open]');
  if (resume) {
    const turn = cssNumber('--resume-rotate');
    resume.dataset.rotate = String(Number.isFinite(turn) ? turn : HOME_LAYOUT[0].resume.rotate);
  }
  const cards = createCards(sheet, canvas);
  createViewer(cards);
  createResumeView(cards);
  const presentation = createPresentation({ viewport, sheet, start, setDown: cards.setDown });
  // The prints' images are sized for the opening scale and get bigger files after a pinch. The
  // row that starts off screen loads once the 3D objects have, so it doesn't hold them up.
  const prints = createPrints(viewport, sheet, canvas.state);
  onPan.push(prints.sharpen);
  // Coming back from a case study can restore a pinch, which happened before this was listening.
  prints.sharpen();

  // The ink runs once into a picture rather than live on the text, which lagged the pan on phones.
  const ink = createInk(nameBlock, () => canvas.state().scale);
  onPan.push(ink.rescale);

  // The printed intro is masked by the paper's own tile, so the specks in its
  // ink fall on the paper's own fibres. The tile repeats from the sheet's corner, so the mask is
  // shifted back by the intro's place on the sheet. Its place only changes when the intro rewraps.
  const print = document.querySelector<HTMLElement>('[data-print]');
  if (print) {
    const align = () => {
      const p = print.getBoundingClientRect();
      const s = sheet.getBoundingClientRect();
      const k = s.width / sheet.offsetWidth || 1;
      print.style.setProperty('--print-x', String((p.left - s.left) / k));
      print.style.setProperty('--print-y', String((p.top - s.top) / k));
    };
    align();
    document.fonts.ready.then(align);
    new ResizeObserver(align).observe(nameBlock);
    // ?off=mask on the tuning page leaves the intro as plain live text, for the blackout hunt.
    if (!isOff('mask')) {
      const mask = new Image();
      mask.src = printMask;
      mask.decode().then(() => print.classList.add('is-ready'), () => {});
    }
  }

  const watchPan = (f: () => void) => {
    onPan.push(f);
    return () => {
      const i = onPan.indexOf(f);
      if (i >= 0) onPan.splice(i, 1);
    };
  };
  mountDeskObjects(presentation, { viewport, sheet, state: canvas.state, onChange: watchPan }, places);

  // The pen arrows draw themselves once everything has been set down.
  if (document.querySelector('[data-pointer]')) {
    presentation.landed.then(() => {
      const root = document.documentElement;
      if (!root.classList.contains('is-pointing')) return;
      root.classList.add('is-drawing');
      void document.body.offsetWidth;
      root.classList.remove('is-pointing');
    });
  }

  // The phones' drag hint goes once the visitor has panned a little way from where the sheet sat
  // when everything landed. Nothing is saved, so it comes back on every load.
  const hint = document.querySelector('[data-pointer="hint"]');
  if (hint) {
    presentation.landed.then(() => {
      const from = canvas.state();
      let gone = false;
      onPan.push(() => {
        if (gone) return;
        const now = canvas.state();
        if (Math.hypot(now.x - from.x, now.y - from.y) < DRAG_HINT_DISMISS.distance) return;
        gone = true;
        // Toggle on the hint itself rather than <html> so dismissing it mid-pan doesn't
        // recalculate styles for the whole document.
        hint.classList.add('is-gone');
      });
    });
  }

  // Quiet on-screen way back to the centre once the visitor pans away or pinches in,
  // so phone and mouse-only visitors don't have to guess the Home key.
  // Measure the anchor once (and on layout updates) so panning stays free of DOM reads.
  const recentreBtn = document.querySelector<HTMLButtonElement>('[data-recentre]');
  if (recentreBtn) {
    let sx = start.offsetLeft;
    let sy = start.offsetTop;
    let vw = viewport.clientWidth;
    let vh = viewport.clientHeight;
    const measureAnchor = () => {
      sx = start.offsetLeft;
      sy = start.offsetTop;
      vw = viewport.clientWidth;
      vh = viewport.clientHeight;
    };
    const syncRecentre = () => {
      const s = canvas.state();
      const away = Math.hypot(s.x + sx * s.scale - vw / 2, s.y + sy * s.scale - vh / 2);
      const zoomed = s.scale > openScale + 0.02;
      const shouldHide = away < RECENTRE_SHOW_DISTANCE && !zoomed;
      if (recentreBtn.hidden !== shouldHide) recentreBtn.hidden = shouldHide;
    };
    window.addEventListener('home-placed', () => {
      measureAnchor();
      syncRecentre();
    });
    window.addEventListener('resize', () => {
      measureAnchor();
      syncRecentre();
    });
    recentreBtn.addEventListener('click', () => {
      canvas.recentre(true);
      viewport.focus({ preventScroll: true });
    });
    onPan.push(syncRecentre);
    presentation.landed.then(() => {
      measureAnchor();
      syncRecentre();
    });
  }

  // /test?frames shows how many frames came late during the last pan (frame-meter.ts).
  if (onTuningPage() && new URLSearchParams(location.search).has('frames')) {
    const meter = createFrameMeter();
    onPan.push(meter.moved);
  }

  // Captions the opening view cuts at the screen's edge wait for a pan to show them whole.
  // The text is measured again once the real fonts are in and the page is placed.
  const captions = hideCutCaptions(viewport, sheet);
  let panned = false;
  const mark = () => {
    if (!panned) captions.mark();
  };
  mark();
  document.fonts.ready.then(mark);
  window.addEventListener('home-placed', mark);
  presentation.landed.then(() => {
    mark();
    onPan.push(() => {
      panned = true;
      captions.check();
    });
  });

  prints.loadVisible();
  presentation.begin();
  presentation.objectsSettled.then(prints.loadRest);
}
