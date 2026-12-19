# Plan and idea board

Where the build stands, what's next, ideas and open questions for Eklavya Nathani's portfolio, and how the code is built. Settled design is in `notes/DESIGN.md`, and running the site and the folder structure are in `README.md`. Ideas here aren't built until Eklavya asks. When an idea is settled, move it to `DESIGN.md` and delete it here.

Points marked "(guideline)" come from Vercel's Web Interface Guidelines.

## Where it stands

Last updated 2026-12-19.

- The site is the canvas at `/` and the case studies. Simple view was removed on 2026-11-26.
- On the canvas: the paper sheet, the inked name block, the intro, panning with momentum, arrow keys, Home, touch pinch and position restore. The two work sections with Eklavya's images, picking up and dropping, the full-screen view for works that aren't case studies, and the view transition into and out of case studies. The ID card, the coffee mug, the Figma badge, the résumé, the Résumé and LinkedIn slips, and the pen arrows to the work.
- Since 2026-11-26 each type of screen has its own composition (`home-layout.ts`), and the sheet is cut to its content. The music player and its discs left the home page and stay on `/test/desk`.
- Since 2026-12-02 the home page has the pen arrows, the slips, the printed intro and one scale for everything (`home-layout-one-scale.ts`, `data-sizing="one"` in `tokens.css`), all tried on `/test` first. The home page gives text a smallest size on screen, so on phones the text stayed the same size while everything around it grew or shrank, and each phone looked different. Now a phone fits the frame's width, the text and work scale with the sheet, prints are about two thirds of the screen wide, and captions stay on one line. Laptops and tablets keep the home page's slips, notes and captions, and show less of the edge prints.
- Since 2026-12-06 the home page has every fix from the performance audit that was tried on `/test` (`notes/perf-audit.md`), and nothing is on trial there.
- `npm run check:layout` measures the home page (or another, with `PAGE=/test`) at seven phone sizes and four larger screens. It fails on text under its smallest size, captions that wrap, a name that isn't two lines, overlaps, the text column running off screen, and phones whose sizes differ in proportion. Run it before committing layout changes.
- Drafted from the résumé on 2026-11-19, for Eklavya to check: the intro, the section sub-lines, the works' covers lines and the search description.

### Next

The 2026-12-03 performance and regressions audit, its plan and a handoff are in `notes/perf-audit.md`. The full 2026-12-19 portfolio, cover, case-study and internship positioning audit is in `notes/portfolio-audit.md`. The earlier 2026-12-07 review's action plan is further down this file.

1. The about and contact area. Email, LinkedIn and the texture credit showed only in simple view, so the live site has none of them until it's built.
2. The case study layout, once it's designed.
3. The 404 page: a paper page with a link back to the canvas.
4. The edge spring, keyboard and focus on the canvas.
5. Wins, the pen writing and ink blot.
6. Polish: the accessibility pass, the performance pass, the device matrix and the pre-publish checklist.

### Waiting on Eklavya

- All copy and facts: about, each project's role, year and line, the case study text, the LinkedIn URL, and which hackathon wins to show.
- The alt text (drafts are in).
- Music and sound sources, if the player comes back.

### Later, not now

- Sitemap, canonical URLs and share images once the domain is mapped.
- Privacy-friendly analytics.

## Action plan from the 2026-12-07 portfolio review

An outside review of the site and the work, checked against the home page on 2026-12-07 at 1440×900 and 390×700. Nothing here is built until Eklavya picks it. Items marked (Eklavya) need Eklavya's Figma work, copy or facts first.

### 1. Quick wins on the home page

- Make the way to the work clickable. `DESIGN.md` already plans plain DM Sans links under the name that pan to each area. Build those (UI/UX work, Brand work, Résumé, Email, LinkedIn) and keep the pen arrows as handwritten notes. If the arrows themselves become buttons, their labels move to DM Sans, because buttons are never in the handwriting face.
- Add a quiet way back to the middle on screen. Idea 2 below, "Tidy the desk", already covers it.
- Replace the Résumé and LinkedIn slips with that link row. The folded résumé sheet stays as the résumé on the desk, so the page no longer shows two résumés. Email isn't on the home page at all yet. (Eklavya: the LinkedIn URL. The link is `#linkedin` until then.)
- Fix the section notes clipped at the phone's edges. At 390×700, "UI/UX Design" shows as "UX Design" and "Brand Design" as "Brand De". The review's clipped desktop captions came from the 2026-12-01 screenshots and no longer happen at 1440×900.
- Rewrite the intro. "Intentional and intuitive experiences" is a stock phrase, and leading with the degree reads as an engineer who dabbles in design. (Eklavya writes it.)

### 2. The work itself

- Redesign the Udemy, Lume and Wivme covers so each tells its own story instead of three phones in a row. Udemy crops into the study session card and course progress, with the typos fixed. Lume shows one large phone cropped at the bottom with one floating component on the green. Wivme gets one name throughout (Wivme or WISME), real topics in place of "Example topic", and a crop on the Now Playing transcript and waveform. The music player keeps three phones, since the colour change between them is the point, with its third screen's copy and times fixed. (Eklavya, in Figma. Then remake the prints.)
- Show each work's `line` on the canvas as a one-line hook under the title. Every `line` is still a placeholder. Captions must stay on one line and `check:layout` fails on wraps, so this needs the compositions re-tuned. (Eklavya writes the lines.)
- Build the case study layout as a 30-second scan: a strip under the cover with role, context, tools and a two-sentence problem and solution, then annotated screens, a rejected option or iteration, and final flows. This is already "Next" item 2. (Eklavya: the facts and the text.)
- Use short silent loops, 3 to 6 seconds, inside case studies to show interactions such as Lume's film and book switch. No Figma embeds on the canvas or at the top of a case study. A "Try the prototype" link can go at the end. (Eklavya: the recordings and prototype links.)

### 3. Bigger changes, tried on `/test` first

- Put work on the phone's opening screen. At 390×700 no print shows at all, only the two notes at the edges. The phone composition already stacks its items, so one option is a UI/UX row under the name in that stack, with the canvas still panning both ways. The review suggests turning the phone into a vertical scroll. That's a structural change and needs `/grilling` first.
- Weigh UI/UX above Brand Design, since Eklavya is applying for product roles. The mirrored layout is settled design, so this reopens it.
- The mug's stain reads as a flat grey disc behind the rim at both sizes. Warm it into a dried coffee ring or remove it.
- Move the Figma badge into the UI/UX area or tone down its colours. The review calls it a generic designer prop, the same reason Pantone chips were turned down. Dropping it is Eklavya's call.
- Test a lighter paper, about 8 to 10% lighter, with softer grain, for caption contrast. Low priority, since `--color-muted` already passes AA over the flecks.

### Where this plan departs from the review

- The review suggests a coded interactive slice inside a case study, pitched as "I designed this and coded a working interactive slice". Eklavya doesn't write the site's code himself, so a recruiter would be told something untrue. A coded demo is fine if the case study stays honest about what he built directly.
- Hooks such as "24-hour hackathon winner" are facts. Only exact, confirmed win names go on the site.
- The slips aren't against the filled-pill rule. They're paper objects, a deliberate choice. They go because of the duplicate résumé and because a plain link row has room for Email.

## Parked: don't touch yet

What's left of the 2026-11-22 design audit. None of it gets built until Eklavya picks it up.

- **Keep the card's orange away from Pizzaloca's red-orange**, or orange starts to look like an accent. Keep the card on the UI/UX side.

### Smaller things the audit found

- **Material sounds.** One short recorded pick-up and set-down per material: paper on paper, the laminate card, the badge's metal, a soft clink against the mug. Nothing while dragging or panning. Needs about 8 clips from Eklavya, each under a second, recorded on a phone in a quiet room. The home page has no sound toggle since the music player left it, so this would need one.
- **The sheet's edge.** It stops dead at the black. A small rubber-band give would match the rest of the desk. Low priority.
- **Low-resolution placeholders** for prints that load after the opening.
- **The blind emboss as a stationer's stamp** in one corner of the sheet near the deckle, baked into the paper image. Initials above the name would fight the ink.
- **The ink blot and pen writing** ship together or not at all. They need a hand-traced stroke path, which Eklavya can draw in Figma with the pen tool. The writing is then a mask animated over the ink picture that's already baked.

### New ideas, safe to wild

★ marks the audit's top five.

| # | Idea | Phone cost | Eklavya supplies |
|---|---|---|---|
| 1 ★ | The opening glide. On a first visit the sheet starts a few rem off centre and glides onto the name as the work lands, about 600 ms. Off under reduced motion. | None | Nothing |
| 2 | Tidy the desk. Home, or a "Tidy up" link, slides everything moved back to where it started, nearest first. Also the visible way back to the middle. | None | Nothing |
| 3 ★ | Material sounds (above). | About 40 KB | The recordings |
| 4 | Keys 1 to 4 put a disc in the player, 0 ejects. Only if the player comes back to the home page. | None | Nothing |
| 5 | Each disc's centre takes a muted colour from its song's cover. Only if the player comes back. | None | The songs and covers |
| 6 | The stationer's stamp (above). | None | Initials or a monogram |
| 7 | The sun's angle follows the visitor's clock, in a narrow range, longer shadows late in the day. Drawn once at load. | None | Nothing |
| 8 | The desk remembers where a visitor left things, in `localStorage`. Tidy up puts it back. | None | Nothing |
| 11 ★ | The back of a print. Flip a lifted print to show one line in Eklavya's handwriting and, for UI/UX works, the first wireframe sketch. Plain matte back, no white border. A CSS 3D flip. | Low | A handwritten line per work, the sketches |
| 12 ★ | The back of the ID card, designed in Figma: a short line, the email and LinkedIn. The card becomes the way into about and contact. | None | The back design |
| 13 | Pizzaloca's business cards as a real stack on the Branding side. Dealing one off slides it like a print. | Low | Front and back art |
| 14 | The pen that wrote the role line stays on the desk by the blot. | Medium | A photo or model of the pen |
| 15 | The latte art spreads slowly over a few minutes while the mug is on screen, one frame a second. | Low to medium | The latte photo |
| 16 | Plenova's bottle as another live 3D object. Strong for the work, but heavy. | High | Label art, a reference photo |
| 17 | A phone lying face up, playing a prototype loop. A generic designer prop, and the video is heavy. | High | Screen recordings |
| 18 | Window light baked across one corner of the paper. The paper effects tried on 2026-11-18 didn't help. | None | A photo of real desk light |
| 19 | Hackathon badges in a loose pile near the card, each captioned with the exact win name. | Low | Photos of the badges, the win names |
| 20 | More meetings between objects: the strap catches on the mug's handle, the card knocks the badge. | Low | Nothing |

Turned down: Pantone chips, a plant, a keyboard, earbuds, a drawing tablet, sticky notes, stickers, work piles and a desk lamp. They belong on any designer's desk, not this one.

## Open questions

- **The case study layout.** The pinned screenshot, decision zooms and margin notes were scrapped on 2026-11-18. Whether handwritten notes appear in the new layout is open too.
- **Blue sub-headings.** Eklavya may set some sub-headings in blue. Which ones and which shade aren't picked. The pale blue of the old ruled lines is too light for text, so it would need a darker version.
- **How hackathon wins appear.** Tickets are dropped. Real photos or the certificates are options. Only exact, confirmed win names, never a count.
- **Links inside paragraphs:** EB Garamond like the paragraph, or DM Sans like other links.

## Ideas

### Blind emboss

Eklavya likes it. Not on the canvas for now.
- A mark pressed into the paper with no ink, like a letterpress impression with the ink left out. A dark sliver runs along the top and left inside each letter, and a pale one along the bottom and right.
- It could be Eklavya's initials above the name, or the section titles. Both are on `/test` under "Blind emboss".
- On the canvas it should be baked into an image rather than drawn by a live filter, so the sheet stays cheap to repaint.

### How the 3D objects are built

Eklavya wants the desk objects to look and move like real objects, so the ID card, the coffee mug, the Figma badge and the music player (now only on `/test/desk`) are live 3D in three.js. Nothing needs modelling software: the shapes are rounded boxes and extruded outlines built in code.
- Each object gets its own small transparent WebGL canvas inside the sheet, so it pans with the sheet, and prints dragged over it stack the normal way. They show as saved still pictures first, and the live canvases fade in over them after the opening.
- three.js loads after the page finishes loading and the opening has landed, mounting the objects one by one during idle while the sheet is still (or at once if someone reaches for one). Each canvas draws only while something moves and stops when it's off screen.
- Light comes from one direction for every object, the same top left the lifted prints' shadow implies. Shadows fall on a transparent shadow-only floor, so they darken the real paper underneath.
- Reflections come from a studio environment built in code: soft boxes in a dark room, so there's no HDR image to download. The recipe and what went wrong are in the `threejs-desk-objects` project skill.
- Every 3D object has a plain button or link behind it for the keyboard and screen readers, and reduced motion stops the physics and the spin.

### Ink blot

Not built, and the pen writing it follows isn't built either. After the pen writes "UI/UX Designer", it rests on the end of the last "r". A drop of ink sits there as a small glossy dome, the way a fresh drop holds its shape on paper. Then it soaks in: the dome flattens, the shine fades, and the stain spreads unevenly, further in some directions than others, the way ink runs along paper fibres. It stops at a set size, a little darker at the rim where the spreading stopped. It plays once per visit, and reduced motion shows the finished stain.
- Drawn by a small fragment shader on its own canvas, in plain WebGL without three.js, so it can run right after the pen writing. The outline is a circle pushed in and out by noise, with a separate growth speed per direction. The same noise gives the stain its texture, close to the ink on the name.
- The dome is faked from a height field: the shader lights it like a bead of liquid with one highlight, and the highlight fades as the height drops to zero.
- The pen writing comes first and isn't built. It needs a hand-traced stroke path over the Homemade Apple letters, and that trace gives the exact end of the last "r".

### Music player

Built, and off the home page since 2026-11-26. It stays on `/test/desk`. The settled design is in `notes/DESIGN.md`.
- Still open, if it comes back: if discs end up far apart, the box round them grows up to the buffer cap and is drawn a little softer past it. Either keep the discs inside a music area, or give a disc in flight its own small box, if the softness shows.

### Club ID card

Built, and now on the canvas. The card front is Eklavya's Figma export (`src/assets/objects/id-card-front.webp`) and the strap print comes from `Lanyard_jc.svg` (`lanyard-print.webp`, one repeat). Both come from `designs/ID card/`.
- The card is white PVC under a glossy laminate. A separate face carries the print, so it doesn't wrap round the edge. The back is plain white with the same laminate until Eklavya sends a back image, which goes in as `src/assets/objects/id-card-back.webp`.
- Light: a dark studio room with a few feathered soft boxes, so a flat card shows its print in its true colours and only a leaning card picks up a soft sheen. The page has no tone mapping, so the print measures within a few percent of `front.png`. The clip metal reflects its own brighter room.
- The strap is ribbed polyester in a slightly brighter orange than the artwork. It has no momentum. Only the part that's pulled taut moves, and it trails behind whatever is held: the card, or any point on the strap. Pulling the strap tows the card, which swings round to trail it. Two half twists show the far side.
- It lies on the desk rather than hanging, which Eklavya confirmed on 2026-11-19.
- Open: the strap loops over itself a lot. Check it again in the about area.

### Hackathon wins and the about area

- Hackathon wins go above the name, and the about text goes below it.
- Wins with a photo or certificate get a print, laid out like the work prints, with the event, the place and the project in a caption. Wins without one get a caption line alone in the same row, so nothing is invented to fill the gap.
- The sheet is cut to its content (since 2026-11-26), so a row above and an area below will make it taller.

### Canvas physics

- Panning glides and slows naturally after a flick, the sheet gives a little at its edges instead of stopping dead, and picked-up objects settle with a small spring.

## What the reference sites taught

Each point is a problem one of the sites solves, and how this site could solve it its own way.

- Visitors need a way back to the middle. Here: the Home key, and maybe a small control on the screen.
- Objects cut off at the screen edge show there is more to find.
- Himanshu's canvas ignores the mouse wheel. Here the wheel pans.
- Rezwanul's page paints the empty frames first and fills the photos in one by one, so it never looks blank. Here: the paper and objects paint at once while the name writes itself in, and the canvas works during it.
- Micah's site blocks everything behind a 2-second loading screen. Don't. Nothing blocks the visitor.
- On Micah's and Elise's sites, images are empty boxes until they load. Here: a tiny low-resolution copy of each image shows the first de-pixelation step straight away.
- Rezwanul's objects are each a different material and all personal: his face, his car, his cat. Here: the club ID card.
- Elise's page swaps the hero for the work grid on one wheel flick. It conflicts with "no scroll effect", so it stays out.
- References: https://himanshus-design.vercel.app/, https://rezwanul.com/, https://www.elise-ux.com/ and https://micahhoang.com/.

## Held back

- Wireframe sketches under the finished work on hover. Not picked.
- A cursor that changes by what it hovers over, beyond the standard ones. Declined.
- A paper rustle while panning. Cut, because trackpad panning would play it nonstop.

## Dropped

So they don't come back by accident:
- Scrapbook items: masking tape, polaroids, ticket stubs, the torn-paper tab. The pen arrows to the work are the one exception, asked for by Eklavya.
- Generic fluff: sticky notes, pencil doodles, paperclips, torn scraps.
- A teacher's pen and highlighter accent.
- The graphite text effect and every pencil mark.
- The garbled voice and letter shake on the name.
- The torn notebook edge and spiral holes.
- The paper texture in case studies.
- The deep blue section headings.
- The music symbols that drifted while music played.
- Folded paper: fold lines splitting the canvas into panels, and the about text on a folded note.
- Record sleeves for the music player's discs.
- Filled pill buttons.
- The dot grid over the canvas paper. Grids and ruled lines are out because a reference site uses a grid.
- Paper effects tried on 2026-11-18 and turned down: cloudy formation, a watermark, loose fibres in the pulp, and rest marks where a dragged print lay. They decorated the paper but didn't make the sheet feel less empty.
- The case study layout with the pinned screenshot, decision zooms and margin notes.

## How the code is built

### Hosting and pages

- Cloudflare Workers with static assets, connected to the GitHub repo. `wrangler.jsonc` points it at `dist/`. The production branch is `prod`, and pushes to `dev` get preview addresses. The Namecheap domain goes under the Worker's Domains & Routes once its DNS is on Cloudflare.
- `/` is the canvas. `/work/<project>/` is a case study: the shared top (Close, title, covers line, cover), then plain reading text until the new layout. `/test` renders the home sheet itself (`Home.astro`, with props for what's on trial, and `tuning` for the `?off=` and `?frames` tools), so it always matches the home page, and ships with the site. `/test/desk` is the tuning page for desk objects.
- The canvas saves the visitor's spot in `sessionStorage` and returns them there.

### Stack

- Astro 7 with TypeScript, static output. MDX for case studies.
- Plain CSS: scoped component styles, cascade layers (`reset, tokens, base, components, utilities`) and native nesting. No Tailwind and no UI framework.
- The canvas is real DOM moved with CSS transforms and pointer events, not a canvas element, so text stays selectable and focus stays visible. Pan and drag are written by hand. The 3D desk objects are three.js, each on its own small WebGL canvas inside the sheet.
- Animation uses CSS and the Web Animations API. Sound uses the Web Audio API directly, loaded on the first click.
- Images go through Astro's image pipeline for AVIF and WebP at several widths.
- Fonts load through Astro's fonts API from Fontsource, self-hosted with matched fallbacks. Two files are preloaded: EB Garamond italic and regular.
- Breakpoints are `@custom-media` in `tokens.css`, shared through `postcss-global-data` and `postcss-custom-media`.
- Browsers: Chrome, Edge, Safari and Firefox from roughly the last two years. That allows container queries, `:has()`, nesting, `dvh`, `@property` and cascade layers with no polyfills.
- Every page works before any script runs, and meets WCAG 2.2 AA with keyboard, screen readers, reduced motion and Windows high contrast mode.

### Tokens

`src/styles/tokens.css` has three layers: raw values (the palette and scales), roles (`--color-text`, `--font-ui`), and component tokens (`--sheet-width`). Components read roles and component tokens only.

- Tokens that scripts need are registered with `@property` as `<length>` or `<time>`, so `getComputedStyle` returns pixels or milliseconds. `scripts/shared/tokens.ts` reads them and reads again when the window or font size changes. The canvas edge, fit margin and arrow-key steps work this way.
- The theme colour in `src/config/theme.ts` must match `--paper`. `npm run check` compares them and also fails on any raw hex colour in a component.

### The sheet and movement

- The sheet's size is `--sheet-width` and `--sheet-height`. The paper tile is drawn on `.sheet::before` and sized in rem, so it scales with the sheet. Each object uses `contain: layout paint`.
- `canvas.ts` handles pan, momentum, keys and touch pinch. The sheet keeps `will-change: transform` for good, so panning moves a layer drawn once. The paper texture and wash are one background on the sheet, not a blended layer. Positions snap to whole device pixels. After a pinch, the layer is dropped for two frames so it's redrawn sharp at the new scale.
- `physics.ts` holds the shared desk physics: the mug as fixed circles in sheet rem (`mugFootprint`, grown to the size its camera draws), `mugSolid()` so a mug that failed to load blocks nothing, box and circle push-outs, and `impact()`, which sends the `desk-impact` event the mug listens for. Each object calls it when it bounces off the mug, and a print calls it when it comes down on the rim. Prints glide after a flick in `cards.ts` (`PRINT_*` in `config/canvas.ts`), and a print's height drives its scale and shadows. Under reduced motion there's no glide or spring.

### Picking things up and opening work

- A press that moves less than a small threshold is a click. A bigger move is a drag.
- `cards.ts` picks up, drags and drops the work cards, on the springs in `spring.ts`. A mouse or pen lifts a card after moving `CARD_DRAG_THRESHOLD` px with the button down. A finger lifts it after moving `TOUCH_SLOP` px, with no hold (since 2026-12-02), and `canvas.ts` never pans from a press on a card. Less movement is a tap, which opens the card. A dropped card stays put for the visit (`sessionStorage`), and the last card touched is on top.
- Works open on Enter, so they don't pick up on Enter. Moving a work by keyboard isn't built: dragging only rearranges the sheet, and every work opens without it.
- A dragged card isn't made `inert`, against the guideline, because `inert` stops its pointer events and would end the drag.
- Case studies use cross-document view transitions (`@view-transition` in `base.css`). A click names the print's image `work-<project>`, the same name as the case study cover. On the way back, an inline script in `opening/ReturnSpot.astro` names the print on `pagereveal`, because a deferred module can register too late. The names come off when the transition ends.
- `viewer.ts` opens works that aren't case studies in one `<dialog>` that sits outside the canvas viewport, so wheel, drag and keys scroll it instead of panning. Each work's content waits in a `<template>`, so its images load only when opened. The clicked print grows into the figure showing the same image (a FLIP animation) and shrinks back on close. A work's second print lands on its own figure, which the view scrolls to first. Phone screens are grouped into one row. The address gets `#<project>`, so back closes the view and a shared link opens it. Escape and the close button go back too.
- The résumé's page pictures are SVGs made from `public/Eklavya-Nathani-Resume.pdf` with `pdftocairo`. The steps are in the README under "Updating the résumé".

### The ink and the stills

- The ink is SVG filters (`#ink-name`, `#ink-role` and the rest in `InkFilters.astro`): two `feTurbulence` noise passes, a `feDisplacementMap` and a blur, multiplied into the paper.
- `ink.ts` runs those filters once into a canvas and makes the real text transparent, so it can still be selected and read aloud. Each filter is copied with its lengths scaled to the canvas's pixels, so the grain matches the live version. The canvas is drawn again after a pinch settles at a new scale or the window or font size changes. Browsers without canvas filters, and high contrast mode, keep the live text.
- Why: live on the text, the filters ran again whenever the browser redrew that part of the sheet. On phones that meant every pan frame while the name was on screen, so panning lagged, badly in Fennec and mildly in Chrome on Android. GitHub issue #17.
- Each 3D object has a still picture of itself at rest in `src/assets/objects/stills/`, with its box in `src/data/desk-stills.json`, in rem from the object's place. The page shows the picture until the live canvas has drawn, and keeps it without WebGL. In development each object registers a hook (`still.ts`), and `node scratch/stills/make-stills.mjs` calls the hooks from headless Chrome and writes both files. If a dev server is already running, pass its address as `DEV_URL=http://localhost:<port>`.
- Each 3D object is a main file in `src/scripts/objects/` for its behaviour and a folder beside it for what's built once: `id-card/` has the clip, the strap mesh and the lanyard's physics, `music-player/` the model, its screen and the disc art, `coffee-mug/` the turned body, the foam shader and the paper under it, and `figma-badge/` the logo reader and the body and enamel. They all run on `desk-object.ts`, with shared light, reflection rooms and shadows in `desk.ts`. The objects that can be thrown share `view-box.ts` (the canvas box that follows the object), `drag.ts` (pick up, carry, throw) and `glide.ts` (the slide after a throw). `scripts/canvas/desk-objects.ts` loads them on the home page and fetches their textures alongside the code, through `scripts/shared/images.ts`.
- The home page's main script is `scripts/canvas/home.ts`. Its inline scripts are in `components/canvas/opening/`, one per job, each placed where it has to run: the paper cover in the head, the composition at the top of `<main>`, the cover lift after the name, the sheet fit at the end of the sheet, and the return to the visitor's spot after `<main>`.

### Planned, not built

- The pen writing: the name stays a real `<h1>`, and the writing is a decorative copy marked `aria-hidden`, traced by hand over the Homemade Apple letters. The page is usable while it plays, and under reduced motion it appears finished.
- A case study sheet on the canvas: a plain click fetches the page, takes its `<article>`, copies any styles the canvas doesn't have yet, and puts it in a modal `<dialog>`, with `history.pushState` for the address. Scripts inside inserted HTML don't run, so any case study script exports a function that both the page and the sheet call. Back, Escape and the close button close it, focus returns to the work, and the canvas hasn't moved.

### Performance and checks

- The canvas: under 40 KB of JavaScript before sound and three.js load. The largest image or heading shows within 2.5 seconds on a mid-range phone on 4G, with no layout shift. At most two font files preloaded. Hashed file names on the tile, fonts and images.
- `npm run check` and `npm run build` pass before every commit.
- Before a phase is called done, a headless browser run covers a 20rem phone, a mid-size phone, a tablet in both orientations, a 13-inch laptop and a 27-inch monitor, plus 200% zoom, a 20px default font size, emulated high contrast and reduced motion.
- Before launch, a keyboard-only pass and a screen reader pass through the canvas and one case study.
