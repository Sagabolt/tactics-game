// Pasukan Rimba — data: terrain, unit classes, the three campaign maps and
// between-map upgrades. Pure data, no DOM, so logic tests can import it.

export const GRID_W = 11;
export const GRID_H = 8;

// Terrain: move = movement-point cost to enter (Infinity = blocked),
// cover = hit-chance penalty for anyone shooting at a unit standing here,
// dmgCut = flat damage reduction, rangeBonus/hitBonus = attacker bonuses.
export const TERRAIN = {
  '.': { name: 'Padang rumput', move: 1, cover: 0, dmgCut: 0 },
  f: { name: 'Padang bunga', move: 1, cover: 0, dmgCut: 0 },
  b: { name: 'Semak rimbun', move: 1, cover: 25, dmgCut: 2, hint: 'Perlindungan: -25% kena, -2 luka' },
  '~': { name: 'Sungai', move: 2, cover: 0, dmgCut: 0, wet: true, hint: 'Lambat: 2 gerak, -10% akurasi' },
  '=': { name: 'Jembatan bambu', move: 1, cover: 0, dmgCut: 0 },
  '^': { name: 'Bukit', move: 2, cover: 10, dmgCut: 0, rangeBonus: 1, hitBonus: 10, hint: '+1 jarak, +10% akurasi, sedikit perlindungan' },
  T: { name: 'Pohon besar', move: Infinity, cover: 0, dmgCut: 0, hint: 'Terhalang' },
  R: { name: 'Batu cadas', move: Infinity, cover: 0, dmgCut: 0, hint: 'Terhalang' },
};

// Unit classes. range is [min, max] Manhattan distance for the basic attack.
// ability: one special action per class, with a cooldown in activations.
export const CLASSES = {
  archer: {
    name: 'Pemanah', weapon: 'Busur rotan', hp: 24, mp: 4, spd: 9,
    range: [2, 3], dmg: [8, 11], hit: 85, color: '#e8b34b', dark: '#8a5a1d',
    ability: { id: 'rain', name: 'Hujan Panah', cd: 3, range: [2, 4], desc: 'Hujani area 3x3: 5 luka ke semua musuh di dalamnya.' },
    blurb: 'Jarak jauh, rapuh. Bukit memperpanjang busurnya.',
  },
  spear: {
    name: 'Penombak', weapon: 'Tombak + perisai rotan', hp: 34, mp: 4, spd: 6,
    range: [1, 1], dmg: [8, 11], hit: 90, color: '#4bb3e8', dark: '#1d5a8a',
    ability: { id: 'pierce', name: 'Tusuk Tembus', cd: 2, range: [1, 2], desc: 'Tusukan lurus menembus 2 petak: luka penuh ke keduanya.' },
    blurb: 'Tembok depan pasukan. Selalu membalas serangan jarak dekat.',
  },
  shaman: {
    name: 'Dukun', weapon: 'Sumpit racun', hp: 22, mp: 4, spd: 7,
    range: [1, 2], dmg: [5, 7], hit: 85, color: '#7ee08a', dark: '#2c7a3a', poison: 2,
    ability: { id: 'heal', name: 'Ramuan Sembuh', cd: 1, range: [0, 3], desc: 'Pulihkan 14 HP kawan dalam jarak 3.' },
    blurb: 'Sumpitnya meracuni. Ramuannya menjaga pasukan tetap hidup.',
  },
  trapper: {
    name: 'Penjerat', weapon: 'Pisau + jaring', hp: 27, mp: 5, spd: 8,
    range: [1, 2], dmg: [7, 9], hit: 88, color: '#e87ab0', dark: '#8a2c5a',
    ability: { id: 'trap', name: 'Pasang Jerat', cd: 2, range: [1, 1], desc: 'Jerat di petak sebelah: musuh yang menginjak kena 7 luka + terikat.' },
    blurb: 'Paling lincah. Jeratnya menghentikan raksasa sekalipun.',
  },
  raider: {
    name: 'Perampok', weapon: 'Kapak', hp: 24, mp: 4, spd: 6,
    range: [1, 1], dmg: [6, 9], hit: 82, color: '#c94f4f', dark: '#6e2222',
    blurb: 'Perampok hutan bersenjata kapak.',
  },
  slinger: {
    name: 'Pengumban', weapon: 'Umban batu', hp: 18, mp: 4, spd: 8,
    range: [2, 3], dmg: [6, 9], hit: 80, color: '#d97b4f', dark: '#7a3a1d',
    blurb: 'Melempar batu dari jauh, cepat tapi rapuh.',
  },
  brute: {
    name: 'Raksasa Rimba', weapon: 'Gada kayu', hp: 38, mp: 3, spd: 4,
    range: [1, 1], dmg: [9, 12], hit: 75, color: '#a04fd9', dark: '#55227a', big: true,
    blurb: 'Lambat, tapi sekali gada mendarat pasukan goyah.',
  },
  darkshaman: {
    name: 'Dukun Gelap', weapon: 'Sumpit hitam', hp: 20, mp: 4, spd: 7,
    range: [1, 2], dmg: [6, 8], hit: 82, color: '#5fd9c9', dark: '#1d6e63', poison: 2,
    ability: { id: 'heal', name: 'Mantra Gelap', cd: 1, range: [0, 3], desc: 'Memulihkan kawannya.' },
    blurb: 'Meracuni dan menyembuhkan gerombolannya.',
  },
  chief: {
    name: 'Kepala Perampok', weapon: 'Keris + sumpit', hp: 40, mp: 4, spd: 7,
    range: [1, 2], dmg: [8, 12], hit: 85, color: '#f2d13d', dark: '#8a6d1d', boss: true,
    blurb: 'Pemimpin gerombolan. Makin terluka, makin ganas (+3 luka).',
  },
};

// The player's squad, in roster order. Names are the people's, classes the job.
export const SQUAD = [
  { cls: 'archer', name: 'Laras' },
  { cls: 'spear', name: 'Bima' },
  { cls: 'shaman', name: 'Sari' },
  { cls: 'trapper', name: 'Raka' },
];

// Three sequential maps. rows: terrain chars, 11 wide x 8 tall.
// spawns: [class, x, y] for enemies; squad starts at `start` in roster order.
export const MAPS = [
  {
    id: 'sungai',
    title: 'Peta 1 — Tepi Sungai',
    objective: 'Kalahkan semua perampok',
    goal: 'rout',
    intro: 'Perampok menghadang di seberang sungai. Gunakan semak untuk berlindung dan bukit untuk memanah lebih jauh!',
    rows: [
      '..b....b.T.',
      '.T..~~...b.',
      '....~~..^..',
      '.b..==....b',
      '....~~..T..',
      '..^.~~.....',
      '.f..~~.b.R.',
      '....~~....b',
    ],
    start: [[0, 2], [1, 3], [0, 4], [1, 5]],
    enemies: [
      ['raider', 8, 2], ['raider', 9, 4], ['slinger', 10, 1],
      ['raider', 7, 5], ['slinger', 9, 6],
    ],
  },
  {
    id: 'rimbun',
    title: 'Peta 2 — Hutan Rimbun',
    objective: 'Kalahkan Kepala Perampok',
    goal: 'boss',
    intro: 'Sarang gerombolan di hutan lebat. Tak perlu menghabisi semua — jatuhkan kepalanya! Hati-hati raksasa dan dukun gelap.',
    rows: [
      '.b.T...b.T.',
      '...b.R.....',
      '.T....b..b.',
      '..b..^^....',
      '....b^^.T..',
      '.R....b....',
      '..b.T....b.',
      '.f...b..T..',
    ],
    start: [[0, 3], [1, 4], [0, 5], [1, 2]],
    enemies: [
      ['raider', 6, 1], ['brute', 7, 4], ['darkshaman', 9, 2],
      ['slinger', 10, 5], ['raider', 8, 6], ['chief', 10, 3],
    ],
  },
  {
    id: 'puncak',
    title: 'Peta 3 — Puncak Batu',
    objective: 'Bersihkan puncak: kalahkan semua musuh',
    goal: 'rout',
    intro: 'Pertempuran terakhir di puncak berbatu. Raksasa Rimba menjaga kepala perampok yang sudah murka. Pasukan Rimba, maju!',
    rows: [
      '..R..^^..R.',
      '.b...^^.b..',
      '....R......',
      '.T..b..b.T.',
      '.....~~....',
      '.b...~~..b.',
      '....R~~....',
      '.f....=..f.',
    ],
    start: [[4, 7], [5, 6], [3, 7], [6, 7]],
    enemies: [
      ['brute', 3, 2], ['raider', 7, 2], ['slinger', 1, 1],
      ['slinger', 9, 1], ['raider', 2, 4], ['chief', 5, 0],
    ],
  },
];

// Between-map upgrade choices: pick 1 of 3. apply() mutates the party record.
export const UPGRADES = [
  { id: 'hp', icon: '❤', name: 'Bekal Daun Obat', desc: '+6 HP maksimum untuk seluruh pasukan, dan pulih penuh.', apply: (p) => { p.bonusHp += 6; } },
  { id: 'dmg', icon: '⚔', name: 'Mata Tombak Diasah', desc: '+2 luka untuk semua serangan pasukan.', apply: (p) => { p.bonusDmg += 2; } },
  { id: 'mp', icon: '👣', name: 'Sandal Anyaman Ringan', desc: '+1 gerak untuk seluruh pasukan di setiap giliran.', apply: (p) => { p.bonusMp += 1; } },
  { id: 'hit', icon: '🎯', name: 'Latihan Bidik Fajar', desc: '+8% akurasi semua serangan pasukan.', apply: (p) => { p.bonusHit += 8; } },
  { id: 'heal', icon: '🌿', name: 'Ramuan Lebih Kental', desc: 'Ramuan Sembuh Sari memulihkan +7 HP lagi.', apply: (p) => { p.bonusHeal += 7; } },
  { id: 'crit', icon: '💥', name: 'Titik Lemah Musuh', desc: 'Peluang kritis pasukan naik dari 10% menjadi 22%.', apply: (p) => { p.bonusCrit += 12; } },
];

export function freshParty() {
  return { bonusHp: 0, bonusDmg: 0, bonusMp: 0, bonusHit: 0, bonusHeal: 0, bonusCrit: 0, wounds: {}, taken: [] };
}
