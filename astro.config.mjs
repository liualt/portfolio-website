import { defineConfig, fontProviders } from 'astro/config';
import mdx from '@astrojs/mdx';

// Fonts are downloaded at build time and served from this site. The picks come from /test.
// tokens.css maps each family's variable to a role (--font-display, --font-hand and so on).
export default defineConfig({
  integrations: [mdx()],
  // The résumé's page is an SVG made from the PDF, and the desk on /test draws it from a picture
  // made from that SVG at build time (ResumeSheet.astro). It's our own file, so rasterizing it is safe.
  image: { dangerouslyProcessSVG: true },
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'EB Garamond',
      cssVariable: '--font-eb-garamond',
      weights: ['400 800'],
      styles: ['normal', 'italic'],
      subsets: ['latin'],
      fallbacks: ['Garamond', 'Georgia', 'serif'],
    },
    // Homemade Apple only draws the role line, so the full 48 KB file is cut down to the letters it
    // needs plus lowercase and a little punctuation for the handwritten notes to come (13 KB).
    // Add the glyphs before writing anything new in it. The font is Apache 2.0, which allows this.
    // Remade from the Fontsource file with:
    //   pyftsubset <file> --text="UI|/X Designer abcdefghijklmnopqrstuvwxyz.,'!?-" --flavor=woff2
    {
      provider: fontProviders.local(),
      name: 'Homemade Apple',
      cssVariable: '--font-homemade-apple',
      fallbacks: ['Segoe Script', 'cursive'],
      options: {
        variants: [{ src: ['./src/assets/fonts/homemade-apple-subset.woff2'], weight: 400, style: 'normal' }],
      },
    },
    {
      provider: fontProviders.fontsource(),
      name: 'DM Sans',
      cssVariable: '--font-dm-sans',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['system-ui', 'sans-serif'],
    },
  ],
});
