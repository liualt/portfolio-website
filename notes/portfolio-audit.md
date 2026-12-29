# Portfolio and internship positioning audit (2026-12-19)

A full audit of the live site, the project artwork, the résumé PDF and Eklavya's external Indian remote UI/UX internship market research notes (`Remote UI UX internships India.md`, 2026-12-14, outside this repo). Read this alongside `notes/idea-board.md` before building new case studies, changing the home layout or deciding which work goes on the canvas.

Nothing here is built until Eklavya asks. When a decision is settled, move the design rule to `notes/DESIGN.md` and check off the item below.

## Core diagnosis

The website shell is already a real advantage. The airmail-blue flecked paper, inked serif and handwritten pairing, physical CodeChef VIT ID card with strap physics, folded résumé and print-lift transitions stand out well ahead of typical Framer student portfolios in India.

The gap is proof after the first five seconds:

- Clicking any case study opens `Lorem ipsum` with `[role]` and `[year]` placeholders.
- Clicking LinkedIn goes to `#linkedin`.
- No email address shows on the home page.
- Eklavya's strongest product-design evidence is in `public/Eklavya-Nathani-Resume.pdf` and missing from the portfolio:
  - **FFCSinator (Oct 2026 to Present, Figma + React):** 20+ pull requests, accessibility and UX changes served to a peak of 40,000+ users. Not on the site at all.
  - **Wivme (VIT TBI UI/UX Intern, Sept 2024 to Jan 2025):** real startup MVP internship (15+ screens, visual identity and colour palette shipped in 4 weeks), currently demoted to a gallery viewer instead of a case study.
  - **Confirmed hackathon achievements:** SIH 2026 National Round Qualifier, Hexathon 2026 Best Freshers (Lume), Innohack 2.0 Winner (Vivaad Radar) and Equinox 2026 Winner. Only "24-hour hackathon" shows, in Lume's small caption.

## Market context (India remote UI/UX internships)

Summary of the 2026-12-14 market research so it stays in the repo:

- **Realistic target:** remote, rolling internships at seed-to-Series-A startups, agencies and small product teams (Internshala paid roles in the ₹18k to ₹40k/mo band, Wellfound, YC Work at a Startup, IxDF, designproject.io and direct outreach to design leads). Large Indian product companies' formal programmes filter for design degrees or final-year students and run on-site.
- **Hiring bar:** 2 to 5 deep case studies showing end-to-end problem framing, real constraints, rejected trade-offs and edge cases, rather than polished screens padded with personas and sticky notes. Expect a portfolio screen, a walkthrough (prepare 2, 5 and 10 minute versions of each project) and a timed design task.
- **How a CSE degree helps:** startups ignore the degree until it shows up as built proof (shipped frontend code, real user scale, design tokens in code or AI/agent interaction UX). Closest benchmark: a VIT CSE student who landed a remote startup design internship in 2nd year and compounded it through shipped AI/agent work.
- **Brand work:** good supporting range, but does not count as primary product-design proof. Keep product work dominant.
- **Key rule:** do not spend another month polishing the portfolio shell while the case studies remain empty. The coded site already proves the engineering edge; case-study content is the bottleneck.

## 1. Credibility bugs to fix first

### Résumé (`designs/resume/resume.tex`, `public/Eklavya-Nathani-Resume.pdf`, `src/assets/resume/page-1.svg`)

- [x] **Pizzaloca bullet 2 copy-paste error:** resolved in rebuilt Product Design résumé.
- [x] **Plenova contradiction:** resolved (removed Dribbble `milk-based` link and moved Plenova to commented Brand variant).
- [x] **Typos & ATS/typesetting:** rebuilt in EB Garamond and IBM Plex Sans via XeLaTeX with an airmail-blue header band, cobalt italic left-rail headings (no divider rules), Experience first, Skills at the bottom, clean ATS text order, and zero widows; desk SVG regenerated.
- [x] **LinkedIn URL and dates:** verified `https://www.linkedin.com/in/eklavya-nathani-16135a196/` and Wivme dates (`Sep 2025 – Dec 2025`).

### Project artwork in Figma (`designs/` and `src/assets/projects/`)

Figma source files:
- **Udemy redesign (plus Wivme/WISME & Music player copies):** `https://www.figma.com/design/FewaktW35JkHMh5bhUBIBK/ACMVIT-tasks`
- **Music player (CodeChef tasks):** `https://www.figma.com/design/dlgQzTuSZwtjoK7Z489frp/Codechef-tasks`
- **Lume (Hexathon):** `https://www.figma.com/design/DCVCmiJneznq73REftvBWs/Hexathon`

- [ ] **Udemy redesign:** `"Reccomended"`, `"by Linsday Marsh"`, and duplicated Data Science cards/ratings/prices are fixed and re-exported. Remaining on Ongoing courses (blocked in Figma cloud by missing `SF Pro Display`): `"Marketting"` (6 nodes), `"Digital marker"`, and duplicated ongoing rows 3–4.
- [x] **Wivme:** renamed `WISME` to `Wivme`, replaced all `"Example topic"` chips with 6 balanced CS subjects, aligned `"Date of Birth"` input (`x: 17` to `20`) with a lime calendar icon, removed all 5 double spaces in the transcript, and re-exported all 4 screens.
- [ ] **Lume:** fix double space in `"Find the books  and movies"` (`34:967`) and space before semicolon in `"No distractions ; no judging"` (`34:966`), flip `Skip` to `Continue` on final onboarding (`63:547`), shift Cast section up 57 px on Movie Detail (`60:141`) to clear `"Add to watchlist"`, and swap repeated Zootopia poster images.
- [x] **Music player:** fixed Kanye West's *"I Wonder"* genre tags (`Hip-Hop`, `Pop Rap`, `Soul`), varied timestamps and waveform progress across all 3 screens, fixed *I Wonder*'s waveform mask alignment, and re-exported all 4 screens.
- [ ] **OSCA:** keep off the canvas until the hero placeholder (`"Lorem Ipsum Dolor sit is a dummy text used as a placeholder"`) and repeated clock icons are replaced.

### Site placeholders

- [x] Add the real LinkedIn profile URL in `src/data/site.ts`.
- [x] Replace `Lorem ipsum` and placeholder case study pages: FFCSinator, Lume and Udemy redesign are written and tightened; Plenova moved to the canvas viewer; confirmed metadata filled for Wivme and Plenova. (`[about me]` in `src/data/site.ts` and viewer-only metadata for Pizzaloca/Music player still await Eklavya.)

## 2. Website UX, visual and positioning changes

- [ ] **Clickable navigation and contact row:** replace the Résumé and LinkedIn paper slips (`HomeActions.astro`) with a plain DM Sans link row under the intro: UI/UX Work, Brand Work, Email and LinkedIn. Clicking either work link glides the canvas to that section. Keeping the physical folded résumé sheet on the desk removes the duplicate résumé on load and puts Email on the home page.
- [x] **Quiet return to centre:** added a `.corner-patch` "Back to centre" control in `Home.astro` and `home.ts` that appears once the visitor pans past `RECENTRE_SHOW_DISTANCE` or pinches in.
- [ ] **Mobile opening screen:** at `390×700` no recognizable work shows on load, and at `360×560` the drag hint drops below the viewport. Surface at least one featured UI/UX print or immediate clickable path into work in the phone composition.
- [ ] **Rewrite the intro (`src/data/site.ts`):** drop "intentional and intuitive experiences" (reads as generic filler) and stop leading with the CSE degree. Lead with designing and shipping product interfaces, letting CSE and AI workflows read as an advantage.
- [ ] **Weight UI/UX over Brand Design:** on the 50/50 split, Plenova's warm cream label and Pizzaloca's red cards currently grab the eye harder than the dark phone grids on the left. Give UI/UX work primary visual weight and first focus.
- [x] **Hide clipped section headers on load (`src/scripts/canvas/captions.ts`):** `hideCutCaptions` now hides both `.caption` and `.area .head` nodes clipped at the screen's edge on load.
- [ ] **Desk props polish:** refine the coffee mug's stain from a flat grey disc into a subtle dried coffee ring or remove it. Decide whether the saturated Figma badge moves near the UI/UX section, tones down or gets dropped (it fights the quiet stationery palette and reads like a generic designer prop, unlike the personal CodeChef ID card).
- [ ] **Missing pages and areas:** plain paper 404 page (`src/pages/404.astro`) is done; still need the About and Contact area (bio, Email, LinkedIn, confirmed hackathon wins and texture credits).

## 3. Project cover art direction (in Figma)

Plenova (floating bottles) and Pizzaloca (angled business card grid) already have clear identity and scale. Every UI/UX cover currently repeats the same template: three identical full-height phones lined up on a flat rectangle, which shrinks into unreadable thumbnails at canvas size (`14rem` tall).

Redesign each UI/UX cover around a distinct silhouette and readable focal point:

| Project | Role on site | Cover direction |
|---|---|---|
| **FFCSinator** (new) | Flagship case study 1 | Desktop web UI crop (breaks the mobile-only streak). Tight crop of the timetable builder and slot-clash view in a clean browser frame, showing real product density and shipped React work. |
| **Wivme** (promote) | Case study 2 | Drop onboarding and avatar forms from the cover. Zoom tightly into the Now Playing synced transcript and lime waveform card so the active highlighted sentence is legible at thumbnail scale. |
| **Lume** | Case study 3 | One oversized hero phone cropped off the bottom on deep green, paired with one enlarged extracted component (the floating film/book switcher or the match and watchlist bar) so interaction craft reads immediately. |
| **Udemy redesign** (optional) | Focused teardown | Delete the blank Udemy splash screen. Use a bright light-surface crop (breaking the all-dark streak) focused on the invented Study Sessions focus card and course progress ring. |
| **Music player** | Visual study (viewer) | Keep the three colour states since theming is the idea, but break the stiff three-column row (centre hero phone with the other two staggered behind, varied times and waveforms, fixed genres). |
| **Plenova and Pizzaloca** | Brand Design wing | Keep existing covers. Add a crisp crop of the Plenova landing page inside its view so it connects back to UI/UX. |

## 4. Tailored case study formats (`src/layouts/CaseStudy.astro`)

Avoid forcing every project into the same bootcamp template (personas, empathy maps, sticky notes, wireframes). Build one shared 30-second scan header (role, context/timeline, tools/stack, live or prototype link and a two-sentence problem and solution strip), plus modular MDX blocks (before/after comparison, annotated screens, decision/trade-off callout, silent 3 to 6 second MP4 interaction loop).

Match each project's format to how it was actually built:

1. **FFCSinator (Design-Engineer / Shipped Scale):** the problem at 40,000+ user scale during VIT FFCS registration, before/after UX and accessibility fixes, 2 to 3 concrete PRs where design met React constraints and edge cases, and links to the live app and GitHub.
2. **Wivme (0 to 1 Startup MVP):** the VIT TBI internship constraints, dark and lime visual identity shipped in 4 weeks, deep dive on the bite-sized audio plus synced transcript flow (with loading, paused and long-title edge states), and a short honest section on what Eklavya would improve now.
3. **Lume (24-Hour Hackathon Craft):** the Hexathon 2026 constraint, the unified books-and-movies hook, one deep interaction decision (the film/book switcher as a short silent loop, plus one rejected navigation layout and why it was cut), and final annotated screens.
4. **Udemy redesign (Focused Product Teardown, if kept):** do not invent user interviews. Frame honestly as a product critique: 3 concrete friction points in Udemy's mobile app, side-by-side before and after, explicit trade-offs (why Study Sessions sits on Home), and a prototype link at the end.
5. **Plenova (Visual and Packaging Showcase):** keep short and visual rather than a long UX essay, or move it to the full-screen viewer so the three headline case studies are 100% product design (FFCSinator, Wivme, Lume).

## 5. Priority order

- [ ] **P0 (Credibility leaks):** fix résumé PDF copy-paste errors and typos (and remake SVG), wire real LinkedIn URL, fix typos and placeholders inside Figma files.
- [ ] **P1 (Proof gap, highest ROI):** build the scannable case study layout in `CaseStudy.astro`, promote FFCSinator and Wivme alongside Lume as the top three product case studies, write real copy and remake the UI/UX covers in Figma.
- [ ] **P2 (Targeted site UX):** replace slips with clickable DM Sans link row, add quiet Back to centre, surface work on mobile opening, hide clipped `.area .head` text, rewrite intro, refine mug stain and Figma badge, build About/Contact/Wins and 404.
- [ ] **P3 (Next differentiator for 2026 to 2027 startups):** add one AI-native or agentic workflow case study (covering trust, streaming states, error recovery and human-AI handoff), or write up Vivaad Radar / SIH if it already has strong product depth.
