"use strict";
const $ = (id) => document.getElementById(id);
const colors = [
  "#ffbd67",
  "#71d8ff",
  "#c4baff",
  "#6ee4c4",
  "#f5919d",
  "#f6ce9c",
  "#e7bf6e",
  "#7ad5e9",
  "#779efe",
];
const labels = [
  "Sun",
  "Mercury",
  "Venus",
  "Earth–Moon",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
];
let initial,
  state,
  origin,
  playing = false,
  busy = false,
  version = 0,
  t = 0,
  historyRows = [],
  paths = [];
let zoom = 1,
  pan = [0, 0],
  drag,
  due = 0,
  last = 0;
const norm = (v) => Math.hypot(...v);
const fmt = (x) => (x == null ? "—" : x.toExponential(3));
const names = ["x", "y", "z", "vx", "vy", "vz"];
$("coordinates").innerHTML = names
  .map(
    (n) =>
      "<label>" + n + '<input type="number" step="any" id="' + n + '"></label>',
  )
  .join("");
function pause(message = "Paused") {
  playing = false;
  $("play").textContent = "▶ Play";
  $("status").textContent = message;
}
async function request(payload) {
  const res = await fetch("/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function fail(error) {
  pause("Stopped");
  $("notice").textContent = error.message;
}
async function load() {
  const key = ++version;
  pause("Loading");
  busy = false;
  origin = null;
  try {
    const preset = $("preset").value;
    $("count").min = preset === "cluster" ? 2 : 1;
    const variable = ["custom", "cluster"].includes(preset);
    if (variable && !$("count").checkValidity())
      throw Error("Check particle count.");
    const data = await request({ preset, n: variable ? +$("count").value : 2 });
    if (key !== version) return;
    initial = data;
    $("countLabel").hidden = !["cluster", "custom"].includes(preset);
    $("eps").value = data.eps;
    $("h").value = data.h;
    $("body").innerHTML = data.m
      .map(
        (_, j) =>
          '<option value="' +
          j +
          '">' +
          (preset === "solar" ? labels[j] : j + 1) +
          "</option>",
      )
      .join("");
    $("units").textContent =
      data.G === 1
        ? "Code units · G = 1"
        : "AU · solar masses · years · G = 4π²";
    edit();
    fit();
    restart();
  } catch (e) {
    if (key === version) fail(e);
  }
}
function edit() {
  const j = +$("body").value;
  $("mass").value = initial.m[j];
  names.forEach((n, k) => ($(n).value = [...initial.x[j], ...initial.v[j]][k]));
}
$("apply").onclick = () => {
  const j = +$("body").value;
  if ([...names, "mass"].some((n) => !$(n).value) || +$("mass").value <= 0)
    return fail(Error("Enter all coordinates and a positive mass."));
  initial.m[j] = +$("mass").value;
  initial.x[j] = names.slice(0, 3).map((n) => +$(n).value);
  initial.v[j] = names.slice(3).map((n) => +$(n).value);
  restart();
};
// Diagnostic only. Compare the step to the local gravitational and transit times.
// Never change the equations, soften a pair or adjust the user's physical step.
function unresolvedPair({ x, v, m, h, G, eps }) {
  for (let i = 0; i < x.length; i++)
    for (let j = 0; j < i; j++) {
      let r2 = eps * eps,
        speed2 = 0;
      for (let k = 0; k < 3; k++) {
        r2 += (x[j][k] - x[i][k]) ** 2;
        speed2 += (v[j][k] - v[i][k]) ** 2;
      }
      if (
        h * h * Math.max((G * (m[i] + m[j])) / Math.sqrt(r2), speed2) >
        0.01 * r2
      )
        return true;
    }
  return false;
}
function restart() {
  pause();
  version++;
  busy = false;
  t = 0;
  due = 0;
  origin = null;
  historyRows = [];
  paths = [];
  $("notice").textContent = "";
  state = {
    ...initial,
    method: $("method").value,
    eps: +$("eps").value,
    h: +$("h").value,
  };
  if (!(state.h > 0 && state.eps >= 0 && $("eps").value))
    return fail(Error("Require Δt > 0 and ε ≥ 0."));
  advance(0);
}
async function advance(steps) {
  if (busy || (!origin && steps)) return;
  // A reset invalidates any pending response from the old initial conditions.
  const key = version;
  busy = true;
  try {
    const data = await request({
      ...state,
      steps,
      recenter: steps === 0 && $("com").checked,
    });
    if (key !== version) return;
    state.x = data.x;
    state.v = data.v;
    if (unresolvedPair(state))
      $("notice").textContent =
        "Step exceeds 10% of a pair timescale. Check a smaller Δt.";
    t += steps * state.h;
    if (!origin) origin = data;
    const near = Math.abs(origin.E) <= 1.49e-8 * origin.scale;
    const denom = (near ? origin.scale : Math.abs(origin.E)) || 1;
    const dE = (data.E - origin.E) / denom;
    const dL = norm(data.L.map((a, i) => a - origin.L[i]));
    paths.push(...(steps ? data.path : [data.x]));
    if (paths.length > 1200) paths.splice(0, paths.length - 1200);
    historyRows.push([t, data.E, dE, ...data.L, dL, ...data.C, data.Q]);
    if (historyRows.length > 20000) historyRows.shift();
    $("values").innerHTML = Object.entries({
      Bodies: state.m.length,
      Energy: fmt(data.E),
      [near ? "ΔE / (K₀+|U₀|)" : "ΔE / |E₀|"]: fmt(dE),
      "|L|": fmt(norm(data.L)),
      "COM · x, y, z": data.C.map(fmt).join("  "),
      "2K / |W|": data.Q?.toFixed(4) ?? "—",
    })
      .map(([k, v]) => "<div>" + k + "<b>" + v + "</b></div>")
      .join("");
    state.a = data.a;
    draw();
  } catch (e) {
    if (key === version) fail(e);
  } finally {
    if (key === version) busy = false;
  }
}
function canvas(id) {
  const el = $(id),
    w = el.clientWidth,
    h = el.clientHeight,
    d = window.devicePixelRatio || 1;
  if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) {
    el.width = w * d;
    el.height = h * d;
  }
  const c = el.getContext("2d");
  c.setTransform(d, 0, 0, d, 0, 0);
  c.fillStyle = "#07111e";
  c.fillRect(0, 0, w, h);
  c.font = "11px monospace";
  return [c, w, h];
}
function draw() {
  if (!state || !origin) return;
  const [c, w, h] = canvas("sky"),
    scale = (zoom * Math.min(w, h)) / (2 * initial.view);
  const ox = w / 2 + pan[0],
    oy = h / 2 + pan[1],
    X = (x) => ox + x * scale,
    Y = (y) => oy - y * scale;
  function line(x, y, u, v, color) {
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  if ($("grid").checked) {
    const grid = 2 ** Math.round(Math.log2(82 / scale));
    c.fillStyle = "#68859e";
    for (
      let j = Math.ceil(-ox / scale / grid);
      j < (w - ox) / scale / grid;
      j++
    ) {
      const x = X(j * grid);
      line(x, 0, x, h, j ? "#122337" : "#26435c");
      c.fillText(+(j * grid).toPrecision(4), x + 4, h - 9);
    }
    for (
      let j = Math.ceil((oy - h) / scale / grid);
      j < oy / scale / grid;
      j++
    ) {
      const y = Y(j * grid);
      line(0, y, w, y, j ? "#122337" : "#26435c");
      c.fillText(+(j * grid).toPrecision(4), 6, y - 4);
    }
  }
  const tail = paths.slice(-Number($("length").value)),
    many = state.m.length > 20;
  const vectors = [
    ["velocity", state.v, "#6cdef8"],
    ["accel", state.a, "#ffb85a"],
  ]
    .filter(([id]) => $(id).checked)
    .map(([, v, col]) => [v, col, 60 / Math.max(1e-15, ...v.map(norm))]);
  state.x.forEach(([x, y], i) => {
    const color = colors[i % colors.length],
      u = X(x),
      v = Y(y);
    if ($("trails").checked) {
      c.beginPath();
      for (const path of tail) c.lineTo(X(path[i][0]), Y(path[i][1]));
      c.strokeStyle = color + (many ? "45" : "aa");
      c.lineWidth = many ? 0.6 : 1.4;
      c.stroke();
      c.lineWidth = 1;
    }
    for (const [vec, col, k] of vectors) {
      const dx = vec[i][0] * k,
        dy = -vec[i][1] * k,
        angle = Math.atan2(dy, dx);
      line(u, v, u + dx, v + dy, col);
      if (Math.hypot(dx, dy) > 7)
        for (const a of [-0.5, 0.5])
          line(
            u + dx,
            v + dy,
            u + dx - 5 * Math.cos(angle + a),
            v + dy - 5 * Math.sin(angle + a),
            col,
          );
    }
    c.fillStyle = color;
    c.beginPath();
    c.arc(
      u,
      v,
      many ? 2.1 : 3.5 + 5 * Math.sqrt(state.m[i] / Math.max(...state.m)),
      0,
      2 * Math.PI,
    );
    c.fill();
    if (!many && $("preset").value !== "solar") {
      const text = ["circle", "ellipse"].includes($("preset").value)
        ? ["Sun", "Earth"][i]
        : "" + (i + 1);
      c.fillText(text, u + 11, v - 9);
    }
    if ($("preset").value === "solar" && (i > 4 || scale > 55))
      c.fillText(labels[i], u + 8, v - 6);
  });
  c.fillStyle = "#d2e6f5";
  c.font = "13px monospace";
  c.fillText(
    "t = " +
      t.toFixed(5) +
      (state.G === 1 ? "  code" : " yr") +
      "   /   xy [" +
      (state.G === 1 ? "code" : "AU") +
      "]",
    20,
    30,
  );
  drawChart();
}
function drawChart() {
  const [c, w, h] = canvas("chart"),
    rows = historyRows.slice(-400);
  if (!rows.length) return;
  const first = rows[0][0],
    end = rows.at(-1)[0];
  for (const [j, k, label, color] of [
    [0, 2, "Scaled ΔE", "#6cdef8"],
    [1, 6, "|ΔL|", "#ffbd67"],
  ]) {
    const x = (j * w) / 2,
      span = w / 2 - 20,
      values = rows.map((r) => r[k]),
      lo = Math.min(0, ...values),
      hi = Math.max(0, ...values);
    c.fillStyle = color;
    c.fillText(label + "   " + fmt(values.at(-1)), x, 15);
    c.strokeStyle = "#22384d";
    c.strokeRect(x, 25, span, h - 47);
    c.beginPath();
    rows.forEach((r) =>
      c.lineTo(
        x + (span * (r[0] - first)) / (end - first || 1),
        h - 23 - ((h - 49) * (r[k] - lo)) / (hi - lo || 1),
      ),
    );
    c.strokeStyle = color;
    c.stroke();
    c.fillStyle = "#98b2cb";
    c.fillText("t " + first.toFixed(2) + " – " + end.toFixed(2), x, h - 4);
    if (span > 300)
      c.fillText(fmt(lo) + " … " + fmt(hi), x + span - 160, h - 4);
  }
}
function fit() {
  zoom = 1;
  pan = [0, 0];
  draw();
}
function changeZoom(f) {
  zoom = Math.min(5000, Math.max(0.001, zoom * f));
  draw();
}
$("sky").onwheel = (e) => {
  e.preventDefault();
  changeZoom(Math.exp(-e.deltaY * 0.002));
};
$("sky").onpointerdown = (e) => {
  drag = [e.clientX - pan[0], e.clientY - pan[1]];
  $("sky").setPointerCapture(e.pointerId);
};
$("sky").onpointermove = (e) => {
  if (drag) {
    pan = [e.clientX - drag[0], e.clientY - drag[1]];
    draw();
  }
};
$("sky").onpointerup = $("sky").onpointercancel = () => (drag = null);
$("in").onclick = () => changeZoom(1.5);
$("out").onclick = () => changeZoom(1 / 1.5);
$("fit").onclick = fit;
$("preset").onchange = () => {
  $("count").value = $("preset").value === "custom" ? 2 : 100;
  load();
};
$("count").onchange = load;
$("body").onchange = edit;
for (const id of ["h", "eps", "method", "com"]) $(id).onchange = restart;
for (const id of ["velocity", "accel", "grid", "trails", "length"])
  $(id).oninput = draw;
$("reset").onclick = restart;
$("step").onclick = () => {
  pause();
  advance(1);
};
$("play").onclick = () => {
  if (playing) return pause();
  if (!origin) return;
  playing = true;
  last = performance.now();
  due = 0;
  $("status").textContent = "Running";
  $("play").textContent = "Ⅱ Pause";
};
$("speed").oninput = () => ($("rate").value = $("speed").value + " steps/s");
$("speed").oninput();
// Request integer physical steps. A slow machine may fall behind the target rate.
function loop(now) {
  if (playing) {
    due = Math.min(
      120,
      due + Math.max(0, now - last) * 0.001 * +$("speed").value,
    );
    last = now;
    if (!busy && due >= 1) {
      const n = Math.floor(due);
      due -= n;
      advance(n);
    }
  }
  requestAnimationFrame(loop);
}
function download(href, name) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}
$("csv").onclick = () => {
  const url = URL.createObjectURL(
    new Blob(
      [
        "time,E,scaled_change,Lx,Ly,Lz,dL,Cx,Cy,Cz,Q\n" +
          historyRows.map((r) => r.join(",")).join("\n"),
      ],
      { type: "text/csv" },
    ),
  );
  download(url, "diagnostics.csv");
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
$("png").onclick = () => download($("sky").toDataURL(), "projection.png");
window.onresize = draw;
load();
requestAnimationFrame(loop);
