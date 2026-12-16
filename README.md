# Feldar website concepts

Design concepts for a Feldar website. They are experiments for feedback, not the live site.

The current design is `prototypes/site-v2/showcase.html`, which the site's root address opens. Earlier concepts are listed at
`prototypes/index.html`.

## Work on it

    node serve.mjs

opens the current design at http://localhost:3000. Add `?compare` to its address to show the bar
that switches looks and renderings. There is nothing to build: the pages are
plain HTML, CSS and JavaScript, and GitHub Pages serves the `main` branch as it is, so pushing
publishes.

- `prototypes/site-v2/`: the current design. The home page is `showcase.*`, and mock-ups of the
  site's other pages (`features.html`, `pricing.html` and so on) share `pages.css` and `pages.js`.
  The version before it is `index.html`.
- `prototypes/editor-hero/`: the drawn Feldar app that both take their parts from.
- `styles/` and `assets/`: the fonts, reset, tokens and images they share.

Links between files are relative, because GitHub Pages serves this from a folder. The links to
other Feldar pages go to feldar.com.
