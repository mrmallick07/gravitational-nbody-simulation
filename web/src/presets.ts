import planets from "./planets.json";
import {
  AU,
  add,
  centre,
  diagnostics,
  Engine,
  mul,
  norm,
  zero,
  type Body,
  type Kind,
  type State,
  type Vec,
} from "./physics";
export const names = [
  "Binary stars",
  "Solar system",
  "Earth & Moon",
  "Figure eight",
  "Chaotic triple",
  "Stellar cluster",
  "Cold collapse",
  "Black hole",
  "Custom universe",
];
export const cues = [
  "Two stars orbit a common centre of mass",
  "Nine interacting bodies at J2000",
  "Earth-centred view with solar perturbations",
  "Three equal masses share one path",
  "Sensitive three-body dynamics",
  "A self-gravitating Plummer sphere",
  "A cold sphere starts at rest",
  "Newtonian orbits · artistic lensing",
  "Add a body to begin",
];
export const gold = "#ffaf53",
  blue = "#9edaff";
export const skins = [
  "Sun-like",
  "Blue-white",
  "Red dwarf",
  "Red giant",
  "White dwarf",
  "Mercury",
  "Venus",
  "Earth",
  "Moon",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Black hole",
  "Rock",
];
export const palette = [
  gold,
  blue,
  "#ff6240",
  "#ff8745",
  "#e5f4ff",
  "#b59d8f",
  "#f9c886",
  "#58a9ff",
  "#b8bcc8",
  "#eb8257",
  "#edbd92",
  "#ffdc9e",
  "#90e3ea",
  "#507cff",
  "#ffac53",
  "#94abbc",
];
const titles = ["Sun", ...skins.slice(5, 8), ...skins.slice(9, 14)];
const radii = [695700, 2440, 6052, 6371, 3390, 69911, 58232, 25362, 24622];
const tilt = [7, 0, 177, 23.4, 25.2, 3, 26.7, 98, 28];
const spins = [25, 58.65, 243, 0.9973, 1.026, 0.414, 0.444, 0.718, 0.671];
export function body(
  id: number,
  name: string,
  kind: Kind,
  m: number,
  p: Vec,
  v: Vec,
  size: number,
  skin = 0,
  r = 0.00465,
): Body {
  return {
    id,
    name,
    kind,
    m,
    p,
    v,
    r,
    size,
    color: palette[skin],
    skin: skins[skin],
    tilt: 0,
    spin: 24,
  };
}
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const defaults = { ratio: 0.7, ecc: 0.15, count: 128, Q: 1 };
export function preset(index: number, params = { ...defaults }) {
  const b: Body[] = [],
    s: State = {
      b,
      G: AU,
      eps: 0,
      h: 0.002,
      method: "leapfrog",
      merge: false,
      t: 0,
    };
  let span = 4.5,
    rate = 0.16,
    interval = 0.009,
    angle = 0.66,
    az = -0.48,
    history = 0;
  if (index === 0) {
    const m = 1.4 * params.ratio,
      v = Math.sqrt((AU * (1.4 + m) * (1 + params.ecc)) / 2.4);
    b.push(
      body(1, "Aurelia", "Star", 1.4, zero(), zero(), 0.265, 0, 0.0064),
      body(2, "Caelum", "Star", m, [2.4, 0, 0], [0, v, 0], 0.19, 1),
    );
    history = Math.ceil(
      Math.min(10, Math.sqrt((2.4 / (1 - params.ecc)) ** 3 / (m + 1.4))) /
        interval,
    );
    span = 3.97 * (0.85 / (1 - params.ecc));
    az = -0.61;
    angle = 0.65;
  } else if (index === 1 || index === 2) {
    planets.forEach((d, i) => {
      if (index === 2 && i !== 0 && i !== 3) return;
      const skin = skins.indexOf(titles[i]);
      b.push({
        ...body(
          i + 1,
          titles[i],
          i ? "Planet" : "Star",
          d.m,
          [...d.p] as Vec,
          [...d.v] as Vec,
          [0.51, 0.062, 0.1, 0.12, 0.09, 0.47, 0.39, 0.31, 0.31][i],
          Math.max(0, skin),
          radii[i] / 149597870.7,
        ),
        tilt: tilt[i],
        spin: spins[i],
      });
    });
    span = 55;
    rate = 0.36;
    s.h = 1 / 8192;
    interval = 0.009;
    angle = 0.58;
    az = -0.79;
    if (index === 2) {
      const earth = b[1],
        m = earth.m - 3.00349e-6,
        d = 0.00257,
        speed = Math.sqrt((AU * earth.m) / d);
      const shift: Vec = [d, 0, 0],
        dv: Vec = [0, speed * Math.cos(0.09), speed * Math.sin(0.09)];
      earth.p = add(earth.p, shift, -m / earth.m);
      earth.v = add(earth.v, dv, -m / earth.m);
      earth.m -= m;
      earth.size = 0.00061;
      b[0].size = 0.00465;
      b.push({
        ...body(
          10,
          "Moon",
          "Moon",
          m,
          add(earth.p, shift),
          add(earth.v, dv),
          0.00015,
          8,
          1737 / 149597870.7,
        ),
        spin: 27.32,
        tilt: 6.7,
      });
      span = 0.00555;
      rate = 0.005;
      interval = 0.00022;
      history = 355;
      angle = 0.42;
      az = -0.27;
      s.h = 1 / 16384;
    }
  } else if (index === 3 || index === 4) {
    s.G = 1;
    const eight = index === 3;
    const X: Vec[] = eight
      ? [[-0.97000436, 0.24308753, 0], [0.97000436, -0.24308753, 0], zero()]
      : [
          [-1, 0, 0],
          [1, 0, 0],
          [0.25, 0.85, 0],
        ];
    const V: Vec[] = eight
      ? [
          [0.466203685, 0.43236573, 0],
          [0.466203685, 0.43236573, 0],
          [-0.93240737, -0.86473146, 0],
        ]
      : [
          [0.1, 0.35, 0],
          [-0.2, -0.25, 0],
          [0.1, -0.1, 0],
        ];
    for (let i = 0; i < 3; i++)
      b.push(
        body(
          i + 1,
          ["Aster", "Lyra", "Vega"][i],
          "Star",
          1,
          X[i],
          V[i],
          eight ? 0.065 : 0.08,
          [0, 1, 3][i],
          0.002,
        ),
      );
    span = eight ? 1.94 : 2.67;
    rate = 0.29;
    interval = 0.009;
    angle = 1.04;
    az = -0.14;
    history = eight ? 705 : 400;
    if (!eight) {
      s.eps = 0.055;
      s.h = 0.0004;
    }
  } else if (index === 5 || index === 6) {
    const cold = index === 6,
      n = params.count,
      rng = random(2199);
    const gaussian = () =>
      Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    s.G = 1;
    s.eps = 0.05;
    s.h = 0.0015;
    span = cold ? 2.8 : 6.1;
    rate = cold ? 0.105 : 0.23;
    interval = 0.017;
    for (let i = 0; i < n; i++) {
      const R = cold ? rng() ** (1 / 3) : 1 / Math.sqrt(rng() ** (-2 / 3) - 1),
        dir: Vec = [gaussian(), gaussian(), gaussian()];
      b.push(
        body(
          i + 1,
          "Star " + (i + 1),
          "Star",
          1 / n,
          mul(dir, R / norm(dir)),
          [gaussian(), gaussian(), gaussian()],
          (cold ? 0.009 : 0.018) * (0.6 + 1.2 * rng()),
          [0, 1, 4, 3, 1, 4][Math.floor(rng() * 6)],
          0.0001,
        ),
      );
    }
    centre(s);
    const a = new Engine(s).a;
    const W = b.reduce(
      (sum, x, i) =>
        sum - x.m * (x.p[0] * a[i][0] + x.p[1] * a[i][1] + x.p[2] * a[i][2]),
      0,
    );
    const k = cold ? 0 : Math.sqrt((params.Q * W) / (2 * diagnostics(s).K));
    b.forEach((x) => (x.v = mul(x.v, k)));
  } else if (index === 7) {
    b.push(
      body(1, "Umbra", "Compact object", 4e6, zero(), zero(), 10, 14, 0.079),
    );
    const rnd = random(34);
    for (let i = 0; i < 12; i++) {
      const r = 39 + 3.4 * i,
        u = i * 2.4,
        v = Math.sqrt((s.G * 4e6) / r) * (0.9 + 0.18 * rnd()),
        tilt = (rnd() - 0.5) * 1.4;
      b.push(
        body(
          i + 2,
          "S" + (i + 1),
          "Star",
          1 + 8 * rnd(),
          [r * Math.cos(u), r * Math.sin(u), 0],
          [
            -v * Math.sin(u) * Math.cos(tilt),
            v * Math.cos(u) * Math.cos(tilt),
            v * Math.sin(tilt),
          ],
          0.48 + rnd() * 0.46,
          i % 2,
          0.008,
        ),
      );
    }
    s.h = 0.00005;
    span = 124;
    rate = 0.009;
    interval = 0.00045;
    angle = 0.37;
    az = 0.25;
    history = 190;
  } else {
    span = 5;
    rate = 0.11;
    angle = 1.12;
    az = 0;
    s.h = 0.0005;
  }
  return { state: centre(s), span, rate, interval, angle, az, history };
}
export type Setup = ReturnType<typeof preset>;
