// ePortfolio effects: the fuzzy-fire theme.
// - A WebGL fire burns along the bottom of the screen. It is drawn at low
//   resolution and blurred (the "fuzzy" look), roars on the hero, settles
//   while you read, flares when you scroll fast and rises again at the end.
// - Flames rise off the letters of each hero title; the cursor leaves a heat trail.
// - Embers drift up through the page and fly off headings as they ignite.
// - Smooth scrolling, scroll reveals, a pinned sideways Skills section, a
//   burning timeline fuse, scroll-lit words, counters, a scroll-driven
//   enthalpy wheel, burn-away page transitions, card spotlight, magnetic
//   buttons, photo tilt, contents scrollspy and an image lightbox.
// Then the decision matrix and the payback calculator.
// No libraries. Each effect fails safe: if one breaks, the rest still run.

(() => {
  "use strict";
  const root = document.documentElement;
  const body = document.body;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
  const rand = (a, b) => a + Math.random() * (b - a);
  const safe = (name, fn) => {
    try { return fn(); } catch (err) { console.error("[fx:" + name + "]", err); return null; }
  };

  // ---------- Shared state, read once per frame ----------
  const S = { t: 0, y: scrollY, dy: 0, vy: 0, vw: innerWidth, vh: innerHeight, docH: root.scrollHeight, mx: -999, my: -999, mOn: false };
  const reads = [], writes = [], layouts = [];
  const onFrame = (read, write) => { if (read) reads.push(read); if (write) writes.push(write); };
  const onLayout = fn => layouts.push(fn);
  const relayout = () => {
    S.vw = innerWidth; S.vh = innerHeight;
    layouts.forEach(fn => safe("layout", fn));
    S.docH = root.scrollHeight;
  };
  let FIRE = null, EMB = null, SM = null;

  // Arriving from another page of the site: start with the screen on fire.
  const ARRIVED = safe("arrive", () => {
    const v = sessionStorage.getItem("fx-arrive");
    sessionStorage.removeItem("fx-arrive");
    return v === "1";
  }) === true;

  // ---------- Split titles into letters (the text itself is unchanged) ----------
  safe("split", () => {
    const split = el => {
      const host = el.closest("h1, h2, h3") || el;
      if (!host.hasAttribute("aria-label")) host.setAttribute("aria-label", host.textContent.replace(/\s+/g, " ").trim());
      const text = el.textContent;
      el.textContent = "";
      let i = 0;
      text.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(part)); return; }
        const w = document.createElement("span");
        w.className = "word";
        w.setAttribute("aria-hidden", "true");
        Array.from(part).forEach(c => {
          const s = document.createElement("span");
          s.className = "ch";
          s.textContent = c;
          s.style.setProperty("--i", i++);
          w.appendChild(s);
        });
        el.appendChild(w);
      });
      return i;
    };
    document.querySelectorAll(".hero [data-split], .hero [data-split-words]").forEach(el => {
      const n = split(el);
      el.style.setProperty("--stagger", Math.round(clamp(650 / Math.max(n, 1), 18, 55)) + "ms");
    });
    document.querySelectorAll("section h2").forEach(h => {
      const n = split(h);
      h.classList.add("ignite");
      h.style.setProperty("--stagger", Math.round(clamp(700 / Math.max(n, 1), 14, 32)) + "ms");
    });
    document.querySelectorAll(".hero .stat").forEach((el, k) => {
      el.classList.add("fade-up");
      el.style.setProperty("--d", (0.8 + k * 0.1).toFixed(2) + "s");
    });
  });

  // ---------- Heat: how big the fire is right now ----------
  const HEAT = { cur: 0, gain: 1, flare: 0, engulf: ARRIVED ? 1 : 0, engulfTo: 0, intro: ARRIVED ? 1 : 0, hero: .3, rest: .1, fin: .3, heroH: 1 };
  safe("heat", () => {
    const hero = document.querySelector(".hero");
    const base = !hero ? .2 : hero.classList.contains("hero-about") ? .33 : hero.classList.contains("hero-reflect") ? .3 : .27;
    onLayout(() => {
      HEAT.heroH = hero ? hero.offsetHeight : S.vh;
      const s = innerWidth < 700 ? .8 : 1;
      HEAT.hero = base * s; HEAT.rest = .088 * s; HEAT.fin = .27 * s;
    });
    onFrame(null, dt => {
      if (reduceMotion) { HEAT.cur = .16; HEAT.gain = 1; return; }
      HEAT.intro = Math.min(1, HEAT.intro + dt / 1.8);
      const hk = clamp(S.y / (HEAT.heroH * .9));
      let target = lerp(HEAT.hero, HEAT.rest, 1 - (1 - hk) * (1 - hk));
      const maxY = S.docH - S.vh;
      const fk = maxY > S.vh ? clamp(1 - (maxY - S.y) / (S.vh * .9)) : 0;
      target = Math.max(target, HEAT.fin * fk * fk);
      HEAT.flare = damp(HEAT.flare, clamp(Math.abs(S.vy) / 2600), 5, dt);
      target += HEAT.flare * .12;
      target *= 1 - Math.pow(1 - HEAT.intro, 3);
      HEAT.engulf = damp(HEAT.engulf, HEAT.engulfTo, HEAT.engulfTo > HEAT.engulf ? 4.5 : 1.5, dt);
      target = Math.max(target, HEAT.engulf * 1.5);
      HEAT.cur = damp(HEAT.cur, target, 3, dt);
      HEAT.gain = 1 + HEAT.flare * .25 + HEAT.engulf * .15;
    });
  });

  // ---------- The fire (WebGL fragment shader, drawn small then blurred) ----------
  FIRE = safe("fire", () => {
    const canvas = document.createElement("canvas");
    canvas.className = "fire";
    canvas.setAttribute("aria-hidden", "true");
    body.prepend(canvas);
    const opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" };
    let gl = null;
    try { gl = canvas.getContext("webgl", opts) || canvas.getContext("experimental-webgl", opts); } catch (err) { gl = null; }
    if (!gl) { canvas.remove(); return null; }

    const TRAIL = 16, TAPS = 12, MARGIN = 24;
    const taps = Array.from({ length: TAPS }, (_, i) => {
      const k = (i / (TAPS - 1)).toFixed(4), w = (1 - (i / (TAPS - 1)) * .8).toFixed(4);
      return "acc += texture2D(uMask, (rel + vec2(wob * uFlameLen * .5 * " + k + ", " + k + " * uFlameLen)) / uMaskRect.zw).a * " + w + ";";
    }).join("\n        ");
    const fs = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform vec4 uView;       // css width, css height, margin, scrollY
uniform float uTime;
uniform float uHeat;      // height of the fire, as a fraction of the screen
uniform float uGain;
uniform sampler2D uMask;  // the hero title's letters
uniform vec4 uMaskRect;   // where the mask sits in the page (css px)
uniform float uMaskOn;
uniform float uFlameLen;
uniform vec4 uTrail[${TRAIL}];  // cursor heat: x, y, radius, strength
uniform float uTrailOn;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(13.7, 7.1); a *= .5; }
  return v * 1.0667;
}
vec3 ramp(float h) {
  vec3 c = mix(vec3(0.), vec3(.36, .03, .01), smoothstep(0., .2, h));
  c = mix(c, vec3(.85, .16, .02), smoothstep(.14, .42, h));
  c = mix(c, vec3(1., .44, .07), smoothstep(.38, .64, h));
  c = mix(c, vec3(1., .73, .3), smoothstep(.6, .84, h));
  c = mix(c, vec3(1., .95, .82), smoothstep(.84, 1.05, h));
  return c;
}
void main() {
  vec2 f = gl_FragCoord.xy / uRes;
  vec2 css = vec2(f.x * uView.x, (1. - f.y) * uView.y) - uView.z;
  float vh = uView.y - 2. * uView.z;
  float t = uTime;

  // A wall of flame along the bottom edge.
  float hearth = 0.;
  float yy = ((vh - css.y) / vh) / max(uHeat, .001);
  if (yy < 2.4) {
    vec2 P = css / 230.;
    vec2 w = vec2(fbm(P + vec2(0., t * .45)), fbm(P + vec2(5.2, 1.3 + t * .6)));
    float n = fbm(vec2(P.x * 1.5, P.y) + (w - .5) * 1.8 + vec2(0., t * 1.15));
    float lat = noise(vec2(css.x / 380. + t * .06, t * .13 + 3.));
    float h = 1. - yy + (n - .5) * (.5 + yy * 1.3);
    hearth = clamp(h * (.55 + .7 * lat), 0., 1.);
  }

  // Flames rising off the hero title.
  float title = 0.;
  if (uMaskOn > .002) {
    vec2 doc = css + vec2(0., uView.w);
    vec2 rel = doc - uMaskRect.xy;
    if (rel.x > -60. && rel.x < uMaskRect.z + 60. && rel.y > -uFlameLen * 1.1 && rel.y < uMaskRect.w) {
      float wob = fbm(doc / 64. + vec2(0., t * 1.6)) - .5;
      float acc = 0.;
        ${taps}
      acc /= 6.;
      float tongue = fbm(vec2(doc.x / 36., doc.y / 52. + t * 2.3));
      title = acc * smoothstep(.22, .72, tongue + acc * .3) * uMaskOn;
    }
  }

  // Heat left behind by the cursor.
  float trail = 0.;
  if (uTrailOn > .5) {
    for (int i = 0; i < ${TRAIL}; i++) {
      vec4 q = uTrail[i];
      vec2 d = css - q.xy;
      d.y *= d.y < 0. ? .5 : 1.6;
      trail += q.w * exp(-dot(d, d) / max(q.z * q.z, 1.));
    }
    trail *= .45 + .9 * fbm(css / 30. + vec2(0., t * 2.6));
  }

  float heat = 1. - (1. - hearth) * (1. - clamp(title, 0., 1.)) * (1. - clamp(trail, 0., 1.));
  vec3 col = ramp(heat * uGain);
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;

    let prog, U = {}, tex;
    try {
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader compile failed");
        return s;
      };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link failed");
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const aLoc = gl.getAttribLocation(prog, "a");
      gl.enableVertexAttribArray(aLoc);
      gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
      ["uRes", "uView", "uTime", "uHeat", "uGain", "uMask", "uMaskRect", "uMaskOn", "uFlameLen", "uTrail", "uTrailOn"]
        .forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
      tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.uniform1i(U.uMask, 0);
    } catch (err) {
      canvas.remove();
      throw err;
    }

    let lost = false;
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; canvas.style.display = "none"; fallback(); });

    // Size: a fraction of CSS pixels. The blur hides the low resolution.
    let scale = innerWidth < 700 ? .3 : .38, cssW = 1, cssH = 1, dirty = true;
    const resize = () => {
      cssW = canvas.clientWidth || innerWidth + MARGIN * 2;
      cssH = canvas.clientHeight || innerHeight + MARGIN * 2;
      const w = Math.max(16, Math.round(cssW * scale)), h = Math.max(16, Math.round(cssH * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      dirty = true;
    };
    resize();
    onLayout(resize);

    // The hero title, drawn into a texture so flames can rise off each letter.
    const M = { ok: false, el: document.querySelector(".hero h1"), x: 0, y: 0, w: 1, h: 1, top0: 0, shift: 0, len: 100, on: 0, target: 0 };
    const mc = document.createElement("canvas");
    const mx = mc.getContext("2d");
    const build = () => {
      const el = M.el;
      if (!el || !mx) return;
      const sy = scrollY;
      const glyphs = [];
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, big = 0;
      const range = document.createRange();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const cs = getComputedStyle(n.parentElement);
        const size = parseFloat(cs.fontSize) || 16;
        const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const upper = cs.textTransform === "uppercase";
        mx.font = font;
        const str = n.nodeValue;
        for (let i = 0; i < str.length; i++) {
          if (/\s/.test(str[i])) continue;
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const r = range.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const ch = upper ? str[i].toUpperCase() : str[i];
          const asc = mx.measureText(ch).fontBoundingBoxAscent || size * .8;
          glyphs.push({ ch, font, x: r.left, y: r.top + sy + asc });
          x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right);
          y0 = Math.min(y0, r.top + sy); y1 = Math.max(y1, r.bottom + sy);
          big = Math.max(big, size);
        }
      }
      if (!glyphs.length) return;
      const pad = 24, ms = .5;
      M.x = x0 - pad; M.y = y0 - pad; M.w = x1 - x0 + pad * 2; M.h = y1 - y0 + pad * 2;
      mc.width = Math.max(2, Math.ceil(M.w * ms));
      mc.height = Math.max(2, Math.ceil(M.h * ms));
      mx.setTransform(ms, 0, 0, ms, -M.x * ms, -M.y * ms);
      mx.fillStyle = "#fff";
      mx.textBaseline = "alphabetic";
      glyphs.forEach(g => { mx.font = g.font; mx.fillText(g.ch, g.x, g.y); });
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mc);
      M.top0 = el.getBoundingClientRect().top + sy;
      M.shift = 0;
      M.len = big * .8;
      M.ok = true;
      M.target = 1;
      dirty = true;
    };
    const wait = ms => new Promise(res => setTimeout(res, ms));
    Promise.all([document.fonts ? document.fonts.ready : null, wait(reduceMotion ? 0 : 2700)]).then(() => safe("mask", build));
    let rebuild = 0;
    onLayout(() => {
      if (!M.ok) return;
      clearTimeout(rebuild);
      rebuild = setTimeout(() => safe("mask", build), 250);
    });

    // Cursor heat: a ring buffer of points that rise, spread and cool.
    const trail = new Float32Array(TRAIL * 4);
    const pts = [];
    let ti = 0, trailOn = false, slow = 0;
    const addPoint = (x, y, s, r) => { pts[ti] = { x, y, s, r }; ti = (ti + 1) % TRAIL; };

    const draw = () => {
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform4f(U.uView, cssW, cssH, MARGIN, S.y);
      gl.uniform1f(U.uTime, 40 + (S.t % 600));
      gl.uniform1f(U.uHeat, HEAT.cur);
      gl.uniform1f(U.uGain, HEAT.gain);
      gl.uniform4f(U.uMaskRect, M.x, M.y + M.shift, M.w, M.h);
      gl.uniform1f(U.uMaskOn, M.ok ? M.on : 0);
      gl.uniform1f(U.uFlameLen, M.len);
      gl.uniform4fv(U.uTrail, trail);
      gl.uniform1f(U.uTrailOn, trailOn ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    onFrame(() => {
      if (M.ok && S.y < HEAT.heroH * 1.1) M.shift = M.el.getBoundingClientRect().top + S.y - M.top0;
    }, dt => {
      if (lost) return;
      if (!reduceMotion) {
        // Drop the resolution a little if frames are slow.
        slow = dt > 1 / 40 ? slow + 1 : Math.max(0, slow - 2);
        if (slow > 45 && scale > .2) { scale = Math.max(.2, scale * .8); slow = 0; resize(); }
      }
      const hp = clamp(S.y / Math.max(1, HEAT.heroH));
      // Reduced motion: one still frame of glow, no flames on the title (they would not follow the page).
      M.on = reduceMotion ? 0 : damp(M.on, M.ok ? M.target * clamp(1 - hp * 1.3) : 0, 1.6, dt);
      trailOn = false;
      for (let i = 0; i < TRAIL; i++) {
        const p = pts[i];
        if (!p || p.s < .01) { trail[i * 4 + 3] = 0; continue; }
        p.y -= 80 * dt; p.r += 30 * dt; p.s *= Math.exp(-2.6 * dt);
        trail[i * 4] = p.x; trail[i * 4 + 1] = p.y; trail[i * 4 + 2] = p.r; trail[i * 4 + 3] = p.s;
        trailOn = true;
      }
      if (reduceMotion) { if (!dirty) return; dirty = false; }
      draw();
    });

    return {
      trail: (x, y, s, r) => addPoint(x, y, s, r),
      puff: (x, y) => addPoint(x, y, .9, 34),
    };
  });

  // No WebGL: a CSS fire that still follows the heat.
  function fallback() {
    safe("fire-fallback", () => {
      if (document.querySelector(".fire-fallback")) return;
      const f = document.createElement("div");
      f.className = "fire-fallback";
      f.setAttribute("aria-hidden", "true");
      body.prepend(f);
      onFrame(null, () => { f.style.transform = `scaleY(${clamp(HEAT.cur / .3, .25, 3).toFixed(3)})`; });
    });
  }
  if (!FIRE) fallback();

  // ---------- Embers (2D canvas, additive) ----------
  EMB = safe("embers", () => {
    if (reduceMotion) return null;
    const c = document.createElement("canvas");
    c.className = "embers";
    c.setAttribute("aria-hidden", "true");
    body.appendChild(c);
    const ctx = c.getContext("2d");
    if (!ctx) { c.remove(); return null; }
    const spr = document.createElement("canvas");
    spr.width = spr.height = 64;
    const sx = spr.getContext("2d");
    const g = sx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,248,230,1)");
    g.addColorStop(.15, "rgba(255,214,140,.95)");
    g.addColorStop(.36, "rgba(255,124,32,.5)");
    g.addColorStop(.7, "rgba(255,70,10,.12)");
    g.addColorStop(1, "rgba(255,60,0,0)");
    sx.fillStyle = g;
    sx.fillRect(0, 0, 64, 64);

    let W = 1, H = 1, acc = 0;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      c.width = Math.round(W * d); c.height = Math.round(H * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    size();
    onLayout(size);

    const P = [], MAX = 340;
    const spawn = (x, y, o = {}) => {
      if (P.length >= MAX) return;
      const p = {
        x, y,
        vx: o.vx != null ? o.vx : rand(-18, 18),
        vy: o.vy != null ? o.vy : -rand(40, 120),
        life: 0, max: o.life || rand(3, 7), s: o.size || rand(.8, 2.6),
        z: o.depth != null ? o.depth : rand(.25, 1),
        ph: rand(0, 6.28), fr: rand(1.1, 3), delay: o.delay || 0, doc: !!o.doc,
      };
      if (p.doc && !p.delay) { p.y -= S.y; p.doc = false; }
      P.push(p);
    };
    const burst = (x, y, n, o = {}) => {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2), v = rand(50, o.soft ? 150 : 300);
        spawn(x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, life: rand(.5, 1.4), size: rand(.7, 2), depth: 1 });
      }
    };
    const storm = () => {
      for (let i = 0; i < 110; i++) spawn(rand(0, W), H + rand(0, 80), { vx: rand(-70, 70), vy: -rand(350, 900), life: rand(.9, 1.8), size: rand(1, 3) });
    };

    onFrame(null, dt => {
      acc += dt * (4 + HEAT.cur * 60) * clamp(W / 1300, .45, 1.4);
      while (acc >= 1) { acc -= 1; spawn(rand(-20, W + 20), H + rand(4, 40)); }
      ctx.clearRect(0, 0, W, H);
      if (!P.length) return;
      ctx.globalCompositeOperation = "lighter";
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        if (p.delay > 0) {
          p.delay -= dt;
          if (p.delay > 0) continue;
          if (p.doc) { p.y -= S.y; p.doc = false; }
        }
        p.life += dt;
        if (p.life >= p.max || p.y < -50 || p.x < -80 || p.x > W + 80 || p.y > H + 120) { P.splice(i, 1); continue; }
        p.vx += Math.sin(p.ph + S.t * p.fr) * 40 * dt;
        p.vy -= 24 * dt;
        if (S.mOn) {
          const dx = p.x - S.mx, dy = p.y - S.my, d2 = dx * dx + dy * dy;
          if (d2 < 19600 && d2 > 1) {
            const d = Math.sqrt(d2), f = (1 - d / 140) * 1100 * dt;
            p.vx += dx / d * f; p.vy += dy / d * f;
          }
        }
        p.vx *= 1 - 1.3 * dt;
        p.vy *= 1 - .4 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt - S.dy * (.1 + p.z * .75);   // depth: embers drift past at different speeds as you scroll
        const k = p.life / p.max;
        const a = Math.min(1, p.life * 5) * (1 - k * k) * (.6 + .4 * Math.sin(p.life * 17 + p.ph));
        const r = p.s * (3.2 - k * 1.7) * (.6 + p.z * .6);
        ctx.globalAlpha = clamp(a);
        ctx.drawImage(spr, p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    });
    return { spawn, burst, storm };
  });

  // ---------- Scroll-lit words ("Why engineering") ----------
  safe("words", () => {
    const el = document.querySelector("[data-words]");
    if (!el) return;
    const hot = /^(hardware|code|firmware|embedded|systems|Electrical|Computer|Engineering)/;
    const text = el.textContent;
    el.textContent = "";
    const words = [];
    text.split(/(\s+)/).forEach(t => {
      if (!t) return;
      if (/^\s+$/.test(t)) { el.appendChild(document.createTextNode(t)); return; }
      const s = document.createElement("span");
      s.className = hot.test(t) ? "w hot" : "w";
      s.textContent = t;
      el.appendChild(s);
      words.push(s);
    });
    let shown = -1, k = 0;
    onFrame(() => {
      const r = el.getBoundingClientRect();
      const start = S.vh * .85, end = S.vh * .35;
      k = reduceMotion ? 1 : clamp((start - r.top) / (start - end + r.height * .6));
    }, () => {
      const m = Math.round(k * words.length);
      if (m === shown) return;
      for (let i = 0; i < words.length; i++) words[i].classList.toggle("lit", i < m);
      if (EMB && shown >= 0 && m > shown) {
        for (let i = shown; i < m; i++) {
          if (!words[i].classList.contains("hot")) continue;
          const r = words[i].getBoundingClientRect();
          for (let j = 0; j < 7; j++) EMB.spawn(r.left + rand(0, r.width), r.top + r.height * .55, { vy: -rand(40, 140), vx: rand(-30, 30), life: rand(.7, 1.6), size: rand(.7, 1.9), depth: 1 });
        }
      }
      shown = m;
    });
  });

  // ---------- Scroll reveal, igniting headings, section lines ----------
  safe("reveal", () => {
    const sel = [
      ".section-head > p:not([data-words])", ".split > div > h3", ".split > div > p", "section ul.ticks", "section ol", ".formula",
      ".card", "figure.shot", ".plain", ".mine", ".table-wrap", ".funnel", ".ewheel",
      ".tl-item", ".bento-item", ".work-row", ".reflect .q", ".reflect h3", ".reflect p", ".source", ".video",
      "section > .wrap > p", "section > .wrap > h3",
    ].join(",");
    const els = [];
    document.querySelectorAll(sel).forEach(el => {
      if (el.closest(".hero, .lightbox, .toc-bar")) return;
      if (el.parentElement.closest(".reveal")) return;   // only the outermost element animates
      el.classList.add("reveal");
      els.push(el);
    });
    const groups = new Map();
    els.forEach(el => {
      const p = el.parentElement, n = groups.get(p) || 0;
      el.style.setProperty("--d", (Math.min(n, 6) * .09).toFixed(2) + "s");
      groups.set(p, n + 1);
    });
    const heads = [...document.querySelectorAll("h2.ignite")];
    const secs = [...document.querySelectorAll("section")];
    const show = el => { el.classList.add("in"); el.dispatchEvent(new CustomEvent("revealed")); };

    // Embers fly off each heading as its letters ignite.
    heads.forEach(h => h.addEventListener("revealed", () => {
      if (!EMB) return;
      const words = h.querySelectorAll(".word");
      if (!words.length) return;
      let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
      words.forEach(w => {
        const q = w.getBoundingClientRect();
        l = Math.min(l, q.left); r = Math.max(r, q.right); t = Math.min(t, q.top); b = Math.max(b, q.bottom);
      });
      const n = Math.round(clamp((r - l) / 14, 10, 44));
      const span = h.querySelectorAll(".ch").length * (parseFloat(h.style.getPropertyValue("--stagger")) || 28) / 1000;
      for (let i = 0; i < n; i++) {
        const fx = Math.random();
        EMB.spawn(l + fx * (r - l), t + (b - t) * rand(.3, .85) + S.y, { doc: true, delay: .12 + fx * span, vy: -rand(50, 170), vx: rand(-35, 35), life: rand(.8, 2), size: rand(.8, 2.2), depth: 1 });
      }
    }, { once: true }));

    if (!("IntersectionObserver" in window) || reduceMotion) {
      els.concat(heads).forEach(show);
      secs.forEach(s => s.classList.add("lit"));
      return;
    }
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      show(e.target);
      io.unobserve(e.target);
    }), { threshold: .12, rootMargin: "0px 0px -6% 0px" });
    els.concat(heads).forEach(el => io.observe(el));
    const io2 = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add("lit");
      io2.unobserve(e.target);
    }), { rootMargin: "0px 0px -15% 0px" });
    secs.forEach(s => io2.observe(s));
  });

  // ---------- Count-up numbers (they always end on the exact original text) ----------
  safe("count", () => {
    document.querySelectorAll(".stat .num").forEach((el, idx) => {
      const original = el.textContent;
      const m = original.match(/\d[\d,]*(\.\d+)?/);
      if (!m || /→/.test(original) || reduceMotion) return;
      const target = parseFloat(m[0].replace(/,/g, ""));
      const decimals = m[1] ? m[1].length - 1 : 0;
      const comma = m[0].includes(",");
      const pre = original.slice(0, m.index), post = original.slice(m.index + m[0].length);
      const fmt = v => {
        let s = v.toFixed(decimals);
        if (comma) s = Number(s).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
        return pre + s + post;
      };
      el.textContent = fmt(0);
      const run = () => {
        const t0 = performance.now(), dur = 1900;
        const step = now => {
          const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
          el.textContent = k < 1 ? fmt(target * e) : original;
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      };
      const host = el.closest(".reveal");
      if (host && !host.classList.contains("in")) host.addEventListener("revealed", run, { once: true });
      else setTimeout(run, el.closest(".hero") ? 1000 + idx * 120 : 300);
    });
  });

  // ---------- Smooth wheel scrolling (mouse and trackpad only) ----------
  SM = safe("smooth", () => {
    if (!finePointer || reduceMotion) return null;
    root.classList.add("smooth");
    const st = { active: false, cur: scrollY, target: scrollY };
    const maxY = () => root.scrollHeight - innerHeight;
    addEventListener("wheel", e => {
      if (e.ctrlKey || e.defaultPrevented) return;
      if (body.classList.contains("lb-open")) { e.preventDefault(); return; }
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      let d = e.deltaY;
      if (e.deltaMode === 1) d *= 32; else if (e.deltaMode === 2) d *= innerHeight * .9;
      if (!st.active) st.cur = st.target = scrollY;
      st.target = clamp(st.target + d, 0, maxY());
      st.active = true;
    }, { passive: false });
    const keys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Spacebar"];
    addEventListener("keydown", e => { if (keys.includes(e.key)) st.active = false; }, { passive: true });
    addEventListener("pointerdown", () => { st.active = false; }, { passive: true });
    return {
      to(y) {
        if (!st.active) st.cur = scrollY;
        st.target = clamp(y, 0, maxY());
        st.active = true;
      },
      step(dt) {
        if (!st.active) return;
        st.cur = damp(st.cur, st.target, 9, dt);
        if (Math.abs(st.target - st.cur) < .4) { st.cur = st.target; st.active = false; }
        scrollTo(0, st.cur);
      },
    };
  });

  // In-page links glide to their section.
  safe("anchors", () => {
    document.addEventListener("click", e => {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = decodeURIComponent(a.getAttribute("href").slice(1));
      const el = id && document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      const y = el.getBoundingClientRect().top + scrollY - 130;   // same as scroll-padding-top
      if (SM) SM.to(y); else scrollTo({ top: y, behavior: reduceMotion ? "auto" : "smooth" });
      history.replaceState(null, "", "#" + id);
    });
  });

  // ---------- Page transitions: the page burns away, the next rises out of the smoke ----------
  safe("transitions", () => {
    const veil = document.querySelector(".veil");
    const norm = p => p.replace(/index\.html?$/, "");
    document.addEventListener("click", e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest("a[href]");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.protocol !== location.protocol || url.host !== location.host) return;
      if (norm(url.pathname) === norm(location.pathname)) {
        if (url.hash) return;
        e.preventDefault();                 // a link to the page you're on: go back to the top
        if (SM) SM.to(0); else scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
        return;
      }
      if (!/(\.html?|\/)$/.test(url.pathname)) return;
      e.preventDefault();
      if (reduceMotion) { location.href = url.href; return; }
      try { sessionStorage.setItem("fx-arrive", "1"); } catch (err) { /* private mode */ }
      body.classList.add("leaving");
      if (veil) veil.classList.add("leaving");
      HEAT.engulfTo = 1;
      if (EMB) EMB.storm();
      setTimeout(() => { location.href = url.href; }, 760);
    });
    addEventListener("pageshow", e => {
      if (!e.persisted) return;               // came back with the browser's back button
      body.classList.remove("leaving");
      if (veil) veil.classList.remove("leaving");
      HEAT.engulfTo = 0;
    });
  });

  // ---------- Nav: fire pill that follows the hover, shrink on scroll ----------
  safe("nav", () => {
    const nav = document.querySelector(".nav");
    const ul = nav && nav.querySelector("ul");
    if (!ul) return;
    const links = [...ul.querySelectorAll("a")];
    const active = ul.querySelector("a.active");
    const pill = document.createElement("span");
    pill.className = "nav-pill";
    pill.setAttribute("aria-hidden", "true");
    ul.prepend(pill);
    let on = null;
    const place = (a, instant) => {
      if (on) on.classList.remove("pill-on");
      on = a;
      if (!a) { pill.style.opacity = "0"; return; }
      if (instant) pill.style.transition = "none";
      pill.style.opacity = "1";
      pill.style.width = a.offsetWidth + "px";
      pill.style.transform = `translateX(${a.offsetLeft}px)`;
      a.classList.add("pill-on");
      if (instant) { void pill.offsetWidth; pill.style.transition = ""; }
    };
    place(active, true);
    links.forEach(a => a.addEventListener("pointerenter", () => place(a)));
    ul.addEventListener("pointerleave", () => place(active));
    onLayout(() => place(on || active, true));
    let scrolled = null;
    onFrame(null, () => {
      const s = S.y > 30;
      if (s !== scrolled) { nav.classList.toggle("scrolled", s); scrolled = s; }
    });
  });

  // ---------- Progress fuse along the top ----------
  safe("progress", () => {
    const bar = document.createElement("div");
    bar.className = "progress";
    bar.setAttribute("aria-hidden", "true");
    bar.appendChild(document.createElement("i"));
    body.appendChild(bar);
    let last = -1;
    onFrame(null, () => {
      const max = S.docH - S.vh;
      const p = max > 0 ? clamp(S.y / max) : 0;
      if (Math.abs(p - last) > .0005) { bar.style.setProperty("--p", p.toFixed(4)); last = p; }
    });
  });

  // ---------- Hero parallax ----------
  safe("hero", () => {
    const hero = document.querySelector(".hero");
    if (!hero || reduceMotion) return;
    let h = 1, last = -1;
    onLayout(() => { h = hero.offsetHeight || 1; });
    onFrame(null, () => {
      const k = clamp(S.y / h);
      if (Math.abs(k - last) > .001) { hero.style.setProperty("--hp", k.toFixed(4)); last = k; }
    });
  });

  // ---------- Skills: pin the section and slide the cards sideways ----------
  safe("pin", () => {
    // A large faint copy of each card's icon, as decoration behind the text.
    document.querySelectorAll(".bento-item .icon svg").forEach(svg => {
      const g = svg.cloneNode(true);
      g.classList.add("ghost");
      g.setAttribute("aria-hidden", "true");
      g.setAttribute("focusable", "false");
      svg.closest(".bento-item").appendChild(g);
    });
    const track = document.querySelector(".pin-track");
    if (!track) return;
    const sticky = track.querySelector(".pin-sticky");
    const row = track.querySelector(".hscroll");
    const meter = track.querySelector(".pin-meter");
    const cards = [...row.children];
    let on = false, dist = 0, top = 0, lastK = -1, centers = [];
    onLayout(() => {
      on = !reduceMotion && innerWidth > 900;
      if (!on) { track.style.height = ""; row.style.transform = ""; cards.forEach(c => c.style.removeProperty("--focus")); return; }
      const pad = parseFloat(getComputedStyle(row).paddingLeft) || 32;
      const last = cards[cards.length - 1];
      dist = Math.max(0, last.offsetLeft + last.offsetWidth - (innerWidth - pad));
      const h = Math.round(sticky.offsetHeight + dist) + "px";
      if (track.style.height !== h) track.style.height = h;
      top = track.getBoundingClientRect().top + scrollY;
      centers = cards.map(c => c.offsetLeft + c.offsetWidth / 2);
      lastK = -1;
    });
    onFrame(null, () => {
      if (!on) return;
      const k = dist > 0 ? clamp((S.y - top) / dist) : 0;
      if (Math.abs(k - lastK) < .0002) return;
      lastK = k;
      const x = -k * dist;
      row.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      if (meter) meter.style.setProperty("--sp", k.toFixed(4));
      const mid = S.vw / 2;
      cards.forEach((c, i) => c.style.setProperty("--focus", (1 - clamp(Math.abs(centers[i] + x - mid) / (S.vw * .62))).toFixed(3)));
    });
  });

  // ---------- Background timeline: a burning fuse ----------
  safe("fuse", () => {
    const tl = document.querySelector(".timeline");
    if (!tl) return;
    const items = [...tl.querySelectorAll(".tl-item")];
    let r = null, lastK = -1, offs = [];
    onLayout(() => { offs = items.map(it => it.offsetTop + 13); });
    onFrame(() => { r = tl.getBoundingClientRect(); }, () => {
      const mark = S.vh * .62;
      const k = reduceMotion ? 1 : clamp((mark - r.top - 12) / Math.max(1, r.height - 24));
      if (Math.abs(k - lastK) < .0005) return;
      tl.style.setProperty("--fp", k.toFixed(4));
      tl.style.setProperty("--fo", k > .002 && k < .998 ? "1" : "0");
      items.forEach((it, i) => {
        const lit = reduceMotion || r.top + offs[i] < mark;
        if (lit === it.classList.contains("lit")) return;
        it.classList.toggle("lit", lit);
        if (lit && EMB && lastK >= 0) EMB.burst(r.left + 20, r.top + offs[i], 16, { soft: true });
      });
      if (EMB && lastK >= 0 && k > .002 && k < .998) {
        const sy = r.top + 12 + k * (r.height - 24);
        const n = Math.min(5, 1 + Math.floor(Math.abs(k - lastK) * 300));
        for (let j = 0; j < n; j++) EMB.spawn(r.left + 20 + rand(-3, 3), sy, { vx: rand(-90, 90), vy: -rand(40, 170), life: rand(.35, .9), size: rand(.6, 1.6), depth: 1 });
      }
      lastK = k;
    });
  });

  // ---------- Project: the enthalpy wheel turns as you scroll ----------
  safe("wheel", () => {
    const g = document.querySelector(".ew-wheel");
    if (!g) return;
    let vis = true;
    if ("IntersectionObserver" in window) new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(g.ownerSVGElement);
    onFrame(null, () => {
      if (!vis) return;
      const a = (S.y * .35 + (reduceMotion ? 0 : S.t * 14)) % 360;
      g.setAttribute("transform", `rotate(${a.toFixed(2)} 160 160)`);
    });
  });

  // ---------- Project: contents scrollspy ----------
  safe("toc", () => {
    const links = [...document.querySelectorAll(".toc a[href^='#']")];
    if (!links.length) return;
    const pairs = links.map(a => [a, document.getElementById(a.getAttribute("href").slice(1))]).filter(p => p[1]);
    let cur = null, next = null, lastY = -1;
    onFrame(() => {
      if (S.y === lastY) return;
      lastY = S.y;
      next = null;
      for (const [a, s] of pairs) if (s.getBoundingClientRect().top < S.vh * .4) next = a;
    }, () => {
      if (next === cur) return;
      if (cur) cur.classList.remove("on");
      cur = next;
      if (!cur) return;
      cur.classList.add("on");
      const bar = cur.parentElement;
      bar.scrollTo({ left: cur.offsetLeft - bar.clientWidth / 2 + cur.offsetWidth / 2, behavior: "smooth" });
    });
  });

  // ---------- Ember cursor that leaves heat behind it ----------
  safe("cursor", () => {
    if (!finePointer || reduceMotion) return;
    const dot = document.createElement("div");
    dot.className = "ember-cursor";
    dot.setAttribute("aria-hidden", "true");
    body.appendChild(dot);
    let x = -100, y = -100, cx = -100, cy = -100, lx = -1e4, ly = -1e4;
    addEventListener("pointermove", e => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      x = S.mx = e.clientX; y = S.my = e.clientY; S.mOn = true;
      if (!dot.classList.contains("on")) { dot.classList.add("on"); cx = x; cy = y; }
      const d = Math.hypot(x - lx, y - ly);
      if (d > 18 && FIRE) { FIRE.trail(x, y, clamp(.25 + d / 160, .25, .6), 16); lx = x; ly = y; }
    }, { passive: true });
    addEventListener("pointerout", e => { if (!e.relatedTarget) { S.mOn = false; dot.classList.remove("on"); } }, { passive: true });
    const hot = "a, button, input, label, select, textarea, .img-box, summary";
    addEventListener("pointerover", e => { dot.classList.toggle("hot", !!(e.target.closest && e.target.closest(hot))); }, { passive: true });
    onFrame(null, dt => {
      cx = damp(cx, x, 26, dt); cy = damp(cy, y, 26, dt);
      dot.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
    });
  });

  // ---------- Sparks: click anywhere, hover the big buttons ----------
  safe("sparks", () => {
    if (!EMB) return;
    addEventListener("pointerdown", e => {
      if (e.button !== 0 || (e.target.closest && e.target.closest("input, select, textarea"))) return;
      EMB.burst(e.clientX, e.clientY, 18);
      if (FIRE) FIRE.puff(e.clientX, e.clientY);
    }, { passive: true });
    if (!finePointer) return;
    document.querySelectorAll(".circle, .work-row, .btn, .name-links a").forEach(el => el.addEventListener("pointerenter", () => {
      const r = (el.querySelector(".arrow") || el).getBoundingClientRect();
      EMB.burst(r.left + r.width / 2, r.top + r.height / 2, 8, { soft: true });
    }));
  });

  // ---------- Card spotlight + magnetic buttons + photo tilt ----------
  safe("pointer-fx", () => {
    if (!finePointer || reduceMotion) return;
    document.querySelectorAll(".card, figure.shot, .plain, .mine, .table-wrap, .bento-item, .work-row, .result, .stat, .source").forEach(el => {
      el.addEventListener("pointermove", e => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", Math.round(e.clientX - r.left) + "px");
        el.style.setProperty("--my", Math.round(e.clientY - r.top) + "px");
      });
      el.addEventListener("pointerleave", () => { el.style.setProperty("--mx", "-999px"); el.style.setProperty("--my", "-999px"); });
    });
    document.querySelectorAll(".circle, .btn, .name-links a").forEach(el => {
      const k = el.classList.contains("circle") ? .35 : .2;
      el.addEventListener("pointermove", e => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * k).toFixed(1)}px, ${((e.clientY - r.top - r.height / 2) * k).toFixed(1)}px)`;
      });
      el.addEventListener("pointerleave", () => {
        el.style.transition = "transform .6s cubic-bezier(.2,.8,.2,1)";
        el.style.transform = "";
        setTimeout(() => { el.style.transition = ""; }, 600);
      });
    });
    const frame = document.querySelector(".photo-frame");
    if (frame) {
      const glare = frame.querySelector(".photo-glare");
      frame.addEventListener("pointermove", e => {
        const r = frame.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        frame.style.transform = `rotateY(${((px - .5) * 14).toFixed(2)}deg) rotateX(${((.5 - py) * 14).toFixed(2)}deg) scale(1.02)`;
        if (glare) { glare.style.setProperty("--gx", px * 100 + "%"); glare.style.setProperty("--gy", py * 100 + "%"); }
      });
      frame.addEventListener("pointerleave", () => { frame.style.transform = ""; });
    }
  });

  // ---------- Lightbox for figures ----------
  safe("lightbox", () => {
    const figs = document.querySelectorAll("figure.shot");
    if (!figs.length) return;
    const box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.innerHTML = '<button class="lb-close" type="button" aria-label="Close">×</button><figure><img alt=""><figcaption></figcaption></figure>';
    body.appendChild(box);
    const img = box.querySelector("img"), cap = box.querySelector("figcaption"), closeBtn = box.querySelector(".lb-close");
    let opener = null;
    const close = () => {
      if (!box.classList.contains("open")) return;
      box.classList.remove("open");
      body.classList.remove("lb-open");
      if (opener) opener.focus({ preventScroll: true });
    };
    box.addEventListener("click", e => { if (e.target === box || e.target === closeBtn) close(); });
    addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    figs.forEach(f => {
      const im = f.querySelector("img");
      if (!im) return;
      const wrap = document.createElement("div");
      wrap.className = "img-box";
      im.replaceWith(wrap);
      wrap.appendChild(im);
      wrap.tabIndex = 0;
      wrap.setAttribute("role", "button");
      const open = () => {
        img.src = im.currentSrc || im.src;
        img.alt = im.alt;
        const fc = f.querySelector("figcaption");
        cap.innerHTML = fc ? fc.innerHTML : "";
        opener = wrap;
        box.classList.add("open");
        body.classList.add("lb-open");
        closeBtn.focus({ preventScroll: true });
      };
      wrap.addEventListener("click", open);
      wrap.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
  });

  // ---------- Layout changes ----------
  let rT = 0;
  const later = () => { clearTimeout(rT); rT = setTimeout(relayout, 120); };
  addEventListener("resize", later);
  addEventListener("load", relayout);
  if (document.fonts) document.fonts.ready.then(relayout);
  if ("ResizeObserver" in window) {
    let first = true;
    new ResizeObserver(() => { if (first) { first = false; return; } later(); }).observe(body);
  }
  relayout();

  // ---------- The loop: scroll, measure, then draw ----------
  const dead = new Set();
  const run = (fn, dt) => {
    if (dead.has(fn)) return;
    try { fn(dt); } catch (err) { dead.add(fn); console.error("[fx:frame]", err); }
  };
  let last = performance.now();
  const frame = now => {
    const dt = clamp((now - last) / 1000, .001, .05);
    last = now;
    S.t += dt;
    if (SM) run(SM.step, dt);
    const y = scrollY;
    S.dy = y - S.y;
    S.y = y;
    S.vy = damp(S.vy, S.dy / dt, 12, dt);
    for (const f of reads) run(f, dt);
    for (const f of writes) run(f, dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add("loaded")));
  root.classList.add("fx-ready");
})();

// ---------- Weighted decision matrix (raw scores from Design Report 3) ----------
(() => {
  const root = document.getElementById("wdm");
  if (!root) return;

  const criteria = ["Payback", "Energy saved", "CO₂ cut", "Fits building", "Air quality"];
  const options = [
    { name: "Enthalpy wheel",           raw: [8, 9, 10, 3, 6] },
    { name: "HP-RAL (heat-pump loop)",  raw: [3, 8, 8, 5, 10] },
    { name: "Recirculation control",    raw: [4, 3, 3, 8, 8] },
    { name: "Whirlpool recovery",       raw: [2, 4, 4, 5, 8] },
  ];
  const presets = {
    "Our weights":        [25, 20, 20, 20, 15],
    "Cost first":         [35, 15, 15, 25, 10],
    "Energy first":       [20, 30, 25, 15, 10],
    "Air quality first":  [20, 15, 15, 15, 35],
  };

  const sliderBox = root.querySelector(".sliders");
  const presetBox = root.querySelector(".presets");
  const barBox = root.querySelector(".bars");
  const note = root.querySelector(".wdm-note");

  const sliders = criteria.map((c, i) => {
    const row = document.createElement("label");
    row.className = "slider-row";
    row.innerHTML = `<span>${c}</span><input type="range" min="0" max="50" step="5"><output></output>`;
    sliderBox.appendChild(row);
    const input = row.querySelector("input");
    input.addEventListener("input", () => { markPreset(null); render(); });
    return { input, out: row.querySelector("output") };
  });

  Object.entries(presets).forEach(([name, w]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = name; b.dataset.name = name;
    b.addEventListener("click", () => { setWeights(w); markPreset(name); render(); });
    presetBox.appendChild(b);
  });

  const barRows = options.map(o => {
    const row = document.createElement("div");
    row.className = "bar-row";
    row.innerHTML = `<div class="top"><span class="nm">${o.name}</span><b>0.00</b></div><div class="bar-track"><div class="bar-fill"></div></div>`;
    barBox.appendChild(row);
    return row;
  });

  function setWeights(w) { sliders.forEach((s, i) => s.input.value = w[i]); }
  function markPreset(name) {
    presetBox.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.name === name));
  }

  function render() {
    const w = sliders.map(s => +s.input.value);
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    sliders.forEach((s, i) => s.out.textContent = Math.round(w[i] / sum * 100) + "%");
    const totals = options.map(o => o.raw.reduce((acc, r, i) => acc + r * w[i] / sum, 0));
    const best = Math.max(...totals);
    totals.forEach((t, i) => {
      const row = barRows[i];
      row.querySelector("b").textContent = t.toFixed(2) + " / 10";
      row.querySelector(".bar-fill").style.width = (t * 10) + "%";
      const isBest = Math.abs(t - best) < 1e-9;
      row.classList.toggle("lead-row", isBest);
      row.querySelector(".nm").innerHTML = options[i].name + (isBest ? '<span class="crown">highest</span>' : "");
    });
    const winner = options[totals.indexOf(best)].name;
    note.textContent = winner.startsWith("Enthalpy")
      ? "The enthalpy wheel stays on top for most weightings. Only a heavy weight on air quality changes the result."
      : `With these weights, ${winner} scores highest.`;
  }

  setWeights(presets["Our weights"]);
  markPreset("Our weights");
  render();
})();

// ---------- Prototype 2 calculator (same method as Design Report 4) ----------
(() => {
  const root = document.getElementById("calc");
  if (!root) return;
  const $ = id => root.querySelector(id);
  const ins = {
    flow: $("#c-flow"), eff: $("#c-eff"), dT: $("#c-dt"), hours: $("#c-hours"), cost: $("#c-cost"), price: $("#c-price"),
  };
  const fmt = (n, d = 0) => n.toLocaleString("en-CA", { minimumFractionDigits: d, maximumFractionDigits: d });

  function render() {
    const V = +ins.flow.value, eps = +ins.eff.value / 100, dT = +ins.dT.value;
    const hrs = +ins.hours.value, cost = +ins.cost.value, price = +ins.price.value;
    $("#o-flow").textContent = V.toFixed(1) + " m³/s";
    $("#o-eff").textContent = Math.round(eps * 100) + "%";
    $("#o-dt").textContent = dT + " °C";
    $("#o-hours").textContent = fmt(hrs) + " h";
    $("#o-cost").textContent = "$" + fmt(cost / 1000) + "k";
    $("#o-price").textContent = "$" + price.toFixed(2);

    const m = 1.2 * V;                 // kg/s  (air density 1.2 kg/m³)
    const Q = m * 1.005 * eps * dT;    // kW
    const E = Q * hrs;                 // kWh / year
    const savings = E * price;         // $ / year
    const payback = savings > 0 ? cost / savings : Infinity;
    const co2 = E * 0.018;             // kg / year, BC grid factor used in the report

    $("#r-power").textContent = fmt(Q, 1) + " kW";
    $("#r-energy").textContent = fmt(E) + " kWh";
    $("#r-money").textContent = "$" + fmt(savings);
    $("#r-payback").textContent = isFinite(payback) ? payback.toFixed(2) + " yrs" : "—";
    $("#r-co2").textContent = fmt(co2) + " kg";
    const pb = $("#r-payback").closest(".result");
    pb.classList.toggle("ok", payback < 5);
    pb.classList.toggle("no", payback >= 5);
    $("#r-verdict").textContent = payback < 5
      ? "Payback under 5 years: meets REQ-02."
      : "Payback of 5 years or more: does not meet REQ-02.";
  }
  Object.values(ins).forEach(i => i.addEventListener("input", render));
  root.querySelector("#c-reset").addEventListener("click", () => {
    ins.flow.value = 1; ins.eff.value = 60; ins.dT.value = 22; ins.hours.value = 2500; ins.cost.value = 15000; ins.price.value = 0.10;
    render();
  });
  render();
})();
