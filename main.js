// ePortfolio effects: page-load text animation, scroll reveals, heat-flow
// particles, cursor glow, card spotlight, magnetic buttons, photo tilt,
// counters, timeline fill, scroll-lit words, section scrollspy and an image
// lightbox. Then the decision matrix and the payback calculator.
// No libraries needed.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;

// ---------- Split text into letters / words (text itself is unchanged) ----------
(() => {
  const split = (el, mode) => {
    const text = el.textContent;
    el.setAttribute("aria-label", text.trim());
    el.textContent = "";
    const parts = mode === "words" ? text.split(/(\s+)/) : Array.from(text);
    let i = 0;
    parts.forEach(p => {
      if (mode === "words" && /^\s+$/.test(p)) { el.appendChild(document.createTextNode(p)); return; }
      const s = document.createElement("span");
      s.className = mode === "words" ? "wd" : "ch";
      s.textContent = p;
      s.setAttribute("aria-hidden", "true");
      s.style.setProperty("--i", i++);
      el.appendChild(s);
    });
  };
  document.querySelectorAll("[data-split]").forEach(el => split(el, "chars"));
  document.querySelectorAll("[data-split-words]").forEach(el => split(el, "words"));
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("loaded")));
})();

// ---------- Scroll progress bar, cursor glow, nav ----------
(() => {
  const bar = document.createElement("div");
  bar.className = "progress";
  document.body.appendChild(bar);
  const nav = document.querySelector(".nav");
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    nav && nav.classList.toggle("scrolled", scrollY > 30);
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Sliding pill behind the active nav link
  const ul = nav && nav.querySelector("ul");
  const active = ul && ul.querySelector("a.active");
  if (ul && active) {
    const pill = document.createElement("span");
    pill.className = "nav-pill";
    ul.appendChild(pill);
    const place = a => { pill.style.left = a.offsetLeft + "px"; pill.style.width = a.offsetWidth + "px"; };
    place(active);
    addEventListener("resize", () => place(active));
    if (document.fonts) document.fonts.ready.then(() => place(active));
  }

  if (!finePointer || reduceMotion) return;
  const glow = document.createElement("div");
  glow.className = "cursor-glow";
  document.body.appendChild(glow);
  let x = innerWidth / 2, y = innerHeight / 2, gx = x, gy = y;
  addEventListener("pointermove", e => { x = e.clientX; y = e.clientY; document.body.classList.add("has-cursor"); }, { passive: true });
  document.addEventListener("pointerleave", () => document.body.classList.remove("has-cursor"));
  const tick = () => {
    gx += (x - gx) * .12; gy += (y - gy) * .12;
    glow.style.transform = `translate(${gx}px, ${gy}px)`;
    requestAnimationFrame(tick);
  };
  tick();
})();

// ---------- Scroll reveal with stagger ----------
(() => {
  const sel = [
    ".section-head", "section h2", ".card", "figure.shot", ".plain", ".mine", ".table-wrap", ".funnel",
    ".tl-item", ".bento-item", ".work-row", ".reflect", ".video", ".source", ".split > div", ".grid > div",
    "section h3", "section .lead", "section > .wrap > p", ".hero-project .stat", "section ol"
  ].join(",");
  const els = [];
  document.querySelectorAll(sel).forEach(el => {
    if (el.closest(".hero-about, .lightbox, .toc-bar")) return;
    if (el.parentElement.closest(".reveal")) return;   // only the outermost element animates
    el.classList.add("reveal");
    els.push(el);
  });
  // Stagger siblings
  const groups = new Map();
  els.forEach(el => {
    const p = el.parentElement;
    const n = groups.get(p) || 0;
    el.style.setProperty("--d", Math.min(n, 6) * 0.09 + "s");
    groups.set(p, n + 1);
  });
  if (!("IntersectionObserver" in window) || reduceMotion) { els.forEach(e => e.classList.add("in")); return; }
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      e.target.dispatchEvent(new CustomEvent("revealed"));
      io.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  els.forEach(e => io.observe(e));
})();

// ---------- Count-up numbers (ends on the exact original text) ----------
(() => {
  document.querySelectorAll(".stat .num").forEach(el => {
    const original = el.textContent;
    const m = original.match(/\d[\d,]*(\.\d+)?/);
    if (!m || /→/.test(original)) return;
    const target = parseFloat(m[0].replace(/,/g, ""));
    const decimals = m[1] ? m[1].length - 1 : 0;
    const comma = m[0].includes(",");
    const pre = original.slice(0, m.index), post = original.slice(m.index + m[0].length);
    const fmt = v => {
      let s = v.toFixed(decimals);
      if (comma) s = Number(s).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      return pre + s + post;
    };
    if (reduceMotion) return;
    el.textContent = fmt(0);
    const run = () => {
      const t0 = performance.now(), dur = 1800;
      const step = now => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        el.textContent = k < 1 ? fmt(target * e) : original;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const host = el.closest(".reveal");
    if (host && !host.classList.contains("in")) host.addEventListener("revealed", run, { once: true });
    else setTimeout(run, 600);
  });
})();

// ---------- Card spotlight + magnetic buttons + photo tilt ----------
(() => {
  if (!finePointer || reduceMotion) return;
  document.querySelectorAll(".card, figure.shot, .plain, .mine, .table-wrap, .bento-item, .work-row, .result").forEach(el => {
    el.addEventListener("pointermove", e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", e.clientX - r.left + "px");
      el.style.setProperty("--my", e.clientY - r.top + "px");
    });
    el.addEventListener("pointerleave", () => { el.style.setProperty("--mx", "-999px"); el.style.setProperty("--my", "-999px"); });
  });

  document.querySelectorAll(".circle, .btn, .name-links a").forEach(el => {
    const strength = el.classList.contains("circle") ? 0.35 : 0.2;
    el.addEventListener("pointermove", e => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${dx * strength}px, ${dy * strength}px)`;
    });
    el.addEventListener("pointerleave", () => {
      el.style.transition = "transform .6s cubic-bezier(.2,.8,.2,1)";
      el.style.transform = "";
      setTimeout(() => (el.style.transition = ""), 600);
    });
  });

  const frame = document.querySelector(".photo-frame");
  if (frame) {
    const glare = frame.querySelector(".photo-glare");
    frame.addEventListener("pointermove", e => {
      const r = frame.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      frame.style.transform = `rotateY(${(px - .5) * 14}deg) rotateX(${(.5 - py) * 14}deg) scale(1.02)`;
      if (glare) { glare.style.setProperty("--gx", px * 100 + "%"); glare.style.setProperty("--gy", py * 100 + "%"); }
    });
    frame.addEventListener("pointerleave", () => (frame.style.transform = ""));
  }
})();

// ---------- Heat-flow particles in the hero ----------
// Top stream = warm exhaust flowing right and cooling; bottom stream = cold
// intake flowing left and warming. The same idea as the enthalpy wheel.
(() => {
  const canvas = document.querySelector(".hero-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const host = canvas.parentElement;
  const warm = [255, 145, 82], cool = [79, 209, 255], violet = [167, 123, 255];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  let w, h, dpr, parts = [], mouse = { x: -1e4, y: -1e4 }, running = true, visible = true;

  const spawn = p => {
    p.dir = Math.random() < .5 ? 1 : -1;
    p.x = p.dir > 0 ? -20 - Math.random() * w * .5 : w + 20 + Math.random() * w * .5;
    const band = p.dir > 0 ? [.12, .5] : [.5, .9];
    p.y0 = h * (band[0] + Math.random() * (band[1] - band[0]));
    p.y = p.y0;
    p.v = .5 + Math.random() * 1.3;
    p.r = .6 + Math.random() * 1.8;
    p.ph = Math.random() * Math.PI * 2;
    p.amp = 6 + Math.random() * 22;
    p.vy = 0;
    return p;
  };
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = host.clientWidth; h = host.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(220, Math.round(w * h / 7000));
    parts = Array.from({ length: n }, () => { const p = spawn({}); p.x = Math.random() * w; return p; });
  };
  resize();
  addEventListener("resize", resize);
  host.addEventListener("pointermove", e => { const r = host.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
  host.addEventListener("pointerleave", () => { mouse.x = mouse.y = -1e4; });
  if ("IntersectionObserver" in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(host);
  document.addEventListener("visibilitychange", () => { running = !document.hidden; });

  let t = 0;
  const frame = () => {
    requestAnimationFrame(frame);
    if (!running || !visible) return;
    t += 1;
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (const p of parts) {
      p.x += p.v * p.dir;
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
      if (d2 < 16000) { const f = (16000 - d2) / 16000; p.vy += (dy > 0 ? 1 : -1) * f * 1.6; }
      p.vy *= .9;
      p.y0 += p.vy;
      p.y = p.y0 + Math.sin(p.x * .008 + p.ph + t * .01) * p.amp;
      const prog = Math.max(0, Math.min(1, p.dir > 0 ? p.x / w : 1 - p.x / w));
      const c = p.dir > 0
        ? (prog < .5 ? mix(warm, violet, prog * 2) : mix(violet, cool, (prog - .5) * 2))
        : (prog < .5 ? mix(cool, violet, prog * 2) : mix(violet, warm, (prog - .5) * 2));
      const a = .55 * Math.sin(Math.PI * Math.min(1, Math.max(0, p.dir > 0 ? p.x / w : 1 - p.x / w)) ) + .1;
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      if ((p.dir > 0 && p.x > w + 30) || (p.dir < 0 && p.x < -30)) spawn(p);
    }
  };
  if (reduceMotion) { for (let i = 0; i < 60; i++) { parts.forEach(p => (p.x += p.v * p.dir * 8)); } }
  frame();
})();

// ---------- Scroll-lit words ("Why engineering") ----------
(() => {
  const el = document.querySelector("[data-words]");
  if (!el) return;
  const text = el.textContent;
  el.textContent = "";
  const hot = /^(hardware|code|firmware|embedded|systems|Electrical|Computer|Engineering)/;
  const words = text.split(/(\s+)/).map(t => {
    if (/^\s+$/.test(t)) { el.appendChild(document.createTextNode(t)); return null; }
    const s = document.createElement("span");
    s.className = "w";
    s.textContent = t;
    if (hot.test(t)) s.dataset.hot = "1";
    el.appendChild(s);
    return s;
  }).filter(Boolean);
  const update = () => {
    const r = el.getBoundingClientRect();
    const start = innerHeight * .85, end = innerHeight * .35;
    const k = reduceMotion ? 1 : Math.max(0, Math.min(1, (start - r.top) / (start - end + r.height * .6)));
    const n = Math.round(k * words.length);
    words.forEach((s, i) => {
      s.classList.toggle("lit", i < n);
      s.classList.toggle("hot", i < n && s.dataset.hot === "1");
    });
  };
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();

// ---------- Timeline fill ----------
(() => {
  const tl = document.querySelector(".timeline");
  if (!tl) return;
  const fill = document.createElement("div");
  fill.className = "tl-fill";
  tl.prepend(fill);
  const items = tl.querySelectorAll(".tl-item");
  const update = () => {
    const r = tl.getBoundingClientRect();
    const mark = innerHeight * .6;
    const k = Math.max(0, Math.min(1, (mark - r.top) / r.height));
    fill.style.height = `calc(${k * 100}% - ${k * 16}px)`;
    items.forEach(it => it.classList.toggle("lit", it.getBoundingClientRect().top + 12 < mark));
  };
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();

// ---------- Section scrollspy for the project contents bar ----------
(() => {
  const links = [...document.querySelectorAll(".toc a[href^='#']")];
  if (!links.length) return;
  const map = new Map(links.map(a => [a.getAttribute("href").slice(1), a]));
  const secs = [...map.keys()].map(id => document.getElementById(id)).filter(Boolean);
  const update = () => {
    let cur = null;
    secs.forEach(s => { if (s.getBoundingClientRect().top < innerHeight * .4) cur = s.id; });
    links.forEach(a => a.classList.remove("on"));
    const a = cur && map.get(cur);
    if (a) {
      a.classList.add("on");
      const bar = a.parentElement;
      const target = a.offsetLeft - bar.clientWidth / 2 + a.offsetWidth / 2;
      if (Math.abs(bar.scrollLeft - target) > 4) bar.scrollTo({ left: target, behavior: "smooth" });
    }
  };
  addEventListener("scroll", update, { passive: true });
  update();
})();

// ---------- Lightbox for figures ----------
(() => {
  const figs = document.querySelectorAll("figure.shot");
  if (!figs.length) return;
  const box = document.createElement("div");
  box.className = "lightbox";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.innerHTML = '<button class="lb-close" type="button" aria-label="Close">×</button><figure><img alt=""><figcaption></figcaption></figure>';
  document.body.appendChild(box);
  const img = box.querySelector("img"), cap = box.querySelector("figcaption");
  const close = () => box.classList.remove("open");
  box.addEventListener("click", e => { if (e.target === box || e.target.classList.contains("lb-close")) close(); });
  addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  figs.forEach(f => {
    const im = f.querySelector("img");
    if (!im) return;
    const wrap = document.createElement("div");
    wrap.className = "img-box";
    im.replaceWith(wrap);
    wrap.appendChild(im);
    wrap.tabIndex = 0;
    const open = () => {
      img.src = im.currentSrc || im.src;
      img.alt = im.alt;
      const fc = f.querySelector("figcaption");
      cap.innerHTML = fc ? fc.innerHTML : "";
      box.classList.add("open");
    };
    wrap.addEventListener("click", open);
    wrap.addEventListener("keydown", e => { if (e.key === "Enter") open(); });
  });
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
