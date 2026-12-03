// Small helpers for the ePortfolio: scroll fade-ins, the live decision
// matrix, and the energy / payback calculator. No libraries needed.

// ---------- Fade-in on scroll ----------
(() => {
  const els = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) { els.forEach(e => e.classList.add("in")); return; }
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  els.forEach(e => io.observe(e));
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
      row.querySelector(".nm").innerHTML = options[i].name + (isBest ? '<span class="crown">TOP PICK</span>' : "");
    });
    const winner = options[totals.indexOf(best)].name;
    note.textContent = winner.startsWith("Enthalpy")
      ? "The enthalpy wheel stays on top for most weightings — only a big push on air quality flips it."
      : `With these weights, ${winner} wins. This is why we tested the weights instead of trusting one guess.`;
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
      ? "Pays for itself in under 5 years — meets REQ-02."
      : "Takes 5+ years to pay back — would fail REQ-02.";
  }
  Object.values(ins).forEach(i => i.addEventListener("input", render));
  root.querySelector("#c-reset").addEventListener("click", () => {
    ins.flow.value = 1; ins.eff.value = 60; ins.dT.value = 22; ins.hours.value = 2500; ins.cost.value = 15000; ins.price.value = 0.10;
    render();
  });
  render();
})();
