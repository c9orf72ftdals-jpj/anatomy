// La farmacología que muestra la figura, como un módulo puro. El build la lee para el pie de
// figura y la página la incrusta: todo contador y toda curva salen de aquí.

// Potasio: el músculo esquelético guarda el mayor reservorio del organismo (~2600 mmol),
// unas 46 veces el contenido total del espacio extracelular (Clausen, 2010).
export const K_PLASMA_0 = 4.2;      // mmol/L
export const ECF_L = 14;            // litros de líquido extracelular
export const MUSCLE_K = 2600;       // mmol de K+ en músculo esquelético
export const ECF_K = K_PLASMA_0 * ECF_L; // ~59 mmol en el extracelular

// Caída máxima alcanzable de K+ plasmático por estímulo β2 puro (Emax del modelo).
export const DROP_MAX = 1.5;

// Dosis equivalentes, en "unidades de estímulo" en el compartimento efecto. Calibradas para
// reproducir las caídas descritas: 2 puffs ~0.2-0.3; nebulización 2.5 mg ~0.4-0.5;
// nebulizaciones repetidas / IV ~0.7-1.0 mmol/L.
export const DOSES = {
  puff: { label: "2 puffs (200 µg) inhalados", amount: 0.55, tAbs: 6 },
  neb: { label: "Nebulización 2.5 mg", amount: 1.5, tAbs: 10 },
  iv: { label: "Infusión IV (5 µg/min)", amount: 3.4, tAbs: 16 },
};
export const EC50 = 1.6;            // unidades de estímulo
export const T_ELIM = 42;           // min, semivida del efecto (desaparición del estímulo)
export const THEO_FACTOR = 1.7;     // potenciación por teofilina (Whyte 1988)

// Ocupación del receptor → cAMP (0-1). Relación hiperbólica simple.
export const camp = (c, theo) => {
  const eff = c * (theo ? THEO_FACTOR : 1);
  return eff / (eff + EC50);
};

// El flujo neto de K+ hacia el músculo es proporcional al cAMP; el reposo lo equilibra una
// fuga pasiva de K+ hacia el plasma. mmol/min.
export const PUMP_GAIN = 1.9;       // mmol/min a cAMP = 1
export const LEAK_K = PUMP_GAIN / DROP_MAX * ECF_L / 1; // devuelve K+ al plasma

// El fármaco pasa por un compartimento de absorción (depot) antes de llegar al compartimento
// efecto, de modo que el nadir de K+ cae a los 45-75 min de una inhalación, como en los estudios
// de dosis-respuesta, y se recupera en 2-3 h al cesar la administración.
export function step(state, dt, { theo = false } = {}) {
  const kAbs = Math.LN2 / state.tAbs;
  const kEl = Math.LN2 / T_ELIM;
  const moved = state.depot * (1 - Math.exp(-kAbs * dt));
  const depot = state.depot - moved;
  const drug = (state.drug + moved) * Math.exp(-kEl * dt);
  const a = camp(drug, theo);
  const influx = PUMP_GAIN * a;                                   // mmol/min al interior
  const leak = LEAK_K * (K_PLASMA_0 - state.k) / ECF_L;           // mmol/min de vuelta
  const dK = (leak - influx) / ECF_L;                             // mmol/L por min
  return { ...state, depot, drug, k: Math.max(1.5, state.k + dK * dt), camp: a, influx };
}

export const blank = () => ({ depot: 0, drug: 0, k: K_PLASMA_0, camp: 0, influx: 0, tAbs: 7 });

// Curva completa para una dosis, usada por el build para el pie de figura y por la página
// para dibujar la gráfica. Devuelve { t, k } cada minuto.
export function curveOf(kind, { theo = false, minutes = 240, repeats = 1, every = 20 } = {}) {
  const dose = DOSES[kind];
  let s = { ...blank(), tAbs: dose.tAbs };
  const out = [];
  for (let t = 0; t <= minutes; t++) {
    if (t % every === 0 && t / every < repeats) s.depot += dose.amount;
    out.push({ t, k: s.k, camp: s.camp });
    s = step(s, 1, { theo });
  }
  return out;
}
export const nadirOf = (curve) => curve.reduce((best, p) => (p.k < best.k ? p : best), curve[0]);

// Umbrales clínicos.
export const MILD = 3.5;
export const MODERATE = 3.0;
export const SEVERE = 2.5;
export const zoneOf = (k) => (k >= MILD ? "normal" : k >= MODERATE ? "leve" : k >= SEVERE ? "moderada" : "grave");

// Estequiometría de la bomba: 3 Na+ fuera, 2 K+ dentro, 1 ATP.
export const NA_OUT = 3;
export const K_IN = 2;
