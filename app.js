/* Slipstream landing page. No dependencies, no third-party requests. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function byId(id) { return document.getElementById(id); }
  function all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* ------------------------------------------------------------------ *
   * The figure. Both copies share these; the keyframes are in the CSS.
   * ------------------------------------------------------------------ */

  /* Runs a one-shot animation class, restarting it if it is already playing. */
  function play(fig, cls, ms) {
    if (reduceMotion.matches) return;
    clearTimeout(fig[cls]);
    fig.classList.remove(cls);
    void fig.getBoundingClientRect();
    fig.classList.add(cls);
    fig[cls] = setTimeout(function () { fig.classList.remove(cls); }, ms);
  }

  /* Puts a line in a bubble word by word. The whole line is laid out at once,
   * so the bubble never changes size while Scout is talking. */
  function speak(bubble, fig, text) {
    var box = bubble.querySelector(".bubble__text");
    var words = text.split(" ");
    box.textContent = "";
    words.forEach(function (word, i) {
      var span = document.createElement("span");
      span.className = "word";
      span.style.setProperty("--i", i);
      span.textContent = word;
      box.appendChild(span);
      box.appendChild(document.createTextNode(" "));
    });
    play(fig, "is-talking", 350 + words.length * 75);
  }

  /* ------------------------------------------------------------------ *
   * Scroll reveals
   * ------------------------------------------------------------------ */

  function onceVisible(elements, cls, options) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add(cls);
        io.unobserve(entry.target);
      });
    }, options);
    elements.forEach(function (el) { io.observe(el); });
  }
  onceVisible(all(".reveal"), "is-in", { rootMargin: "0px 0px -10% 0px" });

  /* Keeps the CSS thumb position of a range input in step with its value. */
  function share(input, value) { return clamp((value - input.min) / (input.max - input.min), 0, 1); }
  function paintRange(input) { input.style.setProperty("--at", share(input, input.value)); }

  /* ------------------------------------------------------------------ *
   * Coin check: the coin brings the numbers, the visitor sets the limits
   * ------------------------------------------------------------------ */

  var COINS = [
    { name: "BONGO", mint: true, sell: true, liquidity: 62, holder: 41 },
    { name: "NOODLO", mint: true, sell: true, liquidity: 120, holder: 9 },
    { name: "FROGLO", mint: false, sell: true, liquidity: 90, holder: 22 },
    { name: "OINKO", mint: true, sell: true, liquidity: 15, holder: 28 },
    { name: "ZONKO", mint: true, sell: false, liquidity: 75, holder: 18 }
  ];
  var REASONS = {
    mint: "They can print more. Nope!",
    sell: "You could never sell it. Trap!",
    liquidity: "Too little liquidity for me.",
    holder: "One wallet owns too much."
  };

  var coinPanel = byId("decision-log");
  var limitLiquidity = byId("limit-liquidity");
  var limitHolder = byId("limit-holder");
  var coinIndex = 0;
  var coinPasses = null;
  var coinTimer = 0;
  all(".gate", coinPanel).forEach(function (row, i) { row.style.setProperty("--i", i); });

  /* Returns the first gate that fails, or "" when the coin passes. */
  function judgeCoin() {
    var coin = COINS[coinIndex];
    var ok = {
      mint: coin.mint,
      sell: coin.sell,
      liquidity: coin.liquidity >= Number(limitLiquidity.value),
      holder: coin.holder <= Number(limitHolder.value)
    };
    var values = { mint: coin.mint ? "Yes" : "No", sell: coin.sell ? "Yes" : "No", liquidity: "$" + coin.liquidity + "k", holder: coin.holder + "%" };
    var limits = { liquidity: "min $" + limitLiquidity.value + "k", holder: "max " + limitHolder.value + "%" };
    var failed = "";
    Object.keys(ok).forEach(function (key) {
      var row = byId("gate-" + key);
      row.classList.toggle("is-bad", !ok[key]);
      if (!ok[key] && !failed) failed = key;
      var value = row.querySelector(".gate__val");
      value.textContent = values[key];
      if (!limits[key]) return;
      var limit = document.createElement("small");
      limit.textContent = limits[key];
      value.appendChild(limit);
    });
    limitLiquidity.style.setProperty("--has", share(limitLiquidity, coin.liquidity));
    limitHolder.style.setProperty("--has", share(limitHolder, coin.holder));
    limitLiquidity.setAttribute("aria-valuetext", "at least $" + limitLiquidity.value + "k");
    limitHolder.setAttribute("aria-valuetext", "at most " + limitHolder.value + "%");
    byId("verdict").classList.toggle("is-bad", !!failed);
    byId("verdict").lastElementChild.textContent = failed ? "Skip" : "Buy";
    return failed;
  }

  function coinRemark(failed) {
    if (failed) react(REASONS[failed], "is-refusing");
    else react("All green. I\u2019d take it!", "is-cheering");
  }

  function nextCoin() {
    coinIndex = (coinIndex + 1) % COINS.length;
    coinPanel.classList.add("is-checking");
    clearTimeout(coinTimer);
    coinTimer = setTimeout(function () {
      var coin = COINS[coinIndex];
      byId("coin-name").textContent = coin.name;
      var failed = judgeCoin();
      coinPasses = !failed;
      coinPanel.classList.remove("is-checking");
      coinTimer = setTimeout(function () { coinRemark(failed); }, reduceMotion.matches ? 0 : 750);
    }, reduceMotion.matches ? 0 : 260);
  }

  function limitMoved() {
    /* The next coin is on its way in and will be judged by the new limits. */
    if (coinPanel.classList.contains("is-checking")) return;
    var failed = judgeCoin();
    if (coinPasses === !failed) return;
    coinPasses = !failed;
    clearTimeout(coinTimer);
    coinTimer = setTimeout(function () {
      coinRemark(failed);
      if (!failed) tourDone("coin");
    }, 350);
  }

  /* The tour's first task needs a coin that only the lower slider holds back:
   * BONGO at the limits the page started with. */
  function resetCoin() {
    clearTimeout(coinTimer);
    coinIndex = 0;
    byId("coin-name").textContent = COINS[0].name;
    [limitLiquidity, limitHolder].forEach(function (input) {
      input.value = input.defaultValue;
      paintRange(input);
    });
    coinPasses = !judgeCoin();
    coinPanel.classList.remove("is-checking");
  }

  byId("coin-next").addEventListener("click", nextCoin);
  limitLiquidity.addEventListener("input", limitMoved);
  limitHolder.addEventListener("input", limitMoved);
  coinPasses = !judgeCoin();

  /* ------------------------------------------------------------------ *
   * Strategy chart: one made-up curve, three entries, a movable exit
   * ------------------------------------------------------------------ */

  var PRICES = [1, 1.02, 1.1, 1.05, 1.18, 1.3, 1.22, 1.38, 1.42, 1.36, 1.55, 1.7, 1.6, 1.82, 1.95, 1.84,
    2.1, 2.25, 2.14, 2.4, 2.6, 2.48, 2.3, 2.38, 2.05, 1.9, 1.96, 1.6, 1.4, 1.3, 1.1, 0.95];
  var TRAILING_STOP = 0.22;
  var STRATEGIES = {
    sniper: { entry: 1, label: "Buy", line: "In first. Fast and risky!" },
    momentum: { entry: 8, label: "Buy", line: "I wait until it really moves." },
    exit: { entry: 11, label: "You buy", line: "You buy, I guard the exit." }
  };

  var chart = byId("chart");
  var takeProfit = byId("take-profit");
  var strategySwitch = byId("strategy-switch");
  var strategyKey = "sniper";
  var chartStopped = false;
  var chartTimer = 0;

  /* Where the position closes: at the visitor's line, or at the trailing stop. */
  function findExit(entry, multiple) {
    var goal = PRICES[entry] * multiple;
    var peak = PRICES[entry];
    for (var i = entry + 1; i < PRICES.length; i++) {
      if (PRICES[i] >= goal) return { index: i, stopped: false };
      peak = Math.max(peak, PRICES[i]);
      if (PRICES[i] <= peak * (1 - TRAILING_STOP)) return { index: i, stopped: true };
    }
    return { index: PRICES.length - 1, stopped: true };
  }

  function chartX(i) { return 3 + i / (PRICES.length - 1) * 94; }
  function chartY(price) { return clamp(92 - (price - 0.9) / 1.8 * 84, 0, 100); }
  function chartPath(from, to) {
    return PRICES.slice(from, to + 1).map(function (price, i) {
      return (i ? "L" : "M") + (chartX(from + i) * 6).toFixed(1) + " " + (chartY(price) * 2.2).toFixed(1);
    }).join(" ");
  }
  function putDot(el, i) {
    el.style.left = chartX(i) + "%";
    el.style.top = chartY(PRICES[i]) + "%";
  }

  function drawChart(animate) {
    var strategy = STRATEGIES[strategyKey];
    var multiple = Number(takeProfit.value);
    var exit = findExit(strategy.entry, multiple);
    byId("chart-held").setAttribute("d", chartPath(strategy.entry, exit.index));
    byId("chart-goal").style.top = chartY(PRICES[strategy.entry] * multiple) + "%";
    byId("chart-buy").firstElementChild.textContent = strategy.label;
    byId("chart-sell").firstElementChild.textContent = exit.stopped ? "Stop" : "Sell";
    putDot(byId("chart-buy"), strategy.entry);
    putDot(byId("chart-sell"), exit.index);
    byId("take-profit-out").textContent = multiple.toFixed(1) + " \u00d7";
    chart.classList.toggle("is-stopped", exit.stopped);
    if (animate) play(chart, "is-new", 1600);
    var changed = exit.stopped !== chartStopped;
    chartStopped = exit.stopped;
    return changed;
  }

  byId("chart-price").setAttribute("d", chartPath(0, PRICES.length - 1));
  takeProfit.addEventListener("input", function () {
    if (!drawChart(false)) return;
    clearTimeout(chartTimer);
    chartTimer = setTimeout(function () {
      if (chartStopped) react("Too greedy! The stop caught it.", "is-refusing");
      else react("Sold right at your line!", "is-cheering");
    }, 350);
  });
  all("button", strategySwitch).forEach(function (button, index, buttons) {
    button.addEventListener("click", function () {
      buttons.forEach(function (other) { other.setAttribute("aria-pressed", String(other === button)); });
      strategySwitch.style.setProperty("--at", index);
      strategyKey = button.getAttribute("data-strategy");
      drawChart(true);
      react(STRATEGIES[strategyKey].line, "is-waving");
      tourDone("strategy");
    });
  });
  drawChart(false);
  onceVisible([chart], "is-new", { threshold: 0.6 });

  /* ------------------------------------------------------------------ *
   * Safety switches and the stop button
   * ------------------------------------------------------------------ */

  var CHECK_LINES = {
    sell: ["Without that you can get stuck!", "Good. No traps."],
    mint: ["Uh oh. Now they can print more.", "Phew. Fixed supply only."],
    lag: ["Trading blind? Not my style.", "Good. I wait when it lags."]
  };

  all(".switch").forEach(function (sw) {
    sw.addEventListener("click", function () {
      var on = sw.getAttribute("aria-checked") !== "true";
      sw.setAttribute("aria-checked", String(on));
      react(CHECK_LINES[sw.getAttribute("data-check")][on ? 1 : 0], on ? "is-cheering" : "is-refusing");
    });
  });
  byId("kill-btn").addEventListener("click", function () {
    react("Demo page, so only I stop.", "is-down");
    tourDone("stop");
  });

  /* ------------------------------------------------------------------ *
   * Pricing: the number of bots picks the plan
   * ------------------------------------------------------------------ */

  var PLAN_LINES = { free: "One bot? Free is enough.", pro: "Pro fits you.", desk: "Big plans! Take Desk." };
  var bots = byId("bots");
  var planKey = "";
  var planTimer = 0;

  function fitPlan() {
    var count = Number(bots.value);
    var key = count === 1 ? "free" : count <= 5 ? "pro" : "desk";
    byId("bots-out").textContent = count === 10 ? "10+" : count;
    if (key === planKey) return false;
    planKey = key;
    all(".plan").forEach(function (plan) {
      var fits = plan.getAttribute("data-plan") === key;
      var button = plan.querySelector(".btn");
      plan.classList.toggle("is-fit", fits);
      button.classList.toggle("btn--prominent", fits);
      button.classList.toggle("btn--tinted", !fits);
    });
    return true;
  }
  bots.addEventListener("input", function () {
    if (!fitPlan()) return;
    clearTimeout(planTimer);
    planTimer = setTimeout(function () {
      react(PLAN_LINES[planKey], "is-cheering");
      tourDone("plan");
    }, 350);
  });
  fitPlan();

  all(".range").forEach(function (input) {
    paintRange(input);
    input.addEventListener("input", function () { paintRange(input); });
  });

  /* ------------------------------------------------------------------ *
   * Scout: what he says
   * ------------------------------------------------------------------ */

  var HERO_LINES = [
    "Hi, I\u2019m Scout! Wanna play?",
    "Hey, that tickles!",
    "I check coins. You set the rules.",
    "Scroll down, I\u2019ll come along!"
  ];

  /* Each stop is something to do. Doing it moves the tour on. */
  var TOUR = [
    { target: "#decision-log", task: "coin", line: "Drag the lower slider until I say Buy!" },
    { target: "#strategy-panel", focus: "#strategy .sheet", task: "strategy", line: "Pick another style. Watch where I buy." },
    { target: "#kill-btn", task: "stop", line: "Go on. Press the red button!" },
    { target: "#plans", focus: "#pricing .sheet", task: "plan", line: "How many bots? Drag it!" }
  ];

  var TIPS = {
    decisions: "Drag the sliders. I\u2019ll judge!",
    strategy: "Drag \u201cSell at\u201d. Get greedy!",
    safety: "Dare to press the red one?",
    pricing: "Slide it. I\u2019ll pick a plan."
  };
  var HELD_LINES = ["Whoa! Put me down!", "I can see my dune from here!", "Wheee!"];

  var MUTE_KEY = "slipstream.scout.muted";
  var muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (err) { /* storage unavailable */ }

  /* ------------------------------------------------------------------ *
   * Scout: bubbles, tips and the tour
   * ------------------------------------------------------------------ */

  var nav = byId("nav");
  var photos = all(".bg__photo");      /* day and night; one of them is hidden */
  var hero = { box: byId("hero-scout"), bubble: byId("hero-bubble"), button: byId("hero-fig"), fig: document.querySelector("#hero-fig .fig"), line: 0 };
  var scout = { box: byId("scout"), bubble: byId("scout-bubble"), button: byId("scout-fig"), fig: document.querySelector("#scout-fig .fig") };
  var actions = byId("scout-actions");
  var spot = byId("spot");
  var live = byId("scout-live");

  var section = "";
  var tipped = {};
  var step = -1;               /* tour stop, -1 when no tour is running */
  var target = null;           /* element the tour is pointing at */
  var heroVisible = true;
  var hideTimer = 0;
  var leaveTimer = 0;
  var tourTimer = 0;

  /* Scout answers something the visitor did: a gesture always, a remark unless
   * he was told to be quiet or is in the middle of the tour. */
  function react(text, mood) {
    if (!scout.box.classList.contains("is-on")) return;
    play(scout.fig, mood, mood === "is-down" ? 3200 : mood === "is-waving" ? 1900 : 1100);
    if (step >= 0 || muted) return;
    showBubble(text, []);
    hideLater(3400);
  }

  function showBubble(text, chips, label) {
    clearTimeout(hideTimer);
    clearTimeout(leaveTimer);
    var hadFocus = scout.bubble.contains(document.activeElement);
    scout.bubble.hidden = true;
    scout.bubble.classList.remove("is-leaving");
    actions.textContent = "";
    scout.bubble.classList.toggle("is-note", !chips.length);
    if (label) {
      var count = document.createElement("span");
      count.className = "bubble__step";
      count.textContent = label;
      actions.appendChild(count);
    }
    chips.forEach(function (chip) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "chip" + (chip.quiet ? " chip--quiet" : "");
      button.textContent = chip.label;
      button.addEventListener("click", chip.action);
      actions.appendChild(button);
    });
    scout.bubble.hidden = false;
    scout.button.setAttribute("aria-expanded", "true");
    speak(scout.bubble, scout.fig, text);
    live.textContent = text;
    if (hadFocus) scout.bubble.focus({ preventScroll: true });
  }

  function hideBubble() {
    clearTimeout(hideTimer);
    if (scout.bubble.hidden) return;
    if (scout.bubble.contains(document.activeElement)) scout.button.focus({ preventScroll: true });
    scout.bubble.classList.add("is-leaving");
    scout.button.setAttribute("aria-expanded", "false");
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(function () { scout.bubble.hidden = true; }, reduceMotion.matches ? 0 : 230);
  }

  /* A tip Scout offers by himself leaves by itself, unless it is in use. */
  function hideLater(ms) {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (scout.bubble.matches(":hover") || scout.bubble.contains(document.activeElement)) { hideLater(1500); return; }
      hideBubble();
    }, ms);
  }

  function giveTip(withTour) {
    showBubble(TIPS[section] || TIPS.decisions, withTour ? [{ label: "Take the Tour", quiet: true, action: startTour }] : []);
  }

  function updatePresence() {
    var on = step >= 0 || !heroVisible;
    if (on && !scout.box.classList.contains("is-on")) {
      placeScout();
      play(scout.fig, "is-hopping", 750);
    }
    scout.box.classList.toggle("is-on", on);
    hero.box.classList.toggle("is-away", step >= 0);   /* never two of him at once */
    if (!on) hideBubble();
    wake();
  }

  function enterSection(id) {
    if (id === section) return;
    section = id;
    all("[data-nav]").forEach(function (item) {
      if (item.getAttribute("data-nav") === id) item.setAttribute("aria-current", "true");
      else item.removeAttribute("aria-current");
    });
    if (!id || step >= 0) return;
    wake();
    if (muted || tipped[id]) { hideBubble(); return; }
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      /* Only from the edge of the sheet: from the corner he would cover it. */
      if (step >= 0 || heroVisible || section !== id || !perch()) return;
      tipped[id] = true;
      giveTip(false);
      play(scout.fig, "is-waving", 1900);
      hideLater(5000);
    }, 700);
  }

  /* The sheet edge Scout stands on, if there is room above it. */
  function perch() {
    var sheet = section && document.querySelector("#" + section + " .sheet");
    if (!sheet) return null;
    var rect = sheet.getBoundingClientRect();
    return rect.top > 145 && rect.top < window.innerHeight - 40 ? rect : null;
  }

  /* Position from layout, not from the painted box: a card that has not been
   * revealed yet is still shifted by its transform. */
  function pageTop(el) {
    var y = 0;
    for (; el; el = el.offsetParent) y += el.offsetTop;
    return y;
  }

  function goTo(index) {
    clearTimeout(tourTimer);
    tourTimer = 0;
    step = index;
    if (index === 0) resetCoin();
    byId("coin-next").disabled = index === 0;
    target = document.querySelector(TOUR[index].focus || TOUR[index].target);
    var last = index === TOUR.length - 1;
    showBubble(TOUR[index].line, [{ label: last ? "Done" : "Next", quiet: true, action: tourNext }], (index + 1) + " of " + TOUR.length);

    /* Leave room above the target for Scout, his bubble and the navigation bar. */
    var top = Math.max(290, (window.innerHeight - target.offsetHeight) / 2);
    window.scrollTo({ top: pageTop(target) - top, behavior: reduceMotion.matches ? "auto" : "smooth" });
    spot.classList.add("is-on");
    updatePresence();
  }

  function tourNext() {
    if (step === TOUR.length - 1) finishTour();
    else goTo(step + 1);
  }

  /* The visitor did what the current stop asked for. */
  function tourDone(task) {
    if (step < 0 || TOUR[step].task !== task || tourTimer) return;
    showBubble(["Yes! That\u2019s it.", "Nice pick!", "Down I go\u2026", "Done!"][step], []);
    tourTimer = setTimeout(function () { tourTimer = 0; tourNext(); }, task === "stop" ? 3300 : 2300);
  }

  function startTour() {
    spotRect = null;
    goTo(0);
    scout.bubble.focus({ preventScroll: true });
  }

  function endTour() {
    clearTimeout(tourTimer);
    tourTimer = 0;
    step = -1;
    target = null;
    byId("coin-next").disabled = false;
    spot.classList.remove("is-on");
    TOUR.forEach(function (_, i) { tipped[Object.keys(TIPS)[i]] = true; });
    updatePresence();
  }

  function finishTour() {
    endTour();
    showBubble("That\u2019s it! Now pick me up.", []);
    play(scout.fig, "is-cheering", 1100);
    hideLater(5000);
  }

  function dismiss() {
    if (step >= 0) endTour();
    else {
      muted = true;
      try { localStorage.setItem(MUTE_KEY, "1"); } catch (err) { /* storage unavailable */ }
    }
    hideBubble();
  }

  byId("scout-close").addEventListener("click", dismiss);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !scout.bubble.hidden) dismiss();
  });
  scout.button.addEventListener("click", function () {
    if (dragged) { dragged = false; return; }
    play(scout.fig, "is-hopping", 750);
    if (step >= 0) return;
    muted = false;
    try { localStorage.removeItem(MUTE_KEY); } catch (err) { /* storage unavailable */ }
    if (scout.bubble.hidden || scout.bubble.classList.contains("is-leaving")) giveTip(true);
    else hideBubble();
  });

  /* Pick him up and put him anywhere; he walks back by himself. */
  var held = null;
  var dragged = false;
  var heldCount = 0;
  scout.button.addEventListener("pointerdown", function (event) {
    if (event.button) return;
    dragged = false;
    held = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: event.clientX - pos.x, dy: event.clientY - pos.y, up: false };
    scout.button.setPointerCapture(event.pointerId);
  });
  scout.button.addEventListener("pointermove", function (event) {
    if (!held || event.pointerId !== held.id) return;
    if (!held.up) {
      if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < 7) return;
      held.up = true;
      scout.box.classList.add("is-held");
      scout.fig.classList.add("is-held");
      if (step < 0) {
        showBubble(HELD_LINES[heldCount++ % HELD_LINES.length], []);
        clearTimeout(hideTimer);
      }
    }
    held.x = event.clientX;
    held.y = event.clientY;
    wake();
  });
  function letGo() {
    if (!held) return;
    if (held.up) {
      dragged = true;
      setTimeout(function () { dragged = false; }, 50);
      scout.box.classList.remove("is-held");
      scout.fig.classList.remove("is-held");
      if (step < 0) hideLater(900);
    }
    held = null;
    wake();
  }
  scout.button.addEventListener("pointerup", letGo);
  scout.button.addEventListener("pointercancel", letGo);
  all("[data-scout-tour]").forEach(function (button) { button.addEventListener("click", startTour); });

  function heroSay(index) {
    hero.line = index % HERO_LINES.length;
    hero.bubble.hidden = true;
    void hero.bubble.offsetWidth;
    hero.bubble.hidden = false;
    speak(hero.bubble, hero.fig, HERO_LINES[hero.line]);
  }
  hero.button.addEventListener("click", function () {
    play(hero.fig, "is-hopping", 750);
    heroSay(hero.line + 1);
    live.textContent = HERO_LINES[hero.line];
  });
  /* Laid out from the start, spoken once the headline has landed. */
  hero.bubble.style.visibility = "hidden";
  hero.bubble.querySelector(".bubble__text").textContent = HERO_LINES[0];
  setTimeout(function () {
    hero.bubble.style.visibility = "";
    heroSay(0);
    play(hero.fig, "is-waving", 1900);
  }, reduceMotion.matches ? 0 : 900);

  /* ------------------------------------------------------------------ *
   * Motion loop. Every value eases toward where it should be, at the same
   * speed on any refresh rate, and the loop sleeps once nothing moves.
   * ------------------------------------------------------------------ */

  var pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  var pan = { x: 0, y: 0 };
  var pos = { x: 0, y: 0 };
  var gaze = [{ fig: hero.fig, x: 0, y: 0, flip: 1 }, { fig: scout.fig, x: 0, y: 0, flip: 1 }];
  var spotRect = null;
  var stroll = window.innerWidth;
  var lastGoal = null;
  var lastScroll = window.scrollY;
  var lastTime = 0;
  var frame = 0;
  var moving = false;

  function ease(obj, key, to, rate, dt) {
    var gap = to - obj[key];
    if (reduceMotion.matches || Math.abs(gap) < 0.002) { obj[key] = to; return; }
    obj[key] += gap * (1 - Math.exp(-rate * dt));
    moving = true;
  }

  /* Where Scout belongs right now, and what he is standing on there. */
  function scoutGoal() {
    var w = scout.box.offsetWidth;
    var h = scout.box.offsetHeight;
    var vw = document.documentElement.clientWidth;
    var goal = { x: vw - w - 24, y: window.innerHeight - h - 24, on: "corner" };
    var rect = target ? target.getBoundingClientRect() : perch();
    if (!rect) return goal;
    goal.on = target ? "tour" + step : section;
    goal.y = target ? clamp(rect.top - h - 8, 70, goal.y) : rect.top - h;
    /* On a phone he stays at the edge, or the bubble would not fit beside him. */
    if (vw < 760) return goal;
    /* His bubble opens to the left, so he keeps clear of the left side. */
    var right = clamp(rect.right - w - 24, 340, goal.x);
    if (target) { goal.x = right; return goal; }
    /* Between remarks he strolls along the edge after the pointer. */
    if (scout.bubble.hidden && Math.abs(pointer.x - w / 2 - stroll) > 130) stroll = pointer.x - w / 2;
    goal.x = clamp(stroll, Math.max(340, rect.left + rect.width / 2), right);
    return goal;
  }

  function placeScout() {
    var home = scoutGoal();
    pos.x = document.documentElement.clientWidth - scout.box.offsetWidth - 24;
    pos.y = target ? window.innerHeight - scout.box.offsetHeight - 24 : home.y;
  }

  function tick(now) {
    var dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
    lastTime = now;
    moving = false;

    /* Reads */
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var y = window.scrollY;
    var progress = clamp(y / Math.max(1, document.documentElement.scrollHeight - vh), 0, 1);
    var goal = scoutGoal();
    var rect = target ? target.getBoundingClientRect() : null;
    var heads = gaze.map(function (g) { return g.fig.getBoundingClientRect(); });
    var still = reduceMotion.matches;

    /* Photo: 145vh tall, so it has 45vh to travel over the whole page. */
    ease(pan, "y", still ? 0 : -progress * vh * 0.42, 5, dt);
    ease(pan, "x", still ? 0 : (0.5 - pointer.x / vw) * vw * 0.035, 3, dt);

    /* Scout. While he stands on something he moves with it instead of chasing it. */
    if (held && held.up) {
      ease(pos, "x", held.x - held.dx, 22, dt);
      ease(pos, "y", held.y - held.dy, 22, dt);
      var room = scout.bubble.offsetWidth;
      scout.box.style.setProperty("--bubble-x", (clamp(pos.x + scout.box.offsetWidth / 2 - room / 2, 8, vw - room - 24) - pos.x).toFixed(1) + "px");
      lastGoal = null;
    } else {
      if (lastGoal && lastGoal.on === goal.on && Math.abs(pos.y - lastGoal.y) < 12) {
        pos.y += goal.y - lastGoal.y;
        if (goal.y !== lastGoal.y) moving = true;
      }
      lastGoal = goal;
    }
    var fromX = pos.x;
    var fromY = pos.y;
    if (!(held && held.up)) {
      ease(pos, "x", goal.x, 4.5, dt);
      ease(pos, "y", goal.y, 4.5, dt);
    }
    var speed = Math.hypot(pos.x - fromX, pos.y - fromY) / dt;
    var walking = !still && speed > 45;

    /* Spotlight: travels with the page, then eases to the next target. */
    if (rect) {
      if (!spotRect) spotRect = { x: rect.left - 40, y: rect.top - 40, w: rect.width + 80, h: rect.height + 80 };
      spotRect.y -= y - lastScroll;
      ease(spotRect, "x", rect.left - 8, 6, dt);
      ease(spotRect, "y", rect.top - 8, 6, dt);
      ease(spotRect, "w", rect.width + 16, 6, dt);
      ease(spotRect, "h", rect.height + 16, 6, dt);
    }
    lastScroll = y;

    gaze.forEach(function (g, i) {
      var head = heads[i];
      var gx = clamp((pointer.x - head.left - head.width / 2) / 320, -1, 1);
      var gy = clamp((pointer.y - head.top - head.height * 0.3) / 320, -1, 1);
      if (i === 1 && walking) gx = Math.sign(goal.x - pos.x);
      else if (i === 1 && rect) { gx = -0.8; gy = 0.8; }
      ease(g, "x", still ? 0 : gx, 9, dt);
      ease(g, "y", still ? 0 : gy, 9, dt);
    });

    /* Writes */
    nav.classList.toggle("is-stuck", y > 24);
    var shift = "translate3d(" + pan.x.toFixed(2) + "px," + pan.y.toFixed(2) + "px,0)";
    photos.forEach(function (photo) { photo.style.transform = shift; });
    scout.box.style.transform = "translate3d(" + pos.x.toFixed(2) + "px," + pos.y.toFixed(2) + "px,0)";
    scout.fig.classList.toggle("is-walking", walking);
    if (spotRect) {
      spot.style.transform = "translate3d(" + spotRect.x.toFixed(2) + "px," + spotRect.y.toFixed(2) + "px,0)";
      spot.style.width = spotRect.w.toFixed(2) + "px";
      spot.style.height = spotRect.h.toFixed(2) + "px";
    }
    gaze.forEach(function (g) {
      g.fig.style.setProperty("--gx", g.x.toFixed(3));
      /* Which way he leans when he moves. */
      if (Math.abs(g.x) > 0.22) g.flip = g.x < 0 ? 1 : -1;
      g.fig.style.setProperty("--flip", g.flip);
      g.fig.style.setProperty("--gy", g.y.toFixed(3));
    });

    /* The tour target can still be settling from its own reveal, so keep watching it. */
    if (moving || target) frame = requestAnimationFrame(tick);
    else { frame = 0; lastTime = 0; }
  }

  function wake() { if (!frame) frame = requestAnimationFrame(tick); }

  window.addEventListener("scroll", wake, { passive: true });
  window.addEventListener("resize", wake, { passive: true });
  window.addEventListener("pointermove", function (event) {
    if (event.pointerType === "touch") return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    wake();
  }, { passive: true });
  reduceMotion.addEventListener("change", wake);
  /* A sheet that has just finished sliding in may have moved under Scout. */
  document.addEventListener("transitionend", function (event) {
    if (event.target.classList.contains("sheet")) wake();
  });
  placeScout();
  wake();

  /* ------------------------------------------------------------------ *
   * Which section is in the middle of the window, and is the hero gone
   * ------------------------------------------------------------------ */

  new IntersectionObserver(function (entries) {
    heroVisible = entries[entries.length - 1].isIntersecting;
    updatePresence();
  }).observe(hero.box);

  var spy = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) enterSection(entry.target.id === "hero" ? "" : entry.target.id);
    });
  }, { rootMargin: "-50% 0px -49% 0px" });
  all("#hero, .band").forEach(function (el) { spy.observe(el); });
})();
