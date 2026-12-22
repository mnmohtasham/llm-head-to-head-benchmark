import { readFileSync } from 'node:fs';
/**
 * What the stand-in machines answer to a coding task that asks for one HTML file: a small floating
 * island drawn on a 2D canvas, so the Code check and the preview have something to read and run
 * with no GPU and no network. The tidy page is whole and clean; the rough one works less well on
 * purpose, with the faults the check looks for.
 */

const TIDY_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Floating Island</title>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #0b1026; font: 13px system-ui, sans-serif; }
  canvas { display: block; width: 100%; height: 100%; }
  #hud { position: fixed; top: 12px; left: 12px; padding: 10px; border-radius: 10px; background: rgba(10, 14, 24, 0.6); color: #e8eefc; }
  #hud button { margin-right: 4px; }
  #hud button[aria-pressed="true"] { outline: 2px solid #f4a261; }
</style>
</head>
<body>
<canvas id="scene"></canvas>
<div id="hud">
  <strong>Floating Island</strong> <span id="seed"></span><br>
  <button id="mode-day" type="button">Day</button>
  <button id="mode-night" type="button">Night</button>
  <button id="new-seed" type="button">New seed</button>
</div>
<script>
// Seeded random numbers: the same seed always draws the same island.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const state = { seed: 1337, night: 0, target: 0, trees: [], stars: [] };

// Everything random is drawn once per seed, never per frame.
function build(seed) {
  const random = mulberry32(seed);
  state.seed = seed;
  state.trees = Array.from({ length: 40 }, () => ({ x: random() * 2 - 1, h: 0.4 + random() * 0.6 }));
  state.stars = Array.from({ length: 160 }, () => ({ x: random(), y: random() * 0.6, r: random() * 1.4 }));
  document.getElementById('seed').textContent = '#' + seed;
}

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * ratio;
  canvas.height = canvas.clientHeight * ratio;
}

const mix = (a, b, t) => Math.round(a + (b - a) * t);
const blend = (day, night, t) =>
  'rgb(' + mix(day[0], night[0], t) + ',' + mix(day[1], night[1], t) + ',' + mix(day[2], night[2], t) + ')';

// Sky, stars and the sun or moon.
function drawSky(w, h, night) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, blend([59, 130, 214], [11, 16, 38], night));
  sky.addColorStop(1, blend([169, 211, 245], [27, 33, 64], night));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255, 255, 255, ' + night + ')';
  for (const star of state.stars) ctx.fillRect(star.x * w, star.y * h, star.r, star.r);
  ctx.fillStyle = blend([255, 236, 170], [220, 228, 255], night);
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.2, h * 0.05, 0, Math.PI * 2);
  ctx.fill();
}

// The island: grass on top, a cone of rock below, trees along the top.
function drawIsland(w, h, night, time) {
  const cx = w / 2;
  const cy = h * 0.55 + Math.sin(time / 1500) * h * 0.01;
  const r = Math.min(w, h) * 0.3;
  ctx.fillStyle = blend([122, 104, 88], [40, 38, 52], night);
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx, cy + r * 1.3);
  ctx.lineTo(cx + r, cy);
  ctx.fill();
  ctx.fillStyle = blend([92, 154, 58], [24, 52, 44], night);
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = blend([46, 107, 58], [14, 36, 30], night);
  for (const tree of state.trees) {
    const x = cx + tree.x * r * 0.85;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.03, cy);
    ctx.lineTo(x, cy - r * 0.22 * tree.h);
    ctx.lineTo(x + r * 0.03, cy);
    ctx.fill();
  }
  // A window that glows after dusk.
  ctx.fillStyle = 'rgba(255, 207, 122, ' + night + ')';
  ctx.fillRect(cx - r * 0.02, cy - r * 0.06, r * 0.04, r * 0.04);
}

function frame(time) {
  // Ease towards the chosen mode, so nothing jumps.
  state.night += (state.target - state.night) * 0.06;
  drawSky(canvas.width, canvas.height, state.night);
  drawIsland(canvas.width, canvas.height, state.night, time);
  requestAnimationFrame(frame);
}

function setMode(night) {
  state.target = night ? 1 : 0;
  document.getElementById('mode-day').setAttribute('aria-pressed', String(!night));
  document.getElementById('mode-night').setAttribute('aria-pressed', String(night));
  document.body.dataset.mode = night ? 'night' : 'day';
}

document.getElementById('mode-day').addEventListener('click', () => setMode(false));
document.getElementById('mode-night').addEventListener('click', () => setMode(true));
document.getElementById('new-seed').addEventListener('click', () => {
  build(crypto.getRandomValues(new Uint32Array(1))[0]);
});
window.addEventListener('resize', resize);
build(state.seed);
resize();
setMode(false);
requestAnimationFrame(frame);
</script>
</body>
</html>`;

const ROUGH_PAGE = `<html>
<head>
<title>island</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
<style>
body { margin: 0; overflow: hidden; background: #87ceeb; }
#ui { position: fixed; top: 10px; left: 10px; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<div id="ui"><button onclick="toggle()">Toggle night</button></div>
<script>
var c = document.getElementById('c');
var g = c.getContext('2d');
var night = false;
var trees = [];
c.width = window.innerWidth;
c.height = window.innerHeight;
for (var i = 0; i < 40; i++) { trees.push({ x: Math.random() * 2 - 1, h: 0.4 + Math.random() * 0.6 }); }
console.log('trees', trees.length);
function toggle() { night = !night; console.log('night', night); }
function draw() {
  g.fillStyle = night ? '#0b1026' : '#87ceeb';
  g.fillRect(0, 0, c.width, c.height);
  var cx = c.width / 2, cy = c.height * 0.55, r = Math.min(c.width, c.height) * 0.3;
  g.fillStyle = night ? '#28263a' : '#7a6858';
  g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx, cy + r * 1.3); g.lineTo(cx + r, cy); g.fill();
  g.fillStyle = night ? '#18342c' : '#5c9a3a';
  g.beginPath(); g.ellipse(cx, cy, r, r * 0.22, 0, 0, Math.PI * 2); g.fill();
  for (var i = 0; i < trees.length; i++) {
    g.fillStyle = night ? '#0e241e' : '#2e6b3a';
    g.beginPath(); g.moveTo(cx + trees[i].x * r * 0.85 - r * 0.03, cy); g.lineTo(cx + trees[i].x * r * 0.85, cy - r * 0.22 * trees[i].h); g.lineTo(cx + trees[i].x * r * 0.85 + r * 0.03, cy); g.fill();
  }
  // TODO: add the lake, the river and the waterfall
  requestAnimationFrame(draw);
}
draw();
drawBirds();
</script>
</body>
</html>`;

/** Marks a prompt as a request for one HTML file, as the island presets are. */
const ASKS_FOR_PAGE = /single self-contained HTML file/i;

/** The page a stand-in answers a coding task with; null for every other prompt. */
export function samplePage(prompt: string, variant: 'tidy' | 'rough'): string | null {
  if (!ASKS_FOR_PAGE.test(prompt)) return null;
  const page = variant === 'tidy' ? TIDY_PAGE : ROUGH_PAGE;
  return `\`\`\`html\n${page}\n\`\`\`\n`;
}

/** Marks a prompt as a HumanEval problem, as Model Duel asks one. */
const ASKS_FOR_PYTHON = /self-contained Python script/i;

interface Problem {
  prompt: string;
  entryPoint: string;
  solution: string;
}
/** HumanEval, as the controller holds it, read once when a stand-in first gets a problem. */
let problems: Problem[] | null = null;
function humanEval(): Problem[] {
  problems ??= JSON.parse(
    readFileSync(new URL('../../server/src/presets/humaneval.json', import.meta.url), 'utf8'),
  ) as Problem[];
  return problems;
}

/**
 * The answer a stand-in gives a HumanEval problem: the tidy one writes the reference solution, so
 * it passes every problem, and the rough one a function that answers None, which fails its tests.
 * Null for every other prompt.
 */
export function sampleCode(prompt: string, variant: 'tidy' | 'rough'): string | null {
  if (!ASKS_FOR_PYTHON.test(prompt)) return null;
  const problem = humanEval().find((p) => prompt.includes(p.prompt.trim()));
  if (!problem) return null;
  const code =
    variant === 'tidy'
      ? `${problem.prompt}${problem.solution}`
      : `def ${problem.entryPoint}(*args, **kwargs):\n    return None\n`;
  return `Here is the script:\n\n\`\`\`python\n${code.trimEnd()}\n\`\`\`\n`;
}

/** A text as stream tokens: each word with the white space before it, so the text arrives whole. */
export function textTokens(text: string): string[] {
  return text.match(/\s*\S+\s*$|\s*\S+|\s+$/g) ?? [];
}
