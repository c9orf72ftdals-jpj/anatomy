// Capa viva: una simulación sobre reloj simulado. Todos los contadores, la gráfica y el ritmo
// de la bomba salen del mismo modelo (model.mjs) que mueve las partículas.
const D = __DATA__;
const TIPS = __TIPS__;
const PJ = D.P;
const NS = "http://www.w3.org/2000/svg";
const root = document.querySelector(".hk");
const stage = root.querySelector(".hk-stage");
const svg = stage.querySelector("svg");
const tipBox = stage.querySelector(".hk-tip");
const readoutEl = root.querySelector("[data-readout]");
const LF = svg.querySelector('[data-layer="fx"]');
const ecfTint = svg.querySelector('[data-live="ecf-tint"]');
const chart = document.querySelector(".hk-chart");
const ctx = chart.getContext("2d");
const outEl = Object.fromEntries([...document.querySelectorAll("[data-out]")].map((el) => [el.dataset.out, el]));
const siteEls = {};
svg.querySelectorAll("[data-site]").forEach((el) => (siteEls[el.dataset.site] = el));
const cxEls = {};
for (const id of ["b2", "gs", "ac", "pka", "plm", "pump", "leak"]) cxEls[id] = [...svg.querySelectorAll(`.hk-cx[data-cx="${id}"]`)];
const theoBox = document.querySelector('[data-act="theo"]');
const still = matchMedia("(prefers-reduced-motion: reduce)");
const SITE = D.SITES;
const clampTo = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ease = (t) => t * t * (3 - 2 * t);
const rand = (a, b) => a + Math.random() * (b - a);

// ── Reloj simulado ─────────────────────────────────────────────────────────────
// 1 segundo real ≈ 1 minuto simulado mientras el efecto está vivo.
const MIN_PER_SEC = 1;
let simMin = 0;
let gen = 0;
let waits = [];
let laters = [];
const sleep = (s) => new Promise((resolve) => waits.push({ t: simMin + s, resolve, gen }));
const later = (s, fn) => laters.push({ t: simMin + s, fn, gen });

// ── Partículas ─────────────────────────────────────────────────────────────────
const sprites = new Set();
class Sprite {
  constructor(html, pos, cls, attrs = {}) {
    this.el = document.createElementNS(NS, "g");
    this.el.setAttribute("class", cls);
    for (const [k, v] of Object.entries(attrs)) this.el.setAttribute(k, v);
    this.el.innerHTML = html;
    LF.appendChild(this.el);
    this.pos = [...pos];
    this.alpha = 1;
    this.tween = null;
    this.fade = null;
    this.dirty = true;
    sprites.add(this);
    this.place();
  }
  place() {
    const [sx, sy] = iso(this.pos, PJ);
    this.el.setAttribute("transform", `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    this.el.style.opacity = this.alpha < 0.999 ? this.alpha.toFixed(3) : "";
    this.dirty = false;
  }
  set(pos) {
    this.pos = [...pos];
    this.dirty = true;
  }
  kill() {
    sprites.delete(this);
    this.el.remove();
  }
}
function move(sp, points, dur, { onVertex, easing = ease } = {}) {
  const pts = [sp.pos, ...points];
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + dist3(pts[i - 1], pts[i]));
  return new Promise((resolve) => {
    if (lens[lens.length - 1] < 1e-6 || dur <= 0) {
      sp.set(pts[pts.length - 1]);
      resolve();
      return;
    }
    sp.tween = { pts, lens, t: 0, dur, resolve, onVertex, easing, passed: 0, gen };
  });
}
function fadeTo(sp, to, dur) {
  return new Promise((resolve) => (sp.fade = { from: sp.alpha, to, t: 0, dur: Math.max(0.01, dur), resolve }));
}
const vanish = (sp, dur = 0.5) => fadeTo(sp, 0, dur).then(() => sp.kill());

const GLOW = (id, r) => `<circle r="${r}" fill="url(#${id})"/>`;
const ionHtml = (sym, grad) => `${GLOW(grad, 7)}<circle class="hk-core" r="3.3"/><text text-anchor="middle" y="1.9">${sym}</text>`;
const HTML = {
  k: ionHtml("K", "hk-g-k"),
  na: ionHtml("Na", "hk-g-na"),
  sal: `${GLOW("hk-g-sal", 9)}<circle class="hk-core" r="4"/><text text-anchor="middle" y="2">S</text>`,
  camp: `${GLOW("hk-g-camp", 7)}<circle class="hk-core" r="2.8"/><text text-anchor="middle" y="-5">cAMP</text>`,
  atp: `${GLOW("hk-g-atp", 7)}<circle class="hk-core" r="2.8"/><text text-anchor="middle" y="-5">ATP</text>`,
  pi: `<circle class="hk-core" r="2.2"/><text text-anchor="middle" y="-4.5">P</text>`,
};
const ion = (kind, pos) => new Sprite(HTML[kind], pos, "hk-fx hk-ion", { "data-kind": kind });
const mol = (kind, pos) => new Sprite(HTML[kind], pos, "hk-fx hk-mol", { "data-kind": kind });
const salbutamol = (pos) => new Sprite(HTML.sal, pos, "hk-fx hk-sal");

function flash(name, hold = 0.6) {
  const el = siteEls[name];
  if (!el) return;
  el.setAttribute("data-on", "");
  const token = (el._on = (el._on || 0) + 1);
  later(hold, () => {
    if (el._on === token) el.removeAttribute("data-on");
  });
}
function lightUp(id, on) {
  for (const el of cxEls[id] || []) el.toggleAttribute("data-on", on);
}

// ── Estado del modelo ──────────────────────────────────────────────────────────
let state = blank();
const history = [{ t: 0, k: K_PLASMA_0 }];
let cascadeOn = false;
let busy = false;

function log(text) {
  if (outEl.log.textContent !== text) outEl.log.textContent = text;
}

// Secuencia de la cascada, una vez por dosis: el fármaco baja, enciende cada paso y deja la
// bomba acelerada mientras haya cAMP.
async function cascade(kind) {
  const myGen = gen;
  busy = true;
  const pocket = SITE["b2.pocket"];
  const s = salbutamol([pocket[0] + rand(-20, 20), D.YF + rand(10, 26), D.TOP - 14]);
  s.alpha = 0;
  fadeTo(s, 1, 0.3);
  log(`${DOSES[kind].label}: el salbutamol llega al receptor β₂ del músculo esquelético`);
  await move(s, [[pocket[0] + 6, D.YF + 8, 56], pocket], 1.6);
  if (myGen !== gen) return;
  flash("b2.pocket", 2.5);
  lightUp("b2", true);
  await sleep(0.4);
  // Gs: la subunidad α cambia GDP por GTP y va a la ciclasa.
  flash("gs.gtp", 2);
  lightUp("gs", true);
  log("Gs: la subunidad α intercambia GDP por GTP y se desplaza");
  const ga = mol("atp", SITE["gs.gtp"]);
  ga.el.querySelector("text").textContent = "GTP";
  await move(ga, [SITE["ac.cat"]], 1.4);
  if (myGen !== gen) return;
  ga.kill();
  // Adenilato ciclasa: ATP → cAMP.
  flash("ac.cat", 2.5);
  lightUp("ac", true);
  log("Adenilato ciclasa: ATP → cAMP");
  for (let i = 0; i < 3; i++) {
    const a = mol("atp", [D.AX + rand(-30, 30), D.YF + rand(16, 30), -70]);
    a.alpha = 0;
    fadeTo(a, 1, 0.3);
    move(a, [SITE["ac.cat"]], 1).then(() => {
      a.el.setAttribute("data-kind", "camp");
      a.el.innerHTML = HTML.camp;
      return move(a, [SITE[`pka.r${i % 2}`]], 1.3);
    }).then(() => {
      if (myGen !== gen) return;
      flash(`pka.r${i % 2}`, 2.5);
      return vanish(a, 0.4);
    });
    await sleep(0.35);
    if (myGen !== gen) return;
  }
  await sleep(0.8);
  if (myGen !== gen) return;
  lightUp("pka", true);
  log("PKA: el cAMP libera las subunidades catalíticas");
  // PKA fosforila el fosfolemano.
  const p = mol("pi", SITE["pka.cat"]);
  await move(p, [[(SITE["pka.cat"][0] + SITE["plm.ser"][0]) / 2, D.YF + 14, D.PKA_Z + 40], SITE["plm.ser"]], 1.6);
  if (myGen !== gen) return;
  p.kill();
  flash("plm.ser", 4);
  lightUp("plm", true);
  log("PKA fosforila el fosfolemano (FXYD1): se retira el freno de la bomba");
  await sleep(0.6);
  if (myGen !== gen) return;
  lightUp("pump", true);
  cascadeOn = true;
  log("Na⁺/K⁺-ATPasa acelerada: entran 2 K⁺ y salen 3 Na⁺ por cada ATP");
  busy = false;
}

// Un ciclo de la bomba: ATP, 3 Na⁺ fuera, 2 K⁺ dentro.
async function pumpCycle() {
  const myGen = gen;
  const a = mol("atp", [D.NX - 13 + rand(-14, 14), D.YF + rand(16, 26), -86]);
  a.alpha = 0;
  fadeTo(a, 1, 0.25);
  move(a, [SITE["pump.atp"]], 0.8).then(() => {
    if (myGen !== gen) return;
    flash("pump.atp", 0.6);
    flash("pump.asp", 0.8);
    return vanish(a, 0.3);
  });
  for (let i = 0; i < NA_OUT; i++) {
    const n = ion("na", [D.NX + rand(2, 22), D.YF + rand(8, 20), rand(-40, -24)]);
    n.alpha = 0;
    fadeTo(n, 1, 0.25);
    move(n, [[D.NX + 12, D.YF + 1.5, -4], [D.NX + 12, D.YF + 1.5, 32], [D.NX + 12 + rand(-12, 18), D.YF - rand(2, 14), rand(46, 74)]], 1.5 + i * 0.12).then(() => vanish(n, 0.5));
    await sleep(0.1);
    if (myGen !== gen) return;
  }
  for (let i = 0; i < K_IN; i++) {
    const kIon = ion("k", [D.NX - 8 + rand(-16, 12), D.YF - rand(2, 14), rand(50, 78)]);
    kIon.alpha = 0;
    fadeTo(kIon, 1, 0.25);
    move(kIon, [[D.NX - 8, D.YF + 1.5, 32], [D.NX - 8, D.YF + 1.5, -4], [D.NX - 8 + rand(-24, 16), D.YF + rand(10, 24), rand(-48, -26)]], 1.5 + i * 0.12).then(() => vanish(kIon, 0.6));
    await sleep(0.1);
    if (myGen !== gen) return;
  }
}

// Fuga pasiva de K⁺ hacia el plasma: lo que la bomba contrarresta.
async function leakOne() {
  const kIon = ion("k", [D.LX + rand(-14, 14), D.YF + rand(10, 22), rand(-44, -28)]);
  kIon.alpha = 0;
  fadeTo(kIon, 1, 0.25);
  await move(kIon, [[D.LX, D.YF + 1.5, -4], [D.LX, D.YF + 1.5, 32], [D.LX + rand(-14, 10), D.YF - rand(2, 12), rand(46, 70)]], 1.8);
  await vanish(kIon, 0.6);
}

// ── Lecturas ───────────────────────────────────────────────────────────────────
let shown = {};
function show(key, text) {
  if (shown[key] === text) return;
  shown[key] = text;
  if (outEl[key]) outEl[key].textContent = text;
}
function readouts() {
  const kv = state.k;
  const zone = zoneOf(kv);
  show("k", kv.toFixed(2));
  show("zone", zone);
  show("camp", Math.round(state.camp * 100));
  show("time", Math.round(simMin));
  show("flux", state.influx.toFixed(2));
  show("pump", state.camp < 0.04 ? "basal" : state.camp < 0.3 ? "acelerada" : "máxima");
  const kMeter = outEl.k.closest(".hk-meter");
  if (kMeter.dataset.zone !== zone) kMeter.dataset.zone = zone;
  const bar = `${clampTo(((kv - 2) / 3) * 100, 0, 100).toFixed(1)}%`;
  if (shown.kbar !== bar) {
    shown.kbar = bar;
    outEl.kbar.style.width = bar;
    ecfTint.style.opacity = (0.05 + clampTo((kv - 2) / 3, 0, 1) * 0.18).toFixed(3);
  }
  const cbar = `${(state.camp * 100).toFixed(1)}%`;
  if (shown.cbar !== cbar) {
    shown.cbar = cbar;
    outEl.cbar.style.width = cbar;
  }
  const card = `K⁺ ${kv.toFixed(2)} mmol/L`;
  if (readoutEl.textContent !== card) readoutEl.textContent = card;
}

function drawChart() {
  const w = chart.width;
  const h = chart.height;
  const css = getComputedStyle(root);
  const ink = css.getPropertyValue("--hk-k").trim() || "#7fb4ff";
  const faint = css.getPropertyValue("--anatomy-faint").trim() || "#2a2a2a";
  const warn = css.getPropertyValue("--hk-warn").trim() || "#ffb547";
  ctx.clearRect(0, 0, w, h);
  const T = 120;
  const yOf = (k) => h - ((k - 2.5) / 2.2) * h;
  ctx.strokeStyle = faint;
  ctx.lineWidth = 1;
  for (const kv of [3, 3.5, 4]) {
    ctx.beginPath();
    ctx.moveTo(0, yOf(kv));
    ctx.lineTo(w, yOf(kv));
    ctx.stroke();
  }
  ctx.strokeStyle = warn;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, yOf(MILD));
  ctx.lineTo(w, yOf(MILD));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  history.forEach((p, i) => {
    const x = (Math.min(p.t, T) / T) * w;
    const y = yOf(p.k);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.stroke();
}

// ── Bucle ──────────────────────────────────────────────────────────────────────
let frame = 0;
let last = 0;
let visible = true;
let nextPump = 0;
let nextLeak = 0;
function advance(dtMin) {
  simMin += dtMin;
  if (waits.length) {
    const due = waits.filter((w) => w.t <= simMin);
    if (due.length) {
      waits = waits.filter((w) => w.t > simMin);
      for (const w of due) if (w.gen === gen) w.resolve();
    }
  }
  if (laters.length) {
    const due = laters.filter((w) => w.t <= simMin);
    if (due.length) {
      laters = laters.filter((w) => w.t > simMin);
      for (const w of due) if (w.gen === gen) w.fn();
    }
  }
  state = step(state, dtMin, { theo: theoBox.checked });
  const t = Math.round(simMin);
  if (t > (history[history.length - 1]?.t ?? -1)) {
    history.push({ t, k: state.k });
    drawChart();
  }
  if (cascadeOn && state.camp < 0.04) {
    cascadeOn = false;
    for (const id of ["b2", "gs", "ac", "pka", "plm", "pump"]) lightUp(id, false);
    log("El efecto se agota: el K⁺ vuelve hacia su valor basal en 2-3 horas");
  }
  // Ritmo de la bomba y de la fuga, proporcional al modelo.
  if (simMin >= nextPump && !still.matches) {
    nextPump = simMin + 2.6 / (0.35 + state.camp * 2.6);
    if (cascadeOn || state.camp > 0.05) pumpCycle();
  }
  if (simMin >= nextLeak && !still.matches) {
    nextLeak = simMin + rand(3.4, 5.4);
    leakOne();
  }
}
function tweens(dtSec) {
  for (const sp of [...sprites]) {
    const tw = sp.tween;
    if (tw) {
      tw.t = Math.min(tw.dur, tw.t + dtSec);
      const total = tw.lens[tw.lens.length - 1];
      const s = tw.easing(tw.t / tw.dur) * total;
      let i = 1;
      while (i < tw.lens.length - 1 && tw.lens[i] < s) i++;
      const span = tw.lens[i] - tw.lens[i - 1] || 1;
      sp.set(lerp3(tw.pts[i - 1], tw.pts[i], clampTo((s - tw.lens[i - 1]) / span, 0, 1)));
      if (tw.t >= tw.dur) {
        sp.tween = null;
        if (tw.gen === gen) tw.resolve();
      }
    }
    const f = sp.fade;
    if (f) {
      f.t = Math.min(f.dur, f.t + dtSec);
      sp.alpha = f.from + (f.to - f.from) * (f.t / f.dur);
      sp.dirty = true;
      if (f.t >= f.dur) {
        sp.fade = null;
        f.resolve();
      }
    }
  }
}
function tick(now) {
  const real = last ? Math.min((now - last) / 1000, 1 / 15) : 1 / 60;
  last = now;
  tweens(real);
  const dtMin = real * MIN_PER_SEC;
  const steps = Math.ceil(dtMin / 0.5);
  for (let i = 0; i < steps; i++) advance(dtMin / steps);
  for (const sp of sprites) if (sp.dirty) sp.place();
  readouts();
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => {
  if (!frame && visible) {
    last = 0;
    frame = requestAnimationFrame(tick);
  }
};
new IntersectionObserver((e) => {
  visible = e[e.length - 1].isIntersecting;
  if (visible) run();
}).observe(stage);
document.addEventListener("visibilitychange", () => {
  visible = !document.hidden;
  if (visible) run();
});

// ── Controles ──────────────────────────────────────────────────────────────────
function reset() {
  gen++;
  waits = [];
  laters = [];
  busy = false;
  cascadeOn = false;
  for (const sp of [...sprites]) sp.kill();
  Object.values(siteEls).forEach((el) => el.removeAttribute("data-on"));
  for (const id of Object.keys(cxEls)) lightUp(id, false);
  state = blank();
  simMin = 0;
  history.length = 0;
  history.push({ t: 0, k: K_PLASMA_0 });
  nextPump = 0;
  nextLeak = 0;
  drawChart();
  log("Reiniciado: K⁺ basal 4.20 mmol/L.");
}
function dose(kind) {
  state.depot += DOSES[kind].amount;
  state.tAbs = DOSES[kind].tAbs;
  if (!busy) cascade(kind);
  else log(`${DOSES[kind].label}: dosis añadida`);
  run();
}
document.querySelectorAll("button[data-act]").forEach((b) =>
  b.addEventListener("click", () => (b.dataset.act === "reset" ? reset() : dose(b.dataset.act))),
);
theoBox.addEventListener("change", () => log(theoBox.checked ? "Teofilina: inhibe la fosfodiesterasa, el cAMP dura más y la caída de K⁺ se potencia" : "Teofilina retirada"));
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
  const map = { p: "puff", n: "neb", i: "iv", r: "reset" };
  const act = map[e.key.toLowerCase()];
  if (!act) return;
  e.preventDefault();
  act === "reset" ? reset() : dose(act);
});

// ── Tooltips ───────────────────────────────────────────────────────────────────
let hot = null;
const HUE = { b2: [268, "48%"], gs: [218, "52%"], ac: [196, "48%"], pka: [28, "58%"], plm: [330, "52%"], pump: [158, "44%"], leak: [212, "20%"], mem: [214, "14%"] };
function setHot(key) {
  if (key === hot) return;
  svg.querySelectorAll(".hk-cx[data-hot]").forEach((el) => el.removeAttribute("data-hot"));
  hot = key;
  if (key) svg.querySelectorAll(`.hk-cx[data-cx="${key}"]`).forEach((el) => el.setAttribute("data-hot", ""));
}
function pointAt(event) {
  const hit = event.target.closest?.("[data-tip]");
  const key = hit?.dataset.tip;
  if (!key || !TIPS[key]) {
    tipBox.hidden = true;
    setHot(null);
    return;
  }
  setHot(key);
  if (tipBox.dataset.key !== key) {
    tipBox.dataset.key = key;
    const t = TIPS[key];
    tipBox.innerHTML = `<h3>${t.name}</h3><p>${t.formal}</p><ul>${t.lines.map((l) => `<li>${l}</li>`).join("")}</ul>`;
    const hue = HUE[key] || [214, "14%"];
    tipBox.style.setProperty("--h", hue[0]);
    tipBox.style.setProperty("--s", hue[1]);
  }
  tipBox.hidden = false;
  const box = stage.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  tipBox.style.left = `${clampTo(x + 16, 4, box.width - tipBox.offsetWidth - 4)}px`;
  tipBox.style.top = `${y + 18 + tipBox.offsetHeight > box.height ? y - tipBox.offsetHeight - 14 : y + 18}px`;
}
stage.addEventListener("pointermove", pointAt);
stage.addEventListener("pointerdown", pointAt);
stage.addEventListener("pointerleave", () => {
  tipBox.hidden = true;
  setHot(null);
});

drawChart();
readouts();
run();
