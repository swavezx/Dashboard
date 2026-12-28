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
   * Scroll reveals and the decision log run
   * ------------------------------------------------------------------ */

  var reveals = all(".reveal");
  var log = byId("decision-log");
  all(".gate", log).forEach(function (row, i) { row.style.setProperty("--i", i); });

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
  onceVisible(reveals, "is-in", { rootMargin: "0px 0px -10% 0px" });
  onceVisible([log], "is-run", { threshold: 0.45 });

  /* ------------------------------------------------------------------ *
   * Strategy control
   * ------------------------------------------------------------------ */

  var STRATEGIES = {
    sniper: {
      lead: "Buys in the first blocks of a new pair. The fastest of the three and the least forgiving.",
      params: [["Max pair age at entry", "8 s"], ["Position size", "0.25 SOL"], ["Max slippage", "1.5 %"], ["Take-profit", "2.5 \u00d7"]]
    },
    momentum: {
      lead: "Waits for a pair to hold volume, then enters on confirmation. Later fills, fewer rugs.",
      params: [["Min pair age at entry", "3 min"], ["Volume floor", "$40,000"], ["Position size", "0.5 SOL"], ["Take-profit", "1.8 \u00d7"]]
    },
    exit: {
      lead: "Opens nothing. Puts a stop and a time limit on positions you bought by hand.",
      params: [["Trailing stop", "22 %"], ["Hard stop", "\u221235 %"], ["Time limit", "45 min"], ["New entries", "Off"]]
    }
  };

  var strategySwitch = byId("strategy-switch");
  var strategySwap = byId("strategy-swap");
  var strategyRows = all(".list-row", strategySwap);
  var swapTimer = 0;
  strategyRows.forEach(function (row, i) { row.style.setProperty("--i", i + 1); });

  function renderStrategy(key) {
    var data = STRATEGIES[key];
    strategySwap.classList.remove("is-new");
    strategySwap.classList.add("is-out");
    clearTimeout(swapTimer);
    swapTimer = setTimeout(function () {
      byId("strategy-lead").textContent = data.lead;
      strategyRows.forEach(function (row, i) {
        row.children[0].textContent = data.params[i][0];
        row.children[1].textContent = data.params[i][1];
      });
      strategySwap.classList.remove("is-out");
      strategySwap.classList.add("is-new");
    }, reduceMotion.matches ? 0 : 180);
  }

  all("button", strategySwitch).forEach(function (button, index, buttons) {
    button.addEventListener("click", function () {
      if (button.getAttribute("aria-pressed") === "true") return;
      buttons.forEach(function (other) { other.setAttribute("aria-pressed", String(other === button)); });
      strategySwitch.style.setProperty("--at", index);
      renderStrategy(button.getAttribute("data-strategy"));
    });
  });

  /* ------------------------------------------------------------------ *
   * Switches and the stop button
   * ------------------------------------------------------------------ */

  all(".switch").forEach(function (sw) {
    sw.addEventListener("click", function () {
      sw.setAttribute("aria-checked", String(sw.getAttribute("aria-checked") !== "true"));
    });
  });
  byId("kill-btn").addEventListener("click", function () {
    byId("kill-status").textContent = "Demo page: no bots are connected, so there is nothing to stop.";
  });

  /* ------------------------------------------------------------------ *
   * Scout: what he says
   * ------------------------------------------------------------------ */

  var HERO_LINES = [
    "Hi, I\u2019m Scout! Take the tour and I\u2019ll walk you through.",
    "Four stops, about a minute. I do the walking.",
    "Every line I say is written into this page. No live model in here."
  ];

  var TOUR = [
    { target: "#decision-log", line: "One pair, five checks. Four passed, but one wallet holds 41%, so no order went out." },
    { target: "#strategy-panel", line: "Pick a strategy here. Switch between them and the values change with it." },
    { target: "#safety-checks", line: "Leave the sell simulation on. It is the check that catches most honeypots." },
    { target: "#plan-pro", line: "Pro gets you a private node. On a public one you queue behind everyone else." }
  ];

  var TIPS = {
    decisions: "Read this like a checklist. Any single line can end the trade.",
    strategy: "Set the take-profit first. It tells you how much you can put in.",
    safety: "Start with a low daily loss limit. You can always raise it later.",
    pricing: "Try Free for a week first. The skips show you if your gates work."
  };

  var MUTE_KEY = "slipstream.scout.muted";
  var muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (err) { /* storage unavailable */ }

  /* ------------------------------------------------------------------ *
   * Scout: bubbles, tips and the tour
   * ------------------------------------------------------------------ */

  var nav = byId("nav");
  var photo = document.querySelector(".bg__photo");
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

  function showBubble(text, chips, label) {
    clearTimeout(hideTimer);
    clearTimeout(leaveTimer);
    var hadFocus = scout.bubble.contains(document.activeElement);
    scout.bubble.hidden = true;
    scout.bubble.classList.remove("is-leaving");
    actions.textContent = "";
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

  function giveTip() {
    showBubble(TIPS[section] || TIPS.decisions, [{ label: "Take the Tour", quiet: true, action: startTour }]);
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
    /* On a narrow window the bubble would cover the text, so he waits to be asked. */
    if (muted || tipped[id] || window.innerWidth < 900) { hideBubble(); return; }
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (step >= 0 || heroVisible || section !== id) return;
      tipped[id] = true;
      giveTip();
      hideLater(6500);
    }, 900);
  }

  /* Position from layout, not from the painted box: a card that has not been
   * revealed yet is still shifted by its transform. */
  function pageTop(el) {
    var y = 0;
    for (; el; el = el.offsetParent) y += el.offsetTop;
    return y;
  }

  function goTo(index) {
    step = index;
    target = document.querySelector(TOUR[index].target);
    var last = index === TOUR.length - 1;
    showBubble(TOUR[index].line, [{ label: last ? "Done" : "Next", action: last ? finishTour : function () { goTo(index + 1); } }], (index + 1) + " of " + TOUR.length);

    /* Leave room above the target for Scout, his bubble and the navigation bar. */
    var top = Math.max(290, (window.innerHeight - target.offsetHeight) / 2);
    window.scrollTo({ top: pageTop(target) - top, behavior: reduceMotion.matches ? "auto" : "smooth" });
    spot.classList.add("is-on");
    updatePresence();
  }

  function startTour() {
    spotRect = null;
    goTo(0);
    scout.bubble.focus({ preventScroll: true });
  }

  function endTour() {
    step = -1;
    target = null;
    spot.classList.remove("is-on");
    TOUR.forEach(function (_, i) { tipped[Object.keys(TIPS)[i]] = true; });
    updatePresence();
  }

  function finishTour() {
    endTour();
    showBubble("That\u2019s everything! Tap me any time you want a tip.", []);
    play(scout.fig, "is-waving", 1900);
    hideLater(6000);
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
    play(scout.fig, "is-hopping", 750);
    if (step >= 0) return;
    if (scout.bubble.hidden || scout.bubble.classList.contains("is-leaving")) giveTip();
    else hideBubble();
  });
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
  var gaze = [{ fig: hero.fig, x: 0, y: 0 }, { fig: scout.fig, x: 0, y: 0 }];
  var spotRect = null;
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

  function scoutGoal() {
    var w = scout.box.offsetWidth;
    var h = scout.box.offsetHeight;
    var goal = { x: document.documentElement.clientWidth - w - 24, y: window.innerHeight - h - 24 };
    if (target) {
      var rect = target.getBoundingClientRect();
      /* On a phone he stays at the edge, or the bubble would not fit beside him. */
      if (window.innerWidth >= 560) goal.x = clamp(rect.right - w - 20, 16, goal.x);
      goal.y = clamp(rect.top - h - 8, 70, goal.y);
    }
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

    /* Scout */
    var fromX = pos.x;
    var fromY = pos.y;
    ease(pos, "x", goal.x, 4.5, dt);
    ease(pos, "y", goal.y, 4.5, dt);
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
    photo.style.transform = "translate3d(" + pan.x.toFixed(2) + "px," + pan.y.toFixed(2) + "px,0)";
    scout.box.style.transform = "translate3d(" + pos.x.toFixed(2) + "px," + pos.y.toFixed(2) + "px,0)";
    scout.fig.classList.toggle("is-walking", walking);
    scout.fig.style.setProperty("--lean", clamp((goal.x - pos.x) / 80, -1, 1).toFixed(2));
    if (spotRect) {
      spot.style.transform = "translate3d(" + spotRect.x.toFixed(2) + "px," + spotRect.y.toFixed(2) + "px,0)";
      spot.style.width = spotRect.w.toFixed(2) + "px";
      spot.style.height = spotRect.h.toFixed(2) + "px";
    }
    gaze.forEach(function (g) {
      g.fig.style.setProperty("--gx", g.x.toFixed(3));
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
