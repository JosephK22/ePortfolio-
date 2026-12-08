# ePortfolio

ePortfolio: plain HTML/CSS/JS, no build step.

| Page | File |
|---|---|
| About Me | `index.html` |
| Projects gallery (all GitHub projects, timeline, languages) | `projects.html` |
| APSC 169 design project (under Projects) | `project.html` |
| APSC 169 reflection (sub-tab of APSC 169) | `reflection.html` |

Shared styles are in `styles.css`. The theme is soft, blurred fire colours: large glows drift slowly behind each page (pure CSS). `main.js` runs the interactive parts:

- the glow's brightness and drift as you scroll, a faint warm gradient that follows the cursor, and soft floating motes;
- smooth scrolling, scroll reveals, headings that light up as they appear, the pinned sideways Skills section, the timeline that fills as you scroll, page transitions, counters and the image lightbox;
- the interactive decision matrix and the payback calculator.

With "reduce motion" turned on, the effects stay still; without JavaScript every page still reads normally and keeps the glow. Images live in `assets/img/` (project photos in `assets/img/projects/`). On the Projects page each card opens a detail panel with its own link (e.g. `projects.html#iot-trail`).

## Still to fill in
- `assets/img/headshot.jpg`: your photo. The "JK" placeholder shows until it exists.
- `reflection.html`: YouTube video ID (instructions are in the comment above the player).

## Publish (GitHub Pages)
Push to GitHub, then go to **Settings → Pages → Deploy from branch → `main` / root**. Make sure the repo is public so TAs can open the link.
