# ePortfolio

APSC 169 ePortfolio: plain HTML/CSS/JS, no build step.

| Page | File |
|---|---|
| About Me | `index.html` |
| Project entry (single page) | `project.html` |
| Reflection (video + notes) | `reflection.html` |

Shared styles are in `styles.css`. `main.js` runs the fire theme and the interactive parts:

- a blurred WebGL fire along the bottom of the screen that reacts to scrolling, flames rising off each page title, a heat trail behind the cursor, and drifting embers;
- smooth scrolling, scroll reveals, headings that ignite as they appear, the pinned sideways Skills section, the burning timeline, page transitions, counters and the image lightbox;
- the interactive decision matrix and the payback calculator.

If WebGL isn't available the fire falls back to a CSS glow; with "reduce motion" turned on, the effects stay still; without JavaScript every page still reads normally. Images live in `assets/img/`.

## Still to fill in
- `assets/img/headshot.jpg`: your photo. The "JK" placeholder shows until it exists.
- `reflection.html`: YouTube video ID (instructions are in the comment above the player).

## Publish (GitHub Pages)
Push to GitHub, then go to **Settings → Pages → Deploy from branch → `main` / root**. Make sure the repo is public so TAs can open the link.
