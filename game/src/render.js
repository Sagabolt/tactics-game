// Pasukan Rimba — canvas rendering: jungle board, distinct unit silhouettes,
// range overlays that never hide the board, turn-order bar, forecast panel,
// battle log and every screen (title, victory/upgrade, defeat, help).
// Drawing only; input and game flow live in main.js. Clickable rectangles
// are registered into view.clickables each frame for main.js to hit-test.

import { GRID_W, GRID_H, CLASSES, TERRAIN } from './data.js';
import { terrainAt, unitAt } from './logic.js';

export const W = 1280, H = 720;
export const BOARD = { x: 28, y: 84, tile: 62 };
export const tileCenter = (x, y) => ({
  x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  y: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});
export const pixelToTile = (px, py) => {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H ? { x, y } : null;
};

const FONT = '"Segoe UI", system-ui, sans-serif';
const hash = (x, y, n) => {
  let h = (x * 374761393 + y * 668265263 + n * 974634) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill = 'rgba(16,32,22,0.88)') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,170,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, s, x, y, size, color = '#eef6e4', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function button(ctx, view, id, x, y, w, h, label, opts = {}) {
  const hover = view.mouse.x >= x && view.mouse.x <= x + w && view.mouse.y >= y && view.mouse.y <= y + h;
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = opts.disabled ? 'rgba(70,80,70,0.55)'
    : hover ? (opts.hot || '#3f7d3a') : (opts.fill || '#2c5a2e');
  ctx.fill();
  ctx.strokeStyle = opts.disabled ? 'rgba(255,255,255,0.15)' : 'rgba(220,255,190,0.55)';
  ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2, opts.size || 17,
    opts.disabled ? '#9db09a' : '#f4ffe8', 'center', 700);
  if (!opts.disabled) view.clickables.push({ id, x, y, w, h });
  return hover;
}

// ---------- terrain ----------
function drawTerrain(ctx, state, time) {
  const { x: bx, y: by, tile } = BOARD;
  // board frame
  rr(ctx, bx - 8, by - 8, GRID_W * tile + 16, GRID_H * tile + 16, 14);
  ctx.fillStyle = '#20391f'; ctx.fill();
  ctx.strokeStyle = '#7fae5f'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const ch = state.map.rows[y][x];
    const px = bx + x * tile, py = by + y * tile;
    const even = (x + y) % 2 === 0;
    ctx.fillStyle = ch === '~' ? '#2e6f9e' : ch === '=' ? '#8a6a42'
      : ch === '^' ? (even ? '#8f9a58' : '#859150')
      : even ? '#4a7c3f' : '#437238';
    ctx.fillRect(px, py, tile, tile);
    // grass speckles
    ctx.strokeStyle = 'rgba(20,50,20,0.35)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const gx = px + 8 + hash(x, y, i) * (tile - 16);
      const gy = py + 10 + hash(y, x, i + 5) * (tile - 18);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 6); ctx.stroke();
    }
    if (ch === 'f') {
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = ['#ffd7ec', '#fff3b0', '#ffb3c8'][i % 3];
        ctx.beginPath();
        ctx.arc(px + 10 + hash(x, y, i + 9) * (tile - 20), py + 10 + hash(y, x, i + 13) * (tile - 20), 3, 0, 7);
        ctx.fill();
      }
    } else if (ch === 'b') {
      for (let i = 0; i < 5; i++) {
        const cx = px + 14 + hash(x, y, i + 20) * (tile - 28);
        const cy = py + 16 + hash(y, x, i + 24) * (tile - 30);
        ctx.fillStyle = i % 2 ? '#2f662e' : '#38753a';
        ctx.beginPath(); ctx.arc(cx, cy, 13 - i, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(160,230,140,0.5)';
        ctx.beginPath(); ctx.arc(cx - 4, cy - 5, 4, 0, 7); ctx.fill();
      }
    } else if (ch === '~') {
      ctx.strokeStyle = 'rgba(190,235,255,0.75)'; ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        const wy = py + 14 + i * 17 + Math.sin(time / 500 + x + i) * 2;
        ctx.beginPath();
        ctx.moveTo(px + 6, wy);
        ctx.quadraticCurveTo(px + tile / 2, wy - 6, px + tile - 6, wy);
        ctx.stroke();
      }
    } else if (ch === '=') {
      ctx.fillStyle = '#a07c4e';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 5 + i * 15, tile - 6, 10);
      ctx.strokeStyle = 'rgba(60,40,18,0.7)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 4, tile - 6, tile - 8);
    } else if (ch === '^') {
      ctx.fillStyle = '#a8b06a';
      ctx.beginPath();
      ctx.moveTo(px + 6, py + tile - 8);
      ctx.quadraticCurveTo(px + tile / 2, py + 4, px + tile - 6, py + tile - 8);
      ctx.closePath(); ctx.fill();
      text(ctx, '▲', px + tile / 2, py + 20, 15, '#5c6630', 'center', 800);
    } else if (ch === 'T') {
      ctx.fillStyle = '#5d4023';
      ctx.fillRect(px + tile / 2 - 5, py + 34, 10, 22);
      for (const [cx, cy, r] of [[0, -12, 21], [-14, 2, 15], [14, 2, 15]]) {
        ctx.fillStyle = '#265c2a';
        ctx.beginPath(); ctx.arc(px + tile / 2 + cx, py + 30 + cy, r, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(150,225,130,0.55)';
      ctx.beginPath(); ctx.arc(px + tile / 2 - 8, py + 14, 7, 0, 7); ctx.fill();
    } else if (ch === 'R') {
      ctx.fillStyle = '#7d838c';
      ctx.beginPath();
      ctx.moveTo(px + 10, py + tile - 8); ctx.lineTo(px + 18, py + 18);
      ctx.lineTo(px + 38, py + 8); ctx.lineTo(px + tile - 8, py + 30);
      ctx.lineTo(px + tile - 12, py + tile - 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(px + 18, py + 18); ctx.lineTo(px + 38, py + 8); ctx.lineTo(px + 34, py + 30);
      ctx.lineTo(px + 20, py + 34); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(15,35,15,0.28)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
  }
}

// ---------- units ----------
// Distinct silhouettes per class, drawn facing `dir` (+1 right, -1 left).
export function drawUnitFigure(ctx, cls, cx, cy, s, dir, time, opts = {}) {
  const c = CLASSES[cls];
  const bob = opts.still ? 0 : Math.sin(time / 380 + cx * 0.05) * 1.6;
  cy += bob;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(dir * s, s);
  // shadow + team ring handled by caller for board units
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 24, 17, 5.5, 0, 0, 7); ctx.fill();
  const skin = '#c98a5a';
  const body = (w, h, color) => {
    ctx.fillStyle = color;
    rr(ctx, -w / 2, -h + 22, w, h, 8); ctx.fill();
  };
  const head = (y, r = 9, hat) => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, y, r, 0, 7); ctx.fill();
    if (hat) hat();
    ctx.fillStyle = '#2a1c10';
    ctx.beginPath(); ctx.arc(3.5, y - 1, 1.6, 0, 7); ctx.fill();
  };
  const arm = (x1, y1, x2, y2, color = skin, w = 5) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };

  if (cls === 'archer' || cls === 'slinger') {
    body(17, 30, c.color);
    ctx.fillStyle = c.dark; ctx.fillRect(-8.5, 12, 17, 5); // sash
    head(-14, 9, () => { // headband with feather / cap
      ctx.fillStyle = c.dark; ctx.fillRect(-9, -20, 18, 5);
      ctx.strokeStyle = '#f2e6c9'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(-13, -30); ctx.stroke();
    });
    arm(4, 0, 16, -2); arm(-4, 0, 6, 6);
    if (cls === 'archer') { // bow
      ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(17, -2, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
      const bx = 17 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(8, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
      ctx.strokeStyle = '#d9c9a3'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(26, -2); ctx.stroke();
    } else { // sling overhead
      ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(16, -2); ctx.quadraticCurveTo(24, -20, 14, -26); ctx.stroke();
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath(); ctx.arc(14, -26, 4.5, 0, 7); ctx.fill();
    }
  } else if (cls === 'spear' || cls === 'raider') {
    body(cls === 'spear' ? 20 : 19, 32, c.color);
    head(-15, 9.5, () => {
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.arc(0, -17, 10, Math.PI, 0); ctx.fill(); // helmet / hair
    });
    arm(6, 0, 15, 4); arm(-6, 0, -13, 8);
    if (cls === 'spear') {
      ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(15, 16); ctx.lineTo(19, -30); ctx.stroke();
      ctx.fillStyle = '#cfd6dd';
      ctx.beginPath(); ctx.moveTo(19, -38); ctx.lineTo(15.5, -28); ctx.lineTo(22.5, -28); ctx.closePath(); ctx.fill();
      // rattan shield
      ctx.fillStyle = '#b08a4e';
      ctx.beginPath(); ctx.ellipse(-14, 6, 9, 15, 0.15, 0, 7); ctx.fill();
      ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(-14, 6, 9, 15, 0.15, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-14, 6, 4.5, 8, 0.15, 0, 7); ctx.stroke();
    } else { // axe
      ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(13, 12); ctx.lineTo(20, -18); ctx.stroke();
      ctx.fillStyle = '#b9c1c9';
      ctx.beginPath();
      ctx.moveTo(20, -20); ctx.quadraticCurveTo(33, -14, 30, -2);
      ctx.quadraticCurveTo(24, -8, 19, -6); ctx.closePath(); ctx.fill();
    }
  } else if (cls === 'shaman' || cls === 'darkshaman') {
    // robe (triangle) + mask + staff
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(15, 24); ctx.lineTo(-15, 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(7, 24); ctx.lineTo(-7, 24); ctx.closePath(); ctx.fill();
    head(-15, 9, () => {
      ctx.fillStyle = cls === 'shaman' ? '#f2e6c9' : '#3a3f4a';
      ctx.beginPath(); ctx.ellipse(1, -15, 8, 10, 0, 0, 7); ctx.fill(); // mask
      ctx.fillStyle = cls === 'shaman' ? '#c94f4f' : '#5fd9c9';
      ctx.beginPath(); ctx.arc(4, -17, 1.8, 0, 7); ctx.fill();
      ctx.strokeStyle = c.dark; ctx.lineWidth = 3;
      for (const dx of [-6, 0, 6]) {
        ctx.beginPath(); ctx.moveTo(dx, -24); ctx.lineTo(dx * 1.5, -33); ctx.stroke();
      }
    });
    arm(6, 2, 15, -4);
    ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(16, 20); ctx.lineTo(16, -26); ctx.stroke();
    ctx.fillStyle = cls === 'shaman' ? '#7ee08a' : '#5fd9c9';
    ctx.beginPath(); ctx.arc(16, -29, 5.5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(14, -31, 1.8, 0, 7); ctx.fill();
  } else if (cls === 'trapper') {
    body(17, 29, c.color);
    head(-14, 9, () => { // hood
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.arc(0, -14, 11.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-11, -14); ctx.lineTo(-8, -2); ctx.lineTo(-3, -12); ctx.closePath(); ctx.fill();
    });
    arm(5, 0, 15, 6); arm(-5, 0, -12, 10);
    // coiled net in hand
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.ellipse(17, 10, 7 - i * 1.6, 9 - i * 1.6, 0.3, 0, 7); ctx.stroke();
    }
    ctx.strokeStyle = '#cfd6dd'; ctx.lineWidth = 2.6; // knife
    ctx.beginPath(); ctx.moveTo(-12, 10); ctx.lineTo(-19, 3); ctx.stroke();
  } else if (cls === 'brute') {
    body(30, 38, c.color);
    ctx.fillStyle = c.dark; ctx.fillRect(-15, 8, 30, 7);
    head(-20, 10.5, () => {
      ctx.fillStyle = '#3a2a1a';
      ctx.beginPath(); ctx.arc(0, -23, 11, Math.PI, 0); ctx.fill();
    });
    arm(12, -2, 24, 8, skin, 8); arm(-12, -2, -20, 12, skin, 8);
    ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 5; // club
    ctx.beginPath(); ctx.moveTo(24, 10); ctx.lineTo(30, -22); ctx.stroke();
    ctx.fillStyle = '#8a6238';
    ctx.beginPath(); ctx.ellipse(31, -27, 7, 11, 0.25, 0, 7); ctx.fill();
  } else if (cls === 'chief') {
    body(21, 34, c.color);
    ctx.fillStyle = '#8a2c2c'; ctx.fillRect(-10.5, 10, 21, 6);
    head(-16, 9.5, () => { // tall feather headdress
      ctx.fillStyle = '#8a2c2c'; ctx.fillRect(-10, -22, 20, 6);
      const cols = ['#e84f4f', '#f2b13d', '#4bb3e8', '#7ee08a', '#e87ab0'];
      cols.forEach((col, i) => {
        ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = 'round';
        const dx = -10 + i * 5;
        ctx.beginPath(); ctx.moveTo(dx, -22); ctx.lineTo(dx * 1.7, -42 + Math.abs(i - 2) * 4); ctx.stroke();
      });
    });
    arm(7, 0, 17, -4); arm(-7, 0, -14, 8);
    ctx.strokeStyle = '#cfd6dd'; ctx.lineWidth = 3.2; // wavy kris
    ctx.beginPath();
    ctx.moveTo(17, -4);
    ctx.quadraticCurveTo(23, -12, 19, -18);
    ctx.quadraticCurveTo(25, -24, 21, -31);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBoardUnit(ctx, view, unit, time) {
  const pos = view.visual.get(unit.id) || tileCenter(unit.x, unit.y);
  const c = CLASSES[unit.cls];
  const isActive = view.state.activeId === unit.id;
  const done = view.doneIds.has(unit.id);
  // team ring
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y + 24, 24, 8, 0, 0, 7);
  ctx.fillStyle = unit.side === 'player' ? 'rgba(70,170,255,0.4)' : 'rgba(255,80,60,0.4)';
  ctx.fill();
  ctx.strokeStyle = isActive ? '#ffe873' : unit.side === 'player' ? '#6fc3ff' : '#ff8a70';
  ctx.lineWidth = isActive ? 3.4 : 2;
  ctx.stroke();
  if (isActive) {
    const bounce = Math.abs(Math.sin(time / 260)) * 6;
    text(ctx, '▼', pos.x, pos.y - 52 - bounce, 20, '#ffe873', 'center', 900);
  }
  ctx.save();
  if (done && unit.side === 'player') ctx.globalAlpha = 0.62;
  if (view.flash.get(unit.id) > time) {
    ctx.shadowColor = '#ff5544'; ctx.shadowBlur = 18;
  }
  drawUnitFigure(ctx, unit.cls, pos.x, pos.y - 4, c.big ? 1.26 : c.boss ? 1.18 : 1.08,
    unit.side === 'player' ? 1 : -1, time + unit.id * 300);
  ctx.restore();
  // HP bar
  const bw = 46, bx = pos.x - bw / 2, by = pos.y + 30;
  rr(ctx, bx - 1, by - 1, bw + 2, 8, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  rr(ctx, bx, by, bw * frac, 6, 3);
  ctx.fillStyle = frac > 0.5 ? '#6fe06f' : frac > 0.25 ? '#f2c13d' : '#f25555';
  ctx.fill();
  if (unit.shield > 0) {
    rr(ctx, bx, by - 4, bw * Math.min(1, unit.shield / 12), 3.4, 2);
    ctx.fillStyle = '#9fd8ff'; ctx.fill();
  }
  text(ctx, `${unit.hp}`, pos.x, by + 3.4, 10.5, '#ffffff', 'center', 800);
  // status icons + level pips
  const icons = [];
  if (unit.poison > 0) icons.push('☠');
  if (unit.rooted) icons.push('🪢');
  if (unit.defending) icons.push('🛡');
  if (icons.length) text(ctx, icons.join(''), pos.x + 22, pos.y - 34, 15, '#fff', 'left');
  if (unit.level > 1) text(ctx, '★'.repeat(unit.level - 1), pos.x - 22, pos.y - 34, 13, '#ffe873', 'right');
  if (c.boss) text(ctx, '👑', pos.x, pos.y - 62, 17, '#fff', 'center');
}

// ---------- battle screen ----------
function drawBattle(ctx, view, time) {
  const { state } = view;
  // jungle backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#17301d'); grad.addColorStop(1, '#0d2013');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { // distant canopy blobs
    ctx.fillStyle = `rgba(30,70,38,${0.25 + hash(i, 3, 1) * 0.3})`;
    ctx.beginPath();
    ctx.arc(hash(i, 1, 2) * W, hash(i, 2, 3) * 90, 40 + hash(i, 4, 5) * 70, 0, 7);
    ctx.fill();
  }

  // top bar: map, objective, round
  panel(ctx, 20, 12, 1240, 58);
  text(ctx, '🌿 PASUKAN RIMBA', 40, 41, 24, '#ffe9a8', 'left', 900);
  text(ctx, state.map.title, 330, 30, 19, '#eef6e4', 'left', 800);
  text(ctx, `🎯 Tujuan: ${state.map.objective}`, 330, 54, 16.5, '#bfe3a8');
  const foesLeft = state.units.filter((u) => u.alive && u.side === 'enemy').length;
  text(ctx, `Ronde ${state.round}`, 880, 30, 19, '#eef6e4', 'center', 800);
  text(ctx, `Musuh tersisa: ${foesLeft}`, 880, 54, 16, '#ffb3a0', 'center');
  button(ctx, view, 'help', 1010, 22, 108, 38, '❓ Bantuan', { size: 15 });
  button(ctx, view, 'mute', 1130, 22, 108, 38, view.muted ? '🔇 Senyap' : '🔊 Suara', { size: 15 });

  drawTerrain(ctx, state, time);

  // traps (visible to the player: they are ours)
  for (const trap of state.traps) {
    const c = tileCenter(trap.x, trap.y);
    ctx.strokeStyle = '#ffd7ec'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(c.x, c.y + 14, 15, 7, 0, 0, 7); ctx.stroke();
    text(ctx, '🪤', c.x, c.y + 2, 17, '#fff', 'center');
  }

  // highlights
  const { tile } = BOARD;
  if (view.moveTiles) {
    for (const t of view.moveTiles.values()) {
      if (unitAt(state, t.x, t.y) && !(t.x === view.activePos?.x && t.y === view.activePos?.y)) continue;
      const px = BOARD.x + t.x * tile, py = BOARD.y + t.y * tile;
      ctx.fillStyle = 'rgba(90,180,255,0.30)';
      ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(160,220,255,0.8)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, tile - 5, tile - 5);
    }
  }
  if (view.abilityTiles) {
    for (const t of view.abilityTiles) {
      const px = BOARD.x + t.x * tile, py = BOARD.y + t.y * tile;
      ctx.fillStyle = 'rgba(200,120,255,0.32)';
      ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(225,180,255,0.9)'; ctx.lineWidth = 1.8;
      ctx.strokeRect(px + 2.5, py + 2.5, tile - 5, tile - 5);
    }
  }
  // attackable enemies: red ring + crosshair
  for (const u of view.attackable || []) {
    const pos = view.visual.get(u.id) || tileCenter(u.x, u.y);
    const pulse = 3 + Math.sin(time / 200) * 2;
    ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(pos.x, pos.y - 4, 27 + pulse, 0, 7); ctx.stroke();
    text(ctx, '⚔', pos.x + 26, pos.y - 30, 17, '#ffb0a0', 'center');
  }
  // path preview dots
  if (view.pathPreview?.length) {
    ctx.fillStyle = '#ffe873';
    for (const step of view.pathPreview) {
      const c = tileCenter(step.x, step.y);
      ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, 7); ctx.fill();
    }
  }
  // hover tile
  if (view.hoverTile) {
    const px = BOARD.x + view.hoverTile.x * tile, py = BOARD.y + view.hoverTile.y * tile;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    ctx.strokeRect(px + 1.5, py + 1.5, tile - 3, tile - 3);
  }
  // rain area preview
  if (view.rainPreview) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const px = BOARD.x + (view.rainPreview.x + dx) * tile;
      const py = BOARD.y + (view.rainPreview.y + dy) * tile;
      ctx.fillStyle = 'rgba(255,90,60,0.30)';
      ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
    }
  }

  // units, back row first
  const alive = state.units.filter((u) => u.alive)
    .sort((a, b) => (view.visual.get(a.id)?.y ?? a.y) - (view.visual.get(b.id)?.y ?? b.y));
  for (const u of alive) drawBoardUnit(ctx, view, u, time);

  // projectiles
  for (const p of view.projectiles) {
    const t = Math.min(1, p.t / p.dur);
    const x = p.x1 + (p.x2 - p.x1) * t;
    const y = p.y1 + (p.y2 - p.y1) * t - Math.sin(t * Math.PI) * 46;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(p.y2 - p.y1, p.x2 - p.x1));
    ctx.strokeStyle = p.kind === 'heal' ? '#7ee08a' : '#e8dcc0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
    ctx.fillStyle = p.kind === 'heal' ? '#b8ffc4' : '#ffb3a0';
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(6, -4); ctx.lineTo(6, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // particles
  for (const p of view.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.dur);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawTurnOrder(ctx, view, time);
  drawSidePanel(ctx, view, time);
  drawFloats(ctx, view);
  if (view.banner) {
    ctx.fillStyle = 'rgba(8,20,10,0.55)';
    ctx.fillRect(0, 300, W, 110);
    text(ctx, view.banner, W / 2, 355, 46, '#ffe9a8', 'center', 900);
  }
}

function drawTurnOrder(ctx, view, time) {
  const { state } = view;
  panel(ctx, 20, 592, 698, 112);
  text(ctx, 'URUTAN GILIRAN', 38, 612, 14, '#bfe3a8', 'left', 800);
  text(ctx, '▶ berikutnya', 700, 612, 13, '#8fb884', 'right');
  const order = view.orderIds.map((id) => state.units.find((u) => u.id === id)).filter((u) => u && u.alive);
  const chipW = Math.min(74, 662 / Math.max(1, order.length));
  order.forEach((u, i) => {
    const x = 34 + i * chipW;
    const isActive = state.activeId === u.id;
    const done = view.doneIds.has(u.id);
    rr(ctx, x, 626, chipW - 6, 66, 9);
    ctx.fillStyle = isActive ? 'rgba(255,232,115,0.30)'
      : u.side === 'player' ? 'rgba(70,140,220,0.28)' : 'rgba(220,80,60,0.28)';
    ctx.fill();
    ctx.strokeStyle = isActive ? '#ffe873' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = isActive ? 3 : 1.4; ctx.stroke();
    ctx.save();
    if (done) ctx.globalAlpha = 0.45;
    drawUnitFigure(ctx, u.cls, x + (chipW - 6) / 2, 652, 0.62, u.side === 'player' ? 1 : -1, time, { still: true });
    ctx.restore();
    const frac = Math.max(0, u.hp / u.maxHp);
    rr(ctx, x + 6, 680, chipW - 18, 5, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill();
    rr(ctx, x + 6, 680, (chipW - 18) * frac, 5, 2);
    ctx.fillStyle = frac > 0.5 ? '#6fe06f' : frac > 0.25 ? '#f2c13d' : '#f25555';
    ctx.fill();
    if (isActive) text(ctx, '▼', x + (chipW - 6) / 2, 620, 13, '#ffe873', 'center', 900);
  });
}

function unitCard(ctx, view, unit, x, y, w) {
  const c = CLASSES[unit.cls];
  panel(ctx, x, y, w, 118, unit.side === 'player' ? 'rgba(18,38,52,0.92)' : 'rgba(52,22,18,0.92)');
  drawUnitFigure(ctx, unit.cls, x + 48, y + 58, 1.05, unit.side === 'player' ? 1 : -1, view.time, { still: true });
  text(ctx, `${unit.name}${unit.level > 1 ? ' ' + '★'.repeat(unit.level - 1) : ''}`,
    x + 92, y + 26, 23, '#ffffff', 'left', 900);
  text(ctx, `${c.name} • ${c.weapon}`, x + 92, y + 52, 15.5, '#cfe6bd');
  // HP bar
  rr(ctx, x + 92, y + 66, w - 116, 15, 5);
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  rr(ctx, x + 92, y + 66, (w - 116) * frac, 15, 5);
  ctx.fillStyle = frac > 0.5 ? '#6fe06f' : frac > 0.25 ? '#f2c13d' : '#f25555';
  ctx.fill();
  text(ctx, `HP ${unit.hp}/${unit.maxHp}${unit.shield ? `  +🛡${unit.shield}` : ''}`,
    x + 92 + (w - 116) / 2, y + 74, 14, '#ffffff', 'center', 800);
  const bits = [`👣 Gerak ${unit.mp}`, `⚔ Luka ${c.dmg[0]}–${c.dmg[1]}`,
    `🎯 Jarak ${c.range[0]}–${c.range[1]}`, `⚡ Cepat ${unit.spd}`];
  if (unit.poison) bits.push('☠ Beracun');
  if (unit.rooted) bits.push('🪢 Terikat');
  text(ctx, bits.join('   '), x + 24, y + 102, 15, '#e6f2d8');
}

function drawSidePanel(ctx, view, time) {
  const { state } = view;
  const x = 732, w = 528;
  const focus = view.focusUnit;
  if (focus) unitCard(ctx, view, focus, x, 84, w);
  else panel(ctx, x, 84, w, 118);

  // forecast / terrain / hint box
  panel(ctx, x, 212, w, 150);
  if (view.forecast) {
    const f = view.forecast;
    text(ctx, `⚔ Ramalan serangan: ${f.attackerName} → ${f.defenderName}`, x + 20, 236, 18, '#ffe9a8', 'left', 800);
    text(ctx, `Peluang kena  ${f.hit}%`, x + 20, 268, 21, f.hit >= 75 ? '#8fe88f' : f.hit >= 55 ? '#f2c13d' : '#ff9a8a', 'left', 900);
    text(ctx, `Luka  ${f.lo}–${f.hi}${f.kill ? '  💀 MATI' : ''}`, x + 258, 268, 20, '#ffffff', 'left', 900);
    text(ctx, `Kritis ${f.crit}% (luka ×1,5)`, x + 20, 298, 16, '#cfe6bd');
    text(ctx, f.counter ? '⚠ Musuh membalas!' : '✓ Tanpa balasan',
      x + 258, 298, 16, f.counter ? '#ffb3a0' : '#8fe88f');
    if (f.reasons.length) {
      text(ctx, `Medan: ${f.reasons.join(' • ')}`, x + 20, 328, 15.5, '#bfe3a8');
    }
    text(ctx, 'Klik musuh untuk menyerang, klik kanan/Esc untuk batal.', x + 20, 348, 14, '#8fb884');
  } else if (view.terrainInfo) {
    const t = view.terrainInfo;
    text(ctx, `🌿 Medan: ${t.name}`, x + 20, 236, 19, '#ffe9a8', 'left', 800);
    text(ctx, t.hint || 'Medan biasa, tanpa efek khusus.', x + 20, 268, 17, '#eef6e4');
    if (t.unit) text(ctx, `Ditempati ${t.unit.name} (${CLASSES[t.unit.cls].name})`, x + 20, 298, 16, '#cfe6bd');
    (view.hint || '').split('\n').forEach((line, i) => text(ctx, line, x + 20, 332 + i * 22, 15, '#bfe3a8'));
  } else {
    text(ctx, view.hintTitle || 'Giliran pasukanmu', x + 20, 236, 19, '#ffe9a8', 'left', 800);
    const lines = (view.hint || '').split('\n');
    lines.forEach((line, i) => text(ctx, line, x + 20, 268 + i * 26, 16.5, '#eef6e4'));
  }

  // action buttons
  const active = state.units.find((u) => u.id === state.activeId);
  const myTurn = active && active.side === 'player' && !view.busy && !state.over;
  const ab = active ? CLASSES[active.cls].ability : null;
  if (ab) {
    const ready = myTurn && !state.acted && active.cd === 0;
    button(ctx, view, 'ability', x, 374, 256, 54,
      `${view.mode === 'ability' ? '✦ ' : ''}${ab.name}${active.cd > 0 ? ` (${active.cd})` : ''}`,
      { disabled: !ready, fill: view.mode === 'ability' ? '#6a3d8a' : '#4a2c66', hot: '#7d4da3', size: 17 });
    text(ctx, ab.desc, x + 4, 446, 13.5, '#b9a8d8');
  }
  button(ctx, view, 'defend', x + 272, 374, 256, 54, '🛡 Bertahan',
    { disabled: !(myTurn && !state.acted), size: 17 });
  button(ctx, view, 'endturn', x, 462, 528, 56,
    myTurn ? `⏭ Akhiri giliran ${active.name}  (Spasi)` : '⏳ Giliran musuh…',
    { disabled: !myTurn, fill: '#7a5a1d', hot: '#9a7428', size: 19 });

  // battle log
  panel(ctx, x, 530, w, 174);
  text(ctx, '📜 Catatan pertempuran', x + 20, 550, 15, '#bfe3a8', 'left', 800);
  const lines = state.log.slice(-6);
  lines.forEach((line, i) => {
    text(ctx, line.text, x + 20, 578 + i * 21, 15,
      line.kind === 'good' ? '#a8e8a0' : line.kind === 'bad' ? '#ffb3a0' : '#d8e8cc');
  });
}

function drawFloats(ctx, view) {
  for (const f of view.floats) {
    const t = f.t / f.dur;
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    const size = f.kind === 'crit' || f.kind === 'level' ? 27 : 22;
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    const y = f.y - t * 54;
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = { dmg: '#ffd7a8', crit: '#ffe873', miss: '#cfd8dc', heal: '#8fe88f',
      poison: '#c8a8ff', shield: '#9fd8ff', level: '#ffe873' }[f.kind] || '#ffffff';
    ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
}

// ---------- other screens ----------
function backdrop(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1d4226'); grad.addColorStop(0.6, '#14301c'); grad.addColorStop(1, '#0b1f11');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(34,84,44,${0.3 + hash(i, 7, 1) * 0.35})`;
    ctx.beginPath();
    ctx.arc(hash(i, 1, 9) * W, hash(i, 2, 8) * H * 0.5, 46 + hash(i, 4, 6) * 90, 0, 7);
    ctx.fill();
  }
  // fireflies
  for (let i = 0; i < 26; i++) {
    const fx = (hash(i, 11, 3) * W + Math.sin(time / 900 + i * 2) * 26 + W) % W;
    const fy = 90 + hash(i, 12, 4) * 520 + Math.cos(time / 1100 + i) * 18;
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(time / 700 + i * 1.7));
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath(); ctx.arc(fx, fy, 2.6, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, view, time) {
  backdrop(ctx, time);
  text(ctx, '🌿 PASUKAN RIMBA 🌿', W / 2, 104, 72, '#ffe9a8', 'center', 900);
  text(ctx, 'Taktik bergiliran di hutan Nusantara — 4 pahlawan, 3 peta, 1 gerombolan perampok',
    W / 2, 156, 21, '#d8f0c4', 'center');
  const squad = [
    ['archer', 'Laras', 'Pemanah'], ['spear', 'Bima', 'Penombak'],
    ['shaman', 'Sari', 'Dukun'], ['trapper', 'Raka', 'Penjerat'],
  ];
  squad.forEach(([cls, name, job], i) => {
    const x = 300 + i * 228;
    panel(ctx, x - 96, 196, 192, 196, 'rgba(14,34,20,0.85)');
    drawUnitFigure(ctx, cls, x, 286, 1.9, 1, time + i * 400);
    text(ctx, name, x, 348, 24, '#ffffff', 'center', 900);
    text(ctx, job, x, 374, 17, '#bfe3a8', 'center');
  });
  panel(ctx, 240, 420, 800, 128);
  const lines = [
    '🖱 Klik petak biru untuk bergerak, klik musuh berlingkar merah untuk menyerang.',
    '🌿 Semak melindungi, sungai memperlambat, bukit memperpanjang jarak tembak.',
    '⚡ Urutan giliran menurut kecepatan — ramalan serangan selalu menunjukkan alasannya.',
    '🏆 Menangkan 3 peta berurutan, pilih peningkatan di antaranya. Yang tumbang terluka permanen!',
  ];
  lines.forEach((line, i) => text(ctx, line, 280, 448 + i * 28, 17.5, '#eef6e4'));
  button(ctx, view, 'start', W / 2 - 170, 574, 340, 66, '⚔  MULAI BERTEMPUR', { size: 24, fill: '#7a5a1d', hot: '#9a7428' });
  text(ctx, 'Keyboard: panah/WASD kursor • Enter pilih • Tab unit berikut • 1 kemampuan • Spasi akhiri giliran • H bantuan • M senyap',
    W / 2, 678, 15, '#8fb884', 'center');
}

function drawUpgrade(ctx, view, time) {
  backdrop(ctx, time);
  text(ctx, '🏆 PETA DIMENANGKAN!', W / 2, 92, 54, '#ffe9a8', 'center', 900);
  text(ctx, view.upgradeSubtitle || '', W / 2, 142, 20, '#d8f0c4', 'center');
  const s = view.state.stats;
  panel(ctx, 270, 168, 740, 64);
  text(ctx, `⚔ Luka diberikan ${s.dealt}    💀 Musuh tumbang ${s.kills}    🌿 Penyembuhan ${s.heals}    🩸 Luka diterima ${s.taken}`,
    W / 2, 200, 17.5, '#eef6e4', 'center', 700);
  // surviving squad
  view.state.units.filter((u) => u.side === 'player').forEach((u, i) => {
    const x = 380 + i * 178;
    ctx.save();
    if (!u.alive) ctx.globalAlpha = 0.35;
    drawUnitFigure(ctx, u.cls, x, 292, 1.25, 1, time + i * 300, { still: !u.alive });
    ctx.restore();
    text(ctx, u.alive ? `${u.name}  HP ${u.hp}/${u.maxHp}` : `${u.name} terluka! -4 HP maks`,
      x, 338, 15.5, u.alive ? '#eef6e4' : '#ffb3a0', 'center', 700);
  });
  text(ctx, 'Pilih satu peningkatan untuk peta berikutnya:', W / 2, 384, 21, '#ffe9a8', 'center', 800);
  view.upgradeChoices.forEach((up, i) => {
    const x = 190 + i * 316, y = 414, w = 284, h = 196;
    const hover = view.mouse.x >= x && view.mouse.x <= x + w && view.mouse.y >= y && view.mouse.y <= y + h;
    panel(ctx, x, y, w, h, hover ? 'rgba(46,84,40,0.95)' : 'rgba(16,40,24,0.92)');
    text(ctx, up.icon, x + w / 2, y + 52, 46, '#fff', 'center');
    text(ctx, up.name, x + w / 2, y + 102, 20, '#ffe9a8', 'center', 900);
    // wrap desc
    const words = up.desc.split(' ');
    let line = '', ly = y + 134;
    for (const word of words) {
      if ((line + word).length > 30) { text(ctx, line.trim(), x + w / 2, ly, 15.5, '#d8f0c4', 'center'); ly += 22; line = ''; }
      line += word + ' ';
    }
    if (line.trim()) text(ctx, line.trim(), x + w / 2, ly, 15.5, '#d8f0c4', 'center');
    view.clickables.push({ id: 'upgrade:' + up.id, x, y, w, h });
  });
}

function drawEnd(ctx, view, time, won) {
  backdrop(ctx, time);
  text(ctx, won ? '👑 RIMBA KEMBALI DAMAI!' : '💀 PASUKAN TUMBANG…', W / 2, 150, 58,
    won ? '#ffe9a8' : '#ffb3a0', 'center', 900);
  text(ctx, won
    ? 'Kepala perampok jatuh dan hutan bernapas lagi. Laras, Bima, Sari dan Raka pulang sebagai legenda.'
    : 'Gerombolan perampok menguasai hutan… untuk sekarang. Susun strategi baru dan coba lagi!',
    W / 2, 212, 20, '#d8f0c4', 'center');
  const squad = [['archer', 'Laras'], ['spear', 'Bima'], ['shaman', 'Sari'], ['trapper', 'Raka']];
  squad.forEach(([cls, name], i) => {
    const x = 380 + i * 178;
    drawUnitFigure(ctx, cls, x, 330, 1.7, 1, time + i * 350, { still: !won });
    text(ctx, name, x, 402, 20, '#ffffff', 'center', 800);
  });
  const s = view.campaignStats;
  panel(ctx, 340, 436, 600, 64);
  text(ctx, `⚔ Luka diberikan ${s.dealt}    💀 Musuh tumbang ${s.kills}    🌿 Penyembuhan ${s.heals}`,
    W / 2, 468, 19, '#eef6e4', 'center', 700);
  button(ctx, view, 'restart', W / 2 - 170, 540, 340, 64, '↻  MAIN LAGI DARI AWAL', { size: 21, fill: '#7a5a1d', hot: '#9a7428' });
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(5,14,8,0.78)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 240, 70, 800, 580, 'rgba(14,34,20,0.97)');
  text(ctx, '❓ Cara bermain Pasukan Rimba', W / 2, 116, 32, '#ffe9a8', 'center', 900);
  const lines = [
    ['Giliran', 'Unit bertindak bergantian menurut kecepatan (bar di bawah).'],
    ['', 'Dalam gilirannya unit boleh bergerak lalu bertindak sekali.'],
    ['Bergerak', 'Klik petak biru. Sungai & bukit memakan 2 gerak.'],
    ['Menyerang', 'Klik musuh berlingkar merah. Ramalan menunjukkan peluang'],
    ['', 'kena, luka, kritis, balasan musuh dan efek medan — sebelum kamu klik.'],
    ['Kemampuan', 'Tiap pahlawan punya satu: Hujan Panah, Tusuk Tembus,'],
    ['', 'Ramuan Sembuh, Pasang Jerat. Ada masa tunggu (cooldown).'],
    ['Bertahan', '+4 perisai, luka masuk separuh, lebih sulit dikenai.'],
    ['Medan', '🌿 Semak: -25% kena, -2 luka.  ▲ Bukit: +1 jarak, +10% kena.'],
    ['', '🌊 Sungai: lambat, -10% akurasi.  🌳 Pohon & batu: terhalang.'],
    ['Status', '☠ Racun: 3 luka tiap giliran.  🪢 Jerat: 7 luka + terikat.'],
    ['Kampanye', '3 peta berurutan. Menang → pilih 1 dari 3 peningkatan.'],
    ['', 'Pahlawan yang tumbang terluka: -4 HP maksimum selamanya.'],
    ['Keyboard', 'Panah/WASD kursor, Enter pilih, Tab unit berikut,'],
    ['', '1 kemampuan, Spasi akhiri giliran, Esc batal, M senyap.'],
  ];
  lines.forEach(([head, body], i) => {
    if (head) text(ctx, head, 300, 166 + i * 29, 17, '#ffe9a8', 'left', 800);
    text(ctx, body, 440, 166 + i * 29, 17, '#eef6e4');
  });
  button(ctx, view, 'closehelp', W / 2 - 110, 592, 220, 48, 'Tutup (H)', { size: 18 });
}

export function draw(ctx, view) {
  view.clickables = [];
  const time = view.time;
  if (view.screen === 'title') drawTitle(ctx, view, time);
  else if (view.screen === 'battle') drawBattle(ctx, view, time);
  else if (view.screen === 'upgrade') drawUpgrade(ctx, view, time);
  else if (view.screen === 'won') drawEnd(ctx, view, time, true);
  else if (view.screen === 'lost') drawEnd(ctx, view, time, false);
  if (view.help) drawHelp(ctx, view);
}
