/* Slipstream dashboard: wallet, share slider, session, live graph. No dependencies. */
(function () {
  "use strict";

  var RPC_URL = "https://solana-rpc.publicnode.com";
  var DEMO_BALANCE = 10;
  var MIN_STAKE = 0.001;
  var LAMPORTS = 1e9;
  var MAX_POINTS = 2400;
  var AUTO_KEY = "slipstream.wallet.auto";
  var ALERTS_KEY = "slipstream.alerts";
  var WIN_MARKS = [10, 25, 50, 100, 200, 500];   /* percent of the stake, one alert each */
  var NERVOUS_AT = 0.7;                          /* share of the loss limit */
  var SLEEP_AFTER = 45000;
  var STOP_WAIT = 30000;                         /* then the page offers another try */

  var STOP_FAILED = "The stop was not confirmed. The bot may still be trading.";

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

  function store(key, on) {
    try { if (on) localStorage.setItem(key, "1"); else localStorage.removeItem(key); } catch (e) { /* storage blocked */ }
  }
  function stored(key) {
    try { return localStorage.getItem(key) === "1"; } catch (e) { return false; }
  }

  /* One message line under the header. Actions: [{ label, run }] or [{ label, href }].
   * Clearing it brings back what still holds: a stop that is open or unconfirmed. */
  function note(text, actions) {
    if (!text && session && session.failed) {
      text = STOP_FAILED;
      actions = [{ label: "Try Again", run: function () { stopBot(); } }];
    } else if (!text && session && session.stopping && session.reason === "limit") {
      text = "Loss limit reached. Selling everything\u2026";
    }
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
    store(AUTO_KEY, true);
    paintWallet();
    readBalance();
  }

  function forgetWallet() {
    if (!connected()) return;
    if (session) stopBot();
    balanceRequest++;
    wallet = { address: null, balance: null, demo: false };
    note("");
    store(AUTO_KEY, false);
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
  var tagWidth = 76;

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
    /* A longer remark slides sideways to stay on the card; its pointer stays on Scout. */
    var spare = Math.max(0, tagWidth * number - BOARD) / 2;
    byId("surf-value").style.transform = "translateX(" + (clamp(ride.x, spare - 16, width - spare + 16) - ride.x).toFixed(1) + "px)";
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
    surfFig.classList.toggle("is-walking", !!jump || speed > 60);
    if (speed > 60) surfFig.style.setProperty("--flip", ride.v < 0 ? 1 : -1);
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
    /* The wallet can change while the old session is still stopping. */
    var amount = session ? session.stake : stake();
    var balance = session ? session.balance : wallet.balance;
    if (!sayTimer) tag(percent() + "%");
    paintLimit();
    var text = "Connect a wallet to see the amount.";
    if (amount !== null) text = sol(amount, 3) + " of " + sol(balance, 3) + " SOL";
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

  /* ------------------------------------------------------------------ *
   * Scout's moods while the bot runs
   * ------------------------------------------------------------------ */

  surfFig.style.setProperty("--flip", -1);
  var actTimer = 0;
  var actClass = "";
  var sayTimer = 0;
  var sleepTimer = 0;

  function act(cls, ms) {
    if (reduceMotion.matches) return;
    clearTimeout(actTimer);
    if (actClass) surfFig.classList.remove(actClass);
    void surfFig.getBoundingClientRect();
    actClass = cls;
    surfFig.classList.add(cls);
    actTimer = setTimeout(function () { surfFig.classList.remove(cls); actClass = ""; }, ms);
  }

  function tag(text) {
    var el = byId("surf-value");
    if (el.textContent === text) return;
    el.textContent = text;
    tagWidth = el.offsetWidth;
    wakeRider();
  }

  /* A short remark in place of the percentage. */
  function say(text) {
    clearTimeout(sayTimer);
    tag(text);
    sayTimer = setTimeout(function () { sayTimer = 0; tag(percent() + "%"); }, 2600);
  }

  /* Anything worth noticing wakes him; after a quiet while he nods off. */
  function stir() {
    surf.classList.remove("is-asleep");
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(function () {
      if (surf.classList.contains("is-nervous")) stir();
      else surf.classList.add("is-asleep");
    }, SLEEP_AFTER);
  }

  function paintNerves() {
    var nervous = !!session && session.pnl <= -NERVOUS_AT * session.limit;
    if (nervous === surf.classList.contains("is-nervous")) return;
    surf.classList.toggle("is-nervous", nervous);
    if (nervous) { stir(); say("Uh-oh\u2026"); }
  }

  ["pointerdown", "keydown"].forEach(function (type) { addEventListener(type, stir); });
  stir();

  /* ------------------------------------------------------------------ *
   * Loss limit and alerts
   * ------------------------------------------------------------------ */

  var limitInput = byId("limit");
  var alertsBtn = byId("alerts");
  var alertsOn = false;

  function paintLimit() {
    var value = Number(limitInput.value);
    var amount = session ? session.limit : stake() === null ? null : stake() * value / 100;
    limitInput.style.setProperty("--at", (value - limitInput.min) / (limitInput.max - limitInput.min));
    setText(byId("limit-out"), value + "%");
    setText(byId("limit-sum"), amount === null ? "The bot sells everything and stops." : "At " + signed(-amount, 3) + " SOL the bot sells everything and stops.");
    limitInput.setAttribute("aria-valuetext", value + " percent" + (amount === null ? "" : ", " + sol(amount, 3) + " SOL"));
  }
  limitInput.addEventListener("input", paintLimit);

  function canNotify() { return "Notification" in window; }

  function notify(title, body) {
    try {
      new Notification((feed.isDemo ? "Demo: " : "") + title, { body: body, tag: "slipstream", renotify: true });
      return true;
    } catch (error) { return false; }        /* Android Chrome only allows this from a service worker */
  }

  /* Only when the page is not being looked at; otherwise it already shows the news. */
  function alertUser(title, body) {
    if (alertsOn && (document.hidden || !document.hasFocus())) notify(title, body);
  }

  function setAlerts(on) {
    alertsOn = on;
    alertsBtn.setAttribute("aria-checked", String(on));
    store(ALERTS_KEY, on);
  }

  alertsBtn.addEventListener("click", function () {
    if (alertsOn) { setAlerts(false); return; }
    if (!canNotify()) { note("This browser does not support alerts."); return; }
    Notification.requestPermission().then(function (answer) {
      if (answer === "denied") { note("Alerts are blocked for this page. Allow notifications in the browser settings, then switch them on again."); return; }
      if (answer !== "granted") return;
      if (!notify("Alerts are on", "You will hear about big wins, the loss limit and lost connections.")) {
        note("This browser does not support alerts.");
        return;
      }
      note("");
      setAlerts(true);
    });
  });
  if (stored(ALERTS_KEY) && canNotify() && Notification.permission === "granted") setAlerts(true);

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
    var stopping = !!session && session.stopping;
    byId("bot-label").textContent = stopping ? "Stopping\u2026" : session && session.failed ? "Try Again" : session ? "Stop Bot" : "Start Bot";
    botBtn.setAttribute("aria-disabled", String(stopping));
    byId("plot").classList.toggle("is-live", !!session && !session.lost);
    surf.classList.toggle("is-locked", !!session);
    shareInput.disabled = !!session;
    limitInput.disabled = !!session;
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
    var mine = { start: Date.now(), end: 0, stake: stake(), balance: wallet.balance, limit: stake() * Number(limitInput.value) / 100, pnl: 0, points: null, lost: false, handle: null, won: 0,
      stopping: false, failed: false, reason: "", tries: 0, limitHit: false };
    mine.points = [{ t: mine.start, pnl: 0 }];
    var before = last;
    session = last = mine;
    paintHeld([]);
    try {
      mine.handle = feed.start({ address: wallet.address, percent: percent(), stake: mine.stake, lossLimit: mine.limit }, {
        point: function (point) {
          if (session !== mine || !isFinite(point.pnl) || !(point.t > mine.points[mine.points.length - 1].t)) return;
          if (mine.lost) { mine.lost = false; note(""); paintBot(); }
          addPoint(mine, point);
          watchSession(mine);
        },
        positions: function (list) {
          if (session !== mine) return;
          remarkOnSales(list);
          paintHeld(list);
        },
        error: function (message) {
          if (session !== mine || mine.lost) return;
          mine.lost = true;
          message = message || "The connection to the bot was lost. The graph is paused.";
          if (!mine.failed) note(message);
          alertUser("Connection lost", message);
          paintBot();
        },
        /* The backend ended the session itself, so there is nothing left to stop.
         * reason: "limit" or a sentence to show. */
        stopped: function (reason, pnl) {
          if (session !== mine) return;
          if (typeof pnl === "number" && isFinite(pnl)) mine.pnl = pnl;
          endSession(mine, mine.reason || reason || "The bot stopped.");
        }
      });
    } catch (error) {
      session = null;
      last = before;
      note("The bot could not be started.");
      return;
    }
    byId("plot-empty").hidden = true;
    byId("live").textContent = "Bot started";
    clockTimer = setInterval(paintSession, 1000);
    drawn = null;
    hideRead();
    act("is-cheering", 1100);
    stir();
    paintBot();
    paintSession();
    wakePlot();
    paintTable();
  }

  /* The page watches the limit too, so a slow backend is not the only guard. */
  function watchSession(mine) {
    paintNerves();
    if (mine.stopping) return;
    /* Once per session: after a failed stop the next try is up to the user. */
    if (mine.pnl <= -mine.limit && !mine.limitHit) { mine.limitHit = true; stopBot("limit"); return; }
    var gain = mine.pnl / mine.stake * 100;
    var mark = WIN_MARKS.filter(function (m) { return gain >= m; }).pop() || 0;
    if (mark <= mine.won) return;
    mine.won = mark;
    act("is-cheering", 1100);
    say("+" + mark + "%!");
    alertUser("Up " + mark + "%", signed(mine.pnl, 4) + " SOL this session.");
  }

  /* Asks the backend to stop. The session stays on screen until that is confirmed;
   * if it is not, the user can try again. reason: "limit", or nothing for the user. */
  function stopBot(reason) {
    var mine = session;
    if (!mine || mine.stopping) return;
    var retry = mine.failed;
    var attempt = ++mine.tries;
    mine.stopping = true;
    mine.failed = false;
    mine.reason = reason || mine.reason;
    if (retry || reason) note("");
    if (reason === "limit") { act("is-down", 3200); say("Enough!"); }
    stir();
    byId("live").textContent = "Stopping the bot";
    paintStopping();

    var timeout = setTimeout(failed, STOP_WAIT);
    function failed() {
      clearTimeout(timeout);
      if (session !== mine || !mine.stopping || attempt !== mine.tries) return;
      mine.stopping = false;
      mine.failed = true;
      note("");
      alertUser("Stop not confirmed", "The bot may still be trading.");
      paintStopping();
    }
    var ending;
    try { ending = mine.handle.stop(); } catch (error) { ending = Promise.reject(error); }
    /* A late confirmation counts too, even after the wait was given up. */
    Promise.resolve(ending).then(function (answer) {
      clearTimeout(timeout);
      /* Selling what was still open can move the result once more. */
      if (answer && typeof answer.pnl === "number" && isFinite(answer.pnl)) mine.pnl = answer.pnl;
      if (session === mine) endSession(mine, mine.reason);
      else if (last === mine) paintSession();
    }, failed);
  }

  function paintStopping() {
    paintBot();
    Object.keys(held).forEach(function (id) { paintSell(held[id]); });
  }

  /* The bot has stopped for certain. reason: empty when the user stopped it,
   * "limit", or a sentence to show. */
  function endSession(done, reason) {
    session = null;
    done.end = Date.now();
    clearInterval(clockTimer);
    paintHeld([]);
    paintNerves();
    stir();
    var result = signed(done.pnl, 4) + " SOL";
    byId("live").textContent = "Bot stopped. " + result;
    if (reason === "limit") {
      if (!done.limitHit) { act("is-down", 3200); say("Enough!"); }
      note("Loss limit reached. The bot stopped at " + result + ".");
      alertUser("Loss limit reached", "The bot stopped at " + result + ".");
    } else {
      act(done.pnl < 0 ? "is-refusing" : "is-cheering", done.pnl < 0 ? 1000 : 1100);
      if (reason) { note(reason); alertUser("The bot stopped", reason); }
      else if (done.lost || done.failed) note("");
    }
    paintBot();
    paintSession();
    wakePlot();
    paintTable();
  }

  botBtn.addEventListener("click", function () { if (session) stopBot(); else startBot(); });

  /* ------------------------------------------------------------------ *
   * Open positions
   * ------------------------------------------------------------------ */

  var heldList = byId("held");
  var held = {};                       /* id -> { data, row, value, gain, sell } */
  var heldMovedAt = 0;

  function gainOf(position) { return position.cost > 0 ? (position.value / position.cost - 1) * 100 : 0; }

  function remarkOnSales(list) {
    var still = {};
    list.forEach(function (p) { still[p.id] = true; });
    var ids = Object.keys(held);
    if (list.some(function (p) { return !held[p.id]; })) stir();
    ids.forEach(function (id) {
      if (still[id]) return;
      var gain = gainOf(held[id].data);
      stir();
      act(gain < 0 ? "is-refusing" : "is-cheering", gain < 0 ? 1000 : 1100);
      say(held[id].data.name + " " + signed(gain, 1) + "%");
      byId("live").textContent = "Sold " + held[id].data.name + ", " + signed(gain, 1) + " percent";
    });
  }

  function makeRow(position) {
    var row = document.createElement("li");
    row.className = "held__row";
    var text = document.createElement("div");
    var name = document.createElement("p");
    name.className = "t-headline held__name";
    name.textContent = position.name;
    var gain = document.createElement("p");
    gain.className = "t-footnote held__gain";
    text.append(name, gain);
    var sell = document.createElement("button");
    sell.type = "button";
    sell.className = "btn btn--tinted btn--small";
    sell.setAttribute("aria-label", "Sell " + position.name + " now");
    sell.addEventListener("click", function () { sellNow(position.id); });
    row.append(text, sell);
    heldList.appendChild(row);
    return { data: position, row: row, gain: gain, sell: sell, selling: false, sold: false };
  }

  function paintSell(item) {
    item.sell.disabled = item.selling || (!!session && session.stopping);
    setText(item.sell, item.selling ? "Selling\u2026" : "Sell Now");
  }

  /* Rows keep their order, so a button never changes its coin while others update. */
  function paintHeld(list) {
    var still = {};
    list.forEach(function (position) {
      still[position.id] = true;
      var item = held[position.id] || (held[position.id] = makeRow(position));
      item.data = position;
      /* Still listed after its sale: only a part was sold, the rest can go too. */
      if (item.sold) item.selling = item.sold = false;
      var gain = signed(gainOf(position), 1);
      setText(item.gain, gain + "%, " + signed(position.value - position.cost, 3) + " SOL");
      item.gain.classList.toggle("is-up", gain.charAt(0) === "+");
      item.gain.classList.toggle("is-down", gain.charAt(0) === "\u2212");
      paintSell(item);
    });
    Object.keys(held).forEach(function (id) {
      if (still[id]) return;
      if (held[id].row.contains(document.activeElement)) byId("held-title").focus({ preventScroll: true });
      held[id].row.remove();
      delete held[id];
      heldMovedAt = performance.now();
    });
    byId("held-empty").hidden = list.length > 0;
    setText(byId("held-empty"), session ? "Nothing held right now." : "Coins the bot holds show up here.");
  }

  function sellNow(id) {
    var mine = session;
    var item = held[id];
    if (!mine || !item || item.selling || mine.stopping) return;
    /* A row just vanished and this one slid under the pointer: not meant. */
    if (performance.now() - heldMovedAt < 500) return;
    var cost = item.data.cost;
    item.selling = true;
    paintSell(item);
    var sale;
    try { sale = mine.handle.sell(id); } catch (error) { sale = Promise.reject(error); }
    Promise.resolve(sale).then(function () {
      if (session !== mine) return;
      if (!mine.lost) note("");
      if (held[id] !== item) return;
      /* The list may come before or after this answer. Until it shows the sale, the
       * button stays locked so that nothing is sold twice. */
      if (item.data.cost !== cost) item.selling = false;
      else item.sold = true;
      paintSell(item);
    }).catch(function () {
      if (session !== mine || held[id] !== item) return;
      item.selling = false;
      paintSell(item);
      if (!mine.stopping) note(item.data.name + " could not be sold. Try again.");
    });
  }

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

  /* Far from the limit its line would squash the curve; the corner label stands in. */
  function limitInView(lo) { return lo <= -0.4 * last.limit; }

  function bounds() {
    var lo = 0;
    var hi = 0;
    last.points.forEach(function (p) { lo = Math.min(lo, p.pnl); hi = Math.max(hi, p.pnl); });
    if (limitInView(lo)) lo = Math.min(lo, -last.limit);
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
    var limitY = s.y(-last.limit);
    var inView = limitY <= s.h - PAD.bottom;
    var limitLine = byId("plot-limit");
    limitLine.setAttribute("x1", PAD.left);
    limitLine.setAttribute("x2", s.w - PAD.right);
    limitLine.setAttribute("y1", limitY);
    limitLine.setAttribute("y2", limitY);
    limitLine.setAttribute("visibility", inView ? "visible" : "hidden");
    var label = byId("plot-limit-label");
    label.setAttribute("x", inView ? s.w - PAD.right : (PAD.left + s.w - PAD.right) / 2);
    label.setAttribute("y", inView ? limitY - 6 : s.h - 4);
    label.setAttribute("text-anchor", inView ? "end" : "middle");
    label.setAttribute("visibility", "visible");
    setText(label, "Stops at " + signed(-last.limit, 3) + " SOL" + (inView ? "" : " \u2193"));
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
  tagWidth = byId("surf-value").offsetWidth;
  paintWallet();
  paintBot();
  paintSession();

  /* Reconnects without a prompt, and only if the last visit ended connected. */
  if (stored(AUTO_KEY) && findProvider()) {
    attach(findProvider());
    provider.connect({ onlyIfTrusted: true }).then(function (answer) { useAddress(answer.publicKey); }).catch(function () { /* not trusted any more */ });
  }
}());
