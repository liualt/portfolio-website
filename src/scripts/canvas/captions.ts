// Captions cut by the screen's edge at the opening.
//
// The opening view shows the nearest print of each section peeking in at the screen's edge, and its
// one-line caption runs past the print, so a few stray letters showed at the edge ("ckathon").
// DESIGN.md wants only pictures at the sides. A caption the opening view cuts stays hidden until a
// pan brings it fully on screen or takes it fully off, or its print is picked up or focused, and
// from then on it's an ordinary caption.

import { CAPTION_CHECK_AFTER } from '../../config/canvas';

export function hideCutCaptions(viewport: HTMLElement, sheet: HTMLElement) {
  let cut: HTMLElement[] = [];

  const inside = (r: DOMRect, v: DOMRect) => r.left >= v.left && r.right <= v.right && r.top >= v.top && r.bottom <= v.bottom;
  const outside = (r: DOMRect, v: DOMRect) => r.right <= v.left || r.left >= v.right || r.bottom <= v.top || r.top >= v.bottom;

  /** Mark the captions and section headers the screen's edge cuts right now. Only before the visitor has panned. */
  const mark = () => {
    const v = viewport.getBoundingClientRect();
    for (const c of cut) delete c.dataset.cut;
    cut = [...sheet.querySelectorAll<HTMLElement>('.caption, .area .head')].filter((c) => {
      const r = c.getBoundingClientRect();
      return r.width > 0 && !inside(r, v) && !outside(r, v);
    });
    for (const c of cut) c.dataset.cut = '';
  };

  /**
   * After a pan, show the marked captions that are now wholly on screen or wholly off it. Measuring
   * on every frame of a pan forced a style pass per frame, so it waits until the sheet has been
   * still for CAPTION_CHECK_AFTER ms.
   */
  let wait = 0;
  const check = () => {
    if (!cut.length) return;
    clearTimeout(wait);
    wait = window.setTimeout(measure, CAPTION_CHECK_AFTER);
  };
  const measure = () => {
    const v = viewport.getBoundingClientRect();
    cut = cut.filter((c) => {
      const r = c.getBoundingClientRect();
      if (!inside(r, v) && !outside(r, v)) return true;
      delete c.dataset.cut;
      return false;
    });
  };

  // A print can be dragged on screen without the sheet moving, so picking it up, or tabbing to it,
  // shows its caption too.
  const showFor = (e: Event) => {
    const card = (e.target as Element).closest?.('[data-card]');
    if (!card) return;
    cut = cut.filter((c) => {
      if (!card.contains(c)) return true;
      delete c.dataset.cut;
      return false;
    });
  };
  sheet.addEventListener('pointerdown', showFor, true);
  sheet.addEventListener('focusin', showFor);

  return { mark, check };
}
