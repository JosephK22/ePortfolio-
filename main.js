// ePortfolio effects: a soft, blurred fire-coloured theme.
// - Behind the page, large blurred glows in fire colours drift slowly. They
//   are brightest on the hero, dim while you read, swell a little when you
//   scroll fast and warm up again at the end. A faint warm gradient follows
//   the cursor.
// - Soft out-of-focus motes float through the page at different depths.
// - Smooth scrolling, scroll reveals, a pinned sideways Skills section, a
//   timeline line that fills as you scroll, scroll-lit words, counters, a scroll-driven
//   enthalpy wheel, page transitions, card spotlight, magnetic buttons,
//   photo tilt, contents scrollspy and an image lightbox.
// - Projects page: animated covers built from each project's data, filters,
//   a detail sheet that grows out of each card, and two charts.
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
  let SM = null;

  // Arriving from another page of the site: the glow starts bright and settles.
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

  // ---------- The glow: blurred fire-coloured light behind the page ----------
  // The glows are in the HTML and drift on their own (CSS). This sets how
  // bright they are and shifts them a little as you move down the page.
  const GLOW = { cur: ARRIVED ? 1.6 : 0, leave: 0, flare: 0, heroH: 1 };
  safe("glow", () => {
    const el = document.querySelector(".glow");
    if (!el) return;
    const hero = document.querySelector(".hero");
    onLayout(() => { GLOW.heroH = hero ? hero.offsetHeight : S.vh; });
    let lastG = -1, lastP = -1, lastV = -1;
    onFrame(null, dt => {
      const maxY = S.docH - S.vh;
      const hk = clamp(S.y / (GLOW.heroH * .9));
      let target = lerp(1, .62, hk * hk * (3 - 2 * hk));                     // dims as you leave the hero
      const fk = maxY > S.vh ? clamp(1 - (maxY - S.y) / (S.vh * .9)) : 0;
      target = Math.max(target, lerp(.62, .9, fk * fk));                       // warms up again at the end
      GLOW.flare = reduceMotion ? 0 : damp(GLOW.flare, clamp(Math.abs(S.vy) / 3200), 3, dt);
      target += GLOW.flare * .22 + GLOW.leave * .9;
      GLOW.cur = reduceMotion ? target : damp(GLOW.cur, target, 2, dt);
      const p = maxY > 0 ? clamp(S.y / maxY) : 0;
      if (Math.abs(GLOW.cur - lastG) > .002) { el.style.setProperty("--glow", GLOW.cur.toFixed(3)); lastG = GLOW.cur; }
      if (Math.abs(p - lastP) > .0005) { el.style.setProperty("--gp", p.toFixed(4)); lastP = p; }
      if (Math.abs(GLOW.flare - lastV) > .002) { el.style.setProperty("--gv", GLOW.flare.toFixed(3)); lastV = GLOW.flare; }
    });
  });

  // ---------- Motes (2D canvas, additive) ----------
  // Soft, out-of-focus specks of warm light that float at different depths
  // and drift past at different speeds as you scroll.
  safe("motes", () => {
    if (reduceMotion) return;
    const c = document.createElement("canvas");
    c.className = "motes";
    c.setAttribute("aria-hidden", "true");
    body.appendChild(c);
    const ctx = c.getContext("2d");
    if (!ctx) { c.remove(); return; }
    const sprite = stops => {
      const s = document.createElement("canvas");
      s.width = s.height = 64;
      const sx = s.getContext("2d");
      const g = sx.createRadialGradient(32, 32, 0, 32, 32, 32);
      stops.forEach(([o, col]) => g.addColorStop(o, col));
      sx.fillStyle = g;
      sx.fillRect(0, 0, 64, 64);
      return s;
    };
    const soft = sprite([[0, "rgba(255,206,150,.9)"], [.45, "rgba(255,160,80,.55)"], [.78, "rgba(255,110,40,.14)"], [1, "rgba(255,90,30,0)"]]);

    let W = 1, H = 1, moteN = 0;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      c.width = Math.round(W * d); c.height = Math.round(H * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      moteN = Math.round(clamp(W * H / 46000, 10, 30));
    };
    size();
    onLayout(size);

    const B = [];
    const mote = fresh => {
      const z = Math.random();
      return {
        x: rand(0, W), y: rand(0, H), z,
        vx: rand(-5, 5), vy: -rand(4, 12) * (.5 + z),
        r: 3 + z * z * 15, a: rand(.07, .2) * (1.15 - z * .45),
        life: fresh ? rand(0, 9) : 0, max: rand(11, 19), ph: rand(0, 6.28),
      };
    };

    onFrame(null, dt => {
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      while (B.length < moteN) B.push(mote(true));
      if (B.length > moteN) B.length = moteN;
      const gk = .55 + .45 * clamp(GLOW.cur, 0, 1.4);
      for (let i = 0; i < B.length; i++) {
        let p = B[i];
        p.life += dt;
        if (p.life >= p.max) { p = B[i] = mote(false); }
        p.x += (p.vx + Math.sin(S.t * .35 + p.ph) * 5) * dt;
        p.y += p.vy * dt - S.dy * (.12 + p.z * .7);
        if (S.mOn) {
          const dx = p.x - S.mx, dy = p.y - S.my, d2 = dx * dx + dy * dy;
          if (d2 < 32400 && d2 > 1) { const d = Math.sqrt(d2), f = (1 - d / 180) * 70 * dt; p.x += dx / d * f; p.y += dy / d * f; }
        }
        if (p.y < -40) p.y += H + 80; else if (p.y > H + 40) p.y -= H + 80;
        if (p.x < -40) p.x += W + 80; else if (p.x > W + 40) p.x -= W + 80;
        const env = Math.min(1, p.life / 2.5) * Math.min(1, (p.max - p.life) / 3.5);
        ctx.globalAlpha = clamp(p.a * env * gk * (.8 + .2 * Math.sin(S.t * .7 + p.ph)));
        ctx.drawImage(soft, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    });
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
      shown = m;
    });
  });

  // ---------- Scroll reveal, igniting headings, section lines ----------
  safe("reveal", () => {
    const sel = [
      ".section-head > p:not([data-words])", ".split > div > h3", ".split > div > p", "section ul.ticks", "section ol", ".formula",
      ".card", "figure.shot", ".plain", ".mine", ".table-wrap", ".funnel", ".ewheel",
      ".tl-item", ".bento-item", ".work-row", ".reflect .q", ".reflect h3", ".reflect p", ".source", ".video",
      "section > .wrap > p", "section > .wrap > h3", ".pcard", ".chart-card", ".filters",
    ].join(",");
    const els = [];
    document.querySelectorAll(sel).forEach(el => {
      if (el.closest(".hero, .lightbox, .toc-bar, .sheet-wrap, .mega-menu, .pd")) return;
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
      if (e.ctrlKey || e.defaultPrevented || root.classList.contains("sheet-open")) return;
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
      if (e.defaultPrevented) return;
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

  // ---------- Page transitions: the page blurs into a warm glow, the next one fades in ----------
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
      GLOW.leave = 1;
      setTimeout(() => { location.href = url.href; }, 760);
    });
    addEventListener("pageshow", e => {
      if (!e.persisted) return;               // came back with the browser's back button
      body.classList.remove("leaving");
      if (veil) veil.classList.remove("leaving");
      GLOW.leave = 0;
    });
  });

  // ---------- Nav: a glowing pill that follows the hover, shrink on scroll ----------
  safe("nav", () => {
    const nav = document.querySelector(".nav");
    const ul = nav && nav.querySelector("ul");
    if (!ul) return;
    const links = [...ul.querySelectorAll(":scope > li > a")];
    const active = ul.querySelector(":scope > li > a.active");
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
      const x = a.offsetLeft + (a.offsetParent && a.offsetParent !== ul ? a.offsetParent.offsetLeft : 0);
      pill.style.transform = `translateX(${x}px)`;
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

  // ---------- Background timeline: a glowing line that fills as you scroll ----------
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
      });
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

  // ---------- A faint warm gradient that follows the cursor ----------
  safe("cursor", () => {
    if (!finePointer || reduceMotion) return;
    const g = document.createElement("div");
    g.className = "cursor-glow";
    g.setAttribute("aria-hidden", "true");
    body.appendChild(g);
    let x = 0, y = 0, cx = 0, cy = 0, seen = false;
    addEventListener("pointermove", e => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      x = S.mx = e.clientX; y = S.my = e.clientY; S.mOn = true;
      if (!seen) { seen = true; cx = x; cy = y; }
      g.classList.add("on");
    }, { passive: true });
    addEventListener("pointerout", e => { if (!e.relatedTarget) { S.mOn = false; g.classList.remove("on"); } }, { passive: true });
    onFrame(null, dt => {
      if (!seen || (Math.abs(x - cx) < .2 && Math.abs(y - cy) < .2)) return;
      cx = damp(cx, x, 7, dt); cy = damp(cy, y, 7, dt);
      g.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
    });
  });

  // ---------- Card spotlight + magnetic buttons + photo tilt ----------
  safe("pointer-fx", () => {
    if (!finePointer || reduceMotion) return;
    document.querySelectorAll(".card, figure.shot, .plain, .mine, .table-wrap, .bento-item, .work-row, .result, .stat, .source, .pc-in, .chart-card").forEach(el => {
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

  // Data for the project covers: BCHACKS/track.csv (every 4 m) and lap 2 of
  // BC_Hacks_Lift_and_cost.csv (every 0.4 s), both from Joseph's GitHub repos.
  const TRACK = {"c":[0.0034,0.0033,-0.0479,-0.0111,-0.0144,-0.0203,-0.0253,-0.031,-0.0502,-0.0371,0.0403,0.1251,0.1526,0.1697,0.1553,0.076,-0.0104,-0.0348,-0.0333,-0.0365,-0.0396,-0.043,-0.0464,-0.0601,-0.0728,-0.0401,0.0312,0.0972,0.1372,0.1454,0.1025,-0.0034,-0.1162,-0.104,-0.0078,0.0088,-0.0166,0.0089,0.0259,-0.0073,-0.0002,0.0503,0.0601,-0.0042,-0.0459,-0.0267,0.0135,0.0421,0.0462,0.0245,-0.0066,-0.0333,-0.044,-0.0308,-0.0103,0.0078,0.0236,0.0421,0.058,0.0583,0.0361,0.0065,-0.0269,-0.0549,-0.07,-0.0606,-0.0438,-0.0306,-0.0404,-0.0869,-0.2775,-0.4603,-0.5634,-0.5902,-0.531,-0.3146,-0.1609,-0.0743,0.0159,0.0514,0.0057,-0.0015,0.013,-0.0056,-0.0193,-0.0003,0.0037,-0.0058,-0.0045,-0.018,-0.0239,0.0064,0.0299,0.0152,0.0151,0.0387,0.0523,0.0493,0.0382,0.0253,0.0117,0.0008,-0.0075,-0.0158,-0.0237,-0.0341,-0.049,-0.0633,-0.0726,-0.0828,-0.0733,-0.0126,0.0786,0.1345,0.1085,0.049,-0.041,-0.1379,-0.1746,-0.0923,0.0353,0.1488,0.2086,0.1932,0.1243,0.0244,-0.0678,-0.1264,-0.133,-0.1074,-0.066,-0.0386,-0.0189,-0.0037,-0.0011,-0.0085,-0.0089,-0.0047,-0.0013,-0.0011,-0.0047,-0.0181,-0.0483,-0.0889,-0.1461,-0.2113,-0.1887,-0.071,0.0868,0.2564,0.3375,0.2745,0.1271,-0.0429,-0.2227,-0.2648,-0.1537,-0.0288,0.0127,0.0172,0.0071,-0.035,-0.0801,-0.059,0.007,0.042,0.017,-0.0132,-0.041,-0.0776,-0.1169,-0.1525,-0.1642,-0.1047,-0.006,0.0652,0.0703,0.0384,-0.0479,-0.1324,-0.1606,-0.1267,-0.0922,-0.0589,-0.0321,-0.0117,0.0151,0.0526,0.0774,0.0732,0.0552,0.037,0.0157,-0.0047,-0.0122,-0.0322,-0.0971,-0.2598,-0.4958,-0.5846,-0.6154,-0.5716,-0.4079,-0.1609,-0.0555,0.0107,0.0463,0.0602,0.0642,0.053,0.0215,-0.0205,-0.0589,-0.0897,-0.0855,-0.0322,0.0534,0.1496,0.2558,0.3058,0.2509,0.1414,0.0301,-0.0739,-0.1387,-0.1245,-0.0806,-0.0412,-0.0195,-0.0057,0.0066,0.035,0.0805,0.1448,0.2711,0.4225,0.4521,0.4089,0.2984,0.0767,-0.1987,-0.3718,-0.4197,-0.3646,-0.2649,-0.1516,0.0165,0.0219,0.0109],"e":[2.45,2.46,2.47,2.46,2.45,2.43,2.41,2.4,2.38,2.4,2.45,2.5,2.53,2.57,2.61,2.66,2.7,2.75,2.8,2.85,2.9,2.96,3.01,3.06,3.12,3.17,3.23,3.27,3.32,3.37,3.42,3.46,3.51,3.55,3.59,3.63,3.67,3.72,3.76,3.8,3.84,3.89,3.93,3.97,4.02,4.06,4.1,4.15,4.19,4.23,4.27,4.31,4.35,4.39,4.43,4.46,4.5,4.53,4.56,4.59,4.62,4.65,4.67,4.69,4.7,4.71,4.73,4.74,4.75,4.76,4.77,4.77,4.77,4.77,4.77,4.78,4.78,4.77,4.77,4.76,4.75,4.74,4.73,4.71,4.7,4.68,4.66,4.63,4.61,4.58,4.55,4.51,4.48,4.44,4.41,4.37,4.33,4.29,4.24,4.2,4.16,4.12,4.09,4.05,4.01,3.96,3.91,3.87,3.82,3.77,3.73,3.69,3.65,3.6,3.56,3.52,3.47,3.42,3.37,3.33,3.27,3.23,3.18,3.13,3.07,3.02,2.96,2.92,2.86,2.81,2.76,2.71,2.66,2.62,2.57,2.53,2.5,2.46,2.41,2.37,2.32,2.27,2.22,2.17,2.15,2.14,2.14,2.15,2.17,2.19,2.2,2.2,2.17,2.14,2.11,2.09,2.08,2.07,2.08,2.09,2.1,2.1,2.11,2.11,2.09,2.08,2.06,2.04,2.01,1.98,1.94,1.9,1.87,1.83,1.81,1.8,1.79,1.79,1.76,1.73,1.71,1.7,1.7,1.71,1.74,1.76,1.79,1.8,1.79,1.77,1.75,1.73,1.71,1.68,1.66,1.64,1.62,1.6,1.58,1.56,1.54,1.53,1.55,1.57,1.59,1.61,1.63,1.65,1.68,1.7,1.72,1.74,1.76,1.79,1.81,1.83,1.84,1.86,1.88,1.89,1.91,1.92,1.94,1.94,1.96,1.97,1.99,2.0,2.02,2.03,2.05,2.06,2.08,2.09,2.1,2.12,2.13,2.14,2.15,2.15,2.15,2.21,2.3,2.4,2.41,2.42,2.42,2.43,2.44],"v":[70,75,80,84,87,90,93,95,88,77,67,59,50,42,37,43,52,59,65,71,76,80,84,87,88,80,71,62,54,48,48,52,58,61,51,44,39,37,38,39,41,44,47,51,58,64,70,75,79,82,85,88,91,93,96,98,100,101,103,102,93,89,87,87,88,89,91,94,90,79,69,57,43,27,26,34,42,49,54,51,50,50,50,52,55,59,64,65,60,60,61,62,64,68,73,78,83,86,90,93,96,98,100,102,104,106,107,102,94,86,81,75,69,62,51,45,45,47,46,47,52,57,51,48,48,52,56,59,63,67,71,75,79,84,87,91,94,96,99,101,102,97,89,81,72,63,57,50,45,42,38,34,34,40,45,49,47,43,41,41,41,43,42,44,51,58,65,71,76,81,79,72,64,62,61,55,52,49,50,52,53,54,59,65,71,76,80,84,87,90,92,94,97,98,92,84,76,67,56,45,32,20,30,40,49,57,64,70,76,80,84,88,90,87,83,79,74,66,58,53,49,42,42,48,51,54,60,66,73,78,82,86,83,74,65,55,46,34,24,34,44,48,42,37,34,40,50,58,64],"b":[0,0,0,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0],"x":[307,309,315,322,328,334,340,347,354,362,368,375,384,391,396,398,398,398,399,400,402,404,406,409,412,416,421,426,432,437,440,439,437,436,436,438,443,447,446,446,449,453,456,455,455,455,457,460,462,463,463,462,462,463,464,466,468,470,471,472,473,472,471,469,468,468,469,471,473,475,477,480,484,491,505,512,513,511,510,509,507,504,503,505,505,502,500,499,499,499,497,494,493,492,491,490,488,488,488,489,490,491,493,495,496,497,498,499,499,499,498,495,492,488,484,482,484,488,489,488,483,478,473,469,470,473,479,484,487,489,489,488,485,483,481,479,477,474,472,469,467,464,462,459,456,453,448,441,433,422,412,405,402,406,410,411,409,404,397,388,382,379,375,368,359,351,344,337,330,323,316,308,300,290,280,269,258,248,238,229,219,208,197,186,175,165,154,144,134,123,112,101,91,79,69,58,47,36,25,14,3,0,9,19,30,41,52,63,74,85,96,107,117,128,139,150,160,171,182,193,204,213,219,223,227,233,241,250,259,269,278,288,297,306,316,324,331,334,330,319,308,297,286,278,276,281,289,295,301],"z":[261,268,277,286,295,304,313,322,330,341,347,355,362,368,378,389,400,410,421,432,443,454,465,475,486,496,506,516,524,534,544,555,565,576,587,597,606,616,626,637,646,656,666,677,688,698,709,720,730,741,752,763,774,785,796,806,817,828,839,850,861,872,883,893,904,915,926,937,947,958,969,979,990,1000,1000,989,978,967,956,945,935,924,913,903,892,881,870,860,849,838,827,817,806,796,785,774,763,752,741,730,719,709,698,687,676,665,654,643,632,621,610,600,590,580,570,560,549,539,529,519,509,499,490,479,467,457,447,437,427,417,406,395,384,373,363,352,341,330,320,309,298,287,277,266,256,245,235,227,221,218,215,208,197,186,176,166,155,146,138,132,124,114,105,97,90,83,75,67,58,50,42,34,27,22,19,18,19,17,12,6,2,0,1,3,5,7,11,15,18,21,23,23,23,23,23,22,22,22,23,24,29,40,47,49,48,46,45,43,42,42,42,44,46,47,48,48,46,43,40,40,42,48,58,68,78,87,94,101,107,113,118,124,130,135,141,148,157,168,179,184,186,188,193,202,216,227,236,245,254],"w":513,"h":1000};
  const LAP2 = {"v":[71,80,88,93,70,54,43,37,44,55,65,75,83,81,62,49,47,52,60,47,40,37,38,39,41,44,50,60,70,79,87,92,97,102,86,86,90,81,60,41,28,21,25,31,37,45,54,49,49,49,52,59,64,60,61,64,74,84,92,97,102,99,81,69,54,43,45,45,46,54,50,46,50,56,62,69,77,85,93,99,89,71,57,47,43,39,34,33,37,44,49,45,41,41,41,42,43,49,60,71,79,65,60,54,50,49,52,53,61,72,81,87,93,91,72,55,40,28,19,22,30,40,52,63,73,82,87,80,66,55,48,41,44,50,54,63,75,84,72,55,42,29,24,28,38,48,42,38,34,34,42,54,65],"l":[0,1,1,0,0,0,0,0,0,0,1,1,1,0,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,1,1,0,0,0,0,1,1,1,1,1,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"s":[97.6,97.6,97.5,97.5,97.6,97.6,97.6,97.6,97.5,97.5,97.4,97.4,97.4,97.4,97.5,97.5,97.5,97.5,97.5,97.5,97.5,97.5,97.5,97.4,97.4,97.4,97.4,97.3,97.2,97.1,97.0,97.0,97.0,97.0,97.0,97.0,97.0,97.0,97.0,97.0,97.0,97.0,97.0,97.0,97.0,96.9,96.9,96.9,96.9,96.9,96.9,96.9,96.9,96.9,96.8,96.8,96.7,96.6,96.5,96.5,96.5,96.5,96.5,96.6,96.6,96.6,96.6,96.6,96.6,96.6,96.6,96.6,96.5,96.5,96.4,96.4,96.3,96.2,96.2,96.2,96.2,96.2,96.2,96.2,96.2,96.2,96.2,96.2,96.2,96.2,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.1,96.0,96.0,95.9,95.8,95.8,95.8,95.8,95.8,95.9,95.9,95.9,95.9,95.8,95.8,95.8,95.7,95.7,95.7,95.7,95.7,95.7,95.7,95.7,95.7,95.7,95.7,95.6,95.6,95.6,95.6,95.6,95.6,95.6,95.6,95.6,95.6,95.6,95.5,95.5,95.5,95.4,95.4,95.4,95.4,95.3,95.3],"t":60.8};

  // ======================================================================
  // PROJECTS: sub-tabs, marquee, gallery covers, filters, detail sheet, charts
  // ======================================================================
  const GALLERY = {};

  // ---------- APSC 169 sub-tabs: a sliding pill like the main nav ----------
  safe("subtabs", () => {
    document.querySelectorAll(".subtabs").forEach(bar => {
      const links = [...bar.querySelectorAll("a")];
      const active = bar.querySelector("a.active");
      const pill = document.createElement("span");
      pill.className = "tab-pill";
      pill.setAttribute("aria-hidden", "true");
      bar.prepend(pill);
      let on = null;
      const place = (a, instant) => {
        if (on) on.classList.remove("pill-on");
        on = a;
        if (!a) { pill.style.opacity = "0"; return; }
        if (instant) pill.style.transition = "none";
        pill.style.opacity = "1";
        pill.style.width = a.offsetWidth + "px";
        pill.style.transform = `translateX(${a.offsetLeft - 5}px)`;
        a.classList.add("pill-on");
        if (instant) { void pill.offsetWidth; pill.style.transition = ""; }
      };
      place(active, true);
      links.forEach(a => {
        a.addEventListener("pointerenter", () => place(a));
        a.addEventListener("focus", () => place(a));
        a.addEventListener("click", () => place(a));
      });
      bar.addEventListener("pointerleave", () => place(active));
      onLayout(() => place(on || active, true));
    });
  });

  // ---------- Hero marquee: drifts on its own, speeds up and leans with the scroll ----------
  safe("marquee", () => {
    const rows = [...document.querySelectorAll(".mq-row")];
    if (!rows.length || reduceMotion) return;
    const hero = document.querySelector(".hero");
    const R = rows.map(row => {
      const items = [...row.children];
      for (let k = 0; k < 3; k++) items.forEach(n => row.appendChild(n.cloneNode(true)));
      return { row, x: 0, w: 0, dir: parseFloat(row.dataset.speed) || 1 };
    });
    let limit = 1e9, skew = 0, sign = 1;
    onLayout(() => {
      R.forEach(r => { r.w = r.row.scrollWidth / 4; });
      limit = hero ? hero.offsetTop + hero.offsetHeight : 1e9;
    });
    onFrame(null, dt => {
      if (S.y > limit) return;
      skew = damp(skew, clamp(S.vy / 1800, -1, 1) * 7, 6, dt);
      if (S.vy > 40) sign = 1; else if (S.vy < -40) sign = -1;
      const speed = 38 + Math.min(900, Math.abs(S.vy) * .35);
      R.forEach(r => {
        if (!r.w) return;
        r.x -= speed * r.dir * sign * dt;
        r.x %= r.w;
        if (r.x > 0) r.x -= r.w;
        r.row.style.transform = `translate3d(${r.x.toFixed(1)}px,0,0) skewX(${(-skew).toFixed(2)}deg)`;
      });
    });
  });

  // ---------- Cover animations (each one built from the project's own data) ----------
  const COVERS = {};
  const sizeCanvas = (host, cv, ctx) => {
    const r = host.getBoundingClientRect();
    const d = Math.min(devicePixelRatio || 1, 2);
    const W = Math.max(1, r.width), H = Math.max(1, r.height);
    cv.width = Math.round(W * d); cv.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    return [W, H];
  };

  // EV simulator: a driver's-eye road that follows the real track (BCHACKS/track.csv).
  COVERS.ev = host => {
    const T = TRACK, n = T.c.length, SEG = 4, LEN = n * SEG, N = 64, CAM = 1.55, ROAD = 5.4;
    const cv = document.createElement("canvas");
    cv.className = "gen";
    host.prepend(cv);
    const ctx = cv.getContext("2d");
    if (!ctx) return null;
    const HEAD = new Float32Array(n);
    for (let i = 1; i < n; i++) HEAD[i] = HEAD[i - 1] + T.c[i - 1];
    const map = host.querySelector(".ev-map-track");
    if (map) map.setAttribute("d", "M" + T.x.map((x, i) => x + " " + T.z[i]).join("L") + "Z");
    const ui = {
      v: host.querySelector(".ev-speed b"), blue: host.querySelector(".led.blue"), red: host.querySelector(".led.red"),
      cmd: host.querySelector(".ev-cmd"), car: host.querySelector(".ev-map-car"),
    };
    const P = Array.from({ length: N + 1 }, () => ({ sx: 0, sy: 0, sw: 0 }));
    let W = 1, H = 1, pos = Math.random() * LEN, lastV = -1, lastS = "", steer = 0;
    const quad = (x1, y1, w1, x2, y2, w2, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x1 - w1, y1); ctx.lineTo(x2 - w2, y2); ctx.lineTo(x2 + w2, y2); ctx.lineTo(x1 + w1, y1);
      ctx.closePath();
      ctx.fill();
    };
    const draw = () => {
      const i0 = Math.floor(pos / SEG) % n, frac = (pos % SEG) / SEG;
      const hz = H * .46, F = W * .6;
      // sky and a warm horizon
      const sky = ctx.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, "#070302"); sky.addColorStop(.7, "#1d0904"); sky.addColorStop(1, "#4a1606");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hz + 1);
      const sun = ctx.createRadialGradient(W * .5, hz, 0, W * .5, hz, W * .45);
      sun.addColorStop(0, "rgba(255,150,60,.55)"); sun.addColorStop(.35, "rgba(255,90,20,.18)"); sun.addColorStop(1, "rgba(255,60,0,0)");
      ctx.fillStyle = sun; ctx.fillRect(0, 0, W, hz + 1);
      // hills that slide as the car turns
      const ph = HEAD[i0] * 2.2;
      [["#1a0906", .09, .011, .027], ["#0f0504", .05, .019, .043]].forEach(([col, amp, f1, f2], k) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, hz + 1);
        for (let x = 0; x <= W + 8; x += 8) {
          const y = hz - (Math.sin(x * f1 + ph * (k + 1)) * .5 + .5) * H * amp - (Math.sin(x * f2 + ph * 1.7 * (k + 1) + 2) * .5 + .5) * H * amp * .5;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, hz + 1);
        ctx.fill();
      });
      ctx.fillStyle = "#0c0504"; ctx.fillRect(0, hz, W, H - hz);
      // project the next N segments of the real track
      const e0 = T.e[i0] + (T.e[(i0 + 1) % n] - T.e[i0]) * frac;
      let x = 0, dx = 0;
      for (let k = 0; k <= N; k++) {
        const i = (i0 + k) % n;
        if (k > 0) { dx += T.c[(i0 + k - 1) % n]; x += dx * SEG; }
        const z = (k + 1 - frac) * SEG;
        const s = F / z, y = (T.e[i] - e0) * 3.5;
        const p = P[k];
        p.sx = W / 2 - x * s; p.sy = hz + (CAM - y) * s; p.sw = ROAD * s;
      }
      for (let k = N; k > 0; k--) {
        const a = P[k - 1], b = P[k];
        if (b.sy >= a.sy || b.sy > H) continue;
        const idx = (i0 + k) % n, stripe = ((i0 + k) >> 1) & 1, brake = T.b[idx];
        const fade = Math.min(1, k / N * 1.6);
        ctx.fillStyle = stripe ? "#130806" : "#0e0604";
        ctx.fillRect(0, b.sy, W, a.sy - b.sy + 1);
        quad(a.sx, a.sy, a.sw * 1.16, b.sx, b.sy, b.sw * 1.16, brake ? (stripe ? "#ff5a2a" : "#52110a") : (stripe ? "#ffad3b" : "#3b1a0c"));
        quad(a.sx, a.sy, a.sw, b.sx, b.sy, b.sw, stripe ? "#1d120d" : "#1a100b");
        if (stripe) quad(a.sx, a.sy, a.sw * .022, b.sx, b.sy, b.sw * .022, "rgba(255,226,180,.6)");
        if (fade < 1) { ctx.fillStyle = `rgba(40,12,5,${(1 - fade) * .85})`; ctx.fillRect(0, b.sy, W, a.sy - b.sy + 1); }
      }
      // steering wheel turns with the corner ahead
      let ahead = 0;
      for (let k = 2; k < 10; k++) ahead += T.c[(i0 + k) % n];
      steer = damp(steer, clamp(-ahead * 5, -.6, .6), 4, 1 / 60);
      const cx = W / 2, cy = H * 1.32, R = H * .62;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(steer);
      ctx.lineCap = "round";
      ctx.strokeStyle = "#140a07"; ctx.lineWidth = Math.max(12, H * .07);
      ctx.beginPath(); ctx.arc(0, 0, R, Math.PI * 1.17, Math.PI * 1.83); ctx.stroke();
      ctx.strokeStyle = "rgba(255,170,100,.22)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, R + ctx.lineWidth, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
      ctx.restore();
      // the cue the ESP32 would get right now
      const braking = T.b[i0] || T.b[(i0 + 2) % n];
      const st = braking ? "B" : "P";
      if (st !== lastS) {
        lastS = st;
        if (ui.blue) ui.blue.classList.toggle("on", st === "P");
        if (ui.red) ui.red.classList.toggle("on", st === "B");
        if (ui.cmd) ui.cmd.textContent = st;
      }
      const v = T.v[i0];
      if (v !== lastV && ui.v) { ui.v.textContent = v; lastV = v; }
      if (ui.car) { ui.car.setAttribute("cx", T.x[i0]); ui.car.setAttribute("cy", T.z[i0]); }
    };
    return {
      size() { [W, H] = sizeCanvas(host, cv, ctx); },
      draw,
      frame(dt) { pos = (pos + (T.v[Math.floor(pos / SEG) % n] / 3.6) * dt) % LEN; draw(); },
    };
  };

  // BC Hacks: replay lap 2 of the team's lift-and-coast race log.
  COVERS.bc = host => {
    const L = LAP2, n = L.v.length, DT = .4;
    const cv = document.createElement("canvas");
    cv.className = "gen";
    host.prepend(cv);
    const ctx = cv.getContext("2d");
    if (!ctx) return null;
    const ui = { v: host.querySelector(".bc-v"), s: host.querySelector(".bc-s"), cue: host.querySelector(".bc-cue b"), led: host.querySelector(".bc-cue .led") };
    const runs = [];
    for (let i = 0; i < n; i++) if (L.l[i] && (i === 0 || !L.l[i - 1])) { let j = i; while (j + 1 < n && L.l[j + 1]) j++; runs.push([i, j]); }
    let W = 1, H = 1, t = Math.random() * n * DT, lastCue = "";
    const draw = () => {
      const top = Math.max(H * .42, 92), bot = H - 18, l = 16, r = W - 16;
      const X = i => l + i / (n - 1) * (r - l), Y = v => bot - v / 110 * (bot - top);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,77,46,.13)";
      runs.forEach(([a, b]) => ctx.fillRect(X(a), top - 8, Math.max(2, X(b) - X(a)), bot - top + 8));
      ctx.strokeStyle = "rgba(255,200,160,.1)"; ctx.lineWidth = 1;
      [0, 50, 100].forEach(v => { ctx.beginPath(); ctx.moveTo(l, Math.round(Y(v)) + .5); ctx.lineTo(r, Math.round(Y(v)) + .5); ctx.stroke(); });
      ctx.fillStyle = "rgba(207,186,169,.7)"; ctx.font = "10px JetBrains Mono, monospace"; ctx.textAlign = "right";
      ctx.fillText("100 km/h", r, Y(100) - 5);
      const f = t / DT, fi = Math.min(n - 1, Math.floor(f)), k = f - fi;
      const path = upto => {
        ctx.beginPath();
        ctx.moveTo(X(0), Y(L.v[0]));
        for (let i = 1; i <= upto; i++) ctx.lineTo(X(i), Y(L.v[i]));
      };
      path(n - 1);
      ctx.lineTo(X(n - 1), bot); ctx.lineTo(X(0), bot); ctx.closePath();
      ctx.fillStyle = "rgba(255,173,59,.07)"; ctx.fill();
      ctx.lineJoin = ctx.lineCap = "round";
      path(n - 1); ctx.strokeStyle = "rgba(255,173,59,.28)"; ctx.lineWidth = 2; ctx.stroke();
      const v = L.v[fi] + ((L.v[Math.min(n - 1, fi + 1)] - L.v[fi]) * k);
      path(fi); ctx.lineTo(X(f), Y(v)); ctx.strokeStyle = "#ffad3b"; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = "rgba(255,240,225,.45)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(X(f)) + .5, top - 8); ctx.lineTo(Math.round(X(f)) + .5, bot); ctx.stroke();
      ctx.beginPath(); ctx.arc(X(f), Y(v), 5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffd37a"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#0b0605"; ctx.stroke();
      if (ui.v) ui.v.textContent = Math.round(v);
      if (ui.s) ui.s.textContent = (L.s[fi] + (L.s[Math.min(n - 1, fi + 1)] - L.s[fi]) * k).toFixed(1);
      const cue = L.l[fi] ? "COAST" : "POWER";
      if (cue !== lastCue) {
        lastCue = cue;
        if (ui.cue) ui.cue.textContent = cue;
        if (ui.led) { ui.led.classList.toggle("blue", cue === "POWER"); ui.led.classList.toggle("red", cue === "COAST"); ui.led.classList.add("on"); }
      }
    };
    return {
      size() { [W, H] = sizeCanvas(host, cv, ctx); },
      draw,
      frame(dt) { t = (t + dt * 1.2) % (n * DT); draw(); },
    };
  };

  // IoT trail: a ride being logged over contour lines, with roughness alerts.
  COVERS.iot = host => {
    const NS = "http://www.w3.org/2000/svg";
    const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
    const svg = el("svg", { viewBox: "0 0 600 375", preserveAspectRatio: "xMidYMid slice", class: "gen", "aria-hidden": "true" });
    host.prepend(svg);
    const topo = el("g", { class: "iot-topo" }, svg);
    const blob = (cx, cy, rad, seed) => {
      const pts = [];
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
        const r = rad * (1 + .16 * Math.sin(3 * a + seed) + .08 * Math.sin(5 * a + seed * 2.3));
        pts.push([cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r]);
      }
      let d = "";
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        d += i === 0 ? `M${m[0].toFixed(1)} ${m[1].toFixed(1)}` : `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
      });
      const p0 = pts[0], m0 = [(pts[pts.length - 1][0] + p0[0]) / 2, (pts[pts.length - 1][1] + p0[1]) / 2];
      return d + `Q${p0[0].toFixed(1)} ${p0[1].toFixed(1)} ${m0[0].toFixed(1)} ${m0[1].toFixed(1)}Z`;
    };
    for (let r = 1; r <= 7; r++) el("path", { d: blob(160, 270, r * 26, r * .7) }, topo);
    for (let r = 1; r <= 6; r++) el("path", { d: blob(470, 110, r * 24, r * .9 + 2) }, topo);
    const D = "M30 340 C 110 330 130 270 200 262 S 290 300 318 246 S 288 160 352 140 S 450 178 488 120 S 520 52 586 40";
    el("path", { d: D, class: "iot-trail-bg" }, svg);
    const trail = el("path", { d: D, class: "iot-trail" }, svg);
    const marks = el("g", {}, svg);
    const ring = el("circle", { r: 8, class: "iot-ring", opacity: 0 }, svg);
    const halo = el("circle", { r: 14, class: "iot-halo" }, svg);
    const bike = el("circle", { r: 6, class: "iot-bike" }, svg);
    const len = trail.getTotalLength();
    trail.style.strokeDasharray = len;
    const ROUGH = [.27, .55, .8];
    const rm = ROUGH.map(f => { const p = trail.getPointAtLength(len * f); return el("rect", { x: p.x - 5, y: p.y - 5, width: 10, height: 10, transform: `rotate(45 ${p.x} ${p.y})`, class: "iot-mark", opacity: 0 }, marks); });
    let t = Math.random() * 6, last = -1, ringT = 9;
    const RIDE = 9, HOLD = 1.6, FADE = .8, CYCLE = RIDE + HOLD + FADE;
    const draw = () => {
      const c = t % CYCLE, p = Math.min(1, c / RIDE);
      const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const a = c > RIDE + HOLD ? 1 - (c - RIDE - HOLD) / FADE : 1;
      trail.style.strokeDashoffset = (len * (1 - e)).toFixed(1);
      trail.style.opacity = a;
      const pt = trail.getPointAtLength(len * e);
      bike.setAttribute("cx", pt.x); bike.setAttribute("cy", pt.y);
      halo.setAttribute("cx", pt.x); halo.setAttribute("cy", pt.y);
      bike.style.opacity = halo.style.opacity = a;
      ROUGH.forEach((f, i) => {
        const hit = e >= f;
        rm[i].setAttribute("opacity", hit ? a : 0);
        if (hit && last < f && last >= 0) {
          ringT = 0;
          ring.setAttribute("cx", pt.x); ring.setAttribute("cy", pt.y);
          host.classList.add("rough");
          setTimeout(() => host.classList.remove("rough"), 650);
        }
      });
      last = c < .05 ? -1 : e;
      const rk = Math.min(1, ringT / .9);
      ring.setAttribute("r", 6 + rk * 34);
      ring.setAttribute("opacity", (1 - rk) * .9);
    };
    return { draw, frame(dt) { t += dt; ringT += dt; draw(); } };
  };

  // Play 9: deal eight cards, flip them like turns, cancel pairs in a column.
  COVERS.play9 = host => {
    const gridEl = document.createElement("div");
    gridEl.className = "p9-grid gen";
    gridEl.setAttribute("aria-hidden", "true");
    host.appendChild(gridEl);
    const cards = Array.from({ length: 8 }, () => {
      const c = document.createElement("div");
      c.className = "p9c";
      c.innerHTML = '<i class="p9-back"></i><i class="p9-face"></i>';
      gridEl.appendChild(c);
      return { el: c, face: c.lastChild, v: 0, up: false };
    });
    const DECK = [-5, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const deal = () => {
      cards.forEach(c => { c.v = DECK[Math.floor(Math.random() * DECK.length)]; });
      const col = Math.floor(Math.random() * 4);
      cards[col + 4].v = cards[col].v;          // at least one pair stacked in a column
      cards.forEach(c => {
        c.face.textContent = c.v;
        c.face.classList.toggle("neg", c.v < 0);
        c.el.classList.remove("pair");
      });
    };
    const flip = (c, up) => { c.up = up; c.el.classList.toggle("up", up); };
    let t = 0, next = .6, phase = "deal", opened = 0;
    deal();
    const step = () => {
      if (phase === "deal") {
        const down = cards.filter(c => !c.up);
        flip(down[Math.floor(Math.random() * down.length)], true);
        opened++;
        next = opened < 3 ? .35 : 1.2;
        if (opened >= 3) phase = "turns";
      } else if (phase === "turns") {
        const down = cards.filter(c => !c.up);
        if (!down.length) {
          for (let i = 0; i < 4; i++) if (cards[i].v === cards[i + 4].v) { cards[i].el.classList.add("pair"); cards[i + 4].el.classList.add("pair"); }
          phase = "show"; next = 2.4;
        } else { flip(down[Math.floor(Math.random() * down.length)], true); next = 1; }
      } else if (phase === "show") {
        cards.forEach((c, i) => setTimeout(() => flip(c, false), i * 70));
        phase = "reset"; next = 1.3;
      } else {
        deal(); opened = 0; phase = "deal"; next = .4;
      }
    };
    return {
      draw() { if (reduceMotion) { cards.forEach(c => flip(c, true)); } },
      frame(dt) { t += dt; if (t >= next) { t = 0; step(); } },
    };
  };

  // ---------- The gallery ----------
  safe("gallery", () => {
    const grid = document.querySelector(".pgrid");
    if (!grid) return;
    const cards = [...grid.querySelectorAll(".pcard")];
    const live = new Set();
    const ro = "ResizeObserver" in window ? new ResizeObserver(es => es.forEach(e => {
      live.forEach(c => { if (c.host === e.target && c.size) { c.size(); c.draw(); } });
    })) : null;
    const mount = (host, always) => {
      const kind = host.getAttribute("data-cover");
      if (!kind || !COVERS[kind]) return null;
      const c = safe("cover-" + kind, () => COVERS[kind](host));
      if (!c) return null;
      c.host = host; c.on = !!always;
      if (c.size) c.size();
      safe("cover-draw", () => c.draw());
      live.add(c);
      if (ro && c.size) ro.observe(host);
      return c;
    };
    const unmount = c => { if (!c) return; live.delete(c); if (ro) ro.unobserve(c.host); };
    cards.forEach(card => { const h = card.querySelector(".pc-cover[data-cover]"); if (h) mount(h); });

    const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
      e.target.classList.toggle("on", e.isIntersecting);
      live.forEach(c => { if (c.host === e.target) c.on = e.isIntersecting; });
    }), { rootMargin: "80px 0px" }) : null;
    grid.querySelectorAll(".pc-cover").forEach(h => { if (io) io.observe(h); else h.classList.add("on"); });
    if (!io) live.forEach(c => { c.on = true; });

    const dead = new WeakSet();
    onFrame(null, dt => {
      if (reduceMotion) return;
      live.forEach(c => {
        if (!c.on || dead.has(c)) return;
        try { c.frame(dt); } catch (err) { dead.add(c); console.error("[fx:cover]", err); }
      });
    });

    // Tilt toward the pointer.
    if (finePointer && !reduceMotion) cards.forEach(card => {
      const inner = card.querySelector(".pc-in");
      card.addEventListener("pointermove", e => {
        const r = inner.getBoundingClientRect();
        const k = Math.min(1, 520 / r.width);
        card.classList.add("tilting");
        inner.style.setProperty("--rx", (-((e.clientY - r.top) / r.height - .5) * 6 * k).toFixed(2) + "deg");
        inner.style.setProperty("--ry", (((e.clientX - r.left) / r.width - .5) * 8 * k).toFixed(2) + "deg");
      });
      card.addEventListener("pointerleave", () => {
        card.classList.remove("tilting");
        inner.style.setProperty("--rx", "0deg");
        inner.style.setProperty("--ry", "0deg");
      });
    });

    // Filters: cards that stay glide to their new places (FLIP).
    const fbtns = [...document.querySelectorAll(".filters button")];
    let current = "all", filtering = false;
    const keep = (c, f) => f === "all" || c.dataset.tags.split(" ").includes(f);
    const applyFilter = f => {
      if (f === current || filtering) return;
      current = f;
      fbtns.forEach(b => { const on = b.dataset.filter === f; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
      const shown = cards.filter(c => !c.classList.contains("out"));
      const leaving = shown.filter(c => !keep(c, f));
      const entering = cards.filter(c => c.classList.contains("out") && keep(c, f));
      const finish = () => {
        leaving.forEach(c => c.classList.add("out"));
        entering.forEach(c => { c.classList.remove("out"); c.classList.add("in"); });
        grid.classList.toggle("filtered", f !== "all");
      };
      if (reduceMotion) { finish(); relayout(); return; }
      filtering = true;
      const first = new Map(shown.map(c => [c, c.getBoundingClientRect()]));
      leaving.forEach(c => { c.style.transition = "opacity .26s ease, transform .3s var(--ease)"; c.style.opacity = "0"; c.style.transform = "scale(.94)"; });
      setTimeout(() => {
        leaving.forEach(c => { c.style.transition = c.style.opacity = c.style.transform = ""; });
        finish();
        const vis = cards.filter(c => !c.classList.contains("out"));
        vis.forEach(c => {
          const b = c.getBoundingClientRect(), a = first.get(c);
          c.style.transition = "none";
          if (!a) { c.style.opacity = "0"; c.style.transform = "translateY(40px) scale(.96)"; return; }
          c.style.transformOrigin = "0 0";
          c.style.transform = `translate(${(a.left - b.left).toFixed(1)}px, ${(a.top - b.top).toFixed(1)}px) scale(${(a.width / b.width).toFixed(4)}, ${(a.height / b.height).toFixed(4)})`;
        });
        void grid.offsetWidth;
        vis.forEach((c, i) => {
          c.style.transition = `transform .85s var(--ease) ${i * 45}ms, opacity .6s var(--ease) ${i * 45 + 80}ms`;
          c.style.transform = "";
          c.style.opacity = "";
        });
        setTimeout(() => { vis.forEach(c => { c.style.transition = c.style.transformOrigin = ""; }); filtering = false; }, 1300);
        relayout();
      }, leaving.length ? 270 : 0);
    };
    fbtns.forEach(b => b.addEventListener("click", () => applyFilter(b.dataset.filter)));

    // ---------- Detail sheet: grows out of the card ----------
    const wrap = document.querySelector(".sheet-wrap");
    if (!wrap) return;
    const sheet = wrap.querySelector(".sheet"), stage = wrap.querySelector(".sheet-stage"), scroller = wrap.querySelector(".sheet-scroll");
    const bPrev = wrap.querySelector(".sheet-prev"), bNext = wrap.querySelector(".sheet-next"), bClose = wrap.querySelector(".sheet-close"), count = wrap.querySelector(".sheet-count");
    const openable = () => cards.filter(c => c.querySelector(".pd") && !c.classList.contains("out"));
    let cur = null, cover = null, pushed = false, busy = false, opener = null;
    const EASE = "cubic-bezier(.7,0,.2,1)";

    const fill = card => {
      unmount(cover); cover = null;
      stage.textContent = "";
      const cv = card.querySelector(".pc-cover").cloneNode(true);
      cv.querySelectorAll(".gen").forEach(n => n.remove());
      cv.classList.add("on");
      const head = document.createElement("div");
      head.className = "sheet-head";
      head.appendChild(card.querySelector(".pc-meta").cloneNode(true));
      const h = document.createElement("h2");
      h.id = "sheet-title";
      h.textContent = card.querySelector("h3").textContent;
      head.appendChild(h);
      const pd = card.querySelector(".pd").cloneNode(true);
      stage.append(cv, head, pd);
      cover = mount(cv, true);
      const list = openable();
      count.textContent = (list.indexOf(card) + 1) + " / " + list.length;
      scroller.scrollTop = 0;
    };
    const clipOf = card => {
      const a = card.querySelector(".pc-in").getBoundingClientRect(), b = sheet.getBoundingClientRect();
      return `inset(${(a.top - b.top).toFixed(1)}px ${(b.right - a.right).toFixed(1)}px ${(b.bottom - a.bottom).toFixed(1)}px ${(a.left - b.left).toFixed(1)}px round 26px)`;
    };
    const inView = card => { const r = card.getBoundingClientRect(); return r.bottom > 40 && r.top < innerHeight - 40; };

    const open = (card, push) => {
      if (!card || busy) return;
      if (cur) { swap(card, 1); return; }
      cur = card; busy = true;
      opener = card.querySelector(".pc-open");
      fill(card);
      root.classList.add("sheet-open");
      wrap.hidden = false;
      const grow = !reduceMotion && inView(card);
      wrap.classList.toggle("fade", !grow);
      if (grow) {
        sheet.style.transition = "none";
        sheet.style.clipPath = clipOf(card);
        void sheet.offsetWidth;
        sheet.style.transition = `clip-path .8s ${EASE}`;
        sheet.style.clipPath = "inset(0px 0px 0px 0px round 28px)";
      }
      card.classList.add("opened");
      requestAnimationFrame(() => wrap.classList.add("open"));
      if (push) { history.pushState({ sheet: card.id }, "", "#" + card.id); pushed = true; }
      else history.replaceState(history.state, "", "#" + card.id);
      setTimeout(() => { busy = false; bClose.focus({ preventScroll: true }); }, reduceMotion ? 0 : 420);
    };
    const close = fromHistory => {
      if (!cur || busy) return;
      const card = cur;
      busy = true;
      if (!inView(card)) scrollTo(0, card.getBoundingClientRect().top + scrollY - Math.max(80, (innerHeight - card.offsetHeight) / 2));
      wrap.classList.remove("open");
      const shrink = !reduceMotion && !wrap.classList.contains("fade");
      if (shrink) { sheet.style.transition = `clip-path .62s ${EASE}`; sheet.style.clipPath = clipOf(card); }
      setTimeout(() => {
        wrap.hidden = true;
        wrap.classList.remove("fade");
        sheet.style.transition = sheet.style.clipPath = "";
        root.classList.remove("sheet-open");
        card.classList.remove("opened");
        unmount(cover); cover = null;
        stage.textContent = "";
        cur = null; busy = false;
        if (opener) opener.focus({ preventScroll: true });
      }, reduceMotion ? 0 : shrink ? 620 : 380);
      if (!fromHistory) {
        if (pushed) { pushed = false; history.back(); }
        else history.replaceState(history.state, "", location.pathname + location.search);
      } else pushed = false;
    };
    const swap = (card, dir) => {
      if (busy || !card || card === cur) return;
      busy = true;
      stage.style.setProperty("--dir", dir);
      stage.classList.add("swap-out");
      setTimeout(() => {
        cur.classList.remove("opened");
        cur = card;
        card.classList.add("opened");
        opener = card.querySelector(".pc-open");
        fill(card);
        stage.classList.remove("swap-out");
        stage.classList.add("swap-in");
        void stage.offsetWidth;
        stage.classList.remove("swap-in");
        history.replaceState(history.state, "", "#" + card.id);
        busy = false;
      }, reduceMotion ? 0 : 260);
    };
    const step = d => { const list = openable(); const i = list.indexOf(cur); swap(list[(i + d + list.length) % list.length], d); };

    cards.forEach(card => {
      const link = card.querySelector(".pc-open");
      if (!link || !card.querySelector(".pd")) return;
      link.addEventListener("click", e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        open(card, true);
      });
    });
    bClose.addEventListener("click", () => close(false));
    bPrev.addEventListener("click", () => step(-1));
    bNext.addEventListener("click", () => step(1));
    wrap.querySelector(".sheet-backdrop").addEventListener("click", () => close(false));
    addEventListener("keydown", e => {
      if (!cur) return;
      if (e.key === "Escape") { e.preventDefault(); close(false); return; }
      if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !(e.target.closest && e.target.closest("input, textarea, select"))) { e.preventDefault(); step(e.key === "ArrowRight" ? 1 : -1); return; }
      if (e.key === "Tab") {
        const f = [...sheet.querySelectorAll("a[href], button, [tabindex]:not([tabindex='-1']), summary")].filter(x => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (!sheet.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      }
    });

    const byId = id => cards.find(c => c.id === id && c.querySelector(".pd"));
    const sync = () => {
      const card = byId(decodeURIComponent(location.hash.slice(1)));
      if (card) { if (!cur) { open(card, false); pushed = true; } else if (card !== cur) swap(card, 1); }
      else if (cur) close(true);
    };
    addEventListener("popstate", sync);
    addEventListener("hashchange", sync);
    const first = byId(decodeURIComponent(location.hash.slice(1)));
    if (first) setTimeout(() => { open(first, false); pushed = false; }, reduceMotion ? 0 : 1100);

    GALLERY.open = id => { const c = byId(id); if (c) open(c, true); };
  });

  // ---------- Charts: tooltips, the timeline layout ----------
  safe("charts", () => {
    const charts = document.querySelectorAll(".gantt, .langs");
    if (!charts.length) return;
    const tip = document.createElement("div");
    tip.className = "g-tip";
    tip.setAttribute("aria-hidden", "true");
    body.appendChild(tip);
    const show = (x, y, value, label) => {
      tip.textContent = "";
      const b = document.createElement("b"); b.textContent = value;
      const s = document.createElement("span"); s.textContent = label;
      tip.append(b, s);
      tip.classList.add("on");
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = clamp(x - w / 2, 8, innerWidth - w - 8) + "px";
      tip.style.top = (y - h - 14 < 8 ? y + 22 : y - h - 14) + "px";
    };
    const hide = () => tip.classList.remove("on");
    addEventListener("scroll", hide, { passive: true });

    const g = document.querySelector(".gantt");
    if (g) {
      const t0 = Date.parse(g.dataset.start), t1 = Date.parse(g.dataset.end), span = t1 - t0, DAY = 864e5;
      const pct = t => ((t - t0) / span * 100).toFixed(3) + "%";
      const rows = [...g.querySelectorAll(".g-row")];
      rows.forEach((row, k) => {
        const a = Date.parse(row.dataset.from), b = Date.parse(row.dataset.to) + DAY;
        const bar = row.querySelector(".g-bar");
        bar.style.setProperty("--l", pct(a));
        bar.style.setProperty("--w", ((b - a) / span * 100).toFixed(3) + "%");
        bar.style.setProperty("--k", k);
        const name = row.querySelector(".g-name").textContent;
        const days = Math.round((b - a) / DAY);
        const label = row.dataset.id === "apsc169" ? name : name + " · " + days + (days === 1 ? " day" : " days");
        row.tabIndex = 0;
        row.setAttribute("role", "link");
        row.setAttribute("aria-label", name + ": " + row.dataset.when);
        const at = e => { const r = bar.getBoundingClientRect(); return e && e.clientX != null ? [e.clientX, r.top] : [r.left + r.width / 2, r.top]; };
        row.addEventListener("pointermove", e => { const [x, y] = at(e); show(x, y, row.dataset.when, label); });
        row.addEventListener("pointerleave", hide);
        row.addEventListener("focus", () => { const [x, y] = at(); show(x, y, row.dataset.when, label); });
        row.addEventListener("blur", hide);
        const go = () => {
          hide();
          if (row.dataset.id === "apsc169") { const a2 = document.createElement("a"); a2.href = "project.html"; body.appendChild(a2); a2.click(); a2.remove(); }
          else if (GALLERY.open) GALLERY.open(row.dataset.id);
        };
        row.addEventListener("click", go);
        row.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      });
      // month ticks every quarter, and hairline gridlines under them
      const axis = g.querySelector(".g-axis"), lines = document.createElement("div");
      lines.className = "g-grid";
      lines.setAttribute("aria-hidden", "true");
      g.querySelector(".gantt-rows").appendChild(lines);
      const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const d = new Date(t0);
      while (d.getTime() <= t1) {
        const p = pct(d.getTime());
        const s = document.createElement("span");
        s.textContent = M[d.getUTCMonth()] + (d.getUTCMonth() === 0 || d.getTime() === t0 ? " " + d.getUTCFullYear() : "");
        s.style.left = p;
        if (d.getUTCMonth() !== 0 && d.getTime() !== t0) s.className = "minor";
        axis.appendChild(s);
        const i = document.createElement("i");
        i.style.left = p;
        lines.appendChild(i);
        d.setUTCMonth(d.getUTCMonth() + 3);
      }
    }

    document.querySelectorAll(".langs .l-row").forEach(row => {
      const val = row.querySelector(".l-val").textContent + " · " + Number(row.dataset.bytes).toLocaleString("en-US") + " bytes";
      const label = row.dataset.name + " · " + row.dataset.repos;
      const bar = row.querySelector(".l-bar");
      row.addEventListener("pointermove", e => show(e.clientX, bar.getBoundingClientRect().top, val, label));
      row.addEventListener("pointerleave", hide);
      row.addEventListener("focus", () => { const r = bar.getBoundingClientRect(); show(r.left + r.width / 2, r.top, val, label); });
      row.addEventListener("blur", hide);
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
