// Bootstrap, camera, input, and the turn loop.

import { Engine, SAVE_KEY } from './engine.js';
import { cultivarName } from './names.js';
import { journeyText } from './journey.js';
import { seedFrom, SeedQueue } from './lineage.js';
import { PlantStore } from './store.js';
import { Gallery } from './gallery.js';
import { LookChooser } from './chooser.js';
import { support } from './gl/glutil.js';
import { UI } from './ui.js';
import { clamp, lerp } from './rng.js';
import { PLACES } from './gl/scene.js';
import { LOOKS, LOOK_BY_ID, wordsOf } from './looks.js';
import { OPEN_SPAN } from './bloom.js';

const GROW_MS = 1600;
// and after the stem has stopped, how long the last flower takes to open
const OPEN_MS = 1100;
const GROWTH_LINE = 0.30;   // where down the screen the newest growth sits
const AWAY_THRESHOLD = 260; // how far you can drift before "now" is offered

// `?sandbox` runs a throwaway game that never touches localStorage. selftest.html
// loads the real page this way so its checks cannot clobber a game in progress.
const SANDBOX = new URLSearchParams(location.search).has('sandbox');

// `?reset` throws the saved game away before anything reads it.
//
// There was no way out of a wedged save at all: if a restored game could not be
// carried on, the page came up showing it and there was nothing on screen that
// would start another. Whatever put it in that state, the person looking at it
// needs a door.
if (new URLSearchParams(location.search).has('reset')) {
  try {
    localStorage.removeItem('flower.save.v1');
  } catch { /* blocked; the fresh game below still runs */ }
}

const canvas = document.getElementById('stage');

// Which renderer draws the plant: the 3D one (v3, printed from real geometry),
// or, where the page asks for it, the flat one (v4, the same pictures drawn in
// two dimensions on a plain canvas, with no WebGL at all). The rest of the game
// is the same game either way. Fetched now, so it arrives while the first
// question goes up.
//
// That is what a plant is grown in. When its life is over the player chooses,
// once, how it is remembered (chooser.js), and each renderer is fetched the
// first time a look needs it and kept, on a canvas of its own: a canvas that
// has given out a WebGL context can never give a 2D one, or the reverse.
// (v4's page asked for Flat, which is now Illustrated: every page opens on that)
const PAGE_LOOK = 'print';
const QUERY = new URLSearchParams(location.search);
function firstLook() {
  // ?look=riso opens on one, for looking at it; ?style=real is the older way of
  // asking for 3D. Nothing a player does changes which look a game is played in.
  const asked = QUERY.get('look') || (QUERY.get('style') === 'real' ? '3d' : null);
  return asked && LOOK_BY_ID[asked] ? asked : PAGE_LOOK;
}
const HOME_LOOK = firstLook();
let look = LOOK_BY_ID[HOME_LOOK];
const load = {
  gl: () => import('./gl/renderer3d.js'),
  v1: () => import('../versions/v1/src/gl/renderer3d.js'),
  made: () => import('./flat/crafted.js'),
  yarn: () => import('./yarn/fabric.js'),
  riso: () => import('./riso/press.js'),
  clay: () => import('./clay/clay.js'),
  collage: () => import('./collage/collage.js'),
  gradient: () => import('./gradient/gradient.js'),
  pixel: () => import('./pixel/pixel.js'),
  iron: () => import('./iron/iron.js'),
  pencil: () => import('./pencil/pencil.js'),
  oil: () => import('./oil/oil.js'),
};
const modules = {};
const fetchRenderer = (kind) => (modules[kind] ||= load[kind]());
// (if it cannot be had, boot() says so on the page; the console need not first)
fetchRenderer(look.renderer).catch(() => {});
const stages = {};       // one canvas per renderer
const renderers = {};
const FLAT_NOW = () => look.renderer === 'made';

/**
 * Say so when the renderer cannot start.
 *
 * This used to be a bare `new Renderer3D(canvas)` at the top of the module, so
 * anything it threw — no WebGL 2, a missing float extension, a shader the
 * driver would not take — killed the whole module before a single line of the
 * game ran, and the page simply stayed blank. A blank page tells nobody
 * anything, least of all the person it happened to.
 */
function reportFailure(err) {
  // the flat renderer has no WebGL to report on, and asking would open some
  const s = FLAT_NOW() ? { renderer: 'Canvas 2D' } : support();
  const detail = [
    err && err.message ? err.message : String(err),
    err && err.stack ? err.stack : '',
    '',
    ...Object.entries(s).map(([k, v]) => `${k}: ${v}`),
    `userAgent: ${navigator.userAgent}`,
  ].join('\n');

  const panel = document.createElement('div');
  panel.setAttribute('role', 'alert');
  panel.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;padding:32px;'
    + 'background:#0b0b0e;color:#f2ece0;font:15px/1.6 ui-sans-serif,system-ui,sans-serif;z-index:99';
  const inner = document.createElement('div');
  inner.style.cssText = 'max-width:60ch';
  const h = document.createElement('h1');
  h.textContent = 'This machine cannot run the renderer';
  h.style.cssText = 'font:400 24px/1.3 Georgia,serif;margin:0 0 12px';
  const p = document.createElement('p');
  p.textContent = FLAT_NOW()
    ? 'The flat renderer stopped with the error below.'
    : s.webgl2
      ? 'The browser has WebGL 2 but is missing something the renderer needs.'
      : 'The browser could not open WebGL 2. That is usually hardware acceleration '
        + 'being switched off in the browser settings, or a very old browser.';
  p.style.cssText = 'color:rgba(242,236,224,0.75);margin:0 0 16px';
  const pre = document.createElement('pre');
  pre.textContent = detail;
  pre.style.cssText = 'white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace;'
    + 'background:rgba(255,255,255,0.06);padding:14px;border-radius:8px;'
    + 'color:rgba(242,236,224,0.72);max-height:44vh;overflow:auto';
  inner.append(h, p, pre);
  panel.append(inner);
  document.body.append(panel);
  console.error('[flower] renderer failed to start', err, s);
}

let renderer;

let engine = null;
let mode = 'asking';        // asking | growing | ending | reflection | choosing | specimen | looking
let growing = null;         // { step, start }
let selected = null;
let lastNote = null;

const cam = { x: 0, y: 0, zoom: 1, tx: 0, ty: 0, tz: 1, free: false };

// Seeds from plants nobody finished, and the gallery of the ones somebody did.
// Both live in this browser, on this machine.
const seeds = new SeedQueue(SANDBOX ? null : safeStorage());
const plants = new PlantStore(!SANDBOX);
function safeStorage() { try { return window.localStorage; } catch { return null; } }

const ui = new UI({
  onAnswer: handleAnswer,
  onFinish: () => { engine.finish('voluntary'); enterEnding(); },
  onReturnToNow: () => { cam.free = false; ui.setReturnVisible(false); aimCamera(1.4); },
  onRestart: () => passOn(),
  leavesSeed: () => !!seedFrom(engine),
  onEndingContinue: () => {
    mode = 'reflection';
    ui.showReflection(cultivarName(engine).text, journeyText(engine));
  },
  onSeal: () => startChoosing(),
  onGallery: () => gallery.open(engine.sealedId),
  onLookAtIt: () => {
    mode = 'looking';
    ui.hideSpecimen(true);
    fitWholePlant();
  },
  onBackToCard: () => {
    mode = 'specimen';
    ui.hideInspector();
    ui.el.specBack.hidden = true;
    ui.showSpecimen(engine, engine.stats(), look.name);
    cam.tz = 1;
  },
  onNewPlant: () => startFresh(),
});

const chooser = new LookChooser(LOOKS, {
  onTry: async (next) => {
    try {
      await useLook(next.id);
    } catch (err) {
      console.error('[flower] look could not start', err);
      ui.showNote(`${next.name} cannot be drawn on this machine.`);
    }
    return look;
  },
  onKeep: () => seal(),
});

const gallery = new Gallery(plants, { curate: QUERY.has('curate') });
const galleryChip = document.createElement('button');
galleryChip.id = 'gallery-open';
galleryChip.className = 'chip';
galleryChip.type = 'button';
galleryChip.textContent = 'gallery';
galleryChip.addEventListener('click', () => gallery.open());
document.getElementById('overlay').prepend(galleryChip);

// ------------------------------------------------------------------- turns --

function handleAnswer(response) {
  if (mode !== 'asking') return;
  ui.hidePrompt();
  ui.setFinishVisible(false);
  ui.hideInspector();
  selected = null;

  const result = engine.answer(response);
  if (!result) return;

  lastNote = result.note;
  growing = { step: result.section.step, start: performance.now() };
  mode = 'growing';
  cam.free = false;
  ui.setReturnVisible(false);
  // one move for the whole answer: to where the plant will be when it has grown,
  // there before it has (see aimCamera)
  aimCamera(((renderer?.growMs || GROW_MS) / 1000) * 0.8);
  save();
}

function finishGrowing() {
  growing = null;
  if (lastNote) { ui.showNote(lastNote); lastNote = null; }
  if (engine.finished) { enterEnding(); return; }
  mode = 'asking';
  askNext();
  // the new prompt may take more of the screen than the last: move only if
  // the plant would be under it or far from where it should sit
  if (!cam.free) aimCamera(1.4, true);
}

function enterEnding() {
  mode = 'ending';
  ui.showEnding(engine);
}

/** Put the question up: with where the seed came from, until the first is answered. */
function askNext() {
  ui.showPrompt(engine.prompt, engine.history.length ? null : engine.inheritance?.name);
  ui.setFinishVisible(engine.canFinish());
}

/** The words are in; what is left is how it is remembered. */
function startChoosing() {
  mode = 'choosing';
  ui.hideReflection();
  ui.setRestartVisible(false);
  galleryChip.hidden = true;
  chooser.show(look);
  fitWholePlant(chooser.top);
}

/**
 * Seal the plant: its name and words, the player's or its own, its picture in
 * the look that was chosen, and a place in the gallery. Safe to call from any
 * point after the life has ended, which is what happens when somebody walks
 * away from the last screens.
 */
let sealing = false;
async function seal() {
  if (sealing || !engine.finished) return;
  sealing = true;
  try {
    const sealed = engine;
    const { name, words: said } = ui.typed;
    sealed.archive = { name: name || cultivarName(sealed).text, reflection: said || journeyText(sealed) };
    const stats = sealed.stats();
    let picture = null;
    try { picture = await takePicture(); } catch (err) { console.warn('[flower] no picture of this one', err); }
    sealed.sealedId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      await plants.put({
        id: sealed.sealedId,
        at: Date.now(),
        name: sealed.archive.name,
        words: sealed.archive.reflection,
        look: look.id,
        lookName: look.name,
        line: sealed.inheritance?.line || [],
        stats,
        game: JSON.parse(JSON.stringify(sealed)),
        picture,
      });
    } catch (err) {
      console.error('[flower] this plant could not be kept', err);
      ui.showNote('This one could not be kept. It is in the gallery only until the page is closed.');
    }
    clearSave();
    chooser.hide();
    mode = 'specimen';
    ui.showSpecimen(sealed, stats, look.name);
  } finally {
    sealing = false;
  }
}

/** The whole plant as the screen has it, cut to a portrait where the screen is wide. */
const PICTURE_H = 1100;
async function takePicture() {
  if (!renderer) return null;
  fitWholePlant();
  cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tz;
  const img = new Image();
  img.src = await window.flower.capture();
  await img.decode();
  const w = Math.min(img.width, Math.round(img.height * 0.8));
  // (a look drawn at few pixels is enlarged by whole ones, so it stays crisp)
  const k = img.height > PICTURE_H ? PICTURE_H / img.height : Math.max(1, Math.floor(PICTURE_H / img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = k < 1;
  g.drawImage(img, (img.width - w) / 2, 0, w, img.height, 0, 0, c.width, c.height);
  return new Promise((resolve) => { c.toBlob(resolve, 'image/webp', 0.88); });
}

/** This player is done with a plant that is not: it leaves a seed, and the next one begins. */
function passOn() {
  // a plant nobody answered for has nothing to add: whoever comes next gets the
  // same seed it was given, not the one after it
  const untouched = !engine.finished && !engine.history.length ? engine.inheritance : null;
  seeds.leave(seedFrom(engine));
  startFresh(untouched || seeds.take());
}

function startFresh(from = seeds.take()) {
  clearSave();
  ui.reset();
  chooser.hide();
  ui.setRestartVisible(true);
  galleryChip.hidden = false;
  engine = new Engine(String(Date.now()) + ':' + Math.floor(Math.random() * 1e9));
  engine.start(from);
  // (the renderer arrives a moment after the page: a restart before then has nothing to clear)
  renderer?.invalidate();
  growing = null;
  selected = null;
  lastNote = null;
  cam.free = false;
  cam.zoom = cam.tz = 1;
  snapCameraToNow(true);
  ui.setFinishVisible(false);
  if (engine.inheritance && renderer) {
    // what the seed brings grows first, in front of them, before anything is asked
    mode = 'growing';
    growing = { step: engine.plant.sections.at(-1).step, start: performance.now() };
  } else {
    mode = 'asking';
    askNext();
  }
  save();
  // the last one may have been left in the look it is remembered in
  if (look.id !== HOME_LOOK) {
    useLook(HOME_LOOK).then(() => { if (growing && !engine.history.length) growing.start = performance.now(); }, reportFailure);
  }
}

// ------------------------------------------------------------------ camera --

function nowTarget() {
  // Frame the last few sections, not just the newest tip.
  //
  // Aiming at the top of the newest section alone put the camera on a bare run
  // of stem whenever that section happened to fall between blooms, and the
  // player got a screen of empty backdrop. Taking in the recent growth as a
  // whole keeps something worth looking at in shot.
  const secs = engine.plant.sections;
  const recent = secs.slice(Math.max(0, secs.length - 3));
  let minY = Infinity;
  let maxY = -Infinity;
  let sx = 0;
  let sy = 0;
  let sw = 0;
  for (const s of recent) {
    minY = Math.min(minY, s.bounds.minY);
    maxY = Math.max(maxY, s.bounds.maxY);
    for (const seg of s.segments) {
      for (const p of seg.points) { sx += p.x * p.w; sy += p.y * p.w; sw += p.w; }
    }
  }
  const cx = sw ? sx / sw : 0;
  const cy = sw ? sy / sw : 0;

  // Aim at the middle of what grew, not at the top of it.
  //
  // Leaning most of the way towards the highest point works while a plant grows
  // one way, and comes apart the moment it grows two: a plant with one tip
  // climbing and another heading down has a centre of mass in between, and a
  // camera chasing the top of it loses the bottom off the screen — then swings
  // back the next turn when the lower tip moves further. It follows the middle
  // of the block now, with only a slight lean upwards.
  const span = Math.max(1, maxY - minY);
  const middle = (minY + maxY) / 2;
  const aim = middle + span * 0.12;

  // Sit that block in whatever space the prompt panel has left. A two-choice
  // prompt and an action prompt differ by a couple of hundred pixels.
  const free = ui.panelTop ?? renderer.h * 0.72;
  const usable = clamp(free / renderer.h, 0.35, 0.95);
  // and pull back if that block will not fit in the space the panel leaves
  const room = (ui.panelTop ?? renderer.h * 0.72) * 0.82;
  const need = span * cam.tz;
  if (need > room) cam.tz = clamp(room / span, 0.12, 1);

  const spanPx = span * cam.zoom;
  // if the recent block is short, keep headroom above it; if it is tall, centre it
  const line = clamp(usable * 0.5 - (spanPx / renderer.h) * 0.18, 0.16, GROWTH_LINE);

  const y = renderer.camYToPlaceAt(aim, line, cam.tz);
  const x = renderer.camXToCentre(cx);

  return { x, y };
}

function snapCameraToNow(instant) {
  if (!renderer) return;
  const t = nowTarget();
  cam.tx = t.x;
  cam.ty = t.y;
  if (instant) { cam.x = t.x; cam.y = t.y; cam.zoom = cam.tz; cam.glide = null; }
}

/**
 * Move the camera to frame the plant as it is now, in one glide of `seconds`.
 *
 * It used to chase a target recomputed every frame, and the target moved:
 * it leaned towards the growing tip and relaxed back when the growth was
 * done, then moved again when the next prompt took a different share of the
 * screen. An answer meant two or three moves, the last of them back the way
 * the first had come. Now the target is set once, when the answer is given,
 * from the whole of the section that will grow (it is all known at once),
 * and the camera eases to it: gathering speed, carrying it, settling. With
 * `onlyIfNeeded`, a small difference is let be: no move for a few pixels.
 */
function aimCamera(seconds, onlyIfNeeded = false) {
  if (!renderer) return;
  // A look that cuts makes every move a new picture (knitting re-knits the
  // plant in new stitches, and it reads as a plant changing shape), so it moves
  // only when it has to: when the newest growth is cut off by the panel or the
  // edge of the screen.
  if (onlyIfNeeded && renderer.cameraCuts && recentInView()) return;
  const z0 = cam.tz;
  const t = nowTarget();
  if (onlyIfNeeded) {
    const dy = Math.abs(t.y - cam.ty) * cam.tz;
    const dx = Math.abs(t.x - cam.tx) * cam.tz;
    if (dy < renderer.h * 0.12 && dx < renderer.w * 0.18 && Math.abs(cam.tz - z0) < 0.04) { cam.tz = z0; return; }
  }
  // (a glide begun while another is on its way starts at that one's speed)
  const v = cam.glide ? glideAt(cam.glide, performance.now()).v : [0, 0, 0];
  cam.tx = t.x;
  cam.ty = t.y;
  // (a look that cannot glide, knitting, cuts: it makes the new view itself)
  if (renderer.cameraCuts) { cam.x = t.x; cam.y = t.y; cam.zoom = cam.tz; cam.glide = null; return; }
  cam.glide = {
    t0: performance.now(), d: seconds * 1000,
    from: [cam.x, cam.y, cam.zoom], v, to: [cam.tx, cam.ty, cam.tz],
  };
}

/** Is the newest growth (the last few sections) all on screen and clear of the prompt panel? */
function recentInView() {
  const secs = engine.plant.sections;
  const recent = secs.slice(Math.max(0, secs.length - 3));
  if (!recent.length) return true;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const sc of recent) {
    x0 = Math.min(x0, sc.bounds.minX); x1 = Math.max(x1, sc.bounds.maxX);
    y0 = Math.min(y0, sc.bounds.minY); y1 = Math.max(y1, sc.bounds.maxY);
  }
  const at = { x: cam.tx, y: cam.ty, zoom: cam.tz };
  const a = renderer.project(at, x0, y1);
  const b = renderer.project(at, x1, y0);
  const floor = (ui.panelTop ?? renderer.h * 0.72) - 8;
  return a.y >= 8 && b.y <= floor && a.x >= 8 && b.x <= renderer.w - 8;
}

/** Where a glide is at `now`, and how fast it is going (per millisecond): a cubic with no corner at either end. */
function glideAt(g, now) {
  const s = clamp((now - g.t0) / g.d, 0, 1);
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2;
  const d00 = 6 * s2 - 6 * s, d10 = 3 * s2 - 4 * s + 1, d01 = -6 * s2 + 6 * s;
  const p = [], v = [];
  for (let i = 0; i < 3; i++) {
    p.push(h00 * g.from[i] + h10 * g.d * g.v[i] + h01 * g.to[i]);
    v.push(s >= 1 ? 0 : (d00 * g.from[i] + d10 * g.d * g.v[i] + d01 * g.to[i]) / g.d);
  }
  return { p, v, done: s >= 1 };
}

/** The whole plant on the screen, or on what is left of it above `floor` pixels. */
function fitWholePlant(floor = null) {
  if (!renderer) return;
  const room = floor ?? renderer.h;
  const b = engine.plant.bounds;
  const pad = 90;
  const zx = renderer.w / Math.max(120, (b.maxX - b.minX) + pad * 2);
  const zy = room / Math.max(120, (b.maxY - b.minY) + pad * 2);
  cam.tz = clamp(Math.min(zx, zy), 0.05, 1.2);
  cam.tx = renderer.camXToCentre((b.minX + b.maxX) / 2);
  const middle = (b.minY + b.maxY) / 2;
  cam.ty = floor === null ? renderer.camYToCentre(middle, cam.tz)
    : renderer.camYToPlaceAt(middle, room / 2 / renderer.h, cam.tz);
  cam.free = true;
}

function updateCamera(dt) {
  if (cam.free) {
    // in the player's hand: it goes where it is put, at once
    cam.glide = null;
    const k = 1 - Math.pow(0.0025, dt / 1000);
    cam.x = lerp(cam.x, cam.tx, k);
    cam.y = lerp(cam.y, cam.ty, k);
    cam.zoom = lerp(cam.zoom, cam.tz, k);
    return;
  }
  // following the plant: along the glide set by the last aim, and then still
  if (cam.glide) {
    const g = glideAt(cam.glide, performance.now());
    [cam.x, cam.y, cam.zoom] = g.p;
    if (g.done) cam.glide = null;
  }
  // (A zoom used to invalidate the renderer every frame it was moving, which
  // rebuilt the whole plant and the whole world — a fifth of a second each —
  // for every frame of every zoom. The world rebuilds itself when the view has
  // changed enough to need it.)
}

// ------------------------------------------------------------------- input --

let drag = null;

for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown']) {
  window.addEventListener(type, () => { lastTouch = performance.now(); }, { passive: true });
}
// Both stages take the same hand, so these listen from the document and ask
// whether it was a stage that was touched.
const onStage = (e) => e.target === canvas || e.target?.classList?.contains('stage');
const setDragging = (on) => { for (const c of Object.values(stages)) c.classList.toggle('dragging', on); };
document.addEventListener('pointerdown', (e) => {
  if (!onStage(e)) return;
  e.target.setPointerCapture?.(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, moved: 0, startY: cam.ty, startX: cam.tx };
});

document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
  if (drag.moved > 4) {
    setDragging(true);
    cam.free = true;
    cam.ty = drag.startY + dy / cam.zoom;
    cam.tx = drag.startX - dx / cam.zoom;
    clampCamera();
    updateReturnChip();
  }
});

const endDrag = (e) => {
  if (!drag) return;
  setDragging(false);
  if (drag.moved <= 4) inspectAt(e.clientX, e.clientY);
  drag = null;
};
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', () => { drag = null; setDragging(false); });

document.addEventListener('wheel', (e) => {
  if (!onStage(e)) return;
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    cam.tz = clamp(cam.tz * Math.exp(-e.deltaY * 0.0016), 0.08, 1.8);
    cam.free = true;
  } else {
    cam.free = true;
    cam.ty -= e.deltaY / cam.zoom;
    clampCamera();
  }
  updateReturnChip();
}, { passive: false });

function clampCamera() {
  const b = engine.plant.bounds;
  cam.ty = clamp(cam.ty, b.minY - 220, b.maxY + 700);
  cam.tx = clamp(cam.tx, b.minX - 500, b.maxX + 500);
}

function updateReturnChip() {
  if (!renderer || mode === 'looking' || mode === 'choosing' || mode === 'specimen' || mode === 'reflection') return;
  const t = nowTarget();
  const away = Math.abs(cam.ty - t.y) > AWAY_THRESHOLD || Math.abs(cam.tz - 1) > 0.05;
  ui.setReturnVisible(cam.free && away);
}

function inspectAt(clientX, clientY) {
  if (!renderer) return;
  const r = canvas.getBoundingClientRect();
  const sx = clientX - r.left;
  const sy = clientY - r.top;
  let section = null;
  let best = 46 * 46;
  for (const s of engine.plant.sections) {
    if (!s.promptId) continue;
    const b = s.bounds;
    const p = renderer.project(cam, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    if (!p) continue;
    const d = (p.x - sx) ** 2 + (p.y - sy) ** 2;
    if (d < best) { best = d; section = s; }
  }
  if (!section) { selected = null; ui.hideInspector(); return; }
  selected = section.step;
  ui.showInspector(section, sx, sy, { w: renderer.w, h: renderer.h });
}

window.addEventListener('keydown', (e) => {
  if (gallery.isOpen) { if (e.key === 'Escape') gallery.back.click(); return; }
  if (e.key === 'Escape') { selected = null; ui.hideInspector(); return; }
  if (mode !== 'asking') return;
  const p = engine.prompt;
  if (!p || (p.type !== 'binary' && p.type !== 'quad')) return;
  const n = Number(e.key);
  if (Number.isInteger(n) && n >= 1 && n <= p.options.length) {
    ui.choiceButtons?.[n - 1]?.click();
  }
});

window.addEventListener('resize', () => {
  // The window can settle, or the user can move it, before the shaders have
  // finished compiling — and a listener that assumed a renderer was already
  // there threw on every one of those, which is a black screen for anyone
  // whose browser fires a resize during load.
  if (!renderer) return;
  renderer.resize();
  ui.measurePanel();
  if (mode === 'looking') fitWholePlant();
  else if (mode === 'choosing') fitWholePlant(chooser.top);
});

// ?era=42 pins one era open, for looking at it. The table itself lives in
// environment.js, so the field guide can show every manner the world has
// without importing the game to do it.
const ERA_PIN = new URLSearchParams(location.search).get('era');
// ?place=3 pins the world somewhere, the same way, for looking at it.
const PLACE_PIN = new URLSearchParams(location.search).get('place');
// The world stays itself. It used to drift through drawn eras on a clock —
// a riso print, a halftone, a blueprint — and a whole place turning magenta
// after a minute of looking at it reads as the game breaking, not as a mood.
// ?era= still pins one, for looking at them.
const era = () => (ERA_PIN !== null ? Number(ERA_PIN) || 0 : 0);

/** How far through its arrival the newest section is, 0 to 1. */
let progress = 1;

// -------------------------------------------------------------------- loop --

let last = performance.now();

/**
 * Is anything happening that needs every frame? Nothing growing, the camera at
 * rest, and no hand on the view: then only the birds and the grass are moving,
 * and they are just as alive at thirty frames a second as at sixty — while the
 * graphics card does half the work, and a laptop stays cool.
 */
let lastDrawn = 0;
let lastTouch = 0;
// ?busy keeps every frame coming, for measuring how fast a look can draw
const BUSY = QUERY.has('busy');
function idle(now) {
  return !BUSY && !growing && !drag && now - lastTouch > 800
    && Math.abs(cam.x - cam.tx) < 0.5 && Math.abs(cam.y - cam.ty) < 0.5 && Math.abs(cam.zoom - cam.tz) < 0.001;
}

function frame(now) {
  // A throw in here used to end the loop in silence: the canvas stopped being
  // painted, the UI carried on responding, and the game looked like it had gone
  // black rather than broken. Three separate faults hid behind that. Now the
  // first one says so, with a stack, and stops.
  try {
    const resting = idle(now);
    // resting frames come further apart on purpose; that is not the machine
    // being slow, and the renderer must not turn its resolution down for it
    if (renderer) renderer.fixedScale = resting;
    if (!resting || now - lastDrawn > 30) {
      draw(now);
      if (frames <= 3) mark(`f${frames}`);
      if (stats) stats.tick(now);
      lastDrawn = now;
    }
  } catch (err) {
    reportFailure(err);
    return;
  }
  requestAnimationFrame(frame);
}

// Where the time before the first frame went, for ?stats: a slow start on
// someone else's machine is only fixable once it is known which part was slow.
const SHOW_STATS = QUERY.has('stats');
const marks = [];
const mark = (what) => { if (SHOW_STATS) marks.push([what, Math.round(performance.now())]); };
const waits = { ms: 0, n: 0, worst: [] };
if (SHOW_STATS && typeof WebGL2RenderingContext !== 'undefined') {
  // Asking whether a shader compiled or a program linked is where the page
  // stands still while the driver works, so that is what gets timed. The
  // fragment shader's first words name which one it was.
  const P = WebGL2RenderingContext.prototype;
  const name = new WeakMap();
  const src = P.shaderSource;
  P.shaderSource = function (sh, text) {
    name.set(sh, text.replace(/#version[^\n]*\n|precision[^\n]*\n|\s+/g, ' ').trim().slice(0, 48));
    return src.call(this, sh, text);
  };
  const attach = P.attachShader;
  P.attachShader = function (p, sh) {
    if (this.getShaderParameter(sh, this.SHADER_TYPE) === this.FRAGMENT_SHADER) name.set(p, name.get(sh));
    return attach.call(this, p, sh);
  };
  const timed = (fn, what) => function (obj, pname) {
    const t = performance.now();
    const out = fn.call(this, obj, pname);
    const ms = performance.now() - t;
    if (pname === what) {
      waits.ms += ms; waits.n++;
      if (ms > 30) { waits.worst.push([Math.round(ms), name.get(obj) || '?']); waits.worst.sort((a, b) => b[0] - a[0]); waits.worst.length = Math.min(4, waits.worst.length); }
    }
    return out;
  };
  P.getProgramParameter = timed(P.getProgramParameter, P.LINK_STATUS);
  P.getShaderParameter = timed(P.getShaderParameter, P.COMPILE_STATUS);
}
if (SHOW_STATS && document.visibilityState === 'hidden') mark('page hidden');
document.addEventListener('visibilitychange', () => mark(document.visibilityState === 'hidden' ? 'hidden' : 'shown'));

// ?stats shows how long frames are taking, at what size, on what chip — so a
// machine can be measured by whoever is sitting at it.
const stats = SHOW_STATS ? (() => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;padding:6px 8px;border-radius:6px;'
    + 'font:12px/1.4 ui-monospace,monospace;color:#fff;background:rgba(0,0,0,0.55);pointer-events:none;white-space:pre';
  document.body.append(el);
  let prev = 0;
  let ms = 16;
  let shown = 0;
  return {
    tick(now) {
      if (prev) ms = ms * 0.9 + Math.min(250, now - prev) * 0.1;
      prev = now;
      if (now - shown < 500 || !renderer) return;
      shown = now;
      el.textContent = `${ms.toFixed(1)} ms  ${(1000 / ms).toFixed(0)} fps\n`
        + `${renderer.pw}×${renderer.ph}  scale ${(renderer.renderScale ?? 1).toFixed(2)}\n`
        + `${chipOf(renderer.gl || renderer.scene?.gl) || renderer.gpuName || ''}`.slice(0, 180)
        + `\nfirst frame ${firstFrameMs ?? '…'} ms`
        + `\n${marks.map(([w, t]) => `${w} ${t}`).join('  ')}`
        + `\nwaiting on shaders ${Math.round(waits.ms)} ms over ${waits.n}`
        + waits.worst.map(([ms, n]) => `\n  ${ms} ms  ${n}`).join('');
    },
  };
})() : null;

let frames = 0;
let firstFrameMs = null;   // since the page was opened, for ?stats

// A handle on what the loop is actually doing, for when the canvas is black and
// nothing has thrown. window.flower.frames says whether it is running at all;
// the rest says whether it is drawing into anything.
window.flower = {
  get frames() { return frames; },
  /** How the start went (marks only under ?stats), for bench.html. */
  get timing() { return { firstFrameMs, marks: marks.slice(), shaderMs: Math.round(waits.ms), shaders: waits.n }; },
  get target() { return renderer ? [renderer.pw, renderer.ph] : null; },
  get canvas() { const c = renderer?.canvas || canvas; return [c.width, c.height]; },
  get look() { return look.id; },
  setLook: (id) => useLook(id),
  /** Answer the prompt on the screen, as a tap would (for recordings and checks). */
  answer: (response) => handleAnswer(response),
  get cam() { return { x: cam.x, y: cam.y, zoom: cam.zoom, free: cam.free }; },
  get growing() { return growing ? progress : null; },
  get glError() {
    const gl = renderer && renderer.gl;
    return gl ? gl.getError() : 'no context';
  },
  get lost() {
    const gl = renderer && renderer.gl;
    return gl ? gl.isContextLost() : 'no context';
  },

  /**
   * One frame, as a PNG data URL.
   *
   * The canvas is not created with preserveDrawingBuffer — it costs a copy on
   * every frame to serve something almost nothing needs — so its contents are
   * gone by the time anything outside the loop could ask for them. Reading them
   * has to happen in the same callback that drew them, which is the one thing a
   * caller from outside cannot arrange for itself.
   */
  capture() {
    return new Promise((resolve, reject) => {
      requestAnimationFrame((t) => {
        try {
          renderer.stillKey = null;   // a frame that might be skipped as unchanged is not, here
          draw(t);
          // a 2D canvas keeps what it drew, and can say so itself
          if (renderer.capture) { renderer.capture().then(resolve, reject); return; }
          const gl = renderer.gl;
          const w = renderer.canvas.width;
          const h = renderer.canvas.height;
          const px = new Uint8Array(w * h * 4);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          // readPixels counts up from the bottom; a canvas counts down from the top
          const flipped = new Uint8ClampedArray(w * h * 4);
          for (let y = 0; y < h; y++) {
            flipped.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
          }
          const out = document.createElement('canvas');
          out.width = w;
          out.height = h;
          out.getContext('2d').putImageData(new ImageData(flipped, w, h), 0, 0);
          resolve(out.toDataURL('image/png'));
        } catch (err) {
          reject(err);
        }
      });
    });
  },
};

function draw(now) {
  if (!frames) firstFrameMs = Math.round(performance.now());
  frames++;
  const dt = Math.min(64, now - last);
  last = now;

  // How far the new growth has come has to be known before the camera is
  // moved, because the camera now follows it.
  progress = 1;
  let bloom = 1 + OPEN_SPAN;
  if (growing) {
    // (a look may take longer over it: a cut-out is laid down by hand)
    const growMs = renderer?.growMs || GROW_MS;
    const since = now - growing.start;
    progress = clamp(since / growMs, 0, 1);
    // ease out, so a section arrives rather than stops (or as the look eases it)
    progress = renderer?.growEase ? renderer.growEase(progress) : 1 - Math.pow(1 - progress, 2.2);
    // the heads' own clock: with the stem while it grows, then on for as long
    // as the last of them takes to open, after the stem has stopped (bloom.js)
    bloom = since < growMs ? progress
      : 1 + OPEN_SPAN * clamp((since - growMs) / (renderer?.openMs || OPEN_MS), 0, 1);
  }

  updateCamera(dt);

  if (growing && bloom >= 1 + OPEN_SPAN) finishGrowing();

  // The ground comes from the plant's own seed, and the night comes on as it
  // climbs — the same axis its history runs along.
  const top = engine.plant.bounds.maxY;
  renderer.setWorld(
    PLACE_PIN !== null ? Number(PLACE_PIN) || 0
      : Math.abs(Math.round((engine.plant.baseHue ?? 90) * 7.3)) % PLACES.length,
    clamp((top - 2600) / 5200, 0, 1),
    era(now),
  );
  if (look.id === 'ascii') renderer.setText?.(words());
  renderer.render(engine.plant, cam, now, engine.plant.sections,
    growing ? { step: growing.step, progress, bloom } : null);
}

// ------------------------------------------------------------------- store --

function save() {
  if (SANDBOX || !engine || engine.finished) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(engine.toJSON())); } catch { /* full or blocked */ }
}
function clearSave() {
  if (SANDBOX) return;
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}
function loadSaved() {
  if (SANDBOX) return null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const e = Engine.fromJSON(JSON.parse(raw));
    return e.plant?.sections?.length ? e : null;
  } catch {
    return null;
  }
}

// -------------------------------------------------------------------- init --

/**
 * Build the renderer after the page has had a chance to paint.
 *
 * Compiling the shaders takes most of a second even on a fast card — the post
 * program alone carries every idiom — and it holds the main thread the whole
 * time. Doing it during module evaluation meant the browser could not paint
 * anything at all until it finished, so the first thing anyone saw was a blank
 * window for as long as their driver took. There is nothing to be done about
 * the cost, but it does not have to be spent in silence: the page and its first
 * prompt come up straight away, and the plant arrives when the shaders are
 * ready.
 */
async function boot() {
  try {
    await useLook(look.id, true);
  } catch (err) {
    reportFailure(err);
    return;
  }
  canvas.classList.remove('warming');
  snapCameraToNow(true);
  requestAnimationFrame(frame);
  warnIfSoftware();
}

/** The chip a WebGL context is really drawn on, as the driver names it. */
function chipOf(gl) {
  if (!gl) return null;
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  } catch { return null; }
}

// A browser that has turned its graphics card off (hardware acceleration
// unticked, a driver it does not trust, a remote session) still hands out
// WebGL, drawn by the processor instead. Everything works and everything
// crawls: a few frames a second, minutes to load, and the look most likely
// blamed for it. Said once, plainly, so the machine is what gets looked at.
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;
function warnIfSoftware() {
  const gl = renderer?.gl || renderer?.scene?.gl;
  let chip = chipOf(gl);
  if (!chip) {
    // a Canvas 2D look has no context to ask: open one just long enough to
    const probe = document.createElement('canvas').getContext('webgl2');
    chip = chipOf(probe);
    probe?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  if (!chip || !SOFTWARE.test(chip)) return;
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:98;'
    + 'max-width:min(560px,92vw);padding:10px 14px;border-radius:8px;cursor:pointer;'
    + 'font:13px/1.5 ui-sans-serif,system-ui,sans-serif;color:#f2ece0;background:rgba(20,18,22,0.92)';
  el.textContent = 'Drawn without the graphics card, so everything will be slow. '
    + 'Turn on hardware acceleration in the browser settings and restart it.';
  el.title = chip;
  el.onclick = () => el.remove();
  document.body.append(el);
  console.warn('[flower] software rendering:', chip);
}

/** The words the ASCII look is set in, made again only when there are more. */
let wordsKey = null;
let wordsNow = '';
function words() {
  const key = engine.plant.sections.length + ':' + (engine.prompt?.id ?? '');
  if (key !== wordsKey) { wordsKey = key; wordsNow = wordsOf(engine); }
  return wordsNow;
}

/**
 * Let go of a look's renderer: every WebGL context it holds is lost on purpose,
 * its canvases emptied and taken off the page. Browsers keep only so many
 * contexts alive (Chrome, sixteen) and drop the oldest without asking past
 * that, and each look holds one or two, with the GPU memory that goes with
 * them; a tour of the looks used to keep every one. The renderer on the page's
 * own canvas is not let go: that canvas has a context of its kind for good.
 */
function releaseRenderer(kind) {
  const r = renderers[kind];
  if (!r || stages[kind] === canvas) return;
  for (const h of [r, r.scene, r.sketch, r.flat]) {
    try { h?.gl?.getExtension?.('WEBGL_lose_context')?.loseContext(); } catch { /* already gone */ }
  }
  for (const c of [r.hidden, r.sketch?.canvas, stages[kind]]) {
    if (!c) continue;
    c.width = 0;
    c.height = 0;
    c.remove?.();
  }
  delete renderers[kind];
  delete stages[kind];
}

/** Which kinds were shown last, newest first: the one before is kept, for going straight back. */
const recentKinds = [];

/** The canvas a renderer draws on: the page's own for the first, a twin for the other. */
function stageFor(kind) {
  if (stages[kind]) return stages[kind];
  let c = canvas;
  if (Object.keys(stages).length) {
    c = document.createElement('canvas');
    c.className = 'stage';
    c.style.display = 'none';
    canvas.after(c);
  }
  stages[kind] = c;
  return c;
}

/**
 * Draw the whole picture another way, from now on. The plant, the place and the
 * camera are untouched: only the hand changes. Throws if the look's renderer
 * cannot start on this machine, leaving the one that was showing in place.
 */
let switching = 0;
async function useLook(id, first = false) {
  const next = LOOK_BY_ID[id];
  if (!next || (!first && next === look)) return look;
  const turn = ++switching;
  const kind = next.renderer;
  if (first) mark('boot');
  const m = await fetchRenderer(kind);
  if (first) mark('code');
  if (turn !== switching) return look;       // another was asked for meanwhile
  if (!renderers[kind]) {
    const c = stageFor(kind);
    try {
      renderers[kind] = kind === 'made' ? new m.RendererCrafted(c, { mode: next.id })
          : kind === 'yarn' ? new m.RendererYarn(c)
            : kind === 'riso' ? new m.RendererRiso(c)
              : kind === 'clay' ? new m.RendererClay(c)
              : kind === 'collage' ? new m.RendererCollage(c)
              : kind === 'gradient' ? new m.RendererGradient(c)
              : kind === 'pixel' ? new m.RendererPixel(c)
              : kind === 'iron' ? new m.RendererIron(c)
              : kind === 'pencil' ? new m.RendererPencil(c)
              : kind === 'oil' ? new m.RendererOil(c)
            : new m.Renderer3D(c, { real: next.id === '3d' });
      if (first) mark('built');
    } catch (err) {
      // a canvas that failed to give a context is no use to a second try
      if (c !== canvas) { c.remove(); delete stages[kind]; }
      throw err;
    }
  }
  for (const [k, c] of Object.entries(stages)) c.style.display = k === kind ? '' : 'none';
  renderer = renderers[kind];
  // keep this one and the one before; let the rest go
  const at = recentKinds.indexOf(kind);
  if (at >= 0) recentKinds.splice(at, 1);
  recentKinds.unshift(kind);
  while (recentKinds.length > 2) releaseRenderer(recentKinds.pop());
  renderer.resize();
  renderer.setLook?.(next);
  renderer.invalidate();
  look = next;
  if (mode === 'choosing') fitWholePlant(chooser.top);
  else if (!first && !cam.free) snapCameraToNow(true);
  return look;
}

// The question first, then the plant.
//
// Restoring or starting a game costs a few milliseconds and needs no GPU at
// all, so it happens before the shaders are touched: the prompt is on screen
// almost immediately and the organism appears behind it once the driver is
// done. Ordering it the other way meant the page sat blank for the whole
// compile with nothing on it to read.
canvas.classList.add('warming');
startGame();

// Two frames if the page is being painted, a timer if it is not.
//
// requestAnimationFrame does not fire in a hidden or offscreen frame, so a
// page that nobody is looking at never got as far as building its renderer —
// it sat with the prompt up and no plant behind it, indefinitely. Waiting for
// a frame is an optimisation, not a requirement, and it needs a way out.
let booted = false;
const bootOnce = () => { if (!booted) { booted = true; boot(); } };
requestAnimationFrame(() => requestAnimationFrame(bootOnce));
setTimeout(bootOnce, 250);

function startGame() {
const restored = loadSaved();
if (restored) {
  engine = restored;
  if (!engine.prompt && !engine.finished) engine.nextPrompt();
  if (engine.finished) enterEnding();
  else askNext();
} else {
  engine = new Engine(String(Date.now()) + ':' + Math.floor(Math.random() * 1e9));
  engine.start(seeds.take());
  askNext();
  save();
}
}

// ?kiosk is for a machine in an exhibition: no version switch, and a plant that
// is left alone passes on. ?kiosk=5 waits five minutes; three unless it says.
//
// Somebody who walks away in the middle leaves a seed for whoever comes next.
// Somebody who walks away from the last screens has finished: the plant is
// sealed as it stands, under the name and words it would have had. Off a kiosk
// nothing passes on by itself: a tab left open is somebody's own plant.
const KIOSK = QUERY.has('kiosk') ? Math.max(0.2, Number(QUERY.get('kiosk')) || 3) * 60000 : 0;
const WARN = Math.min(20000, KIOSK / 3);
if (KIOSK) {
  let warned = false;
  try { navigator.storage?.persist?.(); } catch { /* it is only a request */ }
  setInterval(async () => {
    const still = performance.now() - lastTouch;
    if (still < KIOSK - WARN) { warned = false; return; }
    const playing = mode === 'asking' && engine.history.length > 0;
    if (still < KIOSK) {
      if (playing && !warned) ui.showNote('Still there? Soon this plant passes on to whoever comes next.');
      warned = true;
      return;
    }
    if (sealing || growing) return;
    lastTouch = performance.now();
    if (gallery.isOpen) gallery.close();
    if (playing) passOn();
    else if (mode === 'ending' || mode === 'reflection' || mode === 'choosing') { await seal(); startFresh(); }
    else if (mode === 'specimen' || mode === 'looking') startFresh();
  }, 1000);
}
