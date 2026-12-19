# Eklavya Nathani, portfolio

The portfolio of Eklavya Nathani, a UI/UX designer. The home page (`/`) is one bounded sheet of flecked airmail-blue paper. Visitors pan around it, and touch screens can pinch it up to 150%. The name, the role line and a short text sit in the middle, with UI/UX work on one side and branding work on the other. Each type of screen gets its own composition, and the sheet is cut to fit what's on it. Visitors can drag any print around. Case studies open their own page at `/work/<project>/`, and the other works open full screen on the canvas. Either way the clicked print grows into the page. The résumé, the ID card, the mug and a Figma badge lie on the desk too. The about area comes next.

`AGENTS.md` has the working rules. The design rules, the plan and the idea board are kept locally and aren't part of this repo.

## Running it

Requires Node 22.23.4 or newer.

```sh
npm install
npm run dev       # local server at http://localhost:4321
npm run build     # static site in dist/
npm run preview   # serve dist/ locally
npm run check     # token check, then type-check .astro and .ts files
```

`npm run check` fails if a component has a raw hex colour or if the theme colour in `src/config/theme.ts` doesn't match `--paper` in `tokens.css`.

## Branches and deploying

- `dev` is where all work goes. Push here.
- `prod` is the live site. Nobody pushes to it directly. It only moves when `dev` is merged into it through a pull request.

`.github/workflows/check.yml` runs the check and the build on every push to `dev` and on pull requests.

Cloudflare Workers hosts the site. Cloudflare watches the GitHub repo and builds every push with `npm run build`, then uploads `dist/` as static files. `wrangler.jsonc` tells it where the files are, and `.node-version` sets the Node version for the build. In the Worker's settings, under Build > Branch control, the production branch is `prod`. A push to `prod` goes live with `npx wrangler deploy`. A push to `dev` gets its own preview address from `npx wrangler versions upload`. The custom domain goes under the Worker's Domains & Routes.

## Folder structure

```
.
├── .github/workflows/
│   └── check.yml                  Check and build on pushes to dev and on pull requests
├── .claude/skills/                Project skills: building the 3D desk objects, and the UI review
├── designs/                       Eklavya's raw Figma exports, converted into src/assets/ for the site
├── notes/                         DESIGN.md (how the site looks and moves), idea-board.md (the plan), portfolio-audit.md (the 2026-12-19 portfolio and internship audit) and perf-audit.md (the 2026-12-03 audit and handoff)
├── scratch/stills/                The tool that remakes the 3D objects' still pictures
├── scratch/perf-audit/            The measuring scripts from the 2026-12-03 audit
├── .node-version                  The Node version Cloudflare builds with
├── wrangler.jsonc                 Cloudflare config: serve dist/ as static files
├── astro.config.mjs               Astro config, MDX and the fonts API
├── postcss.config.mjs             Shares the @custom-media breakpoints in tokens.css
├── scripts/check-tokens.mjs       The token check in npm run check
├── public/
│   ├── Eklavya-Nathani-Resume.pdf The résumé download
│   ├── _headers, _redirects       Cloudflare caching rules and old-address redirects
│   ├── favicon.svg
│   └── textures/                  Paper textures kept from the old /test tuner
└── src/
    ├── assets/
    │   ├── fonts/                 The Homemade Apple subset
    │   ├── objects/               Art for the 3D objects, and stills/ (their saved opening pictures)
    │   ├── projects/              Project images, one folder per project, optimised at build time
    │   ├── resume/                The résumé's pages as SVGs, made from the PDF
    │   └── textures/              The canvas paper tile and the deckle edge
    ├── components/
    │   ├── canvas/                Home (the whole home sheet, shared with /test), HomePointers, HomeActions,
    │   │                          WorkArea, WorkCard, WorkViewer (the full-screen view), ResumeSheet, ResumeView,
    │   │                          InkFilters (the ink's SVG filters), DeskObjects (the 3D objects' stills and canvases)
    │   │   └── opening/           The home page's inline scripts: the paper cover and its lift, the composition
    │   │                          for the screen, the sheet fit, and the return to the visitor's spot
    │   └── shared/                RoleText (the "UI/UX Designer" line), WorkHead (the top of an opened work)
    ├── config/                    Behaviour numbers that aren't design tokens
    │   ├── canvas.ts              Scale, touch zoom, momentum, the opening, card lift and springs
    │   ├── canvas-layout.ts       The work sections, the rows of prints, and the desk objects' places on /test/desk
    │   ├── home-layout.ts         The home page's composition for each type of screen
    │   ├── handling.ts            How a dragged or thrown thing tilts and leans
    │   ├── desk-objects.ts        Shared settings for the 3D objects
    │   ├── id-card.ts, coffee-mug.ts, figma-badge.ts, music-player.ts   One file per 3D object
    │   └── theme.ts               The browser bar colour
    ├── content.config.ts          The projects collection and its fields
    ├── content/projects/          One file per project. Case studies are .mdx
    ├── data/
    │   ├── site.ts                Name, role, email, links, work area headings, credits
    │   ├── desk-stills.json       Where each still picture sits, written by the stills tool
    │   ├── music.ts               The player's tracks (on /test/desk)
    │   └── test-fonts.json, test-papers.json   Kept from the old /test tuner
    ├── layouts/
    │   ├── Base.astro             The HTML shell
    │   └── CaseStudy.astro        A plain reading page for case studies, until the new layout
    ├── pages/
    │   ├── index.astro            The canvas
    │   ├── test/index.astro       The home page plus whatever is being tried before it goes there. It ships with the site
    │   ├── test/desk.astro        Tuning page for the desk objects, including the music player
    │   └── work/[slug].astro      One page per case study
    ├── scripts/
    │   ├── canvas/                The sheet and the work: panning, dragging prints, the opening, the ink,
    │   │                          desk physics, the full-screen view, the résumé view, loading the 3D
    │   │                          objects (desk-objects.ts) and the reload after a resize (recompose.ts)
    │   ├── objects/               The 3D desk objects and their shared code (see "How the code is built" in
    │   │                          notes/idea-board.md)
    │   ├── sound/                 The audio context and the music player's playback
    │   └── shared/                Reading tokens in scripts, print sizes, the résumé pages
    └── styles/
        ├── global.css             The cascade layer order, and the page turn into case studies
        ├── tokens.css             Every colour, font, size, space and duration
        ├── reset.css
        ├── base.css               Element defaults, focus, reduced motion, high contrast
        └── utilities.css          visually-hidden
```

## Adding a project

1. Put the images in a folder named after the project in `src/assets/projects/`, as webp.
2. Add a file to `src/content/projects/`, named with the URL you want (for example `my-project.md`):

   ```yaml
   ---
   title: My project
   type: product          # product or brand
   role: Designer
   line: One line on the problem or result.
   covers: App design, Prototyping   # under the title on the canvas
   years: '2026'
   order: 10              # position in the list, lowest first
   size: standard         # feature, standard or small
   cover: ../../assets/projects/my-project/cover.webp
   coverAlt: What the image shows
   prints:                # optional: more prints beside the cover on the canvas
     - src: ../../assets/projects/my-project/logo.webp
       alt: What it shows
   full:                  # optional: the designs a non-case-study work shows full screen
     - src: ../../assets/projects/my-project/screen-1.webp
       alt: What it shows
   ---
   ```

3. To put it on the canvas, add it to a row in `src/config/canvas-layout.ts`. Its position and width are worked out from the image. A second print is `{ slug: 'my-project', print: 1 }`.

## Updating the résumé

The page on the desk and in the reading view is an SVG made from the PDF, so it stays sharp at any zoom. After replacing `public/Eklavya-Nathani-Resume.pdf`, remake the SVG (one file per page) and commit it with the PDF:

```sh
pdftocairo -svg -f 1 -l 1 public/Eklavya-Nathani-Resume.pdf src/assets/resume/page-1.svg
perl -pi -e 's/(\d+\.\d{2})\d+/$1/g' src/assets/resume/page-1.svg
```

`pdftocairo` comes with poppler. The second line rounds the coordinates to two decimals, which cuts about a quarter of the file.

## Writing a case study

Set `caseStudy: true`, use `.mdx` instead of `.md`, and write the text under the front matter with `##` headings. The page appears at `/work/<file name>/`. It starts with the same top as the full-screen view on the canvas: Close, the title, the covers line, then the cover. The layout for the text is being redesigned, so for now the text is plain reading text.

## Before every publish

- No placeholder text and no lorem ipsum.
- Every link works.
- The same email everywhere.
- Alt text on every image.
- The current year is right.
- Anything Eklavya didn't make is credited.

This lists every placeholder and lorem ipsum left in the source:

```sh
grep -rnE "\[[a-zA-Z][^]]*\]|lorem" src/content src/data src/components
```

## Credits

- Paper textures from ambientCG, CC0: [Paper002](https://ambientcg.com/view?id=Paper002) (recycled board, on the canvas), and [Paper001](https://ambientcg.com/view?id=Paper001) (fine) and [Paper006](https://ambientcg.com/view?id=Paper006) (mottled) kept from the old `/test` tuner.
- Fonts: EB Garamond and DM Sans under the SIL Open Font License, and Homemade Apple under the Apache License 2.0. Astro's fonts API downloads them from Fontsource and serves them from the site.
