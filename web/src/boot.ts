// The visualiser: arguments in, a simulated run out, drawn as a round table
// (who holds which fork) and a timeline (one lane per philosopher), with the
// program's log up to the current moment. Playback scrubs through the run.
import { check, simulate, validate, type Params, type Result, type State } from "./sim";

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const SVG = "http://www.w3.org/2000/svg";
const PRESETS: { label: string; args: number[] }[] = [
  { label: "1 800 200 200", args: [1, 800, 200, 200] },
  { label: "5 800 200 200", args: [5, 800, 200, 200] },
  { label: "5 800 200 200 7", args: [5, 800, 200, 200, 7] },
  { label: "4 410 200 200", args: [4, 410, 200, 200] },
  { label: "4 310 200 100", args: [4, 310, 200, 100] },
  { label: "3 610 200 100", args: [3, 610, 200, 100] },
  { label: "50 800 200 200", args: [50, 800, 200, 200] },
];
const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4, 8];
const LIMIT = 10_000;
const COLORS: Record<State, string> = { eating: "#f2b84b", sleeping: "#8fb3ff", thinking: "#d9d9d2", waiting: "#f3c6c1", start: "#e2e2dc", done: "#9ad3a8", dead: "#e05a4f" };

const ids = ["n", "die", "eat", "sleep", "must"] as const;
const inputs = Object.fromEntries(ids.map((k) => [k, $<HTMLInputElement>(`#${k}`)])) as Record<(typeof ids)[number], HTMLInputElement>;
const scrub = $<HTMLInputElement>("#scrub"), speed = $<HTMLInputElement>("#speed");
const playBtn = $<HTMLButtonElement>("[data-play]");
const table = document.querySelector("#table") as SVGSVGElement;
const canvas = $<HTMLCanvasElement>("#timeline");
const logEl = $("#log"), verdict = $("#verdict"), errorEl = $("#error");

let params: Params = { n: 5, die: 800, eat: 200, sleep: 200 };
let run: Result = simulate(params, LIMIT);
let now = 0;
let playing = false;
let lastFrame = 0;

function read(): Params | null {
  const v = (k: (typeof ids)[number]) => (inputs[k].value.trim() === "" ? undefined : Number(inputs[k].value));
  const p: Params = { n: v("n") ?? NaN, die: v("die") ?? NaN, eat: v("eat") ?? NaN, sleep: v("sleep") ?? NaN, must: v("must") };
  const err = validate(p);
  errorEl.textContent = err ? `Error: ${err}` : "";
  return err ? null : p;
}

function load(p: Params) {
  params = p;
  run = simulate(p, LIMIT);
  byId = Array.from({ length: p.n + 1 }, () => []);
  for (const sp of [...run.spans].sort((a, b) => a.from - b.from || a.to - b.to)) byId[sp.id].push(sp);
  scrub.max = String(run.end);
  now = 0;
  buildTable();
  share(false);
  if (run.death) { verdict.textContent = `Philosopher ${run.death.id} dies at ${run.death.t} ms.`; verdict.className = "dead"; }
  else if (run.full) { verdict.textContent = `Everyone ate ${p.must} time${p.must === 1 ? "" : "s"} by ${run.end} ms. Nobody died.`; verdict.className = "ok"; }
  else { verdict.textContent = `Nobody dies in the first ${LIMIT / 1000} s.`; verdict.className = "ok"; }
  draw();
}

function setInputs(a: number[]) {
  ids.forEach((k, i) => (inputs[k].value = a[i] === undefined ? "" : String(a[i])));
}

// ---- table -------------------------------------------------------------
let seats: SVGGElement[] = [];
let forks: SVGLineElement[] = [];
let clock: SVGTextElement;

function buildTable() {
  const n = params.n, R = 120, r = Math.max(4, Math.min(22, (Math.PI * R) / n * 0.7));
  table.replaceChildren();
  const plate = document.createElementNS(SVG, "circle");
  plate.setAttribute("r", String(R - r - 8)); plate.setAttribute("fill", "none"); plate.setAttribute("stroke", "currentColor"); plate.setAttribute("opacity", ".15");
  clock = document.createElementNS(SVG, "text"); clock.setAttribute("class", "clock");
  table.append(plate, clock);
  forks = []; seats = [];
  for (let i = 0; i < n; i++) {
    const a = 0; // placed in drawTable
    void a;
    const f = document.createElementNS(SVG, "line");
    f.setAttribute("class", "fork");
    table.append(f);
    forks.push(f);
  }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2;
    const g = document.createElementNS(SVG, "g"); g.setAttribute("class", "p");
    g.setAttribute("transform", `translate(${(R * Math.cos(a)).toFixed(1)} ${(R * Math.sin(a)).toFixed(1)})`);
    const c = document.createElementNS(SVG, "circle"); c.setAttribute("r", r.toFixed(1));
    g.append(c);
    if (n <= 40) { const t = document.createElementNS(SVG, "text"); t.textContent = String(i + 1); g.append(t); }
    g.dataset.id = String(i + 1);
    table.append(g);
    seats.push(g);
  }
}

let byId: Result["spans"][] = [];
function stateAt(id: number, t: number): State {
  let state: State = "start";
  for (const s of byId[id] ?? []) { if (s.from > t) break; state = s.state; } // spans are in time order: the last one started wins
  return state;
}

// ---- 3D table (extra view, loaded on demand) ----------------------------
type Table3D = { update(v: { n: number; states: string[]; holders: (number | null)[]; now: number }): void; dispose(): void; renderNow(): void; readonly limited: boolean };
let t3d: Table3D | null = null;
const viewBtn = $<HTMLButtonElement>("[data-view3d]");
const canvas3d = $<HTMLCanvasElement>("#table3d");
function forkHolders(states: State[]): (number | null)[] {
  const n = states.length;
  return states.map((_, i) => {
    const k = i + 1, prev = ((i - 1 + n) % n) + 1;
    return states[i] === "eating" ? k : n > 1 && states[prev - 1] === "eating" ? prev : null;
  });
}
function load3d(): Promise<void> {
  if ((globalThis as { philo3d?: unknown }).philo3d) return Promise.resolve();
  return new Promise((ok, fail) => { const s = document.createElement("script"); s.src = "table3d.js"; s.onload = () => ok(); s.onerror = () => fail(new Error("3D view failed to load")); document.head.append(s); });
}
async function setView3d(on: boolean) {
  if (on && !t3d) {
    viewBtn.disabled = true; viewBtn.textContent = "Loading 3D…";
    try { await load3d(); } catch { viewBtn.disabled = false; viewBtn.textContent = "3D"; return; }
    const m = (globalThis as unknown as { philo3d: { mount(c: HTMLCanvasElement): Table3D | null } }).philo3d;
    canvas3d.hidden = false;
    t3d = m.mount(canvas3d);
    viewBtn.disabled = false;
    if (!t3d) { canvas3d.hidden = true; viewBtn.hidden = true; return; }
  }
  if (!on && t3d) { t3d.dispose(); t3d = null; }
  canvas3d.hidden = !on; table.style.display = on ? "none" : "";
  viewBtn.textContent = on ? "2D" : "3D";
  viewBtn.setAttribute("aria-pressed", String(on));
  document.body.dataset.view = on ? "3d" : "2d";
  drawTable();
}

function drawTable() {
  const n = params.n, R = 120;
  const states = Array.from({ length: n }, (_, i) => stateAt(i + 1, now));
  if (t3d) t3d.update({ n, states, holders: forkHolders(states), now });
  seats.forEach((g, i) => { g.querySelector("circle")!.setAttribute("class", `s-${states[i]}`); g.dataset.state = states[i]; });
  // fork k (1-based) lies between philosopher k-1 and k on screen order: philosopher k holds fork k (left) and k%n+1 (right)
  forks.forEach((f, i) => {
    const k = i + 1; // the fork philosopher k takes first
    let a = ((i - 0.5) / n) * 2 * Math.PI - Math.PI / 2;
    const holderLeft = states[i] === "eating" ? k : null; // philosopher k eats -> holds fork k
    const prev = ((i - 1 + n) % n) + 1; // philosopher whose right fork is k
    const holderRight = states[prev - 1] === "eating" && n > 1 ? prev : null;
    const holder = holderLeft ?? holderRight;
    if (holder) a += (holder === k ? 1 : -1) * (0.28 / n) * 2 * Math.PI;
    const r1 = R * 0.55, r2 = R * 0.8;
    f.setAttribute("x1", (r1 * Math.cos(a)).toFixed(1)); f.setAttribute("y1", (r1 * Math.sin(a)).toFixed(1));
    f.setAttribute("x2", (r2 * Math.cos(a)).toFixed(1)); f.setAttribute("y2", (r2 * Math.sin(a)).toFixed(1));
    f.classList.toggle("held", !!holder);
  });
  clock.textContent = `${now} ms`;
}

// ---- timeline ----------------------------------------------------------
function drawTimeline() {
  const n = params.n, lane = n > 60 ? 4 : n > 20 ? 8 : 18, gap = n > 60 ? 0 : 2, left = n > 20 ? 6 : 26, top = 18;
  const w = canvas.clientWidth || 600, h = top + n * (lane + gap) + 4;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.height = `${h}px`; }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const span = Math.max(1, Math.min(run.end, Math.max(2000, Math.ceil(now * 1.2 / 500) * 500))), x = (t: number) => left + ((w - left - 4) * t) / span;
  const fg = getComputedStyle(document.body).color;
  ctx.font = "11px JetBrains Mono, monospace"; ctx.fillStyle = fg; ctx.globalAlpha = 0.6;
  for (let t = 0; t <= span; t += niceStep(span)) ctx.fillText(`${t}`, x(t) + 2, 11);
  ctx.globalAlpha = 1;
  for (const s of run.spans) {
    if (s.from > now) continue;
    const y = top + (s.id - 1) * (lane + gap);
    ctx.fillStyle = COLORS[s.state];
    const to = Math.min(s.to, now);
    ctx.fillRect(x(s.from), y, Math.max(1, x(to) - x(s.from)), lane);
  }
  if (n <= 20) { ctx.fillStyle = fg; for (let i = 0; i < n; i++) ctx.fillText(String(i + 1), 4, top + i * (lane + gap) + lane - 4); }
  ctx.strokeStyle = fg; ctx.beginPath(); ctx.moveTo(x(now), top - 4); ctx.lineTo(x(now), h); ctx.stroke();
}
const niceStep = (span: number) => [100, 200, 500, 1000, 2000, 5000].find((s) => span / s <= 8) ?? 10000;

// ---- log ---------------------------------------------------------------
function drawLog() {
  const shown = run.events.filter((e) => e.t <= now);
  const tail = shown.slice(-40);
  logEl.replaceChildren(...tail.map((e) => { const li = document.createElement("li"); li.textContent = `${e.t} ${e.id} ${e.act}`; if (e.act === "died") li.className = "died"; return li; }));
  if (run.full && now >= run.end) { const li = document.createElement("li"); li.textContent = `${params.n} philosophers have eaten ${params.must} time(s)`; logEl.append(li); }
  logEl.scrollTop = logEl.scrollHeight;
}

function draw() {
  scrub.value = String(now);
  drawTable(); drawTimeline(); drawLog();
  document.body.dataset.now = String(now);
}

// ---- playback ------------------------------------------------------------
function frame(ts: number) {
  if (!playing) return;
  const dt = lastFrame ? ts - lastFrame : 16;
  lastFrame = ts;
  now = Math.min(run.end, Math.round(now + dt * SPEEDS[Number(speed.value)]));
  draw();
  if (now >= run.end) { setPlaying(false); return; }
  requestAnimationFrame(frame);
}
function setPlaying(on: boolean) {
  playing = on; lastFrame = 0;
  playBtn.textContent = on ? "Pause" : "Play";
  if (on) { if (now >= run.end) now = 0; requestAnimationFrame(frame); }
}

function share(copy: boolean) {
  const a = [params.n, params.die, params.eat, params.sleep, ...(params.must ? [params.must] : [])];
  history.replaceState(null, "", `#a=${a.join(",")}`);
  if (copy) navigator.clipboard?.writeText(location.href).then(() => flash("Link copied"), () => flash("Copy the address bar"));
}
function flash(t: string) { const b = $<HTMLButtonElement>("[data-share]"); const o = b.textContent; b.textContent = t; setTimeout(() => (b.textContent = o), 1500); }

const presets = $(".presets");
for (const p of PRESETS) {
  const b = document.createElement("button");
  b.textContent = p.label;
  b.addEventListener("click", () => { setInputs(p.args); const q = read(); if (q) { load(q); setPlaying(true); } });
  presets.append(b);
}
ids.forEach((k) => inputs[k].addEventListener("input", () => { const q = read(); if (q) { setPlaying(false); load(q); } }));
$("form#args").addEventListener("submit", (e) => e.preventDefault());
playBtn.addEventListener("click", () => setPlaying(!playing));
$("[data-restart]").addEventListener("click", () => { now = 0; draw(); setPlaying(true); });
scrub.addEventListener("input", () => { setPlaying(false); now = Number(scrub.value); draw(); });
canvas.addEventListener("pointerdown", (e) => {
  const r = canvas.getBoundingClientRect();
  const left = params.n > 20 ? 6 : 26;
  setPlaying(false);
  now = Math.max(0, Math.min(run.end, Math.round(((e.clientX - r.left - left) / (r.width - left - 4)) * run.end)));
  draw();
});
$("[data-share]").addEventListener("click", () => share(true));
viewBtn.addEventListener("click", () => void setView3d(!t3d));
window.addEventListener("resize", () => drawTimeline());

const fromHash = new URLSearchParams(location.hash.slice(1)).get("a")?.split(",").map(Number);
setInputs(fromHash && fromHash.length >= 4 ? fromHash : [5, 800, 200, 200]);
load(read() ?? params);
Object.assign(globalThis, { philo: { simulate, check, validate, load: (a: number[]) => { setInputs(a); const q = read(); if (q) load(q); }, seek: (t: number) => { now = t; draw(); }, view3d: (on: boolean) => setView3d(on), get run() { return run; } } });
document.body.dataset.ready = "true";
