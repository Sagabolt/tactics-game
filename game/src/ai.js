// Pasukan Rimba — enemy AI (and the playtest bot, which plays the squad with
// the same brain). Greedy one-activation search: every reachable tile crossed
// with every attack, heal and ability, scored by expected damage, kills,
// cover, counterattack risk and positioning. No randomness in the choice
// itself, so a seeded battle replays identically.

import { CLASSES } from './data.js';
import {
  reachable, pathTo, rangeFrom, targetsFrom, forecast, terrainAt,
  dist, doMove, doAttack, doAbility, doDefend, mpLeft, unitAt, inGrid,
} from './logic.js';

function tileScore(state, unit, x, y) {
  const t = terrainAt(state, x, y);
  let s = t.cover * 0.045 + t.dmgCut * 0.6;
  if (t.rangeBonus && CLASSES[unit.cls].range[1] > 1) s += 1.8;
  if (t.wet) s -= 1.6;
  const foes = state.units.filter((u) => u.alive && u.side !== unit.side);
  const nearest = Math.min(...foes.map((f) => dist({ x, y }, f)));
  // Closing the distance dominates: a unit that can neither attack nor
  // approach is wasting its activation, so approach hard. Ranged units
  // stop at firing distance and hate standing next to a melee enemy.
  const ranged = CLASSES[unit.cls].range[0] > 1;
  if (ranged) {
    if (nearest <= 1) s -= 5;
    else if (nearest > 3) s -= (nearest - 3) * 1.5;
    else s += 1.5;
  } else {
    s -= Math.max(0, nearest - 1) * 1.35;
  }
  return s;
}

function attackScore(state, unit, target, x, y) {
  const f = forecast(state, unit, target, x, y);
  const avg = (f.lo + f.hi) / 2;
  let s = (f.hit / 100) * avg * (1 + f.crit / 200);
  if (f.lo >= target.hp + target.shield) s += 14;            // certain kill
  else if (avg >= target.hp) s += 7;                          // likely kill
  if (CLASSES[target.cls].boss) s += 5;                       // focus the chief
  if (CLASSES[unit.cls].poison && !target.poison) s += 2;     // fresh poison
  if (target.hp <= target.maxHp * 0.35) s += 2.5;             // finish the wounded
  if (f.counter) {
    const cf = forecast(state, target, unit, target.x, target.y);
    s -= 0.45 * (cf.hit / 100) * (cf.lo + cf.hi) / 2 * 0.6;   // counter risk
    if (unit.hp <= 8) s -= 4;                                 // don't trade at low HP
  }
  return s;
}

// Returns a plan: { path, cost, action } where action is
// {type:'attack'|'ability'|'defend'|'wait', target?}.
export function planActivation(state, unit) {
  const reach = reachable(state, unit, mpLeft(state, unit));
  const cls = CLASSES[unit.cls];
  const ab = cls.ability;
  let best = { score: -Infinity, x: unit.x, y: unit.y, action: { type: 'wait' } };

  const consider = (score, x, y, action) => {
    if (score > best.score) best = { score, x, y, action };
  };

  for (const tile of reach.tiles.values()) {
    const { x, y } = tile;
    const base = tileScore(state, unit, x, y) - tile.cost * 0.05;

    // Basic attacks from this tile.
    for (const target of targetsFrom(state, unit, x, y, rangeFrom(state, unit, x, y))) {
      consider(base + 6 + attackScore(state, unit, target, x, y) * 1.6, x, y, { type: 'attack', target });
    }

    if (ab && unit.cd === 0) {
      if (ab.id === 'heal') {
        for (const ally of state.units.filter((u) => u.alive && u.side === unit.side
          && u.hp < u.maxHp - 4 && dist({ x, y }, u) <= ab.range[1])) {
          const missing = ally.maxHp - ally.hp;
          consider(base + Math.min(missing, 13) * 1.5 + (ally.hp < ally.maxHp * 0.4 ? 6 : 0),
            x, y, { type: 'ability', target: ally });
        }
      } else if (ab.id === 'rain') {
        for (let tx = 0; tx < 11; tx++) for (let ty = 0; ty < 8; ty++) {
          const d = dist({ x, y }, { x: tx, y: ty });
          if (d < ab.range[0] || d > ab.range[1]) continue;
          const caught = state.units.filter((u) => u.alive && u.side !== unit.side
            && Math.abs(u.x - tx) <= 1 && Math.abs(u.y - ty) <= 1);
          if (!caught.length) continue;
          const value = caught.reduce((sum, u) => sum + Math.min(5, u.hp) + (u.hp <= 5 ? 12 : 0), 0);
          if (caught.length >= 2 || caught[0].hp <= 5) {
            consider(base + value * 1.7, x, y, { type: 'ability', target: { x: tx, y: ty } });
          }
        }
      } else if (ab.id === 'pierce') {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const hitUnits = [1, 2].map((s) => unitAt(state, x + dx * s, y + dy * s))
            .filter((u) => u && u.side !== unit.side);
          if (hitUnits.length === 2 || (hitUnits.length === 1 && dist({ x, y }, hitUnits[0]) === 2)) {
            const value = hitUnits.reduce((sum, u) => sum + attackScore(state, unit, u, x, y), 0);
            consider(base + value * 1.7, x, y, { type: 'ability', target: hitUnits[0] });
          }
        }
      } else if (ab.id === 'trap') {
        const foes = state.units.filter((u) => u.alive && u.side !== unit.side);
        const nearest = Math.min(...foes.map((f) => dist({ x, y }, f)));
        if (nearest <= 4) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const tx = x + dx, ty = y + dy;
            if (!inGrid(tx, ty) || unitAt(state, tx, ty)) continue;
            if (!isFinite(terrainAt(state, tx, ty).move)) continue;
            if (state.traps.some((t) => t.x === tx && t.y === ty)) continue;
            const foeDist = Math.min(...foes.map((f) => dist({ x: tx, y: ty }, f)));
            consider(base + 6.5 - foeDist * 0.8, x, y, { type: 'ability', target: { x: tx, y: ty } });
          }
        }
      }
    }

    // Just repositioning (or defending when already in a good spot).
    consider(base, x, y, { type: 'wait' });
    if (unit.hp < unit.maxHp * 0.4) consider(base + 1.6, x, y, { type: 'defend' });
  }

  const path = pathTo(reach, unit, best.x, best.y);
  const cost = reach.tiles.get(best.x + ',' + best.y)?.cost ?? 0;
  return { path, cost, action: best.action, score: best.score };
}

// Execute a plan through the real logic, returning all events. Shared by the
// enemy phase in the browser and by the headless playtest bot.
export function executePlan(state, unit, plan) {
  const events = [];
  if (plan.path.length) {
    state.moved += plan.cost;
    events.push(...doMove(state, unit, plan.path));
  }
  if (state.over || !unit.alive) return events;
  const a = plan.action;
  if (a.type === 'attack' && a.target.alive) {
    const range = rangeFrom(state, unit, unit.x, unit.y);
    const d = dist(unit, a.target);
    if (d >= range[0] && d <= range[1]) events.push(...doAttack(state, unit, a.target));
  } else if (a.type === 'ability') {
    events.push(...doAbility(state, unit, a.target));
  } else if (a.type === 'defend') {
    events.push(...doDefend(state, unit));
  }
  return events;
}
