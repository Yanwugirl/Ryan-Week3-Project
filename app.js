'use strict';
// One Bird, Two Ways of Seeing — revised after feedback
// The flight now responds to two environmental variables (wind and rising air).
// "Show environment" only decides whether the viewer can see those causes.

const canvas = document.querySelector('#flight');
const ctx = canvas.getContext('2d');
const pauseButton = document.querySelector('#pause');
const contextButton = document.querySelector('#context');
const sampleInput = document.querySelector('#samples');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let mode = 'observe';         // observe | messenger | motion
let wind = 'calm';            // calm | headwind | tailwind | gusty
let thermal = false;          // rising air on or off
let environmentVisible = false;
let progress = 0;             // 0..1 through one crossing
let clock = 0;                // ms of animation time, for wind streaks
let lastFrame = null;
let paused = reducedMotion.matches;
let width = 0;
let height = 0;

// ---------- the environmental variables (illustrative values) ----------
// cycle: how long one crossing takes; beat: wingbeat rate compared with calm air
const WIND = {
  calm:     { cycle: 14000, beat: 1.0,  flow: 0 },
  headwind: { cycle: 20000, beat: 1.45, flow: 1 },    // air moves left to right, against the bird
  tailwind: { cycle: 10000, beat: 0.7,  flow: -1 },   // air moves right to left, with the bird
  gusty:    { cycle: 14000, beat: 1.1,  flow: 0.6 }
};

const THERMAL = { start: 0.34, end: 0.66, cx: 0.57, climb: 0.2, loops: 2 };

function resize() {
  const bounds = canvas.getBoundingClientRect();
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  width = bounds.width;
  height = bounds.height;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
new ResizeObserver(resize).observe(canvas);

// a repeatable "gust" signal made of a few sine waves
function gust(p) {
  return Math.sin(p * 47) * 0.55 + Math.sin(p * 91 + 1.3) * 0.3 + Math.sin(p * 173 + 0.7) * 0.15;
}

// where the bird is at a point in the crossing (normalised 0..1 coordinates)
function flightAt(p) {
  const w = WIND[wind];
  let x, y;
  let glide = false;

  if (!thermal) {
    x = 0.89 - 0.59 * p;
    y = 0.48 + 0.085 * Math.sin(p * 5.7);
  } else {
    const t = THERMAL;
    // wind pushes the whole thermal (and the circling bird) sideways
    const cx = t.cx + w.flow * 0.04;
    if (p < t.start) {
      const k = p / t.start;
      x = 0.89 - (0.89 - (cx + 0.06)) * k;
      y = 0.52 + 0.03 * Math.sin(k * 3);
    } else if (p < t.end) {
      const k = (p - t.start) / (t.end - t.start);
      const a = k * Math.PI * 2 * t.loops;
      x = cx + 0.06 * Math.cos(a);
      y = 0.52 + 0.025 * Math.sin(a) - t.climb * k;
      glide = true;
    } else {
      const k = (p - t.end) / (1 - t.end);
      x = (cx + 0.06) - ((cx + 0.06) - 0.27) * k;
      y = 0.52 - t.climb + 0.08 * k;            // a long, slow glide out of the thermal
      glide = k < 0.7;
    }
  }

  // gusts nudge the body a little; most of the shock goes into the wings
  if (wind === 'gusty') y += gust(p) * 0.012;

  // wingbeat: six beats per crossing in calm air, scaled by the wind
  const phase = p * Math.PI * 12 * (w.cycle / 14000) * w.beat;
  const amp = wind === 'gusty' ? 1 + gust(p * 1.7) * 0.6 : 1;
  return { x: x * width, y: y * height, phase, glide, amp };
}

function drawBird(state, opacity = 1) {
  const { x, y, phase, glide, amp } = state;
  const size = width < 600 ? 15 : 22;
  // gliding birds hold their wings still and slightly raised
  const wing = glide ? size * 0.18 : Math.sin(phase) * size * amp;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = '#252a29';
  ctx.fillStyle = '#252a29';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.48, size * 0.16, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-size * 0.43, -size * 0.08, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-size * 0.53, -size * 0.08);
  ctx.lineTo(-size * 0.76, -size * 0.01);
  ctx.lineTo(-size * 0.53, size * 0.03);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-size * 0.1, 0);
  ctx.quadraticCurveTo(size * 0.1, -wing * 0.55 - 4, size * 0.55, -wing - size * 0.25);
  ctx.quadraticCurveTo(size * 0.25, -wing * 0.24, size * 0.18, size * 0.05);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.08, -1);
  ctx.quadraticCurveTo(size * 0.4, -wing * 0.45, size * 0.92, -wing * 0.72 - size * 0.12);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size * 0.32, 0);
  ctx.lineTo(size * 0.95, size * 0.26);
  ctx.lineTo(size * 0.7, -size * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawObserver() {
  const x = width * 0.12;
  const y = height * 0.83;
  ctx.save();
  ctx.strokeStyle = '#454842';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y - 35, 7, 0, Math.PI * 2);
  ctx.moveTo(x, y - 28);
  ctx.lineTo(x - 3, y);
  ctx.lineTo(x - 13, y + 22);
  ctx.moveTo(x - 3, y);
  ctx.lineTo(x + 7, y + 22);
  ctx.moveTo(x, y - 22);
  ctx.lineTo(x + 13, y - 34);
  ctx.lineTo(x + 8, y - 40);
  ctx.stroke();
  ctx.fillStyle = '#454842';
  ctx.fillRect(x + 5, y - 43, 9, 4);
  ctx.restore();
  return { x: x + 12, y: y - 42 };
}

// ---------- environment: drawn only when "Show environment" is on ----------
function drawEnvironment() {
  const w = WIND[wind];
  ctx.save();
  const horizon = height * 0.88;

  // ground line
  ctx.strokeStyle = '#9b9c8966';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.bezierCurveTo(width * 0.23, height * 0.81, width * 0.5, height * 0.95, width, horizon - 7);
  ctx.stroke();

  // grass leans with the wind
  const g = wind === 'gusty' ? gust(clock / 9000) : 1;
  const lean = w.flow * 7 * g;
  ctx.strokeStyle = '#92978480';
  for (let i = 0; i < 16; i++) {
    const x = width * (0.43 + i * 0.032);
    const y = horizon + 2 + Math.sin(i * 0.6) * 5;
    const stem = 10 + (i % 4) * 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 2 + lean * 0.3, y - stem / 2, x + 3 + lean, y - stem);
    ctx.moveTo(x + lean * 0.3, y - stem * 0.4);
    ctx.lineTo(x - 6 + lean * 0.6, y - stem * 0.7);
    ctx.moveTo(x + 1 + lean * 0.4, y - stem * 0.65);
    ctx.lineTo(x + 8 + lean * 0.8, y - stem * 0.85);
    ctx.stroke();
  }

  // wind streaks move in the direction of the air
  if (wind !== 'calm') {
    ctx.strokeStyle = '#7f8f9a88';
    ctx.lineWidth = 1;
    const speed = wind === 'gusty' ? 0.12 + 0.12 * Math.max(0, gust(clock / 7000)) : 0.12;
    for (let i = 0; i < 9; i++) {
      const row = 0.18 + i * 0.075;
      const offset = ((clock * speed * w.flow / 1000) + i * 0.37) % 1;
      const x = ((offset + 1) % 1) * (width + 120) - 60;
      const y = height * row + Math.sin(i * 1.7) * 6;
      const len = 40 + (i % 3) * 18;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + len * 0.3, y - 4, x + len * 0.6, y + 4, x + len, y);
      ctx.stroke();
    }
  }

  // rising air: a soft column with small marks drifting upwards
  if (thermal) {
    const cx = width * (THERMAL.cx + w.flow * 0.04);
    ctx.strokeStyle = '#c08a4a55';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      for (let yy = horizon; yy > height * 0.12; yy -= 6) {
        const xx = cx + i * width * 0.035 + Math.sin(yy * 0.05 + clock / 600 + i) * 4;
        if (yy === horizon) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#c08a4a88';
    for (let i = 0; i < 10; i++) {
      const rise = ((clock / 6000 + i / 10) % 1);
      const yy = horizon - rise * (horizon - height * 0.12);
      const xx = cx + Math.sin(i * 2.1 + clock / 900) * width * 0.03;
      ctx.beginPath();
      ctx.arc(xx, yy, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ---------- text that follows the animation ----------
const lensText = {
  observe: { title: 'What do you see?', color: '#252a29' },
  messenger: { title: 'A messenger from the sky?', color: '#986523' },
  motion: { title: 'How do its wings move?', color: '#234f85' }
};

const SOURCES = {
  bou: '<a href="https://bou.org.uk/blog-eikenaar-wind-support-makes-migrants-restless/" target="_blank" rel="noopener">British Ornithologists’ Union, 2014</a>',
  jeb: '<a href="https://cob.silverchair.com/jeb/article/210/1/82/20271/Analyzing-the-effect-of-wind-on-flight-pitfalls" target="_blank" rel="noopener">Journal of Experimental Biology, 2007</a>',
  bristol: '<a href="https://www.bristol.ac.uk/news/2020/october/bio-inspired-flight.html" target="_blank" rel="noopener">University of Bristol, 2020</a>',
  elte: '<a href="https://ttk.elte.hu/en/content/secrets-of-cross-country-flight-how-birds-master-thermal-currents-for-long-distance-travel.t.8283" target="_blank" rel="noopener">Eötvös Loránd University, 2025</a>'
};

// what the animation does under each condition
const animationText = {
  calm: 'In still air the bird crosses in about 14 seconds with a steady wingbeat.',
  headwind: 'Against the wind, the crossing slows from about 14 to 20 seconds and the wings beat about one and a half times as often.',
  tailwind: 'With the wind behind it, the crossing shortens to about 10 seconds and the wings beat less often.',
  gusty: 'Sudden gusts jolt the wings, while the body and head stay almost level.',
  thermal: 'Midway, the bird stops flapping, circles upwards in rising air and then glides out higher.'
};

// what studies of real birds report
const researchText = {
  calm: 'Even in still air, a flight path records where a bird went, not why it went there.',
  headwind: 'Headwinds slow migrating birds down (' + SOURCES.bou + '). Flight theory predicts that birds should fly faster through the air in a headwind and slower in a tailwind, although this is harder to measure than it looks (' + SOURCES.jeb + ').',
  tailwind: 'Many migrating birds prefer to set off with a tailwind rather than a headwind or strong crosswind (' + SOURCES.bou + ').',
  gusty: 'In flight tests, a barn owl’s wings absorbed sudden gusts like a suspension system, keeping its head and torso steady (' + SOURCES.bristol + ').',
  thermal: 'Soaring birds such as storks, eagles and vultures gain height in rising warm air and then glide, covering distance with little flapping (' + SOURCES.elte + ').'
};

function lensReading() {
  const changed = wind !== 'calm' || thermal;
  if (mode === 'observe') {
    if (!changed) return 'Start with the movement itself. What makes you want to explain it?';
    if (!environmentVisible) return 'Something is shaping this flight, but nothing on screen shows what. Turn on <em>Show environment</em> and compare.';
    return 'The air is now drawn in. It offers a reason for what the bird is doing. Is it the only possible reason?';
  }
  if (mode === 'messenger') {
    const signs = {
      calm: 'Read as a sign, any turn or pause can seem to carry a message.',
      headwind: 'Read as a sign, a slow and effortful crossing could look like reluctance.',
      tailwind: 'Read as a sign, a swift and easy passage could look favourable.',
      gusty: 'Read as a sign, sudden jolts could look like hesitation.'
    };
    let text = signs[wind];
    if (thermal) text += ' A spiral climbing towards the sky could look like an answer from above.';
    return text + ' This lens attends to the bird’s meaning, not to the air that moves it.';
  }
  // motion
  const records = {
    calm: 'Compare the recorded poses. Knowing where the bird moved does not establish why it moved.',
    headwind: 'The recorded positions bunch together: in the same time steps the bird covers less ground, and the record ends before the crossing does. It measures the slowdown precisely, but the cause lies outside it.',
    tailwind: 'The recorded positions spread apart: more ground in the same time, so fewer positions are needed to cross the frame.',
    gusty: 'The positions hardly change, yet the wing poses vary. The record shows a steady body and wings taking the shocks.'
  };
  let text = records[wind];
  if (thermal) text += ' Inside the loop, several positions pile up. Read as data alone, the bird seems to stall; seen with the air, it is climbing.';
  return text;
}

function updateText() {
  const t = lensText[mode];
  document.querySelector('#q').textContent = t.title;
  document.querySelector('.question').style.color = t.color;
  document.querySelector('#sample-control').hidden = mode !== 'motion';

  const anim = [animationText[wind]];
  const research = [researchText[wind]];
  if (thermal) {
    anim.push(animationText.thermal);
    research.push(researchText.thermal);
  }
  if (!environmentVisible && (wind !== 'calm' || thermal)) {
    anim.push('The environment is hidden, so the cause is not drawn.');
  }
  document.querySelector('#note-animation').textContent = anim.join(' ');
  document.querySelector('#note-research').innerHTML = research.join(' ');
  document.querySelector('#mode-note').innerHTML = lensReading();
}

// ---------- controls ----------
function pressGroup(selector, button) {
  document.querySelectorAll(selector).forEach(item => item.setAttribute('aria-pressed', String(item === button)));
}

document.querySelectorAll('[data-mode]').forEach(button => {
  button.addEventListener('click', () => {
    mode = button.dataset.mode;
    pressGroup('[data-mode]', button);
    updateText();
  });
});

document.querySelectorAll('[data-wind]').forEach(button => {
  button.addEventListener('click', () => {
    // keep the bird at the same place in its crossing when the wind changes
    wind = button.dataset.wind;
    pressGroup('[data-wind]', button);
    updateText();
  });
});

document.querySelectorAll('[data-thermal]').forEach(button => {
  button.addEventListener('click', () => {
    thermal = button.dataset.thermal === 'on';
    pressGroup('[data-thermal]', button);
    updateText();
  });
});

contextButton.addEventListener('click', () => {
  environmentVisible = !environmentVisible;
  contextButton.setAttribute('aria-pressed', String(environmentVisible));
  contextButton.textContent = environmentVisible ? 'Hide environment' : 'Show environment';
  updateText();
});

function updatePauseLabel() {
  pauseButton.textContent = paused ? 'Play' : 'Pause';
  pauseButton.setAttribute('aria-label', paused ? 'Play the flight animation' : 'Pause the flight animation');
}
updatePauseLabel();
pauseButton.addEventListener('click', () => { paused = !paused; updatePauseLabel(); });
document.querySelector('#reset').addEventListener('click', () => { progress = 0; });
sampleInput.addEventListener('input', () => { document.querySelector('#count').value = sampleInput.value; });
reducedMotion.addEventListener('change', event => { if (event.matches) { paused = true; updatePauseLabel(); } });
document.addEventListener('visibilitychange', () => { lastFrame = null; });

// ---------- drawing ----------
// equal-time samples: the clock ticks at the same rate as in calm air,
// so in a headwind the same ticks cover less ground, and in a tailwind more
function drawMotionRecord() {
  const count = Number(sampleInput.value);
  const tick = WIND.calm.cycle / (count - 1);   // ms between recorded positions
  ctx.save();
  ctx.strokeStyle = '#234f8566';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 6]);
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const s = flightAt(i / 120);
    if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < count; i++) {
    const p = (i * tick) / WIND[wind].cycle;
    if (p > 1.0001) break;                       // the bird has already left the frame
    const s = flightAt(Math.min(p, 1));
    drawBird(s, 0.2);
    ctx.fillStyle = '#234f85';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '10px monospace';
    ctx.fillText(String(i + 1).padStart(2, '0'), s.x - 5, s.y + 36);
  }
  ctx.restore();
}

function frame(timestamp) {
  if (lastFrame !== null && !paused) {
    const dt = Math.min(timestamp - lastFrame, 80);
    progress = (progress + dt / WIND[wind].cycle) % 1;
    clock += dt;
  }
  lastFrame = timestamp;
  ctx.clearRect(0, 0, width, height);
  if (environmentVisible) drawEnvironment();
  const eye = drawObserver();
  const state = flightAt(progress);
  if (mode === 'messenger') {
    ctx.save();
    ctx.strokeStyle = '#98652377';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(eye.x, eye.y);
    ctx.lineTo(state.x, state.y);
    ctx.stroke();
    ctx.strokeStyle = '#98652355';
    ctx.beginPath();
    ctx.arc(state.x, state.y, 35, Math.PI * 1.08, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();
  }
  if (mode === 'motion') drawMotionRecord();
  drawBird(state);
  window.requestAnimationFrame(frame);
}

resize();
updateText();
window.requestAnimationFrame(frame);
