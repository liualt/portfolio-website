// The ink on the name, role and intro, drawn once into a picture.
//
// The ink is an SVG filter: noise, a displacement and a blur. Left on the live text, the browser
// runs it again every time it redraws that part of the sheet, and on phones that happens while
// panning, so the sheet lagged whenever the name was on screen. Here the same filters run once
// into a canvas behind the text, and the text itself turns transparent. It's still there, so it
// can be selected and read aloud, but panning only moves a finished picture.
//
// The picture is drawn again when its sharpness would change: after a pinch settles at a new
// scale, or when the window or the browser font size changes. Browsers that can't run an SVG
// filter on a canvas keep the live filters.

import { INK_BAKE_PAD, INK_MAX_PIXEL_RATIO, INK_REDRAW_DELAY, INK_SUPERSAMPLE, INK_SUPERSAMPLE_BELOW_DPR } from '../../config/canvas';
import { onTokensChange, readNumber } from '../shared/tokens';

/**
 * SVG filter attributes can't read CSS variables, so the ink numbers are copied over from the
 * tokens once at load. Strength runs 0 to 1 and texture size 1 to 10. Strength scales how far
 * the edge is shoved and frayed and how thick the dark rim is. Texture size sets the fibre's grain.
 */
export function tuneInkFilters() {
  const rim = readNumber('--ink-rim');
  const mottle = readNumber('--ink-mottle');
  for (const filter of document.querySelectorAll<SVGFilterElement>('[data-ink]')) {
    const key = filter.dataset.ink!;
    const s = readNumber(`--${key}-ink-strength`);
    const size = readNumber(`--${key}-ink-size`);
    const part = (name: string) => filter.querySelector(`[data-part="${name}"]`)!;
    part('fibre').setAttribute('baseFrequency', (2.4 / size).toFixed(3));
    part('rough').setAttribute('scale', (2.2 * s).toFixed(2));
    part('spread').setAttribute('stdDeviation', (0.35 + 0.55 * s).toFixed(2));
    part('fray').setAttribute('k3', (0.7 * s).toFixed(2));
    part('fray').setAttribute('k4', (-0.35 * s).toFixed(2));
    part('mottle').setAttribute('values', `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${(-2 * mottle).toFixed(2)} 0 0 0 ${(1 + 0.6 * mottle).toFixed(2)}`);
    part('core').setAttribute('radius', (0.9 * s).toFixed(2));
    part('rim').setAttribute('values', `0.45 0 0 0 0  0 0.45 0 0 0  0 0 0.45 0 0  0 0 0 ${rim.toFixed(2)} 0`);
  }
}

/** Whether this browser can do everything the baking needs. */
function canBake() {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx || !('letterSpacing' in ctx) || !('fontBoundingBoxAscent' in TextMetrics.prototype)) return false;
  ctx.filter = 'blur(1px)';
  return ctx.filter === 'blur(1px)';
}

/**
 * A canvas filter works in canvas pixels, and the live filter in CSS pixels of the text. So each
 * filter gets a copy with its lengths multiplied by the canvas's pixels per CSS pixel, which
 * keeps the grain, the rough edge and the bleed the same size on screen.
 */
function scaledFilter(key: string, ratio: number) {
  const live = document.getElementById(`ink-${key}`);
  if (!live) return null;
  const id = `ink-${key}-baked`;
  document.getElementById(id)?.remove();
  const copy = live.cloneNode(true) as SVGFilterElement;
  copy.id = id;
  copy.removeAttribute('data-ink');
  // These attributes can hold one number or two (x and y), so each number is scaled.
  const times = (n: Element, name: string, k: number) =>
    n.setAttribute(name, (n.getAttribute(name) ?? '0').trim().split(/[\s,]+/).map((v) => Number(v) * k).join(' '));
  for (const n of copy.querySelectorAll('feTurbulence')) times(n, 'baseFrequency', 1 / ratio);
  for (const n of copy.querySelectorAll('feDisplacementMap')) times(n, 'scale', ratio);
  for (const n of copy.querySelectorAll('feGaussianBlur')) times(n, 'stdDeviation', ratio);
  for (const n of copy.querySelectorAll('feMorphology')) times(n, 'radius', ratio);
  live.after(copy);
  return id;
}

/**
 * Takes over the ink for the texts inside `block` that carry `data-ink-text`. `scale` reports the
 * sheet's current scale. Call `rescale` whenever the sheet moves: it's cheap, and only redraws
 * once a new scale has held for a moment.
 */
export function createInk(block: HTMLElement, scale: () => number) {
  const texts = [...block.querySelectorAll<HTMLElement>('[data-ink-text]')];
  if (!texts.length || !canBake()) return { rescale() {} };

  const canvas = document.createElement('canvas');
  canvas.className = 'ink-bake';
  canvas.setAttribute('aria-hidden', 'true');
  // A software canvas is painted into the sheet's own layer with everything else, so it pans
  // for free and blends into the paper once, instead of becoming a layer of its own.
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d', { willReadFrequently: true })!;
  const range = document.createRange();
  const highContrast = matchMedia('(forced-colors: active)');
  let ratio = 0;
  // The block's size at the last drawing, so a resize that changed nothing doesn't draw it again.
  let drawnW = 0;
  let drawnH = 0;

  // Only supersample on low-DPR screens (e.g. 1x laptops) where rough ink edges otherwise land on
  // whole pixels. High-DPR phones already have 2.5–3x density.
  const supersample = () => (devicePixelRatio < INK_SUPERSAMPLE_BELOW_DPR ? INK_SUPERSAMPLE : 1);
  const pixelRatio = () => Math.min(devicePixelRatio * scale() * supersample(), INK_MAX_PIXEL_RATIO);

  function draw() {
    // In high contrast mode the text goes back to plain system colours, so the live text shows.
    if (highContrast.matches) {
      block.classList.remove('is-inked');
      canvas.remove();
      return;
    }
    ratio = pixelRatio();
    drawnW = block.offsetWidth;
    drawnH = block.offsetHeight;
    const box = block.getBoundingClientRect();
    // The scale the block is drawn at right now, measured rather than taken from the canvas
    // state, so the words still land in place if the sheet's transform hasn't caught up yet.
    const s = box.width / parseFloat(getComputedStyle(block).width) || scale();

    // Measure each inked text tightly (skipping un-inked siblings like the printed intro) so
    // feTurbulence only runs over the pixels that actually carry ink.
    const items = texts.map((text) => {
      const r = text.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(text).fontSize) * INK_BAKE_PAD;
      const x0 = (r.left - box.left) / s - pad;
      const y0 = (r.top - box.top) / s - pad;
      const x1 = (r.right - box.left) / s + pad;
      const y1 = (r.bottom - box.top) / s + pad;
      return { text, x0, y0, x1, y1 };
    });
    const minX = Math.min(...items.map((it) => it.x0));
    const minY = Math.min(...items.map((it) => it.y0));
    const maxX = Math.max(...items.map((it) => it.x1));
    const maxY = Math.max(...items.map((it) => it.y1));
    const w = maxX - minX;
    const h = maxY - minY;
    canvas.width = Math.ceil(w * ratio);
    canvas.height = Math.ceil(h * ratio);
    Object.assign(canvas.style, { left: `${minX}px`, top: `${minY}px`, width: `${w}px`, height: `${h}px` });
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const { text, x0, y0, x1, y1 } of items) {
      const key = text.dataset.inkText!;
      const filter = scaledFilter(key, ratio);
      // The colour comes from the text's line, because the text itself is transparent once inked.
      const color = getComputedStyle(text.closest('.t') ?? text).color;
      // Align the scratch canvas origin to whole device pixels relative to the main canvas so
      // compositing at (ox, oy) introduces zero subpixel shift between lines.
      const ox = Math.floor((x0 - minX) * ratio);
      const oy = Math.floor((y0 - minY) * ratio);
      scratch.width = Math.max(1, Math.ceil((x1 - minX) * ratio) - ox);
      scratch.height = Math.max(1, Math.ceil((y1 - minY) * ratio) - oy);
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, scratch.width, scratch.height);
      sctx.setTransform(ratio, 0, 0, ratio, -(minX * ratio + ox), -(minY * ratio + oy));
      sctx.fillStyle = color;

      // Each word is drawn where the browser laid it out, so the line breaks, the spacing round
      // the role's slash and the intro's wrapping all match the real text exactly.
      const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        const parent = node.parentElement!;
        if (parent.closest('.visually-hidden')) continue;
        const cs = getComputedStyle(parent);
        sctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        sctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
        // A range's box starts at the top of the font's ascent, so the baseline sits that far down.
        const ascent = sctx.measureText('M').fontBoundingBoxAscent;
        const put = (str: string, start: number, end: number) => {
          range.setStart(node!, start);
          range.setEnd(node!, end);
          const rects = range.getClientRects();
          if (rects.length === 1) {
            const r = rects[0];
            sctx.fillText(str, (r.left - box.left) / s, (r.top - box.top) / s + ascent);
            return true;
          }
          return false;
        };
        for (const m of node.data.matchAll(/\S+/g)) {
          const start = m.index!;
          if (put(m[0], start, start + m[0].length)) continue;
          // A long word broken across two lines is drawn a character at a time.
          for (let i = start; i < start + m[0].length; i++) put(node.data[i], i, i + 1);
        }
      }

      ctx.filter = filter ? `url(#${filter})` : 'none';
      ctx.drawImage(scratch, ox, oy);
      ctx.filter = 'none';
    }

    if (!canvas.isConnected) block.prepend(canvas);
    block.classList.add('is-inked');
  }

  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(draw, INK_REDRAW_DELAY);
  };

  // A resize observer reports once as soon as it starts, with the size just drawn. Skip any
  // report that changed neither the block's size nor the pixel ratio.
  const changed = () => {
    if (block.offsetWidth === drawnW && block.offsetHeight === drawnH && pixelRatio() === ratio) return;
    later();
  };

  document.fonts.ready.then(() => {
    draw();
    onTokensChange(changed);
    // The block itself can change size without the window doing so, and the words move with it.
    new ResizeObserver(changed).observe(block);
    highContrast.addEventListener('change', draw);
  });

  return {
    rescale() {
      if (ratio && pixelRatio() !== ratio) later();
    },
  };
}
