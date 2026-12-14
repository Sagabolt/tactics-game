// Pasukan Rimba — pure battle logic: state, movement, forecasts, actions,
// status effects and win/lose. No DOM and no timers: every action returns
// events the renderer animates, and the playtest bot drives the same code.

import { GRID_W, GRID_H, TERRAIN, CLASSES, SQUAD, MAPS } from './data.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const key = (x, y) => x + ',' + y;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(cls, name, side, x, y, party) {
  const c = CLASSES[cls];
  const wound = side === 'player' ? (party.wounds[name] || 0) : 0;
  const maxHp = c.hp + (side === 'player' ? party.bonusHp : 0) - wound;
  return {
    id: nextId++, cls, name, side, x, y,
    hp: maxHp, maxHp,
    mp: c.mp + (side === 'player' ? party.bonusMp : 0),
    spd: c.spd, alive: true,
    poison: 0, rooted: false, defending: false, shield: 0,
    cd: 0, kills: 0, xp: 0, level: 1,
  };
}

export function newBattle(mapIndex, party, seed) {
  const map = MAPS[mapIndex];
  const units = [];
  SQUAD.forEach((s, i) => units.push(makeUnit(s.cls, s.name, 'player', map.start[i][0], map.start[i][1], party)));
  for (const [cls, x, y] of map.enemies) {
    const base = CLASSES[cls].name;
    const n = units.filter((u) => u.cls === cls).length;
    units.push(makeUnit(cls, n ? `${base} ${n + 1}` : base, 'enemy', x, y, party));
  }
  const state = {
    mapIndex, map, party, units, traps: [],
    rng: makeRng(seed), round: 1, queue: [], activeId: null,
    moved: 0, acted: false, over: null, log: [],
    stats: { dealt: 0, taken: 0, kills: 0, heals: 0 },
  };
  state.queue = buildQueue(state);
  return state;
}

// Turn order: fastest first; the squad wins ties so the player opens.
export function buildQueue(state) {
  return state.units.filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
}

export const unitById = (state, id) => state.units.find((u) => u.id === id);
export const activeUnit = (state) => unitById(state, state.activeId);
export const terrainAt = (state, x, y) => TERRAIN[state.map.rows[y][x]];
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y);

export function logLine(state, text, kind = '') {
  state.log.push({ text, kind });
  if (state.log.length > 40) state.log.shift();
}

// Dijkstra over terrain costs; other units block passage and landing.
export function reachable(state, unit, mpLeft) {
  const start = key(unit.x, unit.y);
  const cost = new Map([[start, 0]]);
  const prev = new Map();
  const frontier = [[0, unit.x, unit.y]];
  while (frontier.length) {
    frontier.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = frontier.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inGrid(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).move;
      if (!isFinite(step)) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.id !== unit.id) continue;
      const nc = c + step;
      if (nc > mpLeft) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(x, y));
        frontier.push([nc, nx, ny]);
      }
    }
  }
  const tiles = new Map();
  for (const [k, c] of cost) {
    const [x, y] = k.split(',').map(Number);
    tiles.set(k, { x, y, cost: c });
  }
  return { tiles, prev };
}

export function pathTo(reach, unit, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && k !== key(unit.x, unit.y)) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = reach.prev.get(k);
  }
  return path;
}

// Effective attack range from a tile: hills stretch ranged weapons by 1.
export function rangeFrom(state, unit, x, y) {
  const c = CLASSES[unit.cls];
  const bonus = terrainAt(state, x, y).rangeBonus && c.range[1] > 1 ? 1 : 0;
  return [c.range[0], c.range[1] + bonus];
}

export function targetsFrom(state, unit, x, y, range) {
  return state.units.filter((u) => u.alive && u.side !== unit.side
    && dist({ x, y }, u) >= range[0] && dist({ x, y }, u) <= range[1]);
}

// Combat forecast: hit chance with every modifier named, damage band,
// crit chance and whether the defender can counter. The UI shows this
// verbatim, so a miss always has a visible reason.
export function forecast(state, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const ac = CLASSES[attacker.cls];
  const reasons = [];
  let hit = ac.hit + (attacker.side === 'player' ? state.party.bonusHit : 0);
  const aTerr = terrainAt(state, fromX, fromY);
  const dTerr = terrainAt(state, defender.x, defender.y);
  if (aTerr.hitBonus) { hit += aTerr.hitBonus; reasons.push(`Bukit +${aTerr.hitBonus}%`); }
  if (aTerr.wet) { hit -= 10; reasons.push('Di sungai -10%'); }
  if (dTerr.cover) { hit -= dTerr.cover; reasons.push(`${dTerr.name} -${dTerr.cover}%`); }
  if (defender.defending) { hit -= 15; reasons.push('Bertahan -15%'); }
  hit = Math.max(30, Math.min(98, hit));
  const bonus = (attacker.side === 'player' ? state.party.bonusDmg : 0)
    + (attacker.cls === 'chief' && attacker.hp <= attacker.maxHp / 2 ? 3 : 0)
    + (attacker.level - 1);
  let lo = ac.dmg[0] + bonus, hi = ac.dmg[1] + bonus;
  if (dTerr.dmgCut) { lo -= dTerr.dmgCut; hi -= dTerr.dmgCut; reasons.push(`${dTerr.name} -${dTerr.dmgCut} luka`); }
  if (defender.defending) { lo = Math.ceil(lo / 2); hi = Math.ceil(hi / 2); reasons.push('Bertahan: luka separuh'); }
  lo = Math.max(1, lo); hi = Math.max(lo, hi);
  const crit = 10 + (attacker.side === 'player' ? state.party.bonusCrit : 0);
  const dRange = rangeFrom(state, defender, defender.x, defender.y);
  const d = dist({ x: fromX, y: fromY }, defender);
  const counter = defender.alive && d >= dRange[0] && d <= dRange[1];
  return { hit, lo, hi, crit, counter, reasons, kill: lo >= defender.hp + defender.shield };
}

function hurt(state, events, target, amount, source) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
    if (absorbed) events.push({ type: 'float', unit: target.id, text: `Perisai -${absorbed}`, kind: 'shield' });
  }
  target.hp -= left;
  if (target.side === 'player') state.stats.taken += left; else state.stats.dealt += left;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0; target.alive = false;
    events.push({ type: 'death', unit: target.id });
    logLine(state, `${target.name} tumbang!`, target.side === 'player' ? 'bad' : 'good');
    if (source && source.side === 'player') {
      source.kills++; state.stats.kills++;
      gainXp(state, events, source, 2);
    }
    state.queue = state.queue.filter((id) => id !== target.id);
    checkEnd(state, events);
  }
  return left;
}

function gainXp(state, events, unit, amount) {
  unit.xp += amount;
  if (unit.xp >= 4 && unit.level < 3) {
    unit.xp -= 4; unit.level++;
    unit.maxHp += 4; unit.hp = Math.min(unit.maxHp, unit.hp + 4);
    events.push({ type: 'float', unit: unit.id, text: `LEVEL ${unit.level}!`, kind: 'level' });
    logLine(state, `${unit.name} naik level ${unit.level} (+4 HP, +1 luka)!`, 'good');
  }
}

export function checkEnd(state, events) {
  if (state.over) return;
  const playersAlive = state.units.some((u) => u.alive && u.side === 'player');
  const enemiesAlive = state.units.some((u) => u.alive && u.side === 'enemy');
  const bossAlive = state.units.some((u) => u.alive && CLASSES[u.cls].boss);
  if (!playersAlive) state.over = 'lose';
  else if (state.map.goal === 'boss' ? !bossAlive : !enemiesAlive) state.over = 'win';
  if (state.over) events.push({ type: 'over', result: state.over });
}

// One strike (basic attack or counter). Returns events for animation.
export function strike(state, attacker, defender, scale = 1, label = '') {
  const events = [];
  const f = forecast(state, attacker, defender);
  const roll = state.rng() * 100;
  events.push({ type: 'attack', from: attacker.id, to: defender.id, ranged: dist(attacker, defender) > 1 });
  if (roll >= f.hit) {
    const why = f.reasons.length ? ` (${f.reasons.join(', ')})` : '';
    events.push({ type: 'float', unit: defender.id, text: 'MELESET!', kind: 'miss' });
    logLine(state, `${attacker.name} menyerang ${defender.name} — meleset!${why}`, attacker.side === 'player' ? 'bad' : 'good');
    return events;
  }
  const crit = state.rng() * 100 < f.crit;
  let dmg = f.lo + Math.floor(state.rng() * (f.hi - f.lo + 1));
  if (crit) dmg = Math.round(dmg * 1.5);
  dmg = Math.max(1, Math.round(dmg * scale));
  const dealt = hurt(state, events, defender, dmg, attacker);
  events.push({ type: 'float', unit: defender.id, text: crit ? `KRITIS -${dealt}` : `-${dealt}`, kind: crit ? 'crit' : 'dmg' });
  logLine(state, `${label}${attacker.name} → ${defender.name}: ${dealt} luka${crit ? ' (kritis!)' : ''}.`,
    attacker.side === 'player' ? 'good' : 'bad');
  const poison = CLASSES[attacker.cls].poison;
  if (poison && defender.alive && scale === 1) {
    defender.poison = Math.max(defender.poison, poison);
    events.push({ type: 'float', unit: defender.id, text: '☠ Racun', kind: 'poison' });
  }
  return events;
}

// Basic attack including the defender's counterattack when in range.
export function doAttack(state, attacker, defender) {
  const events = strike(state, attacker, defender);
  if (!state.over && defender.alive && attacker.alive) {
    const f = forecast(state, attacker, defender);
    if (f.counter) events.push(...strike(state, defender, attacker, 0.6, 'Balasan: '));
  }
  if (attacker.side === 'player') gainXp(state, events, attacker, 1);
  state.acted = true;
  return events;
}

// Special abilities. target is a unit (heal/pierce) or a tile (rain/trap).
export function doAbility(state, unit, target) {
  const events = [];
  const ab = CLASSES[unit.cls].ability;
  unit.cd = ab.cd;
  state.acted = true;
  if (ab.id === 'heal') {
    const amount = 14 + (unit.side === 'player' ? state.party.bonusHeal : 0);
    const healed = Math.min(amount, target.maxHp - target.hp);
    target.hp += healed;
    if (unit.side === 'player') state.stats.heals += healed;
    events.push({ type: 'heal', from: unit.id, to: target.id });
    events.push({ type: 'float', unit: target.id, text: `+${healed} HP`, kind: 'heal' });
    logLine(state, `${unit.name} menyembuhkan ${target.name} (+${healed} HP).`, unit.side === 'player' ? 'good' : 'bad');
  } else if (ab.id === 'rain') {
    events.push({ type: 'rain', x: target.x, y: target.y, from: unit.id });
    logLine(state, `${unit.name} menghujani panah di satu area!`, 'good');
    for (const u of state.units.filter((e) => e.alive && e.side !== unit.side
      && Math.abs(e.x - target.x) <= 1 && Math.abs(e.y - target.y) <= 1)) {
      const dealt = hurt(state, events, u, 5 + state.party.bonusDmg, unit);
      events.push({ type: 'float', unit: u.id, text: `-${dealt}`, kind: 'dmg' });
    }
    gainXp(state, events, unit, 1);
  } else if (ab.id === 'pierce') {
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    events.push({ type: 'attack', from: unit.id, to: target.id, ranged: false });
    for (let step = 1; step <= 2; step++) {
      const u = unitAt(state, unit.x + dx * step, unit.y + dy * step);
      if (u && u.side !== unit.side) {
        const f = forecast(state, unit, u);
        const dmg = f.lo + Math.floor(state.rng() * (f.hi - f.lo + 1));
        const dealt = hurt(state, events, u, dmg, unit);
        events.push({ type: 'float', unit: u.id, text: `Tembus -${dealt}`, kind: 'crit' });
        logLine(state, `Tusuk Tembus ${unit.name} mengenai ${u.name}: ${dealt} luka.`, 'good');
      }
    }
    gainXp(state, events, unit, 1);
  } else if (ab.id === 'trap') {
    state.traps.push({ x: target.x, y: target.y, owner: unit.side });
    events.push({ type: 'trapSet', x: target.x, y: target.y });
    logLine(state, `${unit.name} memasang jerat.`, 'good');
  }
  checkEnd(state, events);
  return events;
}

export function doDefend(state, unit) {
  unit.defending = true;
  unit.shield = Math.min(10, unit.shield + 4);
  state.acted = true;
  logLine(state, `${unit.name} bertahan di balik perisai (+4 perisai).`);
  return [{ type: 'float', unit: unit.id, text: '🛡 Bertahan', kind: 'shield' }];
}

// Move along a path; stepping on an enemy trap springs it and stops the unit.
export function doMove(state, unit, path) {
  const events = [{ type: 'move', unit: unit.id, path }];
  for (const step of path) {
    unit.x = step.x; unit.y = step.y;
    const ti = state.traps.findIndex((t) => t.x === step.x && t.y === step.y && t.owner !== unit.side);
    if (ti >= 0) {
      state.traps.splice(ti, 1);
      unit.rooted = true;
      const dealt = hurt(state, events, unit, 7, null);
      events.push({ type: 'float', unit: unit.id, text: `JERAT! -${dealt}`, kind: 'crit' });
      logLine(state, `${unit.name} menginjak jerat: ${dealt} luka dan terikat!`, unit.side === 'player' ? 'bad' : 'good');
      state.moved = unit.mp; // rooted: no further movement this activation
      break;
    }
  }
  return events;
}

// Advance to the next living unit in the queue; wraps into a new round.
// Applies start-of-activation effects (poison, cooldowns, defend expiry).
export function nextActivation(state) {
  const events = [];
  if (state.over) return events;
  while (true) {
    if (!state.queue.length) {
      state.round++;
      state.queue = buildQueue(state);
      logLine(state, `— Ronde ${state.round} —`);
      events.push({ type: 'round', round: state.round });
    }
    const id = state.queue.shift();
    const unit = unitById(state, id);
    if (!unit || !unit.alive) continue;
    state.activeId = id;
    state.moved = 0;
    state.acted = false;
    unit.defending = false;
    if (unit.cd > 0) unit.cd--;
    if (unit.poison > 0) {
      unit.poison--;
      const dealt = hurt(state, events, unit, 3, null);
      events.push({ type: 'float', unit: unit.id, text: `☠ -${dealt}`, kind: 'poison' });
      logLine(state, `Racun menggerogoti ${unit.name} (${dealt} luka).`, unit.side === 'player' ? 'bad' : 'good');
      if (state.over) return events;
      if (!unit.alive) continue;
    }
    return events;
  }
}

export function mpLeft(state, unit) {
  if (unit.rooted) return 0;
  return Math.max(0, unit.mp - state.moved);
}

export function endActivation(state, unit) {
  if (unit.rooted) unit.rooted = false;
  state.activeId = null;
}
