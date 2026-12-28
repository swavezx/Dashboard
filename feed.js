/*
 * Where the profit-and-loss graph gets its numbers. The backend replaces this file.
 *
 * start(session, onPoint, onError) opens a session and returns a function that ends it.
 *   session  { address: string|null, percent: 1-100, stake: SOL put to work }
 *   onPoint  ({ t: ms since 1970, pnl: SOL gained or lost since the start })
 *   onError  (message) when the feed drops; the next onPoint clears it
 *
 * Set isDemo to false once the numbers are real: it controls every demo label on the page.
 */
window.SlipstreamFeed = {
  isDemo: true,

  /* A random walk around zero. No orders, no market data. */
  start: function (session, onPoint) {
    var change = 0;
    var timer = setInterval(function () {
      var noise = Math.random() + Math.random() + Math.random() - 1.5;
      change = Math.max(-0.95, change + noise * 0.006 - change * 0.004);
      onPoint({ t: Date.now(), pnl: session.stake * change });
    }, 1000);
    return function () { clearInterval(timer); };
  }
};
