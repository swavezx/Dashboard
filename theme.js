/*
 * Light and dark appearance. Loaded in <head> without defer, so the saved choice is
 * on <html> before the first paint and only that appearance's photo is fetched.
 */
(function () {
  "use strict";

  var KEY = "slipstream.theme";
  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var wanted = "light";

  try { if (localStorage.getItem(KEY) === "dark") wanted = "dark"; } catch (e) { /* storage blocked */ }
  root.dataset.theme = wanted;

  var name = wanted === "dark" ? "night" : "dunes";
  var preload = document.createElement("link");
  preload.rel = "preload";
  preload.as = "image";
  preload.type = "image/webp";
  preload.setAttribute("imagesrcset", "assets/" + name + "-1280.webp 1280w, assets/" + name + "-2560.webp 2560w");
  preload.setAttribute("imagesizes", "max(106vw, 218vh)");
  document.head.appendChild(preload);

  /* The hidden photo is lazy; this fetches and decodes it. */
  function photoReady(theme) {
    var photo = document.querySelector(theme === "dark" ? ".bg__photo--night" : ".bg__photo--day");
    photo.loading = "eager";
    return photo.decode().catch(function () { /* the plain backdrop colour stays */ });
  }

  function apply() {
    root.dataset.theme = wanted;
    document.getElementById("theme-btn").setAttribute("aria-checked", String(wanted === "dark"));
  }

  function change(theme) {
    if (theme === wanted) return;
    wanted = theme;
    /* A slow connection must not hold the switch back for long. */
    var limit = new Promise(function (done) { setTimeout(done, 1200); });
    Promise.race([photoReady(theme), limit]).then(function () {
      if (root.dataset.theme === wanted) return;
      if (!document.startViewTransition || reduceMotion.matches || document.hidden) { apply(); return; }
      /* Rejects when a second click cuts the fade short; the theme is applied anyway. */
      document.startViewTransition(apply).ready.catch(function () {});
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var button = document.getElementById("theme-btn");
    function other() { return wanted === "dark" ? "light" : "dark"; }
    apply();
    button.addEventListener("pointerenter", function () { photoReady(other()); });
    button.addEventListener("click", function () {
      var next = other();
      try { localStorage.setItem(KEY, next); } catch (e) { /* storage blocked */ }
      change(next);
    });
    /* Other open tabs follow. */
    addEventListener("storage", function (event) {
      if (event.key === KEY) change(event.newValue === "dark" ? "dark" : "light");
    });
  });
}());
