'use strict';

// Server/Host-authoritative 2-Player Online Co-op Engine for Helios Breach.
// Runs in Node.js (serve.js) OR directly in the Host browser (Firebase P2P/RTDB) at 60Hz physics,
// broadcasting compact 30Hz snapshots + reliable VFX/SFX events to connected pilots.
(function (root) {

const { sin, cos, abs, hypot, atan2, min, max, floor, round, random } = Math;
const pi = Math.PI;
const tau = 2 * pi;

const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const rnd = (a = 0, b = 1) => a + random() * (b - a);
const pick = a => a[floor(random() * a.length)];
const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);
const r1 = n => Math.round(n * 10) / 10;
const r2 = n => Math.round(n * 100) / 100;

const ACCENT = '#ffb84d';
const CYAN = '#4ef2ff';
const WHITE = '#f7faff';
const RED = '#ff4b6e';
const VIOLET = '#c678ff';
const EMERALD = '#4df5a8';

const CAPS = [
  4, 6, 5, 5, 6, 5, 5, 5, 5, 4, 4, 4,
  4, 4, 5, 4, 5, 4, 4, 4, 5, 4, 4, 4, 1, 4, 6
];
const ENDLESS_MODS = [1, 4, 5, 14, 26];
const NULL_DEAD_MODS = [0, 12, 14, 23];

const SYNERGIES = [
  { id: 'stormSwarm', a: 2, b: 3, name: 'STORM SWARM', desc: 'Slammer drones discharge Chain Arcs on impact', col: CYAN, summon: true },
  { id: 'sunbreaker', a: 1, b: 4, name: 'SUNBREAKER', desc: 'Piercing rails detonate every target they pass through', col: ACCENT, aoe: true, projectile: true },
  { id: 'bladeTempest', a: 6, b: 11, name: 'BLADE TEMPEST', desc: 'Dashing flings Orbit Blades outward in a massive ring', col: VIOLET },
  { id: 'seekerArc', a: 2, b: 8, name: 'ARC BARRAGE', desc: 'Seeker missiles split into lightning arcs on hit', col: CYAN, projectile: true },
  { id: 'prismShatter', a: 0, b: 12, name: 'PRISM SHATTER', desc: 'Ricocheting bolts split into 2 angled prism shards', col: CYAN, projectile: true },
  { id: 'eventHorizon', a: 9, b: 13, name: 'EVENT HORIZON', desc: 'Gravity Wells tether up to 3 foes & implode on collapse', col: VIOLET, aoe: true },
  { id: 'cometWake', a: 6, b: 16, name: 'COMET WAKE', desc: 'Dashing detonates all Corona Trail zones in solar bursts', col: ACCENT, aoe: true },
  { id: 'deadeyeMatrix', a: 10, b: 19, name: 'DEADEYE MATRIX', desc: 'Phantom Turrets fire piercing 2.8x sniper crit beams', col: EMERALD, summon: true },
  { id: 'thundercrest', a: 6, b: 2, name: 'THUNDERCREST', desc: 'Dashing unleashes a 5-way chain-lightning shock storm', col: '#5cf2ff' },
  { id: 'solarFortress', a: 15, b: 17, name: 'SOLAR FORTRESS', desc: 'Active shields expand Cryo Halo +35% & pulse frost novas', col: CYAN, aoe: true },
  { id: 'eclipsePyre', a: 24, b: 25, name: 'ECLIPSE PYRE', desc: 'RF expands +35% w/ -50% self-burn; Null Ray siphons & erupts 110px pyres', col: '#ff66b2', aoe: true }
];

const CAPSTONES = [
  { id: 'capSplit', mod: 0, lvl: 4, name: 'NOVA BARRAGE', desc: 'Every 3rd volley adds +2 heavy solar bolts (+30% dmg)', col: ACCENT, projectile: true },
  { id: 'capPierce', mod: 1, lvl: 4, name: 'ORBITAL PENETRATOR', desc: '+45% damage vs shields & Dyson Wardens', col: CYAN },
  { id: 'capArc', mod: 2, lvl: 4, name: 'TESLA OVERLOAD', desc: 'Chain Arcs deal +35% damage & trigger shock bursts', col: '#5cf2ff' },
  { id: 'capRate', mod: 5, lvl: 4, name: 'HYPER CYCLER', desc: '+25% crit damage & faster Overdrive / Dash cycling', col: ACCENT },
  { id: 'capCrit', mod: 10, lvl: 4, name: 'EXECUTION PROTOCOL', desc: 'Crits hit for 2.95x dmg & restore +2.5% Overdrive', col: EMERALD },
  { id: 'capRic', mod: 12, lvl: 4, name: 'MIRROR STORM', desc: 'Ricochets gain +30% dmg & +20% speed per bounce', col: CYAN, projectile: true },
  { id: 'capShield', mod: 15, lvl: 4, name: 'SOLAR BASTION', desc: '+50% shield regen & +18% weapon dmg while shielded', col: CYAN },
  { id: 'capOver', mod: 21, lvl: 4, name: 'ETERNAL CORONA', desc: '+30% Overdrive weapon dmg & 2x faster nova pulses', col: ACCENT, aoe: true }
];

const SHOT_KINDS = ['bolt', 'rail', 'flak', 'salvo', 'disc', 'torrent', 'mortar', 'missile'];
const SHOT_KIND_MAP = Object.fromEntries(SHOT_KINDS.map((k, i) => [k, i]));
const PACK_PAL = ['', CYAN, ACCENT, RED, VIOLET, EMERALD, '#8be9ff', '#ff8b3d', '#ffd447', '#7dff57', '#ff66b2', '#5cf2ff'];
const PACK_PAL_MAP = Object.fromEntries(PACK_PAL.map((c, i) => [c.toLowerCase(), i]));

const WEAPONS = [
  { id: 'pulse', name: 'Pulse Cannon', col: CYAN, projectile: true, dmgMult: 1, rateMult: 1, speed: 840, pierce: 0, bounces: 0, critBonus: 0, life: 1.45 },
  { id: 'rail', name: 'Raildriver', col: CYAN, projectile: true, dmgMult: 2.35, rateMult: 0.48, speed: 1500, pierce: 2, bounces: 0, critBonus: 0.15, life: 1.15 },
  { id: 'flak', name: 'Flak Array', col: ACCENT, projectile: true, dmgMult: 0.62, rateMult: 0.64, speed: 760, pierce: 0, bounces: 0, critBonus: 0, life: 0.72, pellets: 5 },
  { id: 'salvo', name: 'Salvo Launcher', col: EMERALD, projectile: true, dmgMult: 0.88, rateMult: 0.78, speed: 600, pierce: 0, bounces: 0, critBonus: 0, life: 2.1, missiles: 2 },
  { id: 'beam', name: 'Thermal Beam', col: RED, dmgMult: 0.34, rateMult: 3.1, speed: 1600, pierce: 99, bounces: 0, critBonus: 0, life: 0.1, range: 540 },
  { id: 'disc', name: 'Vortex Disc', col: VIOLET, projectile: true, dmgMult: 1.75, rateMult: 0.62, speed: 580, pierce: 1, bounces: 3, critBonus: 0, life: 2.4, rad: 13 },
  { id: 'torrent', name: 'Torrent', col: '#8be9ff', projectile: true, dmgMult: 0.45, rateMult: 2.25, speed: 960, pierce: 0, bounces: 0, critBonus: 0, life: 1.35, jitter: 0.075 },
  { id: 'arc', name: 'Arc Whip', col: '#5cf2ff', dmgMult: 1.65, rateMult: 1.04, speed: 1200, pierce: 0, bounces: 0, critBonus: 0.10, life: 0.2, range: 430 },
  { id: 'mortar', name: 'Nova Mortar', col: '#ff8b3d', aoe: true, projectile: true, dmgMult: 2.15, rateMult: 0.56, speed: 520, pierce: 0, bounces: 0, critBonus: 0.05, life: 1.05, rad: 11, blastR: 108 }
];

const SHIPS = [
  { id: 'vanguard', name: 'Vanguard Mk.I', col: '#9edbff', hull: 110, shield: 0, speedMult: 1, dashCdMult: 1, invAdd: 0, dmgTaken: 1, dmgMult: 1, critBonus: 0, overRate: 1, overDur: 0, bonusDrones: 0, bonusTurrets: 0, constructMult: 1, shieldRegenMult: 1, ramDmg: 30, extraBarrel: 0, autoTrail: false, dashBlast: 0, vampHeal: 0, dashArc: false, pdLaser: false },
  { id: 'specter', name: 'Specter', col: VIOLET, hull: 85, shield: 0, speedMult: 1.22, dashCdMult: 0.72, invAdd: 0.20, dmgTaken: 1, dmgMult: 1.05, critBonus: 0.18, overRate: 1, overDur: 0, bonusDrones: 0, bonusTurrets: 0, constructMult: 1, shieldRegenMult: 1, ramDmg: 30, extraBarrel: 0, autoTrail: false, dashBlast: 0, vampHeal: 0, dashArc: false, pdLaser: false },
  { id: 'bastion', name: 'Bastion', col: ACCENT, hull: 175, shield: 40, speedMult: 0.86, dashCdMult: 1.08, invAdd: 0, dmgTaken: 0.78, dmgMult: 1, critBonus: 0, overRate: 1, overDur: 0, bonusDrones: 0, bonusTurrets: 0, constructMult: 1, shieldRegenMult: 1, ramDmg: 90, extraBarrel: 0, autoTrail: false, dashBlast: 0, vampHeal: 0, dashArc: false, pdLaser: false },
  { id: 'architect', name: 'Architect', col: EMERALD, summon: true, hull: 115, shield: 0, speedMult: 0.96, dashCdMult: 1, invAdd: 0, dmgTaken: 1, dmgMult: 0.88, critBonus: 0, overRate: 1, overDur: 0, bonusDrones: 2, bonusTurrets: 1, constructMult: 1.30, shieldRegenMult: 1, ramDmg: 30, extraBarrel: 0, autoTrail: false, dashBlast: 0, vampHeal: 0, dashArc: false, pdLaser: false },
  { id: 'firefly', name: 'Firefly', col: RED, aoe: true, hull: 120, shield: 0, speedMult: 1.14, dashCdMult: 0.86, invAdd: 0, dmgTaken: 1, dmgMult: 1, critBonus: 0, overRate: 1.1, overDur: 0, bonusDrones: 0, bonusTurrets: 0, constructMult: 1, shieldRegenMult: 1, ramDmg: 55, extraBarrel: 0, autoTrail: true, dashBlast: 65, vampHeal: 0, dashArc: false, pdLaser: false },
  { id: 'aegis', name: 'Aegis Prism', col: CYAN, aoe: true, hull: 95, shield: 75, speedMult: 1.04, dashCdMult: 1, invAdd: 0, dmgTaken: 1, dmgMult: 1, critBonus: 0, overRate: 1, overDur: 0, bonusDrones: 0, bonusTurrets: 0, constructMult: 1, shieldRegenMult: 2.0, ramDmg: 30, extraBarrel: 0, autoTrail: false, dashBlast: 0, vampHeal: 0, dashArc: false, pdLaser: false },
  { id: 'hyperion', name: 'Hyperion', col: '#ffd452', projectile: true, hull: 125, shield: 0, speedMult: 0.94, dashCdMult: 1.05, invAdd: 0, dmgTaken: 1, dmgMult: 1.20, critBonus: 0, overRate: 1.35, overDur: 2.0, bonusDrones: 0, bonusTurrets: 0, constructMult: 1, shieldRegenMult: 1, ramDmg: 40, extraBarrel: 1, autoTrail: false, dashBlast: 0, vampHeal: 0, dashArc: false, pdLaser: false },
  { id: 'valkyrie', name: 'Valkyrie', col: '#ff66b2', aoe: true, hull: 105, shield: 0, speedMult: 1.12, dashCdMult: 0.85, invAdd: 0.08, dmgTaken: 1, dmgMult: 1.05, critBonus: 0.08, overRate: 1.18, overDur: 0, bonusDrones: 0, bonusTurrets: 0, constructMult: 1, shieldRegenMult: 1, ramDmg: 45, extraBarrel: 0, autoTrail: false, dashBlast: 0, vampHeal: 3, dashArc: true, pdLaser: false },
  { id: 'titan', name: 'Titan', col: '#63a4ff', hull: 210, shield: 60, speedMult: 0.82, dashCdMult: 1.15, invAdd: 0, dmgTaken: 0.70, dmgMult: 1.25, critBonus: 0, overRate: 1, overDur: 0, bonusDrones: 0, bonusTurrets: 0, constructMult: 1, shieldRegenMult: 1.25, ramDmg: 105, extraBarrel: 0, autoTrail: false, dashBlast: 0, vampHeal: 0, dashArc: false, pdLaser: true }
];

const BOSS_NAMES = ['AEGIS PRISM', 'HYDRA FOUNDRY', 'THE DYSON HEART'];
const RULE_LABELS = [
  'Breach inbound',
  'Crossfire  •  flanking thrusters',
  'Barrage  •  overcharged enemy salvos',
  'Aegis  •  armored shields',
  'Swarm Surge  •  high density pack'
];

function hitRay(x1, y1, x2, y2, e, pad = 10) {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
  const u = clamp(((e.x - x1) * dx + (e.y - y1) * dy) / len2, 0, 1);
  return hypot(e.x - (x1 + dx * u), e.y - (y1 + dy * u)) <= e.r + pad;
}

// Piecewise endless difficulty scaling:
// 1-10: baseline | 11-20: slightly harder | 21-40: moderately harder | 41+: aggressive (100 = extreme build test)
function waveScaling(n) {
  const tier = floor((n - 1) / 6);
  const a = min(10, max(0, n - 10));
  const b = min(20, max(0, n - 20));
  const c = max(0, n - 40);

  let hpMult = 1;
  if (n > 10) hpMult *= (1 + a * 0.045);
  if (n > 20) hpMult *= (1 + b * 0.075 + b * b * 0.0022);
  if (n > 40) hpMult *= Math.pow(1.058, c);

  let dmgMult = 1 + 0.05 * tier;
  if (n > 10) dmgMult *= (1 + a * 0.022);
  if (n > 20) dmgMult *= (1 + b * 0.032);
  if (n > 40) dmgMult *= Math.pow(1.028, c);

  const shotSpdMult = n > 40 ? (1 + min(0.45, c * 0.006)) : 1;
  const cdMult = n > 40 ? (1 / (1 + min(0.55, c * 0.008))) : 1;
  return { hpMult, dmgMult, shotSpdMult, cdMult };
}

function rollGearPool(len, excludeId, avoidList = []) {
  const fresh = [];
  const fallback = [];
  for (let id = 1; id < len; id++) {
    if (id === excludeId) continue;
    if (avoidList.includes(id)) fallback.push(id);
    else fresh.push(id);
  }
  const out = [];
  while (out.length < 3 && fresh.length) {
    out.push(fresh.splice(floor(random() * fresh.length), 1)[0]);
  }
  while (out.length < 3 && fallback.length) {
    out.push(fallback.splice(floor(random() * fallback.length), 1)[0]);
  }
  return out;
}

function createPilot(slot) {
  const sh = SHIPS[0];
  return {
    slot,
    connected: false,
    name: slot === 0 ? 'VANGUARD-1' : 'VANGUARD-2',
    token: null,
    tagCol: slot === 0 ? ACCENT : EMERALD,
    x: slot === 0 ? 540 : 740,
    y: 360,
    vx: 0,
    vy: 0,
    aim: slot === 0 ? 0 : pi,
    h: sh.hull,
    max: sh.hull,
    sh: sh.shield,
    maxSh: sh.shield,
    shDelay: 0,
    cd: 0,
    inv: 1.2,
    dash: 0,
    fire: 0,
    seek: 1,
    wellCd: 1.2,
    mineCd: 1.4,
    trailCd: 0,
    pdCd: 0.8,
    frostCd: 0.9,
    nullCd: 0.15,
    rfTick: 0,
    volleyNum: 0,
    beamHeat: 0,
    fury: 0,
    overPulse: 0,
    over: 0,
    overTimer: 0,
    bladeFlare: 0,
    downed: false,
    reviveProg: 0,
    kills: 0,
    dmgDealt: 0,
    weaponId: 0,
    shipId: 0,
    mods: new Array(CAPS.length).fill(0),
    unlockedSyn: new Set(),
    unlockedCaps: new Set(),
    banished: new Set(),
    draftCount: 0,
    rerolls: 5,
    banishes: 3,
    draftPicksLeft: 1,
    draftKind: 'mod',
    draftLocked: false,
    modChoices: [],
    weaponChoices: [],
    shipChoices: [],
    choices: [],
    draftDone: false,
    drones: [],
    turrets: [],
    input: { ix: 0, iy: 0, aim: 0, held: false }
  };
}

class CoopRoom {
  constructor(code) {
    this.code = code;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();
    this.mode = 'lobby';
    this.hostSlot = 0;
    this.pilots = [createPilot(0), createPilot(1)];
    this.foes = [];
    this.shots = [];
    this.haz = [];
    this.wells = [];
    this.trails = [];
    this.mines = [];
    this.orbs = [];
    this.beams = [];
    this.tethers = [];
    this.events = [];
    this.wave = 0;
    this.sector = 0;
    this.variant = 0;
    this.rule = 0;
    this.total = 0;
    this.remain = 0;
    this.spawn = 0;
    this.score = 0;
    this.combo = 0;
    this.chainTime = 0;
    this.clock = 0;
    this.t = 0;
    this.runTime = 0;
    this.bossKills = 0;
    this.eliteKills = 0;
    this.nextFoeId = 1;
    this.snapSeq = 0;
  }

  connectedPilots() {
    return this.pilots.filter(p => p.connected);
  }

  livingPilots() {
    return this.pilots.filter(p => p.connected && !p.downed);
  }

  pilotCount() {
    return this.connectedPilots().length;
  }

  curWeapon(p) { return WEAPONS[p.weaponId] || WEAPONS[0]; }
  curShip(p) { return SHIPS[p.shipId] || SHIPS[0]; }
  hasSyn(p, id) { return p.unlockedSyn.has(id); }
  aoeMult(p) { return 1 + 0.10 * ((p && p.mods && p.mods[26]) || 0); }

  // Event prioritization: never drop high-priority banners, synergies, shockwaves, chords, or crit popups
  emit(ev) {
    if (this.events.length < 140) {
      this.events.push(ev);
      return;
    }
    const isHigh = ev.k === 'say' || ev.k === 'syn' || ev.k === 'ch' || ev.k === 'r' || ev.k === 'p';
    if (!isHigh) return;
    const dropIdx = this.events.findIndex(e => e.k === 'b' || e.k === 'sfx');
    if (dropIdx >= 0) {
      this.events.splice(dropIdx, 1);
      this.events.push(ev);
    }
  }

  burst(x, y, col, n = 12, v = 140, size = 2.4) {
    this.emit({ k: 'b', x: r1(x), y: r1(y), c: col, n, v: round(v), s: size });
  }

  shockwave(x, y, r, col = ACCENT, w = 2.6, l = 0.36) {
    this.emit({ k: 'r', x: r1(x), y: r1(y), r: round(r), c: col, w, l });
  }

  boltArc(x1, y1, x2, y2, col = CYAN) {
    this.emit({ k: 'a', x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), c: col });
  }

  popText(x, y, str, col = WHITE, z = 14) {
    this.emit({ k: 'p', x: r1(x), y: r1(y), s: String(str), c: col, z });
  }

  sound(f = 420, d = 0.1, type = 'sine', v = 0.045, end = f * 0.65) {
    this.emit({ k: 'sfx', f: round(f), d, t: type, v, e: round(end) });
  }

  chord(freqs, d = 0.38, type = 'triangle', v = 0.045) {
    this.emit({ k: 'ch', f: freqs, d, t: type, v });
  }

  say(str) {
    this.emit({ k: 'say', s: str });
  }

  announceSynergy(str) {
    this.emit({ k: 'syn', s: str });
    this.chord([392, 523, 659, 784], 0.45, 'triangle', 0.055);
  }

  resetPilotForRun(p) {
    const sh = SHIPS[0];
    p.x = p.slot === 0 ? 540 : 740;
    p.y = 360;
    p.vx = 0; p.vy = 0;
    p.aim = p.slot === 0 ? 0 : pi;
    p.h = sh.hull; p.max = sh.hull;
    p.sh = sh.shield; p.maxSh = sh.shield; p.shDelay = 0;
    p.cd = 0; p.inv = 1.4; p.dash = 0; p.fire = 0; p.seek = 1;
    p.wellCd = 1.2; p.mineCd = 1.4; p.trailCd = 0; p.pdCd = 0.8; p.frostCd = 0.9; p.nullCd = 0.15; p.rfTick = 0;
    p.volleyNum = 0; p.beamHeat = 0; p.fury = 0; p.overPulse = 0;
    p.over = 0; p.overTimer = 0; p.bladeFlare = 0;
    p.downed = false; p.reviveProg = 0;
    p.kills = 0; p.dmgDealt = 0;
    p.weaponId = 0; p.shipId = 0;
    p.mods = new Array(CAPS.length).fill(0);
    p.unlockedSyn = new Set();
    p.unlockedCaps = new Set();
    p.banished = new Set();
    p.draftCount = 0; p.rerolls = 5; p.banishes = 3; p.draftPicksLeft = 1; p.draftKind = 'mod'; p.draftLocked = false;
    p.modChoices = []; p.weaponChoices = []; p.shipChoices = []; p.choices = [];
    p.draftDone = false;
    p.drones = []; p.turrets = [];
  }

  // Drop-in co-op catch-up so mid-run guests aren't underpowered on Wave 3+
  applyLateJoinCatchup(p) {
    this.resetPilotForRun(p);
    p.inv = 2.5;
    if (this.wave >= 2) {
      // Equip a strong non-starter weapon & ship immediately if joining past Wave 2, while still letting them swap!
      if (this.wave >= 3) {
        this.equipWeapon(p, 1 + floor(random() * (WEAPONS.length - 1)));
        this.equipShip(p, 1 + floor(random() * (SHIPS.length - 1)));
        p.draftCount = 2; // unlocks full Mod + Swap Weapon/Ship flexibility on next draft
        const catchupMods = min(18, floor((this.wave - 2) * 0.75));
        const pool = [0, 1, 2, 4, 5, 6, 7, 10, 11, 15, 17, 18];
        for (let m = 0; m < catchupMods; m++) {
          const k = pick(pool);
          if (p.mods[k] < CAPS[k] || ENDLESS_MODS.includes(k)) {
            p.mods[k]++;
            if (k === 7) { p.max += 25; p.h = p.max; }
            if (k === 15) { p.maxSh += 35; p.sh = p.maxSh; }
          }
        }
        this.checkSynergies(p);
        this.syncDrones(p);
        this.say(`${p.name} DEPLOYED  ·  BREACH ${this.wave} CATCH-UP LOADOUT`);
      } else {
        p.draftCount = 0;
      }
    }
    if (this.mode === 'draft') {
      this.rollDraftForPilot(p);
    }
  }

  startRun() {
    this.lastActivity = Date.now();
    this.foes = []; this.shots = []; this.haz = [];
    this.wells = []; this.trails = []; this.mines = [];
    this.orbs = []; this.beams = []; this.tethers = [];
    this.wave = 0; this.score = 0; this.combo = 0; this.chainTime = 0; this.clock = 0;
    this.runTime = 0; this.bossKills = 0; this.eliteKills = 0;
    for (const p of this.pilots) this.resetPilotForRun(p);
    this.chord([262, 330, 392, 523], 0.35, 'triangle', 0.06);
    this.nextWave();
  }

  fleet(n) {
    const tier = floor((n - 1) / 6);
    const boss = n % 6 === 0;
    const r = boss ? 0 : n < 4 ? 0 : 1 + ((n + tier) % 4);
    const a = min(10, max(0, n - 10));
    const b = min(20, max(0, n - 20));
    const c = max(0, n - 40);
    const coopBoost = this.pilotCount() >= 2 ? 1.40 : 1.0;

    let count;
    let interval;
    if (boss) {
      const baseEscort = 10 + min(12, tier * 3) + a * 0.5 + b * 0.7 + c * 0.5;
      count = min(72, round(baseEscort * (this.pilotCount() >= 2 ? 1.25 : 1)));
      interval = max(0.14, (0.96 - 0.038 * min(n, 20) - b * 0.005 - c * 0.002) / (this.pilotCount() >= 2 ? 1.25 : 1));
    } else if (n <= 10) {
      count = min(64, round((9 + n * 2) * (r === 4 ? 1.35 : 1) * coopBoost));
      interval = max(0.18, (0.96 - 0.038 * n) * (r === 4 ? 0.72 : 1) / (this.pilotCount() >= 2 ? 1.25 : 1));
    } else {
      const base = 29 + a * 2.8 + b * 1.8 + c * 1.45;
      const cap = this.pilotCount() >= 2 ? 220 : 185;
      count = min(cap, round(base * (r === 4 ? 1.28 : 1) * coopBoost));
      const baseInt = max(0.10, 0.58 - a * 0.032 - b * 0.0055 - c * 0.0014);
      interval = max(0.08, baseInt * (r === 4 ? 0.75 : 1) / (this.pilotCount() >= 2 ? 1.22 : 1));
    }
    const batch = n >= 70 ? 3 : n >= 45 ? 2 : 1;
    return { tier, boss, variant: tier % 3, count, interval, rule: r, batch };
  }

  syncDrones(p) {
    const sh = this.curShip(p);
    const target = p.mods[3] * 2 + sh.bonusDrones;
    if (p.drones.length > target) p.drones.length = target;
    while (p.drones.length < target) {
      const idx = p.drones.length;
      p.drones.push({
        x: p.x + cos(idx) * 44, y: p.y + sin(idx) * 44,
        vx: 0, vy: 0, a: idx * 1.2, state: 'orbit', cd: rnd(0, 0.5), phase: rnd(0, tau)
      });
    }
    const tTarget = p.mods[19] + sh.bonusTurrets;
    if (p.turrets.length > tTarget) p.turrets.length = tTarget;
    while (p.turrets.length < tTarget) {
      const idx = p.turrets.length;
      p.turrets.push({
        x: p.x + cos(idx * 1.6) * 78, y: p.y + sin(idx * 1.6) * 78,
        vx: 0, vy: 0, a: 0, cd: rnd(0.1, 0.4), phase: idx * (tau / max(1, tTarget))
      });
    }
  }

  equipWeapon(p, id) {
    if (id >= 0 && id < WEAPONS.length) p.weaponId = id;
  }

  equipShip(p, id) {
    if (id < 0 || id >= SHIPS.length) return;
    const ratio = p.max > 0 ? clamp(p.h / p.max, 0.05, 1) : 1;
    p.shipId = id;
    const sh = this.curShip(p);
    p.max = sh.hull + p.mods[7] * 25;
    p.h = max(1, round(p.max * ratio));
    p.maxSh = sh.shield + p.mods[15] * 35;
    p.sh = p.maxSh;
    this.syncDrones(p);
  }

  checkSynergies(p) {
    SYNERGIES.forEach(s => {
      if (!p.unlockedSyn.has(s.id) && p.mods[s.a] > 0 && p.mods[s.b] > 0) {
        p.unlockedSyn.add(s.id);
        this.announceSynergy(`${p.name} AWAKENED ${s.name}  —  ${s.desc}`);
      }
    });
    CAPSTONES.forEach(cp => {
      if (!p.unlockedCaps.has(cp.id) && p.mods[cp.mod] >= cp.lvl) {
        p.unlockedCaps.add(cp.id);
        this.announceSynergy(`${p.name} CAPSTONE  //  ${cp.name}  —  ${cp.desc}`);
      }
    });
  }

  nextWave() {
    this.wave++;
    const f = this.fleet(this.wave);
    this.sector = f.tier;
    this.variant = f.variant;
    this.rule = f.rule;
    this.total = this.remain = f.count;
    this.spawn = 0.55;
    this.haz = [];
    this.shots = [];
    this.beams = [];
    for (const p of this.pilots) {
      if (!p.connected) continue;
      if (p.downed) {
        p.downed = false;
        p.reviveProg = 0;
        p.h = max(round(p.max * 0.55), 1);
      }
      if (p.mods[21] > 0 && p.overTimer <= 0) {
        p.over = min(100, p.over + p.mods[21] * 20);
      }
      if (p.maxSh > 0) p.sh = p.maxSh;
      p.inv = 1.4;
      p.cd = 0;
      p.vx = p.vy = p.dash = 0;
      this.syncDrones(p);
    }
    this.mode = 'play';
    this.say('CO-OP BREACH   ' + String(this.wave).padStart(2, '0') + '   /   ' + (f.boss ? BOSS_NAMES[this.variant] : RULE_LABELS[this.rule]));
    if (f.boss) this.sound(92, 0.75, 'sawtooth', 0.08, 48);
  }

  rollDraftForPilot(p) {
    p.weaponChoices = rollGearPool(WEAPONS.length, p.weaponId);
    p.shipChoices = rollGearPool(SHIPS.length, p.shipId);

    const basePool = p.mods.map((_, i) => i).filter(i => !(p.mods[24] > 0 && NULL_DEAD_MODS.includes(i)) && (p.mods[i] < CAPS[i] || ENDLESS_MODS.includes(i)));
    const safeBase = basePool.length >= 3 ? basePool : p.mods.map((_, i) => i).filter(i => p.mods[i] < CAPS[i] || ENDLESS_MODS.includes(i));
    let pool = safeBase.filter(i => !p.banished.has(i));
    const banishedFb = safeBase.filter(i => p.banished.has(i));
    p.modChoices = [];
    const synPartners = [];
    for (const s of SYNERGIES) {
      if (p.unlockedSyn.has(s.id)) continue;
      if (p.mods[s.a] > 0 && p.mods[s.b] === 0 && pool.includes(s.b)) synPartners.push(s.b);
      if (p.mods[s.b] > 0 && p.mods[s.a] === 0 && pool.includes(s.a)) synPartners.push(s.a);
    }
    if (synPartners.length && random() < 0.38) {
      const picked = pick(synPartners);
      p.modChoices.push(picked);
      pool = pool.filter(id => id !== picked);
    }
    while (p.modChoices.length < 3 && pool.length) {
      const idx = floor(random() * pool.length);
      p.modChoices.push(pool.splice(idx, 1)[0]);
    }
    while (p.modChoices.length < 3 && banishedFb.length) {
      const idx = floor(random() * banishedFb.length);
      p.modChoices.push(banishedFb.splice(idx, 1)[0]);
    }

    if (p.draftCount === 0) {
      p.draftKind = 'weapon';
      p.draftLocked = true;
      p.choices = p.weaponChoices;
    } else if (p.draftCount === 1) {
      p.draftKind = 'ship';
      p.draftLocked = true;
      p.choices = p.shipChoices;
    } else {
      p.draftKind = 'mod';
      p.draftLocked = false;
      p.choices = p.modChoices;
    }
    p.draftDone = false;
  }

  refit() {
    this.haz = [];
    this.shots = [];
    const isBossReward = this.wave > 0 && this.wave % 6 === 0;
    for (const p of this.pilots) {
      if (!p.connected) {
        p.draftDone = true;
        continue;
      }
      if (p.downed) {
        p.downed = false;
        p.reviveProg = 0;
        p.h = max(round(p.max * 0.55), 1);
      }
      if (isBossReward) p.rerolls++;
      p.draftPicksLeft = isBossReward ? 2 : 1;
      this.rollDraftForPilot(p);
    }
    if (isBossReward) {
      this.say('WARDEN BOUNTY  ·  +1 REROLL  ·  DOUBLE REFIT!');
    }
    this.mode = 'draft';
  }

  setDraftKind(slot, kind) {
    if (this.mode !== 'draft') return;
    const p = this.pilots[slot];
    if (!p || !p.connected || p.draftDone || p.draftLocked) return;
    if (kind !== 'mod' && kind !== 'weapon' && kind !== 'ship') return;
    p.draftKind = kind;
    p.choices = kind === 'weapon' ? p.weaponChoices : kind === 'ship' ? p.shipChoices : p.modChoices;
  }

  skipDraft(slot) {
    if (this.mode !== 'draft') return;
    const p = this.pilots[slot];
    if (!p || !p.connected || p.draftDone) return;
    if (p.draftKind === 'weapon') {
      if (p.draftLocked) p.draftCount = max(p.draftCount, 1);
      p.draftKind = 'ship';
      p.choices = p.shipChoices;
      this.sound(360, 0.09, 'triangle', 0.035, 520);
    } else if (p.draftKind === 'ship') {
      if (p.draftLocked) {
        p.draftCount = max(p.draftCount, 2);
        p.draftLocked = false;
      }
      p.draftKind = 'mod';
      p.choices = p.modChoices;
      this.sound(360, 0.09, 'triangle', 0.035, 520);
    }
  }

  rerollDraft(slot) {
    if (this.mode !== 'draft') return;
    const p = this.pilots[slot];
    if (!p || !p.connected || p.draftDone || p.rerolls <= 0) return;
    p.rerolls--;
    if (p.draftKind === 'weapon') {
      p.weaponChoices = rollGearPool(WEAPONS.length, p.weaponId, p.weaponChoices);
      p.choices = p.weaponChoices;
    } else if (p.draftKind === 'ship') {
      p.shipChoices = rollGearPool(SHIPS.length, p.shipId, p.shipChoices);
      p.choices = p.shipChoices;
    } else {
      const prev = p.modChoices || [];
      const basePool = p.mods.map((_, i) => i).filter(i => !(p.mods[24] > 0 && NULL_DEAD_MODS.includes(i)) && (p.mods[i] < CAPS[i] || ENDLESS_MODS.includes(i)));
      const safeBase = basePool.length >= 3 ? basePool : p.mods.map((_, i) => i).filter(i => p.mods[i] < CAPS[i] || ENDLESS_MODS.includes(i));
      const nonBanished = safeBase.filter(i => !p.banished.has(i));
      const fresh = nonBanished.filter(i => !prev.includes(i));
      const fallback = nonBanished.filter(i => prev.includes(i));
      const banishedFb = safeBase.filter(i => p.banished.has(i));
      const next = [];
      while (next.length < 3 && fresh.length) {
        next.push(fresh.splice(floor(random() * fresh.length), 1)[0]);
      }
      while (next.length < 3 && fallback.length) {
        next.push(fallback.splice(floor(random() * fallback.length), 1)[0]);
      }
      while (next.length < 3 && banishedFb.length) {
        next.push(banishedFb.splice(floor(random() * banishedFb.length), 1)[0]);
      }
      p.modChoices = next;
      p.choices = p.modChoices;
    }
    this.sound(480, 0.12, 'triangle', 0.045, 760);
  }

  banishDraft(slot, idx) {
    if (this.mode !== 'draft') return;
    const p = this.pilots[slot];
    if (!p || !p.connected || p.draftDone || p.draftKind !== 'mod' || p.banishes <= 0) return;
    if (idx < 0 || idx > 2 || p.modChoices[idx] === undefined) return;
    const removedMod = p.modChoices[idx];
    p.banished.add(removedMod);
    p.banishes--;
    const eligible = p.mods.map((_, i) => i).filter(i => !p.banished.has(i) && !(p.mods[24] > 0 && NULL_DEAD_MODS.includes(i)) && !p.modChoices.includes(i) && (p.mods[i] < CAPS[i] || ENDLESS_MODS.includes(i)));
    if (eligible.length > 0) {
      p.modChoices[idx] = pick(eligible);
    } else {
      const fb = p.mods.map((_, i) => i).filter(i => !p.modChoices.includes(i) && (p.mods[i] < CAPS[i] || ENDLESS_MODS.includes(i)));
      if (fb.length > 0) p.modChoices[idx] = pick(fb);
    }
    p.choices = p.modChoices;
    this.sound(240, 0.14, 'sawtooth', 0.04, 110);
  }

  banishAllDraft(slot) {
    if (this.mode !== 'draft') return;
    const p = this.pilots[slot];
    if (!p || !p.connected || p.draftDone || p.draftKind !== 'mod' || p.draftLocked) return;
    for (const modId of (p.modChoices || [])) {
      if (modId !== undefined) p.banished.add(modId);
    }
    this.sound(185, 0.20, 'sawtooth', 0.048, 88);
    p.draftCount++;
    p.h = min(p.max, p.h + 30);
    p.draftPicksLeft = max(0, (p.draftPicksLeft || 1) - 1);
    if (p.draftPicksLeft > 0) {
      this.rollDraftForPilot(p);
      return;
    }
    p.draftDone = true;
    this.checkAllDraftsDone();
  }

  pickDraft(slot, idx) {
    if (this.mode !== 'draft') return;
    const p = this.pilots[slot];
    if (!p || !p.connected || p.draftDone) return;
    if (idx < 0 || idx > 2 || p.choices[idx] === undefined) return;
    const k = p.choices[idx];
    if (p.draftKind === 'weapon') {
      this.equipWeapon(p, k);
      this.chord([330, 440, 660], 0.26, 'triangle', 0.05);
    } else if (p.draftKind === 'ship') {
      this.equipShip(p, k);
      this.chord([294, 392, 587], 0.28, 'triangle', 0.055);
    } else {
      p.mods[k]++;
      if (k === 7) p.max += 25;
      if (k === 15) { p.maxSh += 35; p.sh = min(p.maxSh, p.sh + 35); }
      if (k === 24) {
        p.nullCd = 0.12;
        this.announceSynergy(`${p.name} KEYSTONE  //  NULL CORE  —  GUN DISABLED · +85% ALL OTHER DMG`);
      }
      this.checkSynergies(p);
      this.sound(520, 0.18, 'triangle', 0.06, 860);
    }
    p.draftCount++;
    p.h = min(p.max, p.h + 30);
    p.draftPicksLeft = max(0, (p.draftPicksLeft || 1) - 1);
    if (p.draftPicksLeft > 0) {
      this.rollDraftForPilot(p);
      return;
    }
    p.draftDone = true;
    this.checkAllDraftsDone();
  }

  checkAllDraftsDone() {
    if (this.mode !== 'draft') return;
    const active = this.connectedPilots();
    if (active.length > 0 && active.every(p => p.draftDone)) {
      this.nextWave();
    }
  }

  dropTrail(p, x, y, extraLife = 0) {
    const lvl = max(1, p.mods[16]);
    this.trails.push({
      owner: p.slot,
      x, y,
      r: (36 + lvl * 5) * this.aoeMult(p),
      l: 2.1 + lvl * 0.35 + extraLife,
      maxL: 2.1 + lvl * 0.35 + extraLife,
      tick: 0,
      dmg: 12 + lvl * 7
    });
    if (this.trails.length > 40) this.trails.shift();
  }

  dash(slot) {
    if (this.mode !== 'play') return;
    const p = this.pilots[slot];
    if (!p || !p.connected || p.downed || p.cd > 0) return;
    const sh = this.curShip(p);
    const am = this.aoeMult(p);
    const ix = p.input.ix, iy = p.input.iy;
    const a = (ix || iy) ? atan2(iy, ix) : p.aim;
    const ox = p.x, oy = p.y;
    p.vx = cos(a) * 980;
    p.vy = sin(a) * 980;
    p.dash = 0.17;
    p.inv = 0.36 + sh.invAdd;
    p.cd = ((1.65 / (1 + p.mods[6] * 0.28)) * sh.dashCdMult * (sh.id === 'firefly' && p.overTimer > 0 ? 0.60 : 1)) / (p.mods[24] > 0 ? 1.35 : 1);
    this.sound(185, 0.22, 'sawtooth', 0.045, 920);
    this.shockwave(p.x, p.y, p.mods[6] ? 215 * am : (sh.dashBlast > 0 ? 160 * am : 80), p.mods[6] ? VIOLET : (sh.dashBlast > 0 ? RED : ACCENT), 2.5);
    if (p.mods[6]) {
      const bnR = 220 * am;
      for (const e of this.foes) if (e.h > 0 && dist(p, e) < bnR) this.damage(e, 75 * p.mods[6], p, false, VIOLET);
      this.burst(p.x, p.y, VIOLET, 20, 250);
    }
    if (sh.dashBlast > 0) {
      const dbR = 165 * am;
      for (const e of this.foes) if (e.h > 0 && dist(p, e) < dbR) this.damage(e, sh.dashBlast, p, false, RED);
      this.burst(p.x, p.y, RED, 16, 210);
    }
    if (p.mods[16] > 0 || sh.autoTrail) {
      for (let k = 0; k < 3; k++) {
        this.dropTrail(p, ox + cos(a) * k * 34, oy + sin(a) * k * 34, 0.4);
      }
    }
    if (this.hasSyn(p, 'cometWake')) {
      const ownTrails = this.trails.filter(tr => tr.owner === p.slot);
      if (ownTrails.length) {
        const blastDmg = 65 + p.mods[16] * 25;
        const cwR = 95 * am;
        for (const tr of ownTrails) {
          this.shockwave(tr.x, tr.y, cwR, ACCENT, 2.6, 0.3);
          this.burst(tr.x, tr.y, ACCENT, 8, 160);
          for (const e of this.foes) {
            if (e.h > 0 && hypot(e.x - tr.x, e.y - tr.y) < cwR + e.r) {
              this.damage(e, blastDmg, p, false, ACCENT, true);
            }
          }
        }
        this.trails = this.trails.filter(tr => tr.owner !== p.slot);
        this.sound(260, 0.24, 'sawtooth', 0.05, 80);
      }
    }
    if (this.hasSyn(p, 'bladeTempest') && p.mods[11] > 0) {
      p.bladeFlare = 1.15;
      this.sound(360, 0.26, 'triangle', 0.05, 780);
    }
    // Valkyrie innate slashing Dash Arc
    if (sh.dashArc) {
      const arcR = 175 * am;
      this.shockwave(p.x, p.y, arcR, '#ff66b2', 3.0, 0.32);
      this.burst(p.x, p.y, '#ff66b2', 16, 220);
      for (const e of this.foes) {
        if (e.h > 0 && dist(p, e) < arcR + e.r) {
          this.damage(e, 58 + this.wave * 3, p, false, '#ff66b2');
        }
      }
    }
    // THUNDERCREST synergy (Blink Nova + Chain Arc): 5-way chain-lightning storm on dash!
    if (this.hasSyn(p, 'thundercrest')) {
      const near = this.foes.filter(e => e.h > 0 && dist(p, e) < 280).sort((a1, b1) => dist(p, a1) - dist(p, b1)).slice(0, 5);
      const stormDmg = 55 + p.mods[6] * 24 + p.mods[2] * 18;
      for (const tFoe of near) {
        this.boltArc(p.x, p.y, tFoe.x, tFoe.y, '#5cf2ff');
        tFoe.slow = max(tFoe.slow, 0.75);
        this.damage(tFoe, stormDmg, p, false, '#5cf2ff', true);
        this.chainLightning(tFoe, stormDmg * 0.55, 1 + p.mods[2], new Set([tFoe]), p);
      }
      if (near.length) this.sound(820, 0.16, 'sawtooth', 0.045, 280);
    }
  }

  triggerOverdrive(slot) {
    if (this.mode !== 'play') return;
    const p = this.pilots[slot];
    if (!p || !p.connected || p.downed || p.over < 100 || p.overTimer > 0) return;
    p.over = 0;
    p.overTimer = 4.6 + p.mods[21] * 1.6 + this.curShip(p).overDur;
    p.overPulse = 1.2;
    p.inv = max(p.inv, 1.0);
    const am = this.aoeMult(p);
    this.shockwave(p.x, p.y, 440 * am, ACCENT, 4.5, 0.52);
    this.burst(p.x, p.y, ACCENT, 36, 320, 3.2);
    this.chord([220, 330, 440, 660], 0.45, 'sawtooth', 0.05);
    this.haz = this.haz.filter(b => {
      if (dist(p, b) < 420 * am) { this.burst(b.x, b.y, ACCENT, 3, 90); return false; }
      return true;
    });
    for (const e of this.foes) {
      if (e.h > 0 && dist(p, e) < 380 * am) this.damage(e, 110 + this.wave * 8, p, true, ACCENT);
    }
    this.say(`${p.name}   •   SOLAR OVERDRIVE ACTIVE`);
  }

  chainLightning(origin, dmg, bounces, hitSet, p) {
    if (bounces <= 0) return;
    let cur = origin;
    for (let b = 0; b < bounces; b++) {
      let best = null, bestD = 225;
      for (const f of this.foes) {
        if (f.h <= 0 || hitSet.has(f)) continue;
        const d = dist(cur, f);
        if (d < bestD) { bestD = d; best = f; }
      }
      if (!best) break;
      hitSet.add(best);
      this.boltArc(cur.x, cur.y, best.x, best.y, CYAN);
      this.damage(best, dmg, p, false, CYAN, true);
      cur = best;
    }
    this.sound(760, 0.09, 'sawtooth', 0.03, 320);
  }

  damage(e, rawDmg, attacker, forceCrit = false, col = ACCENT, fromChain = false, critBonus = 0, critMultOverride = 0) {
    if (!e || e.h <= 0) return;
    const p = attacker || this.livingPilots()[0] || this.pilots[0];
    const sh = this.curShip(p);
    if (e.vuln > 0 && p.mods[17] > 0) rawDmg *= (1.18 + 0.10 * p.mods[17]);
    if (p.mods[18] > 0 && e.h < e.max * 0.5) rawDmg *= (1 + 0.25 * p.mods[18]);
    // Capstones: Orbital Penetrator (+45% vs shields & bosses) & Solar Bastion (+18% while shielded)
    if (p.mods[1] >= 4 && (e.sh > 0 || e.boss)) rawDmg *= 1.45;
    if (p.mods[15] >= 4 && p.sh > 0) rawDmg *= 1.18;
    // Keystone: Null Core (primary weapon disabled -> +85% damage to all non-weapon sources!)
    if (p.mods[24] > 0) rawDmg *= 1.85;
    // Righteous Fire global "More Damage" multiplier while burning (+15%/stack)
    if (p.mods[25] > 0 && (p.sh > 0 || p.h > 1.01)) rawDmg *= (1 + 0.15 * p.mods[25]);

    const critChance = min(0.95, p.mods[10] * 0.20 + sh.critBonus + critBonus);
    const isCrit = forceCrit || (critChance > 0 && random() < critChance);
    const baseCritMult = (p.mods[10] >= 4 ? 2.95 : 2.2) + (p.mods[5] >= 4 ? 0.25 : 0);
    let d = rawDmg * (isCrit ? (critMultOverride || baseCritMult) : 1);
    if (isCrit && p.mods[10] >= 4 && p.overTimer <= 0 && !p.downed) {
      p.over = min(100, p.over + 2.5);
    }

    if (e.sh > 0) {
      const absorb = min(e.sh, d);
      e.sh -= absorb;
      d -= absorb;
      p.dmgDealt += absorb;
      e.flash = 0.06;
      if (d <= 0) {
        this.burst(e.x, e.y, CYAN, 4, 80);
        return;
      }
    }
    p.dmgDealt += min(e.h, d);
    e.h -= d;
    e.flash = 0.075;

    // Boss Phase-2 dramatic transition at 50% HP
    if (e.boss && !e.p2Triggered && e.h > 0 && e.h < e.max * 0.5) {
      e.p2Triggered = true;
      this.shockwave(e.x, e.y, 260, e.col, 4.5, 0.5);
      this.burst(e.x, e.y, e.col, 36, 290, 3.0);
      this.emit({ k: 'p2', x: r1(e.x), y: r1(e.y), c: e.col });
      this.chord([110, 165, 220], 0.45, 'sawtooth', 0.09);
      this.say(BOSS_NAMES[this.variant] + '  //  PHASE II OVERDRIVE');
    }

    let executed = false;
    if (!e.boss && e.h > 0 && p.mods[18] > 0 && e.h / e.max <= min(0.30, 0.10 + 0.05 * p.mods[18])) {
      p.dmgDealt += e.h;
      e.h = 0;
      executed = true;
      this.popText(e.x, e.y - 6, 'EXEC!', RED, 15);
      this.burst(e.x, e.y, RED, 10, 180);
    } else if (isCrit) {
      this.popText(e.x, e.y, round(d) + '!', critMultOverride > 2.2 ? EMERALD : ACCENT, 16);
      this.burst(e.x, e.y, critMultOverride > 2.2 ? EMERALD : ACCENT, 6, 145);
    } else if (d >= 34) {
      this.popText(e.x, e.y, round(d), col === CYAN ? CYAN : '#eef4ff', 13);
    }

    if (!fromChain && !executed && p.mods[2] > 0 && random() < 0.55) {
      const arcMult = p.mods[2] >= 4 ? 1.35 : 1;
      this.chainLightning(e, d * (0.42 + 0.12 * p.mods[2]) * arcMult, 1 + p.mods[2], new Set([e]), p);
      if (p.mods[2] >= 4) this.shockwave(e.x, e.y, 58, '#5cf2ff', 2, 0.18);
    }

    if (e.h > 0) return;

    // Enemy slain!
    p.kills++;
    if (e.boss) this.bossKills++;
    if (e.elite > 0) this.eliteKills++;
    this.burst(e.x, e.y, e.col, e.boss ? 52 : (e.elite ? 28 : 18), e.boss ? 340 : 210, e.boss ? 3.4 : 2.4);
    this.shockwave(e.x, e.y, e.boss ? 210 : (e.elite ? e.r * 3.2 : e.r * 2.4), e.elite === 3 ? RED : e.col, e.boss ? 4 : 2.2);
    this.sound(e.boss ? 72 : 128, e.boss ? 0.55 : 0.22, 'triangle', e.boss ? 0.14 : 0.085, 26);

    this.combo = this.chainTime > 0 ? min(25, this.combo + 1) : 1;
    this.chainTime = 2.6;
    const basePts = e.boss ? 3500 : (e.type >= 4 ? 220 : 100) + (e.elite > 0 ? 300 : 0);
    const pts = round(basePts * (1 + this.combo * 0.1));
    this.score += pts;

    // Credit attacker (+ Valkyrie life-siphon + assist Overdrive share to living wingman)
    if (!p.downed) {
      const healAmt = p.mods[7] * 2.2 + (sh.vampHeal || 0);
      if (healAmt > 0) p.h = min(p.max, p.h + healAmt);
      if (p.overTimer <= 0) {
        p.over = min(100, p.over + (e.boss ? 40 : (e.elite ? 10 : 4.2)) * (1 + p.mods[7] * 0.30) * sh.overRate);
      }
    }
    for (const ally of this.livingPilots()) {
      if (ally !== p && ally.overTimer <= 0) {
        ally.over = min(100, ally.over + (e.boss ? 30 : 2.1) * this.curShip(ally).overRate);
      }
    }

    if (p.mods[22] > 0 || e.elite > 0) {
      const drops = e.boss ? 3 : (e.elite > 0 ? 2 : 1);
      for (let k = 0; k < drops; k++) {
        if (this.orbs.length >= 48) {
          p.h = min(p.max, p.h + 3 + p.mods[22] * 1.5);
          if (p.overTimer <= 0) p.over = min(100, p.over + 3.5);
          p.fury = max(p.fury, 2.4);
        } else {
          const oa = rnd(0, tau), os = rnd(40, 120);
          this.orbs.push({ x: e.x, y: e.y, vx: cos(oa) * os, vy: sin(oa) * os, l: 7.5 });
        }
      }
    }

    // Volatile Elite (elite === 3): erupts in a 10-way crimson plasma nova on death!
    if (e.elite === 3) {
      const sc = waveScaling(this.wave);
      this.popText(e.x, e.y - 12, 'VOLATILE NOVA!', RED, 13);
      for (let k = 0; k < 10; k++) {
        this.haz.push({ x: e.x, y: e.y, a: k * tau / 10 + 0.15, v: 215 * sc.shotSpdMult, col: RED, r: 6.5 });
      }
    }

    if (e.type === 3 && !e.mini) {
      for (let k = -1; k <= 1; k += 2) {
        this.foes.push({
          id: this.nextFoeId++,
          x: e.x + k * 14, y: e.y + rnd(-10, 10),
          h: max(18, e.max * 0.32), max: max(18, e.max * 0.32),
          sh: 0, maxSh: 0, type: 0, boss: false, variant: 0, mini: true, elite: 0,
          r: 11, col: '#ff85b3', volley: 0, cd: 1.5, flash: 0.1, slow: 0, vuln: 0, age: 0.4, a: 0, aimLock: 0, lockAngle: 0, lunge: 0, flankDir: k, ramCd: [0, 0]
        });
      }
    }
    if (e.type === 9) {
      const sc = waveScaling(this.wave);
      for (let k = 0; k < 4; k++) {
        this.haz.push({ x: e.x, y: e.y, a: k * pi * 0.5, v: 220 * sc.shotSpdMult, col: '#ffd447', r: 6 });
      }
    }

    if (p.mods[4] > 0) {
      const rad = (115 + p.mods[4] * 14) * this.aoeMult(p);
      this.shockwave(e.x, e.y, rad, ACCENT, 2.2, 0.28);
      this.burst(e.x, e.y, ACCENT, 12, 180);
      for (const f of this.foes) {
        if (f.h > 0 && dist(e, f) < rad) {
          this.damage(f, 44 + 22 * (p.mods[4] - 1), p, false, ACCENT, true);
        }
      }
    }
  }

  hitPilot(p, d) {
    if (!p || p.downed || p.inv > 0) return;
    const sh = this.curShip(p);
    const dmg = max(1, round(d * sh.dmgTaken * waveScaling(this.wave).dmgMult));
    p.shDelay = 4.2;
    if (p.sh > 0) {
      p.sh -= dmg;
      if (p.sh > 0) {
        p.inv = 0.45;
        this.burst(p.x, p.y, CYAN, 12, 160);
        this.shockwave(p.x, p.y, 48, CYAN, 2);
        this.sound(340, 0.14, 'triangle', 0.05, 190);
        return;
      }
      const empR = (sh.id === 'aegis' ? 230 : 165) * this.aoeMult(p);
      p.sh = 0;
      p.inv = 0.7;
      if (sh.id === 'aegis' && p.overTimer <= 0) p.over = min(100, p.over + 25);
      this.shockwave(p.x, p.y, empR, CYAN, 3.6, 0.38);
      this.burst(p.x, p.y, CYAN, 26, 240);
      this.sound(230, 0.3, 'sawtooth', 0.07, 70);
      this.haz = this.haz.filter(b => {
        if (dist(p, b) < empR) { this.burst(b.x, b.y, CYAN, 3, 90); return false; }
        return true;
      });
      for (const e of this.foes) {
        if (e.h > 0 && dist(p, e) < empR) {
          e.slow = max(e.slow, 1.0);
          this.damage(e, 45 * max(1, p.mods[15]), p, false, CYAN, true);
        }
      }
      return;
    }

    p.h -= dmg;
    p.inv = 0.75;
    this.burst(p.x, p.y, RED, 20, 210);
    this.shockwave(p.x, p.y, 70, RED, 3);
    this.sound(95, 0.34, 'sawtooth', 0.08, 24);

    if (p.h <= 0) {
      p.h = 0;
      p.downed = true;
      p.reviveProg = 0;
      p.vx = p.vy = 0;
      this.shockwave(p.x, p.y, 120, RED, 3.5, 0.45);
      if (this.livingPilots().length === 0) {
        this.mode = 'over';
        this.chord([196, 165, 130], 0.5, 'sawtooth', 0.06);
      } else {
        this.say(`${p.name} DOWNED!   FLY INTO REVIVE BEACON`);
      }
    }
  }

  addEnemy() {
    const living = this.livingPilots();
    let x, y, tries = 0;
    do {
      x = rnd(40, 1240);
      y = random() < 0.5 ? 102 : 624;
      if (random() < 0.5) { x = random() < 0.5 ? 40 : 1240; y = rnd(106, 620); }
      tries++;
    } while (tries < 14 && living.some(p => hypot(x - p.x, y - p.y) < 280));

    const boss = this.wave % 6 === 0 && this.remain === this.total;
    // 10 Normal Enemies (0..9) + 3 Unique Dyson Warden Bosses (type 10, variant 0..2)
    let type = 0;
    if (boss) {
      type = 10;
    } else {
      const roster = [0, 0, 1];
      if (this.wave >= 2) roster.push(2);
      if (this.wave >= 3) roster.push(3);
      if (this.wave >= 4) roster.push(4);
      if (this.wave >= 5) roster.push(5);
      if (this.wave >= 6) roster.push(6);
      if (this.wave >= 7) roster.push(7);
      if (this.wave >= 8) roster.push(8);
      if (this.wave >= 9) roster.push(9);
      type = pick(roster);
    }

    const sc = waveScaling(this.wave);
    const hpMults = [1, 1.32, 2.3, 1.45, 1.25, 1.35, 1.65, 1.50, 1.15, 1.90];
    const coopHp = this.pilotCount() >= 2 ? (boss ? 1.55 : 1.22) : 1.0;

    // Deep-Wave Elite Champions (0% Waves 1-10, 8% Waves 11-20, 16% Waves 21-40, up to 28% Waves 41+)
    let elite = 0;
    if (!boss && this.wave >= 11) {
      const eliteChance = this.wave <= 20 ? 0.08 : this.wave <= 40 ? 0.16 : min(0.28, 0.18 + (this.wave - 40) * 0.0025);
      if (random() < eliteChance) elite = 1 + floor(random() * 3); // 1 Aegis, 2 Overclock, 3 Volatile
    }
    const eliteHpMult = elite === 1 ? 1.60 : elite === 2 ? 1.45 : elite === 3 ? 1.55 : 1;
    const baseH = boss
      ? (1850 + 1650 * this.sector)
      : (20 + this.wave * 5.2) * hpMults[type];
    const h = baseH * sc.hpMult * coopHp * eliteHpMult;
    const sh = elite === 1
      ? h * 0.45
      : (this.rule === 3 && !boss ? h * 0.38 : boss ? h * 0.22 : (type === 7 ? h * 0.30 : 0));
    const cols = [RED, VIOLET, ACCENT, '#ff7bc3', CYAN, '#ff7a33', '#7dff57', '#5ce1ff', '#e85cff', '#ffd447', [CYAN, VIOLET, RED][this.variant]];
    const rads = [14, 17, 23, 19, 17, 16, 20, 18, 15, 20, [56, 58, 60][this.variant]];

    this.foes.push({
      id: this.nextFoeId++,
      x, y, h, max: h, sh, maxSh: sh,
      type, boss, variant: boss ? this.variant : 0, mini: false, elite,
      r: rads[type] + (elite > 0 ? 3 : 0), col: cols[type],
      volley: 0, cd: boss ? 1.25 : rnd(1.0, 1.9),
      flash: 0, slow: 0, vuln: 0, age: 0, a: 0, aimLock: 0, lockAngle: 0, lunge: 0,
      flankDir: random() < 0.5 ? 1 : -1,
      ramCd: [0, 0]
    });
    this.remain--;
  }

  fireShot(p, a, homing = false, extraDmg = 1, opts = null) {
    if (this.shots.length >= 360) {
      if (opts && opts.splitGen) return;
      this.shots.shift();
    }
    const ox = opts && opts.x !== undefined ? opts.x : p.x + cos(a) * 16;
    const oy = opts && opts.y !== undefined ? opts.y : p.y + sin(a) * 16;
    this.shots.push({
      owner: p.slot,
      x: ox, y: oy,
      a, homing,
      extraDmg,
      l: opts && opts.life !== undefined ? opts.life : (homing ? 2.2 : 1.45),
      seen: opts && opts.seen ? opts.seen.slice() : [],
      bounces: opts && opts.bounces !== undefined ? opts.bounces : (homing ? 0 : p.mods[12]),
      pierce: opts && opts.pierce !== undefined ? opts.pierce : 0,
      speed: opts && opts.speed !== undefined ? opts.speed : (homing ? 540 : 840),
      rad: opts && opts.rad !== undefined ? opts.rad : 7,
      critBonus: opts && opts.critBonus ? opts.critBonus : 0,
      kind: opts && opts.kind ? opts.kind : (homing ? 'missile' : 'bolt'),
      splitGen: opts && opts.splitGen ? opts.splitGen : 0,
      col: opts && opts.col ? opts.col : null,
      flatDmg: opts && opts.flatDmg ? opts.flatDmg : 0,
      blastR: opts && opts.blastR ? opts.blastR : 0
    });
  }

  nearestLivingPilot(obj) {
    let best = null, bestD = 1e9;
    for (const p of this.livingPilots()) {
      const d = dist(obj, p);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  step(dt) {
    this.t += dt;
    if (this.mode !== 'play') return;

    this.clock += dt;
    this.runTime += dt;
    this.chainTime -= dt;
    if (this.chainTime < 0) this.combo = 0;

    // 1. Update each connected pilot
    for (const p of this.pilots) {
      if (!p.connected) continue;

      if (p.downed) {
        // Check if living wingman is inside the 76px revive ring
        const rescuer = this.livingPilots().find(a => a !== p && dist(a, p) <= 76);
        if (rescuer) {
          p.reviveProg = min(1, p.reviveProg + dt / 2.4);
          if (p.reviveProg >= 1) {
            p.downed = false;
            p.reviveProg = 0;
            p.h = max(1, round(p.max * 0.5));
            p.sh = p.maxSh;
            p.inv = 1.8;
            this.shockwave(p.x, p.y, 160, EMERALD, 3.8, 0.45);
            this.burst(p.x, p.y, EMERALD, 28, 220, 2.8);
            this.chord([330, 440, 660], 0.35, 'triangle', 0.06);
            this.say(`${p.name} REVIVED!`);
          }
        } else {
          p.reviveProg = max(0, p.reviveProg - dt * 0.35);
        }
        continue;
      }

      const sh = this.curShip(p);
      const wp = this.curWeapon(p);

      const nullSpd = p.mods[24] > 0 ? 1.35 : 1;
      const am = this.aoeMult(p);
      if (p.overTimer > 0) {
        p.overTimer -= dt;
        if (p.mods[21] > 0 && (p.overPulse -= dt) <= 0) {
          const eternalCap = p.mods[21] >= 4;
          p.overPulse = (eternalCap ? 0.6 : 1.2) / nullSpd;
          const pulseR = (eternalCap ? 290 : 250) * am;
          const pulseDmg = (55 + p.mods[21] * 22) * (eternalCap ? 1.55 : 1);
          this.shockwave(p.x, p.y, pulseR, ACCENT, eternalCap ? 3.5 : 3, 0.36);
          for (const e of this.foes) {
            if (e.h > 0 && dist(p, e) < pulseR) this.damage(e, pulseDmg, p, false, ACCENT, true);
          }
          this.sound(320, 0.14, 'triangle', 0.04, 540);
        }
      }
      if (p.bladeFlare > 0) p.bladeFlare = max(0, p.bladeFlare - dt * 1.4);

      for (const k of ['cd', 'inv', 'dash', 'fire', 'seek', 'wellCd', 'mineCd', 'trailCd', 'fury', 'shDelay', 'pdCd', 'frostCd', 'nullCd']) p[k] -= dt;
      if (p.mods[5] >= 4) {
        if (p.cd > 0) p.cd -= dt * 0.22;
        if (p.overTimer <= 0 && p.over < 100) p.over = min(100, p.over + dt * 1.4);
      }
      p.aim = p.input.aim;

      if (p.maxSh > 0 && p.shDelay <= 0 && p.sh < p.maxSh) {
        const capShMult = p.mods[15] >= 4 ? 1.5 : 1;
        p.sh = min(p.maxSh, p.sh + 18 * max(1, p.mods[15]) * sh.shieldRegenMult * capShMult * dt);
      }

      // Titan autonomous Point-Defense Laser (vaporizes up to 6 nearby enemy bullets every 1.25s!)
      if (sh.pdLaser && p.pdCd <= 0 && this.haz.length > 0) {
        const targets = [];
        for (let hi = this.haz.length - 1; hi >= 0 && targets.length < 6; hi--) {
          if (dist(p, this.haz[hi]) < 215) {
            targets.push(this.haz[hi]);
            this.haz.splice(hi, 1);
          }
        }
        if (targets.length > 0) {
          p.pdCd = 1.25;
          for (const hb of targets) {
            this.beams.push({ x1: p.x, y1: p.y, x2: hb.x, y2: hb.y, w: 3.5, col: '#63a4ff', l: 0.14, maxL: 0.14 });
            this.burst(hb.x, hb.y, '#63a4ff', 4, 90);
          }
          this.sound(720, 0.08, 'sine', 0.03, 440);
        }
      }

      // Movement
      if (p.dash <= 0) {
        const ix = p.input.ix, iy = p.input.iy;
        const spd = (p.overTimer > 0 ? 345 : 296) * sh.speedMult / max(1, hypot(ix, iy));
        if (hypot(p.vx, p.vy) > 440) { p.vx *= 0.32; p.vy *= 0.32; }
        p.vx += (ix * spd - p.vx) * dt * 13.5;
        p.vy += (iy * spd - p.vy) * dt * 13.5;
      } else {
        this.burst(p.x, p.y, p.overTimer > 0 ? ACCENT : sh.col, 3, 100);
      }
      p.x = clamp(p.x + p.vx * dt, 22, 1258);
      p.y = clamp(p.y + p.vy * dt, 92, 640);

      if ((p.mods[16] > 0 || sh.autoTrail) && p.trailCd <= 0 && hypot(p.vx, p.vy) > 48) {
        p.trailCd = 0.16;
        this.dropTrail(p, p.x - cos(p.aim) * 10, p.y - sin(p.aim) * 10);
      }

      // Primary weapons (+ Thermal Beam heat-ramp & refraction, Arc Whip overcharge & Ricochet chain, Capstones)
      const overMult = p.overTimer > 0 ? (1.55 + p.mods[21] * 0.15) : 1;
      const furyMult = p.fury > 0 ? 1.20 : 1;
      const weaponDisabled = p.mods[24] > 0;
      if (wp.id === 'beam' && !weaponDisabled && p.input.held) p.beamHeat = min(1, (p.beamHeat || 0) + dt * 0.55);
      else p.beamHeat = max(0, (p.beamHeat || 0) - dt * 0.9);
      if (!weaponDisabled && p.input.held && p.fire <= 0) {
        const rawFire = (0.145 / wp.rateMult) / (1.30 ** p.mods[5] * overMult * furyMult);
        p.fire = max(0.045, rawFire);
        const rateOverflow = rawFire < 0.045 ? Math.pow(0.045 / rawFire, 0.72) : 1;
        p.volleyNum++;
        const spread = p.mods[0];
        const overDmgMult = p.overTimer > 0 ? (p.mods[21] >= 4 ? 1.55 : 1.25) : 1;
        const dmgMult = overDmgMult * sh.dmgMult * rateOverflow;
        const extraB = sh.extraBarrel;

        if (wp.id === 'beam') {
          const count = 1 + spread * 2 + extraB;
          const reach = wp.range + p.mods[1] * 90;
          const heatMult = 1 + (p.beamHeat || 0) * 0.65;
          const tickDmg = 19 * wp.dmgMult * (0.82 ** spread) * (1 + 0.22 * p.mods[1]) * dmgMult * heatMult;
          const beamW = 6.5 + (p.beamHeat || 0) * 4.5;
          const beamCol = (p.beamHeat || 0) > 0.75 ? '#ff9466' : RED;
          const refractions = p.mods[12] > 0 ? min(3, p.mods[12]) : 0;
          for (let j = 0; j < count; j++) {
            const ang = p.aim + (j - (count - 1) / 2) * 0.14;
            const bx1 = p.x + cos(ang) * 18, by1 = p.y + sin(ang) * 18;
            const bx2 = bx1 + cos(ang) * reach, by2 = by1 + sin(ang) * reach;
            this.beams.push({ x1: bx1, y1: by1, x2: bx2, y2: by2, w: beamW, col: beamCol, l: 0.09, maxL: 0.09 });
            let refUsed = 0;
            for (const e of this.foes) {
              if (e.h > 0 && hitRay(bx1, by1, bx2, by2, e, 9)) {
                this.damage(e, tickDmg, p, false, beamCol);
                if (random() < 0.3) this.burst(e.x, e.y, beamCol, 3, 95);
                if (refractions > 0 && refUsed < refractions) {
                  let near = null, bestD = 250;
                  for (const f of this.foes) {
                    if (f === e || f.h <= 0) continue;
                    const dd = dist(e, f);
                    if (dd < bestD) { bestD = dd; near = f; }
                  }
                  if (near) {
                    refUsed++;
                    const rCol = this.hasSyn(p, 'prismShatter') ? CYAN : ACCENT;
                    const rMult = this.hasSyn(p, 'prismShatter') ? 0.78 : 0.55;
                    this.beams.push({ x1: e.x, y1: e.y, x2: near.x, y2: near.y, w: 3.5, col: rCol, l: 0.08, maxL: 0.08 });
                    this.damage(near, tickDmg * rMult, p, false, rCol, true);
                  }
                }
              }
            }
          }
          this.sound(p.overTimer > 0 ? 460 : 380 + (p.beamHeat || 0) * 120, 0.05, 'sawtooth', 0.02, 260);
        } else if (wp.id === 'arc') {
          // Arc Whip: crackling tesla whip that locks targets in aim cone, overcharges single targets, & scales with Split + Ricochet!
          const forks = 1 + spread + extraB;
          const reach = wp.range + p.mods[1] * 55;
          const arcDmg = 19 * wp.dmgMult * (1 + 0.22 * p.mods[1]) * dmgMult;
          const hitSet = new Set();
          let primaryTarget = null;
          let extraHits = 0;
          for (let j = 0; j < forks; j++) {
            const wantAng = p.aim + (j - (forks - 1) / 2) * 0.28;
            let best = null, bestScore = 1e9;
            for (const e of this.foes) {
              if (e.h <= 0 || hitSet.has(e)) continue;
              const d = dist(p, e);
              if (d > reach + e.r) continue;
              let diff = abs(atan2(e.y - p.y, e.x - p.x) - wantAng);
              if (diff > pi) diff = tau - diff;
              if (diff < 0.72) {
                const scVal = d + diff * 220;
                if (scVal < bestScore) { bestScore = scVal; best = e; }
              }
            }
            if (best) {
              if (!primaryTarget) primaryTarget = best;
              hitSet.add(best);
              this.boltArc(p.x + cos(wantAng) * 16, p.y + sin(wantAng) * 16, best.x, best.y, '#5cf2ff');
              this.damage(best, arcDmg, p, false, '#5cf2ff', false, wp.critBonus);
              const bounces = 2 + p.mods[1] + p.mods[2] + p.mods[12];
              const chainRatio = 0.72 + p.mods[12] * 0.06;
              this.chainLightning(best, arcDmg * chainRatio, bounces, hitSet, p);
            } else if (primaryTarget && primaryTarget.h > 0) {
              // Extra Split forks focus-overcharge the primary target (bosses!)
              extraHits++;
              this.boltArc(p.x + cos(wantAng) * 16, p.y + sin(wantAng) * 16, primaryTarget.x, primaryTarget.y, CYAN);
              this.damage(primaryTarget, arcDmg * 0.42, p, false, '#5cf2ff', true, wp.critBonus);
            } else {
              const ex = p.x + cos(wantAng) * reach * 0.72, ey = p.y + sin(wantAng) * reach * 0.72;
              this.boltArc(p.x + cos(wantAng) * 16, p.y + sin(wantAng) * 16, ex, ey, '#5cf2ff');
            }
          }
          if (extraHits > 0 && primaryTarget && primaryTarget.h > 0) {
            this.burst(primaryTarget.x, primaryTarget.y, '#5cf2ff', 5, 130);
          }
          this.sound(p.overTimer > 0 ? 780 : 660, 0.08, 'sawtooth', 0.032, 310);
        } else if (wp.id === 'mortar') {
          const count = 1 + spread + extraB;
          const blastR = (wp.blastR + p.mods[1] * 18) * am;
          for (let j = 0; j < count; j++) {
            const ang = p.aim + (j - (count - 1) / 2) * 0.20;
            this.fireShot(p, ang, false, dmgMult * wp.dmgMult, {
              speed: wp.speed, life: wp.life, rad: wp.rad, critBonus: wp.critBonus,
              bounces: 0, pierce: 0, blastR, col: '#ff8b3d', kind: 'mortar'
            });
          }
          this.sound(195, 0.14, 'triangle', 0.045, 75);
        } else if (wp.id === 'flak') {
          const pellets = wp.pellets + spread * 2 + extraB;
          for (let j = 0; j < pellets; j++) {
            const off = (j - (pellets - 1) / 2) * (0.36 / max(1, pellets - 1)) + rnd(-0.03, 0.03);
            this.fireShot(p, p.aim + off, false, dmgMult * wp.dmgMult, {
              speed: wp.speed * rnd(0.90, 1.10), life: wp.life, col: ACCENT, kind: 'flak'
            });
          }
          this.sound(240, 0.11, 'sawtooth', 0.04, 75);
        } else if (wp.id === 'salvo') {
          const n = wp.missiles + spread + extraB;
          for (let j = 0; j < n; j++) {
            const off = (j - (n - 1) / 2) * 0.34;
            this.fireShot(p, p.aim + off, true, dmgMult * wp.dmgMult, {
              speed: wp.speed, life: wp.life, col: EMERALD, kind: 'salvo'
            });
          }
          this.sound(430, 0.1, 'sine', 0.032, 760);
        } else {
          const count = 1 + spread * 2 + extraB;
          const stepAng = wp.id === 'disc' ? 0.18 : 0.135;
          for (let j = 0; j < count; j++) {
            const jit = wp.jitter ? rnd(-wp.jitter, wp.jitter) : 0;
            const ang = p.aim + (j - (count - 1) / 2) * stepAng + jit;
            const sideOff = wp.id === 'torrent' ? ((p.volleyNum + j) % 2 ? 7 : -7) : 0;
            this.fireShot(p, ang, false, dmgMult * wp.dmgMult, {
              x: p.x + cos(ang) * 16 - sin(ang) * sideOff,
              y: p.y + sin(ang) * 16 + cos(ang) * sideOff,
              speed: wp.speed, pierce: wp.pierce, bounces: wp.bounces + p.mods[12],
              critBonus: wp.critBonus, life: wp.life, rad: wp.rad || 7,
              col: p.overTimer > 0 ? ACCENT : wp.col, kind: wp.id
            });
          }
          if (wp.id === 'rail') this.sound(760, 0.14, 'sawtooth', 0.045, 210);
          else if (wp.id === 'disc') this.sound(340, 0.11, 'triangle', 0.038, 620);
          else this.sound(p.overTimer > 0 ? 640 : 520, 0.055, 'triangle', 0.028, 220);
        }

        // Capstone: Nova Barrage (Split Volley Lv.4) — every 3rd volley fires +2 heavy hyper-bolts
        if (p.mods[0] >= 4 && p.volleyNum % 3 === 0) {
          for (const off of [-0.16, 0.16]) {
            this.fireShot(p, p.aim + off, false, dmgMult * 1.3, { speed: 1080, pierce: 1, col: ACCENT, kind: 'rail', rad: 8 });
          }
        }

        // Twin Rearguns
        if (p.mods[23] > 0) {
          const rPairs = p.mods[23];
          for (let j = 0; j < rPairs; j++) {
            const off = (j - (rPairs - 1) / 2) * 0.24;
            this.fireShot(p, p.aim + pi + off, false, dmgMult * 0.72, {
              x: p.x - cos(p.aim) * 14, y: p.y - sin(p.aim) * 14, speed: 780, col: CYAN
            });
            this.fireShot(p, p.aim + (j % 2 ? 1.38 : -1.38) + off * 0.5, false, dmgMult * 0.72, { speed: 780, col: CYAN });
          }
        }

        // Solar Lance (matches solo: every 5th volley, or 12th pulse for Thermal Beam)
        const lanceFreq = wp.id === 'beam' ? 12 : 5;
        if (p.mods[14] > 0 && p.volleyNum % lanceFreq === 0) {
          const bx1 = p.x + cos(p.aim) * 18, by1 = p.y + sin(p.aim) * 18;
          const bx2 = bx1 + cos(p.aim) * 1420, by2 = by1 + sin(p.aim) * 1420;
          const lanceDmg = (58 + p.mods[14] * 32) * dmgMult;
          this.beams.push({ x1: bx1, y1: by1, x2: bx2, y2: by2, w: 12 + p.mods[14] * 2, col: ACCENT, l: 0.26, maxL: 0.26 });
          for (const e of this.foes) {
            if (e.h > 0 && hitRay(bx1, by1, bx2, by2, e, 12)) {
              this.damage(e, lanceDmg, p, false, ACCENT);
              this.burst(e.x, e.y, ACCENT, 8, 170);
            }
          }
          this.sound(320, 0.22, 'sawtooth', 0.055, 880);
        }
      }

      // Null Core passive 620px auto Null Ray emitter (+ ECLIPSE PYRE siphon & 110px blast!)
      if (p.mods[24] > 0 && p.nullCd <= 0 && this.foes.length) {
        let best = null, bestD = 620;
        for (const e of this.foes) {
          if (e.h <= 0 || e.age < 0.25) continue;
          const d = dist(p, e);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          p.nullCd = 0.48 / ((1 + p.mods[5] * 0.14) * (p.overTimer > 0 ? 1.35 : 1) * furyMult);
          const epActive = this.hasSyn(p, 'eclipsePyre');
          const rayCol = epActive ? '#ff66b2' : '#e879f9';
          const nullDmg = (22 + this.wave * 1.8) * (1 + 0.22 * p.mods[1]);
          this.beams.push({ x1: p.x, y1: p.y, x2: best.x, y2: best.y, w: epActive ? 6.0 : 4.6, col: rayCol, l: 0.13, maxL: 0.13 });
          this.damage(best, nullDmg, p, false, rayCol);
          this.burst(best.x, best.y, rayCol, 4, 105);
          this.sound(690, 0.06, 'sine', 0.022, 420);
          if (epActive) {
            if (p.maxSh > 0 && p.sh < p.maxSh) p.sh = min(p.maxSh, p.sh + 2.5);
            else p.h = min(p.max, p.h + 2.5);
            if (p.sh > 0 || p.h > 1.01) {
              const rfLv = max(1, p.mods[25]);
              const pyreDmg = (10 + rfLv * 7 + (p.max + p.maxSh) * (0.045 + 0.022 * rfLv)) * 6 * (p.overTimer > 0 ? 1.25 : 1);
              const epR = 110 * am;
              this.shockwave(best.x, best.y, epR, '#ff66b2', 2.6, 0.28);
              this.burst(best.x, best.y, '#ff6d28', 10, 175);
              for (const f of this.foes) {
                if (f.h > 0 && dist(best, f) < epR + f.r) this.damage(f, pyreDmg, p, false, '#ff66b2', true);
              }
            }
          }
        }
      }

      // Seeker Swarm
      if (p.mods[8] > 0 && p.seek <= 0 && this.foes.length) {
        p.seek = max(0.35, 1.55 - p.mods[8] * 0.16) / ((p.overTimer > 0 ? 1.5 : 1) * nullSpd);
        const n = p.mods[8] * 2;
        for (let i = 0; i < n; i++) {
          this.fireShot(p, p.aim + (i - (n - 1) / 2) * 0.45, true, 1.15);
        }
        this.sound(420, 0.1, 'sine', 0.03, 780);
      }

      // Gravity Well
      if (p.mods[13] > 0 && p.wellCd <= 0 && this.foes.length) {
        p.wellCd = max(2.2, 5.2 - p.mods[13] * 0.65) / nullSpd;
        let best = null, bestScore = -1;
        for (const e of this.foes) {
          if (e.h <= 0 || e.age < 0.4) continue;
          let cnt = 0;
          for (const o of this.foes) if (o.h > 0 && dist(e, o) < 160) cnt++;
          if (cnt > bestScore) { bestScore = cnt; best = e; }
        }
        if (best) {
          const wellR = (120 + p.mods[13] * 18) * am;
          this.wells.push({
            owner: p.slot, x: best.x, y: best.y,
            r: wellR, l: 3.4 + p.mods[13] * 0.4, maxL: 3.4 + p.mods[13] * 0.4,
            tick: 0, dmg: 20 + p.mods[13] * 12, tethers: []
          });
          this.shockwave(best.x, best.y, wellR, VIOLET, 2.5, 0.4);
          this.sound(140, 0.28, 'sine', 0.045, 70);
        }
      }

      // Volatile Mines
      if (p.mods[20] > 0 && p.mineCd <= 0) {
        p.mineCd = max(0.95, 3.0 - p.mods[20] * 0.35) / nullSpd;
        const ownMines = this.mines.filter(m => m.owner === p.slot);
        if (ownMines.length < 3 + p.mods[20] * 2) {
          const ma = rnd(0, tau);
          this.mines.push({
            owner: p.slot,
            x: clamp(p.x + cos(ma) * 32, 34, 1246),
            y: clamp(p.y + sin(ma) * 32, 96, 636),
            l: 12, arm: 0.35, r: 135 * am, dmg: (85 + p.mods[20] * 34) * sh.constructMult
          });
          this.sound(280, 0.08, 'triangle', 0.025, 420);
        }
      }

      // Cryo Halo (synced radius 160 + 24*lvl; +35% & frost-nova pulse with SOLAR FORTRESS while shielded!)
      if (p.mods[17] > 0) {
        const sfActive = this.hasSyn(p, 'solarFortress') && p.sh > 0;
        const haloR = (160 + p.mods[17] * 24) * (sfActive ? 1.35 : 1) * am;
        for (const e of this.foes) {
          if (e.h > 0 && dist(p, e) < haloR + e.r) {
            e.slow = max(e.slow, sfActive ? 0.45 : 0.25);
            e.vuln = max(e.vuln || 0, 0.35);
          }
        }
        for (const b of this.haz) {
          if (dist(p, b) < haloR) b.chilled = 0.2;
        }
        if (sfActive && p.frostCd <= 0) {
          p.frostCd = 1.1 / nullSpd;
          this.shockwave(p.x, p.y, haloR, CYAN, 2.4, 0.32);
          for (const e of this.foes) {
            if (e.h > 0 && dist(p, e) < haloR + e.r) {
              this.damage(e, 34 + p.mods[17] * 18 + p.mods[15] * 12, p, false, CYAN, true);
              this.burst(e.x, e.y, CYAN, 4, 110);
            }
          }
        }
      }

      // Righteous Fire (PoE-style self-immolating solar burn aura scaling with Max Hull + Max Shield; ECLIPSE PYRE = +35% radius & -50% self-burn!)
      if (p.mods[25] > 0) {
        const rfLv = p.mods[25];
        const epActive = this.hasSyn(p, 'eclipsePyre');
        if (p.sh > 0 || p.h > 1.01) {
          const selfBurn = (5.5 + rfLv * 2.5) * (epActive ? 0.5 : 1) * dt;
          if (p.sh > 0) {
            const shDrain = min(p.sh, selfBurn);
            p.sh -= shDrain;
            const rem = selfBurn - shDrain;
            if (rem > 0) p.h = max(1, p.h - rem);
          } else {
            p.h = max(1, p.h - selfBurn);
          }
          p.rfTick = (p.rfTick || 0) - dt;
          if (p.rfTick <= 0) {
            p.rfTick = 1 / 6;
            const rfR = (145 + rfLv * 22) * (epActive ? 1.35 : 1) * am;
            const poolScale = (p.max + p.maxSh) * (0.045 + 0.022 * rfLv);
            const tickDmg = (10 + rfLv * 7 + poolScale) * (p.overTimer > 0 ? 1.25 : 1);
            const burnCol = epActive ? '#ff66b2' : '#ff6d28';
            for (const e of this.foes) {
              if (e.h > 0 && dist(p, e) < rfR + e.r) {
                this.damage(e, tickDmg, p, false, burnCol, true);
                if (random() < 0.35) this.burst(e.x, e.y, burnCol, 2, 85);
              }
            }
          }
        }
      }

      // Orbit Blades (synced radius 62 + bladeFlare*135, speed 4.2 + bladeFlare*3.5)
      if (p.mods[11] > 0) {
        const blades = p.mods[11] * 2;
        const radius = 62 + p.bladeFlare * 135;
        const speed = 4.2 + p.bladeFlare * 3.5;
        for (let i = 0; i < blades; i++) {
          const ba = this.clock * speed + i * tau / blades;
          const bx = p.x + cos(ba) * radius, by = p.y + sin(ba) * radius;
          for (const e of this.foes) {
            if (e.h > 0 && hypot(e.x - bx, e.y - by) < e.r + 14) {
              this.damage(e, (55 + p.mods[11] * 22) * dt * 6, p, false, CYAN, true);
            }
          }
          this.haz = this.haz.filter(b => {
            if (hypot(b.x - bx, b.y - by) < b.r + 14) {
              this.burst(b.x, b.y, CYAN, 3, 80);
              return false;
            }
            return true;
          });
        }
      }

      // Slammer Drones
      for (const dr of p.drones) {
        dr.cd -= dt;
        let target = null, bestD = 380;
        for (const e of this.foes) {
          if (e.h <= 0 || e.age < 0.4) continue;
          const d = dist(dr, e);
          if (d < bestD) { bestD = d; target = e; }
        }
        if (target && dr.cd <= 0) {
          const a = atan2(target.y - dr.y, target.x - dr.x);
          dr.vx += (cos(a) * 540 - dr.vx) * dt * 8;
          dr.vy += (sin(a) * 540 - dr.vy) * dt * 8;
          dr.a = atan2(dr.vy, dr.vx);
          if (dist(dr, target) < target.r + 13) {
            const dDmg = (34 + max(0, p.mods[3]) * 14) * sh.constructMult;
            this.damage(target, dDmg, p, false, CYAN);
            this.burst(dr.x, dr.y, CYAN, 7, 150);
            if (this.hasSyn(p, 'stormSwarm')) {
              this.chainLightning(target, dDmg * 0.72, 2 + p.mods[2], new Set([target]), p);
            }
            dr.vx = -cos(a) * 260; dr.vy = -sin(a) * 260;
            dr.cd = 0.55 / nullSpd;
          }
        } else {
          const oa = this.clock * 2.4 + dr.phase;
          const tx = p.x + cos(oa) * 62, ty = p.y + sin(oa) * 62;
          dr.vx += ((tx - dr.x) * 6 - dr.vx) * dt * 7;
          dr.vy += ((ty - dr.y) * 6 - dr.vy) * dt * 7;
          dr.a = atan2(dr.vy, dr.vx);
        }
        dr.x = clamp(dr.x + dr.vx * dt, 18, 1262);
        dr.y = clamp(dr.y + dr.vy * dt, 88, 646);
      }

      // Phantom Turrets
      for (let ti = 0; ti < p.turrets.length; ti++) {
        const tr = p.turrets[ti];
        const oa = this.clock * 1.15 + tr.phase + ti * 1.4;
        const tx = p.x + cos(oa) * 94, ty = p.y + sin(oa) * 94;
        tr.x += (tx - tr.x) * min(1, dt * 6.5);
        tr.y += (ty - tr.y) * min(1, dt * 6.5);
        tr.cd -= dt;
        let target = null, bestD = 520;
        for (const e of this.foes) {
          if (e.h <= 0 || e.age < 0.35) continue;
          const d = dist(tr, e);
          if (d < bestD) { bestD = d; target = e; }
        }
        if (target) {
          tr.a = atan2(target.y - tr.y, target.x - tr.x);
          if (tr.cd <= 0) {
            if (this.hasSyn(p, 'deadeyeMatrix')) {
              tr.cd = max(0.55, 1.05 - p.mods[19] * 0.12) / nullSpd;
              const bx2 = tr.x + cos(tr.a) * 900, by2 = tr.y + sin(tr.a) * 900;
              this.beams.push({ x1: tr.x, y1: tr.y, x2: bx2, y2: by2, w: 6, col: EMERALD, l: 0.22, maxL: 0.22 });
              for (const e of this.foes) {
                if (e.h > 0 && hitRay(tr.x, tr.y, bx2, by2, e, 8)) {
                  this.damage(e, (34 + p.mods[19] * 14) * sh.constructMult, p, true, EMERALD, false, 0, 2.8);
                }
              }
              this.sound(740, 0.11, 'sawtooth', 0.032, 340);
            } else {
              tr.cd = max(0.24, 0.56 - p.mods[19] * 0.07) / nullSpd;
              this.fireShot(p, tr.a, false, 0.85, {
                x: tr.x + cos(tr.a) * 12, y: tr.y + sin(tr.a) * 12,
                speed: 920, col: EMERALD, flatDmg: (22 + p.mods[19] * 8) * sh.constructMult
              });
              this.sound(620, 0.045, 'triangle', 0.02, 300);
            }
          }
        }
      }
    }

    // 2. Void Tether (rebuild active tethers array for clients to draw!)
    this.tethers = [];
    for (const p of this.livingPilots()) {
      if (p.mods[9] <= 0) continue;
      const targets = this.foes
        .filter(e => e.h > 0 && dist(p, e) < 285)
        .sort((a, b) => dist(p, a) - dist(p, b))
        .slice(0, p.mods[9]);
      for (const e of targets) {
        e.slow = 0.2;
        this.damage(e, (26 + 14 * p.mods[9]) * dt, p, false, VIOLET, true);
        this.tethers.push({ x1: p.x, y1: p.y, x2: e.x, y2: e.y, col: VIOLET });
      }
    }

    // 3. Gravity Wells (+ Event Horizon visual tethers!)
    for (let i = this.wells.length - 1; i >= 0; i--) {
      const w = this.wells[i];
      const owner = this.pilots[w.owner] || this.pilots[0];
      w.l -= dt;
      w.tick -= dt;
      w.tethers = [];
      for (const e of this.foes) {
        if (e.h <= 0) continue;
        const d = dist(w, e);
        if (d < w.r && d > 8) {
          const pull = (e.boss ? 55 : 220) * dt;
          e.x += (w.x - e.x) / d * pull;
          e.y += (w.y - e.y) / d * pull;
          e.slow = max(e.slow, 0.15);
        }
      }
      if (this.hasSyn(owner, 'eventHorizon')) {
        const near = this.foes.filter(e => e.h > 0 && dist(w, e) < w.r + 75).sort((a1, b1) => dist(w, a1) - dist(w, b1)).slice(0, 3);
        w.tethers = near.map(e => [r1(e.x), r1(e.y)]);
        if (w.tick <= 0) {
          for (const e of near) {
            this.damage(e, w.dmg * 0.55, owner, false, VIOLET, true);
            this.boltArc(w.x, w.y, e.x, e.y, VIOLET);
          }
        }
      }
      if (w.tick <= 0) {
        w.tick = 0.25;
        for (const e of this.foes) {
          if (e.h > 0 && dist(w, e) < w.r) this.damage(e, w.dmg * 0.42, owner, false, VIOLET, true);
        }
      }
      if (w.l <= 0) {
        if (this.hasSyn(owner, 'eventHorizon')) {
          this.shockwave(w.x, w.y, w.r * 1.15, VIOLET, 3.6, 0.4);
          this.burst(w.x, w.y, VIOLET, 20, 230);
          for (const e of this.foes) {
            if (e.h > 0 && dist(w, e) < w.r * 1.15) this.damage(e, 95 + owner.mods[13] * 35, owner, true, VIOLET, true);
          }
          this.sound(110, 0.3, 'sawtooth', 0.055, 42);
        }
        this.wells.splice(i, 1);
      }
    }

    // 4. Corona Trails
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const tr = this.trails[i];
      const owner = this.pilots[tr.owner] || this.pilots[0];
      tr.l -= dt;
      tr.tick -= dt;
      if (tr.tick <= 0) {
        tr.tick = 0.24;
        for (const e of this.foes) {
          if (e.h > 0 && hypot(e.x - tr.x, e.y - tr.y) < tr.r + e.r) {
            this.damage(e, tr.dmg, owner, false, ACCENT, true);
          }
        }
      }
      if (tr.l <= 0) this.trails.splice(i, 1);
    }

    // 5. Volatile Mines
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      const owner = this.pilots[m.owner] || this.pilots[0];
      m.l -= dt;
      m.arm -= dt;
      let detonate = m.l <= 0;
      if (m.arm <= 0 && !detonate) {
        let best = null, bestD = 165;
        for (const e of this.foes) {
          if (e.h <= 0) continue;
          const d = dist(m, e);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          const a = atan2(best.y - m.y, best.x - m.x);
          m.x += cos(a) * 145 * dt;
          m.y += sin(a) * 145 * dt;
          if (bestD < best.r + 18) detonate = true;
        }
      }
      if (detonate) {
        this.shockwave(m.x, m.y, m.r, RED, 3.2, 0.34);
        this.burst(m.x, m.y, RED, 18, 220);
        this.sound(140, 0.22, 'sawtooth', 0.05, 45);
        for (const e of this.foes) {
          if (e.h > 0 && dist(m, e) < m.r + e.r) this.damage(e, m.dmg, owner, false, RED, true);
        }
        this.mines.splice(i, 1);
      }
    }

    // 6. Vortex Magnet Nano-Orbs (pulled toward nearest living pilot)
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.l -= dt;
      o.vx *= 0.92; o.vy *= 0.92;
      const targetP = this.nearestLivingPilot(o);
      if (targetP) {
        const d = dist(o, targetP);
        const pullR = 230 + targetP.mods[22] * 70;
        if (d < pullR && d > 1) {
          const pull = (260 + targetP.mods[22] * 90) * dt;
          o.vx += (targetP.x - o.x) / d * pull * 5;
          o.vy += (targetP.y - o.y) / d * pull * 5;
        }
        o.x = clamp(o.x + o.vx * dt, 20, 1260);
        o.y = clamp(o.y + o.vy * dt, 88, 646);
        if (dist(o, targetP) < 22) {
          const lvl = max(1, targetP.mods[22]);
          targetP.h = min(targetP.max, targetP.h + 4 + lvl * 2.5);
          if (targetP.overTimer <= 0) targetP.over = min(100, targetP.over + 3.5 + lvl * 1.8);
          targetP.fury = 2.6;
          this.burst(o.x, o.y, VIOLET, 5, 110);
          this.sound(680, 0.06, 'sine', 0.025, 960);
          this.orbs.splice(i, 1);
          continue;
        }
      }
      if (o.l <= 0) this.orbs.splice(i, 1);
    }

    // 7. Beams decay
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].l -= dt;
      if (this.beams[i].l <= 0) this.beams.splice(i, 1);
    }

    // 8. Spawn enemies (batch spawning on deep breaches, capped active count for smooth performance)
    if (this.remain > 0 && (this.spawn -= dt) <= 0) {
      const fl = this.fleet(this.wave);
      const maxActive = this.pilotCount() >= 2 ? 78 : 64;
      if (this.foes.length < maxActive) {
        const toSpawn = min(this.remain, fl.batch || 1, max(1, maxActive - this.foes.length));
        for (let s = 0; s < toSpawn; s++) this.addEnemy();
      }
      this.spawn = fl.interval;
    }

    // 9. Update enemies (10 Normal Enemies + 3 Unique Dyson Wardens, targeting nearest living pilot)
    const sc = waveScaling(this.wave);
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const e = this.foes[i];
      if (e.h <= 0) { this.foes.splice(i, 1); continue; }
      e.age += dt;
      e.flash -= dt;
      e.slow -= dt;
      e.vuln = max(0, (e.vuln || 0) - dt);
      if (e.ramCd) { e.ramCd[0] = max(0, e.ramCd[0] - dt); e.ramCd[1] = max(0, e.ramCd[1] - dt); }
      // Aegis Elite slow barrier regen
      if (e.elite === 1 && e.sh < e.maxSh && e.flash <= -1.2) {
        e.sh = min(e.maxSh, e.sh + e.maxSh * 0.08 * dt);
      }
      const targetP = this.nearestLivingPilot(e);
      if (!targetP) continue;
      const a = e.a = atan2(targetP.y - e.y, targetP.x - e.x);
      const d = dist(targetP, e);
      if (e.age < 0.52) { e.vx = 0; e.vy = 0; continue; }

      const ox = e.x, oy = e.y;
      const eliteSpdMult = e.elite === 2 ? 1.28 : 1;
      const eliteCdMult = e.elite === 2 ? 0.72 : 1;
      const slowMult = (e.slow > 0 ? 0.52 : 1) * eliteSpdMult;

      if (e.type === 5 && e.lunge > 0) {
        e.lunge -= dt;
        e.x = clamp(e.x + cos(e.lockAngle) * 620 * slowMult * dt, 22, 1258);
        e.y = clamp(e.y + sin(e.lockAngle) * 620 * slowMult * dt, 92, 638);
        if (random() < 0.5) this.burst(e.x, e.y, '#ff7a33', 2, 70);
      } else if (e.type === 5 && e.aimLock > 0) {
        e.aimLock -= dt;
        if (e.aimLock <= 0) {
          e.lunge = 0.46;
          e.cd = (this.rule === 2 ? 1.9 : 2.6) * sc.cdMult * eliteCdMult;
          this.sound(220, 0.18, 'sawtooth', 0.045, 620);
          this.shockwave(e.x, e.y, 44, '#ff7a33', 2, 0.22);
        }
      } else {
        const baseSpeed = [
          min(245, 108 + this.wave * 8.5),
          d > 305 ? 108 : d < 255 ? -42 : 0,
          64,
          92,
          d > 405 ? 96 : d < 355 ? -46 : 0,
          104,
          d > 440 ? 78 : d < 360 ? -38 : 0,
          d > 340 ? 86 : d < 250 ? -40 : 0,
          88,
          76,
          [42, 34, 28][e.variant || 0]
        ][e.type] * slowMult;

        if (this.rule === 1 && !e.boss && e.type !== 2 && e.type !== 6) {
          const drift = (e.flankDir || 1) * 46 * slowMult * dt;
          e.x -= sin(a) * drift;
          e.y += cos(a) * drift;
        }
        e.x = clamp(e.x + cos(a) * baseSpeed * dt, 22, 1258);
        e.y = clamp(e.y + sin(a) * baseSpeed * dt, 92, 638);
      }
      e.vx = dt > 0.0005 ? (e.x - ox) / dt : 0;
      e.vy = dt > 0.0005 ? (e.y - oy) / dt : 0;

      // Boss laser pre-fire telegraph countdown (Boss 1: 4-way Prism Lasers | Boss 3: Phase 2 Sniper Lance)
      if (e.boss && e.aimLock > 0) {
        e.aimLock -= dt;
        if (e.aimLock <= 0) {
          if (e.variant === 0) {
            for (let k = 0; k < 4; k++) {
              const la = e.lockAngle + k * pi * 0.5;
              const bx2 = e.x + cos(la) * 950, by2 = e.y + sin(la) * 950;
              this.beams.push({ x1: e.x, y1: e.y, x2: bx2, y2: by2, w: 8, col: CYAN, l: 0.30, maxL: 0.30 });
              for (const lp of this.livingPilots()) {
                if (hitRay(e.x, e.y, bx2, by2, { x: lp.x, y: lp.y, r: 10 }, 6)) this.hitPilot(lp, 16);
              }
            }
            this.sound(680, 0.2, 'sawtooth', 0.045, 290);
          } else if (e.variant === 2) {
            const bx2 = e.x + cos(e.lockAngle) * 1100, by2 = e.y + sin(e.lockAngle) * 1100;
            this.beams.push({ x1: e.x, y1: e.y, x2: bx2, y2: by2, w: 9, col: RED, l: 0.24, maxL: 0.24 });
            for (const lp of this.livingPilots()) {
              if (hitRay(e.x, e.y, bx2, by2, { x: lp.x, y: lp.y, r: 10 }, 6)) this.hitPilot(lp, 18);
            }
            this.sound(520, 0.18, 'sawtooth', 0.05, 190);
          }
        }
      }

      const shoot = (ang, spd, col = RED, r = 6, extra = null) => {
        this.haz.push(Object.assign({ x: e.x, y: e.y, a: ang, v: spd * sc.shotSpdMult, col, r }, extra || {}));
      };

      if (e.type === 4) {
        if (e.aimLock > 0) {
          e.aimLock -= dt;
          if (e.aimLock <= 0) {
            for (let k = 0; k < 3; k++) shoot(e.lockAngle, 410 + k * 45, CYAN, 5.5, { lance: true });
            this.sound(460, 0.14, 'sawtooth', 0.04, 180);
            e.cd = (this.rule === 2 ? 1.85 : 2.55) * sc.cdMult * eliteCdMult;
          }
        } else if ((e.cd -= dt) <= 0) {
          e.aimLock = 0.78;
          e.lockAngle = a;
        }
      } else if (e.type === 5) {
        if (e.aimLock <= 0 && e.lunge <= 0 && (e.cd -= dt) <= 0 && d < 390) {
          e.aimLock = 0.48;
          e.lockAngle = a;
          this.sound(310, 0.12, 'triangle', 0.03, 520);
        }
      } else if (e.type === 6 && (e.cd -= dt) <= 0) {
        e.cd = (this.rule === 2 ? 2.1 : 2.85) * sc.cdMult * eliteCdMult;
        shoot(a + rnd(-0.08, 0.08), 185, '#7dff57', 9.5, { mortar: 1.15 });
        this.sound(210, 0.12, 'triangle', 0.035, 110);
      } else if (e.type === 7 && (e.cd -= dt) <= 0) {
        e.cd = (this.rule === 2 ? 2.6 : 3.4) * sc.cdMult * eliteCdMult;
        this.shockwave(e.x, e.y, 220, '#5ce1ff', 2.4, 0.4);
        this.sound(520, 0.16, 'sine', 0.03, 780);
        for (const ally of this.foes) {
          if (ally.h > 0 && !ally.boss && dist(e, ally) < 220) {
            const grant = ally.max * 0.24;
            ally.maxSh = max(ally.maxSh, grant);
            ally.sh = min(ally.maxSh, ally.sh + grant);
          }
        }
      } else if (e.type === 8 && (e.cd -= dt) <= 0) {
        e.cd = (this.rule === 2 ? 2.4 : 3.1) * sc.cdMult * eliteCdMult;
        this.shockwave(e.x, e.y, 44, '#e85cff', 2, 0.25);
        const ang = rnd(0, tau);
        e.x = clamp(targetP.x + cos(ang) * 195, 42, 1238);
        e.y = clamp(targetP.y + sin(ang) * 195, 108, 622);
        e.vx = 0; e.vy = 0;
        this.shockwave(e.x, e.y, 58, '#e85cff', 2.4, 0.3);
        const ba = atan2(targetP.y - e.y, targetP.x - e.x);
        shoot(ba - 0.14, 245, '#e85cff', 6);
        shoot(ba + 0.14, 245, '#e85cff', 6);
        this.sound(620, 0.11, 'sine', 0.03, 340);
      } else if (e.type === 9 && (e.cd -= dt) <= 0) {
        e.cd = (this.rule === 2 ? 1.55 : 2.1) * sc.cdMult * eliteCdMult;
        e.volley++;
        const base = e.volley * 0.39;
        for (let k = 0; k < 4; k++) shoot(base + k * pi * 0.5, 205, '#ffd447', 6.5);
        this.sound(300, 0.1, 'triangle', 0.03, 180);
      } else if ((e.boss || e.type === 1 || e.type === 2) && (e.cd -= dt) <= 0) {
        e.volley++;
        const phase = e.boss && e.h < e.max * 0.5;
        e.cd = (e.boss
          ? [1.08, 0.92, 0.94][e.variant] * (phase ? 0.8 : 1)
          : (this.rule === 2 ? 1.55 : 2.25)) * sc.cdMult * eliteCdMult;

        if (!e.boss) {
          const n = e.type === 2 ? 3 : 1;
          for (let k = 0; k < n; k++) shoot(a + (k - (n - 1) / 2) * 0.24, 210);
        } else if (e.variant === 0) {
          // BOSS 1 — AEGIS PRISM: Crystal Refraction Spokes + Telegraphed 4-Way Prism Lasers + Phase 2 Shield Surge
          const spokes = phase ? 16 : 12;
          for (let k = 0; k < spokes; k++) shoot(k * tau / spokes + this.clock * 0.55, phase ? 195 : 165, CYAN);
          if (e.volley % 2 === 0) for (let k = -1; k <= 1; k++) shoot(a + k * 0.16, 255, ACCENT);
          if (e.volley % 3 === 0 && e.aimLock <= 0) {
            e.aimLock = 0.55;
            e.lockAngle = this.clock * 0.6 + e.volley * 0.4;
            this.sound(440, 0.16, 'sine', 0.03, 680);
          }
          if (phase && e.volley % 6 === 0 && e.sh < e.maxSh * 0.6) {
            e.sh = min(e.maxSh, e.sh + e.maxSh * 0.32);
            this.shockwave(e.x, e.y, 110, CYAN, 3, 0.35);
          }
        } else if (e.variant === 1) {
          // BOSS 2 — HYDRA FOUNDRY: Forge Fans + Homing Seeker Pods + Fabricated Minion Squads
          for (let k = -3; k <= 3; k++) shoot(a + k * 0.15, 240, VIOLET);
          if (e.volley % 2 === 0) {
            for (const sgn of [-1, 1]) shoot(a + sgn * 0.85, 195, EMERALD, 8.5, { seek: 2.2 });
          }
          if (e.volley % 3 === 0) for (let k = 0; k < 10; k++) shoot(k * tau / 10 + this.clock, 155, CYAN);
          if (e.volley % (phase ? 3 : 4) === 0 && this.foes.length < 24) {
            const spawnType = phase && e.volley % 6 === 0 ? 3 : 0;
            for (let k = -1; k <= 1; k += 2) {
              const mh = ((spawnType === 3 ? 52 : 35) + this.wave * 3) * sc.hpMult;
              this.foes.push({
                id: this.nextFoeId++,
                x: e.x + k * 46, y: e.y + rnd(-22, 22),
                h: mh, max: mh, sh: 0, maxSh: 0,
                type: spawnType, boss: false, variant: 0, mini: spawnType === 0, elite: 0, r: spawnType === 3 ? 17 : 12,
                col: spawnType === 3 ? '#ff7bc3' : VIOLET, volley: 0, cd: 2, flash: 0, slow: 0, vuln: 0, age: 0.3, a: 0, aimLock: 0, lockAngle: 0, lunge: 0, flankDir: k, ramCd: [0, 0]
              });
            }
            this.shockwave(e.x, e.y, 92, VIOLET, 2.4, 0.32);
          }
        } else {
          // BOSS 3 — THE DYSON HEART: Gravitational Pull + Twin Spirals + Telegraphed Phase 2 Sniper Lances
          for (let k = 0; k < 12; k++) {
            const base = k * tau / 12;
            shoot(base + this.clock * 0.52, 148, ACCENT);
            shoot(base - this.clock * 0.52, 200, RED);
          }
          if (e.volley % 3 === 0) {
            this.shockwave(e.x, e.y, 340, RED, 3.2, 0.45);
            const pullF = phase ? 240 : 160;
            for (const lp of this.livingPilots()) {
              const pullD = max(1, dist(e, lp));
              lp.vx += ((e.x - lp.x) / pullD) * pullF;
              lp.vy += ((e.y - lp.y) / pullD) * pullF;
            }
            this.sound(95, 0.28, 'sine', 0.055, 48);
          }
          if (phase) {
            for (let k = -1; k <= 1; k++) shoot(a + k * 0.12, 285, WHITE, 7);
            if (e.volley % 2 === 0 && e.aimLock <= 0) {
              e.aimLock = 0.48;
              e.lockAngle = a;
              this.sound(360, 0.14, 'triangle', 0.035, 580);
            }
          }
        }
      }

      // Check collision against ALL living pilots (with fair 0.34s per-pilot ram cooldown!)
      for (const lp of this.livingPilots()) {
        if (dist(lp, e) < e.r + 12) {
          this.hitPilot(lp, e.type === 5 && e.lunge > 0 ? 24 : 18);
          if (!e.boss && (!e.ramCd || e.ramCd[lp.slot] <= 0)) {
            if (!e.ramCd) e.ramCd = [0, 0];
            e.ramCd[lp.slot] = 0.34;
            this.damage(e, this.curShip(lp).ramDmg, lp);
            this.burst(e.x, e.y, this.curShip(lp).col, 6, 140);
          }
        }
      }
    }

    // 10. Player projectiles
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const b = this.shots[i];
      const owner = this.pilots[b.owner] || this.pilots[0];
      const spdBoost = 1 + owner.mods[5] * 0.08;

      if (b.homing && this.foes.length) {
        let best = null, bestD = 420;
        for (const e of this.foes) {
          if (e.h <= 0 || b.seen.includes(e.id)) continue;
          const d = dist(b, e);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          const want = atan2(best.y - b.y, best.x - b.x);
          let diff = want - b.a;
          while (diff > pi) diff -= tau;
          while (diff < -pi) diff += tau;
          b.a += clamp(diff, -8.5 * dt, 8.5 * dt);
        }
      }
      const spd = (b.speed || (b.homing ? 540 : 840)) * (b.homing ? 1 : spdBoost);
      b.curSpd = spd;
      b.x += cos(b.a) * spd * dt;
      b.y += sin(b.a) * spd * dt;
      b.l -= dt;

      if (b.bounces > 0 && !b.homing) {
        let bounced = false;
        if (b.x < 16 || b.x > 1264) { b.a = pi - b.a; b.x = clamp(b.x, 16, 1264); bounced = true; }
        if (b.y < 86 || b.y > 646) { b.a = -b.a; b.y = clamp(b.y, 86, 646); bounced = true; }
        if (bounced) {
          b.bounces--;
          const ricCap = owner.mods[12] >= 4;
          b.extraDmg *= ricCap ? 1.30 : 1.15;
          if (ricCap) b.speed = min(1450, (b.speed || 840) * 1.20);
          if (b.kind === 'disc') b.seen = [];
          this.burst(b.x, b.y, b.col || CYAN, 4, 95);
          if (this.hasSyn(owner, 'prismShatter') && !b.splitGen && this.shots.length < 260) {
            for (const sgn of [-1, 1]) {
              this.fireShot(owner, b.a + sgn * 0.28, false, b.extraDmg * 0.65, {
                x: b.x, y: b.y, bounces: 0, splitGen: 1, col: CYAN, life: 0.75
              });
            }
          }
        }
      }

      const detonateMortar = (bx, by, directTarget) => {
        const blastR = b.blastR || 108;
        const mDmg = 19 * (0.90 ** owner.mods[0]) * (1 + 0.22 * owner.mods[1]) * b.extraDmg;
        this.shockwave(bx, by, blastR, '#ff8b3d', 3.0, 0.30);
        this.burst(bx, by, '#ff8b3d', 16, 210, 2.6);
        this.sound(135, 0.18, 'sawtooth', 0.045, 48);
        for (const f of this.foes) {
          if (f.h > 0 && dist({ x: bx, y: by }, f) < blastR + f.r) {
            this.damage(f, f === directTarget ? mDmg : mDmg * 0.82, owner, false, '#ff8b3d', f !== directTarget, b.critBonus || 0);
          }
        }
      };

      let removed = false;
      const hitPad = b.rad || 7;
      for (const e of this.foes) {
        if (e.h > 0 && !b.seen.includes(e.id) && dist(b, e) < e.r + hitPad) {
          if (b.kind === 'mortar') {
            detonateMortar(b.x, b.y, e);
            this.shots.splice(i, 1);
            removed = true;
            break;
          }
          b.seen.push(e.id);
          const dmg = b.flatDmg > 0
            ? b.flatDmg
            : 19 * (0.88 ** owner.mods[0]) * (1 + 0.22 * owner.mods[1]) * b.extraDmg;
          this.damage(e, dmg, owner, false, b.col || (b.homing ? ACCENT : CYAN), false, b.critBonus || 0);
          this.burst(b.x, b.y, b.col || (b.homing ? ACCENT : CYAN), 4, 110);

          if (this.hasSyn(owner, 'sunbreaker') && (owner.mods[1] > 0 || (b.pierce || 0) > 0) && !b.homing) {
            const sbR = 76 * this.aoeMult(owner);
            this.shockwave(e.x, e.y, sbR, ACCENT, 2, 0.22);
            for (const f of this.foes) {
              if (f !== e && f.h > 0 && dist(e, f) < sbR) this.damage(f, dmg * 0.65, owner, false, ACCENT, true);
            }
          }
          if (b.homing && this.hasSyn(owner, 'seekerArc')) {
            this.chainLightning(e, dmg * 0.8, 2 + owner.mods[2], new Set([e]), owner);
          }

          if (b.homing || b.seen.length > owner.mods[1] + (b.pierce || 0)) {
            if (!b.homing && b.bounces > 0) {
              let nextT = null, bestD = 320;
              for (const f of this.foes) {
                if (f.h <= 0 || b.seen.includes(f.id)) continue;
                const d = dist(b, f);
                if (d < bestD) { bestD = d; nextT = f; }
              }
              b.bounces--;
              const ricCap = owner.mods[12] >= 4;
              b.extraDmg *= ricCap ? 1.30 : 1.15;
              if (ricCap) b.speed = min(1450, (b.speed || 840) * 1.20);
              if (b.kind === 'disc') b.seen = [e.id];
              b.a = nextT ? atan2(nextT.y - b.y, nextT.x - b.x) : (b.a + pi + rnd(-0.6, 0.6));
              if (this.hasSyn(owner, 'prismShatter') && !b.splitGen && this.shots.length < 260) {
                for (const sgn of [-1, 1]) {
                  this.fireShot(owner, b.a + sgn * 0.34, false, b.extraDmg * 0.62, {
                    x: b.x, y: b.y, bounces: 0, splitGen: 1, col: CYAN, life: 0.72, seen: b.seen
                  });
                }
              }
            } else {
              this.shots.splice(i, 1);
              removed = true;
            }
            break;
          }
        }
      }
      if (!removed && (b.l <= 0 || b.x < -30 || b.x > 1310 || b.y < 60 || b.y > 750)) {
        if (b.kind === 'mortar' && b.l <= 0) detonateMortar(b.x, b.y, null);
        this.shots.splice(i, 1);
      }
    }

    // 11. Enemy hazards (homing boss seekers + mortar airbursts + chilled slow)
    const mortarBursts = [];
    for (let i = this.haz.length - 1; i >= 0; i--) {
      const b = this.haz[i];
      if (b.chilled > 0) b.chilled -= dt;
      if (b.seek > 0) {
        b.seek -= dt;
        const tp = this.nearestLivingPilot(b);
        if (tp) {
          const want = atan2(tp.y - b.y, tp.x - b.x);
          let diff = want - b.a;
          while (diff > pi) diff -= tau;
          while (diff < -pi) diff += tau;
          b.a += clamp(diff, -2.4 * dt, 2.4 * dt);
        }
      }
      const spdMult = b.chilled > 0 ? 0.55 : 1;
      b.curSpd = b.v * spdMult;
      b.x += cos(b.a) * b.curSpd * dt;
      b.y += sin(b.a) * b.curSpd * dt;
      if (b.mortar > 0) {
        b.mortar -= dt;
        if (b.mortar <= 0) {
          this.shockwave(b.x, b.y, 48, '#7dff57', 2, 0.24);
          this.burst(b.x, b.y, '#7dff57', 8, 120);
          for (let k = 0; k < 8; k++) {
            mortarBursts.push({ x: b.x, y: b.y, a: k * tau / 8 + 0.2, v: 215 * sc.shotSpdMult, col: '#7dff57', r: 5.5 });
          }
          this.haz.splice(i, 1);
          continue;
        }
      }
      let hit = false;
      for (const lp of this.livingPilots()) {
        if (dist(b, lp) < b.r + 11) {
          this.hitPilot(lp, b.lance ? 20 : 12);
          hit = true;
          break;
        }
      }
      if (hit || b.x < -30 || b.x > 1310 || b.y < 60 || b.y > 750) {
        this.haz.splice(i, 1);
      }
    }
    if (mortarBursts.length) {
      this.haz.push(...mortarBursts);
    }
    if (this.beams.length > 36) this.beams.splice(0, this.beams.length - 36);

    // 12. Wave clear check (purely endless progression!)
    if (this.mode === 'play' && this.remain === 0 && !this.foes.length) {
      this.refit();
    }
  }

  getSnapshot(forSlot, events) {
    return {
      t: 'snap',
      seq: ++this.snapSeq,
      code: this.code,
      slot: forSlot,
      host: this.hostSlot,
      mode: this.mode,
      wave: this.wave,
      sector: this.sector,
      variant: this.variant,
      rule: this.rule,
      total: this.total,
      remain: this.remain,
      score: this.score,
      combo: this.combo,
      clock: round(this.clock * 1000) / 1000,
      stats: { bk: this.bossKills, ek: this.eliteKills, rt: round(this.runTime) },
      pilots: this.pilots.map(p => ({
        slot: p.slot,
        con: p.connected,
        name: p.name,
        col: p.tagCol,
        x: r1(p.x), y: r1(p.y),
        vx: r1(p.vx), vy: r1(p.vy),
        aim: r2(p.aim),
        h: round(p.h), max: round(p.max),
        sh: round(p.sh), maxSh: round(p.maxSh),
        cd: r2(max(0, p.cd)), inv: r2(max(0, p.inv)), dash: r2(max(0, p.dash)),
        over: round(p.over), overT: r2(max(0, p.overTimer)),
        bf: r2(p.bladeFlare),
        down: p.downed, rev: r2(p.reviveProg),
        w: p.weaponId, s: p.shipId,
        dc: p.draftCount,
        dd: p.draftDone,
        dk: p.draftKind,
        kills: p.kills,
        dmg: round(p.dmgDealt),
        syn: Array.from(p.unlockedSyn),
        caps: Array.from(p.unlockedCaps),
        // Only send full mods + draft choices for the owning pilot (or compact mod counts for wingman rendering)
        m11: p.mods[11], m17: p.mods[17], m21: p.mods[21], m25: p.mods[25], m26: p.mods[26],
        mods: p.slot === forSlot ? p.mods : undefined,
        draft: (this.mode === 'draft' && p.slot === forSlot) ? {
          kind: p.draftKind,
          locked: p.draftLocked,
          choices: p.choices,
          done: p.draftDone,
          rerolls: p.rerolls,
          banishes: p.banishes,
          picksLeft: p.draftPicksLeft || 1
        } : undefined,
        dr: p.drones.map(d => [r1(d.x), r1(d.y), r2(d.a), round(d.vx || 0), round(d.vy || 0)]),
        tu: p.turrets.map(t => [r1(t.x), r1(t.y), r2(t.a)])
      })),
      foes: this.foes.map(e => [
        r1(e.x), r1(e.y), round(e.h), round(e.max), round(e.sh), round(e.maxSh),
        e.type, e.boss ? 1 : 0, e.r, e.col, r2(e.a), r2(e.age),
        e.flash > 0 ? 1 : 0, e.slow > 0 ? 1 : 0, e.aimLock > 0 ? r2(e.aimLock) : 0, r2(e.lockAngle || 0),
        e.variant || 0, e.lunge > 0 ? 1 : 0,
        e.id, round(e.vx || 0), round(e.vy || 0), e.elite || 0
      ]),
      // Flat packed numeric tuples for shots & haz (~65% smaller than nested JSON arrays!)
      sp: (() => {
        const out = new Array(this.shots.length * 5);
        for (let i = 0; i < this.shots.length; i++) {
          const b = this.shots[i], j = i * 5;
          const ki = SHOT_KIND_MAP[b.kind] ?? 0;
          const ci = PACK_PAL_MAP[(b.col || '').toLowerCase()] ?? 0;
          out[j] = round(b.x);
          out[j + 1] = round(b.y);
          out[j + 2] = round(b.a * 100);
          out[j + 3] = ki | (b.homing ? 16 : 0) | (ci << 5);
          out[j + 4] = round(b.curSpd || b.speed || (b.homing ? 540 : 840));
        }
        return out;
      })(),
      hp: (() => {
        const out = new Array(this.haz.length * 5);
        for (let i = 0; i < this.haz.length; i++) {
          const b = this.haz[i], j = i * 5;
          const ci = PACK_PAL_MAP[(b.col || RED).toLowerCase()] ?? 3;
          out[j] = round(b.x);
          out[j + 1] = round(b.y);
          out[j + 2] = round(b.a * 100);
          out[j + 3] = min(63, round((b.r || 6) * 2)) | (b.lance ? 64 : 0) | (b.chilled > 0 ? 128 : 0) | (ci << 8);
          out[j + 4] = round(b.curSpd || b.v || 200);
        }
        return out;
      })(),
      wells: this.wells.map(w => [r1(w.x), r1(w.y), round(w.r), r2(w.l), r1(w.maxL), w.tethers || []]),
      trails: this.trails.map(tr => [r1(tr.x), r1(tr.y), round(tr.r), r2(tr.l), r1(tr.maxL)]),
      mines: this.mines.map(m => [r1(m.x), r1(m.y), m.arm <= 0 ? 1 : 0]),
      orbs: this.orbs.map(o => [r1(o.x), r1(o.y), round(o.vx || 0), round(o.vy || 0)]),
      beams: this.beams.map(bm => [r1(bm.x1), r1(bm.y1), r1(bm.x2), r1(bm.y2), bm.w, bm.col, r2(bm.l), r2(bm.maxL)]),
      tethers: this.tethers.map(te => [r1(te.x1), r1(te.y1), r1(te.x2), r1(te.y2)]),
      ev: events
    };
  }
}

const exported = { CoopRoom, WEAPONS, SHIPS, SYNERGIES, CAPSTONES, CAPS, SHOT_KINDS, PACK_PAL };
if (typeof module !== 'undefined' && module.exports) {
  module.exports = exported;
}
if (root) {
  root.HeliosCoopEngine = exported;
}
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
