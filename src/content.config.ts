import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One file per project in src/content/projects.
// Projects with caseStudy: true get a page at /work/<file name>.
const projects = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      // "product" or "brand". Use a [placeholder] string until it is known.
      type: z.string(),
      role: z.string(),
      line: z.string(),
      years: z.string(),
      order: z.number(),
      size: z.enum(['feature', 'standard', 'small']),
      caseStudy: z.boolean().default(false),
      // What the work covers, shown under its title on the canvas, such as "App design, Prototyping".
      covers: z.string().optional(),
      // Optional case-study scan metadata shown in the top summary bar.
      scale: z.string().optional(),
      stack: z.string().optional(),
      links: z.array(z.object({ label: z.string(), href: z.string() })).default([]),
      // Optional chapter jump links shown below the metadata bar on long case studies.
      sections: z.array(z.object({ id: z.string(), label: z.string() })).default([]),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      // More prints of the work that lie on the canvas beside the cover, such as a logo next to
      // its business cards. They open the same work. src/config/canvas-layout.ts places them.
      prints: z.array(z.object({ src: image(), alt: z.string() })).default([]),
      // Works that aren't case studies open full screen on the canvas and show these, in order.
      full: z.array(z.object({ src: image(), alt: z.string() })).default([]),
    }),
});

export const collections = { projects };
