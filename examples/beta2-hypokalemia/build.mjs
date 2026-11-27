// Hipokalemia por β2-agonistas: corte isométrico de la membrana de una fibra muscular
// esquelética con la cascada β2 → Gs → adenilato ciclasa → cAMP → PKA → fosfolemano →
// Na⁺/K⁺-ATPasa. `node build.mjs` escribe la página oscura; `--light`, la clara.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { kitScript } from "../../scripts/inline-kit.mjs";
import * as M from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";

const W = 1060;
const H = 430;

// Mundo: x a lo largo de la membrana, y hacia el fondo, z arriba. 6 unidades ≈ 1 nm.
const NM = 6;
const X0 = -268;
const X1 = 252;
const YB = -62;
const YF = 0;
const FY = 10; // cara frontal de las proteínas: sobresalen del plano de corte
const MEM = [0, 30];
const FLOOR = -132;
const TOP = 88;

const BASE = { x: -280, y: -84, w: 560, d: 130, r: 9 };
const BASE_H = 15;
const FOOT_H = 6;

const P = k.fitProjection(
  [
    ...k.boxCorners(BASE, FLOOR - BASE_H - FOOT_H, FLOOR),
    [X0 - 8, YB - 8, TOP + 8],
    [X1 + 8, YB - 8, TOP + 8],
    [X0 - 8, YF + 8, TOP + 8],
  ],
  W,
  H,
  { pad: 14, azimuth: 60 },
);

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const poly = (pts) => k.pathOf(pts.map(at), true);
const seg = (a, b) => k.segment(a, b, P);
const depth = (x, y, z = 0) => k.depthOf([x, y, z], P);
const byDepth = (list, key) => [...list].sort((a, b) => depth(...key(a)) - depth(...key(b)));
const r1 = (v) => Math.round(v * 10) / 10;
const label = (text, [x, y], z, size = 7, tone = "hi") => k.faceTextSvg(k.topMatrix([x, y], z, P, "x"), text, { size, tone, anchor: "middle" });

// Una hélice transmembrana: cilindro ligeramente inclinado, con su arco de sello.
function helix(x, y, z0, z1, r = 4.2, tone = "mid") {
  return S(k.cylinder(x, y, r, z0, z1 - z0, P, 18, 0.4), { tone, inner: L(k.sideArc(x, y, r, (z0 + z1) / 2, P, 12), { tone: "faint" }) });
}
// Un sitio activo o de unión, dibujado en la cara de corte.
function site(kind, [x, fy, z], name, r = 3) {
  const y = fy + 0.15;
  const d = kind === "pocket" ? poly([[x - r, y, z - r], [x + r, y, z - r], [x + r, y, z + r], [x - r, y, z + r]]) : k.sideRing([x, y, z], r, "y", P, 18);
  return `<g class="et-site" data-kind="${kind}" data-site="${name}"><path class="et-site-glow" d="${d}"/><path class="et-site-mark" d="${d}"/></g>`;
}
const slot = (x, fy, z0, z1, w = 5) => {
  const y = fy + 0.1;
  const r = w / 2;
  const pts = [];
  for (let i = 0; i <= 8; i++) pts.push([x + r * Math.cos((i * Math.PI) / 8), y, z1 - r + r * Math.sin((i * Math.PI) / 8)]);
  for (let i = 0; i <= 8; i++) pts.push([x + r * Math.cos(Math.PI + (i * Math.PI) / 8), y, z0 + r + r * Math.sin(Math.PI + (i * Math.PI) / 8)]);
  return `<path class="et-slot" d="${poly(pts)}"/>`;
};

// ── Base y vitrina ───────────────────────────────────────────────────────────────
function base() {
  const z0 = FLOOR - BASE_H;
  const out = [`<path class="iso-halo" d="${k.haloOf(BASE, z0 - FOOT_H, BASE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(BASE, 26), (p) => [p[0], p[1]])) {
    out.push(S(k.cylinder(x, y, 9, z0 - FOOT_H, 2, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 7, z0 - FOOT_H + 2, FOOT_H - 2, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(BASE, z0, BASE_H, P, 8, 1.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(BASE, 6), FLOOR, P), { tone: "faint" }));
  const screws = k.corners(BASE, 12);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.6, FLOOR, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, FLOOR])), { size: 0.6 }));
  out.push(S(k.slabOf({ x: X0 - 10, y: YB - 10, w: X1 - X0 + 20, d: 12, r: 2 }, FLOOR, 3, P, 3, 0.5), { tone: "lo" }));
  out.push(S(k.slabOf({ x: X0 - 10, y: YB - 10, w: 12, d: YF - YB + 14, r: 2 }, FLOOR, 3, P, 3, 0.5), { tone: "lo" }));
  // Regla: 1 nm por marca menor, 5 nm por marca mayor.
  const strip = { x: -206, y: 24, w: 412, d: 9, r: 1.2 };
  out.push(S(k.slabOf(strip, FLOOR, 0.8, P, 3), { tone: "lo", crease: "none" }));
  const t = k.topTicks(strip.x + 10, strip.x + strip.w - 10, NM, 5, strip.y + 0.8, FLOOR + 0.8, [2.4, 4.6], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  out.push(D([at([strip.x + 4, strip.y + 4.5, FLOOR + 0.8]), at([strip.x + strip.w - 4, strip.y + 4.5, FLOOR + 0.8])], { size: 0.5 }));
  out.push(k.faceTextSvg(k.topMatrix([strip.x + 25, strip.y + 7.8], FLOOR + 0.8, P, "x"), "10 nm", { size: 3.6, tone: "lo", anchor: "middle" }));
  const plate = { x: -270, y: 14, w: 44, d: 20, r: 2 };
  out.push(S(k.slabOf(plate, FLOOR, 1, P, 4, 0.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(plate, 2), FLOOR + 1, P, 4), { tone: "faint" }));
  out.push(L([[6, 32], [11, 26], [16, 20]].map(([yy, len]) => k.lineOnTop([plate.x + 6, plate.y + yy], [plate.x + 6 + len, plate.y + yy], FLOOR + 1, P)).join(""), { tone: "lo", free: true }));
  out.push(D([at([plate.x + 3.5, plate.y + 3.5, FLOOR + 1]), at([plate.x + plate.w - 3.5, plate.y + plate.d - 3.5, FLOOR + 1])], { size: 0.45 }));
  return out.join("");
}

function walls() {
  const out = [];
  out.push(S(k.slabOf({ x: X0 - 9, y: YB - 9, w: 9, d: 9, r: 1.4 }, FLOOR, TOP + 6 - FLOOR, P, 3, 0.5), { tone: "mid" }));
  const left = { x: X0 - 4, y: YB, w: 4, d: YF - YB, r: 0 };
  const back = { x: X0, y: YB - 4, w: X1 - X0, d: 4, r: 0 };
  for (const plan of [left, back]) {
    out.push(`<g class="et-wall">${S(k.slabOf(plan, FLOOR, MEM[0] - FLOOR, P, 1), { tone: "lo", crease: "none" })}</g>`);
    out.push(`<g class="et-wall">${S(k.slabOf(plan, MEM[1], TOP - MEM[1], P, 1), { tone: "lo", crease: "none" })}</g>`);
  }
  const backFace = (z0, z1) => poly([[X0, YB, z0], [X1, YB, z0], [X1, YB, z1], [X0, YB, z1]]);
  const leftFace = (z0, z1) => poly([[X0, YB, z0], [X0, YF, z0], [X0, YF, z1], [X0, YB, z1]]);
  out.push(`<path class="hk-tint" data-zone="ecf" data-live="ecf-tint" d="${backFace(MEM[1], TOP) + leftFace(MEM[1], TOP)}"/>`);
  out.push(`<path class="hk-tint" data-zone="icf" d="${backFace(FLOOR, MEM[0]) + leftFace(FLOOR, MEM[0])}"/>`);
  const rules = [];
  for (let z = FLOOR + 18; z < MEM[0] - 6; z += 18) rules.push(seg([X0, YB, z], [X1, YB, z]) + seg([X0, YF, z], [X0, YB, z]));
  for (let z = MEM[1] + 18; z < TOP - 6; z += 18) rules.push(seg([X0, YB, z], [X1, YB, z]) + seg([X0, YF, z], [X0, YB, z]));
  out.push(L(rules.join(""), { tone: "faint" }));
  out.push(S(k.slabOf({ x: X0 - 9, y: YB - 9, w: X1 - X0 + 18, d: 7, r: 1.4 }, TOP, 6, P, 3, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf({ x: X0 - 9, y: YB - 2, w: 7, d: YF - YB + 11, r: 1.4 }, TOP, 6, P, 3, 0.5), { tone: "mid" }));
  out.push(D([at([X0 - 4.5, YB - 4.5, TOP + 6]), at([X1 + 4.5, YB - 4.5, TOP + 6]), at([X0 - 5.5, YF + 4.5, TOP + 6])], { size: 0.55 }));
  return out.join("");
}

// ── Bicapa ───────────────────────────────────────────────────────────────────────
function membrane() {
  const out = [`<g class="hk-mem" data-tip="mem">`];
  out.push(S(k.slabOf({ x: X0, y: YB, w: X1 - X0, d: YF - YB, r: 0 }, MEM[0], MEM[1] - MEM[0], P, 1), { tone: "mid" }));
  const band = (z0, z1) => poly([[X0, YF, z0], [X1, YF, z0], [X1, YF, z1], [X0, YF, z1]]) + poly([[X1, YF, z0], [X1, YB, z0], [X1, YB, z1], [X1, YF, z1]]);
  out.push(`<path class="hk-band" data-band="head" d="${band(MEM[1] - 6, MEM[1]) + band(MEM[0], MEM[0] + 6)}"/>`);
  out.push(`<path class="hk-band" data-band="core" d="${band(MEM[0] + 6, MEM[1] - 6)}"/>`);
  const heads = [];
  const tails = [];
  const mid = (MEM[0] + MEM[1]) / 2;
  const lipid = (x, y, axis) => {
    const p = (dx, z) => (axis === "x" ? [x + dx, y, z] : [x, y + dx, z]);
    const ring = (z) => (axis === "x" ? k.sideRing([x, y + 0.1, z], 2.05, "y", P, 12) : k.sideRing([x + 0.1, y, z], 2.05, "x", P, 12));
    heads.push(ring(MEM[1] - 2.6), ring(MEM[0] + 2.6));
    for (const [top, sign] of [[MEM[1] - 4.7, -1], [MEM[0] + 4.7, 1]]) {
      const end = mid - sign * 0.7;
      tails.push(k.pathOf([p(-0.85, top), p(-0.85, end)].map(at)));
      const kink = top + sign * 4.6;
      tails.push(k.pathOf([p(0.85, top), p(0.85, kink), p(1.6, kink + sign * 1.6), p(1.6, end)].map(at)));
    }
  };
  for (let x = X0 + 2.5; x < X1; x += 5) lipid(x, YF, "x");
  for (let y = YF - 2.5; y > YB; y -= 5) lipid(X1, y, "y");
  out.push(`<path class="hk-head" d="${heads.join("")}"/>`);
  out.push(L(tails.join(""), { tone: "lo", free: true, className: "hk-tail" }));
  const dots = [];
  for (let row = 0, y = YF - 4; y > YB + 2; y -= 6.5, row++) for (let x = X0 + 4 + (row % 2) * 3.25; x < X1 - 2; x += 6.5) dots.push(at([x, y, MEM[1]]));
  out.push(D(dots, { size: 0.55, tone: "faint" }));
  out.push(`</g>`);
  return out.join("");
}

// ── Piezas de la cascada ─────────────────────────────────────────────────────────
const SITES = {};
const PARTS = {};

// 1. Receptor β2: siete hélices en anillo, bolsillo de unión entre TM3, TM5 y TM6.
const BX = -196;
PARTS.b2 = (() => {
  const mem = [];
  const ring = Array.from({ length: 7 }, (_, i) => {
    const a = ((i * 360) / 7 - 100) * (Math.PI / 180);
    return { i, x: BX + 11.5 * Math.cos(a), y: -11 + 7.5 * Math.sin(a) };
  });
  for (const h of byDepth(ring, (h) => [h.x, h.y])) mem.push(helix(h.x, h.y, -5, h.i % 2 ? 36 : 33));
  // Bucles extracelulares y puente disulfuro, dibujados sobre la cara superior.
  mem.push(L(k.onTop([[BX - 10, -20], [BX - 4, -24], [BX + 7, -22], [BX + 12, -16]], 37, P), { tone: "lo" }));
  mem.push(D([at([BX - 10, -20, 37]), at([BX + 12, -16, 37])], { size: 0.55, tone: "hi" }));
  mem.push(site("pocket", [BX + 1, FY - 2, 20], "b2.pocket", 4));
  mem.push(label("β₂", [BX, -12], 40, 7.5));
  const cyt = [];
  // Hélice 8 y cola C-terminal, hacia el citosol.
  cyt.push(S(k.slabOf({ x: BX + 6, y: -16, w: 22, d: 5, r: 2.2 }, -11, 4.6, P, 3), { tone: "mid" }));
  return { mem: mem.join(""), cyt: cyt.join("") };
})();
SITES["b2.pocket"] = [BX + 1, FY + 2, 20];
SITES["b2.out"] = [BX + 1, FY + 2, 52];

// 2. Proteína Gs: α, β y γ bajo el receptor.
const GX = BX + 16;
PARTS.gs = (() => {
  const out = [];
  const lobes = [
    { x: GX + 16, y: -13, r: 10, h: 15, n: "β" },
    { x: GX + 27, y: -5, r: 7, h: 12, n: "γ" },
  ];
  for (const l of byDepth(lobes, (l) => [l.x, l.y])) out.push(S(k.cylinder(l.x, l.y, l.r, -30, l.h, P, 24, 0.5), { tone: "mid" }));
  out.push(`<g data-part="galpha">${S(k.cylinder(GX, -12, 11, -31, 16, P, 26, 0.6), { tone: "hi", crease: "lo" })}${site("gtp", [GX, -1.4, -23], "gs.gtp", 3.4)}${label("α", [GX, -12], -15, 6)}</g>`);
  out.push(label("Gs", [GX + 20, -10], -15, 5.5, "mid"));
  return out.join("");
})();
SITES["gs.gtp"] = [GX, 0, -23];
SITES["gs.ac"] = [-88, 0, -34];

// 3. Adenilato ciclasa: dos manojos de 6 hélices y dos dominios catalíticos C1 y C2.
const AX = -78;
PARTS.ac = (() => {
  const mem = [];
  const cols = [];
  for (let b = 0; b < 2; b++) for (let i = 0; i < 6; i++) cols.push({ x: AX - 32 + b * 44 + (i % 3) * 9, y: -18 + Math.floor(i / 3) * 12 });
  for (const c of byDepth(cols, (c) => [c.x, c.y])) mem.push(helix(c.x, c.y, -4, 34, 3.6));
  const cyt = [];
  for (const [dx, name] of [[-18, "C1"], [18, "C2"]]) {
    cyt.push(S(k.slabOf({ x: AX + dx - 15, y: -20, w: 30, d: FY + 20, r: 6 }, -46, 28, P, 7, 0.7), { tone: "mid" }));
    cyt.push(label(name, [AX + dx, -10], -18, 5.5, "mid"));
  }
  cyt.push(site("pocket", [AX, FY + 0.2, -34], "ac.cat", 4.4));
  return { mem: mem.join(""), cyt: cyt.join("") };
})();
SITES["ac.cat"] = [AX, FY + 3, -34];

// 4. PKA: tetrámero R₂C₂; el cAMP une las subunidades R y libera las C.
const KX = 16;
const PKA_Z = -76;
PARTS.pka = (() => {
  const out = [];
  const reg = [
    { x: KX - 13, y: -16 },
    { x: KX + 13, y: -16 },
  ];
  for (const r of byDepth(reg, (r) => [r.x, r.y])) {
    out.push(S(k.cylinder(r.x, r.y, 11, PKA_Z, 22, P, 24, 0.6), { tone: "mid", inner: L(k.sideArc(r.x, r.y, 11, PKA_Z + 11, P, 14), { tone: "faint" }) }));
    out.push(site("camp", [r.x, FY + 0.2, PKA_Z + 11], `pka.r${reg.indexOf(r)}`, 3.2));
  }
  out.push(label("R₂", [KX, -16], PKA_Z + 22, 6, "mid"));
  SITES["pka.r0"] = [reg[0].x, FY + 3, PKA_Z + 11];
  SITES["pka.r1"] = [reg[1].x, FY + 3, PKA_Z + 11];
  return out.join("");
})();
SITES["pka.cat"] = [KX, FY + 3, PKA_Z + 30];

// 5. Fosfolemano (FXYD1) y 6. Na⁺/K⁺-ATPasa.
const NX = 150;
const PLM_X = NX - 44;
PARTS.plm = (() => {
  const out = [helix(PLM_X, -12, -2, 36, 4.6, "hi")];
  out.push(S(k.slabOf({ x: PLM_X - 4.4, y: -17, w: 9, d: 10, r: 3 }, -20, 18, P, 4, 0.5), { tone: "hi" }));
  out.push(site("phos", [PLM_X, FY - 3, -12], "plm.ser", 2.8));
  out.push(label("FXYD1", [PLM_X, -12], 39, 5, "mid"));
  return out.join("");
})();
SITES["plm.ser"] = [PLM_X, FY, -12];

PARTS.pump = (() => {
  const mem = [];
  // Subunidad α: 10 hélices en dos filas; subunidad β: una hélice con su dominio glucosilado.
  const cols = [];
  for (let i = 0; i < 10; i++) cols.push({ x: NX - 24 + (i % 5) * 11, y: -20 + Math.floor(i / 5) * 12 });
  for (const c of byDepth(cols, (c) => [c.x, c.y])) mem.push(helix(c.x, c.y, -5, 35, 4));
  mem.push(helix(NX + 36, -14, -3, 37, 4.4, "mid"));
  mem.push(S(k.cylinder(NX + 36, -14, 9, 37, 9, P, 22, 0.6), { tone: "mid" }));
  mem.push(L(k.ring(NX + 36, -14, 5, 46, P, 16), { tone: "lo" }));
  mem.push(label("β", [NX + 36, -14], 46, 5, "mid"));
  // El canal iónico, en la cara de corte: entra K⁺ por arriba, sale Na⁺.
  mem.push(slot(NX - 8, FY, 2, 30, 5.2), slot(NX + 12, FY, 2, 30, 5.2));
  mem.push(label("α", [NX, -16], 38, 7));
  const cyt = [];
  // Dominios N, P y A de la cabeza citosólica.
  cyt.push(S(k.slabOf({ x: NX - 30, y: -22, w: 64, d: FY + 22, r: 7 }, -34, 30, P, 7, 0.8), { tone: "mid", inner: L(k.sideSeam({ x: NX - 30, y: -22, w: 64, d: FY + 22, r: 7 }, -18, P, 7), { tone: "faint" }) }));
  cyt.push(S(k.slabOf({ x: NX - 26, y: -18, w: 26, d: FY + 16, r: 6 }, -62, 30, P, 6, 0.6), { tone: "mid" }));
  cyt.push(S(k.slabOf({ x: NX + 4, y: -18, w: 26, d: FY + 16, r: 6 }, -56, 24, P, 6, 0.6), { tone: "mid" }));
  cyt.push(label("N", [NX - 13, -12], -32, 5, "mid"), label("P", [NX + 17, -12], -32, 5, "mid"));
  cyt.push(site("atp", [NX - 13, FY + 0.2, -48], "pump.atp", 3.6));
  cyt.push(site("phos", [NX + 17, FY + 0.2, -44], "pump.asp", 2.8));
  return { mem: mem.join(""), cyt: cyt.join("") };
})();
SITES["pump.atp"] = [NX - 13, FY + 3, -48];
SITES["pump.asp"] = [NX + 17, FY + 3, -44];
SITES["pump.in"] = [NX - 8, FY + 2, 34];
SITES["pump.out"] = [NX + 12, FY + 2, -8];
SITES["pump.naOut"] = [NX + 12, FY + 2, 34];

// 7. Canal de fuga de K⁺ (K2P): la salida pasiva que la bomba contrarresta.
const LX = 230;
PARTS.leak = (() => {
  const out = [];
  const ring = Array.from({ length: 4 }, (_, i) => {
    const a = ((i * 90) + 45) * (Math.PI / 180);
    return { x: LX + 9 * Math.cos(a), y: -11 + 6 * Math.sin(a) };
  });
  for (const h of byDepth(ring, (h) => [h.x, h.y])) out.push(helix(h.x, h.y, -3, 34, 4, "mid"));
  out.push(slot(LX, FY, 2, 30, 4.4));
  out.push(label("K2P", [LX, -12], 37, 5, "mid"));
  return out.join("");
})();
SITES["leak.in"] = [LX, FY + 2, -6];
SITES["leak.out"] = [LX, FY + 2, 34];

// ── Montaje ─────────────────────────────────────────────────────────────────────
const GRAD = `<defs>${[
  ["hk-g-sal", "--hk-sal"],
  ["hk-g-k", "--hk-k"],
  ["hk-g-na", "--hk-na"],
  ["hk-g-camp", "--hk-camp"],
  ["hk-g-atp", "--hk-atp"],
]
  .map(([id, tok]) => `<radialGradient id="${id}"><stop offset="0" style="stop-color:var(${tok});stop-opacity:.95"/><stop offset=".35" style="stop-color:var(${tok});stop-opacity:.4"/><stop offset="1" style="stop-color:var(${tok});stop-opacity:0"/></radialGradient>`)
  .join("")}</defs>`;

const wrap = (id, inner) => `<g class="hk-cx" data-cx="${id}" data-tip="${id}">${inner}</g>`;

const body = [
  GRAD,
  base(),
  walls(),
  wrap("gs", PARTS.gs),
  wrap("ac", PARTS.ac.cyt),
  wrap("pka", PARTS.pka),
  wrap("b2", PARTS.b2.cyt),
  wrap("plm", PARTS.plm),
  wrap("pump", PARTS.pump.cyt),
  membrane(),
  wrap("b2", PARTS.b2.mem),
  wrap("ac", PARTS.ac.mem),
  wrap("pump", PARTS.pump.mem),
  wrap("leak", PARTS.leak),
  `<g data-layer="fx"></g>`,
];

const LABEL =
  "Corte isométrico de la membrana de una fibra muscular esquelética. Arriba, el líquido extracelular y el plasma; en el centro, la bicapa lipídica cortada; abajo, el citosol de la fibra. De izquierda a derecha, embebidos en la membrana: el receptor β₂ de siete hélices con su bolsillo de unión, la proteína Gs bajo él, la adenilato ciclasa con sus dominios catalíticos C1 y C2, la PKA en el citosol, el fosfolemano junto a la Na⁺/K⁺-ATPasa con su cabeza citosólica, y un canal de fuga de K⁺. El salbutamol llega desde el plasma y pone en marcha la cascada; el potasio entra en la fibra y su concentración plasmática cae.";

const figure = k.figureSvg({ width: W, height: H, label: LABEL, body });

const pct = ([sx, sy]) => [r1((sx / W) * 100), r1((sy / H) * 100)];
const ZONES = [
  { id: "ecf", text: "Plasma / líquido extracelular", at: pct(at([X0, YF, 74])) },
  { id: "mem", text: "Membrana (sarcolema)", at: pct(at([X0, YF, 20])) },
  { id: "icf", text: "Citosol de la fibra muscular", at: pct(at([X0, YF, -70])) },
];

const DATA = { P, W, H, SITES, MEM, X: [X0, X1], YF, FY, TOP, FLOOR, NX, LX, BX, AX, KX, PLM_X, PKA_Z };

const TIPS = {
  b2: {
    name: "Receptor β₂-adrenérgico",
    formal: "ADRB2 · receptor acoplado a proteína G (GPCR de 7 hélices)",
    lines: ["El salbutamol se une en el bolsillo entre TM3, TM5 y TM6", "Hay receptores β₂ en músculo esquelético, no solo en el bronquio", "Acoplado a Gs → adenilato ciclasa → cAMP", "La respuesta hipokalémica se bloquea con ICI 118551 (antagonista β₂ selectivo)"],
  },
  gs: { name: "Proteína Gs", formal: "Proteína G heterotrimérica estimuladora (αs β γ)", lines: ["El receptor activado intercambia GDP por GTP en la subunidad α", "αs-GTP se separa y activa la adenilato ciclasa", "La teofilina y la cafeína actúan después, sobre la degradación del cAMP"] },
  ac: { name: "Adenilato ciclasa", formal: "Adenilil ciclasa de membrana (12 hélices, dominios C1 y C2)", lines: ["Convierte ATP en cAMP + PPi", "El cAMP plasmático sube en espejo con la caída del K⁺", "Las fosfodiesterasas lo degradan: la teofilina las inhibe y potencia el efecto"] },
  pka: { name: "Proteína cinasa A", formal: "PKA · tetrámero R₂C₂ dependiente de cAMP", lines: ["Cuatro moléculas de cAMP se unen a las subunidades R", "Las subunidades catalíticas C quedan libres", "Fosforilan el fosfolemano y otros sustratos"] },
  plm: { name: "Fosfolemano", formal: "FXYD1 · subunidad reguladora de la Na⁺/K⁺-ATPasa", lines: ["Sin fosforilar frena la bomba (baja su afinidad por Na⁺ intracelular)", "La PKA lo fosforila en Ser68 y retira ese freno", "Es el interruptor que convierte la señal β₂ en transporte de K⁺"] },
  pump: {
    name: "Na⁺/K⁺-ATPasa",
    formal: "Bomba de sodio y potasio (subunidades α y β)",
    lines: ["Saca 3 Na⁺ e introduce 2 K⁺ por cada ATP hidrolizado", "Es electrogénica: hiperpolariza la fibra", "En reposo solo ~5 % de las bombas están activas: hay gran reserva", "El músculo esquelético guarda ~2600 mmol de K⁺, 46 veces el del extracelular"],
  },
  leak: { name: "Canal de fuga de K⁺", formal: "Canales K2P y otros canales de reposo", lines: ["Dejan salir K⁺ a favor de gradiente", "En reposo, la fuga y la bomba están en equilibrio", "El β₂ rompe ese equilibrio a favor de la entrada"] },
  mem: { name: "Sarcolema", formal: "Bicapa de fosfolípidos de la fibra muscular", lines: ["≈ 5 nm de espesor con las cabezas polares", "Separa ~140 mmol/L de K⁺ dentro de ~4 mmol/L fuera", "El gradiente de K⁺ fija el potencial de reposo"] },
};

const neb = M.curveOf("neb", {});
const neb3 = M.curveOf("neb", { repeats: 3 });
const iv = M.curveOf("iv", {});
const nadir = M.nadirOf(neb3);
const caption = `Hipokalemia por β₂-agonistas, a escala aproximada (6 unidades ≈ 1 nm; la regla mide 10 nm por tramo mayor). El salbutamol no "pierde" potasio: lo redistribuye. Al unirse al receptor β₂ del músculo esquelético activa Gs, la adenilato ciclasa y el cAMP; la PKA fosforila el fosfolemano (FXYD1), que deja de frenar la Na⁺/K⁺-ATPasa, y la bomba aumenta su afinidad por el Na⁺ intracelular y acelera. Por cada ATP saca 3 Na⁺ e introduce 2 K⁺. Como el músculo esquelético contiene ~${M.MUSCLE_K} mmol de K⁺ frente a los ~${Math.round(M.ECF_K)} mmol del espacio extracelular, basta desviar unos pocos milimoles para que el K⁺ plasmático caiga. En este modelo descriptivo, una nebulización de 2.5 mg lleva el K⁺ de ${M.K_PLASMA_0.toFixed(1)} a ${M.nadirOf(neb).k.toFixed(2)} mmol/L hacia los ${M.nadirOf(neb).t} min; tres nebulizaciones seguidas, a ${nadir.k.toFixed(2)} mmol/L; una infusión intravenosa, a ${M.nadirOf(iv).k.toFixed(2)} mmol/L. La teofilina, al inhibir la fosfodiesterasa, potencia la caída. El efecto es transitorio: al cesar el fármaco el K⁺ vuelve a su valor en 2-3 horas. La misma vía explica por qué el salbutamol se usa para tratar la hiperkalemia.`;

const panel = `
<section class="hk-panel" aria-label="Controles de la simulación">
  <div class="hk-actions">
    <button type="button" class="hk-btn" data-act="puff"><span class="hk-dot"></span>2 puffs (200 µg)</button>
    <button type="button" class="hk-btn" data-act="neb"><span class="hk-dot"></span>Nebulizar 2.5 mg</button>
    <button type="button" class="hk-btn" data-act="iv"><span class="hk-dot"></span>Infusión IV</button>
    <label class="hk-toggle"><input type="checkbox" data-act="theo"><span>+ teofilina</span></label>
    <button type="button" class="hk-btn" data-quiet="" data-act="reset">Reiniciar</button>
  </div>
  <div class="hk-meters">
    <div class="hk-meter" data-tone="k">
      <span class="hk-k">K⁺ plasmático</span>
      <span class="hk-v"><b data-out="k">4.20</b><small>mmol/L</small><span class="hk-tag" data-out="zone">normal</span></span>
      <span class="hk-track" aria-hidden="true"><span class="hk-fill" data-out="kbar"></span><span class="hk-mark" style="left:${r1(((M.MILD - 2) / 3) * 100)}%"></span></span>
      <span class="hk-foot"><span>2.0</span><span>umbral 3.5</span><span>5.0</span></span>
    </div>
    <div class="hk-meter" data-tone="camp">
      <span class="hk-k">Señal β₂ → cAMP</span>
      <span class="hk-v"><b data-out="camp">0</b><small>%</small></span>
      <span class="hk-track" aria-hidden="true"><span class="hk-fill" data-out="cbar"></span></span>
      <span class="hk-foot"><span>Bomba <b data-out="pump">basal</b></span><span>K⁺ al músculo <b data-out="flux">0.0</b> mmol/min</span></span>
    </div>
    <div class="hk-meter" data-tone="t">
      <span class="hk-k">Tiempo simulado</span>
      <span class="hk-v"><b data-out="time">0</b><small>min</small></span>
      <canvas class="hk-chart" width="420" height="96" aria-hidden="true"></canvas>
      <span class="hk-foot"><span>0</span><span>120 min</span></span>
    </div>
  </div>
  <p class="hk-log" data-out="log" aria-live="polite">Pulsa una dosis. Cada partícula de K⁺ representa un paquete de iones, no un ion suelto.</p>
</section>`;

const zones = ZONES.map((z) => `<span class="hk-zone" data-zone="${z.id}" style="top:${z.at[1]}%">${z.text}</span>`).join("");
const stage = `<div class="hk-stage" tabindex="0" role="group" aria-label="Cascada β₂ en el músculo esquelético. Pasa el cursor por cada proteína para ver su función. Teclas: P dos puffs, N nebulización, I intravenoso, R reiniciar.">${zones}${figure}<div class="hk-tip" role="tooltip" hidden></div></div>`;

const plate = k.plateHtml({
  fig: "Fig 1",
  title: "Hipokalemia por β₂-agonistas",
  hint: "Pasa el cursor por cada proteína",
  readout: "K⁺ 4.20 mmol/L",
  keys: [
    { mark: "lit", label: "Salbutamol" },
    { mark: "blue", label: "K⁺ (entra en la fibra)" },
    { mark: "green", label: "Na⁺ (sale de la fibra)" },
    { mark: "raised", label: "Cascada β₂ → Gs → AC → cAMP → PKA" },
  ],
  caption,
  body: stage,
});

const CSS = readFileSync(join(HERE, "hk.css"), "utf8");
const MODEL = readFileSync(join(HERE, "model.mjs"), "utf8").replace(/^export /gm, "");
const LIVE = readFileSync(join(HERE, "live.js"), "utf8").replace("__DATA__", JSON.stringify(DATA)).replace("__TIPS__", JSON.stringify(TIPS));
const page = k
  .pageHtml({
    title: "Hipokalemia por β₂-agonistas",
    theme,
    body: `<style>${CSS}</style><header class="hk-head"><p class="hk-eyebrow">Farmacología · equilibrio del potasio</p><h1>¿Por qué el salbutamol baja el potasio?</h1><p class="hk-sub">El potasio no se pierde: se redistribuye. La vía β₂ → Gs → adenilato ciclasa → cAMP → PKA → fosfolemano acelera la Na⁺/K⁺-ATPasa del músculo esquelético, que guarda 46 veces más potasio que todo el espacio extracelular.</p></header>${panel}<div class="hk">${plate}</div>`,
    script: kitScript() + MODEL + LIVE,
    width: 1100,
  })
  .replace('<html lang="en">', '<html lang="es">');
const name = theme === "light" ? "beta2-hypokalemia-light.html" : "beta2-hypokalemia.html";
writeFileSync(join(HERE, name), page);
console.log("wrote", name, `${(page.length / 1024).toFixed(0)} KB`, `scale ${P.scale.toFixed(3)}`);
