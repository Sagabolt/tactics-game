[![made for make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Play on make.fun](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/badge/play)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Entry on make.fun](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/badge/entry)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![make.fun bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/badge/bounty)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Sagabolt/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Sagabolt/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

# 🌿 Pasukan Rimba — Jungle Squad Tactics

A complete turn-based tactics campaign in the Indonesian jungle. Four
heroes — Laras the archer, Bima the spearman, Sari the shaman and Raka
the trapper — fight a robber gang across three sequential maps: a river
crossing, a dense-forest ambush where only the chief must fall, and a
rocky summit last stand. Every unit acts in individual initiative order,
terrain changes the plan, and every attack is forecast before you commit.

## How to play

- **Move & act** — on a hero's turn, click a blue tile to move (path
  preview dots show the route), then click a red-ringed enemy to attack.
  You may also move after acting, archer hit-and-run style.
- **Forecast first** — hovering an enemy shows hit chance, damage band,
  crit chance, whether they counterattack, and every terrain modifier by
  name, so a miss always has a visible reason in the battle log.
- **Terrain matters** — 🌿 bush is cover (-25% to be hit, -2 damage),
  🌊 river is slow (2 movement, -10% accuracy), ▲ hill stretches ranged
  weapons by +1 and adds +10% accuracy, trees and rocks block movement.
- **Abilities with cooldowns** — Hujan Panah (3×3 arrow rain), Tusuk
  Tembus (piercing spear through two tiles), Ramuan Sembuh (heal), and
  Pasang Jerat (a trap that wounds and roots whoever steps on it).
  Sari's blowpipe also poisons; anyone can **Bertahan** (defend) for a
  shield and halved damage.
- **Enemy AI** — raiders, slingers, a brute, a poison-and-heal dark
  shaman and the feather-headdressed chief evaluate every reachable tile
  and attack for expected damage, kills, cover and counterattack risk.
- **Campaign** — win a map, choose 1 of 3 upgrades (sharpened spears,
  lighter sandals, thicker potions…), and march on. A hero who falls is
  wounded for good: -4 max HP on every later map. Progress auto-saves.
- **Keyboard** — arrows/WASD move the cursor, Enter selects, Tab cycles
  heroes, 1 ability, 2 defend, Space ends the turn, H help, M mute.
  All sound is synthesized WebAudio: jungle birdsong, bow twangs, spear
  thuds and heal chimes, with no audio files.

## Tech

Plain static files, fully offline, no libraries and no network requests:
`game/index.html` + ES modules in `game/src/` (`data` — terrain, classes,
maps, upgrades; `logic` — pure battle rules, forecasts, status effects;
`ai` — the evaluating enemy brain, also used by the playtest bot;
`render` — canvas art and every screen; `audio` — WebAudio synth;
`main` — input, campaign flow, animation playback). `main.ts` (Node 22,
standard library only) copies `game/` and `screenshots/` to `/output`
and writes the make.fun `dossier.json` with the vendored library in
`vendor/makefun-game.ts`.

Run locally: `node serve.ts`, then open http://localhost:8080.
Screenshot scenes: `?shot=play|attack|terrain|victory&seed=7`.

## License

MIT — see `LICENSE`.
