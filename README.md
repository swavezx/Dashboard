# Slipstream — landing page

Static landing page for a memecoin trading bot, with **Scout**: a guide in the corner that
walks the page, spotlights what it is talking about and keeps one tip per section.

## Run it

No build step, no dependencies, no network calls at runtime.

```bash
python -m http.server 8080
# then open http://localhost:8080
```

Opening `index.html` straight from disk also works; `localStorage` is unavailable on `file://`
in some browsers, so Scout will greet you on every reload there.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Markup, the inline SVG icon sprite, no external requests |
| `styles.css` | Tokens and components. Light and dark, reduced motion, reduced transparency, increased contrast |
| `app.js` | Scroll spy, toolbar reveal, segmented control, switches, and Scout |

About 57 KB uncompressed over three requests, roughly 13 KB gzipped. No web fonts, no images, no framework.

## Design basis

Built against Apple's Human Interface Guidelines through the `apple-design` skill:
narrow layouts get a floating tab bar, wide layouts (≥ 900 px) get a sidebar and a toolbar
whose title appears once the large title scrolls away.

The accent replaces the skill's system blue with the product's terracotta. Every text pair
was recomputed; the ratios sit in comments next to the tokens in `styles.css` and the whole
set passes at 4.5:1 in both appearances.

Scout says in its own header that it is a scripted guide and not a live model, because
`generative-ai.md › Best practices` asks for that disclosure wherever an interface looks like
an assistant.

## Not wired up yet

- Every call to action points at an on-page section. Real targets need a sign-up URL.
- The switches, the segmented control and **Stop All Bots** change the page only. Nothing is
  connected to a backend.
- The decision log is a fixed, labelled example. It is not a record of real fills, and no
  performance figure appears anywhere on the page on purpose.
- The footer carries on-page links only. Docs, Terms and Privacy need real URLs.
