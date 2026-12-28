/* Slipstream dashboard: wallet, share slider, session, live graph. No dependencies. */
(function () {
  "use strict";

  var RPC_URL = "https://solana-rpc.publicnode.com";
  var DEMO_BALANCE = 10;
  var MIN_STAKE = 0.001;
  var LAMPORTS = 1e9;
  var MAX_POINTS = 2400;
  var AUTO_KEY = "slipstream.wallet.auto";

  var feed = window.SlipstreamFeed;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function byId(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }
  function sol(v, digits) { return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }); }
  function signed(v, digits) {
    var text = sol(Math.abs(v), digits);
    if (!Number(text.replace(/,/g, ""))) return text;
    return (v < 0 ? "\u2212" : "+") + text;
  }
  function clock(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600);
    var m = Math.floor(s / 60) % 60;
    var tail = (s % 60 < 10 ? "0" : "") + s % 60;
    return h ? h + ":" + (m < 10 ? "0" : "") + m + ":" + tail : m + ":" + tail;
  }
  function remember(on) {
    try { if (on) localStorage.setItem(AUTO_KEY, "1"); else localStorage.removeItem(AUTO_KEY); } catch (e) { /* storage blocked */ }
  }
  function remembered() {
    try { return localStorage.getItem(AUTO_KEY) === "1"; } catch (e) { return false; }
  }

  /* One message line under the header. Actions: [{ label, run }] or [{ label, href }]. */
  function note(text, actions) {
    byId("note").hidden = !text;
    byId("note-text").textContent = text || "";
    var box = byId("note-actions");
    box.textContent = "";
    (actions || []).forEach(function (action, i) {
      var el = document.createElement(action.href ? "a" : "button");
      el.className = "btn btn--small " + (i ? "btn--tinted" : "btn--prominent");
      el.textContent = action.label;
      if (action.href) { el.href = action.href; el.target = "_blank"; el.rel = "noopener"; }
      else { el.type = "button"; el.addEventListener("click", action.run); }
      box.appendChild(el);
    });
  }

  /* ------------------------------------------------------------------ *
   * Wallet. Only the public address is requested, never a signature.
   * ------------------------------------------------------------------ */

  var wallet = { address: null, balance: null, demo: false };
  var walletBtn = byId("wallet-btn");
  var provider = null;
  var balanceRequest = 0;

  function connected() { return wallet.demo || !!wallet.address; }

  function findProvider() {
    var phantom = window.phantom && window.phantom.solana;
    return phantom && phantom.isPhantom ? phantom : null;
  }

  function paintWallet() {
    var on = connected();
    byId("wallet-id").hidden = !on;
    byId("wallet-id").textContent = wallet.demo ? "Demo Wallet" : on ? wallet.address.slice(0, 4) + "\u2026" + wallet.address.slice(-4) : "";
    walletBtn.textContent = on ? "Disconnect" : "Connect Wallet";
    walletBtn.classList.toggle("btn--prominent", !on);
    walletBtn.classList.toggle("btn--tinted", on);
    paintShare();
  }

  function readBalance() {
    var request = ++balanceRequest;
    var abort = new AbortController();
    var timeout = setTimeout(function () { abort.abort(); }, 10000);
    fetch(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [wallet.address] }),
      signal: abort.signal
    }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    }).then(function (body) {
      if (!body.result || typeof body.result.value !== "number") throw new Error("No balance in the answer");
      if (request !== balanceRequest) return;
      wallet.balance = body.result.value / LAMPORTS;
      note("");
      paintShare();
    }).catch(function () {
      if (request !== balanceRequest) return;
      note("Your balance could not be loaded.", [{ label: "Try Again", run: function () { note(""); readBalance(); } }]);
    }).then(function () { clearTimeout(timeout); });
  }

  function useAddress(publicKey) {
    var address = publicKey.toString();
    if (address === wallet.address) return;
    if (session) stopBot();
    wallet = { address: address, balance: null, demo: false };
    note("");
    remember(true);
    paintWallet();
    readBalance();
  }

  function forgetWallet() {
    if (!connected()) return;
    if (session) stopBot();
    balanceRequest++;
    wallet = { address: null, balance: null, demo: false };
    note("");
    remember(false);
    paintWallet();
  }

  function useDemoWallet() {
    note("");
    wallet = { address: null, balance: DEMO_BALANCE, demo: true };
    paintWallet();
  }

  function attach(found) {
    if (provider === found) return;
    provider = found;
    if (!provider.on) return;
    provider.on("disconnect", forgetWallet);
    /* Without a key the new account has not approved this page yet. */
    provider.on("accountChanged", function (publicKey) {
      if (publicKey) useAddress(publicKey);
      else forgetWallet();
    });
  }

  function connectWallet() {
    var found = findProvider();
    if (!found) {
      note("Phantom was not found in this browser.", [
        { label: "Get Phantom", href: "https://phantom.com/" },
        { label: "Use Demo Wallet", run: useDemoWallet }
      ]);
      return;
    }
    attach(found);
    walletBtn.disabled = true;
    setText(walletBtn, "Connecting\u2026");
    found.connect().then(function (answer) {
      useAddress(answer.publicKey);
    }).catch(function (error) {
      note(error && error.code === 4001 ? "The request was declined in Phantom." : "Phantom did not connect. Unlock it and try again.");
    }).then(function () {
      walletBtn.disabled = false;
      paintWallet();
    });
  }

  walletBtn.addEventListener("click", function () {
    if (!connected()) { connectWallet(); return; }
    var real = !wallet.demo && provider;
    forgetWallet();
    if (real) Promise.resolve(provider.disconnect()).catch(function () { /* already gone */ });
  });

  /* ------------------------------------------------------------------ *
   * Share slider. The input holds the value; Scout rides the thumb and is
   * animated after the twelve Disney principles:
   *   anticipation            crouches and pulls back before a jump
   *   squash and stretch      board and body deform, volume stays the same
   *   arcs                    jumps follow a curve, not a line
   *   slow in, slow out       eased jumps, sprung drags
   *   follow through, overlap body leans late, the number later still
   *   timing                  longer jumps take longer, a bigger share is heavier
   *   exaggeration            the number grows with the share
   *   secondary action        arms balance, mouth opens past half
   *   straight ahead / poses  dragging is simulated, the four stops are poses
   *   staging, solidity, appeal: one moving thing, a shadow that stays on the
   *   ground, and Scout himself
   * ------------------------------------------------------------------ */

  var surf = byId("surf");
  var shareInput = byId("share");
  var surfBody = byId("surf-body");
  var surfFig = surfBody.querySelector(".fig");
  var BOARD = 56;
  var width = 0;
  var pressed = false;
  var jump = null;
  var ride = { x: 0, v: 0 };
  var lean = { x: 0, v: 0 };
  var sway = { x: 0, v: 0 };
  var stretch = { x: 0, v: 0 };
  var rideFrame = 0;
  var rideLast = 0;

  function percent() { return Number(shareInput.value); }
  function shareAt() { return (percent() - 1) / 99; }
  function goalX() { return shareAt() * width; }
  function stake() { return wallet.balance === null ? null : wallet.balance * percent() / 100; }

  function spring(s, to, stiffness, damping, dt) {
    s.v += (stiffness * (to - s.x) - damping * s.v) * dt;
    s.x += s.v * dt;
  }

  function placeRider(y) {
    var sx = 1 + stretch.x;
    var number = 1 + shareAt() * 0.18;
    byId("surf-rider").style.transform = "translateX(" + ride.x.toFixed(2) + "px)";
    byId("surf-lift").style.transform = "translateY(" + y.toFixed(2) + "px)";
    byId("surf-board").style.transform = "scale(" + sx.toFixed(4) + "," + (1 / sx).toFixed(4) + ")";
    surfBody.style.transform = "translateY(" + (28 * (1 - 1 / sx)).toFixed(2) + "px) rotate(" + lean.x.toFixed(2) + "deg) scale(" + (1 + stretch.x * 0.4).toFixed(4) + "," + (1 / (1 + stretch.x * 0.4)).toFixed(4) + ")";
    byId("surf-bubble").style.transform = "rotate(" + sway.x.toFixed(2) + "deg) scale(" + number.toFixed(3) + ")";
    byId("surf-shadow").style.transform = "scale(" + (1 + y / 160).toFixed(3) + ")";
    byId("surf-fill").style.transform = "scaleX(" + ((BOARD / 2 + ride.x) / (width + BOARD)).toFixed(5) + ")";
  }

  function rideStep(dt) {
    var y = 0;
    var before = ride.x;
    if (jump) {
      jump.t += dt;
      var windup = 0.09;
      var p = clamp((jump.t - windup) / jump.time, 0, 1);
      var goal = goalX();
      var side = goal < jump.from ? -1 : 1;
      if (jump.t < windup) {
        ride.x = clamp(jump.from - side * 7 * Math.sin(jump.t / windup * Math.PI / 2), 0, width);
        stretch.x += (0.22 - stretch.x) * Math.min(1, dt * 40);
        jump.start = ride.x;
      } else {
        var eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        ride.x = jump.start + (goal - jump.start) * eased;
        y = -jump.height * Math.sin(Math.PI * p);
        spring(stretch, -0.12 * Math.sin(Math.PI * p), 700, 40, dt);
      }
      ride.v = (ride.x - before) / dt;
      if (p >= 1) {
        jump = null;
        ride.v = 0;
        stretch.v = 5.5;
      }
    } else {
      spring(ride, goalX(), 560 - 260 * shareAt(), 33 - 8 * shareAt(), dt);
      if (ride.x < 0 || ride.x > width) {
        stretch.v -= Math.min(3, Math.abs(ride.v) * 0.003);
        ride.x = clamp(ride.x, 0, width);
        ride.v = 0;
      }
      spring(stretch, pressed ? 0.12 : Math.min(0.26, Math.abs(ride.v) * 0.00016), 620, 22, dt);
    }
    stretch.x = clamp(stretch.x, -0.25, 0.4);
    var pull = clamp(-ride.v * 0.022, -26, 26);
    spring(lean, pull, 190, 12, dt);
    spring(sway, pull * 0.8 - lean.x * 0.35, 110, 8, dt);
    return y;
  }

  function rideTick(now) {
    rideFrame = 0;
    var left = Math.min(0.05, (now - rideLast) / 1000);
    rideLast = now;
    var y = 0;
    if (reduceMotion.matches) {
      ride.x = goalX();
      ride.v = lean.x = lean.v = sway.x = sway.v = stretch.x = stretch.v = 0;
      jump = null;
    } else {
      /* Small fixed steps keep the springs identical at 60 and 180 Hz. */
      for (; left > 0.0001; left -= 0.004) y = rideStep(Math.min(0.004, left));
    }
    placeRider(y);
    var speed = Math.abs(ride.v);
    surf.classList.toggle("is-moving", !!jump || speed > 60);
    var rest = pressed ? 0.12 : 0;
    var still = !jump && speed < 0.5 && Math.abs(goalX() - ride.x) < 0.1 &&
      Math.abs(lean.x) + Math.abs(lean.v) + Math.abs(sway.x) + Math.abs(sway.v) < 0.1 &&
      Math.abs(stretch.x - rest) + Math.abs(stretch.v) < 0.005;
    if (!still && !reduceMotion.matches) rideFrame = requestAnimationFrame(rideTick);
  }

  function wakeRider() {
    if (rideFrame) return;
    rideLast = performance.now() - 8;
    rideFrame = requestAnimationFrame(rideTick);
  }

  function paintShare() {
    var amount = stake();
    setText(byId("surf-value"), percent() + "%");
    var text = "Connect a wallet to see the amount.";
    if (amount !== null) text = sol(amount, 3) + " of " + sol(wallet.balance, 3) + " SOL";
    else if (connected()) text = "Loading your balance\u2026";
    if (session) text += ", locked while running";
    setText(byId("share-sum"), text);
    shareInput.setAttribute("aria-valuetext", percent() + " percent" + (amount === null ? "" : ", " + sol(amount, 3) + " SOL"));
    surf.classList.toggle("is-bold", percent() > 50);
  }

  function shareMoved() {
    paintShare();
    var distance = Math.abs(goalX() - ride.x);
    if (!jump && distance > 70 && !reduceMotion.matches) {
      jump = { t: 0, from: ride.x, start: ride.x, time: clamp(0.26 + distance * 0.0004, 0.28, 0.6), height: clamp(14 + distance * 0.07, 18, 46) };
    }
    wakeRider();
  }

  function setShare(value) {
    if (session) return;
    var next = clamp(Math.round(value), 1, 100);
    if (next === percent()) return;
    shareInput.value = next;
    shareMoved();
  }

  function press(on) { pressed = on && !session; wakeRider(); }

  shareInput.addEventListener("input", shareMoved);
  shareInput.addEventListener("pointerdown", function () { press(true); });
  addEventListener("pointerup", function () { if (pressed) press(false); });
  addEventListener("pointercancel", function () { if (pressed) press(false); });
  byId("surf-stops").addEventListener("click", function (event) {
    var button = event.target.closest("button");
    if (button) setShare(Number(button.dataset.share));
  });

  /* Scout himself can be dragged too; the input only covers the track. */
  var grabOffset = null;
  surfBody.addEventListener("pointerdown", function (event) {
    if (session || event.button) return;
    event.preventDefault();
    surfBody.setPointerCapture(event.pointerId);
    grabOffset = event.clientX - goalX();
    shareInput.focus({ preventScroll: true, focusVisible: false });
    press(true);
  });
  surfBody.addEventListener("pointermove", function (event) {
    if (grabOffset !== null && width) setShare(1 + (event.clientX - grabOffset) / width * 99);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (type) {
    surfBody.addEventListener(type, function () { grabOffset = null; });
  });

  new ResizeObserver(function () {
    width = Math.max(1, surf.clientWidth - BOARD);
    ride.x = goalX();
    ride.v = 0;
    jump = null;
    wakeRider();
  }).observe(surf);

  function act(cls, ms) {
    if (reduceMotion.matches) return;
    surfFig.classList.add(cls);
    setTimeout(function () { surfFig.classList.remove(cls); }, ms);
  }

  /* ------------------------------------------------------------------ *
   * Session
   * ------------------------------------------------------------------ */

  var session = null;
  var last = null;                     /* the session on screen, running or finished */
  var clockTimer = 0;
  var botBtn = byId("bot-btn");

  function paintSession() {
    var value = byId("pnl-value");
    var pnl = last ? last.pnl : 0;
    var shown = signed(pnl, 4);
    setText(value, shown + " SOL");
    value.classList.toggle("is-up", shown.charAt(0) === "+");
    value.classList.toggle("is-down", shown.charAt(0) === "\u2212");
    if (!last) return;
    var time = clock((last.end || Date.now()) - last.start);
    setText(byId("pnl-sub"), signed(pnl / last.stake * 100, 2) + "% of " + sol(last.stake, 3) + " SOL, " + (last.end ? "stopped after " : "running for ") + time);
    byId("plot").setAttribute("aria-label", "Profit and loss over the session: " + shown + " SOL after " + time + ". Use the arrow keys to read single points.");
  }

  function paintBot() {
    botBtn.classList.toggle("is-on", !!session);
    byId("bot-label").textContent = session ? "Stop Bot" : "Start Bot";
    byId("plot").classList.toggle("is-live", !!session && !session.lost);
    surf.classList.toggle("is-locked", !!session);
    shareInput.disabled = !!session;
    surfFig.style.setProperty("--gy", session ? -1.6 : 0);
    paintShare();
  }

  function startBot() {
    if (!connected()) {
      note("Connect a wallet first.", [{ label: "Connect Wallet", run: connectWallet }]);
      return;
    }
    if (wallet.balance === null) {
      note("Your balance has not loaded yet.", [{ label: "Try Again", run: function () { note(""); readBalance(); } }]);
      return;
    }
    if (!(stake() >= MIN_STAKE)) {
      note("The bot needs at least " + MIN_STAKE + " SOL. Raise the share or add SOL.", [{ label: "Check Balance", run: function () { note(""); readBalance(); } }]);
      return;
    }
    note("");
    var mine = { start: Date.now(), end: 0, stake: stake(), pnl: 0, points: null, lost: false, close: null };
    mine.points = [{ t: mine.start, pnl: 0 }];
    try {
      mine.close = feed.start({ address: wallet.address, percent: percent(), stake: mine.stake }, function (point) {
        if (session !== mine || !isFinite(point.pnl) || !(point.t > mine.points[mine.points.length - 1].t)) return;
        if (mine.lost) { mine.lost = false; note(""); paintBot(); }
        addPoint(mine, point);
      }, function (message) {
        if (session !== mine) return;
        mine.lost = true;
        note(message || "The connection to the bot was lost. The graph is paused.");
        paintBot();
      });
    } catch (error) {
      note("The bot could not be started.");
      return;
    }
    session = last = mine;
    byId("plot-empty").hidden = true;
    byId("live").textContent = "Bot started";
    clockTimer = setInterval(paintSession, 1000);
    drawn = null;
    hideRead();
    act("is-cheering", 1100);
    paintBot();
    paintSession();
    wakePlot();
    paintTable();
  }

  function stopBot() {
    var done = session;
    session = null;
    if (done.close) done.close();
    done.end = Date.now();
    clearInterval(clockTimer);
    if (done.lost) note("");
    byId("live").textContent = "Bot stopped. " + signed(done.pnl, 4) + " SOL";
    act(done.pnl < 0 ? "is-refusing" : "is-cheering", done.pnl < 0 ? 1000 : 1100);
    paintBot();
    paintSession();
    wakePlot();
    paintTable();
  }

  botBtn.addEventListener("click", function () { if (session) stopBot(); else startBot(); });

  /* ------------------------------------------------------------------ *
   * Graph: one line, one axis in SOL, zero always in view
   * ------------------------------------------------------------------ */

  var plot = byId("plot");
  var svg = byId("plot-svg");
  var PAD = { left: 62, right: 14, top: 12, bottom: 26 };
  var drawn = null;                    /* what is on screen, easing toward the data */
  var plotFrame = 0;
  var plotLast = 0;
  var readIndex = -1;

  function addPoint(target, point) {
    target.points.push({ t: point.t, pnl: point.pnl });
    target.pnl = point.pnl;
    /* Long sessions: drop every other point of the older half. */
    if (target.points.length > MAX_POINTS) {
      var half = target.points.length >> 1;
      target.points = target.points.filter(function (_, i) { return i > half || i % 2 === 0; });
      hideRead();
    }
    paintSession();
    wakePlot();
    paintTable();
  }

  function niceStep(range) {
    var raw = range / 4;
    var base = Math.pow(10, Math.floor(Math.log10(raw)));
    var n = raw / base;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * base;
  }

  function bounds() {
    var lo = 0;
    var hi = 0;
    last.points.forEach(function (p) { lo = Math.min(lo, p.pnl); hi = Math.max(hi, p.pnl); });
    var least = last.stake * 0.01;
    if (hi - lo < least) { var extra = (least - (hi - lo)) / 2; hi += extra; lo -= extra; }
    var room = (hi - lo) * 0.12;
    return { lo: lo - room, hi: hi + room };
  }

  function svgEl(name, attributes, text) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.keys(attributes).forEach(function (key) { el.setAttribute(key, attributes[key]); });
    if (text) el.textContent = text;
    return el;
  }

  function scales() {
    var w = plot.clientWidth;
    var h = plot.clientHeight;
    var from = last.points[0].t;
    var span = Math.max(30000, drawn.t - from);
    return {
      w: w,
      h: h,
      span: span,
      x: function (t) { return PAD.left + (t - from) / span * (w - PAD.left - PAD.right); },
      y: function (v) { return PAD.top + (drawn.hi - v) / (drawn.hi - drawn.lo) * (h - PAD.top - PAD.bottom); }
    };
  }

  function drawPlot() {
    if (!last) return;
    var s = scales();
    var grid = byId("plot-grid");
    grid.textContent = "";
    var step = niceStep(drawn.hi - drawn.lo);
    var digits = clamp(-Math.floor(Math.log10(step) + 1e-9), 0, 9);
    for (var k = Math.ceil(drawn.lo / step); k * step <= drawn.hi; k++) {
      var y = Math.round(s.y(k * step)) + 0.5;
      grid.appendChild(svgEl("line", { x1: PAD.left, x2: s.w - PAD.right, y1: y, y2: y, "class": k ? "plot__grid" : "plot__zero" }));
      grid.appendChild(svgEl("text", { x: PAD.left - 10, y: y + 4, "text-anchor": "end" }, signed(k * step, digits)));
    }
    grid.appendChild(svgEl("text", { x: PAD.left, y: s.h - 4 }, "0:00"));
    grid.appendChild(svgEl("text", { x: s.w - PAD.right, y: s.h - 4, "text-anchor": "end" }, clock(s.span)));

    var points = last.points;
    var line = "";
    for (var i = 0; i < points.length && points[i].t < drawn.t; i++) {
      line += (i ? "L" : "M") + s.x(points[i].t).toFixed(1) + " " + s.y(points[i].pnl).toFixed(1);
    }
    var tipX = s.x(drawn.t);
    var tipY = s.y(drawn.pnl);
    line += (line ? "L" : "M") + tipX.toFixed(1) + " " + tipY.toFixed(1);
    byId("plot-line").setAttribute("d", line);
    byId("plot-wash").setAttribute("d", line + "L" + tipX.toFixed(1) + " " + s.y(0).toFixed(1) + "L" + PAD.left + " " + s.y(0).toFixed(1) + "Z");
    ["plot-tip", "plot-pulse"].forEach(function (id) {
      byId(id).setAttribute("cx", tipX);
      byId(id).setAttribute("cy", tipY);
      byId(id).setAttribute("visibility", "visible");
    });
    if (readIndex >= 0) placeRead(s);
  }

  function plotTick(now) {
    plotFrame = 0;
    if (!last) return;
    var dt = Math.min(0.05, (now - plotLast) / 1000);
    plotLast = now;
    var end = last.points[last.points.length - 1];
    var b = bounds();
    if (!drawn || reduceMotion.matches) drawn = { t: end.t, pnl: end.pnl, lo: b.lo, hi: b.hi };
    var move = 1 - Math.exp(-7 * dt);
    drawn.t += (end.t - drawn.t) * move;
    drawn.pnl += (end.pnl - drawn.pnl) * move;
    drawn.lo += (b.lo - drawn.lo) * move;
    drawn.hi += (b.hi - drawn.hi) * move;
    var range = b.hi - b.lo;
    var still = end.t - drawn.t < 5 && Math.abs(end.pnl - drawn.pnl) + Math.abs(b.lo - drawn.lo) + Math.abs(b.hi - drawn.hi) < range * 0.001;
    if (still) drawn = { t: end.t, pnl: end.pnl, lo: b.lo, hi: b.hi };
    drawPlot();
    if (!still) plotFrame = requestAnimationFrame(plotTick);
  }

  function wakePlot() {
    if (plotFrame) return;
    plotLast = performance.now() - 8;
    plotFrame = requestAnimationFrame(plotTick);
  }

  /* Crosshair: snaps to the nearest point, by pointer or arrow keys. */
  function placeRead(s) {
    var point = last.points[readIndex];
    var x = Math.min(s.x(point.t), s.w - PAD.right);
    var cross = byId("plot-cross");
    cross.setAttribute("x1", x);
    cross.setAttribute("x2", x);
    cross.setAttribute("y1", PAD.top);
    cross.setAttribute("y2", s.h - PAD.bottom);
    cross.setAttribute("visibility", "visible");
    var read = byId("plot-read");
    read.hidden = false;
    setText(read.firstElementChild, signed(point.pnl, 4) + " SOL");
    setText(read.lastElementChild, "after " + clock(point.t - last.start));
    var left = x + 12 + read.offsetWidth > s.w ? x - 12 - read.offsetWidth : x + 12;
    read.style.transform = "translate(" + Math.max(0, left).toFixed(1) + "px, 0)";
  }

  function hideRead() {
    readIndex = -1;
    byId("plot-read").hidden = true;
    byId("plot-cross").setAttribute("visibility", "hidden");
  }

  function pointAt(event) {
    if (!last || !drawn) return;
    var s = scales();
    var x = event.clientX - plot.getBoundingClientRect().left;
    var best = 0;
    last.points.forEach(function (p, i) {
      if (Math.abs(s.x(p.t) - x) < Math.abs(s.x(last.points[best].t) - x)) best = i;
    });
    readIndex = best;
    placeRead(s);
  }

  plot.addEventListener("pointermove", pointAt);
  plot.addEventListener("pointerdown", pointAt);
  plot.addEventListener("pointerleave", hideRead);
  plot.addEventListener("blur", hideRead);
  plot.addEventListener("keydown", function (event) {
    if (event.key === "Escape") { hideRead(); return; }
    var by = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!by || !last || !drawn) return;
    event.preventDefault();
    readIndex = clamp((readIndex < 0 ? last.points.length - 1 : readIndex) + by, 0, last.points.length - 1);
    placeRead(scales());
    byId("live").textContent = byId("plot-read").textContent.replace("SOL", "SOL ");
  });

  new ResizeObserver(function () { if (last && drawn) drawPlot(); }).observe(plot);

  /* The same numbers as text, at most 40 rows, newest first. */
  function paintTable() {
    if (!byId("table").open) return;
    var body = byId("table-body");
    body.textContent = "";
    if (!last) return;
    var points = last.points;
    var step = Math.ceil(points.length / 40);
    for (var i = points.length - 1; i >= 0; i -= step) {
      var row = body.insertRow();
      row.insertCell().textContent = clock(points[i].t - last.start);
      row.insertCell().textContent = signed(points[i].pnl, 4) + " SOL";
    }
  }
  byId("table").addEventListener("toggle", paintTable);

  /* ------------------------------------------------------------------ */

  byId("demo-badge").hidden = !feed.isDemo;
  paintWallet();
  paintBot();
  paintSession();

  /* Reconnects without a prompt, and only if the last visit ended connected. */
  if (remembered() && findProvider()) {
    attach(findProvider());
    provider.connect({ onlyIfTrusted: true }).then(function (answer) { useAddress(answer.publicKey); }).catch(function () { /* not trusted any more */ });
  }
}());
