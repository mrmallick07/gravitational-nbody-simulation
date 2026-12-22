import { test } from "node:test";
import assert from "node:assert/strict";
import fixtures from "./fixtures.json";
import {
  Engine,
  diagnostics,
  elements,
  norm,
  sub,
  predict,
  type State,
  type Method,
} from "../src/physics";
import { preset } from "../src/presets";
let peak = 0;
function near(a: unknown, b: unknown, tol = 2e-10) {
  if (Array.isArray(a) && Array.isArray(b)) {
    assert.equal(a.length, b.length);
    a.forEach((u, i) => near(u, b[i], tol));
    return;
  }
  const err = Math.abs(Number(a) - Number(b));
  peak = Math.max(peak, err);
  assert.ok(err <= tol, `${a} != ${b} (|Δ| ${err})`);
}
for (const f of fixtures)
  for (const [method, ref] of Object.entries(f.reference)) {
    test(f.name + " vs Python / " + method, () => {
      const s = {
        ...structuredClone(f),
        method: method as Method,
        t: 0,
        merge: false,
      } as unknown as State;
      const sim = new Engine(s);
      near(sim.a, f.acc);
      for (let k = 0; k < 512; k++) sim.step();
      near(
        s.b.map((x) => x.p),
        ref.p,
      );
      near(
        s.b.map((x) => x.v),
        ref.v,
      );
      const d = diagnostics(s);
      near(d.L, ref.L);
      near(d.E, ref.E);
    });
  }
test("reference residual", () => console.log("Max |Δ| against Python", peak));
test("KDK vs Verlet, energy and angular momentum", () => {
  const s = preset(0).state,
    t = structuredClone(s);
  t.method = "verlet";
  const ref = diagnostics(s),
    a = new Engine(s),
    b = new Engine(t);
  let max = 0;
  for (let i = 0; i < 12000; i++) {
    a.step();
    b.step();
    max = Math.max(max, Math.abs(diagnostics(s).E / ref.E - 1));
  }
  near(
    s.b.map((x) => x.p),
    t.b.map((x) => x.p),
    1e-9,
  );
  near(diagnostics(s).L, ref.L, 1e-11);
  console.log(
    "Binary peak |ΔE/E|",
    max,
    "|ΔL|",
    norm(sub(diagnostics(s).L, ref.L)),
  );
  assert.ok(max < 1e-5);
  near(elements(s, s.b[0], s.b[1])!.e, 0.15, 5e-5);
});
test("figure eight returns after one period", () => {
  const s = preset(3).state,
    b = structuredClone(s.b),
    e = new Engine(s);
  s.h = 6.32591398 / 8192;
  for (let i = 0; i < 8192; i++) e.step();
  b.forEach((x, i) => assert.ok(norm(sub(s.b[i].p, x.p)) < 0.00005));
});
test("merger conserves mass and momentum, records energy", () => {
  const s = preset(0).state;
  s.merge = true;
  s.b[0].r = 3;
  const ref = diagnostics(s),
    e = new Engine(s);
  e.step();
  assert.equal(s.b.length, 1);
  near(diagnostics(s).P, ref.P);
  near(s.b[0].p, ref.c);
  near(s.b[0].m, ref.M);
  near(e.events[0].delta, diagnostics(s).E - ref.E);
});
test("predictions are isolated, close encounters flagged", () => {
  const s = preset(0).state,
    ref = structuredClone(s);
  predict(s, 200, 5);
  assert.deepEqual(s, ref);
  s.h = 2;
  assert.ok(new Engine(s).warning);
});
test("all presets advance with finite coordinates and small barycentre drift", () => {
  for (let i = 0; i <= 8; i++) {
    const s = preset(i).state,
      e = new Engine(s);
    for (let k = 0; k < 100; k++) e.step();
    assert.ok(Number.isFinite(diagnostics(s).E));
    assert.ok(norm(diagnostics(s).c) < 1e-9);
  }
});
