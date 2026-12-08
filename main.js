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
