import "./style.css";
import { Universe, opts } from "./scene";
import {
  AU,
  zero,
  add,
  mul,
  norm,
  sub,
  cross,
  diagnostics,
  elements,
  type Body,
  type State,
  type Vec,
  type Kind,
  type Method,
} from "./physics";
import { names, cues, preset, body, defaults, skins, palette } from "./presets";
import {
  mount,
  btn,
  select,
  input,
  range,
  toggle,
  icon,
  about,
  $,
  escape,
  repo,
} from "./ui";

const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
if (innerWidth < 760) opts.quality = 1;
mount();
const box = $("panel"),
  canvas = $<HTMLCanvasElement>("space");
function fail(message: string) {
  $("loading").hidden = false;
  $("loading").innerHTML =
    `<div>${escape(message)}<br><button id="reload">Reload Orbit Lab</button> · <a href="${repo}">Open the research project</a></div>`;
  $("reload").onclick = () => location.reload();
}
let world: Universe;
try {
  world = new Universe(canvas);
} catch (err) {
  fail(
    "Orbit Lab needs WebGL 2. Enable hardware acceleration or try another browser.",
  );
  throw err;
}
const worker = new Worker(new URL("./worker.ts", import.meta.url), {
  type: "module",
});
let index = 0,
  params = { ...defaults },
  setup = preset(0),
  s = setup.state,
  initial = structuredClone(s),
  speed = 1,
  paused = false,
  rev = 0,
  busy = false,
  page = "",
  hidden = false;
let frameTime = performance.now(),
  stamp = frameTime,
  frames = 0,
  fps = 0,
  notice = 0,
  selected = -1,
  central = -1;
let a: Vec[] = [],
  diag = diagnostics(s),
  error = 0,
  lost = 0,
  warn = false,
  limited = false;
let history: State[] = [],
  data: number[][] = [],
  pendingStep = false;
let draft: Body | undefined,
  placing = false,
  pointer: { x: number; y: number; p?: Vec } | undefined,
  dragging = false,
  predictId = 0,
  trajectory = -1;
let sound: AudioContext | undefined;
const ui = (id: string) => $<HTMLInputElement>(id);
const num = (id: string) => Number(ui(id).value);
const set = (id: string, value: string) => {
  const e = $(id);
  if (e && e.textContent !== value) e.textContent = value;
};
const distUnit = () => (s.G === AU ? "AU" : "L"),
  timeUnit = () => (s.G === AU ? "yr" : "T"),
  massUnit = () => (s.G === AU ? "M☉" : "M");
const fmt = (n: number, d = 4) =>
  Math.abs(n) < 1e-16
    ? "0"
    : !Number.isFinite(n)
      ? "—"
      : Math.abs(n) >= 1e5 || Math.abs(n) < 0.001
        ? n.toExponential(d - 1)
        : String(+n.toPrecision(d));
const xyz = (p: Vec) => p.map((k) => fmt(k, 3)).join(", ");
const me = () => s.b.find((x) => x.id === selected);
const reference = (x: Body) =>
  s.b.find((y) => y.id === central && y.id !== x.id) ||
  s.b.filter((y) => y.id !== x.id).sort((l, r) => r.m - l.m)[0];
function time(t: number) {
  if (s.G !== AU) return t.toFixed(3) + " T";
  return t >= 1
    ? t.toFixed(3) + " yr"
    : t >= 1 / 365.25
      ? (t * 365.25).toFixed(2) + " days"
      : t >= 1 / 8766
        ? (t * 8766).toFixed(2) + " h"
        : (t * 31557600).toFixed(1) + " s";
}
function toast(text: string, long = false) {
  set("toast", text);
  clearTimeout(notice);
  notice = window.setTimeout(() => set("toast", ""), long ? 5400 : 2500);
}
function playback(value: boolean) {
  paused = value;
  const el = document.querySelector<HTMLButtonElement>("[data-do=play]")!;
  el.innerHTML = icon(paused ? "Play" : "Pause");
  el.title = paused ? "Play (Space)" : "Pause (Space)";
  el.ariaLabel = el.title;
  $("scene").classList.toggle("stopped", paused);
}
function setSpeed(value: number) {
  speed = value;
  const v = Math.log2(speed);
  ui("speed").value = String(v);
  ui("speed").style.setProperty("--f", (v + 4) * 10 + "%");
  set("rate", fmt(speed, 3) + "×");
}
function send(reset = false, history = 0) {
  if (s.b.length > 32) opts.length = Math.min(opts.length, 160);
  world.load(s, index, setup, reset);
  world.selected = selected;
  rev++;
  busy = true;
  data = [];
  pendingStep = false;
  trajectory = -1;
  limited = warn = false;
  a = [];
  diag = diagnostics(s);
  error = lost = 0;
  worker.postMessage({
    kind: "init",
    s,
    rev,
    interval: setup.interval,
    history,
  });
}
function change(n: number, keep = false) {
  if (!keep) params = { ...defaults, count: [80, 112, 144, 208][opts.quality] };
  close();
  index = n;
  setup = preset(n, params);
  s = setup.state;
  initial = structuredClone(s);
  selected = central = -1;
  history = [];
  opts.barycentre = n === 0;
  opts.orbits = n === 1 || n === 2;
  opts.grid = n === 8;
  opts.length = n === 5 || n === 6 ? 76 : 900;
  set("name", names[n]);
  setSpeed(1);
  document
    .querySelectorAll(".preset")
    .forEach((el, i) => el.classList.toggle("active", i === n));
  send(true, setup.history);
  playback(n === 8);
  update();
  if (n === 8) openPanel("system");
  set(
    "hint",
    n === 8
      ? "Add your first body to begin"
      : n === 7
        ? "Newtonian gravity  ·  Artistic lensing"
        : n === 0
          ? "Drag to orbit   ·   Scroll to zoom   ·   Select a star"
          : "",
  );
  if (innerWidth < 760 && n === 0)
    set("hint", "Drag to orbit  ·  Pinch to zoom  ·  Tap a star");
  if (n === 0)
    window.setTimeout(() => {
      if (index === 0) set("hint", "");
    }, 7200);
}
function restart() {
  close();
  s = structuredClone(initial);
  selected = -1;
  history = [];
  send(true, index !== 8 && s.t === 0 ? setup.history : 0);
  playback(!s.b.length);
  toast("Simulation restarted");
}
worker.onerror = (e) =>
  fail("The physics worker could not start. " + e.message);
worker.onmessage = ({ data: m }) => {
  if (m.rev !== rev) return;
  if (m.kind === "predict") {
    if (m.id === predictId && trajectory >= 0)
      world.forecast(previewState(), m.paths, trajectory);
    return;
  }
  if (m.kind === "predictionError") {
    toast("Preview unavailable at this separation.");
    return;
  }
  busy = false;
  if (m.kind === "error") {
    playback(true);
    toast(m.message, true);
    return;
  }
  s = m.s;
  a = m.a;
  diag = m.d;
  error = m.error;
  lost = m.lost;
  limited = m.limited;
  warn = m.warn;
  if (m.events.length) {
    data = [];
    world.load(s, index, setup, false);
    m.events.forEach((e: Parameters<Universe["splash"]>[0]) => world.splash(e));
    toast("Merger · orbital ΔE " + fmt(lost) + " · drift baseline reset", true);
    if (!me()) close();
  }
  world.samples(s, m.samples);
  if (!data.length || s.t - data[data.length - 1][0] >= setup.interval * 3) {
    data.push([
      s.t,
      diag.E,
      error,
      ...diag.L,
      ...diag.P,
      ...diag.c,
      s.b.length,
      lost,
    ]);
    if (data.length > 4096) data.shift();
  }
};
function update() {
  set("time", time(s.t));
  set(
    "summary",
    `${s.b.length} ${s.b.length === 1 ? "body" : "bodies"}  ·  ${methods[s.method]}  ·  ${fps || "…"} FPS`,
  );
  set("mode", world.mode);
  set(
    "warning",
    warn
      ? "Close encounter · decrease the timestep"
      : limited
        ? "Speed limited · fixed timestep preserved"
        : "",
  );
  if (page === "object" && me()) objectInfo(me()!);
  if (page === "stats") stats();
}
function draw(now: number) {
  requestAnimationFrame(draw);
  if (document.hidden) return;
  const elapsed = Math.max(0, (now - frameTime) / 1000);
  if (paused && !dragging && !world.cinema && !world.touring && elapsed < 0.032)
    return;
  const dt = Math.min(elapsed, 0.1);
  frameTime = now;
  if (!busy && (pendingStep || (!paused && s.b.length))) {
    busy = true;
    worker.postMessage({
      kind: "tick",
      advance: dt * speed * setup.rate,
      step: pendingStep,
      rev,
    });
    pendingStep = false;
  }
  world.draw(s, a, dt, hidden, paused || reduced);
  frames++;
  if (now - stamp >= 500) {
    fps = Math.round((1000 * frames) / (now - stamp));
    stamp = now;
    frames = 0;
    if (trajectory >= 0 && !draft && !paused && s.b.length < 33)
      forecast(trajectory);
  }
  if (now - updateAt > 110) {
    update();
    updateAt = now;
  }
}
let updateAt = 0;
document.addEventListener("visibilitychange", () => {
  frameTime = stamp = performance.now();
  frames = 0;
  if (document.hidden) sound?.suspend();
  else sound?.resume();
});
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  playback(true);
  fail("Graphics context lost. Reload to restart the simulation.");
});
const methods = {
  leapfrog: "Leapfrog",
  verlet: "Velocity Verlet",
  rk4: "RK4",
  euler: "Forward Euler",
};
function close() {
  if (draft) {
    world.clear(world.paths);
    trajectory = -1;
  }
  box.hidden = true;
  page = "";
  draft = undefined;
  placing = false;
  world.controls.enabled = true;
  world.pointer.visible = false;
  canvas.classList.remove("placing");
  $("rail").classList.remove("open");
  document.body.classList.remove("drawer");
  if (trajectory !== selected) {
    world.clear(world.paths);
    trajectory = -1;
  }
}
const item = (label: string, id: string) =>
  `<div class="fact"><span>${label}</span><b id="${id}"></b></div>`;
const action = (name: string, label: string, css = "") =>
  `<button data-do="${name}" class="${css}">${label}</button>`;
const row = (...items: string[]) =>
  `<div class="actions">${items.join("")}</div>`;
const pickRef = (x: Body) =>
  `<label>Reference<select id="ref">${s.b
    .filter((b) => b.id !== x.id)
    .map(
      (b) =>
        `<option value="${b.id}" ${b === reference(x) ? "selected" : ""}>${escape(b.name)}</option>`,
    )
    .join("")}</select></label>`;
function openPanel(key: string) {
  if (page === key && key !== "object" && key !== "edit") {
    close();
    return;
  }
  if (key !== "edit") close();
  page = key;
  box.hidden = false;
  box.classList.toggle("editing", key === "edit");
  document.body.classList.add("drawer");
  let title = "",
    html = "";
  if (key === "settings") {
    title = "Settings";
    html =
      select(
        "Graphics",
        "quality",
        ["Low", "Medium", "High", "Ultra"],
        ["Low", "Medium", "High", "Ultra"][opts.quality],
      ) +
      toggle("Enhanced sizes", "enhanced", opts.enhanced) +
      range("Visual scale", "scale", opts.scale, 0.2, 3, 0.05) +
      "<p>Switch off enhanced sizes to use physical radii. Distances and gravity stay unchanged.</p>" +
      toggle("Bloom", "bloom", opts.bloom) +
      toggle("Collision effects", "fx", opts.fx) +
      "<h3>Overlays</h3>" +
      toggle("Names", "labels", opts.labels) +
      toggle("Trails", "trails", opts.trails) +
      range("Trail samples", "length", opts.length, 16, 2048, 1) +
      range("Brightness", "brightness", opts.brightness, 0.1, 2, 0.05) +
      ([1, 2].includes(index)
        ? toggle("Initial Kepler paths", "orbits", opts.orbits)
        : "") +
      toggle("Barycentre", "barycentre", opts.barycentre) +
      toggle("Reference grid", "grid", opts.grid) +
      toggle("Axes (render frame)", "axes", opts.axes) +
      toggle("Velocity directions", "velocity", opts.velocity) +
      toggle("Acceleration directions", "acceleration", opts.acceleration) +
      row(
        action("clean", "Hide overlays"),
        action("system", "Physics settings"),
      );
  } else if (key === "system") {
    title = "Simulation";
    html = `<p class="lead">${index === 8 && s.b.length ? "User-defined system" : cues[index]}</p>`;
    if (index === 0)
      html +=
        input("Mass ratio", "ratio", params.ratio) +
        input("Eccentricity", "ecc", params.ecc) +
        action("applyPreset", "Restart binary", "wide");
    if (index === 5 || index === 6)
      html +=
        input("Bodies (2–384)", "count", params.count) +
        (index === 5 ? input("Virial ratio 2K / |W|", "Q", params.Q) : "") +
        action("applyPreset", "Restart cluster", "wide");
    html +=
      "<h3>Physics</h3>" +
      select(
        "Integrator",
        "method",
        Object.values(methods),
        methods[s.method],
      ) +
      input("Step · " + timeUnit(), "stepSize", s.h) +
      input("Softening · " + distUnit(), "eps", s.eps) +
      toggle("Inelastic mergers", "merge", s.merge) +
      "<p>Collisions use physical radii. Flashes are illustrative. Mergers omit internal spin and hydrodynamics. Euler can drift rapidly.</p>" +
      action("apply", "Apply physics", "primary wide") +
      "<h3>Universe</h3>" +
      row(
        btn("add", "Plus", "Add body", "Add body"),
        btn("undo", "Undo2", "Undo edit", "Undo"),
        action("clear", "Clear"),
      ) +
      row(
        btn("save", "Download", "Save JSON", "Save JSON"),
        btn("load", "Upload", "Load JSON", "Load JSON"),
      ) +
      action("stats", "Scientific diagnostics", "wide") +
      "<h3>Objects</h3>" +
      s.b
        .map((x) =>
          action(
            "select:" + x.id,
            escape(x.name) + icon("ChevronRight"),
            "wide",
          ),
        )
        .join("");
  } else if (key === "object" && me()) {
    const x = me()!;
    title = escape(x.name);
    html =
      `<p class="lead">${x.kind} · ${escape(x.skin)}</p>` +
      item("Mass · " + massUnit(), "mass") +
      item("Position · " + distUnit(), "pos") +
      item("Velocity · " + distUnit() + "/" + timeUnit(), "vel") +
      item("Gravity · " + distUnit() + "/" + timeUnit() + "²", "acc") +
      (reference(x)
        ? pickRef(x) +
          item("Distance · " + distUnit(), "dist") +
          '<div id="elements"></div>'
        : "") +
      row(
        action("Follow", "Follow"),
        action("Focus", "Focus"),
        action("edit", "Edit"),
      ) +
      row(
        action(
          "trajectory",
          trajectory === x.id ? "Hide trajectory" : "Show trajectory",
        ),
        action("duplicate", "Duplicate"),
        action("remove", "Remove"),
      ) +
      "<p>Vectors are inertial x, y, z. Dashed predictions are approximate. Orbital elements use an instantaneous two-body fit.</p>";
  } else if (key === "stats") {
    title = "Scientific diagnostics";
    html =
      item("Particles", "particles") +
      item("Integrator", "integrator") +
      item("Step", "step") +
      item("Total energy", "energy") +
      item("Relative ΔE", "error") +
      item("Merger ΔE", "loss") +
      item("Momentum", "momentum") +
      item("Angular momentum", "angular") +
      item("Barycentre", "center") +
      item("Display", "fps") +
      '<h3>Relative energy drift</h3><canvas id="plot" width="550" height="192"></canvas>' +
      item("Plot range", "yrange") +
      `<p>Units use ${massUnit()}, ${distUnit()} and ${timeUnit()}. Energy reference restarts after edits, settings changes and mergers.</p>` +
      row(action("csv", "Export CSV"), action("system", "Physics settings"));
  } else if (key === "rates") {
    title = "Playback speed";
    html =
      row(
        ...[0.0625, 0.25, 0.5, 1, 2, 4, 8, 16, 32, 64].map((n) =>
          action("speed:" + n, n + "×"),
        ),
      ) +
      `<p>At 1×, one real second advances ${time(setup.rate)}. Acceleration adds fixed steps until the worker reaches its budget.</p>` +
      action("system", "Timestep and integrator", "wide");
  } else if (key === "camera") {
    title = "Camera";
    html =
      [
        "System",
        "Free",
        "Barycentre",
        "Top",
        "Side",
        ...(index === 1 ? ["Inner"] : []),
        ...(me() ? ["Focus", "Follow"] : []),
        "Cinematic",
        "Tour",
      ]
        .map((name) =>
          action(
            name,
            (
              {
                System: index === 1 ? "Outer system" : "Reset view",
                Inner: "Inner system",
                Top: "Top-down view",
                Side: "Side view",
                Tour: "Guided tour",
                Cinematic: "Cinematic orbit",
              } as Record<string, string>
            )[name] || name,
            "wide",
          ),
        )
        .join("") +
      "<p>Drag to orbit. Right-drag or use two fingers to pan. Scroll or pinch to zoom. Double-click a body to focus.</p>" +
      action("cinema", "Hide interface · H", "wide");
  } else if (key === "edit" && draft) {
    title = me() && draft.id === selected ? "Edit object" : "Add object";
    html = editor(draft);
  } else if (key === "about") {
    title = "About";
    html = about;
  } else {
    close();
    return;
  }
  box.innerHTML = `<div class="top"><b>${title}</b><button id="close" aria-label="Close" data-do="close">${icon("X")}</button></div>${html}`;
  box.scrollTop = 0;
  update();
}
function objectInfo(x: Body) {
  set("mass", fmt(x.m));
  set("pos", xyz(x.p));
  set("vel", xyz(x.v));
  set("acc", a[s.b.indexOf(x)] ? xyz(a[s.b.indexOf(x)]) : "…");
  const y = reference(x);
  if (y && $("elements")) {
    set("dist", fmt(norm(sub(x.p, y.p))));
    const fit = elements(s, x, y);
    $("elements").innerHTML = fit
      ? item("Period", "period") +
        item("Eccentricity", "eccen") +
        item("Semi-major · " + distUnit(), "sma")
      : "<p>Two-body approximation unavailable in this field.</p>";
    if (fit) {
      set("period", fit.period ? time(fit.period) : "Unbound");
      set("eccen", fmt(fit.e));
      set("sma", fmt(fit.a));
    }
  }
}
function stats() {
  set("energy", fmt(diag.E, 7));
  set("error", fmt(error));
  set("momentum", xyz(diag.P));
  set("angular", xyz(diag.L));
  set("center", xyz(diag.c));
  set("particles", String(s.b.length));
  set("integrator", methods[s.method]);
  set("step", fmt(s.h) + " " + timeUnit());
  set("fps", fps + " FPS");
  set("loss", fmt(lost));
  const c = $<HTMLCanvasElement>("plot").getContext("2d")!,
    v = data.slice(-350).map((r) => r[2]);
  const lo = Math.min(0, ...v),
    hi = Math.max(0, ...v);
  set("yrange", fmt(lo, 3) + " … " + fmt(hi, 3));
  c.clearRect(0, 0, 550, 192);
  c.strokeStyle = "#ffb45d";
  c.lineWidth = 2;
  c.beginPath();
  v.forEach((y, i) =>
    c.lineTo(
      (i * 550) / Math.max(1, v.length - 1),
      178 - (164 * (y - lo)) / (hi - lo || 1),
    ),
  );
  c.stroke();
}
const kinds: Kind[] = ["Star", "Planet", "Moon", "Compact object", "Particle"];
function editor(x: Body) {
  const fields = (title: string, k: "p" | "v") =>
    `<h3>${title}</h3><div class="trio">${x[k].map((n, i) => `<input aria-label="${title} ${"xyz"[i]}" id="${k + i}" type="number" step="any" value="${n}">`).join("")}</div>`;
  return (
    row(
      action("commit", "Apply", "primary"),
      action("place", "Place & drag"),
      action("preview", "Predict"),
    ) +
    `<p>Paused. Click on the XY plane at the chosen z. Drag to set velocity. Dashed path is approximate.</p>
 <label>Name<input id="bodyName" maxlength="32" value="${escape(x.name)}"></label>` +
    select("Type", "kind", kinds, x.kind) +
    input("Mass · " + massUnit(), "m", x.m) +
    input("Collision radius", "radius", x.r) +
    input("Visual radius", "size", x.size) +
    select("Appearance", "skin", skins, x.skin) +
    `<label>Colour<input type="color" id="color" value="${x.color}"></label>` +
    fields("Position · " + distUnit(), "p") +
    fields("Velocity · " + distUnit() + "/" + timeUnit(), "v") +
    (reference(x)
      ? pickRef(x) + action("circular", "Estimate circular velocity", "wide")
      : "") +
    row(action("commit", "Apply changes", "primary"), action("close", "Cancel"))
  );
}
function pick(id: number, focus = false) {
  if (trajectory !== id) {
    trajectory = -1;
    world.clear(world.paths);
  }
  close();
  selected = world.selected = id;
  central = -1;
  if (me()) {
    openPanel("object");
    if (focus) world.view("Focus", s, id);
  }
}
function nextId() {
  return 1 + Math.max(0, ...s.b.map((x) => x.id));
}
function edit(x?: Body, duplicate = false) {
  close();
  playback(true);
  const id = nextId(),
    span = setup.span;
  draft = x
    ? structuredClone(x)
    : s.b.length
      ? body(
          id,
          "Planet " + id,
          "Planet",
          0.000003,
          add(s.b[0].p, [span * 0.25, 0, 0]),
          zero(),
          span * 0.019,
          7,
          span * 0.00001,
        )
      : body(id, "Star " + id, "Star", 1, zero(), zero(), span * 0.05);
  if (duplicate) {
    draft.id = id;
    draft.name = (draft.name + " II").slice(0, 32);
    draft.p[0] += draft.size * 3;
  }
  if (!x && s.b.length) circular(draft);
  openPanel("edit");
  if (s.b.length < 33) forecast(draft.id);
}
function circular(x: Body) {
  const y = reference(x);
  if (!y) return;
  const r = sub(x.p, y.p),
    d = norm(r);
  if (!d) {
    toast("Move away from the reference body first.");
    return;
  }
  let tangent = cross([0, 0, 1], r);
  if (!norm(tangent)) tangent = cross([0, 1, 0], r);
  const speed =
    d * Math.sqrt((s.G * (x.m + y.m)) / (d * d + s.eps * s.eps) ** 1.5);
  x.v = add(y.v, tangent, speed / norm(tangent));
}
function read() {
  if (!draft) return;
  const vec = (key: string) => [0, 1, 2].map((i) => num(key + i)) as Vec;
  Object.assign(draft, {
    name: ui("bodyName").value.trim(),
    p: vec("p"),
    v: vec("v"),
    m: num("m"),
    size: num("size"),
    r: num("radius"),
    kind: ui("kind").value,
    color: ui("color").value,
    skin: ui("skin").value,
  });
}
function vectors() {
  if (!draft) return;
  for (let k = 0; k < 3; k++) {
    ui("p" + k).value = String(draft.p[k]);
    ui("v" + k).value = String(draft.v[k]);
  }
}
function previewState() {
  if (!draft) return s;
  const next = { ...s, b: s.b.slice() };
  const i = next.b.findIndex((x) => x.id === draft!.id);
  if (i < 0) next.b.push(draft);
  else next.b[i] = draft;
  return next;
}
function forecast(id: number) {
  trajectory = id;
  const clone = previewState();
  worker.postMessage({
    kind: "predict",
    s: clone,
    id: ++predictId,
    rev,
    span: setup.interval * 550,
  });
}
function valid(d: State) {
  const vec = (p: Vec) =>
    Array.isArray(p) &&
    p.length === 3 &&
    p.every((n) => Number.isFinite(n) && Math.abs(n) < 1e12);
  const good = (v: number) => Number.isFinite(v) && v > 0 && v < 1e12;
  return (
    d &&
    typeof d.method === "string" &&
    [AU, 1].includes(d.G) &&
    Number.isFinite(d.t) &&
    d.t >= 0 &&
    d.t < 1e12 &&
    good(d.h) &&
    d.h <= 10 &&
    Number.isFinite(d.eps) &&
    d.eps >= 0 &&
    d.eps < 1e10 &&
    typeof d.merge === "boolean" &&
    Object.hasOwn(methods, d.method) &&
    Array.isArray(d.b) &&
    d.b.length <= 384 &&
    new Set(d.b.map((x) => x.id)).size === d.b.length &&
    d.b.every(
      (x, i) =>
        Number.isSafeInteger(x.id) &&
        x.id >= 1 &&
        typeof x.name === "string" &&
        x.name.trim().length &&
        x.name.length <= 32 &&
        kinds.includes(x.kind) &&
        skins.includes(x.skin) &&
        typeof x.color === "string" &&
        /^#[a-f0-9]{6}$/i.test(x.color) &&
        good(x.m) &&
        good(x.size) &&
        good(x.r) &&
        good(x.spin) &&
        Number.isFinite(x.tilt) &&
        vec(x.p) &&
        vec(x.v) &&
        (d.eps > 0 ||
          d.b.every((y, j) => i === j || norm(sub(x.p, y.p)) > 1e-13)),
    )
  );
}
function commit(next: State, save = true) {
  if (!valid(next)) {
    toast(
      "Check radii, mass, name and vectors. Separate coincident bodies. Limit 384.",
      true,
    );
    return false;
  }
  if (save) {
    history.push(structuredClone(s));
    if (history.length > 20) history.shift();
  }
  close();
  playback(true);
  selected = -1;
  s = next;
  if (world.follow >= 0 && !s.b.some((b) => b.id === world.follow)) {
    world.follow = -1;
    world.mode = "Free";
  }
  if (index === 8) {
    initial = structuredClone(s);
    set("hint", "");
  }
  send();
  toast("Paused · energy reference reset");
  return true;
}
function download(file: string, text: string, type: string) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url;
  a.download = file;
  a.textContent = "Download " + file;
  $("downloadLink")?.remove();
  a.id = "downloadLink";
  box.append(a);
  a.click();
  toast("Export ready · download link at the bottom of this panel");
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 120000);
}
ui("import").onchange = async () => {
  try {
    const file = ui("import").files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) throw Error();
    const { state, span, rate, interval } = JSON.parse(await file.text());
    if (
      !valid(state) ||
      ![span, rate, interval].every(
        (x) => Number.isFinite(x) && x > 0 && x < 1e6,
      )
    )
      throw Error();
    close();
    index = 8;
    setup = { ...preset(8), span, rate, interval, state };
    s = state;
    selected = -1;
    initial = structuredClone(s);
    history = [];
    opts.orbits = false;
    opts.barycentre = false;
    opts.grid = true;
    setSpeed(1);
    set("name", "Custom universe");
    set("hint", "");
    playback(true);
    send(true);
    document
      .querySelectorAll(".preset")
      .forEach((el, i) => el.classList.toggle("active", i === 8));
    toast("Loaded · paused");
  } catch {
    toast("Invalid Orbit Lab file. Current system preserved.");
  }
  ui("import").value = "";
};
async function audio() {
  const el = document.querySelector<HTMLButtonElement>("[data-do=sound]")!;
  if (sound) {
    await sound.close();
    sound = undefined;
  } else {
    sound = new AudioContext();
    const bus = sound.createGain();
    bus.gain.value = 0.027;
    bus.connect(sound.destination);
    for (const f of [55, 82.43, 110.12, 164.8, 220.3]) {
      const osc = sound.createOscillator(),
        amp = sound.createGain(),
        lfo = sound.createOscillator(),
        mod = sound.createGain();
      osc.frequency.value = f;
      lfo.frequency.value = f / 3700;
      mod.gain.value = 0.23;
      amp.gain.value = 0.37;
      lfo.connect(mod).connect(amp.gain);
      osc.connect(amp).connect(bus);
      osc.start();
      lfo.start();
    }
    await sound.resume();
  }
  el.innerHTML = icon(sound ? "Volume2" : "VolumeX");
  el.title = sound ? "Mute ambient audio" : "Enable ambient audio";
  el.ariaLabel = el.title;
}
function hide() {
  close();
  hidden = !hidden;
  $("hud").hidden = hidden;
  $("exit").hidden = !hidden;
  $("warning").hidden = hidden;
  if (hidden) {
    if (!reduced) world.view("Cinematic", s);
  } else {
    world.cinema = false;
    world.mode = world.follow >= 0 ? "Follow" : "Free";
  }
}
$("exit").onclick = hide;
const command = (op: string) => {
  const [key, arg] = op.split(":");
  const x = me();
  if (key === "preset") {
    change(+arg);
    return;
  }
  if (key === "select") {
    pick(+arg);
    return;
  }
  if (key === "list") {
    const show = !$("rail").classList.contains("open");
    close();
    $("rail").classList.toggle("open", show);
    return;
  }
  if (
    ["about", "stats", "settings", "system", "rates", "camera"].includes(key)
  ) {
    openPanel(key);
    return;
  }
  if (
    [
      "Free",
      "System",
      "Top",
      "Side",
      "Inner",
      "Tour",
      "Barycentre",
      "Cinematic",
      "Focus",
      "Follow",
    ].includes(key)
  ) {
    world.view(key, s);
    close();
    return;
  }
  switch (key) {
    case "close":
      close();
      break;
    case "restart":
      restart();
      break;
    case "sound":
      audio().catch(() => toast("Web Audio unavailable"));
      break;
    case "home":
      world.reset(s);
      break;
    case "full": {
      const p = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen?.();
      const fallback = () => {
        if (!hidden) hide();
        toast("Browser fullscreen unavailable · cinema view enabled");
      };
      if (!p) fallback();
      else p.catch(fallback);
      break;
    }
    case "cinema":
      hide();
      break;
    case "play":
      if (!draft && s.b.length) playback(!paused);
      else toast("Apply an object to start.");
      break;
    case "step":
      if (!draft && s.b.length) {
        playback(true);
        pendingStep = true;
      }
      break;
    case "in":
    case "out":
      world.goal = undefined;
      world.camera.position
        .sub(world.controls.target)
        .multiplyScalar(key === "in" ? 0.76 : 1.32)
        .add(world.controls.target);
      break;
    case "speed":
      setSpeed(+arg);
      close();
      break;
    case "add":
      edit();
      break;
    case "edit":
      if (x) edit(x);
      break;
    case "duplicate":
      if (x) edit(x, true);
      break;
    case "remove":
      commit({ ...s, b: s.b.filter((y) => y !== x) });
      break;
    case "clear":
      commit({ ...s, b: [] });
      break;
    case "undo":
      if (history.length) commit(history.pop()!, false);
      else toast("No edits to undo");
      break;
    case "place":
      placing = !placing;
      world.controls.enabled = !placing;
      canvas.classList.toggle("placing", placing);
      toast(
        placing ? "Drag in space to set velocity." : "Camera controls enabled",
      );
      break;
    case "commit":
      read();
      if (draft) commit(previewState());
      break;
    case "preview":
      read();
      if (draft) forecast(draft.id);
      break;
    case "circular":
      read();
      if (draft) {
        circular(draft);
        vectors();
        forecast(draft.id);
      }
      break;
    case "trajectory":
      if (trajectory >= 0) {
        world.clear(world.paths);
        trajectory = -1;
      } else forecast(selected);
      openPanel("object");
      break;
    case "clean":
      Object.assign(opts, {
        labels: false,
        trails: false,
        barycentre: false,
        grid: false,
        axes: false,
        velocity: false,
        acceleration: false,
        orbits: false,
      });
      world.clear(world.paths);
      trajectory = world.selected = -1;
      close();
      break;
    case "save":
      download(
        "orbit-lab.json",
        JSON.stringify(
          {
            state: s,
            span: setup.span,
            interval: setup.interval,
            rate: setup.rate,
          },
          null,
          2,
        ),
        "application/json",
      );
      break;
    case "load":
      playback(true);
      ui("import").click();
      break;
    case "csv":
      download(
        "orbit-lab.csv",
        [
          "time,energy,relative_error,Lx,Ly,Lz,Px,Py,Pz,COMx,COMy,COMz,count,merger_delta_E",
          ...data.map((d) => d.join(",")),
        ].join("\n"),
        "text/csv",
      );
      break;
    case "applyPreset": {
      if (index === 0) {
        const ratio = num("ratio"),
          ecc = num("ecc");
        if (!(ratio >= 0.01 && ratio <= 10 && ecc >= 0 && ecc < 0.94)) {
          toast("Mass ratio 0.01–10 · eccentricity 0 to below 0.94");
          break;
        }
        params = { ...params, ratio, ecc };
      } else {
        const count = num("count"),
          Q = index === 6 ? 0 : num("Q");
        if (
          !Number.isInteger(count) ||
          count < 2 ||
          count > 384 ||
          !(Q >= 0 && Q <= 5)
        ) {
          toast("Use 2–384 stars and a virial ratio from 0 to 5.");
          break;
        }
        params = { ...params, count, Q };
      }
      change(index, true);
      break;
    }
    case "apply": {
      const h = num("stepSize"),
        eps = num("eps"),
        merge = ui("merge").checked;
      const method = Object.keys(methods)[
        $<HTMLSelectElement>("method").selectedIndex
      ] as Method;
      if (!(h > 0 && h <= 10 && eps >= 0)) {
        toast("Use a positive timestep up to 10 and nonnegative softening.");
        break;
      }
      if (commit({ ...s, h, eps, merge, method }))
        Object.assign(initial, { h, eps, merge, method });
      break;
    }
  }
};
document.addEventListener("click", (e) => {
  const el = (e.target as Element).closest<HTMLElement>("[data-do]");
  if (el) command(el.dataset.do!);
});
ui("speed").oninput = () => setSpeed(2 ** num("speed"));
box.oninput = (e) => {
  const el = e.target as HTMLInputElement,
    key = el.id;
  if (key === "ref") central = +el.value;
  if (key === "quality") {
    opts.quality = $<HTMLSelectElement>("quality").selectedIndex;
    world.resize();
  } else if (Object.hasOwn(opts, key) && page === "settings")
    Object.assign(opts, {
      [key]: el.type === "checkbox" ? el.checked : +el.value,
    });
  if (page === "edit" && draft) {
    if (key === "kind") {
      const i = kinds.indexOf(el.value as Kind),
        k = [0, 7, 8, 14, 15][i];
      ui("skin").value = skins[k];
      ui("color").value = palette[k];
      ui("m").value = String([1, 3e-6, 3.7e-8, 15, 1e-12][i]);
      ui("radius").value = String(
        [0.00465, 0.0000426, 0.0000116, 0.000000296, 0.000001][i],
      );
      ui("size").value = String(
        setup.span * [0.05, 0.021, 0.012, 0.055, 0.005][i],
      );
    }
    if (key === "skin") {
      const i = skins.indexOf(el.value);
      ui("color").value = palette[i];
      ui("kind").value =
        i < 5
          ? "Star"
          : i === 14
            ? "Compact object"
            : i === 8
              ? "Moon"
              : i === 15
                ? "Particle"
                : "Planet";
    }
    read();
  }
};
canvas.addEventListener("pointerdown", (e) => {
  if (pointer) {
    dragging = true;
    return;
  }
  dragging = false;
  pointer = { x: e.clientX, y: e.clientY };
  if (placing && draft) {
    canvas.setPointerCapture(e.pointerId);
    pointer.p = world.plane(e.clientX, e.clientY, draft.p[2]);
    if (pointer.p) {
      draft.p = pointer.p;
      vectors();
      forecast(draft.id);
    }
  }
});
let lastPrediction = 0;
canvas.addEventListener("pointermove", (e) => {
  if (!pointer) return;
  if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 4)
    dragging = true;
  if (!dragging || !placing || !draft || !pointer.p) return;
  const q = world.plane(e.clientX, e.clientY, draft.p[2]);
  if (!q) return;
  const unit =
    (Math.sqrt((s.G * Math.max(1e-9, diag.M || 1)) / setup.span) * 8) /
    setup.span;
  draft.v = mul(sub(q, pointer.p), unit);
  vectors();
  world.pointer.visible = true;
  world.arrow(world.pointer, draft.p, draft.v, 1 / unit);
  if (performance.now() - lastPrediction > 125) {
    forecast(draft.id);
    lastPrediction = performance.now();
  }
});
canvas.addEventListener("pointerup", (e) => {
  if (pointer && !dragging && !draft && e.button === 0 && !hidden)
    pick(world.pick(s, e.clientX, e.clientY));
  if (placing && draft) {
    world.pointer.visible = false;
    forecast(draft.id);
  }
  pointer = undefined;
  dragging = false;
});
canvas.onpointercancel = () => {
  pointer = undefined;
  world.pointer.visible = false;
  dragging = false;
};
canvas.ondblclick = (e) => {
  if (!draft && !hidden) pick(world.pick(s, e.clientX, e.clientY), true);
};
world.onPick = pick;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (hidden) hide();
    else {
      close();
      world.view("Free", s);
      selected = world.selected = -1;
      world.clear(world.paths);
      trajectory = -1;
    }
    return;
  }
  if (
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.repeat ||
    /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
  )
    return;
  const cmd = (
    {
      " ": "play",
      ".": "step",
      r: "restart",
      h: "cinema",
      c: "home",
      a: "add",
      f: "full",
      s: "settings",
      d: "stats",
    } as Record<string, string>
  )[e.key.toLowerCase()];
  if (cmd) {
    e.preventDefault();
    command(cmd);
  }
});
if (import.meta.env.DEV && location.search.includes("sheet")) {
  import("./preview").then((m) => m.preview(world));
} else {
  change(0);
  $("loading").hidden = true;
  requestAnimationFrame(draw);
}
