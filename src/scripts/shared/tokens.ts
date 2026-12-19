// Read design tokens in scripts. Tokens registered with @property in tokens.css come back as
// real pixels or milliseconds, so there is maths to do with them even if they were written in rem.

const root = () => getComputedStyle(document.documentElement);

/** A <length> token, in pixels. */
export const readLength = (name: string) => parseFloat(root().getPropertyValue(name)) || 0;

/** A <time> token, in milliseconds. */
export const readTime = (name: string) => {
  const v = root().getPropertyValue(name).trim();
  return v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000;
};

/** An easing token, for the Web Animations API, which can't read var(). */
export const readEase = (name: string) => root().getPropertyValue(name).trim() || 'ease';

/** A plain number token, such as an ink strength. */
export const readNumber = (name: string) => Number(root().getPropertyValue(name)) || 0;

/** The root font size in px: what 1rem is right now. */
export const rootRem = () => parseFloat(root().fontSize) || 16;

/** A token as written, such as a colour. */
export const readValue = (name: string) => root().getPropertyValue(name).trim();

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

/** Run the callback again when the window or the browser font size changes, so lengths stay right. */
export function onTokensChange(callback: () => void) {
  window.addEventListener('resize', callback);
  // A change to the browser's default font size resizes the root element without a window resize.
  const probe = new ResizeObserver(callback);
  probe.observe(document.documentElement);
  return () => {
    window.removeEventListener('resize', callback);
    probe.disconnect();
  };
}
