# Slipstream

Landing page and dashboard for a memecoin trading bot, with Scout: a small animated
guide who talks in speech bubbles and walks you from section to section.

Plain HTML, CSS and JavaScript. No build step, no framework. The landing page makes
no third-party requests; the dashboard makes one, to read the wallet's balance.

## Run it

```
cd Dashboard
python -m http.server 8080
```

Then open <http://localhost:8080>. Opening `index.html` straight off disk works too.
The dashboard is at `/dashboard.html`. Phantom only shows itself on `https://`,
`localhost` and `127.0.0.1`, so connecting a wallet needs the server.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Markup, the icon sprite, the two inline Scout figures |
| `styles.css` | Tokens, layout, the figure's keyframes, the bubbles |
| `app.js` | Motion loop, reveals, the four interactive sections, Scout |
| `dashboard.html`, `.css`, `.js` | Wallet, share slider, start/stop, live graph; builds on `styles.css` |
| `theme.js` | Light or dark: the saved choice, the photo swap, the button |
| `feed.js` | Demo numbers for the graph. **The backend replaces this file** |
| `assets/dunes-*.webp`, `assets/night-*.webp` | The background photos at 1280 and 2560 px wide |

## Layout

The photo fills the window. Each section is one solid sheet with a headline and
something to operate. The 190 px above every sheet is where Scout stands and talks.
Light by default; the sun/moon button in the header switches to dark.

| Section | What you do | Data in `app.js` |
| --- | --- | --- |
| Decisions | Flip through coins, drag your two limits, the verdict follows | `COINS` |
| Strategy | Pick a style, drag the sell line; it sells there or hits the 22 % trailing stop | `PRICES`, `STRATEGIES` |
| Safety | Flip the checks, press the red button | `CHECK_LINES` |
| Pricing | Drag the number of bots, the plan follows | `PLAN_LINES` |

Coins and price curve are invented and labelled as such on the page.

## Dashboard

- **Wallet:** Phantom, public address only; nothing is ever signed. The balance comes
  from `RPC_URL` in `dashboard.js` (PublicNode; the official Solana node refuses
  browsers). Without Phantom a demo wallet with 10 SOL is offered.
- **Share:** 1 to 100 % of the balance, locked while a session runs.
- **Session:** the graph starts at zero with every start and keeps the last session
  after a stop. A reload clears it.

### Connecting the backend

Replace `feed.js`. It must define `window.SlipstreamFeed`:

```js
{
  isDemo: false,                              // true shows the demo badge
  start(session, onPoint, onError) {          // session: { address, percent, stake }
    // onPoint({ t: ms since 1970, pnl: SOL since the start })
    // onError("text shown to the user")      // the next onPoint clears it
    return function stop() {};                // called on Stop and on disconnect
  }
}
```

`t` must increase from point to point and use the same clock as the browser: points
not newer than the previous one are dropped. `address` is `null` for the demo wallet. The backend must check for itself who
owns an address; the page does not prove it.

### The slider's motion

Scout rides the thumb. The springs and jumps in `rideStep()` follow Disney's twelve
principles, listed with their counterpart above that code. Under
`prefers-reduced-motion` the thumb moves straight to its value.

## Round controls

Sliders and switches share one 38 x 24 px knob (`--knob-w`, `--knob-h`). A slider
fills from its minimum to the knob; on a coin check the tick is the coin's own value.
Each coin has its own mark in the sprite, `c-<name>`, looked up by its name in `COINS`.
On the chart an open ring is the buy and a solid point the exit.

## Light and dark

`theme.js` sets `data-theme` on `<html>` before the first paint and remembers the
choice in `slipstream.theme` (`localStorage`). Other open tabs follow. The system
setting is not consulted. The page cross-fades with a view transition where the browser has them, and
switches at once under `prefers-reduced-motion`.

Colours live in two blocks at the top of `styles.css`, `:root` and
`:root[data-theme="dark"]`. New colours go in both. White text sits on the `*-fill`
colours only; `--up`, `--down` and `--accent-text` are for text.

## The background photos

[Sand dunes by Brad Stell](https://unsplash.com/photos/a-group-of-sand-dunes-with-mountains-in-the-background-j3MKzKzNi9c)
on Unsplash for light, [Sand dunes under a starry sky by Tim de Groot](https://unsplash.com/photos/sand-dunes-under-starry-night-sky-yNGQ830uFB4)
for dark (`night-*.webp`, mirrored in CSS). Both under the Unsplash License, stored
locally; only the one in use is loaded.

They are 145vh tall below the window's top edge and 106vw wide. `app.js` pans them 42vh over the length of the page
and up to 1.75vw either way with the pointer; a 28 s CSS drift runs underneath.
To swap one, replace both of its files. The hero text needs a calm, light upper half.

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
| `is-cheering` / `is-refusing` | both arms up / shakes his head |
| `is-down` | falls over and gets up again |
| `is-held` | dangles while being carried |

- **Place:** he stands on the sheet you are looking at and strolls after the
  pointer. Once its edge has scrolled away he waits in the bottom right corner.
- **Reactions:** `react(text, mood)` is the one entry point for controls.
- **Carrying:** drag him anywhere; he walks back.
- **Tour:** four stops in `TOUR`, each a small task. Doing it moves on, as does
  Next. Escape or the close button ends it.
- **Tips:** one per section in `TIPS`, offered once. Closing a bubble mutes tips
  and remarks (`slipstream.scout.muted` in `localStorage`); pressing Scout
  brings them back.
- Every line is written into `app.js`. Nothing is generated.

Under `prefers-reduced-motion` the photo holds still and Scout changes place
without walking.

## Not wired up yet

- "Start the Bot" and "Start Free" lead to the dashboard. The paid plans need a real sign-up URL.
- All controls on the landing page change the page only.
- The dashboard sends no orders. Its graph shows demo data until `feed.js` is replaced.
- No real performance figure appears anywhere on the page, and none should be added
  without a real record behind it.
