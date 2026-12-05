// Procedural tulip bouquet geometry (points / hairs / connection lines).

const TAU = Math.PI * 2;
let _s = 20261205;
function rand() {
  _s = (_s * 1664525 + 1013904223) >>> 0;
  return _s / 4294967296;
}
const rnd = (a, b) => a + rand() * (b - a);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const mix3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const LIGHT = norm([-0.35, 0.55, 0.78]);

const PTS = [];
const HAIR = [];
const CONN = [];
const surfSamples = [];

function put(arr, p, c, v, seed, flag, flex = 0) {
  arr.push(p[0], p[1], p[2], c[0], c[1], c[2], v[0], v[1], v[2], seed, flag, flex);
}

function frame(center, axis) {
  const Z = norm(axis);
  let X = cross([0, 1, 0], Z);
  if (Math.hypot(...X) < 1e-3) X = [1, 0, 0];
  X = norm(X);
  const Y = cross(Z, X);
  return {
    pt: (p) => [
      center[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
      center[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
      center[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
    ],
    dir: (p) => [
      X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
      X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
      X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
    ],
  };
}

// Tulip petal surface: smooth egg/chalice cup that tapers cleanly to 0 at both base and tip.
function tulipPetalSurface(o) {
  const N = 140;
  const R = new Float32Array(N + 1);
  const Zt = new Float32Array(N + 1);
  const PH = new Float32Array(N + 1);
  let r = (o.r0 ?? 0.025) * o.L;
  let z = 0;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const ease = 1 - Math.pow(1 - u, 1.45);
    const ph = o.phi0 * (1 - ease) + o.tipAngle * ease;
    R[i] = r;
    Zt[i] = z;
    PH[i] = ph;
    r += (Math.sin(ph) * o.L) / N;
    z += (Math.cos(ph) * o.L) / N;
  }

  const ca = Math.cos(o.az);
  const sa = Math.sin(o.az);

  // Plump obovate tulip petal profile: narrower at base, full rounded upper cup, smooth tip
  const width = (u) => {
    const uc = clamp(u, 0, 1);
    return o.W * Math.pow(Math.sin(Math.PI * Math.pow(uc, 0.65)), 0.52);
  };

  function pos(u, v) {
    const uc = clamp(u, 0, 1);
    const f = uc * N;
    const i = Math.min(N - 1, f | 0);
    const t = f - i;
    const rr = R[i] + (R[i + 1] - R[i]) * t;
    const zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t;
    const ph = PH[i] + (PH[i + 1] - PH[i]) * t;

    const w = width(uc);
    // Inward normal in (r, z) plane
    const nr = -Math.cos(ph);
    const nz = Math.sin(ph);
    const tw = o.tw * uc;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);

    // Positive off bends edges INWARD toward the cup center (spoon/chalice shape)
    const cup = o.k * v * v * (0.45 + 0.55 * smooth(0.05, 0.55, uc));
    const rib = -0.045 * Math.exp(-(v * v) / 0.035) * (1 - 0.5 * uc);
    const gentleWave = o.ruf * Math.sin(uc * o.fr + o.ph + v * 1.4) * v * v * smooth(0.55, 0.95, uc);
    const off = w * (cup + rib + gentleWave);

    const sv = v * w;
    const sideAmt = sv * ct - off * st;
    const nAmt = sv * st + off * ct;
    const rad = rr + nr * nAmt;
    const zloc = zz + nz * nAmt;
    const tang = sideAmt + o.bend * uc * uc * o.L;

    return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
  }

  function inner(u) {
    const i = Math.round(clamp(u, 0, 1) * N);
    const ph = PH[i];
    return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)];
  }

  return { pos, width, inner };
}

// Broad arching tulip leaf surface
function leafSurface(o) {
  const N = 120;
  const R = new Float32Array(N + 1);
  const Zt = new Float32Array(N + 1);
  const PH = new Float32Array(N + 1);
  let r = 0.02 * o.L;
  let z = 0;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const ph = o.phi0 + o.a1 * u + o.a2 * u * u;
    R[i] = r;
    Zt[i] = z;
    PH[i] = ph;
    r += (Math.sin(ph) * o.L) / N;
    z += (Math.cos(ph) * o.L) / N;
  }
  const ca = Math.cos(o.az);
  const sa = Math.sin(o.az);
  const width = (u) => o.W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.72)), 0.78);

  function pos(u, v) {
    const uc = clamp(u, 0, 1);
    const f = uc * N;
    const i = Math.min(N - 1, f | 0);
    const t = f - i;
    const rr = R[i] + (R[i + 1] - R[i]) * t;
    const zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t;
    const ph = PH[i] + (PH[i + 1] - PH[i]) * t;
    const w = width(uc);
    const nr = -Math.cos(ph);
    const nz = Math.sin(ph);
    const tw = o.tw * uc;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    // Longitudinal trough + gentle edge undulation characteristic of tulip leaves
    const off =
      w *
      (o.k * v * v -
        0.07 * Math.exp(-(v * v) / 0.025) +
        o.ruf * Math.sin(uc * o.fr + o.ph) * v * v * smooth(0.2, 0.85, uc));
    const sv = v * w;
    const sideAmt = sv * ct - off * st;
    const nAmt = sv * st + off * ct;
    const rad = rr + nr * nAmt;
    const zloc = zz + nz * nAmt;
    const tang = sideAmt + o.bend * uc * uc * o.L;
    return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
  }

  function inner(u) {
    const i = Math.round(clamp(u, 0, 1) * N);
    const ph = PH[i];
    return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)];
  }

  return { pos, width, inner };
}

const PALETTES = {
  white: {
    base: [0.80, 0.83, 0.74],
    mid: [0.95, 0.94, 0.91],
    rim: [1.0, 0.99, 0.97],
    blotch: [0.88, 0.80, 0.34],
    blotchRing: [0.98, 0.95, 0.82],
    back: [0.88, 0.90, 0.86],
    backBase: [0.64, 0.74, 0.46],
    hairBase: [0.94, 0.95, 0.97],
    hairTip: [1.0, 1.0, 1.0],
  },
  red: {
    base: [0.42, 0.01, 0.04],
    mid: [0.86, 0.06, 0.12],
    rim: [1.0, 0.38, 0.36],
    blotch: [0.10, 0.02, 0.04],
    blotchRing: [0.98, 0.86, 0.24],
    back: [0.72, 0.08, 0.14],
    backBase: [0.48, 0.56, 0.24],
    hairBase: [0.98, 0.48, 0.48],
    hairTip: [1.0, 0.86, 0.86],
  },
  pink: {
    base: [0.76, 0.28, 0.46],
    mid: [0.98, 0.58, 0.74],
    rim: [1.0, 0.88, 0.94],
    blotch: [0.88, 0.76, 0.32],
    blotchRing: [1.0, 0.94, 0.76],
    back: [0.92, 0.52, 0.68],
    backBase: [0.62, 0.72, 0.42],
    hairBase: [1.0, 0.78, 0.88],
    hairTip: [1.0, 0.96, 0.98],
  },
  rose: {
    base: [0.48, 0.02, 0.16],
    mid: [0.88, 0.12, 0.36],
    rim: [1.0, 0.78, 0.86],
    blotch: [0.16, 0.02, 0.14],
    blotchRing: [0.95, 0.82, 0.30],
    back: [0.72, 0.22, 0.40],
    backBase: [0.46, 0.56, 0.28],
    hairBase: [0.98, 0.72, 0.82],
    hairTip: [1.0, 0.94, 0.96],
  },
  yellow: {
    base: [0.74, 0.50, 0.04],
    mid: [0.98, 0.84, 0.12],
    rim: [1.0, 0.96, 0.58],
    blotch: [0.62, 0.32, 0.04],
    blotchRing: [1.0, 0.92, 0.40],
    back: [0.90, 0.76, 0.14],
    backBase: [0.58, 0.68, 0.22],
    hairBase: [1.0, 0.90, 0.48],
    hairTip: [1.0, 0.98, 0.84],
  },
  orange: {
    base: [0.66, 0.16, 0.02],
    mid: [0.98, 0.44, 0.06],
    rim: [1.0, 0.78, 0.24],
    blotch: [0.24, 0.06, 0.02],
    blotchRing: [0.98, 0.88, 0.22],
    back: [0.90, 0.38, 0.08],
    backBase: [0.56, 0.62, 0.22],
    hairBase: [1.0, 0.68, 0.34],
    hairTip: [1.0, 0.92, 0.70],
  },
  coral: {
    base: [0.58, 0.08, 0.12],
    mid: [0.98, 0.36, 0.30],
    rim: [1.0, 0.84, 0.64],
    blotch: [0.22, 0.04, 0.08],
    blotchRing: [0.98, 0.86, 0.26],
    back: [0.88, 0.34, 0.32],
    backBase: [0.52, 0.60, 0.26],
    hairBase: [1.0, 0.76, 0.66],
    hairTip: [1.0, 0.95, 0.88],
  },
  lavender: {
    base: [0.36, 0.16, 0.54],
    mid: [0.68, 0.46, 0.88],
    rim: [0.92, 0.84, 1.0],
    blotch: [0.16, 0.06, 0.32],
    blotchRing: [0.96, 0.90, 0.56],
    back: [0.58, 0.40, 0.78],
    backBase: [0.46, 0.56, 0.42],
    hairBase: [0.84, 0.74, 0.98],
    hairTip: [0.98, 0.95, 1.0],
  },
  purple: {
    base: [0.24, 0.02, 0.28],
    mid: [0.58, 0.10, 0.62],
    rim: [0.88, 0.54, 0.94],
    blotch: [0.08, 0.02, 0.16],
    blotchRing: [0.96, 0.86, 0.40],
    back: [0.46, 0.10, 0.52],
    backBase: [0.38, 0.48, 0.32],
    hairBase: [0.82, 0.48, 0.88],
    hairTip: [0.96, 0.86, 1.0],
  },
  midnight: {
    base: [0.08, 0.01, 0.10],
    mid: [0.24, 0.04, 0.28],
    rim: [0.54, 0.18, 0.58],
    blotch: [0.03, 0.01, 0.05],
    blotchRing: [0.86, 0.72, 0.28],
    back: [0.18, 0.04, 0.22],
    backBase: [0.22, 0.32, 0.20],
    hairBase: [0.56, 0.28, 0.62],
    hairTip: [0.84, 0.68, 0.88],
  },
  rembrandt: {
    base: [0.54, 0.04, 0.18],
    mid: [0.96, 0.88, 0.72],
    rim: [0.94, 0.18, 0.38],
    blotch: [0.20, 0.02, 0.14],
    blotchRing: [0.98, 0.86, 0.28],
    back: [0.92, 0.80, 0.66],
    backBase: [0.54, 0.64, 0.30],
    hairBase: [0.98, 0.72, 0.78],
    hairTip: [1.0, 0.96, 0.90],
  },
  peach: {
    base: [0.78, 0.28, 0.24],
    mid: [1.0, 0.66, 0.50],
    rim: [1.0, 0.92, 0.80],
    blotch: [0.68, 0.34, 0.14],
    blotchRing: [1.0, 0.92, 0.52],
    back: [0.94, 0.60, 0.48],
    backBase: [0.58, 0.68, 0.36],
    hairBase: [1.0, 0.82, 0.72],
    hairTip: [1.0, 0.96, 0.92],
  },
};

const LEAF_C = {
  dark: [0.09, 0.27, 0.17],
  mid: [0.18, 0.44, 0.26],
  light: [0.38, 0.64, 0.42],
  edge: [0.56, 0.74, 0.54],
};

function addTulipPetal(fr, o, paletteName, nPts, nHair) {
  const S = tulipPetalSurface(o);
  const pal = PALETTES[paletteName] || PALETTES.rose;

  for (let i = 0; i < nPts; i++) {
    const u = Math.pow(rand(), 0.88);
    const v = rnd(-1, 1);
    const av = Math.abs(v);
    const P = S.pos(u, v);
    const e = 0.004;
    const Pu = S.pos(u + e, v);
    const Pv = S.pos(u, v + e);
    let nl = norm(
      cross(
        [Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]],
        [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]],
      ),
    );
    const ni = S.inner(u);
    if (nl[0] * ni[0] + nl[1] * ni[1] + nl[2] * ni[2] < 0) {
      nl = [-nl[0], -nl[1], -nl[2]];
    }
    let n = fr.dir(nl);
    const W = fr.pt(P);
    const innerSide = nl[0] * ni[0] + nl[1] * ni[1] + nl[2] * ni[2] > 0;
    if (n[2] < 0) n = [-n[0], -n[1], -n[2]];

    // Subtle longitudinal tulip veining / feathering
    const vein = 0.5 + 0.5 * Math.sin(v * 26.0 + Math.sin(u * 6.0) * 1.5);
    const feather = smooth(0.55, 0.98, u) * (0.35 + 0.65 * vein) + smooth(0.78, 1.0, av) * 0.7;

    let c;
    if (innerSide) {
      c = mix3(pal.base, pal.mid, smooth(0.10, 0.55, u));
      c = mix3(c, pal.rim, clamp(feather * 0.72));
      // Basal blotch & golden halo inside the tulip cup
      const blotchMask = 1 - smooth(0.16, 0.30, u + av * 0.08);
      const ringMask =
        smooth(0.14, 0.22, u + av * 0.05) * (1 - smooth(0.24, 0.34, u + av * 0.05));
      c = mix3(c, pal.blotch, blotchMask * 0.9);
      c = mix3(c, pal.blotchRing, ringMask * 0.75);
    } else {
      c = mix3(pal.back, pal.mid, smooth(0.22, 0.78, av) * 0.65);
      // Characteristic greenish-gold blush at the outer base of tulip petals
      c = mix3(c, pal.backBase, (1 - smooth(0.02, 0.28, u)) * (1 - av * 0.4) * 0.85);
      c = mix3(c, pal.rim, clamp(feather * 0.62));
    }

    const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    let sh = (0.46 + 0.72 * diff) * (0.68 + 0.32 * smooth(0, 0.25, u)) * (0.89 + 0.22 * rand());
    if (rand() < 0.035) sh *= 1.38; // subtle sparkle grains
    c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];

    put(PTS, W, c, [0, 0, 0], rand(), 0);
    if (i % 14 === 0) surfSamples.push(W);
  }

  for (let i = 0; i < nHair; i++) {
    const u = 0.08 + 0.92 * Math.pow(rand(), 0.75);
    const v = rand() < 0.5 ? -1 : 1;
    const P = S.pos(u, v);
    const Q = S.pos(Math.min(1.02, u + 0.03 * rnd(-1, 2)), v * 1.25);
    let d = norm([Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]);
    d = norm([d[0] + rnd(-0.4, 0.4), d[1] + rnd(-0.4, 0.4), d[2] + rnd(-0.4, 0.4)]);
    const len = o.L * rnd(0.02, 0.06) * (rand() < 0.08 ? 2.0 : 1);
    const W = fr.pt(P);
    const V = fr.dir(d).map((x) => x * len);
    const seed = rand();
    put(HAIR, W, pal.hairBase, V, seed, 0);
    put(HAIR, W, pal.hairTip, V, seed, 1);
  }
}

function addTulipLeaf(origin, axis, az, L) {
  const fr = frame(origin, axis);
  const o = {
    L,
    W: L * rnd(0.15, 0.19),
    az,
    phi0: rnd(0.65, 1.05),
    a1: rnd(0.25, 0.55),
    a2: rnd(0.05, 0.35),
    tw: rnd(-0.35, 0.35),
    bend: rnd(-0.08, 0.08),
    k: rnd(0.35, 0.48),
    ruf: rnd(0.03, 0.07),
    fr: rnd(7, 11),
    ph: rnd(0, TAU),
  };
  const S = leafSurface(o);
  const nPts = 7500;
  const nHair = 170;

  for (let i = 0; i < nPts; i++) {
    const u = Math.pow(rand(), 0.85);
    const v = rnd(-1, 1);
    const av = Math.abs(v);
    const P = S.pos(u, v);
    const e = 0.004;
    const Pu = S.pos(u + e, v);
    const Pv = S.pos(u, v + e);
    let nl = norm(
      cross(
        [Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]],
        [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]],
      ),
    );
    const ni = S.inner(u);
    if (nl[0] * ni[0] + nl[1] * ni[1] + nl[2] * ni[2] < 0) nl = [-nl[0], -nl[1], -nl[2]];
    let n = fr.dir(nl);
    if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
    const W = fr.pt(P);

    let c = mix3(LEAF_C.dark, LEAF_C.mid, 0.25 + 0.55 * u);
    c = mix3(c, LEAF_C.light, smooth(0.5, 1.0, u) * 0.35);
    if (av < 0.06) c = mix3(c, LEAF_C.light, 0.45);
    if (av > 0.86) c = mix3(c, LEAF_C.edge, smooth(0.86, 1.0, av) * 0.65);

    const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    let sh = (0.34 + 0.78 * diff) * (0.6 + 0.4 * smooth(0, 0.25, u)) * (0.86 + 0.28 * rand());
    if (rand() < 0.03) sh *= 1.4;
    c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];

    put(PTS, W, c, [0, 0, 0], rand(), 0);
    if (i % 14 === 0) surfSamples.push(W);
  }

  for (let i = 0; i < nHair; i++) {
    const u = 0.08 + 0.92 * Math.pow(rand(), 0.8);
    const v = rand() < 0.5 ? -1 : 1;
    const P = S.pos(u, v);
    const Q = S.pos(Math.min(1.02, u + 0.03 * rnd(-1, 2)), v * 1.2);
    let d = norm([Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]);
    d = norm([d[0] + rnd(-0.35, 0.35), d[1] + rnd(-0.35, 0.35), d[2] + rnd(-0.35, 0.35)]);
    const len = L * rnd(0.015, 0.04);
    const W = fr.pt(P);
    const V = fr.dir(d).map((x) => x * len);
    const seed = rand();
    put(HAIR, W, [0.42, 0.64, 0.42], V, seed, 0);
    put(HAIR, W, [0.68, 0.84, 0.66], V, seed, 1);
  }
}

function addTulipStamens(fr, L) {
  const base = rnd(0, TAU);
  // 6 shorter upright stamens + 1 stout central 3-lobed pistil inside the cup
  for (let i = 0; i < 7; i++) {
    const pist = i === 6;
    const a = pist ? rnd(0, TAU) : base + (i * TAU) / 6 + rnd(-0.18, 0.18);
    const len = L * (pist ? 0.38 : rnd(0.30, 0.36));
    const spread = pist ? 0.04 : rnd(0.14, 0.21);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const at = (t) => {
      const r = spread * len * Math.sin(t * Math.PI * 0.55);
      const z = len * t + 0.04 * L;
      return [ca * r, sa * r, z];
    };

    for (let k = 0; k < (pist ? 420 : 320); k++) {
      const t = rand();
      const p = at(t);
      const j = (pist ? 0.018 : 0.008) * L;
      const c = pist
        ? mix3([0.45, 0.68, 0.28], [0.76, 0.88, 0.42], t)
        : mix3([0.32, 0.14, 0.26], [0.92, 0.78, 0.32], t);
      const sh = rnd(0.75, 1.15);
      put(
        PTS,
        fr.pt([p[0] + rnd(-j, j), p[1] + rnd(-j, j), p[2] + rnd(-j, j)]),
        c.map((x) => Math.min(1, x * sh)),
        [0, 0, 0],
        rand(),
        0,
      );
    }

    const tip = at(1);
    const t0 = at(0.92);
    const ax = norm([tip[0] - t0[0], tip[1] - t0[1], tip[2] - t0[2]]);
    const side = norm(cross(ax, [ca, sa, 0.2]));
    const o2 = cross(ax, side);

    for (let k = 0; k < (pist ? 220 : 300); k++) {
      const s = rnd(-1, 1);
      const th = rnd(0, TAU);
      const rr = (pist ? 0.032 : 0.018) * L * Math.sqrt(1 - s * s);
      const hl = (pist ? 0.025 : 0.065) * L;
      const p = [0, 1, 2].map(
        (q) => tip[q] + ax[q] * s * hl + (o2[q] * Math.cos(th) + side[q] * Math.sin(th)) * rr,
      );
      const c = pist
        ? [0.74, 0.86, 0.44]
        : mix3([0.18, 0.06, 0.14], [0.95, 0.76, 0.24], rand() < 0.35 ? 1 : 0.2);
      put(PTS, fr.pt(p), c, [0, 0, 0], rand(), 0);
    }
  }
}

function tulipPetalOpts(L, az, inner, openness = 0.5) {
  // openness: 0 = tight goblet, 1 = slightly flared tulip cup
  const tipAngle = -0.36 + openness * 0.34;
  const phi0 = inner ? rnd(1.04, 1.16) : rnd(1.12, 1.24);
  return {
    L: L * (inner ? rnd(0.96, 1.02) : rnd(0.93, 0.99)),
    W: L * (inner ? rnd(0.30, 0.34) : rnd(0.28, 0.32)),
    r0: inner ? 0.016 : 0.030,
    az,
    phi0,
    tipAngle,
    tw: rnd(-0.10, 0.10),
    bend: rnd(-0.025, 0.025),
    k: rnd(0.28, 0.38),
    ruf: rnd(0.012, 0.032),
    fr: rnd(8, 12),
    ph: rnd(0, TAU),
  };
}

function addTulip(center, axis, L, opts = {}) {
  const fr = frame(center, axis);
  const base = opts.rot ?? rnd(0, TAU);
  const palette = opts.palette || 'rose';
  const openness = opts.openness ?? 0.5;
  const n = opts.n || 12500;

  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 3; i++) {
      const az = base + (i * TAU) / 3 + (k ? TAU / 6 : 0) + rnd(-0.08, 0.08);
      addTulipPetal(
        fr,
        tulipPetalOpts(L, az, k === 1, openness),
        palette,
        k ? n : (n * 0.85) | 0,
        420,
      );
    }
  }
  addTulipStamens(fr, L);
}

function addTulipBud(center, axis, L, palette = 'coral') {
  const fr = frame(center, axis);
  const pal = PALETTES[palette] || PALETTES.coral;
  for (let i = 0; i < 9500; i++) {
    const s = rand();
    const th = rnd(0, TAU);
    // 6 subtle petal overlaps around the closed tulip bud
    const seam = Math.cos(3 * th) * 0.06 + Math.sin(6 * th) * 0.025;
    const rad =
      0.24 * L * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.65)), 0.78) * (1 + seam);
    const p = fr.pt([rad * Math.cos(th), rad * Math.sin(th), s * L]);
    let n = fr.dir(norm([Math.cos(th), Math.sin(th), 0.2 - s * 0.45]));
    if (n[2] < 0) n = n.map((x) => -x);

    let c = mix3([0.34, 0.54, 0.24], pal.mid, smooth(0.08, 0.52, s));
    c = mix3(c, pal.rim, smooth(0.68, 1.0, s) * 0.65);
    if (Math.cos(3 * th) < -0.75) c = mix3(c, pal.base, 0.35);

    const sh =
      (0.35 + 0.8 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])) *
      rnd(0.86, 1.14);
    put(PTS, p, c.map((x) => Math.min(1, x * sh)), [0, 0, 0], rand(), 0);
    if (i % 14 === 0) surfSamples.push(p);
    if (i % 26 === 0) {
      const d = fr
        .dir(norm([Math.cos(th) + rnd(-0.35, 0.35), Math.sin(th) + rnd(-0.35, 0.35), rnd(-0.2, 0.5)]))
        .map((x) => x * L * rnd(0.018, 0.045));
      const seed = rand();
      put(HAIR, p, pal.hairBase, d, seed, 0);
      put(HAIR, p, pal.hairTip, d, seed, 1);
    }
  }
}

function addStem(a, ctrl, b, rad, flex = 1) {
  for (let i = 0; i < 3200; i++) {
    const t = rand();
    const m = 1 - t;
    const th = rnd(0, TAU);
    const c = [0, 1, 2].map((q) => m * m * a[q] + 2 * m * t * ctrl[q] + t * t * b[q]);
    const n = [Math.cos(th), 0, Math.sin(th)];
    const p = [c[0] + n[0] * rad, c[1], c[2] + n[2] * rad];
    const sh =
      (0.28 + 0.72 * Math.max(0, n[0] * LIGHT[0] + Math.abs(n[2]) * LIGHT[2])) * rnd(0.82, 1.14);
    put(PTS, p, [0.18 * sh, 0.42 * sh, 0.22 * sh], [0, 0, 0], rand(), 0, flex);
    if (i % 40 === 0) surfSamples.push(p);
  }
}

// Delicate silk ribbon wrap around the gathered bouquet waist
function addBouquetRibbon(center, rad, height) {
  for (let i = 0; i < 3800; i++) {
    const th = rnd(0, TAU);
    const yOff = rnd(-height * 0.5, height * 0.5);
    const r = rad + 0.012 * Math.sin(yOff * 24 + th * 2);
    const p = [center[0] + Math.cos(th) * r, center[1] + yOff, center[2] + Math.sin(th) * r];
    const diff = Math.max(0, Math.cos(th) * LIGHT[0] + Math.sin(th) * LIGHT[2]);
    const sh = (0.42 + 0.78 * diff) * rnd(0.86, 1.14);
    const edge = smooth(0.32, 0.5, Math.abs(yOff) / height);
    const c = mix3([0.82, 0.24, 0.42], [1.0, 0.82, 0.88], edge * 0.65).map((x) =>
      Math.min(1, x * sh),
    );
    put(PTS, p, c, [0, 0, 0], rand(), 0, 1);
  }
  // Two trailing ribbon tails
  for (const side of [-1, 1]) {
    for (let i = 0; i < 900; i++) {
      const t = rand();
      const th = 0.25 * side + Math.sin(t * 4.5) * 0.16 * side;
      const w = rnd(-0.045, 0.045) * (1 - 0.35 * t);
      const r = rad + 0.03 + t * 0.18;
      const p = [
        center[0] + Math.sin(th) * r + w * Math.cos(th),
        center[1] - height * 0.35 - t * 0.65,
        center[2] + Math.cos(th) * r - w * Math.sin(th),
      ];
      const sh = rnd(0.75, 1.15);
      const c = mix3([0.86, 0.28, 0.46], [1.0, 0.84, 0.90], t * 0.5).map((x) =>
        Math.min(1, x * sh),
      );
      put(PTS, p, c, [0, 0, 0], rand(), 0, 0.35);
    }
  }
}

const whiteTulips = [];

function buildScene() {
  const waist = [0.0, -1.25, 0.0];

  // Cozy, abundant 360° florist bouquet (19 tulips + 3 buds = 22 blooms)
  // Carefully spaced so heads nestle side-by-side in a full dome without clipping
  const tulips = [
    { c: [0.0, 0.86, 0.0], a: [0.04, 0.99, 0.04], L: 0.68, palette: 'red', openness: 0.48, n: 7200 },
  ];

  // Upper-mid ring (5 tulips nestled right around the crown)
  const midUpperPalettes = ['white', 'yellow', 'lavender', 'coral', 'pink'];
  for (let i = 0; i < 5; i++) {
    const az = (i * TAU) / 5 + 0.25;
    const rad = 0.44;
    tulips.push({
      c: [Math.cos(az) * rad, 0.56 + (i % 2) * 0.08, Math.sin(az) * rad],
      a: [Math.cos(az) * 0.42, 0.90, Math.sin(az) * 0.42],
      L: 0.65,
      palette: midUpperPalettes[i],
      openness: 0.52 + (i % 2) * 0.14,
      n: 6800,
    });
  }

  // Mid-outer ring (7 tulips)
  const midOuterPalettes = ['rose', 'orange', 'purple', 'rembrandt', 'peach', 'white', 'yellow'];
  for (let i = 0; i < 7; i++) {
    const az = (i * TAU) / 7 + 0.65;
    const rad = 0.72;
    tulips.push({
      c: [Math.cos(az) * rad, 0.20 + (i % 2) * 0.10, Math.sin(az) * rad],
      a: [Math.cos(az) * 0.60, 0.78, Math.sin(az) * 0.60],
      L: 0.63,
      palette: midOuterPalettes[i],
      openness: 0.50 + (i % 3) * 0.14,
      n: 6400,
    });
  }

  // Lower-collar ring (6 tulips filling the lower rim of the dome)
  const collarPalettes = ['midnight', 'coral', 'lavender', 'pink', 'red', 'peach'];
  for (let i = 0; i < 6; i++) {
    const az = (i * TAU) / 6 + 0.12;
    const rad = 0.84;
    tulips.push({
      c: [Math.cos(az) * rad, -0.14 + (i % 2) * 0.08, Math.sin(az) * rad],
      a: [Math.cos(az) * 0.76, 0.64, Math.sin(az) * 0.76],
      L: 0.60,
      palette: collarPalettes[i],
      openness: 0.58 + (i % 2) * 0.14,
      n: 6000,
    });
  }

  const buds = [
    { c: [0.30, 0.78, -0.26], a: [0.24, 0.94, -0.20], L: 0.48, palette: 'rose' },
    { c: [-0.30, 0.74, 0.26], a: [-0.24, 0.94, 0.20], L: 0.48, palette: 'yellow' },
    { c: [0.06, 0.44, -0.62], a: [0.08, 0.86, -0.50], L: 0.46, palette: 'coral' },
  ];

  for (const f of [...tulips, ...buds]) {
    const ax = norm(f.a);
    const ctrl = [f.c[0] - ax[0] * 0.50, f.c[1] - ax[1] * 0.50 - 0.20, f.c[2] - ax[2] * 0.50];
    const baseSpread = [f.c[0] * -0.12, -2.02, f.c[2] * -0.12];
    addStem(f.c, ctrl, waist, 0.024, 1);
    addStem(waist, [waist[0], -1.66, waist[2]], baseSpread, 0.023, 1);
  }

  addBouquetRibbon(waist, 0.15, 0.13);

  // 10 broad clasping tulip leaves cradling the lower dome
  for (let i = 0; i < 10; i++) {
    const az = (i * TAU) / 10 + 0.15;
    const r0 = 0.13;
    const origin = [Math.cos(az) * r0, -1.28 + (i % 2) * 0.08, Math.sin(az) * r0];
    const axis = [Math.cos(az) * 0.54, 0.82, Math.sin(az) * 0.54];
    addTulipLeaf(origin, axis, az, 1.24 + (i % 2) * 0.16);
  }

  for (const b of buds) addTulipBud(b.c, b.a, b.L, b.palette);
  for (const f of tulips) {
    addTulip(f.c, f.a, f.L, f);
    if (f.palette === 'white') {
      const ax = norm(f.a);
      whiteTulips.push({
        center: [
          f.c[0] + ax[0] * f.L * 0.42,
          f.c[1] + ax[1] * f.L * 0.42,
          f.c[2] + ax[2] * f.L * 0.42,
        ],
        radius: f.L * 0.50,
      });
    }
  }

  // Keep connection-line buffer empty so no distracting grey lines float around the 360° bouquet
}

buildScene();

const points = new Float32Array(PTS);
const hair = new Float32Array(HAIR);
const conn = new Float32Array(CONN);

export const tulipGeometry = {
  points,
  hair,
  conn,
  whiteTulips,
  pointCount: points.length / 12,
  hairCount: hair.length / 12,
  connCount: conn.length / 12,
};
