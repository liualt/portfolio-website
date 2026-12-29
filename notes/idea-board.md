# Plan and idea board

Where the build stands, what is left, ideas and open questions for Eklavya Nathani's portfolio, and how the code is built. Settled design lives in `notes/DESIGN.md`, the 2026-12-19 portfolio and positioning audit lives in `notes/portfolio-audit.md`, and running the site and the folder structure live in `README.md`. Ideas here are not built until Eklavya asks. When an idea is settled, move it to `notes/DESIGN.md` and delete it here.

## Where it stands

Last updated 2026-12-29.

- The site is the interactive paper canvas at `/`, individual case study pages at `/work/<project>/`, and a plain paper 404 page at `/404`.
- On the canvas: the paper sheet, the inked name block, the printed intro, panning with iOS-like deceleration and rubber-band edge springs (`pan-physics.ts`), a quiet "Back to centre" control once panned away or pinched in, arrow keys, Tab-to-print panning, Home, touch pinch, position restore, and edge-clipped captions and `.area .head` section headers hidden on load.
- Desk objects on the home page: the ID card, the coffee mug, the Figma badge, the folded résumé (updated from `designs/resume/resume.tex`), the Résumé and LinkedIn slips (wired to Eklavya's real LinkedIn URL), and the pen arrows. The music player and its discs stay on `/test/desk`.
- Each screen type has its own composition (`home-layout.ts`), with one-scale sizing (`home-layout-one-scale.ts`, `data-sizing="one"` in `tokens.css`) and all performance fixes from `notes/perf-audit.md` live. `npm run check:layout` checks the home page (or another page with `PAGE=/test`) across seven phone sizes and four larger screens.
- Case studies use a shared editorial layout (`CaseStudy.astro`) with `Chapter`, `Figure`, `BeforeAfter`, `AnnotatedCompare`, `Decision`, and `ScreenSequence` blocks, a full-size lightbox, keyboard focus handling, and cross-document view transitions. FFCSinator, Lume, and Udemy redesign are complete and tightened to plain, skimmable copy. Plenova, Wivme, Music player, and Pizzaloca open in the full-screen viewer on the canvas.

## What is left

1. Decide whether to promote Wivme from the canvas viewer to a full case study (`notes/portfolio-audit.md`).
2. Build the about and contact area: bio, email, LinkedIn, texture credit, and confirmed hackathon wins.
3. Decide on the remaining home page UX and positioning items in `notes/portfolio-audit.md`: whether to replace the slips with a clickable DM Sans link row (adding Email), surfacing work on the mobile opening screen, rewriting the intro, and refining the mug stain and Figma badge.
4. Fix the Figma artwork typos and placeholder strings listed in `notes/portfolio-audit.md`, then re-export the updated images into `src/assets/projects/`.
5. Pre-launch polish: accessibility pass, keyboard and screen reader pass, full device matrix check, and once the domain is mapped, sitemap, canonical URLs, share images, and privacy-friendly analytics.

### Waiting on Eklavya

- About copy, intro rewrite (`src/data/site.ts`), and how confirmed hackathon wins should appear.
- Figma artwork fixes (Wivme/`WISME`, Lume, Udemy mockups, Music player) and any cover updates.
- Own latte photo for the coffee mug (currently traced from a stock photo).
- Decision on slips vs. DM Sans link row, promoting Wivme, and Figma badge / mug stain polish.

## Ideas

Nothing here is built until Eklavya asks.

### Scrolling and cursor

- **Smooth scroll.** Smooth inertial scrolling on scrolling pages (such as case studies), like the Lenis library.
- **Custom cursor with hover actions.** A custom cursor on pointer devices that reacts to interactive targets across the site.
- **Proximity pill on the home page.** On the main canvas page only (not case studies or other pages), when the cursor comes close to an object or print it latches onto it and turns into a text pill. On a case study print it may say "Case study" with a top-right pointing arrow; on a movable desk object it may say "Move me".
- **Grabbed state on the table.** The custom cursor changes to a distinct state when an object or print is grabbed on the canvas.
- **Text selection state.** The custom cursor changes to a distinct state when hovering over or selecting text.
- **Magnifying glass on case study images.** Hovering over zoomable images in case studies turns the custom cursor into a magnifying glass icon.

### Case studies

- **Before/after pills inside images.** Every case study with a before and after comparison shows a pill directly inside each image, with a red pill for "Before" and a green pill for "After".
- **Short silent interaction loops.** 3 to 6 second silent loops inside case studies to show interactions such as Lume's film and book switcher, with a "Try the prototype" link at the end. Needs recordings and prototype links from Eklavya.

### Canvas and desk

- **Opening glide.** On a first visit the sheet starts a few rem off centre and glides onto the name as the work lands, about 600 ms. Off under reduced motion.
- **Tidy the desk.** Home, or a quiet "Tidy up" control on screen, slides moved objects back to where they started, nearest first. Also acts as the visible way back to the middle.
- **Back of a print and back of the ID card.** Flip a lifted print (CSS 3D flip) to show a handwritten line and, for UI/UX work, the first wireframe sketch. Design the back of the ID card in Figma (`src/assets/objects/id-card-back.webp`) with a short line, email, and LinkedIn so the card becomes a way into about and contact.
- **Pen writing and ink blot.** Ship together or not at all. Needs a hand-traced stroke path over "UI/UX Designer" from Figma. After the pen writes the role line, a small WebGL fragment shader drops a glossy ink dome on the end of the last "r" that flattens and soaks unevenly into the paper. Plays once per visit; reduced motion shows the finished stain.
- **Material sounds.** One short recorded pick-up and set-down clip per material (paper, laminate card, badge metal, mug clink) with a sound toggle. Needs about 8 short clips from Eklavya.
- **Hackathon wins above the name.** Wins with a photo or certificate get a print with the event, place, and project in a caption. Wins without one get a caption line alone so nothing is invented to fill the gap.

## Open questions

- **Blue sub-headings.** Eklavya may set some sub-headings in blue. Which ones and which shade are not picked. The pale blue of the old ruled lines is too light for text, so it would need a darker shade.
- **How hackathon wins appear.** Real photos or certificates are options. Only exact, confirmed win names, never a count.
- **Links inside paragraphs.** EB Garamond like the paragraph, or DM Sans like other links.

## Dropped

So they do not come back by accident:

- Scrapbook items: masking tape, polaroids, ticket stubs, torn-paper tab. The pen arrows to the work are the one exception.
- Generic desk props: Pantone chips, plant, keyboard, earbuds, drawing tablet, sticky notes, stickers, pencil doodles, paperclips, torn scraps, work piles, desk lamp.
- Teacher's pen and highlighter accent.
- Graphite text effect and pencil marks.
- Garbled voice and letter shake on the name.
- Torn notebook edge and spiral holes.
- Paper texture in case studies.
- Deep blue section headings.
- Drifting music symbols while music played.
- Folded paper lines splitting the canvas into panels, and about text on a folded note.
- Record sleeves for the music player's discs.
- Filled pill buttons (for regular navigation; does not block the custom cursor pill or before/after image labels above).
- Dot grid and ruled lines over the canvas paper.
- Paper effects tried on 2026-11-18: cloudy formation, watermark, loose pulp fibres, and rest marks where a dragged print lay.
- Paper rustle while panning (trackpad panning would play it nonstop).
- Wireframe sketches under finished work on hover.
- The old case study layout with a pinned screenshot, decision zooms, and margin notes.

## How the code is built

### Hosting and pages

- Cloudflare Workers with static assets, connected to the GitHub repo. `wrangler.jsonc` points it at `dist/`. Production branch is `prod`; pushes to `dev` get preview addresses. The Namecheap domain goes under the Worker's Domains & Routes once its DNS is on Cloudflare.
- `/` is the canvas. `/work/<project>/` is a case study: shared header (Close, title, covers line, meta, cover), then MDX blocks (`Chapter`, `Figure`, `BeforeAfter`, `Decision`, `ScreenSequence`). `/test` renders `Home.astro` with props for trials and `tuning` for `?off=` and `?frames`. `/test/desk` is the tuning page for desk objects.
- The canvas saves the visitor's spot in `sessionStorage` and returns them there.

### Stack

- Astro 7 with TypeScript, static output, and MDX for case studies.
- Plain CSS: scoped component styles, cascade layers (`reset, tokens, base, components, utilities`), and native nesting. No Tailwind and no UI framework.
- The canvas is real DOM moved with CSS transforms and pointer events, not a `<canvas>` element, so text stays selectable and focus stays visible. Pan and drag are written by hand. The 3D desk objects use three.js, each on its own small WebGL canvas inside the sheet.
- Animation uses CSS and the Web Animations API. Sound uses the Web Audio API directly, loaded on the first click.
- Images go through Astro's image pipeline for AVIF and WebP at several widths.
- Fonts load through Astro's fonts API from Fontsource, self-hosted with matched fallbacks. Two files are preloaded: EB Garamond italic and regular.
- Breakpoints are `@custom-media` in `tokens.css`, shared through `postcss-global-data` and `postcss-custom-media`.
- Browsers: Chrome, Edge, Safari, and Firefox from roughly the last two years (container queries, `:has()`, nesting, `dvh`, `@property`, cascade layers, no polyfills).
- Every page works before any script runs, and targets WCAG 2.2 AA with keyboard, screen readers, reduced motion, and Windows high contrast mode.

### Tokens

`src/styles/tokens.css` has three layers: raw values (palette and scales), roles (`--color-text`, `--font-ui`), and component tokens (`--sheet-width`). Components read roles and component tokens only.

- Tokens that scripts read are registered with `@property` as `<length>` or `<time>`, so `getComputedStyle` returns pixels or milliseconds. `scripts/shared/tokens.ts` reads them and updates when the window or font size changes.
- The theme colour in `src/config/theme.ts` must match `--paper`. `npm run check` compares them and fails on any raw hex colour in a component.

### The sheet and movement

- The sheet's size is `--sheet-width` and `--sheet-height`. The paper tile is drawn on `.sheet::before` and sized in rem so it scales with the sheet. Each object uses `contain: layout paint`.
- `canvas.ts` and `pan-physics.ts` handle pan, momentum, rubber-band edge springs, arrow keys, Tab-to-print pan, and touch pinch. On laptops and tablets the sheet keeps `will-change: transform` so panning moves a layer drawn once; after a pinch, the layer drops for two frames to redraw sharp at the new scale.
- `physics.ts` holds shared desk physics: the mug as fixed circles in sheet rem (`mugFootprint`), `mugSolid()` so a mug that failed to load blocks nothing, box and circle push-outs, and `impact()`, which sends `desk-impact` to the mug. Prints glide after a flick in `cards.ts` (`PRINT_*` in `config/canvas.ts`), and height drives scale and shadows. Under reduced motion there is no glide or spring.

### Picking things up and opening work

- `cards.ts` picks up, drags, and drops work cards on the springs in `spring.ts`. A mouse or pen lifts a card after `CARD_DRAG_THRESHOLD` px; a finger lifts it after `TOUCH_SLOP` px with no hold, and `canvas.ts` never pans from a press on a card. Less movement opens the card. Dropped cards stay put for the visit (`sessionStorage`), and the last touched card sits on top.
- Works open on Enter. Dragging only rearranges the sheet, and every work opens without it. A dragged card is not made `inert` because that would stop pointer events and end the drag.
- Case studies use cross-document view transitions (`@view-transition` in `base.css`). A click names the print's image `work-<project>`, matching the case study cover. On return, an inline script in `opening/ReturnSpot.astro` restores the name on `pagereveal`.
- `viewer.ts` opens non-case-study works in one `<dialog>` outside the canvas viewport with a FLIP animation and `#<project>` hash routing. Images wait in a `<template>` and load only when opened.
- Résumé page pictures are SVGs built from `public/Eklavya-Nathani-Resume.pdf` with `pdftocairo`. Steps are in `README.md`.

### Ink, stills, and 3D objects

- Ink uses SVG filters (`#ink-name`, `#ink-role`, and the rest in `InkFilters.astro`) multiplied into the paper. `ink.ts` bakes those filters once into a canvas behind transparent selectable text so Firefox and Fennec do not re-run CPU filters on every pan frame (GitHub issue #17). Browsers without canvas filters and high contrast mode keep live text.
- Each 3D object has a saved still picture in `src/assets/objects/stills/` with its bounds in `src/data/desk-stills.json`. The page shows the still until the live canvas draws, and keeps it without WebGL. `node scratch/stills/make-stills.mjs` remakes stills from headless Chrome (`DEV_URL=http://localhost:<port>` if a dev server is running).
- 3D objects live in `src/scripts/objects/` (`id-card/`, `music-player/`, `coffee-mug/`, `figma-badge/`) on top of `desk-object.ts`, `desk.ts`, `view-box.ts`, `drag.ts`, and `glide.ts`. `scripts/canvas/desk-objects.ts` mounts them after the opening lands (or immediately if interacted with) and stops drawing when idle or off screen.
- The home page's main script is `scripts/canvas/home.ts`, with inline opening scripts in `components/canvas/opening/`.

### Performance and checks

- Canvas budget: under 40 KB of JavaScript before sound and three.js load, LCP within 2.5 seconds on a mid-range phone on 4G, no layout shift, at most two preloaded font files, hashed filenames on tile, fonts, and images.
- `npm run check` and `npm run build` pass before every commit.
- Before a phase is called done, run a headless browser pass across a 20rem phone, mid-size phone, tablet in both orientations, 13-inch laptop, and 27-inch monitor, plus 200% zoom, 20px default font size, high contrast, and reduced motion.
- Before launch, run a keyboard-only pass and a screen reader pass through the canvas and one case study.
