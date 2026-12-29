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
- **Loss limit:** 1 to 50 % of the amount in use. The page stops the session when the
  result reaches it, but only while the tab is open: the backend must enforce it too.
  The line joins the graph once 40 % of the limit is lost; before that a label names it.
- **Open positions:** updated live, each with its own "Sell Now". Clicks within half a
  second after a row disappears are ignored, because another row slides into its place.
- **Alerts:** browser notifications for +10, 25, 50, 100, 200 and 500 %, the loss limit,
  a lost connection and a stop by the backend, only while the tab is open but not in
  focus. Android Chrome needs a service worker for this and is told so. Alerts with
  the tab closed, for example through Telegram, have to come from the backend.
- **Scout:** cheers or shakes his head at a sale, shivers from 70 % of the loss limit,
  sags when it is reached, sleeps after 45 s without a trade, click or key.
- **Stopping:** the session stays on screen, with its positions, until the backend
  confirms the stop. If it refuses or does not answer within 30 s, the page says so,
  offers "Try Again" (there and on the button) and unlocks "Sell Now"; a late confirmation still ends the session.
  The loss limit triggers the stop once; further tries are up to the user.
- **Session:** the graph starts at zero with every start and keeps the last session
  after a stop. A reload clears it.

### Connecting the backend

Replace `feed.js`. It must define `window.SlipstreamFeed`:

```js
{
  isDemo: false,                              // true shows the demo badge
  start(session, on) {
    // session: { address, percent, stake, lossLimit }    stake and lossLimit in SOL
    // on.point({ t: ms since 1970, pnl: SOL since the start })
    // on.positions([{ id, name, cost, value }])   always the full list, SOL
    // on.error("text shown to the user")          the next on.point clears it
    // on.stopped(reason, pnl)                     the backend ended the session;
    //                                             reason: "limit" or a sentence to show;
    //                                             the page does not call stop() after it
    return {
      sell(id) {},   // promise; reject if the sale failed. Then send the new positions;
                     // a coin still on the list was sold in part and can be sold again
      stop() {}      // sell everything, end the session. Promise of { pnl } after the
                     // last sale; reject if it could not be confirmed.
                     // Can be called again, also while an earlier call is still open
    };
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
Both stop buttons carry the on/off sign (`.off`); on the dashboard the play triangle
turns into it.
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

A small invented creature in pixel art, 12 x 13 pixels: dark blue body with two horns,
two eyes, stubby arms and feet. Everything he does is a class on `.fig`, played in
frames (`step-end`) and in whole pixels (4 units of the drawing), never rotated:

| Class | What moves |
| --- | --- |
| idle | head bobs one pixel, blinks; the face follows the pointer |
| `is-talking` / `is-waving` | mouth / one arm |
| `is-walking` | two-frame walk, head one pixel ahead |
| `is-hopping` / `is-cheering` | one jump / two jumps with both arms up |
| `is-refusing` | shakes, eyes narrow |
| `is-down` | head sinks to the ground, then pops back up |
| `is-held` | stretches, arms up, feet kick |

`--flip` tells him which way he is heading. His colours are the
`--fig-*` tokens: body, limbs, eyes and four steps of light and shadow, lit from the
upper left.
Keep his width a multiple of 12px so that the pixels stay sharp. The drawing is inlined
three times (twice in `index.html`, once in `dashboard.html`): change all three together.

- **Place:** he stands on the sheet you are looking at and walks after the
  pointer. Once its edge has scrolled away he waits in the bottom right corner.
- **Reactions:** `react(text, mood)` is the one entry point for controls.
- **Carrying:** drag him anywhere; he walks back.
- **Tour:** four stops in `TOUR`, each a small task. Doing it moves on, as does
  Next. Escape or the close button ends it. The first stop always starts with BONGO at
  the default limits, and "Next Coin" is locked until that stop is over.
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
