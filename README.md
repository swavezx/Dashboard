# Slipstream — landing page

Static landing page for a memecoin trading bot, with **Scout**: a blocky mascot in the corner
that walks the page, spotlights what it is talking about and keeps one tip per section.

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
| `index.html` | Markup, the inline SVG icon sprite, the three mascot instances, no external requests |
| `styles.css` | Tokens, type scale, components, animations, reduced motion / transparency / contrast |
| `app.js` | Nav state, scroll spy, staggered reveals, mascot states, segmented control, switches, Scout |

About 60 KB uncompressed over three requests. No web fonts, no images, no framework.

## Scout, the mascot

Geometry is read off the supplied artwork rather than redrawn by eye: a 22-column grid with rows
`0.785` units tall, which keeps the original 460:361 silhouette. Body colour `#DA7757` is the
colour sampled from that file. The same `<svg>` appears at three sizes — hero, corner button,
panel header — and never twice at once: the corner copy arrives only after the hero copy has
scrolled away (`branding.md › Best practices`, logos don't repeat).

Everything it does is a class on the `<svg>`, with the keyframes in the stylesheet:

| Class | What happens |
| --- | --- |
| *(default)* | `fig-bob` 3.6 s idle breathing, `fig-blink` 5.4 s |
| `is-walking` | legs alternate on `fig-step-a` / `fig-step-b`, body bob speeds to 0.52 s |
| `is-talking` | faster, smaller bob while Scout is typing |
| `is-looking-left` / `is-looking-right` | eyes shift toward whatever is being pointed at |

All of it stops under `prefers-reduced-motion`.

## Design basis

Built against Apple's Human Interface Guidelines through the `apple-design` skill, as a marketing
page rather than app chrome: a thin sticky nav, centred section headers, alternating white and
`#f2f2f7` bands, and one prominent button on screen at a time — the nav button fades in only once
the page has moved.

Light appearance only, by request. The page no longer follows the system dark setting, and there
is no appearance switch in it either way.

Type uses the system stacks split by optical size, so Windows 11 picks Segoe UI Variable
Display / Text and macOS picks SF Pro Display / Text. Nothing is downloaded
(`typography.md › Using system fonts`).

The accent is derived from the mascot. Every text pair was recomputed; ratios sit in comments next
to the tokens in `styles.css` and the set passes 4.5:1 throughout.

Scout says in its own header that it is a scripted guide and not a live model, because
`generative-ai.md › Best practices` asks for that disclosure wherever an interface looks like an
assistant.

## Not wired up yet

- Every call to action points at an on-page section. Real targets need a sign-up URL.
- The switches, the segmented control and **Stop All Bots** change the page only. Nothing is
  connected to a backend.
- The decision log is a fixed, labelled example. It is not a record of real fills, and no
  performance figure appears anywhere on the page on purpose.
- The footer carries on-page links only. Docs, Terms and Privacy need real URLs.
