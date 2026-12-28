# Slipstream

Landing page for a memecoin trading bot, with Scout: a small scripted guide that
walks the page with you and hands over a tip per section.

Plain HTML, CSS and JavaScript. No build step, no framework, no network requests
at runtime; the fonts are the system stacks and every graphic is inline SVG or a
CSS gradient.

## Run it

```
cd Dashboard
python -m http.server 8080
```

Then open <http://localhost:8080>. Opening `index.html` straight off disk works too.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Markup, the icon sprite, the inline Scout figure, the background layers |
| `styles.css` | Tokens, type scale, components, the figure's animation, the parallax layers |
| `app.js` | Parallax, scroll spy, reveals, the strategy control, the switches, Scout |

About 65 KB over three requests, uncompressed.

## Design basis

Built against the Apple Human Interface Guidelines through the `apple-design`
skill. Light appearance only, by request: the page does not follow the system
dark setting.

Every text pair was verified with the skill's own contrast script, and against
the worst case over the background art, meaning all three colour blooms and the
grid overlapping at full strength under the weakest band:

| Pair | Ratio |
| --- | --- |
| `--label` on the grouped background | 18.82:1 |
| `--label-2` on a cell | 5.97:1 |
| `--label-2` at the worst point of the art | 4.90:1 |
| `--accent-text` on a cell | 6.88:1 |
| `--accent-text` at the worst point of the art | 5.32:1 |
| White on `--accent-fill` | 5.41:1 |
| White on `--red-fill` | 4.55:1 |

`--label-2` sits at 0.80 alpha rather than Apple's 0.73 for exactly that reason:
at 0.73 it measured 4.23:1 over the art, under the 4.5:1 floor.

## The background

A fixed layer behind everything, built from CSS only: three soft radial blooms
at 0.12, 0.10 and 0.07 alpha, and a 64 px grid at 0.045 alpha masked to fade out.
`app.js` moves each at its own fraction of the scroll offset, 0.24, 0.14, 0.32
and 0.07, so they separate as you go down the page. The content bands sit over it
at 0.82 and 0.88 alpha, which is what lets the movement read through them.

Under `prefers-reduced-motion` the layers stop moving. Under
`prefers-reduced-transparency` the whole layer is removed and the bands go solid.

## Scout

Drawn for this page on a 16 x 19.2 pixel grid: two ears, a visor across the head
with a light in each eye, a darker torso with a chest light, two legs. The same
markup is inlined twice, once at hero size and once as the avatar in the corner.

| Class on `.fig` | What moves |
| --- | --- |
| idle | `fig-bob` 3.6 s on the whole body, `fig-blink` 5.4 s on the eyes, `fig-pulse` 2.8 s on the chest light |
| `is-walking` | bob drops to 0.5 s, the legs alternate on `fig-step-a` and `fig-step-b` |
| `is-talking` | bob at 1.4 s, the ears tilt on `fig-ear`, the chest light speeds to 1 s |
| `is-looking-left` / `is-looking-right` | the eyes shift 0.45 units toward the thing being pointed at |

The hero figure stands on a pool of light with a contact shadow that breathes on
the same 3.6 s cycle as the bob.

Scout speaks in a bubble anchored bottom right, with a tail pointing down at the
avatar below it. Lines type in two characters per 14 ms tick; clicking the log
renders everything pending at once. Every line is also mirrored into an
`aria-live` region. The tour spotlights four targets in turn and scrolls each
into view. Nothing Scout says is generated: the lines are written into `app.js`,
and the panel says so in its own header.

## Not wired up yet

- Every call to action points at a section of this page. They need a real sign-up URL.
- The switches, the segmented control and Stop All Bots change the page only.
- The decision log is labelled illustrative. No performance figure appears anywhere
  on the page, and none should be added without a real record behind it.
- The footer links point at sections of this page.
