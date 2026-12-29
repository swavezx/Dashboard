/*
 * The coins. Each one is modelled as a relief (rim, lettering, mark), then lit in WebGL
 * as a solid disc: metal, coloured enamel, ridged edge.
 *
 *   SlipstreamCoin.still(canvas, name)   one small coin, drawn once (dashboard)
 *   SlipstreamCoin.stage(host)           a large coin that tilts and flips: { show(name) }
 *
 * Both share one hidden WebGL canvas. Without WebGL 2 a flat drawing takes its place.
 */
window.SlipstreamCoin = (function () {
  "use strict";

  /* metal, enamel, mark. Marks are 64 x 64, #fff is raised and #000 cut out. */
  var COINS = {
    BONGO: ["#f2a878", "#0b5a60", '<path d="M26 33h10v7H26z"/><path d="M5 22h24l-3.5 29c-3 3.5-14 3.5-17 0z"/><path d="M32 17h28l-4 35c-4 4-16 4-20 0z"/><ellipse cx="17" cy="21" rx="13" ry="5.5"/><ellipse cx="46" cy="16" rx="15" ry="6.5"/><g fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 26c5 4.5 20 4.5 25 0M31.5 22c6 5 23 5 29 0"/><path d="m8.5 34 4 11 4.5-11 4.5 11 4-11M36 31l5 15 5-15 5 15 5-15"/></g>'],
    NOODLO: ["#ffb557", "#a3161c", '<path d="M8 33h48c0 10-5 17-12 20v2.5a1.5 1.5 0 0 1-1.5 1.5h-21a1.5 1.5 0 0 1-1.5-1.5V53C13 50 8 43 8 33z"/><g fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"><path d="M16 29c0-8 9-8 9 0M25 29c0-10 11-10 11 0M36 29c0-8 10-8 10 0M34 17 54 7M37 21 57 13"/></g><path d="M15 40c8 3 26 3 34 0" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round"/>'],
    FROGLO: ["#e9dfae", "#136b34", '<circle cx="19" cy="20" r="9.5"/><circle cx="45" cy="20" r="9.5"/><path d="M32 18c15 0 24 8 24 19S46 54 32 54 8 48 8 37s9-19 24-19z"/><g fill="#000"><circle cx="19" cy="20" r="4.2"/><circle cx="45" cy="20" r="4.2"/></g><path d="M19 38c6 7 20 7 26 0" fill="none" stroke="#000" stroke-width="3.4" stroke-linecap="round"/>'],
    OINKO: ["#ffc0ac", "#a02250", '<path d="M11 9c7 0 12 3 14 7a30 30 0 0 1 14 0c2-4 7-7 14-7 1 7-1 13-4 16 3 3 5 7 5 12 0 11-9 18-22 18S10 48 10 37c0-5 2-9 5-12-3-3-5-9-4-16z"/><g fill="#000"><circle cx="22" cy="29" r="3"/><circle cx="42" cy="29" r="3"/><rect x="21" y="35" width="22" height="13" rx="6.5"/></g><rect x="23.2" y="37.2" width="17.6" height="8.6" rx="4.3"/><g fill="#000"><ellipse cx="28.5" cy="41.5" rx="1.7" ry="2.5"/><ellipse cx="35.5" cy="41.5" rx="1.7" ry="2.5"/></g>'],
    ZONKO: ["#dfe3f2", "#43229c", '<path d="M32 8c12 0 20 9 20 21v23c0 3-3 4-5 2l-4-4-5 5a2.5 2.5 0 0 1-3.5 0L32 52l-2.5 3a2.5 2.5 0 0 1-3.5 0l-5-5-4 4c-2 2-5 1-5-2V29C12 17 20 8 32 8z"/><g fill="#000"><ellipse cx="25" cy="28" rx="3.6" ry="5"/><ellipse cx="39" cy="28" rx="3.6" ry="5"/></g>'],
    WOBBLO: ["#e3e8ef", "#1657a8", '<path d="M17 45c-1-9 2-13 3-20 1-9 5-14 12-14s11 5 12 14c1 7 4 11 3 20z"/><path d="M7 48h50c0 5-4 8-9 8H16c-5 0-9-3-9-8z"/><g fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round"><path d="M26 18c-1 8-3 14-3 22M38 18c1 8 3 14 3 22"/></g>'],
    PICKLO: ["#ffbc60", "#46621a", '<path d="M41 6c9 0 14 7 12 17-3 17-12 31-25 35-9 3-17-3-16-13C14 28 26 6 41 6z"/><g fill="#000"><circle cx="35" cy="22" r="3"/><circle cx="45" cy="25" r="3"/><circle cx="22" cy="43" r="1.8"/><circle cx="29" cy="50" r="1.8"/><circle cx="20" cy="51" r="1.6"/></g><path d="M30 32c3 5 9 6 12 4" fill="none" stroke="#000" stroke-width="2.6" stroke-linecap="round"/>']
  };
  var FONT = '"Segoe UI", system-ui, sans-serif';

  /* A coin nobody drew yet: gold, a colour from its name, its first letter. */
  function specOf(name) {
    if (Object.prototype.hasOwnProperty.call(COINS, name)) return COINS[name];
    var hash = 0;
    for (var i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 360;
    return ["#ffb557", hash, ""];
  }
  function rgb(color) {
    if (typeof color === "string") return [1, 3, 5].map(function (i) { return parseInt(color.substr(i, 2), 16) / 255; });
    return [0, 8, 4].map(function (n) {                 /* a hue, at 60 % and 32 % */
      var k = (n + color / 30) % 12;
      return 0.32 - 0.19 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    });
  }
  function css(color) { return "rgb(" + rgb(color).map(function (v) { return Math.round(v * 255); }).join(",") + ")"; }

  function surface(size) {
    var canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    return canvas;
  }

  /* ------------------------------------------------------------------ *
   * Relief: what is raised, how high, and what it is made of
   * ------------------------------------------------------------------ */

  function markOf(name) {
    var mark = specOf(name)[2];
    if (!mark) return Promise.resolve(null);
    return new Promise(function (done) {
      var image = new Image();
      image.onload = function () { done(image); };
      image.onerror = function () { done(null); };
      image.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64" fill="#fff">' + mark + "</svg>");
    });
  }

  function drawMark(ctx, image, name, half, side) {
    if (image) { ctx.drawImage(image, half - side / 2, half - side / 2, side, side); return; }
    ctx.font = "800 " + side * 0.86 + "px " + FONT;
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillText(name.charAt(0), half, half + side * 0.31);
  }

  function ring(ctx, half, from, to) {
    ctx.beginPath();
    ctx.arc(half, half, half * to, 0, 7);
    ctx.arc(half, half, half * from, 7, 0, true);
    ctx.fill();
  }

  function lettering(ctx, name, half) {
    var size = half * 0.185;
    var radius = half * 0.738;
    ctx.font = "800 " + size + "px " + FONT;
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    var gap = size * 0.2;
    var widths = name.split("").map(function (letter) { return ctx.measureText(letter).width + gap; });
    var angle = -widths.reduce(function (a, b) { return a + b; }, 0) / 2 / radius;
    var reach = -angle + 0.2;
    name.split("").forEach(function (letter, i) {
      angle += widths[i] / 2 / radius;
      ctx.save();
      ctx.translate(half, half); ctx.rotate(angle);
      ctx.fillText(letter, 0, -radius);
      ctx.restore();
      angle += widths[i] / 2 / radius;
    });
    /* Beads fill the rest of the band. */
    var beads = Math.round((2 * Math.PI - 2 * reach) / 0.135);
    for (var i = 0; i <= beads; i++) {
      var at = reach + (2 * Math.PI - 2 * reach) * i / beads;
      ctx.beginPath();
      ctx.arc(half + Math.sin(at) * half * 0.8, half - Math.cos(at) * half * 0.8, half * 0.03, 0, 7);
      ctx.fill();
    }
  }

  /* Three box blurs in each direction come close enough to a Gaussian. */
  function blur(source, size, radius) {
    var from = Float32Array.from(source);
    var to = new Float32Array(from.length);
    var span = 2 * radius + 1;
    for (var pass = 0; pass < 6; pass++) {
      var step = pass % 2 ? size : 1;
      var line = pass % 2 ? 1 : size;
      for (var l = 0; l < size; l++) {
        var base = l * line;
        var sum = 0;
        for (var k = -radius; k <= radius; k++) sum += from[base + Math.min(size - 1, Math.max(0, k)) * step];
        for (var i = 0; i < size; i++) {
          to[base + i * step] = sum / span;
          sum += from[base + Math.min(size - 1, i + radius + 1) * step] - from[base + Math.max(0, i - radius) * step];
        }
      }
      var swap = from; from = to; to = swap;
    }
    return from;
  }

  function read(canvas) {
    var data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.width).data;
    var out = new Float32Array(data.length / 4);
    for (var i = 0; i < out.length; i++) out[i] = data[i * 4] / 255;
    return out;
  }

  /* RG slope, B how deep it lies, A material: 0 enamel, 0.5 satin metal, 1 polished. */
  function relief(name, image, small) {
    var size = small ? 128 : 512;
    var half = size / 2;
    var canvas = surface(size);
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#fff";
    drawMark(ctx, image, name, half, half * (small ? 1.26 : 1.04));
    ring(ctx, half, small ? 0.85 : 0.925, 0.985);
    if (!small) { ring(ctx, half, 0.655, 0.69); lettering(ctx, name, half); }

    var raised = read(canvas);
    var soft = blur(raised, size, small ? 1 : 2);
    var round = blur(raised, size, small ? 3 : 7);
    var wide = blur(raised, size, small ? 6 : 16);
    var height = new Float32Array(raised.length);
    for (var i = 0; i < height.length; i++) height[i] = soft[i] * (0.45 + 0.55 * round[i]);

    var out = new Uint8Array(raised.length * 4);
    var steep = small ? 3.2 : 9;
    var band = small ? 0.85 : 0.67;
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var at = y * size + x;
      var dx = (height[y * size + Math.min(size - 1, x + 1)] - height[y * size + Math.max(0, x - 1)]) * steep;
      var dy = (height[Math.min(size - 1, y + 1) * size + x] - height[Math.max(0, y - 1) * size + x]) * steep;
      var length = Math.sqrt(dx * dx + dy * dy + 1);
      var far = Math.hypot(x + 0.5 - half, y + 0.5 - half) / half;
      out[at * 4] = 127.5 - 127.5 * dx / length;
      out[at * 4 + 1] = 127.5 + 127.5 * dy / length;
      out[at * 4 + 2] = 255 * (1 - Math.max(0, Math.min(1, (wide[at] - height[at]) * 1.5)));
      out[at * 4 + 3] = 255 * Math.max(far > band ? 0.5 : 0, raised[at]);
    }
    return { size: size, data: out };
  }

  /* ------------------------------------------------------------------ *
   * Light
   * ------------------------------------------------------------------ */

  var VERTEX = "#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }";
  var FRAGMENT = [
    "#version 300 es",
    "precision highp float;",
    "uniform sampler2D faceA, faceB;",
    "uniform mat3 turn;",
    "uniform vec3 metalA, metalB, enamelA, enamelB;",
    "uniform float size, room, lod, fine;",
    "out vec4 color;",
    "const float T = 0.095;",
    /* A dim studio: bright ceiling, a large softbox upper left, a narrow one right, warm floor. */
    "vec3 studio(vec3 r) {",
    "  vec3 c = mix(vec3(0.05, 0.04, 0.035), vec3(0.5, 0.52, 0.56), smoothstep(-0.7, 0.95, r.y + r.x * -0.25));",
    "  c += vec3(1.9, 1.85, 1.75) * smoothstep(0.62, 0.93, dot(r, normalize(vec3(-0.5, 0.62, 0.6))));",
    "  c += vec3(0.7, 0.75, 0.85) * smoothstep(0.86, 0.97, dot(r, normalize(vec3(0.85, 0.1, 0.5))));",
    "  c += vec3(0.3, 0.2, 0.13) * smoothstep(0.2, 0.95, -r.y);",
    "  return c;",
    "}",
    "vec4 coin(vec2 at) {",
    "  vec3 eye = vec3(0.0, 0.0, 7.0);",
    "  vec3 ray = normalize(vec3(at, 0.0) - eye);",
    "  vec3 o = eye * turn, d = ray * turn;",
    "  float side = d.z < 0.0 ? 1.0 : -1.0;",
    "  vec3 q = o + d * ((side * T - o.z) / d.z);",
    "  bool front = side > 0.0;",
    "  vec3 metal = pow(front ? metalA : metalB, vec3(2.2));",
    "  vec3 key = normalize(vec3(-0.5, 0.7, 0.75));",
    "  vec3 c;",
    "  if (dot(q.xy, q.xy) <= 1.0) {",
    "    vec2 f = vec2(q.x * side, q.y);",
    "    vec2 uv = vec2(f.x, -f.y) * 0.5 + 0.5;",
    "    vec4 t = front ? textureLod(faceA, uv, lod) : textureLod(faceB, uv, lod);",
    "    vec2 s = (t.rg * 255.0 - 127.5) / 127.5;",
    "    float r = length(f), polished = smoothstep(0.5, 1.0, t.a), solid = smoothstep(0.1, 0.45, t.a);",
    "    vec3 n = vec3(s, sqrt(max(0.05, 1.0 - dot(s, s))));",
    "    vec3 dome = normalize(vec3(f * 0.2, 1.0));",
    /* Engine-turned rays under the enamel. */
    "    float a = atan(f.y, f.x);",
    "    float wave = sin(a * 36.0 + sin(r * 26.0) * 1.3) * smoothstep(0.03, 0.3, r) * (1.0 - solid) * fine;",
    "    vec3 rays = normalize(vec3(f * 0.12 + vec2(-f.y, f.x) / max(r, 0.01) * wave * 0.32 + s * 0.5, 1.0));",
    "    n = normalize(n + vec3(f * 0.22, 0.0));",
    "    vec3 flip = vec3(side, 1.0, side);",
    "    vec3 N = turn * (n * flip), D = turn * (dome * flip), G = turn * (rays * flip);",
    "    vec3 shine = metal * studio(reflect(ray, N)) * 1.45 + metal * 0.3 * max(0.0, dot(N, key));",
    "    vec3 satin = metal * (0.05 + 0.3 * max(0.0, dot(N, key)) + 0.24 * studio(reflect(ray, D)));",
    "    vec3 metalic = mix(satin, shine, polished);",
    "    float lit = max(0.0, dot(G, key));",
    "    vec3 enamel = pow(front ? enamelA : enamelB, vec3(2.2)) * (0.3 + 1.0 * lit + 1.6 * pow(lit, 14.0));",
    "    enamel += studio(reflect(ray, D)) * (0.035 + 0.5 * pow(1.0 - max(0.0, dot(-ray, D)), 4.0));",
    "    c = mix(enamel, metalic, solid) * mix(0.22, 1.0, t.b);",
    "  } else {",
    "    float A = dot(d.xy, d.xy), B = dot(o.xy, d.xy), C = dot(o.xy, o.xy) - 1.0, H = B * B - A * C;",
    "    if (H < 0.0) return vec4(0.0);",
    "    q = o + d * ((-B - sqrt(H)) / A);",
    "    if (abs(q.z) > T) return vec4(0.0);",
    "    float a = atan(q.y, q.x), reed = sin(a * mix(44.0, 110.0, fine));",
    "    float lip = smoothstep(0.72, 0.86, abs(q.z) / T);",
    "    vec3 n = normalize(vec3(q.xy + vec2(-q.y, q.x) * reed * 0.7 * (1.0 - lip), sign(q.z) * lip * 0.7));",
    "    vec3 N = turn * n;",
    "    metal = pow(metalA, vec3(2.2));",
    "    c = metal * (studio(reflect(ray, N)) + 0.1) * mix(0.55 + 0.45 * reed, 1.1, lip);",
    "  }",
    "  c = c / (1.0 + 0.18 * c);",
    "  return vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);",
    "}",
    "void main() {",
    "  vec4 sum = vec4(0.0);",
    "  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++)",
    "    sum += coin(((gl_FragCoord.xy + (vec2(x, y) - 1.0) / 3.0) / size * 2.0 - 1.0) * room);",
    "  color = sum / 9.0;",
    "}"
  ].join("\n");

  var gl = null;
  var at = null;
  var textures = {};
  var broken = false;

  function start() {
    if (gl && !gl.isContextLost()) return true;
    if (broken) return false;
    textures = {};
    gl = surface(16).getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!gl) { broken = true; return false; }
    var program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (part) {
      var shader = gl.createShader(part[0]);
      gl.shaderSource(shader, part[1]); gl.compileShader(shader); gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { broken = true; gl = null; return false; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var p = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    at = {};
    ["faceA", "faceB", "turn", "metalA", "metalB", "enamelA", "enamelB", "size", "room", "lod", "fine"].forEach(function (u) { at[u] = gl.getUniformLocation(program, u); });
    gl.uniform1i(at.faceA, 0); gl.uniform1i(at.faceB, 1);
    return true;
  }

  function bind(unit, face) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (textures[face.key]) { gl.bindTexture(gl.TEXTURE_2D, textures[face.key]); return; }
    gl.bindTexture(gl.TEXTURE_2D, textures[face.key] = gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, face.relief.size, face.relief.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, face.relief.data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  var faces = {};
  /* Resolves to everything needed to draw one side. */
  function faceOf(name, small) {
    var key = (small ? "s:" : "l:") + name;
    return faces[key] || (faces[key] = markOf(name).then(function (image) {
      var spec = specOf(name);
      return { key: key, name: name, image: image, small: small, metal: spec[0], enamel: spec[1], relief: start() ? relief(name, image, small) : null };
    }));
  }

  /* room: how much wider than the coin the canvas is. Angles in radians. */
  function paint(canvas, front, back, yaw, pitch, room) {
    var ctx = canvas.getContext("2d");
    var size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    if (!front.relief || !start()) { flat(ctx, size, Math.cos(yaw) < 0 ? back : front, room); return; }
    if (gl.canvas.width !== size) gl.canvas.width = gl.canvas.height = size;
    gl.viewport(0, 0, size, size);
    bind(0, front); bind(1, back);
    var a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch);
    gl.uniformMatrix3fv(at.turn, false, [a, b * d, -b * c, 0, c, d, b, -a * d, a * c]);
    gl.uniform3fv(at.metalA, rgb(front.metal)); gl.uniform3fv(at.enamelA, rgb(front.enamel));
    gl.uniform3fv(at.metalB, rgb(back.metal)); gl.uniform3fv(at.enamelB, rgb(back.enamel));
    gl.uniform1f(at.size, size); gl.uniform1f(at.room, room);
    gl.uniform1f(at.lod, Math.max(0, Math.log2(front.relief.size / (size / room)) - 0.8));
    gl.uniform1f(at.fine, front.small ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(gl.canvas, 0, 0);
  }

  function flat(ctx, size, face, room) {
    var half = size / 2;
    var r = half / room;
    ctx.fillStyle = css(face.metal);
    ctx.beginPath(); ctx.arc(half, half, r, 0, 7); ctx.fill();
    ctx.fillStyle = css(face.enamel);
    ctx.beginPath(); ctx.arc(half, half, r * 0.87, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff";
    drawMark(ctx, face.image, face.name, half, r * 1.1);
  }

  /* ------------------------------------------------------------------ *
   * On the page
   * ------------------------------------------------------------------ */

  function still(canvas, name) {
    canvas.width = canvas.height = Math.round(canvas.clientWidth * Math.max(2, window.devicePixelRatio || 1)) || 88;
    faceOf(name, true).then(function (face) { paint(canvas, face, face, -0.3, 0.2, 1.06); });
  }

  var ROOM = 1.24;                       /* .coin canvas in styles.css is this much wider */
  var REST = { yaw: -0.34, pitch: 0.2 };
  var FLIP = 900;

  function stage(host) {
    var canvas = host.appendChild(document.createElement("canvas"));
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    var front = null;
    var back = null;
    var flipAt = 0;
    var yaw = REST.yaw, pitch = REST.pitch, toYaw = yaw, toPitch = pitch;
    var frame = 0;
    var last = 0;
    var wanted = "";

    function draw(now) {
      frame = 0;
      if (!front) return;
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      var ease = 1 - Math.exp(-dt * 7);
      yaw += (toYaw - yaw) * ease;
      pitch += (toPitch - pitch) * ease;
      var spin = 0;
      var lift = 0;
      if (back) {
        var t = Math.min(1, Math.max(0, (now - flipAt) / FLIP));
        spin = 3 * Math.PI * (1 - Math.pow(1 - t, 2.4));       /* one and a half turns */
        lift = 4 * t * (1 - t);
        if (t === 1) { front = back; back = null; spin = 0; }
      }
      canvas.style.transform = lift ? "translateY(" + (-22 * lift).toFixed(1) + "px)" : "";
      host.style.setProperty("--lift", lift.toFixed(3));
      var size = Math.round(canvas.clientWidth * Math.min(3, window.devicePixelRatio || 1));
      if (size && canvas.width !== size) canvas.width = canvas.height = size;
      if (size) paint(canvas, front, back || front, yaw + spin, pitch, ROOM);
      if (back || Math.abs(toYaw - yaw) + Math.abs(toPitch - pitch) > 0.002) wake();
    }
    function wake() { if (!frame) frame = requestAnimationFrame(draw); }

    /* Turns toward the pointer; on touch screens scrolling does the same. */
    function aim(x, y) {
      if (calm.matches) return;
      var box = host.getBoundingClientRect();
      if (box.bottom < -100 || box.top > window.innerHeight + 100) return;
      toYaw = Math.max(-0.5, Math.min(0.5, (x - box.left - box.width / 2) / 700));
      toPitch = Math.max(-0.34, Math.min(0.26, (y - box.top - box.height / 2) / 700));
      wake();
    }
    window.addEventListener("pointermove", function (event) { if (event.pointerType !== "touch") aim(event.clientX, event.clientY); }, { passive: true });
    window.addEventListener("scroll", function () {
      if (!window.matchMedia("(hover: hover)").matches) aim(host.getBoundingClientRect().left - 160, window.innerHeight * 0.55);
    }, { passive: true });
    window.addEventListener("resize", wake);

    return {
      show: function (name) {
        wanted = name;
        faceOf(name, false).then(function (face) {
          if (wanted !== name) return;
          if (!front || calm.matches) { front = face; back = null; }
          else {
            if (back) front = back;
            back = face;
            flipAt = last = performance.now();
          }
          wake();
        });
      },
      /* Models a coin ahead of time, so its flip starts without a hitch. */
      prepare: function (name) { faceOf(name, false); }
    };
  }

  return { still: still, stage: stage };
})();
