# Slipstream

Landing page for a memecoin trading bot, with Scout: a small animated guide who
talks in speech bubbles and walks you from section to section.

Plain HTML, CSS and JavaScript. No build step, no framework, no third-party
requests at runtime.

## Run it

```
cd Dashboard
python -m http.server 8080
```

Then open <http://localhost:8080>. Opening `index.html` straight off disk works too.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Markup, the icon sprite, the two inline Scout figures |
| `styles.css` | Tokens, layout, the figure's keyframes, the bubbles |
| `app.js` | Motion loop, reveals, strategy control, switches, Scout |
| `assets/dunes-*.webp` | The background photo at 1280 and 2560 px wide |

## Layout

The photo fills the window. Each section is one solid sheet on top of it, so text
never sits on the picture outside the hero. Light appearance only, by request.

## The background photo

[Sand dunes by Brad Stell](https://unsplash.com/photos/a-group-of-sand-dunes-with-mountains-in-the-background-j3MKzKzNi9c)
on Unsplash, under the Unsplash License, stored locally.

It is 145vh tall and 106vw wide. `app.js` pans it 42vh over the length of the page
and up to 1.75vw either way with the pointer; a 28 s CSS drift runs underneath.
To swap it, replace both files. The hero text needs a calm, light upper half.

## Motion loop

One `requestAnimationFrame` loop in `app.js` eases the photo, Scout, his eyes and
the tour spotlight. Easing is time-based, so it runs at the same speed at 60 and
180 Hz, and the loop stops when nothing is moving.

## Scout

Everything he does is a class on `.fig`:

| Class | What moves |
| --- | --- |
| idle | breathes, nods, blinks, twitches an ear; eyes follow the pointer |
| `is-talking` | mouth, head and one arm |
| `is-waving` | right arm |
| `is-walking` | legs and arms swing, body leans toward `--lean` |
| `is-hopping` | squash, jump, land |

- **Tour:** four stops in `TOUR`. He walks to the highlighted panel and stands on
  its edge. Escape or the close button ends it.
- **Tips:** one per section in `TIPS`, offered once on windows 900 px and wider.
  Closing a tip stops the automatic ones for good (`slipstream.scout.muted` in
  `localStorage`); pressing Scout still gives one.
- Every line is written into `app.js`. Nothing is generated.

Under `prefers-reduced-motion` the photo holds still and Scout changes place
without walking.

## Not wired up yet

- Every call to action points at a section of this page. They need a real sign-up URL.
- The switches, the segmented control and Stop All Bots change the page only.
- The decision log is labelled illustrative. No performance figure appears anywhere
  on the page, and none should be added without a real record behind it.
