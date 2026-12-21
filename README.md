# MadCuzDev Custom Prototype Arcade

Five playable, zero-CDN HTML5 Canvas & Web Audio prototypes tailored around combinatorial buildcraft, combat-driven automation, tactical swarms, arcade roguelites, and Roblox-style multi-layer incrementals.

**Live Arcade (GitHub Pages):** https://madcuzdev.github.io/madcuzdev-arcade/
**Live Mirror (Firebase Hosting):** https://madcuzdev-arcade-238f7.web.app

## Games Included

1. **RIFTFOUNDRY** (`games/riftfoundry/`) — Kinetic twin-stick ARPG + wireless battlefield micro-factories + 16 PoE-style socketed Circuit Chips + Extraction Beacons + 18-node Orbital Constellation.
2. **IRONLEGION: COUNTER-FORGE** (`games/ironlegion/`) — Real-time dual-lane Arcane Bridge arena battler + 10 custom-rendered unit archetypes + 5 Rival Commanders & Endless mode + 8 PoE-style Support Gems socketed onto unit cards.
3. **VOIDCORE BREAKER** (`games/voidcore/`) — Destructible layered hex-planetoid physics-mining incremental + 7×7 adjacency-buffed Modular Ship Grid + zoomable 33-node Constellation Web + deterministic Relic Forge.
4. **HELIOS BREACH** (`games/helios-breach/`) — Zero-clutter 16:9 Canvas endless arcade roguelite with Weapons & Ships, 24 stackable mods, 8 awakened duo synergies, 10 enemy classes, 3 unique Dyson Wardens, 5 draft rerolls, and Online 2-Player Co-op.
5. **RUNECORE INCREMENTAL** (`games/runecore/`) — Full walkable 2.5D Roblox-style floating island archipelago powered by `break_eternity.js` (`Decimal`), with 4 prestige layers, previous-layer automation, `% per second` passive scaling, trailing Kittens & Pets with 3-slot Lootbox gear loadouts, 18 always-active `1-in-N` Runes, mouse-wheel zoom, and a 6-channel Audio Mixer.

## Running Locally

Open `index.html` directly in your browser, or run the included zero-dependency static server:

```bash
node serve.js
# -> http://127.0.0.1:4173
```

## Deploying to Firebase Hosting

```bash
npx firebase-tools deploy --only hosting
```
