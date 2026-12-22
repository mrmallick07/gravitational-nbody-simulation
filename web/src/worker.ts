import { Engine, diagnostics, predict, type State, type Vec } from "./physics";
let sim: Engine,
  rev = 0,
  remainder = 0,
  last = 0,
  interval = 0,
  base = 0,
  scale = 1,
  lost = 0;
const now = () => performance.now();
const pos = (s: State) => s.b.map((x) => [...x.p] as Vec);
function baseline() {
  const d = diagnostics(sim.s);
  base = d.E;
  scale = Math.abs(base) > 1e-10 * d.K ? Math.abs(base) : d.K + Math.abs(d.U);
}
self.onmessage = ({ data: q }) => {
  try {
    let samples: Vec[][] = [],
      limited = false;
    if (q.kind === "init") {
      rev = q.rev;
      sim = new Engine(q.s);
      remainder = 0;
      interval = q.interval;
      last = q.s.t;
      baseline();
      lost = 0;
      if (q.history && q.s.b.length <= 15) {
        // Integrate a clone backwards. This is a visual history, not elapsed live time.
        const past = new Engine(structuredClone(q.s));
        past.s.merge = false;
        const count = Math.max(1, Math.round(interval / past.s.h));
        for (let j = 0; j < Math.min(q.history, 1200, 24000 / count); j++) {
          for (let k = 0; k < count; k++) past.step(-past.s.h);
          samples.push(pos(past.s));
        }
        samples.reverse();
      }
      samples.push(pos(sim.s));
    } else if (q.rev !== rev) return;
    else if (q.kind === "predict") {
      const s = q.s as State;
      const budget = Math.min(
        24000,
        Math.max(32, Math.floor(400000 / (1 + s.b.length ** 2))),
      );
      const n = Math.min(budget, Math.ceil(q.span / s.h));
      self.postMessage({
        kind: q.kind,
        rev,
        id: q.id,
        paths: predict(s, n, Math.max(1, Math.ceil(n / 640))),
      });
      return;
    } else {
      const s = sim.s,
        start = now();
      sim.warning = false;
      if (q.step) remainder = s.h;
      else remainder += q.advance;
      let n = 0;
      while (remainder >= s.h && s.b.length) {
        sim.step();
        remainder -= s.h;
        if (s.t - last >= interval || q.step) {
          samples.push(pos(s));
          last = s.t;
        }
        if (sim.events.length) {
          lost += sim.events.reduce((v, e) => v + e.delta, 0);
          baseline();
          samples = [pos(s)];
          last = s.t;
          break;
        }
        if (++n >= 8192 || ((n & 7) === 0 && now() - start > 10)) {
          limited = remainder >= s.h;
          if (limited) remainder %= s.h;
          break;
        }
      }
      if (!s.b.length) remainder = 0;
    }
    const d = diagnostics(sim.s);
    self.postMessage({
      rev,
      s: sim.s,
      a: sim.a,
      d,
      error: scale ? (d.E - base) / scale : 0,
      lost,
      events: sim.events.splice(0),
      limited,
      warn: sim.warning,
      samples,
    });
  } catch (e) {
    self.postMessage({
      rev: q.rev,
      kind: q.kind === "predict" ? "predictionError" : "error",
      message: (e as Error).message,
    });
  }
};
