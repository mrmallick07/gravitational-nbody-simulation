export type Vec = [number, number, number];
export type Kind = "Star" | "Planet" | "Moon" | "Compact object" | "Particle";
export type Body = {
  id: number;
  name: string;
  kind: Kind;
  m: number;
  p: Vec;
  v: Vec;
  r: number;
  size: number;
  color: string;
  skin: string;
  tilt: number;
  spin: number;
};
export type Method = "leapfrog" | "verlet" | "rk4" | "euler";
export type State = {
  b: Body[];
  G: number;
  eps: number;
  h: number;
  method: Method;
  merge: boolean;
  t: number;
};
export const AU = 4 * Math.PI ** 2;
export const zero = (): Vec => [0, 0, 0];
export const add = (a: Vec, b: Vec, s = 1): Vec => [
  a[0] + s * b[0],
  a[1] + s * b[1],
  a[2] + s * b[2],
];
export const sub = (a: Vec, b: Vec) => add(a, b, -1);
export const mul = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: Vec) => Math.sqrt(dot(a, a));
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function diagnostics({ b, G, eps }: State) {
  let K = 0,
    U = 0,
    M = 0,
    L = zero(),
    P = zero(),
    c = zero();
  for (let i = 0; i < b.length; i++) {
    const { m, p, v } = b[i];
    M += m;
    K += 0.5 * m * dot(v, v);
    P = add(P, v, m);
    c = add(c, p, m);
    L = add(L, cross(p, v), m);
    for (let j = 0; j < i; j++) {
      const q = sub(p, b[j].p);
      U -= (G * m * b[j].m) / Math.sqrt(dot(q, q) + eps * eps);
    }
  }
  return { E: K + U, K, U, L, P, M, c: M ? mul(c, 1 / M) : zero() };
}
export function centre(s: State) {
  const { c, P, M } = diagnostics(s);
  for (const x of s.b) {
    x.p = sub(x.p, c);
    x.v = add(x.v, P, -1 / M);
  }
  return s;
}
export function elements(s: State, x: Body, y: Body) {
  if (x === y || s.eps) return;
  const r = sub(x.p, y.p),
    v = sub(x.v, y.v),
    d = norm(r),
    mu = s.G * (x.m + y.m);
  if (!d) return;
  // Suppress the Kepler fit if the external tide exceeds 1% of relative gravity.
  let tide = 0;
  for (const z of s.b)
    if (z !== x && z !== y) {
      const a = sub(z.p, x.p),
        b = sub(z.p, y.p);
      tide +=
        s.G *
        z.m *
        norm(sub(mul(a, 1 / norm(a) ** 3), mul(b, 1 / norm(b) ** 3)));
    }
  if (!(tide < (0.01 * mu) / (d * d))) return;
  const e = norm(add(mul(cross(v, cross(r, v)), 1 / mu), r, -1 / d)),
    a = 1 / (2 / d - dot(v, v) / mu);
  return { a, e, period: a > 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : null };
}
export type Collision = { p: Vec; size: number; delta: number };
export class Engine {
  a: Vec[] = [];
  private temp: Vec[][] = [];
  warning = false;
  events: Collision[] = [];
  constructor(public s: State) {
    this.workspace();
  }
  private workspace() {
    const create = () => this.s.b.map(zero);
    this.a = create();
    this.temp = Array.from({ length: 10 }, create);
    this.force(
      this.s.b.map((x) => x.p),
      this.a,
    );
  }
  // Pair symmetry, with all arithmetic in IEEE 754 doubles. No visual radii here.
  force(pos: Vec[], a: Vec[]) {
    const { b, eps, G, h } = this.s;
    for (const u of a) u.fill(0);
    for (let i = 0; i < b.length; i++)
      for (let j = 0; j < i; j++) {
        const x = pos[i][0] - pos[j][0],
          y = pos[i][1] - pos[j][1],
          z = pos[i][2] - pos[j][2];
        const d = x * x + y * y + z * z + eps * eps;
        if (!d)
          throw Error(
            "Coincident point masses. Separate them or set positive softening.",
          );
        const f = G / (d * Math.sqrt(d)),
          fi = f * b[i].m,
          fj = f * b[j].m;
        a[i][0] -= fj * x;
        a[i][1] -= fj * y;
        a[i][2] -= fj * z;
        a[j][0] += fi * x;
        a[j][1] += fi * y;
        a[j][2] += fi * z;
        if (h * h * (fi + fj) > 0.0064) this.warning = true;
      }
  }
  step(dt = this.s.h) {
    if (this.s.merge) this.collisions();
    const { s, a, temp } = this,
      { b, method } = s;
    const p = b.map((x) => x.p),
      v = b.map((x) => x.v);
    const [pn, vn, k2, k3, k4, b2, b3, b4, xt, an] = temp;
    if (method === "rk4") {
      const stage = (
        k: Vec[],
        f: Vec[],
        next: Vec[],
        acc: Vec[],
        t: number,
      ) => {
        for (let i = 0; i < b.length; i++)
          for (let l = 0; l < 3; l++) {
            xt[i][l] = p[i][l] + t * k[i][l];
            next[i][l] = v[i][l] + t * f[i][l];
          }
        this.force(xt, acc);
      };
      stage(v, a, k2, b2, dt / 2);
      stage(k2, b2, k3, b3, dt / 2);
      stage(k3, b3, k4, b4, dt);
      for (let i = 0; i < b.length; i++)
        for (let l = 0; l < 3; l++) {
          pn[i][l] =
            p[i][l] +
            (dt * (v[i][l] + 2 * k2[i][l] + 2 * k3[i][l] + k4[i][l])) / 6;
          vn[i][l] =
            v[i][l] +
            (dt * (a[i][l] + 2 * b2[i][l] + 2 * b3[i][l] + b4[i][l])) / 6;
        }
    } else
      for (let i = 0; i < b.length; i++)
        for (let l = 0; l < 3; l++) {
          const u = v[i][l],
            f = a[i][l];
          vn[i][l] = u + dt * f * (method === "leapfrog" ? 0.5 : 1);
          pn[i][l] =
            p[i][l] +
            dt * (method === "leapfrog" ? vn[i][l] : u) +
            (method === "verlet" ? 0.5 * dt * dt * f : 0);
        }
    this.force(pn, an);
    for (let i = 0; i < b.length; i++)
      for (let l = 0; l < 3; l++) {
        if (method === "leapfrog") vn[i][l] += 0.5 * dt * an[i][l];
        if (method === "verlet")
          vn[i][l] = v[i][l] + 0.5 * dt * (a[i][l] + an[i][l]);
        if (!Number.isFinite(pn[i][l] + vn[i][l] + an[i][l]))
          throw Error("Numerical overflow. Reset and decrease the timestep.");
      }
    for (let i = 0; i < b.length; i++)
      for (let l = 0; l < 3; l++) {
        p[i][l] = pn[i][l];
        v[i][l] = vn[i][l];
        a[i][l] = an[i][l];
      }
    s.t += dt;
    if (s.merge) this.collisions();
  }

  private collisions() {
    const { b } = this.s;
    for (let i = 0; i < b.length; i++)
      for (let j = i + 1; j < b.length; j++) {
        const x = b[i],
          y = b[j];
        if (norm(sub(x.p, y.p)) > x.r + y.r) continue;
        const before = diagnostics(this.s).E,
          m = x.m + y.m;
        const mix = (a: Vec, d: Vec) => add(a, sub(d, a), y.m / m);
        const z = {
          ...(x.m >= y.m ? x : y),
          m,
          p: mix(x.p, y.p),
          v: mix(x.v, y.v),
          r: Math.cbrt(x.r ** 3 + y.r ** 3),
          size: Math.cbrt(x.size ** 3 + y.size ** 3),
        };
        b[i] = z;
        b.splice(j, 1);
        this.events.push({
          p: [...z.p],
          size: z.size,
          delta: diagnostics(this.s).E - before,
        });
        this.workspace();
        i = -1;
        break;
      }
  }
}
export function predict(s: State, steps: number, every: number) {
  const copy = structuredClone(s),
    sim = new Engine(copy),
    paths: Vec[][] = copy.b.map(() => []);
  copy.merge = false;
  for (let i = 0; i <= steps; i++) {
    if (i % every === 0) copy.b.forEach((x, k) => paths[k].push([...x.p]));
    if (i < steps) sim.step();
  }
  return paths;
}
