import {
  createElement,
  Play,
  Pause,
  SkipForward,
  Settings2,
  Info,
  Orbit,
  ChevronDown,
  Plus,
  RotateCcw,
  Camera,
  Maximize,
  Focus,
  Activity,
  PanelLeft,
  BookOpen,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
  Download,
  Upload,
  Volume2,
  VolumeX,
  Film,
  Trash2,
  Pencil,
  Copy,
  Undo2,
  Crosshair,
  Scan,
  Eye,
  Clock3,
  X,
  ArrowUpRight,
  Move3d,
  MousePointer2,
  Menu,
  Sparkles,
  ChevronRight,
} from "lucide";
import { names } from "./presets";
export const repo =
  "https://github.com/mrmallick07/gravitational-nbody-simulation";
const icons = {
  Play,
  Pause,
  SkipForward,
  Settings2,
  Info,
  Orbit,
  ChevronDown,
  Plus,
  RotateCcw,
  Camera,
  Maximize,
  Focus,
  Activity,
  PanelLeft,
  BookOpen,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
  Download,
  Upload,
  Volume2,
  VolumeX,
  Film,
  Trash2,
  Pencil,
  Copy,
  Undo2,
  Crosshair,
  Scan,
  Eye,
  Clock3,
  X,
  ArrowUpRight,
  Move3d,
  MousePointer2,
  Menu,
  Sparkles,
  ChevronRight,
};
export const icon = (key: keyof typeof icons) =>
  createElement(icons[key], {
    "stroke-width": 1.65,
    width: 18,
    height: 18,
    "aria-hidden": "true",
  }).outerHTML;
export const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export const btn = (
  action: string,
  i: keyof typeof icons,
  title: string,
  caption = "",
) =>
  `<button data-do="${action}" aria-label="${title}" title="${title}">${icon(i)}${caption}</button>`;
export const link = (href: string, label: string) =>
  `<a target="_blank" rel="noopener" href="${href}">${label}${icon("ArrowUpRight")}</a>`;
export const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const input = (title: string, id: string, value: number, extra = "") =>
  `<label>${title}<input type="number" step="any" id="${id}" value="${value}" ${extra}></label>`;
export const toggle = (title: string, id: string, value: boolean) =>
  `<label>${title}<input type="checkbox" id="${id}" ${value ? "checked" : ""}></label>`;
export const range = (
  title: string,
  id: string,
  value: number,
  min: number,
  max: number,
  step: number,
) =>
  `<label>${title}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
export const select = (
  name: string,
  id: string,
  values: string[],
  val: string,
) =>
  `<label>${name}<select id="${id}">${values.map((x) => `<option ${x === val ? "selected" : ""}>${escape(x)}</option>`).join("")}</select></label>`;
export function mount() {
  $("hud").innerHTML = `
 <header><div class="brand"><img src="${import.meta.env.BASE_URL}orbit.svg" alt=""><div><b>ORBIT LAB</b><small>An Interactive Gravitational Universe</small></div></div>
 <button id="scene" class="glass" data-do="list"><i></i><span id="name"></span>${icon("ChevronDown")}</button>
 <nav class="glass">${btn("sound", "VolumeX", "Enable ambient audio")}${btn("settings", "Settings2", "Settings (S)")}${btn("full", "Maximize", "Fullscreen (F)")}${btn("about", "Info", "About Orbit Lab")}
 <a title="GitHub repository" aria-label="GitHub repository" href="${repo}" target="_blank" rel="noopener"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .7a11.6 11.6 0 0 0-3.7 22.6c.58.1.8-.25.8-.56v-2.2c-3.25.71-3.94-1.39-3.94-1.39-.53-1.36-1.3-1.72-1.3-1.72-1.06-.73.08-.72.08-.72 1.17.08 1.79 1.2 1.79 1.2 1.04 1.78 2.72 1.27 3.39.97.1-.75.4-1.27.74-1.56-2.59-.29-5.31-1.29-5.31-5.74 0-1.27.45-2.3 1.2-3.11-.12-.3-.52-1.48.11-3.07 0 0 .98-.31 3.2 1.19a11.1 11.1 0 0 1 5.84 0c2.22-1.5 3.2-1.19 3.2-1.19.63 1.59.23 2.77.11 3.07.75.81 1.2 1.84 1.2 3.11 0 4.46-2.73 5.44-5.32 5.73.42.37.79 1.08.79 2.18v3.24c0 .31.21.67.8.56A11.6 11.6 0 0 0 12 .7Z"/></svg></a></nav></header>
 <section id="rail" class="glass"><button data-do="list" title="Explore simulations" aria-label="Explore simulations">${icon("PanelLeft")}<strong>Simulations</strong></button>${names.map((name, i) => `<button class="preset" data-do="preset:${i}" title="${name}" aria-label="${name}"><span class="thumb" style="--i:${i}">${i === 8 ? icon("Plus") : ""}</span><strong>${name}</strong></button>`).join("")}</section>
 <section id="tools" class="glass">${btn("add", "Plus", "Add body (A)")}${btn("system", "SlidersHorizontal", "System parameters")}<hr>${btn("in", "ZoomIn", "Zoom in")}${btn("out", "ZoomOut", "Zoom out")}${btn("home", "Focus", "Reset camera (C)")}</section>
 <section id="playback" class="glass">${btn("restart", "RotateCcw", "Restart simulation (R)")}${btn("play", "Pause", "Pause (Space)")}${btn("step", "SkipForward", "Single step (.)")}<em></em><button data-do="rates" title="Speed options" aria-label="Speed options"><span id="rate">1×</span>${icon("ChevronDown")}</button><input type="range" id="speed" aria-label="Simulation speed" min="-4" max="6" step=".05" value="0"><em></em>${btn("cinema", "Film", "Cinematic mode (H)")}</section>
 <div id="meter"><button data-do="stats" title="Scientific diagnostics" aria-label="Scientific diagnostics">${icon("Activity")}<span id="time"></span></button><span id="summary"></span></div>
 <button id="cam" data-do="camera" class="glass" title="Camera controls">${icon("Camera")}<span id="mode">System</span>${icon("ChevronDown")}</button>
 <div id="hint"></div>`;
}
export const about = `<h2>Orbit Lab</h2><p class="lead">An Interactive Gravitational Universe</p>
<p>An interactive computational astrophysics project exploring gravitational dynamics, orbital motion and the evolution of self-gravitating systems through numerical simulation.</p>
<h3>Author</h3><p><b>Hannan Ali Mallick</b><br>MSc Astrophysics<br>Presidency University, Kolkata</p>
<p>Independent project developed with AI assistance. No university endorsement is implied.</p>
<div class="links">${link("https://github.com/mrmallick07", "GitHub profile")}${link(repo, "Python research repository")}${link(repo + "/blob/main/reports/study.pdf", "Scientific report")}${link(repo + "/tree/main/notebooks", "Jupyter notebooks")}${link(repo + "/blob/main/web/METHODS.md", "Numerical methods")}${link(repo + "/blob/main/web/ASSET_CREDITS.md", "Asset credits")}</div>
<h3>Controls</h3><p>Drag to orbit, scroll or pinch to zoom. Right-drag or pan with two fingers. Select a body or double-click to focus.</p>
<p>Space plays or pauses. Use . to step, R to restart, C to reset the camera, A to add, S for settings, D for diagnostics, H for cinema, F for fullscreen and Esc to release tracking.</p>
<h3>Model limits</h3><p>Fixed-step Newtonian gravity. Enhanced sizes, stellar colours, spins, lensing, collision flashes and audio are illustrative. No stellar evolution, relativity, hydrodynamics or sound propagation in space. Approximate planetary states are unsuitable for navigation.</p>`;
