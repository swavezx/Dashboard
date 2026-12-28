/* Slipstream landing page. No dependencies, no network calls. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var hasIO = "IntersectionObserver" in window;

  /* ------------------------------------------------------------------ *
   * The figure: one mascot, three instances. Everything it does is a
   * class on the <svg>; the keyframes live in the stylesheet.
   * ------------------------------------------------------------------ */

  var figures = {
    hero: document.getElementById("fig-hero"),
    chip: document.getElementById("fig-chip")
  };
  var walkTimer = 0;
  var lookTimer = 0;

  function figState(which, cls, on) {
    var el = figures[which];
    if (el) el.classList.toggle(cls, !!on);
  }

  function figWalk(which, ms) {
    if (reduceMotion.matches) return;
    clearTimeout(walkTimer);
    figState(which, "is-walking", true);
    walkTimer = setTimeout(function () { figState(which, "is-walking", false); }, ms || 820);
  }

  function figLook(which, side) {
    clearTimeout(lookTimer);
    figState(which, "is-looking-left", side === "left");
    figState(which, "is-looking-right", side === "right");
    lookTimer = setTimeout(function () {
      figState(which, "is-looking-left", false);
      figState(which, "is-looking-right", false);
    }, 1800);
  }

  /* ------------------------------------------------------------------ *
   * Navigation bar: glass once the page moves, current section tracked.
   * ------------------------------------------------------------------ */

  var nav = document.getElementById("nav");
  var navItems = Array.prototype.slice.call(document.querySelectorAll("[data-nav]"));
  var SECTIONS = ["decisions", "strategy", "safety", "pricing"];
  var currentSection = "decisions";

  var bgLayers = Array.prototype.slice.call(document.querySelectorAll("[data-speed]")).map(function (el) {
    return { el: el, speed: parseFloat(el.getAttribute("data-speed")) || 0 };
  });
  var parallaxOn = bgLayers.length > 0 && !reduceMotion.matches;
  var frame = 0;

  function paint() {
    frame = 0;
    var y = window.scrollY || window.pageYOffset || 0;
    if (nav) nav.classList.toggle("is-stuck", y > 8);
    if (!parallaxOn) return;
    for (var i = 0; i < bgLayers.length; i++) {
      bgLayers[i].el.style.transform = "translate3d(0," + (-y * bgLayers[i].speed).toFixed(2) + "px,0)";
    }
  }

  function onScroll() {
    if (frame) return;
    frame = window.requestAnimationFrame(paint);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  reduceMotion.addEventListener("change", function () {
    parallaxOn = bgLayers.length > 0 && !reduceMotion.matches;
    if (!parallaxOn) bgLayers.forEach(function (l) { l.el.style.transform = ""; });
    onScroll();
  });
  paint();

  function markCurrent(id) {
    currentSection = id;
    navItems.forEach(function (item) {
      if (item.getAttribute("data-nav") === id) {
        item.setAttribute("aria-current", "true");
      } else {
        item.removeAttribute("aria-current");
      }
    });
  }

  if (hasIO) {
    var ratios = Object.create(null);
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        ratios[entry.target.id] = entry.isIntersecting ? entry.intersectionRatio : 0;
      });
      var best = currentSection;
      var bestRatio = -1;
      SECTIONS.forEach(function (id) {
        var ratio = ratios[id] || 0;
        if (ratio > bestRatio) { bestRatio = ratio; best = id; }
      });
      if (bestRatio > 0 && best !== currentSection) markCurrent(best);
    }, { threshold: [0, 0.2, 0.5, 0.85, 1] });

    SECTIONS.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) spy.observe(el);
    });
  }

  /* ------------------------------------------------------------------ *
   * Scroll reveal, staggered inside each band.
   * ------------------------------------------------------------------ */

  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));

  if (!hasIO || reduceMotion.matches) {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  } else {
    var groups = Object.create(null);
    reveals.forEach(function (el) {
      var band = el.closest(".band");
      var key = band && band.id ? band.id : "hero";
      groups[key] = groups[key] || [];
      el.style.setProperty("--reveal-delay", Math.min(groups[key].length, 5) * 70 + "ms");
      groups[key].push(el);
    });

    var revealer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        revealer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });

    reveals.forEach(function (el) { revealer.observe(el); });

    /* If the observer never reports (an old engine, a blocked frame loop), nothing
     * above the fold would ever appear. Show those directly after a short grace. */
    setTimeout(function () {
      reveals.forEach(function (el) {
        if (el.classList.contains("is-in")) return;
        if (el.getBoundingClientRect().top < window.innerHeight) {
          el.classList.add("is-in");
          revealer.unobserve(el);
        }
      });
    }, 1200);
  }

  /* ------------------------------------------------------------------ *
   * Strategy segmented control
   * ------------------------------------------------------------------ */

  var STRATEGIES = {
    sniper: {
      lead: "Buys inside the first blocks of a new pair, the moment every gate passes. The fastest of the three and the least forgiving.",
      params: [
        ["Max pair age at entry", "8 s"],
        ["Position size", "0.25 SOL"],
        ["Max slippage", "1.5 %"],
        ["Take-profit", "2.5 \u00d7"]
      ]
    },
    momentum: {
      lead: "Waits for a pair to hold volume through the first minutes, then enters on confirmation. Later fills, fewer rugs.",
      params: [
        ["Min pair age at entry", "3 min"],
        ["Volume floor", "$40,000"],
        ["Position size", "0.5 SOL"],
        ["Take-profit", "1.8 \u00d7"]
      ]
    },
    exit: {
      lead: "Opens nothing. Manages what you already hold, so a position you bought by hand still gets a stop and a time limit.",
      params: [
        ["Trailing stop", "22 %"],
        ["Hard stop", "\u221235 %"],
        ["Time limit", "45 min"],
        ["New entries", "off"]
      ]
    }
  };

  var strategySwitch = document.getElementById("strategy-switch");
  var strategyLead = document.getElementById("strategy-lead");
  var strategyParams = document.getElementById("strategy-params");

  function renderStrategy(key) {
    var data = STRATEGIES[key];
    if (!data || !strategyLead || !strategyParams) return;
    strategyLead.textContent = data.lead;
    strategyParams.textContent = "";
    data.params.forEach(function (pair) {
      var row = document.createElement("li");
      row.className = "list-row";
      var label = document.createElement("span");
      label.className = "list-row__text";
      label.textContent = pair[0];
      var value = document.createElement("span");
      value.className = "list-row__value";
      value.textContent = pair[1];
      row.appendChild(label);
      row.appendChild(value);
      strategyParams.appendChild(row);
    });
  }

  if (strategySwitch) {
    strategySwitch.addEventListener("click", function (event) {
      if (!(event.target instanceof Element)) return;
      var button = event.target.closest("button[data-strategy]");
      if (!button) return;
      Array.prototype.forEach.call(strategySwitch.querySelectorAll("button"), function (other) {
        other.setAttribute("aria-pressed", String(other === button));
      });
      renderStrategy(button.getAttribute("data-strategy"));
    });
  }

  /* ------------------------------------------------------------------ *
   * Switches and the stop button
   * ------------------------------------------------------------------ */

  document.addEventListener("click", function (event) {
    if (!(event.target instanceof Element)) return;
    var sw = event.target.closest(".switch");
    if (!sw) return;
    sw.setAttribute("aria-checked", sw.getAttribute("aria-checked") === "true" ? "false" : "true");
  });

  var killBtn = document.getElementById("kill-btn");
  var killStatus = document.getElementById("kill-status");
  if (killBtn && killStatus) {
    killBtn.addEventListener("click", function () {
      killStatus.textContent = "Demo page \u2014 no bots are connected, so there is nothing to stop.";
    });
  }

  /* ------------------------------------------------------------------ *
   * Scout
   * ------------------------------------------------------------------ */

  var scout = document.getElementById("scout");
  var panel = document.getElementById("scout-panel");
  var toggle = document.getElementById("scout-toggle");
  var closeBtn = document.getElementById("scout-close");
  var logEl = document.getElementById("scout-log");
  var chipsEl = document.getElementById("scout-chips");
  var liveEl = document.getElementById("scout-live");
  var heroStage = document.getElementById("hero-stage");

  if (!scout || !panel || !toggle || !logEl || !chipsEl || !liveEl) return;

  var SEEN_KEY = "slipstream.scout.seen";

  var TOUR = [
    {
      target: "#decision-log",
      line: "Start here. One pair, five checks, and the answer it came to.",
      detail: "Four gates passed. The fifth, one wallet holding 41% of supply, did not. No order went out."
    },
    {
      target: "#strategy-switch",
      line: "Three strategies, one per bot. Sniper takes the first blocks, Momentum waits for volume, Exit only manages what you hold.",
      detail: "Switch between them and the parameter list underneath changes with it."
    },
    {
      target: "#safety-checks",
      line: "Safety sits above the strategy. A strategy can tighten these, never loosen them.",
      detail: "Leave the sell simulation on. It is the one check that catches most honeypots."
    },
    {
      target: "#plan-pro",
      line: "The paid tiers buy you a private node. On a public RPC you are queued behind everyone else.",
      detail: "On a four-second-old pair, queue position is the whole game."
    }
  ];

  var TIPS = {
    decisions: "Read the decision log as a checklist, not a result. Every line is a gate you set, and any one of them can end the trade.",
    strategy: "Set the take-profit before the position size. Deciding where you get out tells you how much you can put in.",
    safety: "The daily loss limit is the one cap worth setting low on day one. You can raise it later; a bad afternoon cannot lower it for you.",
    pricing: "Start on Free with the 0.5 SOL cap for a week. If the gates are doing their job you will see it in the skips, not in the fills."
  };

  var LABELS = {
    decisions: "Decisions",
    strategy: "Strategy",
    safety: "Safety",
    pricing: "Pricing"
  };

  /* --- message queue: one line at a time, always finishable ---------- */

  var queue = [];
  var active = null;
  var started = false;
  var tourStep = -1;

  function newLine(text, variant) {
    var line = document.createElement("p");
    line.className = "scout__line" + (variant === "note" ? " scout__line--note" : "");

    var caret = document.createElement("span");
    caret.className = "caret";
    caret.setAttribute("aria-hidden", "true");
    caret.textContent = variant === "note" ? "\u00b7" : "\u203a";

    var body = document.createElement("span");
    line.appendChild(caret);
    line.appendChild(body);
    logEl.appendChild(line);
    return { line: line, body: body };
  }

  function settle(item) {
    if (item.cursor && item.cursor.parentNode) item.cursor.parentNode.removeChild(item.cursor);
    item.body.textContent = item.text;
    liveEl.textContent = item.text;
    logEl.scrollTop = logEl.scrollHeight;
  }

  function pump() {
    if (active || !queue.length) return;

    var entry = queue.shift();
    if (typeof entry === "function") { entry(); pump(); return; }

    var parts = newLine(entry.text, entry.variant);
    var item = { body: parts.body, text: entry.text, cursor: null, timer: 0 };

    if (reduceMotion.matches) { settle(item); pump(); return; }

    item.cursor = document.createElement("span");
    item.cursor.className = "scout__cursor";
    item.cursor.setAttribute("aria-hidden", "true");
    parts.line.appendChild(item.cursor);

    active = item;
    scout.classList.add("is-typing");
    figState("chip", "is-talking", true);

    var index = 0;
    var step = function () {
      index = Math.min(index + 2, item.text.length);
      item.body.textContent = item.text.slice(0, index);
      logEl.scrollTop = logEl.scrollHeight;
      if (index < item.text.length) { item.timer = setTimeout(step, 14); return; }
      active = null;
      scout.classList.remove("is-typing");
      settle(item);
      if (!queue.length) figState("chip", "is-talking", false);
      pump();
    };
    step();
  }

  function flush() {
    if (active) {
      clearTimeout(active.timer);
      var item = active;
      active = null;
      scout.classList.remove("is-typing");
      settle(item);
    }
    while (queue.length) {
      var entry = queue.shift();
      if (typeof entry === "function") {
        entry();
      } else {
        settle({ body: newLine(entry.text, entry.variant).body, text: entry.text, cursor: null, timer: 0 });
      }
    }
    figState("chip", "is-talking", false);
  }

  function say(text, variant) { queue.push({ text: text, variant: variant || null }); pump(); }
  function then(fn) { queue.push(fn); pump(); }

  logEl.addEventListener("click", flush);

  /* --- coach mark ---------------------------------------------------- */

  var spotlitEl = null;
  var spotlightTimer = 0;

  function clearSpotlight() {
    clearTimeout(spotlightTimer);
    if (spotlitEl) spotlitEl.classList.remove("is-spotlit");
    spotlitEl = null;
  }

  function spotlight(selector) {
    clearSpotlight();
    var target = document.querySelector(selector);
    if (!target) return;
    spotlitEl = target;
    target.classList.add("is-spotlit");
    var box = target.getBoundingClientRect();
    figLook("chip", box.left + box.width / 2 < window.innerWidth / 2 ? "left" : "right");
    figWalk("chip");
    target.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "center" });
    spotlightTimer = setTimeout(clearSpotlight, 4800);
  }

  /* --- chips ---------------------------------------------------------- */

  function setChips(chips) {
    chipsEl.textContent = "";
    chips.forEach(function (chip) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "chip" + (chip.quiet ? " chip--quiet" : "");
      button.textContent = chip.label;
      button.addEventListener("click", chip.action);
      chipsEl.appendChild(button);
    });
  }

  function idleChips() {
    setChips([
      { label: tourStep >= TOUR.length ? "Run the Tour Again" : "Take the Tour", action: startTour },
      { label: "Tip for " + (LABELS[currentSection] || "This Page"), action: giveTip },
      { label: "Hide", quiet: true, action: close }
    ]);
  }

  function tourChips() {
    var last = tourStep >= TOUR.length - 1;
    setChips([
      { label: last ? "Finish" : "Next", action: last ? endTour : nextStep },
      { label: "Skip the Tour", quiet: true, action: endTour }
    ]);
  }

  function giveTip() {
    flush();
    say(TIPS[currentSection] || TIPS.decisions, "note");
    then(idleChips);
  }

  function nextStep() {
    flush();
    tourStep += 1;
    if (tourStep >= TOUR.length) { endTour(); return; }
    var step = TOUR[tourStep];
    spotlight(step.target);
    say(step.line);
    say(step.detail, "note");
    then(tourChips);
    tourChips();
  }

  function startTour() {
    openPanel();
    flush();
    tourStep = -1;
    nextStep();
  }

  function endTour() {
    flush();
    clearSpotlight();
    tourStep = TOUR.length;
    say("That is the whole page. Scroll where you like, I keep a tip ready for whichever section you land on.", "note");
    then(idleChips);
  }

  function greet() {
    if (started) return;
    started = true;
    say("Scout here. I walk you through this page and hand you a tip per section.");
    say("I am a scripted guide, not a live model: every line I say is written into this page.", "note");
    then(idleChips);
    idleChips();
  }

  /* --- open and close -------------------------------------------------- */

  var heroVisible = true;

  var badge = document.getElementById("scout-badge");

  function showToggle(on) {
    toggle.hidden = !on && panel.hidden;
  }

  function reveal(moveFocus) {
    panel.hidden = false;
    showToggle(!heroVisible);
    toggle.setAttribute("aria-expanded", "true");
    if (badge && badge.parentNode) { badge.parentNode.removeChild(badge); badge = null; }
    if (moveFocus) {
      panel.setAttribute("tabindex", "-1");
      panel.focus();
    }
    figWalk("chip", 900);
    greet();
  }

  function openPanel() { if (panel.hidden) reveal(true); }

  function close() {
    flush();
    clearSpotlight();
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    showToggle(!heroVisible);
    if (!toggle.hidden) toggle.focus();
    try { localStorage.setItem(SEEN_KEY, "1"); } catch (err) { /* storage unavailable */ }
  }

  toggle.addEventListener("click", function () {
    if (panel.hidden) { openPanel(); } else { close(); }
  });
  if (closeBtn) closeBtn.addEventListener("click", close);

  panel.addEventListener("keydown", function (event) {
    if (event.key === "Escape") { event.preventDefault(); close(); }
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-scout-tour]"), function (button) {
    button.addEventListener("click", function (event) {
      event.preventDefault();
      startTour();
    });
  });

  /* The mascot is never on screen twice: the corner copy arrives only once
   * the hero copy has scrolled away (branding.md > Best practices). */
  if (hasIO && heroStage) {
    new IntersectionObserver(function (entries) {
      heroVisible = entries[0].isIntersecting;
      showToggle(!heroVisible);
      if (heroVisible) figWalk("hero", 700);
    }, { threshold: 0 }).observe(heroStage);
  } else {
    heroVisible = false;
    showToggle(true);
  }

  /* Scout greets by itself only where there is room beside the content.
   * On a compact layout the panel would cover the page, so it waits to be asked
   * (popovers.md > Best practices: avoid displaying popovers in compact views). */
  var seen = false;
  try { seen = localStorage.getItem(SEEN_KEY) === "1"; } catch (err) { seen = false; }
  if (!seen && window.matchMedia("(min-width: 900px)").matches) {
    setTimeout(function () {
      if (panel.hidden && !heroVisible) reveal(false);
    }, 900);
  }
})();
