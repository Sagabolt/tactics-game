// Pasukan Rimba — game flow and input: screens, campaign progression,
// mouse + keyboard control, animation playback of logic events, enemy
// phase, autosave, and deterministic screenshot staging (?shot=...).

import { CLASSES, MAPS, UPGRADES, freshParty } from './data.js';
import {
  newBattle, nextActivation, endActivation, activeUnit, unitById, unitAt,
  reachable, pathTo, rangeFrom, targetsFrom, forecast, terrainAt,
  doMove, doAttack, doAbility, doDefend, mpLeft, dist, logLine, makeRng,
} from './logic.js';
import { planActivation, executePlan } from './ai.js';
import { draw, tileCenter, pixelToTile, W, H } from './render.js';
import { initAudio, toggleMute, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);

const view = {
  screen: 'title', state: null, time: 0, mouse: { x: -99, y: -99 },
  clickables: [], visual: new Map(), waypoints: new Map(), flash: new Map(),
  floats: [], particles: [], projectiles: [],
  hoverTile: null, cursor: { x: 5, y: 4 }, usingKeyboard: false,
  mode: 'normal', busy: false, help: false, muted: false,
  orderIds: [], doneIds: new Set(), banner: null,
  moveTiles: null, abilityTiles: null, attackable: [], pathPreview: null,
  forecast: null, terrainInfo: null, focusUnit: null, activePos: null,
  hint: '', hintTitle: '', upgradeChoices: [], upgradeSubtitle: '',
  campaignStats: { dealt: 0, taken: 0, kills: 0, heals: 0 },
};

let party = freshParty();
let mapIndex = 0;
let eventQueue = [];
let eventTimer = 0;
let afterEvents = null;
let lastRound = 1;
let reachCache = null;

function announce(msg) { if (statusEl) statusEl.textContent = msg; }

// ---------- campaign / battle setup ----------
function saveProgress() {
  try {
    localStorage.setItem('pasukan-rimba-save', JSON.stringify({ mapIndex, party }));
  } catch { /* private mode: play without saving */ }
}
function loadProgress() {
  try {
    const raw = localStorage.getItem('pasukan-rimba-save');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function startCampaign(fromSave) {
  if (fromSave) {
    const save = loadProgress();
    if (save) { mapIndex = save.mapIndex; party = save.party; }
  } else {
    mapIndex = 0;
    party = freshParty();
    view.campaignStats = { dealt: 0, taken: 0, kills: 0, heals: 0 };
  }
  startBattle();
}

function startBattle() {
  const state = newBattle(mapIndex, party, seed * 1000 + mapIndex * 77 + 13);
  view.state = state;
  view.screen = 'battle';
  view.visual.clear(); view.waypoints.clear();
  view.floats = []; view.particles = []; view.projectiles = [];
  view.doneIds = new Set();
  view.orderIds = [...state.queue];
  view.mode = 'normal';
  view.busy = false;
  lastRound = 1;
  for (const u of state.units) view.visual.set(u.id, tileCenter(u.x, u.y));
  logLine(state, state.map.intro);
  logLine(state, `🎯 Tujuan: ${state.map.objective}.`);
  view.banner = state.map.title;
  setTimeout(() => { if (view.banner === state.map.title) view.banner = null; }, 1900);
  announce(`${state.map.title}. Tujuan: ${state.map.objective}`);
  saveProgress();
  advance();
}

function refreshOrder() {
  const state = view.state;
  if (state.round !== lastRound) {
    lastRound = state.round;
    view.doneIds = new Set();
  }
  const rest = state.queue.filter((id) => !view.doneIds.has(id) && id !== state.activeId);
  view.orderIds = [...view.doneIds, ...(state.activeId ? [state.activeId] : []), ...rest];
}

// ---------- event animation playback ----------
function playEvents(events, done) {
  eventQueue.push(...events);
  afterEvents = done || null;
  view.busy = true;
}

function spawnFloat(unitId, text, kind) {
  const pos = view.visual.get(unitId);
  if (!pos) return;
  view.floats.push({ x: pos.x, y: pos.y - 44, text, kind, t: 0, dur: 1250 });
}
function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    view.particles.push({
      x, y, vx: (Math.random() - 0.5) * 190, vy: -Math.random() * 170 - 30,
      r: 2.5 + Math.random() * 3.5, color, t: 0, dur: 650 + Math.random() * 450,
    });
  }
}

function stepEvents(dt) {
  if (!eventQueue.length) {
    if (afterEvents) {
      const cb = afterEvents; afterEvents = null;
      cb();
    }
    return;
  }
  eventTimer -= dt;
  if (eventTimer > 0) return;
  const ev = eventQueue.shift();
  const state = view.state;
  eventTimer = 90;
  if (ev.type === 'move') {
    const unit = unitById(state, ev.unit);
    const pts = ev.path.map((p) => tileCenter(p.x, p.y));
    view.waypoints.set(ev.unit, pts);
    eventTimer = Math.max(240, ev.path.length * 150);
    sfx.move();
    void unit;
  } else if (ev.type === 'attack') {
    const from = view.visual.get(ev.from), to = view.visual.get(ev.to);
    if (from && to) {
      if (ev.ranged) {
        view.projectiles.push({ x1: from.x, y1: from.y - 18, x2: to.x, y2: to.y - 14, t: 0, dur: 340, kind: 'arrow' });
        sfx.bow();
      } else {
        view.waypoints.set(ev.from, [{ x: from.x + (to.x - from.x) * 0.42, y: from.y + (to.y - from.y) * 0.42 }, { ...from }]);
        sfx.melee();
      }
      view.flash.set(ev.to, view.time + 320);
    }
    eventTimer = 400;
  } else if (ev.type === 'heal') {
    const from = view.visual.get(ev.from), to = view.visual.get(ev.to);
    if (from && to) {
      view.projectiles.push({ x1: from.x, y1: from.y - 26, x2: to.x, y2: to.y - 20, t: 0, dur: 380, kind: 'heal' });
      burst(to.x, to.y - 16, '#8fe88f', 16);
    }
    sfx.heal();
    eventTimer = 430;
  } else if (ev.type === 'rain') {
    for (let i = 0; i < 22; i++) {
      const c = tileCenter(ev.x + (Math.random() * 2 - 1), ev.y + (Math.random() * 2 - 1));
      view.projectiles.push({ x1: c.x - 70, y1: c.y - 150, x2: c.x, y2: c.y, t: -i * 22, dur: 300, kind: 'arrow' });
    }
    sfx.bow();
    eventTimer = 560;
  } else if (ev.type === 'float') {
    spawnFloat(ev.unit, ev.text, ev.kind);
    if (ev.kind === 'crit') sfx.crit();
    else if (ev.kind === 'miss') sfx.miss();
    else if (ev.kind === 'dmg') sfx.hit();
    else if (ev.kind === 'poison') sfx.poison();
    else if (ev.kind === 'level') sfx.level();
    eventTimer = 210;
  } else if (ev.type === 'death') {
    const pos = view.visual.get(ev.unit);
    if (pos) burst(pos.x, pos.y - 10, '#ffd7a8', 22);
    sfx.death();
    eventTimer = 420;
  } else if (ev.type === 'trapSet') {
    sfx.trap();
    eventTimer = 200;
  } else if (ev.type === 'round') {
    view.banner = `Ronde ${ev.round}`;
    setTimeout(() => { if (view.banner === `Ronde ${ev.round}`) view.banner = null; }, 1100);
    eventTimer = 350;
  } else if (ev.type === 'over') {
    eventTimer = 500;
  }
  refreshOrder();
}

// ---------- turn flow ----------
function advance() {
  const state = view.state;
  if (state.over) return finishBattle();
  const events = nextActivation(state);
  refreshOrder();
  const unit = activeUnit(state);
  playEvents(events, () => {
    view.busy = false;
    if (state.over) return finishBattle();
    if (!unit || !unit.alive) return advance();
    announce(`Giliran ${unit.name}, ${CLASSES[unit.cls].name}.`);
    if (unit.side === 'enemy') {
      view.busy = true;
      setTimeout(() => {
        if (view.screen !== 'battle' || state.over) return;
        const plan = planActivation(state, unit);
        const evs = executePlan(state, unit, plan);
        playEvents(evs, () => endTurn(unit));
      }, shot ? 0 : 520);
    } else {
      sfx.turn();
    }
  });
}

function endTurn(unit) {
  const state = view.state;
  view.doneIds.add(unit.id);
  endActivation(state, unit);
  view.mode = 'normal';
  refreshOrder();
  if (state.over) return finishBattle();
  advance();
}

function finishBattle() {
  const state = view.state;
  view.busy = false;
  for (const k of ['dealt', 'taken', 'kills', 'heals']) view.campaignStats[k] += state.stats[k];
  if (state.over === 'lose') {
    view.screen = 'lost';
    sfx.defeat();
    try { localStorage.removeItem('pasukan-rimba-save'); } catch { /* ignore */ }
    return;
  }
  sfx.victory();
  // Wounds: fallen heroes carry -4 max HP into later maps.
  const fallen = state.units.filter((u) => u.side === 'player' && !u.alive);
  for (const u of fallen) party.wounds[u.name] = (party.wounds[u.name] || 0) + 4;
  if (mapIndex >= MAPS.length - 1) {
    view.screen = 'won';
    try { localStorage.removeItem('pasukan-rimba-save'); } catch { /* ignore */ }
    return;
  }
  const rng = makeRng(seed * 31 + mapIndex * 101 + state.stats.kills);
  const pool = UPGRADES.filter((u) => !party.taken.includes(u.id));
  view.upgradeChoices = [];
  while (view.upgradeChoices.length < 3 && pool.length) {
    view.upgradeChoices.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  view.upgradeSubtitle = `${state.map.title} selesai dalam ${state.round} ronde. Pasukan pulih penuh${fallen.length ? `, kecuali yang terluka` : ''}.`;
  view.screen = 'upgrade';
}

function chooseUpgrade(id) {
  const up = view.upgradeChoices.find((u) => u.id === id);
  if (!up) return;
  up.apply(party);
  party.taken.push(up.id);
  mapIndex++;
  sfx.level();
  startBattle();
}

// ---------- player interaction ----------
function myUnit() {
  const state = view.state;
  if (!state || state.over || view.busy) return null;
  const u = activeUnit(state);
  return u && u.side === 'player' ? u : null;
}

function abilityTilesFor(state, unit) {
  const ab = CLASSES[unit.cls].ability;
  const tiles = [];
  for (let x = 0; x < 11; x++) for (let y = 0; y < 8; y++) {
    const d = dist(unit, { x, y });
    if (d < ab.range[0] || d > ab.range[1]) continue;
    if (ab.id === 'heal') {
      const u = unitAt(state, x, y);
      if (u && u.side === 'player' && u.hp < u.maxHp) tiles.push({ x, y });
    } else if (ab.id === 'rain') tiles.push({ x, y });
    else if (ab.id === 'pierce') {
      const u = unitAt(state, x, y);
      if (u && u.side === 'enemy' && (x === unit.x || y === unit.y)) tiles.push({ x, y });
    } else if (ab.id === 'trap') {
      if (!unitAt(state, x, y) && isFinite(terrainAt(state, x, y).move)
        && !state.traps.some((t) => t.x === x && t.y === y)) tiles.push({ x, y });
    }
  }
  return tiles;
}

function updateHighlights() {
  const state = view.state;
  view.moveTiles = null; view.abilityTiles = null; view.attackable = [];
  view.pathPreview = null; view.forecast = null; view.terrainInfo = null;
  view.rainPreview = null;
  if (!state || view.screen !== 'battle') return;
  const active = activeUnit(state);
  view.activePos = active ? { x: active.x, y: active.y } : null;
  const hover = view.hoverTile;
  const hoverUnit = hover ? unitAt(state, hover.x, hover.y) : null;
  view.focusUnit = hoverUnit || active;

  const unit = myUnit();
  if (unit) {
    if (view.mode === 'ability') {
      view.abilityTiles = abilityTilesFor(state, unit);
      if (CLASSES[unit.cls].ability.id === 'rain' && hover
        && view.abilityTiles.some((t) => t.x === hover.x && t.y === hover.y)) {
        view.rainPreview = hover;
      }
      view.hintTitle = `✦ ${CLASSES[unit.cls].ability.name}`;
      view.hint = `${CLASSES[unit.cls].ability.desc}\nKlik petak ungu untuk memakai. Esc untuk batal.`;
    } else {
      if (mpLeft(state, unit) > 0) {
        reachCache = reachable(state, unit, mpLeft(state, unit));
        view.moveTiles = reachCache.tiles;
        if (hover && reachCache.tiles.has(hover.x + ',' + hover.y)
          && !(hover.x === unit.x && hover.y === unit.y)) {
          view.pathPreview = pathTo(reachCache, unit, hover.x, hover.y);
        }
      }
      if (!state.acted) {
        view.attackable = targetsFrom(state, unit, unit.x, unit.y, rangeFrom(state, unit, unit.x, unit.y));
      }
      view.hintTitle = `Giliran ${unit.name} — ${CLASSES[unit.cls].name}`;
      view.hint = state.acted
        ? 'Sudah bertindak. Masih bisa bergerak, atau akhiri giliran (Spasi).'
        : `Gerak tersisa ${mpLeft(state, unit)}. Klik petak biru untuk bergerak,\nklik musuh berlingkar merah untuk menyerang.`;
    }
  } else if (active) {
    view.hintTitle = `Giliran ${active.name}`;
    view.hint = active.side === 'enemy' ? 'Musuh sedang bergerak…' : '…';
  }

  // Forecast when hovering an attackable enemy; terrain info otherwise.
  if (unit && hoverUnit && hoverUnit.side === 'enemy' && view.mode === 'normal'
    && view.attackable.includes(hoverUnit)) {
    const f = forecast(state, unit, hoverUnit);
    view.forecast = { ...f, attackerName: unit.name, defenderName: hoverUnit.name };
  } else if (hover) {
    const t = terrainAt(state, hover.x, hover.y);
    view.terrainInfo = { name: t.name, hint: t.hint, unit: hoverUnit };
  }
}

function afterPlayerAction(events) {
  const state = view.state;
  const unit = activeUnit(state);
  playEvents(events, () => {
    view.busy = false;
    if (state.over) return finishBattle();
    if (unit && unit.alive && state.acted && mpLeft(state, unit) <= 0) endTurn(unit);
  });
}

function clickTile(tile) {
  const state = view.state;
  const unit = myUnit();
  if (!unit || !tile) return;
  initAudio();
  if (view.mode === 'ability') {
    const tiles = abilityTilesFor(state, unit);
    if (!tiles.some((t) => t.x === tile.x && t.y === tile.y)) { sfx.click(); return; }
    const ab = CLASSES[unit.cls].ability;
    const target = (ab.id === 'heal' || ab.id === 'pierce') ? unitAt(state, tile.x, tile.y) : tile;
    view.mode = 'normal';
    afterPlayerAction(doAbility(state, unit, target));
    return;
  }
  const target = unitAt(state, tile.x, tile.y);
  if (target && target.side === 'enemy' && !state.acted
    && targetsFrom(state, unit, unit.x, unit.y, rangeFrom(state, unit, unit.x, unit.y)).includes(target)) {
    afterPlayerAction(doAttack(state, unit, target));
    return;
  }
  if (mpLeft(state, unit) > 0) {
    const reach = reachable(state, unit, mpLeft(state, unit));
    const dest = reach.tiles.get(tile.x + ',' + tile.y);
    if (dest && dest.cost > 0 && !target) {
      state.moved += dest.cost;
      afterPlayerAction(doMove(state, unit, pathTo(reach, unit, tile.x, tile.y)));
      return;
    }
  }
  sfx.select();
}

function clickButton(id) {
  initAudio();
  const state = view.state;
  if (id === 'start') { sfx.click(); startCampaign(false); }
  else if (id === 'continue') { sfx.click(); startCampaign(true); }
  else if (id === 'restart') { sfx.click(); startCampaign(false); }
  else if (id === 'help') { view.help = true; sfx.click(); }
  else if (id === 'closehelp') { view.help = false; sfx.click(); }
  else if (id === 'mute') { view.muted = toggleMute(); }
  else if (id.startsWith('upgrade:')) chooseUpgrade(id.slice(8));
  else if (id === 'ability') {
    const unit = myUnit();
    if (unit && !state.acted && unit.cd === 0) {
      view.mode = view.mode === 'ability' ? 'normal' : 'ability';
      sfx.select();
    }
  } else if (id === 'defend') {
    const unit = myUnit();
    if (unit && !state.acted) { view.mode = 'normal'; afterPlayerAction(doDefend(state, unit)); }
  } else if (id === 'endturn') {
    const unit = myUnit();
    if (unit) { sfx.click(); endTurn(unit); }
  }
}

// ---------- input ----------
function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height),
  };
}
canvas.addEventListener('mousemove', (e) => {
  view.mouse = canvasPos(e);
  view.usingKeyboard = false;
  view.hoverTile = pixelToTile(view.mouse.x, view.mouse.y);
});
canvas.addEventListener('click', (e) => {
  const p = canvasPos(e);
  view.mouse = p;
  const btn = view.clickables.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) return clickButton(btn.id);
  if (view.help) { view.help = false; return; }
  if (view.screen === 'battle') clickTile(pixelToTile(p.x, p.y));
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  view.mode = 'normal';
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { initAudio(); view.muted = toggleMute(); return; }
  if (k === 'h') { view.help = !view.help; return; }
  if (view.help) { if (k === 'escape' || k === 'enter') view.help = false; return; }
  if (view.screen === 'title' && (k === 'enter' || k === ' ')) { initAudio(); startCampaign(false); return; }
  if (view.screen !== 'battle') return;
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    e.preventDefault();
    view.usingKeyboard = true;
    view.cursor.x = Math.max(0, Math.min(10, view.cursor.x + dirs[k][0]));
    view.cursor.y = Math.max(0, Math.min(7, view.cursor.y + dirs[k][1]));
    view.hoverTile = { ...view.cursor };
    const c = tileCenter(view.cursor.x, view.cursor.y);
    view.mouse = c;
  } else if (k === 'enter') {
    clickTile({ ...view.cursor });
  } else if (k === ' ') {
    e.preventDefault();
    clickButton('endturn');
  } else if (k === '1') {
    clickButton('ability');
  } else if (k === '2') {
    clickButton('defend');
  } else if (k === 'escape') {
    view.mode = 'normal';
  } else if (k === 'tab') {
    e.preventDefault();
    const players = view.state.units.filter((u) => u.alive && u.side === 'player');
    const idx = players.findIndex((u) => u.x === view.cursor.x && u.y === view.cursor.y);
    const next = players[(idx + 1) % players.length];
    if (next) {
      view.cursor = { x: next.x, y: next.y };
      view.hoverTile = { ...view.cursor };
      view.usingKeyboard = true;
    }
  }
});

// Continue button injected on the title screen when a save exists: drawn by
// render via clickables is not possible there, so handle it as a DOM-free
// extra: we simply start from save when pressing C.
window.addEventListener('keydown', (e) => {
  if (view.screen === 'title' && e.key.toLowerCase() === 'c' && loadProgress()) {
    initAudio(); startCampaign(true);
  }
});

// ---------- frame loop ----------
let lastTs = 0;
function frame(ts) {
  const dt = Math.min(50, ts - lastTs || 16);
  lastTs = ts;
  if (!shot) view.time = ts;
  // visual positions chase waypoints, then their tile
  if (view.state) {
    for (const u of view.state.units) {
      const pos = view.visual.get(u.id);
      if (!pos) continue;
      const wps = view.waypoints.get(u.id);
      const target = wps && wps.length ? wps[0] : tileCenter(u.x, u.y);
      const dx = target.x - pos.x, dy = target.y - pos.y;
      const d = Math.hypot(dx, dy);
      const step = 460 * dt / 1000;
      if (d <= step) {
        pos.x = target.x; pos.y = target.y;
        if (wps && wps.length) wps.shift();
      } else {
        pos.x += dx / d * step; pos.y += dy / d * step;
      }
    }
  }
  for (const f of view.floats) f.t += dt;
  view.floats = view.floats.filter((f) => f.t < f.dur);
  for (const p of view.particles) { p.t += dt; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += 320 * dt / 1000; }
  view.particles = view.particles.filter((p) => p.t < p.dur);
  for (const p of view.projectiles) p.t += dt;
  view.projectiles = view.projectiles.filter((p) => p.t < p.dur);
  if (!shot) stepEvents(dt);
  if (view.screen === 'battle' && !shot) updateHighlights();
  draw(ctx, view);
  requestAnimationFrame(frame);
}

function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = W; canvas.height = H;
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

// ---------- screenshot staging (real renders of the real game) ----------
function stageShot(name) {
  view.time = 1400;
  if (name === 'victory') {
    mapIndex = 0; party = freshParty();
    const state = newBattle(0, party, seed * 1000 + 13);
    view.state = state;
    state.round = 6;
    state.stats = { dealt: 118, taken: 54, kills: 5, heals: 26 };
    const raka = state.units.find((u) => u.name === 'Raka');
    raka.alive = false; raka.hp = 0;
    party.wounds.Raka = 4;
    state.units.filter((u) => u.side === 'player' && u.alive)
      .forEach((u, i) => { u.hp = u.maxHp - [3, 9, 0][i]; u.level = i === 0 ? 2 : 1; });
    view.upgradeChoices = [UPGRADES[1], UPGRADES[0], UPGRADES[5]];
    view.upgradeSubtitle = 'Peta 1 — Tepi Sungai selesai dalam 6 ronde. Pasukan pulih penuh, kecuali yang terluka.';
    view.screen = 'upgrade';
    return;
  }
  mapIndex = name === 'terrain' ? 1 : 0;
  party = freshParty();
  const state = newBattle(mapIndex, party, seed * 1000 + mapIndex * 77 + 13);
  view.state = state;
  view.screen = 'battle';
  view.visual.clear();
  const byName = (n) => state.units.find((u) => u.name === n);
  const place = (u, x, y, hp) => { u.x = x; u.y = y; if (hp != null) u.hp = hp; };

  if (name === 'play') {
    state.round = 3;
    place(byName('Laras'), 4, 3, 22);           // on the bamboo bridge
    place(byName('Bima'), 5, 3, 26);
    place(byName('Sari'), 2, 5, 20);
    place(byName('Raka'), 4, 5, 21);
    const foes = state.units.filter((u) => u.side === 'enemy');
    place(foes[0], 7, 3, 15);                  // raider
    place(foes[1], 8, 4, 24);                  // raider
    place(foes[2], 6, 2, 18);                  // slinger in archer range
    place(foes[3], 7, 5, 19);                  // raider
    place(foes[4], 9, 6, 12);                  // slinger
    byName('Laras').level = 2;
    state.queue = state.units.filter((u) => u.alive && u.name !== 'Laras').map((u) => u.id);
    state.activeId = byName('Laras').id;
    view.doneIds = new Set();
    view.hoverTile = { x: 6, y: 2 };
    logLine(state, 'Bima → Perampok: 9 luka.');
    logLine(state, 'Pengumban menyerang Laras — meleset! (Semak rimbun -25%)', 'good');
    logLine(state, 'Sari menyembuhkan Bima (+13 HP).', 'good');
    logLine(state, '— Ronde 3 —');
    logLine(state, 'Giliran Laras — Pemanah. Bukit di timur memperpanjang busurnya!');
  } else if (name === 'attack') {
    state.round = 4;
    place(byName('Laras'), 2, 2, 17);
    place(byName('Bima'), 6, 3, 24);
    place(byName('Sari'), 3, 5, 20);
    place(byName('Raka'), 5, 5, 25);
    const foes = state.units.filter((u) => u.side === 'enemy');
    place(foes[0], 7, 3, 8);                   // raider next to Bima
    place(foes[1], 8, 5, 24);
    place(foes[2], 9, 1, 18);
    place(foes[3], 8, 2, 13);
    place(foes[4], 10, 6, 18);
    foes[3].poison = 1;
    state.traps.push({ x: 7, y: 5, owner: 'player' });
    state.queue = state.units.filter((u) => u.alive && u.name !== 'Bima').map((u) => u.id);
    state.activeId = byName('Bima').id;
    view.hoverTile = { x: 7, y: 3 };
    logLine(state, 'Raka memasang jerat di jembatan selatan.', 'good');
    logLine(state, 'Sumpit Sari meracuni Perampok 2 (☠).', 'good');
    logLine(state, '— Ronde 4 —');
    logLine(state, 'Tusuk Tembus Bima siap: dua musuh segaris!');
  } else if (name === 'terrain') {
    state.round = 2;
    place(byName('Laras'), 2, 3, 22);
    place(byName('Bima'), 3, 4, 29);
    place(byName('Sari'), 2, 5, 20);
    place(byName('Raka'), 4, 2, 25);
    const foes = state.units.filter((u) => u.side === 'enemy');
    place(foes[0], 6, 1, 24);
    place(foes[1], 7, 4, 38);                  // brute
    place(foes[2], 9, 2, 20);                  // dark shaman
    place(foes[3], 10, 5, 18);
    place(foes[4], 8, 6, 24);
    place(foes[5], 10, 3, 40);                 // chief
    byName('Bima').hp = 17;                    // heal target
    state.queue = state.units.filter((u) => u.alive && u.name !== 'Sari').map((u) => u.id);
    state.activeId = byName('Sari').id;
    view.mode = 'ability';                     // heal range highlighted
    view.hoverTile = { x: 6, y: 4 };           // bush tile info
    logLine(state, 'Raksasa Rimba maju menembus semak…', 'bad');
    logLine(state, '— Ronde 2 —');
    logLine(state, 'Giliran Sari — Dukun. Bima butuh ramuan!');
  }
  for (const u of state.units) view.visual.set(u.id, tileCenter(u.x, u.y));
  refreshOrder();
  updateHighlights();
  if (name === 'attack') {
    // Frozen mid-action: crit float, poison tick, heal float, arrow in flight.
    const bima = tileCenter(6, 3), raider = tileCenter(7, 3);
    view.floats = [
      { x: raider.x, y: raider.y - 58, text: 'KRITIS -11', kind: 'crit', t: 260, dur: 1250 },
      { x: tileCenter(8, 2).x, y: tileCenter(8, 2).y - 52, text: '☠ -3', kind: 'poison', t: 420, dur: 1250 },
      { x: tileCenter(3, 5).x, y: tileCenter(3, 5).y - 52, text: '+13 HP', kind: 'heal', t: 340, dur: 1250 },
    ];
    view.projectiles = [{ x1: tileCenter(2, 2).x, y1: tileCenter(2, 2).y - 18,
      x2: tileCenter(9, 1).x, y2: tileCenter(9, 1).y - 14, t: 190, dur: 340, kind: 'arrow' }];
    view.flash.set(state.units.find((u) => u.x === 7 && u.y === 3).id, 99999);
    void bima;
  }
  if (name === 'play') {
    view.floats = [
      { x: tileCenter(5, 3).x, y: tileCenter(5, 3).y - 56, text: '+13 HP', kind: 'heal', t: 500, dur: 1250 },
    ];
  }
}

if (shot) stageShot(shot);
requestAnimationFrame(frame);
