// /test is the tuning page. Home.astro's `tuning` prop marks it with data-tuning on the html
// element, which switches on tools for hunting problems on a phone. The home page never gets them.

/** Whether this is the tuning page. */
export const onTuningPage = () => document.documentElement.hasAttribute('data-tuning');

/**
 * Whether a suspect has been turned off for the blackout hunt, with ?off= in the address (a
 * comma-separated list such as ?off=hint,mask). Only on the tuning page.
 */
export const isOff = (name: string) => onTuningPage() && (document.documentElement.dataset.off ?? '').split(' ').includes(name);
