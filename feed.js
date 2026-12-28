/*
 * Where the dashboard gets its session from. The backend replaces this file; the
 * full contract is in README.md under "Connecting the backend".
 *
 * Set isDemo to false once the numbers are real: it controls every demo label on the page.
 */
window.SlipstreamFeed = {
  isDemo: true,

  /* Made-up coins on random walks. No orders, no market data. */
  start: function (session, on) {
    var NAMES = ["BONGO", "NOODLO", "FROGLO", "OINKO", "ZONKO", "WOBBLO", "PICKLO"];
    var open = [];
    var realized = 0;
    var nextId = 1;
    var nextTrade = 2;

    function between(lo, hi) { return lo + Math.random() * (hi - lo); }
    function total() { return open.reduce(function (sum, p) { return sum + p.value - p.cost; }, realized); }
    function report() {
      on.positions(open.map(function (p) { return { id: p.id, name: p.name, cost: p.cost, value: p.value }; }));
      on.point({ t: Date.now(), pnl: total() });
    }
    function close(id) {
      open = open.filter(function (p) {
        if (p.id === id) realized += p.value - p.cost;
        return p.id !== id;
      });
    }
    function trade() {
      var free = NAMES.filter(function (name) { return !open.some(function (p) { return p.name === name; }); });
      if (open.length > 1 && (open.length > 3 || Math.random() < 0.45)) close(open[Math.floor(Math.random() * open.length)].id);
      else {
        var cost = session.stake * between(0.12, 0.22);
        open.push({ id: String(nextId++), name: free[Math.floor(Math.random() * free.length)], cost: cost, value: cost });
      }
      nextTrade = Math.random() < 0.15 ? between(60, 80) : between(4, 12);
    }

    var timer = setInterval(function () {
      open.forEach(function (p) { p.value *= 1 + (Math.random() + Math.random() + Math.random() - 1.5) * 0.035; });
      if (--nextTrade <= 0) trade();
      report();
    }, 1000);

    return {
      sell: function (id) {
        return new Promise(function (done) {
          setTimeout(function () { close(id); report(); done(); }, 700);
        });
      },
      stop: function () {
        clearInterval(timer);
        return Promise.resolve({ pnl: total() });
      }
    };
  }
};
