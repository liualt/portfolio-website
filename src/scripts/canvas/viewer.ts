// Opens a work that isn't a case study full screen. The clicked print grows out of the canvas to
// its place in the view while the paper fades in behind it, then the title and the rest of the
// designs fade in. Closing runs it backwards, so the image shrinks back into its print. A work
// with two prints on the canvas grows from whichever one was clicked.
//
// Each open work gets an address (#wivme), so the back button closes it and a shared link opens
// it. Escape and the close button go back too.

import { readEase, readTime } from '../shared/tokens';

interface CardLookup {
  cardFor: (slug: string) => HTMLElement | null;
  /** Lifts a print and resolves when it's up (or a moment later), so opening starts from the lifted size. */
  pickUp: (el: HTMLElement) => Promise<void>;
  /** Shows a print at the lift height without animating. */
  hold: (el: HTMLElement) => void;
  /** Lets a lifted print down onto the paper. */
  setDown: (el: HTMLElement, tilt: number) => void;
}

export function createViewer(cards: CardLookup) {
  const dialog = document.querySelector<HTMLDialogElement>('[data-viewer]');
  if (!dialog) return;
  const body = dialog.querySelector<HTMLElement>('[data-viewer-body]')!;
  const paper = dialog.querySelector<HTMLElement>('[data-viewer-paper]')!;
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-viewer-close]')!;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const templateFor = (slug: string) => document.querySelector<HTMLTemplateElement>(`template[data-viewer-for="${CSS.escape(slug)}"]`);

  let openSlug: string | null = null;
  // The print the view grew out of. It's hidden while the view is open.
  let source: HTMLElement | null = null;
  // Whether opening added a history entry. If the page loaded on the address, there's nothing to go back to.
  let pushed = false;
  let closing = false;
  // Set as soon as a close is asked for. The animation only starts once going back has gone
  // through, and a second request in that gap mustn't go back again.
  let closeRequested = false;
  // Whether the print stands at the lift height and has to be set down once the view closes. A
  // click lifts it before opening, and closing on screen holds it there. A view opened from its
  // address or the back button never lifted it, so a fade-only close leaves it on the paper.
  let raised = false;
  // A click has lifted a print and is waiting for it to come up. Other clicks wait their turn.
  let picking = false;

  const cardImage = (card: HTMLElement) => card.querySelector<HTMLElement>('[data-card-art] .image');
  const fading = () => [...dialog.querySelectorAll<HTMLElement>('[data-viewer-fade]')];
  /** Where in the view the print lands: the figure showing the same image, or else the cover. */
  const landing = (card: HTMLElement) =>
    body.querySelector<HTMLElement>(`[data-print="${card.dataset.print ?? 0}"]`) ?? body.querySelector<HTMLElement>('[data-viewer-lead]');

  /** The transform that puts `el` (laid out at `to`) over the rectangle `from`, turned by `angle`. */
  const placeOver = (from: DOMRect, to: DOMRect, angle: number) => {
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    return `translate(${dx}px, ${dy}px) rotate(${angle}deg) scale(${from.width / to.width})`;
  };

  const open = (slug: string, { animate = true, push = true, from = null as HTMLElement | null } = {}) => {
    const template = templateFor(slug);
    // Another full-screen view, such as the résumé, may have opened while this print was lifting.
    if (!template || openSlug || document.querySelector('dialog[open]')) return false;
    // The last close's fades hold their final frame, and the paper and the Close button aren't
    // rebuilt between opens, so they'd stay invisible. Clear them before anything new starts.
    for (const animation of dialog.getAnimations({ subtree: true })) animation.cancel();
    body.replaceChildren(template.content.cloneNode(true));
    dialog.showModal();
    dialog.scrollTop = 0;
    openSlug = slug;
    closing = false;
    closeRequested = false;
    if (push) history.pushState({ viewer: slug }, '', `#${slug}`);
    pushed = push;

    const card = from ?? cards.cardFor(slug);
    const image = card && cardImage(card);
    const lead = card && landing(card);
    source = card;
    raised = !!from;
    if (!card || !image || !lead) return true;
    // A second print (Pizzaloca's logo) lands further down the view, so start the view there.
    if (!lead.matches('[data-viewer-lead]')) lead.scrollIntoView({ block: 'center' });
    const angle = Number(card.dataset.rotate) || 0;
    const start = image.getBoundingClientRect();
    // The print has turned into the view, so it leaves the canvas until the view closes.
    card.style.visibility = 'hidden';
    if (!animate || reduceMotion.matches) return true;

    const easeOut = readEase('--ease-out');
    lead.animate([{ transform: placeOver(start, lead.getBoundingClientRect(), angle) }, { transform: 'none' }], {
      duration: readTime('--duration-open'),
      easing: easeOut,
    });
    // The lifted print's shadow goes as it reaches the page, since nothing is under it there.
    lead.animate([{ boxShadow: 'var(--shadow-lifted)' }, { boxShadow: 'var(--shadow-none)' }], {
      duration: readTime('--duration-open-paper'),
      easing: easeOut,
    });
    paper.animate([{ opacity: 0 }, { opacity: 1 }], { duration: readTime('--duration-open-paper'), easing: easeOut });
    const rest = { duration: readTime('--duration-open-rest'), delay: readTime('--delay-open-rest'), easing: easeOut, fill: 'backwards' as const };
    for (const el of fading()) {
      if (!el.contains(lead)) el.animate([{ opacity: 0 }, { opacity: 1 }], rest);
    }
    return true;
  };

  // Put the card back and close. Showing the card first matters: the dialog hands focus back
  // to the card as it closes, and a hidden card can't take it.
  const finish = () => {
    if (source) source.style.visibility = '';
    if (dialog.open) dialog.close();
  };

  const animateClose = () => {
    if (!openSlug || closing) return;
    closing = true;
    const card = source;
    const to = card && cardImage(card);
    const lead = card && landing(card);
    if (reduceMotion.matches || !card || !to || !lead) return finish();

    const easeIn = readEase('--ease-in');
    const now = lead.getBoundingClientRect();
    const onScreen = now.bottom > 0 && now.top < innerHeight;
    const rest = { duration: readTime('--duration-close-rest'), easing: easeIn, fill: 'forwards' as const };
    for (const el of fading()) {
      if (!el.contains(lead)) el.animate([{ opacity: 1 }, { opacity: 0 }], rest);
    }
    const fadePaper = paper.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: readTime('--duration-close-paper'),
      delay: readTime('--delay-close-paper'),
      easing: easeIn,
      fill: 'forwards',
    });

    if (onScreen) {
      const angle = Number(card.dataset.rotate) || 0;
      // The print comes back the way it left: it shrinks to its lifted size, then is set down.
      cards.hold(card);
      raised = true;
      const lifted = placeOver(to.getBoundingClientRect(), now, angle);
      lead
        .animate(
          [
            { transform: 'none', boxShadow: 'var(--shadow-none)' },
            { transform: lifted, boxShadow: 'var(--shadow-lifted)' },
          ],
          { duration: readTime('--duration-open'), easing: readEase('--ease-out'), fill: 'forwards' },
        )
        .finished.then(finish, finish);
    } else {
      // The visitor has scrolled past the image, so there's nothing to shrink back. Just fade.
      lead.animate([{ opacity: 1 }, { opacity: 0 }], rest);
      fadePaper.finished.then(finish, finish);
    }
  };

  /** Close from inside the view. With a history entry, going back closes it through popstate. */
  const requestClose = () => {
    // Already on its way out. Going back a second time would leave the site.
    if (!openSlug || closeRequested) return;
    closeRequested = true;
    if (pushed) return history.back();
    history.replaceState(null, '', location.pathname + location.search);
    animateClose();
  };

  closeButton.addEventListener('click', requestClose);
  dialog.addEventListener('cancel', (e) => {
    // A second Escape during the closing animation can't be held off: the browser shuts the
    // dialog straight away and hands focus back to the card. The card is still hidden then and
    // can't take it, so focus would fall to the top of the page. Show it first.
    if (!e.cancelable) {
      if (source) source.style.visibility = '';
      return;
    }
    e.preventDefault();
    requestClose();
  });

  // However the dialog ended up closed (including the browser forcing it shut on a second
  // Escape), tidy up here so the card is never left hidden.
  dialog.addEventListener('close', () => {
    const slug = openSlug;
    if (!slug) return;
    const prev = source;
    if (source) source.style.visibility = '';
    // Every way out ends here, so a lifted print always comes back down to the paper.
    if (source && raised) cards.setDown(source, 0);
    source = null;
    raised = false;
    openSlug = null;
    closing = false;
    body.replaceChildren();
    // If a secondary print (tabindex="-1") opened the view, hand focus to the work's cover print
    // only when the cover is already in view, so pressing Escape doesn't pan the canvas away.
    if (prev && prev.tabIndex < 0) {
      const cover = cards.cardFor(slug);
      if (cover) {
        const r = cover.getBoundingClientRect();
        if (r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight) cover.focus({ preventScroll: true });
      }
    }
    // If a close was already asked for, going back is under way, so don't go back twice.
    if (location.hash === `#${slug}` && !closeRequested) {
      if (pushed) history.back();
      else history.replaceState(null, '', location.pathname + location.search);
    }
  });

  window.addEventListener('popstate', () => {
    const slug = location.hash.slice(1);
    if (openSlug && slug !== openSlug) animateClose();
    else if (!openSlug && templateFor(slug)) open(slug, { push: false });
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-opens]')) {
    // The print lifts first, then the view opens from its lifted size.
    button.addEventListener('click', () => {
      if (picking || leaving || openSlug) return;
      picking = true;
      cards.pickUp(button).then(() => {
        picking = false;
        // A drag that started while it was coming up has the print now, so don't open under it.
        if (button.classList.contains('is-held')) return;
        if (!open(button.dataset.opens!, { from: button })) cards.setDown(button, 0);
      });
    });
  }

  // Case studies are their own pages. The print that was clicked gets a view-transition name, so
  // the browser grows it into the case study's cover (which has the same name). Coming back is
  // handled by the inline script in ReturnSpot.astro, which has to run before first paint.
  const name = (slug: string) => `work-${slug}`;
  // The print a case study is opening from, from the click until the page is left or comes back.
  let leaving: HTMLAnchorElement | null = null;
  /** Set the print down and clear its name, as if the click had never happened. */
  const stay = () => {
    window.removeEventListener('pointerdown', stay, true);
    window.removeEventListener('keydown', stay, true);
    const link = leaving;
    if (!link) return;
    leaving = null;
    const image = cardImage(link);
    if (image) image.style.viewTransitionName = '';
    cards.setDown(link, 0);
  };
  // Coming back from the browser's cache shows the page as it was left, with the print lifted.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) stay();
  });
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-card]')) {
    link.addEventListener('click', (e) => {
      // Ctrl, Cmd or Shift opens the case study in a new tab or window, so this page doesn't
      // change and the name would stay behind on the print. Two named prints would spoil the
      // next transition.
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      // Only one print may carry a name, or the browser skips the transition.
      if (leaving || picking || openSlug) return;
      leaving = link;
      const image = cardImage(link);
      if (image) image.style.viewTransitionName = name(link.dataset.work!);
      // Lift the print, then go. The transition starts from the lifted print.
      cards.pickUp(link).then(() => {
        if (leaving !== link) return;
        // A drag that started while it was coming up has the print now, so stay on the canvas.
        if (link.classList.contains('is-held')) {
          leaving = null;
          if (image) image.style.viewTransitionName = '';
          return;
        }
        location.href = link.href;
        // If the visitor stops the load, or it fails, the page stays. Their next press or key
        // puts the print back and lets the links work again.
        window.addEventListener('pointerdown', stay, true);
        window.addEventListener('keydown', stay, true);
      });
    });
  }
  // A link to #wivme opens Wivme straight away. Other hashes, like the skip link's #main, are left alone.
  const initial = location.hash.slice(1);
  if (initial && templateFor(initial)) open(initial, { animate: false, push: false });
}
