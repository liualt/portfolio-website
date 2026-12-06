// Opens the résumé for reading (ResumeView.astro) when the sheet on the desk is clicked. The sheet
// is picked up first, the way a print is before its work opens, so the crease flattens as it
// rises. It's set back down on the paper once the view closes.
//
// The view has an address (#resume), so the back button closes it and a shared link opens it.

interface CardLookup {
  pickUp: (el: HTMLElement) => Promise<void>;
  setDown: (el: HTMLElement, tilt: number) => void;
}

const HASH = '#resume';

export function createResumeView(cards: CardLookup) {
  const dialog = document.querySelector<HTMLDialogElement>('[data-resume-view]');
  const template = document.querySelector<HTMLTemplateElement>('template[data-resume-pages]');
  const sheet = document.querySelector<HTMLElement>('[data-resume-open]');
  if (!dialog || !template || !sheet) return;
  const body = dialog.querySelector<HTMLElement>('[data-resume-body]')!;
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-resume-close]')!;

  let pushed = false;
  let raised = false;
  let opening = false;
  let closeRequested = false;
  // Return focus to whichever trigger opened the view (the folded sheet or the Résumé slip).
  let opener: HTMLElement = sheet;

  const open = ({ push = true, trigger = sheet } = {}) => {
    // A work's view may have opened while the sheet was lifting. Two views mustn't stack.
    if (document.querySelector('dialog[open]')) return false;
    opener = trigger;
    // The pages are only put in the first time, so their pictures load when they're asked for.
    if (!body.childElementCount) body.append(template.content.cloneNode(true));
    dialog.showModal();
    dialog.scrollTop = 0;
    if (push) history.pushState({ resume: true }, '', HASH);
    pushed = push;
    closeRequested = false;
    return true;
  };

  // Going back closes it through popstate when opening added an entry, so the address and the
  // view always agree.
  const requestClose = () => {
    // Already on its way out. Going back a second time would leave the site.
    if (!dialog.open || closeRequested) return;
    closeRequested = true;
    if (pushed) history.back();
    else dialog.close();
  };

  closeButton.addEventListener('click', requestClose);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    requestClose();
  });
  dialog.addEventListener('close', () => {
    // If the view closed some other way while its entry is still on top, such as an Escape the
    // browser wouldn't let be cancelled, go back over that entry rather than leave it behind.
    if (pushed && !closeRequested) history.back();
    else if (location.hash === HASH && !pushed) history.replaceState(history.state, '', location.pathname + location.search);
    pushed = false;
    if (raised) cards.setDown(sheet, 0);
    raised = false;
    opener.focus({ preventScroll: true });
  });
  window.addEventListener('popstate', () => {
    if (location.hash === HASH) open({ push: false });
    else if (dialog.open) {
      // The entry is gone already, so closing mustn't go back again.
      pushed = false;
      dialog.close();
    }
  });

  sheet.addEventListener('click', () => {
    if (opening || dialog.open) return;
    opening = true;
    raised = true;
    cards.pickUp(sheet).then(() => {
      opening = false;
      // A drag that started while it was coming up has the sheet now, so don't open under it.
      if (sheet.classList.contains('is-held')) {
        raised = false;
        return;
      }
      if (!open()) {
        raised = false;
        cards.setDown(sheet, 0);
      }
    });
  });

  // Other Résumé links on the page link to the PDF, for visitors without scripts. With them, the
  // reading view opens instead, and its download link is one click away.
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-resume-link]')) {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      if (!dialog.open) open({ trigger: link });
    });
  }

  if (location.hash === HASH) open({ push: false });
}
