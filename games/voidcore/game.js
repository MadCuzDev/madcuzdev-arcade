/* =========================================================================
   VOIDCORE BREAKER — Core Game Engine, Physics, Ship Builder, Skill Web & Forge
   Zero external dependencies, runs 100% offline over file:// and http://
   ========================================================================= */
(function () {
  'use strict';

  const DATA = window.VOIDCORE_DATA;
  const AUDIO = window.VOIDCORE_AUDIO;
  const SAVE_KEY = 'voidcore_breaker_save_v1';

  // Utility helpers
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));

  function fmtNum(n) {
    if (!Number.isFinite(n)) return '0';
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
    return Math.floor(n).toLocaleString();
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // =========================================================================
  // PERSISTENT GAME STATE
  // =========================================================================
  function createDefaultState() {
    const grid = [];
    for (let r = 0; r < 7; r++) {
      grid.push(new Array(7).fill(null));
    }
    // Starter Dreadnought Loadout (immediately shows synergy conduits!)
    grid[3][3] = 'reactor';
    grid[2][3] = 'laser';
    grid[3][2] = 'laser';
    grid[3][4] = 'slammer';
    grid[2][2] = 'capacitor';

    return {
      ore: 60,
      astral: 0,
      relicShards: 5,
      totalDives: 0,
      unlockedWorlds: 1,
      clearedWorlds: {},
      selectedWorld: 0,
      shipGrid: grid,
      moduleInventory: [],
      modulePurchases: {},
      skills: {},
      relics: [],
      equippedRelicIds: [],
      nextRelicId: 1,
      settings: {
        muted: false,
        autoFire: false
      }
    };
  }

  let state = createDefaultState();

  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      state = Object.assign(def, parsed);
      state.settings = Object.assign(def.settings, parsed.settings || {});
      state.skills = parsed.skills || {};
      state.modulePurchases = parsed.modulePurchases || {};
      state.clearedWorlds = parsed.clearedWorlds || {};
      if (!Array.isArray(state.shipGrid) || state.shipGrid.length !== 7) {
        state.shipGrid = def.shipGrid;
      }
      state.shipGrid[3][3] = 'reactor';
      if (!Array.isArray(state.moduleInventory)) state.moduleInventory = [];
      if (!Array.isArray(state.relics)) state.relics = [];
      if (!Array.isArray(state.equippedRelicIds)) state.equippedRelicIds = [];
      state.selectedWorld = clamp(state.selectedWorld || 0, 0, Math.max(0, state.unlockedWorlds - 1));
    } catch (e) {
      state = createDefaultState();
    }
  }

  // =========================================================================
  // SKILL, RELIC & SHIP SYNERGY CALCULATOR
  // =========================================================================
  function getSkillRank(id) {
    return state.skills[id] || 0;
  }

  function isSlotUnlocked(r, c) {
    // Center 5x5 (rows 1..5, cols 1..5) always unlocked
    if (r >= 1 && r <= 5 && c >= 1 && c <= 5) return true;
    const hull2 = getSkillRank('eng_hull2') > 0;
    if (hull2) return true;
    const hull1 = getSkillRank('eng_hull1') > 0;
    if (hull1) {
      // Unlock cardinal outer wings (non-corners: middle 3 of each outer edge)
      const isCornerEdge = (r === 0 || r === 6) && (c === 0 || c === 6);
      const isNearCorner =
        ((r === 0 || r === 6) && (c === 1 || c === 5)) ||
        ((c === 0 || c === 6) && (r === 1 || r === 5));
      if (!isCornerEdge && !isNearCorner) return true;
    }
    return false;
  }

  function getMaxRelicSlots() {
    return 3 + (getSkillRank('eng_relic_slot') > 0 ? 1 : 0);
  }

  function getEquippedRelics() {
    const idSet = new Set(state.equippedRelicIds);
    return state.relics.filter((r) => idSet.has(r.id));
  }

  function hasCorruption(corruptionId) {
    return getEquippedRelics().some((r) => r.corrupted && r.corruptionId === corruptionId);
  }

  function computePlayerBonuses() {
    const relicAmp = 1 + getSkillRank('eng_relic_amp') * 0.22;
    const relicTotals = {
      allDmg: 0,
      fireRate: 0,
      oreMult: 0,
      critChance: 0,
      aoeSize: 0,
      coreDmg: 0,
      diveTime: 0,
      comboGain: 0,
      relicGain: 0,
      adjBoost: 0,
      pulseCd: 0,
      pullRange: 0
    };

    const affixMap = {};
    DATA.RELIC_AFFIXES.forEach((a) => { affixMap[a.id] = a; });

    for (const relic of getEquippedRelics()) {
      for (const af of relic.affixes) {
        const def = affixMap[af.id];
        if (!def) continue;
        const val = def.tiers[clamp(af.tier - 1, 0, 4)] * relicAmp;
        relicTotals[af.id] = (relicTotals[af.id] || 0) + val;
      }
    }

    const adjRelicMult = 1 + relicTotals.adjBoost / 100;
    const capBonus = (0.45 + getSkillRank('eng_cap') * 0.15) * adjRelicMult;
    const thrBonus = (0.35 + getSkillRank('eng_ovc') * 0.12) * adjRelicMult;
    const prismForks = 2 + (getSkillRank('eng_prism') >= 3 ? 1 : 0);
    const prismDmgBonus = getSkillRank('eng_prism') * 0.15;

    const violetBeams = hasCorruption('violet_beams');
    const shardSlammer = hasCorruption('shard_slammer');
    const arcOverload = hasCorruption('arc_overload');
    const pulseEcho = hasCorruption('pulse_echo');
    const chronoFeast = hasCorruption('chrono_feast');
    const clusterMortar = hasCorruption('cluster_mortar');
    const mawFloor = hasCorruption('maw_floor');
    const coreBreaker = hasCorruption('core_breaker');

    const baseDmgMult =
      (1 + getSkillRank('origin') * 0.15) *
      (1 + relicTotals.allDmg / 100);

    const laserMortarMult = 1 + getSkillRank('frac_beam') * 0.22;
    const globalFireRate =
      (1 + getSkillRank('swarm_overcharge') * 0.14) *
      (1 + relicTotals.fireRate / 100);

    const diveDuration = 50 + getSkillRank('maw_duration') * 6 + relicTotals.diveTime;
    const critChance = clamp((getSkillRank('frac_crit') * 7 + relicTotals.critChance) / 100, 0, 0.85);
    const aoeMult =
      (1 + getSkillRank('frac_aoe') * 0.18 + relicTotals.aoeSize / 100) *
      (violetBeams ? 2.0 : 1.0);

    const pulseCooldown = Math.max(
      2.1,
      6.0 * (1 - getSkillRank('frac_pulse') * 0.12) / (1 + relicTotals.pulseCd / 100)
    );
    const pulseDmgMult = 1 + getSkillRank('frac_pulse') * 0.45;

    const coreDmgMult =
      (1 + getSkillRank('frac_supernova') * 0.50 + relicTotals.coreDmg / 100) *
      (coreBreaker ? 2.4 : 1.0);

    const oreMult =
      (1 + getSkillRank('origin') * 0.10) *
      (1 + getSkillRank('maw_yield') * 0.20) *
      (1 + relicTotals.oreMult / 100);

    const comboCap = 10.0 + getSkillRank('maw_combo') * 3.0;
    const comboGainMult =
      (1 + getSkillRank('maw_combo') * 0.25 + relicTotals.comboGain / 100) *
      (mawFloor ? 1.8 : 1.0);

    const relicDropMult =
      (1 + getSkillRank('maw_relics') * 0.25 + relicTotals.relicGain / 100) *
      (chronoFeast ? 1.5 : 1.0);

    const astralYieldMult =
      1 + getSkillRank('maw_astral') * 0.35 + getSkillRank('frac_supernova') * 0.25;

    return {
      capBonus,
      thrBonus,
      prismForks,
      prismDmgBonus,
      baseDmgMult,
      laserMortarMult,
      globalFireRate,
      diveDuration,
      critChance,
      aoeMult,
      pulseCooldown,
      pulseDmgMult,
      coreDmgMult,
      oreMult,
      comboCap,
      comboGainMult,
      relicDropMult,
      astralYieldMult,
      pullRangeBonus: getSkillRank('maw_pull') * 65 + relicTotals.pullRange,
      shardSpeedMult: 1 + getSkillRank('maw_pull') * 0.25,
      chainBlastChance: getSkillRank('frac_chain') * 0.18,
      executeBonus: getSkillRank('frac_pierce') * 0.30,
      burnRank: getSkillRank('frac_burn'),
      slammerSpeedMult: 1 + getSkillRank('swarm_speed') * 0.16,
      slammerDmgMult: 1 + getSkillRank('swarm_speed') * 0.20,
      slammerBonusCount: getSkillRank('swarm_count'),
      arcBonusChains: getSkillRank('swarm_arc') + (arcOverload ? 3 : 0),
      arcDmgMult: 1 + getSkillRank('swarm_arc') * 0.18,
      mitosisChance: getSkillRank('swarm_mitosis') * 0.22,
      sentinelDmgMult: 1 + getSkillRank('swarm_hunter') * 0.40,
      sentinelTimeBonus: 4 + getSkillRank('swarm_hunter') * 1 + (chronoFeast ? 5 : 0),
      slammerSplash: getSkillRank('swarm_slam') > 0 ? 32 + getSkillRank('swarm_slam') * 14 : 0,
      swarmSingularityRank: getSkillRank('swarm_singularity'),
      vortexChance: getSkillRank('maw_vortex') * 0.16,
      feastRank: getSkillRank('maw_feast'),
      moduleDiscount: 1 - getSkillRank('eng_discount') * 0.10,
      // Corruptions
      violetBeams,
      shardSlammer,
      arcOverload,
      pulseEcho,
      chronoFeast,
      clusterMortar,
      mawFloor,
      coreBreaker
    };
  }

  function evaluateShipGrid() {
    const bonuses = computePlayerBonuses();
    const mounts = [];
    const links = [];
    let vacuumPull = 145 + bonuses.pullRangeBonus;
    let vacuumMawBonus = 0;
    let totalEstimatedDps = 0;
    let counts = { laser: 0, slammer: 0, mortar: 0, arc: 0, vacuum: 0, capacitor: 0, thruster: 0, prism: 0 };

    const dirs = [
      [-1, 0], [1, 0], [0, -1], [0, 1]
    ];

    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const modId = state.shipGrid[r][c];
        if (!modId) continue;
        if (counts[modId] !== undefined) counts[modId]++;

        let dmgMult = 1;
        let sizeMult = 1;
        let rateMult = 1;
        let forks = 0;
        let activeBoosters = [];

        if (modId !== 'reactor') {
          for (const [dr, dc] of dirs) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= 7 || nc < 0 || nc >= 7) continue;
            const nId = state.shipGrid[nr][nc];
            if (!nId) continue;
            if (nId === 'reactor') {
              dmgMult += 0.15;
              rateMult += 0.10;
              activeBoosters.push('reactor');
              links.push({ r1: nr, c1: nc, r2: r, c2: c, color: DATA.MODULES.reactor.color });
            } else if (nId === 'capacitor') {
              dmgMult += bonuses.capBonus;
              sizeMult += 0.22;
              activeBoosters.push('capacitor');
              links.push({ r1: nr, c1: nc, r2: r, c2: c, color: DATA.MODULES.capacitor.color });
            } else if (nId === 'thruster') {
              rateMult += bonuses.thrBonus;
              activeBoosters.push('thruster');
              links.push({ r1: nr, c1: nc, r2: r, c2: c, color: DATA.MODULES.thruster.color });
            } else if (nId === 'prism') {
              forks += bonuses.prismForks;
              activeBoosters.push('prism');
              links.push({ r1: nr, c1: nc, r2: r, c2: c, color: DATA.MODULES.prism.color });
            }
          }
        }

        const modDef = DATA.MODULES[modId];
        const mount = {
          r,
          c,
          id: modId,
          def: modDef,
          localX: (c - 3) * 11,
          localY: (r - 3) * 11,
          dmgMult,
          sizeMult,
          rateMult,
          forks,
          activeBoosters,
          cooldown: Math.random() * 0.4
        };
        mounts.push(mount);

        // Estimate DPS for telemetry
        if (modId === 'laser') {
          const beamMult = bonuses.violetBeams ? 1.25 : 1.0;
          const forkMult = 1 + forks * (0.55 + bonuses.prismDmgBonus);
          totalEstimatedDps += modDef.baseDps * dmgMult * rateMult * bonuses.baseDmgMult * bonuses.laserMortarMult * bonuses.globalFireRate * beamMult * forkMult;
        } else if (modId === 'slammer') {
          const dCount = modDef.drones + bonuses.slammerBonusCount + (forks > 0 ? 1 : 0);
          totalEstimatedDps += modDef.baseDps * dCount * 0.65 * dmgMult * rateMult * bonuses.baseDmgMult * bonuses.slammerDmgMult * bonuses.globalFireRate;
        } else if (modId === 'mortar') {
          const dps = (modDef.baseDmg / modDef.fireInterval) * (1 + forks * 0.35);
          totalEstimatedDps += dps * dmgMult * rateMult * bonuses.baseDmgMult * bonuses.laserMortarMult * bonuses.globalFireRate;
        } else if (modId === 'arc') {
          const chains = modDef.chains + bonuses.arcBonusChains + forks;
          const dps = (modDef.baseDmg / modDef.fireInterval) * (1 + chains * 0.42);
          totalEstimatedDps += dps * dmgMult * rateMult * bonuses.baseDmgMult * bonuses.arcDmgMult * bonuses.globalFireRate;
        } else if (modId === 'vacuum') {
          vacuumPull += modDef.pullBonus * sizeMult;
          vacuumMawBonus += modDef.mawBonus * dmgMult;
        }
      }
    }

    return {
      bonuses,
      mounts,
      links,
      counts,
      vacuumPull,
      vacuumMawBonus,
      totalEstimatedDps
    };
  }

  function getModuleCost(modId) {
    const def = DATA.MODULES[modId];
    const bought = state.modulePurchases[modId] || 0;
    const discount = computePlayerBonuses().moduleDiscount;
    return Math.max(15, Math.round(def.baseCost * Math.pow(def.costScale, bought) * discount));
  }

  // =========================================================================
  // CANVAS & BACKGROUND NEBULA ENGINE
  // =========================================================================
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);

  const bgCanvas = document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d');
  let stars = [];

  function initStars() {
    stars = [];
    for (let i = 0; i < 190; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() < 0.82 ? rand(0.6, 1.5) : rand(1.6, 2.6),
        phase: Math.random() * Math.PI * 2,
        speed: rand(0.8, 2.6),
        layer: Math.random() < 0.5 ? 1 : 2,
        hue: Math.random() < 0.25 ? '#b8e8ff' : (Math.random() < 0.35 ? '#e4c7ff' : '#ffffff')
      });
    }
  }

  function rebuildNebulaBackdrop(worldIdx) {
    const world = DATA.WORLDS[worldIdx || 0];
    bgCanvas.width = W;
    bgCanvas.height = H;
    const grad = bgCtx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    grad.addColorStop(0, world.colors.bg2);
    grad.addColorStop(1, world.colors.bg1);
    bgCtx.fillStyle = grad;
    bgCtx.fillRect(0, 0, W, H);

    // Volumetric cosmic nebula clouds
    const blobs = [
      { x: W * 0.22, y: H * 0.30, r: Math.max(W, H) * 0.42, c: world.colors.nebulaA },
      { x: W * 0.78, y: H * 0.68, r: Math.max(W, H) * 0.45, c: world.colors.nebulaB },
      { x: W * 0.62, y: H * 0.24, r: Math.max(W, H) * 0.32, c: world.colors.nebulaA },
      { x: W * 0.34, y: H * 0.78, r: Math.max(W, H) * 0.35, c: world.colors.nebulaB }
    ];
    for (const b of blobs) {
      const g = bgCtx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, b.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      bgCtx.fillStyle = g;
      bgCtx.fillRect(0, 0, W, H);
    }
  }

  function handleResize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    initStars();
    rebuildNebulaBackdrop(state.selectedWorld);
    dive.cx = W * 0.5;
    dive.cy = H * 0.52;
    if (dive.cells && dive.cells.length > 0) {
      updateCellWorldPositions();
    }
    resizeConstellationCanvas();
  }

  // =========================================================================
  // LIVE DIVE SIMULATION STATE
  // =========================================================================
  let mode = 'hangar'; // 'hangar' | 'dive'
  const input = {
    mx: W * 0.5 + 220,
    my: H * 0.5,
    lmb: false,
    keys: {}
  };

  const dive = {
    world: DATA.WORLDS[0],
    evalShip: null,
    cx: W * 0.5,
    cy: H * 0.52,
    hexSize: 22,
    planetRadius: 200,
    planetAngle: 0,
    cells: [],
    coreCell: null,
    coreExposed: false,
    cellsBroken: 0,
    totalCells: 0,
    timeLeft: 50,
    maxTime: 50,
    pulseCd: 0,
    pulseMaxCd: 6,
    pulseEchoQueue: [],
    // Void Maw
    mawAngle: -0.7,
    mawX: 0,
    mawY: 0,
    mawCombo: 1.0,
    mawComboTimer: 0,
    mawPulse: 0,
    peakCombo: 1.0,
    shardsEatenTotal: 0,
    // Ship
    ship: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      orbitAngle: -Math.PI * 0.5,
      shieldFlash: 0
    },
    // Dynamic Entities
    shards: [],
    particles: [],
    mortars: [],
    drones: [],
    sentinels: [],
    enemyBolts: [],
    vortexes: [],
    beams: [],
    arcs: [],
    shockwaves: [],
    floatTexts: [],
    // Counters & Juice
    slammerImpactCounter: 0,
    sentinelThreshold: 14,
    shake: 0,
    supernovaTimer: 0,
    supernovaTriggered: false,
    runOre: 0,
    runAstral: 0,
    runRelics: 0
  };

  // =========================================================================
  // PROCEDURAL HEXAGONAL PLANETOID GENERATOR (127 - 169 CELLS)
  // =========================================================================
  function generatePlanetoid(world) {
    const R = world.radius;
    const hexSize = clamp(Math.min(W, H) * (R >= 7 ? 0.026 : 0.030), 15, 24);
    dive.hexSize = hexSize;
    dive.planetRadius = hexSize * (R * 1.75 + 1.1);
    dive.cx = W * 0.5;
    dive.cy = H * 0.52;
    dive.planetAngle = 0;

    const cells = [];
    const SQRT3 = Math.sqrt(3);

    // Pre-select 6 outer vertices for Dyson Defense Turrets
    const turretCoords = new Set([
      `${R},0`, `${-R},0`, `0,${R}`, `0,${-R}`, `${R},${-R}`, `${-R},${R}`
    ]);

    for (let q = -R; q <= R; q++) {
      const r1 = Math.max(-R, -q - R);
      const r2 = Math.min(R, -q + R);
      for (let r = r1; r <= r2; r++) {
        const d = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
        const lx = hexSize * SQRT3 * (q + r * 0.5);
        const ly = hexSize * 1.5 * r;

        let type = 'crust';
        let hp = world.baseHp;
        let oreVal = 8 * world.oreMult;
        let color = world.colors.crust[(Math.abs(q * 3 + r * 5)) % world.colors.crust.length];
        let volatile = false;
        let prism = false;
        let turret = false;

        if (d === 0) {
          type = 'core';
          hp = world.coreHp;
          oreVal = 120 * world.oreMult;
          color = world.colors.core;
        } else if (d === 1) {
          type = 'magma';
          hp = world.baseHp * 2.55;
          oreVal = 24 * world.oreMult;
          color = world.colors.magma[(Math.abs(q + r * 2)) % world.colors.magma.length];
          if (world.id === 'magma') volatile = true;
        } else if (d <= 3) {
          type = 'mantle';
          hp = world.baseHp * (1.45 + (3 - d) * 0.35);
          oreVal = 14 * world.oreMult;
          color = world.colors.mantle[(Math.abs(q * 2 + r)) % world.colors.mantle.length];
          if (Math.random() < 0.34) {
            type = 'ore';
            oreVal *= 2.35;
          }
        } else {
          type = 'crust';
          hp = world.baseHp * (0.78 + (R - d) * 0.22);
          oreVal = 9 * world.oreMult;
          if (Math.random() < 0.22) {
            type = 'ore';
            oreVal *= 2.1;
          }
        }

        // World-specific special strata features
        if (d >= 2 && world.id === 'magma' && Math.random() < 0.26) {
          volatile = true;
          color = world.colors.magma[1];
          oreVal *= 1.45;
        }
        if (d >= 2 && world.id === 'cryo' && Math.random() < 0.30) {
          prism = true;
          oreVal *= 1.4;
        }
        if (world.id === 'dyson' && turretCoords.has(`${q},${r}`)) {
          turret = true;
          hp *= 1.8;
          oreVal *= 2.8;
        }

        // Procedural glowing crack line polylines inside each hex
        const cracks = [];
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + rand(-0.4, 0.4);
          cracks.push({
            x1: Math.cos(a) * hexSize * 0.12,
            y1: Math.sin(a) * hexSize * 0.12,
            xm: Math.cos(a + rand(-0.35, 0.35)) * hexSize * 0.46,
            ym: Math.sin(a + rand(-0.35, 0.35)) * hexSize * 0.46,
            x2: Math.cos(a + rand(-0.25, 0.25)) * hexSize * 0.85,
            y2: Math.sin(a + rand(-0.25, 0.25)) * hexSize * 0.85
          });
        }

        const cell = {
          q,
          r,
          d,
          lx,
          ly,
          wx: dive.cx + lx,
          wy: dive.cy + ly,
          type,
          hp,
          maxHp: hp,
          oreVal,
          color,
          volatile,
          prism,
          turret,
          turretCd: rand(2.5, 5.5),
          alive: true,
          hitFlash: 0,
          jiggle: 0,
          burnTimer: 0,
          burnDps: 0,
          cracks,
          oreAccent: Math.random() < 0.5 ? world.colors.ore : world.colors.ore2,
          phase: rand(0, Math.PI * 2)
        };
        cells.push(cell);
        if (d === 0) dive.coreCell = cell;
      }
    }

    dive.cells = cells;
    dive.totalCells = cells.length;
    dive.cellsBroken = 0;
    dive.coreExposed = false;
    updateCellWorldPositions();
  }

  function updateCellWorldPositions() {
    const cos = Math.cos(dive.planetAngle);
    const sin = Math.sin(dive.planetAngle);
    for (let i = 0; i < dive.cells.length; i++) {
      const c = dive.cells[i];
      if (!c.alive) continue;
      c.wx = dive.cx + c.lx * cos - c.ly * sin;
      c.wy = dive.cy + c.lx * sin + c.ly * cos;
    }
  }

  function checkCoreExposure() {
    let ring1Alive = 0;
    for (let i = 0; i < dive.cells.length; i++) {
      const c = dive.cells[i];
      if (c.d === 1 && c.alive) ring1Alive++;
    }
    dive.coreExposed = ring1Alive < 6;
  }

  // =========================================================================
  // LAUNCH & END DIVE LIFECYCLE
  // =========================================================================
  function startDive() {
    AUDIO.init();
    AUDIO.playUi('upgrade');

    const world = DATA.WORLDS[state.selectedWorld];
    dive.world = world;
    dive.evalShip = evaluateShipGrid();
    rebuildNebulaBackdrop(state.selectedWorld);
    generatePlanetoid(world);

    const b = dive.evalShip.bonuses;
    dive.maxTime = b.diveDuration;
    dive.timeLeft = b.diveDuration;
    dive.pulseMaxCd = b.pulseCooldown;
    dive.pulseCd = 0;
    dive.pulseEchoQueue = [];

    dive.mawAngle = -0.65;
    dive.mawCombo = b.mawFloor ? 2.5 : 1.0;
    dive.mawComboTimer = b.mawFloor ? 4 : 0;
    dive.mawPulse = 0;
    dive.peakCombo = dive.mawCombo;
    dive.shardsEatenTotal = 0;

    dive.ship.orbitAngle = Math.PI * 0.75;
    const startDist = dive.planetRadius + 130;
    dive.ship.x = dive.cx + Math.cos(dive.ship.orbitAngle) * startDist;
    dive.ship.y = dive.cy + Math.sin(dive.ship.orbitAngle) * startDist;
    dive.ship.vx = 0;
    dive.ship.vy = 0;
    dive.ship.angle = Math.atan2(dive.cy - dive.ship.y, dive.cx - dive.ship.x);
    dive.ship.shieldFlash = 0;

    dive.shards = [];
    dive.particles = [];
    dive.mortars = [];
    dive.drones = [];
    dive.sentinels = [];
    dive.enemyBolts = [];
    dive.vortexes = [];
    dive.beams = [];
    dive.arcs = [];
    dive.shockwaves = [];
    dive.floatTexts = [];
    dive.slammerImpactCounter = 0;
    dive.sentinelThreshold = world.sentinelRate;
    dive.shake = 0;
    dive.supernovaTimer = 0;
    dive.supernovaTriggered = false;
    dive.runOre = 0;
    dive.runAstral = 0;
    dive.runRelics = 0;

    // Spawn autonomous Slammer Drones for each mounted Slammer Bay
    for (const m of dive.evalShip.mounts) {
      if (m.id === 'slammer') {
        const count = m.def.drones + b.slammerBonusCount;
        for (let i = 0; i < count; i++) {
          spawnSlammerDrone(m, false);
        }
        if (m.forks > 0) {
          spawnSlammerDrone(m, true, 999);
        }
      }
    }

    mode = 'dive';
    document.getElementById('hangarOverlay').classList.add('hidden');
    document.getElementById('diveHud').classList.remove('hidden');
    document.getElementById('btnExtractEarly').classList.remove('hidden');
    document.getElementById('hudWorldName').textContent = world.name.toUpperCase();
    document.getElementById('hudWorldMechanic').textContent = world.mechanicName;
    updateDiveHud();
  }

  function finishDive(coreShattered) {
    if (mode !== 'dive') return;
    AUDIO.setBeamHum(0, false);

    // Vacuum any remaining shards at 65% value on extraction so nothing feels wasted
    for (const s of dive.shards) {
      const val = s.value * dive.mawCombo * 0.65;
      dive.runOre += val;
      state.ore += val;
    }
    dive.shards = [];

    state.totalDives++;

    let newlyUnlockedWorld = null;
    if (coreShattered) {
      const b = dive.evalShip.bonuses;
      const astralBonus = Math.max(1, Math.round(dive.world.astralReward * b.astralYieldMult));
      const relicBonus = Math.max(2, Math.round(dive.world.relicBonus * b.relicDropMult));
      dive.runAstral += astralBonus;
      dive.runRelics += relicBonus;
      state.astral += astralBonus;
      state.relicShards += relicBonus;
      state.clearedWorlds[dive.world.id] = true;

      if (dive.world.index + 1 >= state.unlockedWorlds && dive.world.index + 1 < DATA.WORLDS.length) {
        state.unlockedWorlds = dive.world.index + 2;
        newlyUnlockedWorld = DATA.WORLDS[dive.world.index + 1].name;
      }
    }

    saveState();

    mode = 'hangar';
    document.getElementById('diveHud').classList.add('hidden');
    document.getElementById('btnExtractEarly').classList.add('hidden');
    document.getElementById('hangarOverlay').classList.remove('hidden');

    // Populate Post-Dive Summary Banner
    const banner = document.getElementById('diveSummaryBanner');
    banner.classList.remove('hidden');
    document.getElementById('summaryTitle').textContent = coreShattered
      ? `SINGULARITY CORE SHATTERED! — ${dive.world.name.toUpperCase()}`
      : `DIVE COMPLETE — ${dive.world.name.toUpperCase()}`;
    document.getElementById('summarySubtitle').textContent = newlyUnlockedWorld
      ? `NEW WORLD UNLOCKED: ${newlyUnlockedWorld}! Spend your Ore, Astral Cores & Relic Shards below.`
      : (coreShattered
        ? 'Supernova implosion harvested! Upgrade your Dreadnought, Constellation, or Relic Forge.'
        : 'Orbit extracted safely. Upgrade your ship or aim straight for the Singularity Core!');
    document.getElementById('sumOre').textContent = '+' + fmtNum(dive.runOre);
    document.getElementById('sumAstral').textContent = '+' + fmtNum(dive.runAstral);
    document.getElementById('sumRelics').textContent = '+' + fmtNum(dive.runRelics);
    document.getElementById('sumCells').textContent = `${dive.cellsBroken} / ${dive.totalCells}`;
    document.getElementById('sumCombo').textContent = `x${dive.peakCombo.toFixed(1)}`;

    // Regenerate preview planetoid behind Hangar
    generatePlanetoid(DATA.WORLDS[state.selectedWorld]);
    refreshAllUI();
  }

  // =========================================================================
  // COMBAT, WEAPONS, SHARD PHYSICS & EFFECTS
  // =========================================================================
  function spawnFloatingText(x, y, text, color, size) {
    if (dive.floatTexts.length > 48) return;
    dive.floatTexts.push({
      x: x + rand(-8, 8),
      y: y + rand(-6, 6),
      vy: -36 - rand(0, 18),
      text,
      color: color || '#ffffff',
      size: size || 13,
      life: 0.85,
      maxLife: 0.85
    });
  }

  function spawnParticles(x, y, color, count, speedMax, sizeMax) {
    const cap = 260;
    for (let i = 0; i < count; i++) {
      if (dive.particles.length >= cap) break;
      const a = Math.random() * Math.PI * 2;
      const sp = rand(25, speedMax || 180);
      dive.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: rand(1.5, sizeMax || 4.2),
        color,
        life: rand(0.22, 0.65),
        maxLife: 0.65
      });
    }
  }

  function spawnShockwave(x, y, maxR, color, width) {
    dive.shockwaves.push({
      x,
      y,
      r: 8,
      maxR,
      color,
      width: width || 3,
      life: 0.42,
      maxLife: 0.42
    });
  }

  function spawnShards(x, y, count, totalOre, color, isRelic, isAstral) {
    const perVal = totalOre / Math.max(1, count);
    for (let i = 0; i < count; i++) {
      if (dive.shards.length > 220) {
        // Instantly absorb oldest into Void Maw so zero ore is lost
        const old = dive.shards.shift();
        absorbShardIntoMaw(old);
      }
      const a = Math.random() * Math.PI * 2;
      const sp = rand(75, 220);
      dive.shards.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        angle: Math.random() * Math.PI * 2,
        spin: rand(-9, 9),
        size: isAstral ? 7 : (isRelic ? 6.5 : rand(4.2, 6.2)),
        color,
        value: perVal,
        isRelic: !!isRelic,
        isAstral: !!isAstral,
        warping: false,
        trail: []
      });
    }
  }

  function absorbShardIntoMaw(s) {
    const b = dive.evalShip.bonuses;
    dive.mawPulse = 1.0;
    dive.shardsEatenTotal++;

    if (s.isRelic) {
      const gained = Math.max(1, Math.round(s.value));
      dive.runRelics += gained;
      state.relicShards += gained;
      AUDIO.playRelicDrop();
      spawnFloatingText(dive.mawX, dive.mawY - 14, `+${gained} RELIC`, '#f472b6', 14);
      return;
    }
    if (s.isAstral) {
      spawnParticles(dive.mawX, dive.mawY, '#ffd166', 6, 150, 3.5);
      AUDIO.playShardChime(dive.mawCombo + 2);
      return;
    }

    // Build Void Maw Combo
    const comboStep = 0.095 * b.comboGainMult;
    dive.mawCombo = Math.min(b.comboCap, dive.mawCombo + comboStep);
    dive.mawComboTimer = 3.2;
    if (dive.mawCombo > dive.peakCombo) dive.peakCombo = dive.mawCombo;

    const mawBonusMult = 1 + dive.evalShip.vacuumMawBonus;
    const gainedOre = s.value * b.oreMult * mawBonusMult * dive.mawCombo;
    dive.runOre += gainedOre;
    state.ore += gainedOre;

    AUDIO.playShardChime(dive.mawCombo);
    if (Math.random() < 0.34 || gainedOre >= 40) {
      spawnFloatingText(dive.mawX + rand(-18, 18), dive.mawY - 12, `+${fmtNum(Math.max(1, gainedOre))}`, s.color, 12);
    }

    // Corruption: Mitosis Singularity — Every 10th Shard spawns a free Mini-Slammer!
    if (b.shardSlammer && dive.shardsEatenTotal % 10 === 0 && dive.drones.length < 32) {
      const fakeMount = { dmgMult: 1.2, rateMult: 1.2, localX: 0, localY: 0 };
      spawnSlammerDrone(fakeMount, true, 5.5);
    }
  }

  function spawnSlammerDrone(mount, isMini, ttl) {
    const angle = Math.random() * Math.PI * 2;
    dive.drones.push({
      mount,
      x: dive.ship.x + Math.cos(angle) * 26,
      y: dive.ship.y + Math.sin(angle) * 26,
      vx: Math.cos(angle) * 140,
      vy: Math.sin(angle) * 140,
      angle,
      isMini: !!isMini,
      ttl: ttl || 9999,
      hitCd: 0,
      state: 'seek', // 'seek' | 'rebound'
      reboundTimer: 0,
      trail: []
    });
  }

  function spawnSentinel() {
    if (dive.sentinels.length >= 4) return;
    const a = Math.random() * Math.PI * 2;
    const orbitR = dive.planetRadius + 68 + rand(0, 32);
    const hp = dive.world.baseHp * 3.8;
    dive.sentinels.push({
      x: dive.cx + Math.cos(a) * orbitR,
      y: dive.cy + Math.sin(a) * orbitR,
      angle: a,
      orbitR,
      orbitSpeed: (Math.random() < 0.5 ? 1 : -1) * rand(0.55, 0.9),
      hp,
      maxHp: hp,
      fireCd: rand(1.8, 3.2),
      stunTimer: 0,
      hitFlash: 0
    });
    spawnShockwave(dive.cx + Math.cos(a) * orbitR, dive.cy + Math.sin(a) * orbitR, 42, '#f472b6', 2);
  }

  function damageCell(cell, rawDmg, opts) {
    if (!cell || !cell.alive || dive.supernovaTriggered) return false;
    const b = dive.evalShip.bonuses;
    let dmg = rawDmg * b.baseDmgMult;

    // Event Horizon Feast: +6% DMG per rank per 1x Maw Combo
    if (b.feastRank > 0) {
      dmg *= 1 + (dive.mawCombo - 1) * (b.feastRank * 0.06);
    }

    // Mantle Piercer execute bonus (<60% HP)
    if (b.executeBonus > 0 && cell.hp < cell.maxHp * 0.6) {
      dmg *= 1 + b.executeBonus;
    }

    // Core mechanics: shielded while all 6 inner neighbors intact
    if (cell.type === 'core') {
      dmg *= b.coreDmgMult;
      if (!dive.coreExposed) dmg *= 0.28;
    } else if (cell.d <= 1 && b.coreBreaker) {
      dmg *= 1.65;
    }

    // Crit Shatter roll
    let isCrit = false;
    if (!(opts && opts.noCrit) && Math.random() < b.critChance) {
      dmg *= 2.2;
      isCrit = true;
    }

    cell.hp -= dmg;
    cell.hitFlash = 1.0;
    cell.jiggle = Math.min(1, cell.jiggle + 0.45);

    // Molten Afterburn DoT
    if (b.burnRank > 0 && !(opts && opts.isBurn)) {
      cell.burnTimer = 2.0;
      cell.burnDps = Math.max(cell.burnDps, dmg * (b.burnRank * 0.16));
    }

    if (isCrit && Math.random() < 0.55) {
      spawnFloatingText(cell.wx, cell.wy - 10, `${fmtNum(dmg)}!`, '#ffd166', 13);
      spawnParticles(cell.wx, cell.wy, '#ffd166', 4, 150, 3);
    }

    if (cell.hp <= 0) {
      shatterCell(cell, isCrit, opts);
      return true;
    }
    return false;
  }

  function shatterCell(cell, isCrit, opts) {
    if (!cell.alive) return;
    cell.alive = false;
    dive.cellsBroken++;
    if (cell.d === 1) checkCoreExposure();

    const b = dive.evalShip.bonuses;
    const isOre = cell.type === 'ore' || cell.type === 'magma' || cell.prism;
    const shardColor = cell.type === 'ore'
      ? cell.oreAccent
      : (cell.volatile ? '#ff9b26' : (cell.prism ? '#a5f3fc' : dive.world.colors.ore));

    // Inner Singularity Core Shattered -> Supernova!
    if (cell.type === 'core') {
      triggerCoreSupernova();
      return;
    }

    AUDIO.playCrack(isOre, isCrit);
    dive.shake = Math.min(12, dive.shake + (isCrit ? 4.5 : 2.3));

    const shardCount = cell.type === 'ore' ? 6 : (cell.turret ? 7 : 4);
    spawnShards(cell.wx, cell.wy, shardCount, cell.oreVal, shardColor, false, false);
    spawnParticles(cell.wx, cell.wy, shardColor, isOre ? 11 : 7, 210, 4.2);
    spawnShockwave(cell.wx, cell.wy, dive.hexSize * (isCrit ? 2.4 : 1.7), shardColor, 2.2);

    // Dyson Defense Turret bounty
    if (cell.turret) {
      const drop = Math.max(1, Math.round(2 * b.relicDropMult));
      spawnShards(cell.wx, cell.wy, 1, drop, '#f472b6', true, false);
      spawnFloatingText(cell.wx, cell.wy - 16, 'TURRET DESTROYED!', '#ffd166', 14);
      dive.sentinels.forEach((s) => { s.stunTimer = Math.max(s.stunTimer, 2.5); });
    }

    // Magma Forge volatile chain-detonation!
    if (cell.volatile) {
      const blastR = dive.hexSize * 2.85 * b.aoeMult;
      spawnShockwave(cell.wx, cell.wy, blastR, '#ff7b24', 4);
      spawnParticles(cell.wx, cell.wy, '#ffaa33', 18, 280, 5);
      AUDIO.playMortar();
      dive.shake = Math.min(14, dive.shake + 6);
      for (const other of dive.cells) {
        if (other.alive && other !== cell && dist(cell.wx, cell.wy, other.wx, other.wy) <= blastR) {
          damageCell(other, other.maxHp * 0.62, { noCrit: true, noChain: false });
        }
      }
    }

    // Tectonic Cascade skill (chain explosion on shatter)
    if (b.chainBlastChance > 0 && !(opts && opts.noChain) && Math.random() < b.chainBlastChance) {
      const blastR = dive.hexSize * 2.4 * b.aoeMult;
      spawnShockwave(cell.wx, cell.wy, blastR, '#ff6b4a', 3);
      for (const other of dive.cells) {
        if (other.alive && other !== cell && dist(cell.wx, cell.wy, other.wx, other.wy) <= blastR) {
          damageCell(other, other.maxHp * 0.55, { noCrit: true, noChain: true });
        }
      }
    }

    // Micro-Singularities skill (Black Hole Vortex on Ore break)
    if (cell.type === 'ore' && b.vortexChance > 0 && dive.vortexes.length < 3 && Math.random() < b.vortexChance) {
      dive.vortexes.push({
        x: cell.wx,
        y: cell.wy,
        r: 72 * b.aoeMult,
        life: 2.6,
        maxLife: 2.6,
        tick: 0
      });
    }

    // Spawn Core Sentinels as strata break
    if (dive.cellsBroken >= dive.sentinelThreshold) {
      dive.sentinelThreshold += dive.world.sentinelRate;
      spawnSentinel();
    }
  }

  function triggerCoreSupernova() {
    if (dive.supernovaTriggered) return;
    dive.supernovaTriggered = true;
    dive.supernovaTimer = 1.75;
    dive.shake = 22;

    AUDIO.setBeamHum(0, false);
    AUDIO.playSupernova();

    spawnShockwave(dive.cx, dive.cy, dive.planetRadius * 2.4, '#ffffff', 7);
    spawnShockwave(dive.cx, dive.cy, dive.planetRadius * 1.9, '#ffd166', 5);
    spawnShockwave(dive.cx, dive.cy, dive.planetRadius * 1.4, '#c084fc', 4);
    spawnParticles(dive.cx, dive.cy, '#ffd166', 45, 380, 6);
    spawnParticles(dive.cx, dive.cy, '#38e8ff', 35, 340, 5);
    spawnFloatingText(dive.cx, dive.cy - 24, 'CORE SHATTERED!', '#ffd166', 24);

    // Shower remaining strata & astral shards into the Void Maw!
    let extraCount = 0;
    for (const c of dive.cells) {
      if (c.alive && c.type !== 'core') {
        c.alive = false;
        dive.cellsBroken++;
        if (extraCount < 35) {
          spawnShards(c.wx, c.wy, 2, c.oreVal * 1.25, c.oreAccent, false, false);
          extraCount++;
        } else {
          const val = c.oreVal * dive.evalShip.bonuses.oreMult * dive.mawCombo;
          dive.runOre += val;
          state.ore += val;
        }
      }
    }
    // Golden Astral Core crystals
    spawnShards(dive.cx, dive.cy, 14, 1, '#ffd166', false, true);
    for (const s of dive.shards) s.warping = true;
    dive.sentinels = [];
    dive.enemyBolts = [];
  }

  function damageSentinel(s, rawDmg) {
    if (s.hp <= 0) return;
    const b = dive.evalShip.bonuses;
    const dmg = rawDmg * b.baseDmgMult * b.sentinelDmgMult;
    s.hp -= dmg;
    s.hitFlash = 1.0;
    if (b.arcOverload) s.stunTimer = Math.max(s.stunTimer, 0.75);

    if (s.hp <= 0) {
      AUDIO.playRelicDrop();
      spawnParticles(s.x, s.y, '#f472b6', 18, 240, 4.5);
      spawnShockwave(s.x, s.y, 65, '#f472b6', 3);
      const relicDrop = Math.max(1, Math.round((dive.world.id === 'abyssal' ? 3 : 1.6) * b.relicDropMult));
      spawnShards(s.x, s.y, 1, relicDrop, '#f472b6', true, false);
      spawnShards(s.x, s.y, 5, 45 * dive.world.oreMult, '#38e8ff', false, false);
      // Extend Dive Time!
      const bonusSec = b.sentinelTimeBonus;
      dive.timeLeft = Math.min(dive.maxTime + 15, dive.timeLeft + bonusSec);
      spawnFloatingText(s.x, s.y - 18, `+${bonusSec}s TIME!`, '#3cf2a6', 14);
    }
  }

  // Gravity Fracture Pulse (Right-Click / Spacebar)
  function triggerGravityPulse(tx, ty, powerScale) {
    const b = dive.evalShip.bonuses;
    const scale = powerScale || 1.0;
    const radius = 148 * b.aoeMult * (scale < 1 ? 0.85 : 1);
    const baseDmg = dive.world.baseHp * 1.45 * b.pulseDmgMult * scale;

    AUDIO.playGravityPulse();
    dive.shake = Math.min(16, dive.shake + 8 * scale);
    spawnShockwave(tx, ty, radius, '#c084fc', 5);
    spawnShockwave(tx, ty, radius * 0.65, '#ffd166', 3);
    spawnParticles(tx, ty, '#c084fc', 24, 260, 4.5);

    // Damage & execute weakened (<35% HP) cells
    for (const c of dive.cells) {
      if (!c.alive) continue;
      const d = dist(tx, ty, c.wx, c.wy);
      if (d <= radius) {
        const falloff = 1 - (d / radius) * 0.35;
        let dmg = baseDmg * falloff;
        if (c.type !== 'core' && c.hp <= c.maxHp * 0.36) {
          dmg = c.hp + 10; // Shatter weakened strata instantly!
        }
        damageCell(c, dmg, {});
      }
    }

    // Damage Sentinels & clear enemy bolts
    for (const s of dive.sentinels) {
      if (dist(tx, ty, s.x, s.y) <= radius + 24) {
        damageSentinel(s, baseDmg * 1.4);
      }
    }
    dive.enemyBolts = dive.enemyBolts.filter((eb) => dist(tx, ty, eb.x, eb.y) > radius + 30);

    // Yank ALL loose shards straight into the Void Maw!
    for (const sh of dive.shards) {
      sh.warping = true;
    }
  }

  function tryActivateGravityPulse() {
    if (mode !== 'dive' || dive.supernovaTriggered || dive.pulseCd > 0) return;
    dive.pulseCd = dive.pulseMaxCd;
    const tx = input.mx;
    const ty = input.my;
    triggerGravityPulse(tx, ty, 1.0);

    if (dive.evalShip.bonuses.pulseEcho) {
      dive.pulseEchoQueue.push({ x: tx, y: ty, timer: 0.55 });
    }
  }

  // Raycast helper for Mining Lasers
  function castBeamRay(ox, oy, angle, maxLen) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let bestT = maxLen;
    let hitCell = null;
    let hitSentinel = null;

    // Check Sentinels first
    for (const s of dive.sentinels) {
      if (s.hp <= 0) continue;
      const fx = s.x - ox;
      const fy = s.y - oy;
      const proj = fx * dx + fy * dy;
      if (proj < 0 || proj > bestT) continue;
      const perpSq = (fx * fx + fy * fy) - proj * proj;
      if (perpSq <= 22 * 22) {
        bestT = proj;
        hitSentinel = s;
        hitCell = null;
      }
    }

    // Check alive hex cells
    const hitR = dive.hexSize * 0.94;
    const hitRSq = hitR * hitR;
    for (let i = 0; i < dive.cells.length; i++) {
      const c = dive.cells[i];
      if (!c.alive) continue;
      const fx = c.wx - ox;
      const fy = c.wy - oy;
      const proj = fx * dx + fy * dy;
      if (proj < 0 || proj > bestT) continue;
      const perpSq = (fx * fx + fy * fy) - proj * proj;
      if (perpSq <= hitRSq) {
        bestT = proj;
        hitCell = c;
        hitSentinel = null;
      }
    }

    return {
      x: ox + dx * bestT,
      y: oy + dy * bestT,
      cell: hitCell,
      sentinel: hitSentinel
    };
  }

  function getMountWorldPos(mount) {
    const cos = Math.cos(dive.ship.angle);
    const sin = Math.sin(dive.ship.angle);
    // In ship-local space, nose points along +X (so grid top r=0 is +X forward, c is +/-Y)
    const fx = -(mount.r - 3) * 11;
    const fy = (mount.c - 3) * 11;
    return {
      x: dive.ship.x + fx * cos - fy * sin,
      y: dive.ship.y + fx * sin + fy * cos
    };
  }

  // =========================================================================
  // MAIN SIMULATION TICK (60 FPS)
  // =========================================================================
  let lastTime = performance.now();
  let hudTickAcc = 0;

  function updateDive(rawDt) {
    const dt = dive.supernovaTriggered ? rawDt * 0.22 : rawDt;
    const b = dive.evalShip.bonuses;

    // Supernova countdown
    if (dive.supernovaTriggered) {
      dive.supernovaTimer -= rawDt;
      if (dive.supernovaTimer <= 0) {
        finishDive(true);
        return;
      }
    } else {
      dive.timeLeft -= dt;
      if (dive.timeLeft <= 0) {
        dive.timeLeft = 0;
        finishDive(false);
        return;
      }
    }

    // Cooldowns & Echo Queue
    if (dive.pulseCd > 0) dive.pulseCd = Math.max(0, dive.pulseCd - dt);
    for (let i = dive.pulseEchoQueue.length - 1; i >= 0; i--) {
      dive.pulseEchoQueue[i].timer -= dt;
      if (dive.pulseEchoQueue[i].timer <= 0) {
        const eq = dive.pulseEchoQueue.splice(i, 1)[0];
        triggerGravityPulse(eq.x, eq.y, 0.75);
      }
    }

    // Rotate Planetoid
    dive.planetAngle += dive.world.rotSpeed * dt;
    updateCellWorldPositions();

    // Update cell flashes, burn DoTs, and Dyson Turrets
    for (let i = 0; i < dive.cells.length; i++) {
      const c = dive.cells[i];
      if (!c.alive) continue;
      if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt * 6);
      if (c.jiggle > 0) c.jiggle = Math.max(0, c.jiggle - dt * 5);
      if (c.burnTimer > 0) {
        c.burnTimer -= dt;
        damageCell(c, c.burnDps * dt, { noCrit: true, isBurn: true });
      }
      if (c.turret && !dive.supernovaTriggered) {
        c.turretCd -= dt;
        if (c.turretCd <= 0) {
          c.turretCd = rand(3.6, 5.2);
          const ang = Math.atan2(dive.ship.y - c.wy, dive.ship.x - c.wx);
          dive.enemyBolts.push({
            x: c.wx,
            y: c.wy,
            vx: Math.cos(ang) * 215,
            vy: Math.sin(ang) * 215,
            color: '#ffd966',
            life: 3.4
          });
        }
      }
    }

    // Orbit Void Maw
    dive.mawAngle += dt * 0.28;
    const mawOrbitR = dive.planetRadius + 148;
    dive.mawX = clamp(dive.cx + Math.cos(dive.mawAngle) * mawOrbitR, 76, W - 76);
    dive.mawY = clamp(dive.cy + Math.sin(dive.mawAngle) * mawOrbitR, 96, H - 76);
    if (dive.mawPulse > 0) dive.mawPulse = Math.max(0, dive.mawPulse - dt * 4);

    // Maw Combo Decay
    const minCombo = b.mawFloor ? 2.5 : 1.0;
    if (dive.mawComboTimer > 0) {
      dive.mawComboTimer -= dt;
    } else if (dive.mawCombo > minCombo) {
      dive.mawCombo = Math.max(minCombo, dive.mawCombo - dt * 1.15);
    }

    // Ship Piloting (WASD manual OR smooth auto-orbit toward mouse cursor!)
    const ship = dive.ship;
    let ax = 0;
    let ay = 0;
    if (input.keys['KeyW'] || input.keys['ArrowUp']) ay -= 1;
    if (input.keys['KeyS'] || input.keys['ArrowDown']) ay += 1;
    if (input.keys['KeyA'] || input.keys['ArrowLeft']) ax -= 1;
    if (input.keys['KeyD'] || input.keys['ArrowRight']) ax += 1;

    if (ax !== 0 || ay !== 0) {
      const len = Math.hypot(ax, ay);
      ship.vx += (ax / len) * 920 * dt;
      ship.vy += (ay / len) * 920 * dt;
    } else {
      // Smooth intelligent orbit tracking mouse angle at ideal mining standoff
      const targetAngle = Math.atan2(input.my - dive.cy, input.mx - dive.cx);
      const standOff = dive.planetRadius + 132;
      const tx = clamp(dive.cx + Math.cos(targetAngle) * standOff, 55, W - 55);
      const ty = clamp(dive.cy + Math.sin(targetAngle) * standOff, 80, H - 55);
      ship.vx += (tx - ship.x) * 4.5 * dt;
      ship.vy += (ty - ship.y) * 4.5 * dt;
    }

    // Damping & bounds
    const damp = Math.pow(0.06, dt);
    ship.vx *= damp;
    ship.vy *= damp;
    ship.x = clamp(ship.x + ship.vx * dt, 44, W - 44);
    ship.y = clamp(ship.y + ship.vy * dt, 74, H - 44);

    // Soft repulsion from planetoid outer shell so ship never clips inside rocks
    const dToCenter = dist(ship.x, ship.y, dive.cx, dive.cy);
    const minDist = dive.planetRadius + 44;
    if (dToCenter < minDist && dToCenter > 1) {
      const nx = (ship.x - dive.cx) / dToCenter;
      const ny = (ship.y - dive.cy) / dToCenter;
      ship.x = dive.cx + nx * minDist;
      ship.y = dive.cy + ny * minDist;
    }

    // Aim Dreadnought smoothly toward mouse cursor
    const aimAngle = Math.atan2(input.my - ship.y, input.mx - ship.x);
    let diff = aimAngle - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += diff * Math.min(1, dt * 16);
    if (ship.shieldFlash > 0) ship.shieldFlash = Math.max(0, ship.shieldFlash - dt * 3.5);

    // Clear per-frame laser beams
    dive.beams = [];
    const firing = (input.lmb || state.settings.autoFire) && !dive.supernovaTriggered;
    let activeLasers = 0;

    // Simulate ALL mounted Ship Weapons from exact grid positions!
    for (const m of dive.evalShip.mounts) {
      const pos = getMountWorldPos(m);

      if (m.id === 'laser' && firing) {
        activeLasers++;
        const beamAngle = Math.atan2(input.my - pos.y, input.mx - pos.x);
        const range = m.def.range * m.sizeMult;
        const beamColor = b.violetBeams ? '#c026d3' : '#38e8ff';
        const beamDps =
          m.def.baseDps *
          m.dmgMult *
          m.rateMult *
          b.laserMortarMult *
          b.globalFireRate *
          (b.violetBeams ? 1.25 : 1.0);

        const hit = castBeamRay(pos.x, pos.y, beamAngle, range);
        dive.beams.push({
          x1: pos.x,
          y1: pos.y,
          x2: hit.x,
          y2: hit.y,
          color: beamColor,
          width: 3.2 * m.sizeMult
        });

        if (hit.cell) {
          damageCell(hit.cell, beamDps * dt, {});
          if (Math.random() < 0.35) {
            spawnParticles(hit.x, hit.y, beamColor, 1, 90, 2.5);
          }
          // Cryo Prism reflection OR Prism Splitter Forking!
          const totalForks = m.forks + (hit.cell.prism ? 2 : 0);
          if (totalForks > 0) {
            const nearby = dive.cells
              .filter((c) => c.alive && c !== hit.cell && dist(hit.cell.wx, hit.cell.wy, c.wx, c.wy) <= dive.hexSize * 3.4)
              .slice(0, totalForks);
            const forkMult = 0.55 + b.prismDmgBonus;
            for (const nc of nearby) {
              dive.beams.push({
                x1: hit.x,
                y1: hit.y,
                x2: nc.wx,
                y2: nc.wy,
                color: hit.cell.prism ? '#a5f3fc' : '#93c5fd',
                width: 2.0
              });
              damageCell(nc, beamDps * forkMult * dt, {});
            }
          }
        } else if (hit.sentinel) {
          damageSentinel(hit.sentinel, beamDps * dt);
          if (Math.random() < 0.35) spawnParticles(hit.x, hit.y, '#f472b6', 1, 90, 2.5);
        }
      } else if (m.id === 'mortar' && firing) {
        m.cooldown -= dt * m.rateMult * b.globalFireRate;
        if (m.cooldown <= 0) {
          m.cooldown = m.def.fireInterval;
          const ang = Math.atan2(input.my - pos.y, input.mx - pos.x) + rand(-0.06, 0.06);
          const sp = 420;
          dive.mortars.push({
            x: pos.x,
            y: pos.y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
            dmg: m.def.baseDmg * m.dmgMult * b.laserMortarMult,
            splash: m.def.splashRadius * m.sizeMult * b.aoeMult,
            forks: m.forks,
            isBomblet: false,
            life: 2.2
          });
        }
      } else if (m.id === 'arc' && firing) {
        m.cooldown -= dt * m.rateMult * b.globalFireRate;
        if (m.cooldown <= 0) {
          m.cooldown = m.def.fireInterval;
          fireArcCoil(pos.x, pos.y, m);
        }
      }
    }

    AUDIO.setBeamHum(activeLasers > 0 ? Math.min(1, 0.3 + activeLasers * 0.18) : 0, b.violetBeams);

    // Update Plasma Mortars
    for (let i = dive.mortars.length - 1; i >= 0; i--) {
      const p = dive.mortars[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (Math.random() < 0.5) spawnParticles(p.x, p.y, '#ff8c38', 1, 45, 2.6);

      let exploded = p.life <= 0;
      if (!exploded) {
        for (const s of dive.sentinels) {
          if (s.hp > 0 && dist(p.x, p.y, s.x, s.y) < 24) { exploded = true; break; }
        }
      }
      if (!exploded) {
        for (let k = 0; k < dive.cells.length; k++) {
          const c = dive.cells[k];
          if (c.alive && dist(p.x, p.y, c.wx, c.wy) < dive.hexSize * 0.92) {
            exploded = true;
            break;
          }
        }
      }

      if (exploded) {
        AUDIO.playMortar();
        dive.shake = Math.min(12, dive.shake + (p.isBomblet ? 1.4 : 3.6));
        spawnShockwave(p.x, p.y, p.splash, '#ff8c38', p.isBomblet ? 2 : 3.5);
        spawnParticles(p.x, p.y, '#ffaa44', p.isBomblet ? 6 : 13, 210, 4);

        for (const c of dive.cells) {
          if (c.alive && dist(p.x, p.y, c.wx, c.wy) <= p.splash) {
            damageCell(c, p.dmg, {});
          }
        }
        for (const s of dive.sentinels) {
          if (s.hp > 0 && dist(p.x, p.y, s.x, s.y) <= p.splash + 18) {
            damageSentinel(s, p.dmg * 1.15);
          }
        }

        // Prism Splitter OR Cluster Annihilator corruption -> Mini-Bomblets!
        const bombletCount = (!p.isBomblet ? (p.forks > 0 ? 2 : 0) + (b.clusterMortar ? 3 : 0) : 0);
        for (let bm = 0; bm < bombletCount; bm++) {
          const ba = Math.random() * Math.PI * 2;
          dive.mortars.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(ba) * 220,
            vy: Math.sin(ba) * 220,
            dmg: p.dmg * 0.45,
            splash: p.splash * 0.62,
            forks: 0,
            isBomblet: true,
            life: 0.36
          });
        }

        dive.mortars.splice(i, 1);
      }
    }

    // Update Slammer Drones
    for (let i = dive.drones.length - 1; i >= 0; i--) {
      const d = dive.drones[i];
      d.ttl -= dt;
      if (d.ttl <= 0) {
        dive.drones.splice(i, 1);
        continue;
      }
      if (d.hitCd > 0) d.hitCd -= dt;

      const speed = (d.isMini ? 420 : 340) * b.slammerSpeedMult * (d.mount.rateMult || 1) * b.globalFireRate;

      if (d.reboundTimer > 0) {
        d.reboundTimer -= dt;
      } else {
        // Pick nearest Sentinel or exposed outer cell toward cursor
        let tx = dive.cx;
        let ty = dive.cy;
        let bestDist = Infinity;

        for (const s of dive.sentinels) {
          if (s.hp <= 0) continue;
          const dd = dist(d.x, d.y, s.x, s.y) * 0.72;
          if (dd < bestDist) { bestDist = dd; tx = s.x; ty = s.y; }
        }
        if (bestDist === Infinity) {
          for (let k = 0; k < dive.cells.length; k++) {
            const c = dive.cells[k];
            if (!c.alive) continue;
            const dd = dist(d.x, d.y, c.wx, c.wy);
            if (dd < bestDist) { bestDist = dd; tx = c.wx; ty = c.wy; }
          }
        }

        const ang = Math.atan2(ty - d.y, tx - d.x);
        d.vx = lerp(d.vx, Math.cos(ang) * speed, Math.min(1, dt * 7.5));
        d.vy = lerp(d.vy, Math.sin(ang) * speed, Math.min(1, dt * 7.5));
      }

      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle = Math.atan2(d.vy, d.vx);
      d.trail.push({ x: d.x, y: d.y });
      if (d.trail.length > 7) d.trail.shift();

      if (d.hitCd <= 0 && !dive.supernovaTriggered) {
        const baseRam = DATA.MODULES.slammer.baseDps * (d.isMini ? 0.55 : 1.0) * (d.mount.dmgMult || 1) * b.slammerDmgMult;
        let hitSomething = false;

        for (const s of dive.sentinels) {
          if (s.hp > 0 && dist(d.x, d.y, s.x, s.y) < 22) {
            damageSentinel(s, baseRam * 1.4);
            hitSomething = true;
            break;
          }
        }
        if (!hitSomething) {
          for (let k = 0; k < dive.cells.length; k++) {
            const c = dive.cells[k];
            if (c.alive && dist(d.x, d.y, c.wx, c.wy) < dive.hexSize * 0.95) {
              damageCell(c, baseRam, {});
              if (b.slammerSplash > 0) {
                spawnShockwave(c.wx, c.wy, b.slammerSplash, '#3cf2a6', 2);
                for (const other of dive.cells) {
                  if (other.alive && other !== c && dist(c.wx, c.wy, other.wx, other.wy) <= b.slammerSplash) {
                    damageCell(other, baseRam * 0.55, { noCrit: true });
                  }
                }
              }
              hitSomething = true;
              break;
            }
          }
        }

        if (hitSomething) {
          AUDIO.playSlam();
          d.hitCd = 0.28;
          d.reboundTimer = 0.24;
          const outAng = Math.atan2(d.y - dive.cy, d.x - dive.cx) + rand(-0.65, 0.65);
          d.vx = Math.cos(outAng) * speed * 0.92;
          d.vy = Math.sin(outAng) * speed * 0.92;
          spawnParticles(d.x, d.y, '#3cf2a6', 5, 160, 3);

          // Kinetic Mitosis skill
          if (!d.isMini && b.mitosisChance > 0 && dive.drones.length < 34 && Math.random() < b.mitosisChance) {
            spawnSlammerDrone(d.mount, true, 4.0);
          }

          // Swarm Singularity skill
          dive.slammerImpactCounter++;
          if (b.swarmSingularityRank > 0) {
            const every = Math.max(4, 10 - b.swarmSingularityRank * 2);
            if (dive.slammerImpactCounter % every === 0) {
              fireArcCoil(d.x, d.y, { def: DATA.MODULES.arc, dmgMult: 1.1, forks: 1 });
            }
          }
        }
      }
    }

    // Update Core Sentinels
    for (let i = dive.sentinels.length - 1; i >= 0; i--) {
      const s = dive.sentinels[i];
      if (s.hp <= 0) {
        dive.sentinels.splice(i, 1);
        continue;
      }
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 5);
      if (s.stunTimer > 0) {
        s.stunTimer -= dt;
        continue;
      }
      s.angle += s.orbitSpeed * dt;
      s.x = dive.cx + Math.cos(s.angle) * s.orbitR;
      s.y = dive.cy + Math.sin(s.angle) * s.orbitR;
      s.fireCd -= dt;
      if (s.fireCd <= 0 && !dive.supernovaTriggered) {
        s.fireCd = rand(2.3, 3.6);
        const ang = Math.atan2(ship.y - s.y, ship.x - s.x);
        dive.enemyBolts.push({
          x: s.x,
          y: s.y,
          vx: Math.cos(ang) * 230,
          vy: Math.sin(ang) * 230,
          color: '#ff5c93',
          life: 3.4
        });
      }
    }

    // Update Enemy Bolts (hitting ship briefly trims 1.5s dive time, never instant death)
    for (let i = dive.enemyBolts.length - 1; i >= 0; i--) {
      const eb = dive.enemyBolts[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;
      if (dist(eb.x, eb.y, ship.x, ship.y) < 28) {
        ship.shieldFlash = 1.0;
        dive.timeLeft = Math.max(0.5, dive.timeLeft - 1.5);
        dive.shake = Math.min(10, dive.shake + 4);
        spawnParticles(ship.x, ship.y, '#ff5c93', 10, 180, 3.5);
        spawnFloatingText(ship.x, ship.y - 24, '-1.5s SHIELD HIT', '#ff6b8b', 12);
        dive.enemyBolts.splice(i, 1);
      } else if (eb.life <= 0) {
        dive.enemyBolts.splice(i, 1);
      }
    }

    // Update Micro-Singularities (Black Hole Vortexes)
    for (let i = dive.vortexes.length - 1; i >= 0; i--) {
      const v = dive.vortexes[i];
      v.life -= dt;
      v.tick += dt;
      if (v.tick >= 0.25) {
        v.tick = 0;
        for (const c of dive.cells) {
          if (c.alive && dist(v.x, v.y, c.wx, c.wy) <= v.r) {
            damageCell(c, dive.world.baseHp * 0.34, { noCrit: true });
          }
        }
      }
      if (v.life <= 0) dive.vortexes.splice(i, 1);
    }

    // Update Physical Crystal Shards (Gravity Vacuum + Void Maw Orbital Pull!)
    const vacR = dive.evalShip.vacuumPull;
    for (let i = dive.shards.length - 1; i >= 0; i--) {
      const s = dive.shards[i];
      s.angle += s.spin * dt;
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 5) s.trail.shift();

      const dShip = dist(s.x, s.y, ship.x, ship.y);
      const dMaw = dist(s.x, s.y, dive.mawX, dive.mawY);

      if (dShip < vacR || dMaw < vacR * 0.95) {
        s.warping = true;
      }

      if (s.warping) {
        const ang = Math.atan2(dive.mawY - s.y, dive.mawX - s.x);
        const pull = (640 + (1200 / Math.max(40, dMaw)) * 110) * b.shardSpeedMult;
        // Slight tangential swirl for hypnotic accretion spiral!
        const swirl = dMaw > 45 ? 0.26 : 0.0;
        s.vx = lerp(s.vx, Math.cos(ang + swirl) * pull, Math.min(1, dt * 8.5));
        s.vy = lerp(s.vy, Math.sin(ang + swirl) * pull, Math.min(1, dt * 8.5));
      } else {
        // Gentle ambient drift toward Maw
        const ang = Math.atan2(dive.mawY - s.y, dive.mawX - s.x);
        s.vx = s.vx * Math.pow(0.25, dt) + Math.cos(ang) * 55 * dt;
        s.vy = s.vy * Math.pow(0.25, dt) + Math.sin(ang) * 55 * dt;
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;

      if (dist(s.x, s.y, dive.mawX, dive.mawY) < 28) {
        absorbShardIntoMaw(s);
        dive.shards.splice(i, 1);
      }
    }

    // Update Visual Arcs, Shockwaves, Particles, Floating Texts
    for (let i = dive.arcs.length - 1; i >= 0; i--) {
      dive.arcs[i].life -= dt;
      if (dive.arcs[i].life <= 0) dive.arcs.splice(i, 1);
    }
    for (let i = dive.shockwaves.length - 1; i >= 0; i--) {
      const sw = dive.shockwaves[i];
      sw.life -= rawDt;
      const t = 1 - sw.life / sw.maxLife;
      sw.r = lerp(8, sw.maxR, 1 - Math.pow(1 - t, 3));
      if (sw.life <= 0) dive.shockwaves.splice(i, 1);
    }
    for (let i = dive.particles.length - 1; i >= 0; i--) {
      const p = dive.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.18, dt);
      p.vy *= Math.pow(0.18, dt);
      p.life -= rawDt;
      if (p.life <= 0) dive.particles.splice(i, 1);
    }
    for (let i = dive.floatTexts.length - 1; i >= 0; i--) {
      const ft = dive.floatTexts[i];
      ft.y += ft.vy * rawDt;
      ft.life -= rawDt;
      if (ft.life <= 0) dive.floatTexts.splice(i, 1);
    }

    if (dive.shake > 0) dive.shake = Math.max(0, dive.shake - rawDt * 28);

    hudTickAcc += rawDt;
    if (hudTickAcc >= 0.05) {
      hudTickAcc = 0;
      updateDiveHud();
    }
  }

  function fireArcCoil(ox, oy, mount) {
    const b = dive.evalShip.bonuses;
    const maxChains = mount.def.chains + b.arcBonusChains + (mount.forks || 0);
    const dmg = mount.def.baseDmg * (mount.dmgMult || 1) * b.arcDmgMult;

    const visited = new Set();
    const pts = [{ x: ox, y: oy }];
    let curX = ox;
    let curY = oy;

    for (let step = 0; step < maxChains; step++) {
      let bestTarget = null;
      let bestType = null;
      let bestScore = Infinity;

      // Prioritize Sentinels
      for (const s of dive.sentinels) {
        if (s.hp <= 0 || visited.has(s)) continue;
        const dd = dist(curX, curY, s.x, s.y);
        if (dd < (step === 0 ? 480 : 190) && dd * 0.5 < bestScore) {
          bestScore = dd * 0.5;
          bestTarget = s;
          bestType = 'sentinel';
        }
      }

      // Then exposed cells (preferring ore veins)
      if (!bestTarget) {
        const limit = step === 0 ? 460 : 155;
        for (let k = 0; k < dive.cells.length; k++) {
          const c = dive.cells[k];
          if (!c.alive || visited.has(c)) continue;
          const dd = dist(curX, curY, c.wx, c.wy);
          if (dd > limit) continue;
          const weight = c.type === 'ore' || c.prism ? 0.72 : 1.0;
          if (dd * weight < bestScore) {
            bestScore = dd * weight;
            bestTarget = c;
            bestType = 'cell';
          }
        }
      }

      if (!bestTarget) break;
      visited.add(bestTarget);
      if (bestType === 'sentinel') {
        damageSentinel(bestTarget, dmg);
        curX = bestTarget.x;
        curY = bestTarget.y;
      } else {
        damageCell(bestTarget, dmg, {});
        curX = bestTarget.wx;
        curY = bestTarget.wy;
      }
      pts.push({ x: curX, y: curY });
    }

    if (pts.length > 1) {
      AUDIO.playArc();
      dive.arcs.push({ pts, life: 0.16, maxLife: 0.16, color: '#d8b4fe' });
    }
  }

  // =========================================================================
  // CANVAS 2D COSMIC ARENA RENDERER
  // =========================================================================
  function drawHexPath(cx, cy, size, rot) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (Math.PI / 3) * i + Math.PI / 6;
      const px = cx + Math.cos(a) * size;
      const py = cy + Math.sin(a) * size;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function renderArena(now) {
    const t = now * 0.001;
    ctx.save();

    // Screen Shake
    if (mode === 'dive' && dive.shake > 0.2) {
      ctx.translate(rand(-dive.shake, dive.shake), rand(-dive.shake, dive.shake));
    }

    // 1. Pre-rendered Volumetric Nebula Backdrop
    ctx.drawImage(bgCanvas, 0, 0);

    // 2. Twinkling Starfield
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      const alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * st.speed + st.phase));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = st.hue;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 3. Ambient Core Halo beneath Planetoid
    const world = dive.world;
    const auraR = dive.planetRadius * (1.28 + 0.04 * Math.sin(t * 2.5));
    const aura = ctx.createRadialGradient(dive.cx, dive.cy, dive.hexSize * 0.4, dive.cx, dive.cy, auraR);
    aura.addColorStop(0, hexToRgba(world.colors.coreGlow, 0.38));
    aura.addColorStop(0.55, hexToRgba(world.colors.coreGlow, 0.10));
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(dive.cx, dive.cy, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 4. Destructible Hexagonal Planetoid Cells
    const hs = dive.hexSize;
    for (let i = 0; i < dive.cells.length; i++) {
      const c = dive.cells[i];
      if (!c.alive) continue;

      const jx = c.jiggle > 0 ? rand(-2.5, 2.5) * c.jiggle : 0;
      const jy = c.jiggle > 0 ? rand(-2.5, 2.5) * c.jiggle : 0;
      const x = c.wx + jx;
      const y = c.wy + jy;

      drawHexPath(x, y, hs * 0.96, dive.planetAngle);

      if (c.type === 'core') {
        const pulse = 0.8 + 0.2 * Math.sin(t * 6);
        const cg = ctx.createRadialGradient(x, y, 2, x, y, hs * 1.15);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, world.colors.core);
        cg.addColorStop(1, world.colors.coreGlow);
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.lineWidth = dive.coreExposed ? 2.6 : 1.5;
        ctx.strokeStyle = dive.coreExposed ? '#ffffff' : 'rgba(255,255,255,0.45)';
        ctx.stroke();

        // Radiant Core Rings
        ctx.beginPath();
        ctx.arc(x, y, hs * (0.55 + 0.14 * pulse), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = c.color;
        ctx.fill();

        // Beveled inner facet highlight
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = c.prism
          ? 'rgba(165, 243, 252, 0.72)'
          : (c.volatile ? 'rgba(255, 165, 50, 0.72)' : 'rgba(255, 255, 255, 0.12)');
        ctx.stroke();

        // Ore Vein / Magma / Prism / Turret visual motifs
        if (c.type === 'ore') {
          const glow = 0.65 + 0.35 * Math.sin(t * 4 + c.phase);
          ctx.fillStyle = hexToRgba(c.oreAccent, glow);
          ctx.beginPath();
          ctx.arc(x - hs * 0.22, y - hs * 0.12, hs * 0.22, 0, Math.PI * 2);
          ctx.arc(x + hs * 0.24, y + hs * 0.16, hs * 0.16, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.volatile) {
          const p = 0.55 + 0.45 * Math.sin(t * 7 + c.phase);
          ctx.fillStyle = `rgba(255, 175, 45, ${p})`;
          ctx.beginPath();
          ctx.arc(x, y, hs * 0.34, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.prism) {
          ctx.strokeStyle = 'rgba(224, 249, 255, 0.85)';
          ctx.lineWidth = 1.4;
          drawHexPath(x, y, hs * 0.52, dive.planetAngle + Math.PI / 6);
          ctx.stroke();
        }

        if (c.turret) {
          ctx.fillStyle = '#ffd966';
          ctx.beginPath();
          ctx.arc(x, y, hs * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff5c6c';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Progressive Glowing Crack Lines as HP drops!
      const dmgRatio = 1 - c.hp / c.maxHp;
      if (dmgRatio > 0.08) {
        ctx.strokeStyle = hexToRgba(world.colors.crack, clamp(dmgRatio * 1.15, 0.25, 1));
        ctx.lineWidth = 1.1 + dmgRatio * 1.6;
        ctx.beginPath();
        const count = dmgRatio > 0.62 ? 3 : (dmgRatio > 0.32 ? 2 : 1);
        for (let k = 0; k < count; k++) {
          const cr = c.cracks[k];
          ctx.moveTo(x + cr.x1, y + cr.y1);
          ctx.lineTo(x + cr.xm, y + cr.ym);
          if (dmgRatio > 0.45) ctx.lineTo(x + cr.x2, y + cr.y2);
        }
        ctx.stroke();
      }

      // Additive Hit Flash
      if (c.hitFlash > 0.05) {
        drawHexPath(x, y, hs * 0.96, dive.planetAngle);
        ctx.fillStyle = `rgba(255, 250, 225, ${c.hitFlash * 0.65})`;
        ctx.fill();
      }
    }

    if (mode !== 'dive') {
      ctx.restore();
      return;
    }

    // 5. Micro-Singularity Vortexes
    for (const v of dive.vortexes) {
      const alpha = clamp(v.life / 0.5, 0, 1);
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.rotate(t * 5);
      const vg = ctx.createRadialGradient(0, 0, 4, 0, 0, v.r);
      vg.addColorStop(0, `rgba(10, 0, 25, ${0.9 * alpha})`);
      vg.addColorStop(0.55, `rgba(168, 85, 247, ${0.42 * alpha})`);
      vg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(0, 0, v.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(232, 121, 249, ${0.7 * alpha})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, v.r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. The Void Maw (Orbiting Accretion Black Hole)
    renderVoidMaw(t);

    // 7. Physical Crystal Shards
    for (let i = 0; i < dive.shards.length; i++) {
      const s = dive.shards[i];
      if (s.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(s.trail[0].x, s.trail[0].y);
        for (let k = 1; k < s.trail.length; k++) ctx.lineTo(s.trail[k].x, s.trail[k].y);
        ctx.strokeStyle = hexToRgba(s.color, s.warping ? 0.6 : 0.25);
        ctx.lineWidth = s.size * 0.55;
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(s.size, 0);
      ctx.lineTo(0, s.size * 0.65);
      ctx.lineTo(-s.size * 0.9, 0);
      ctx.lineTo(0, -s.size * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    // 8. Mining Laser Beams
    for (const bm of dive.beams) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = hexToRgba(bm.color, 0.28);
      ctx.lineWidth = bm.width * 3.1;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      ctx.strokeStyle = bm.color;
      ctx.lineWidth = bm.width * 1.25;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, bm.width * 0.45);
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Chain Lightning Arcs
    for (const arc of dive.arcs) {
      const a = arc.life / arc.maxLife;
      ctx.save();
      ctx.strokeStyle = hexToRgba(arc.color, a);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(arc.pts[0].x, arc.pts[0].y);
      for (let k = 1; k < arc.pts.length; k++) {
        const p0 = arc.pts[k - 1];
        const p1 = arc.pts[k];
        const mx = (p0.x + p1.x) * 0.5 + rand(-14, 14);
        const my = (p0.y + p1.y) * 0.5 + rand(-14, 14);
        ctx.lineTo(mx, my);
        ctx.lineTo(p1.x, p1.y);
      }
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }

    // 10. Plasma Mortar Shells
    for (const p of dive.mortars) {
      const rad = p.isBomblet ? 4.5 : 7.5;
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, rad * 2.2);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, '#ff8c38');
      g.addColorStop(1, 'rgba(255,140,56,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 11. Autonomous Slammer Drones
    for (const d of dive.drones) {
      if (d.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(d.trail[0].x, d.trail[0].y);
        for (let k = 1; k < d.trail.length; k++) ctx.lineTo(d.trail[k].x, d.trail[k].y);
        ctx.strokeStyle = 'rgba(60, 242, 166, 0.45)';
        ctx.lineWidth = d.isMini ? 2 : 3.5;
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);
      const sz = d.isMini ? 5.5 : 8.5;
      ctx.fillStyle = d.isMini ? '#a7f3d0' : '#3cf2a6';
      ctx.beginPath();
      ctx.moveTo(sz * 1.25, 0);
      ctx.lineTo(-sz * 0.8, sz * 0.75);
      ctx.lineTo(-sz * 0.35, 0);
      ctx.lineTo(-sz * 0.8, -sz * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 12. Core Sentinels & Enemy Bolts
    for (const s of dive.sentinels) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(t * 2.8);
      ctx.fillStyle = s.hitFlash > 0.1 ? '#ffffff' : (s.stunTimer > 0 ? '#93c5fd' : '#f43f5e');
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Sentinel mini HP bar
      const bw = 28;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(s.x - bw / 2, s.y - 22, bw, 4);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(s.x - bw / 2, s.y - 22, bw * clamp(s.hp / s.maxHp, 0, 1), 4);
    }

    for (const eb of dive.enemyBolts) {
      ctx.fillStyle = eb.color;
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 13. Modular Dreadnought Player Ship (Exact Grid Geometry!)
    renderModularShip(t);

    // 14. Shockwaves & Particles
    for (const sw of dive.shockwaves) {
      const a = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.strokeStyle = hexToRgba(sw.color, a * 0.9);
      ctx.lineWidth = sw.width * a;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of dive.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 15. Crisp Floating Resource / Crit Popups
    ctx.textAlign = 'center';
    for (const ft of dive.floatTexts) {
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.font = `800 ${ft.size}px "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // 16. Subtle Aim Reticle
    if (!dive.supernovaTriggered) {
      ctx.save();
      ctx.translate(input.mx, input.my);
      ctx.strokeStyle = dive.pulseCd <= 0 ? 'rgba(192, 132, 252, 0.78)' : 'rgba(56, 232, 255, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-18, 0); ctx.lineTo(-9, 0);
      ctx.moveTo(9, 0); ctx.lineTo(18, 0);
      ctx.moveTo(0, -18); ctx.lineTo(0, -9);
      ctx.moveTo(0, 9); ctx.lineTo(0, 18);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function renderVoidMaw(t) {
    const mx = dive.mawX;
    const my = dive.mawY;
    const pulse = dive.mawPulse;
    const baseR = 26 + pulse * 8;

    ctx.save();
    ctx.translate(mx, my);

    // Outer Gravitational Lensing Halo
    const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, baseR * 2.6);
    halo.addColorStop(0, 'rgba(192, 132, 252, 0.55)');
    halo.addColorStop(0.45, 'rgba(244, 114, 182, 0.22)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Swirling Accretion Rings
    ctx.save();
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 3.1);
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([10, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Event Horizon Core
    ctx.fillStyle = '#05010c';
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pulse > 0.2 ? '#ffd166' : '#c084fc';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Combo Label above Void Maw
    ctx.font = '900 12px "Cascadia Code", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = dive.mawCombo >= 5 ? '#ffd166' : '#e9d5ff';
    ctx.fillText(`x${dive.mawCombo.toFixed(1)}`, 0, -baseR * 1.65);

    ctx.restore();
  }

  function renderModularShip(t) {
    const ship = dive.ship;
    ctx.save();
    ctx.translate(ship.x, ship.y);

    // Subtle Vacuum Pull Field Ring if Vacuum mounted
    if (dive.evalShip.counts.vacuum > 0) {
      ctx.strokeStyle = `rgba(244, 114, 182, ${0.10 + 0.05 * Math.sin(t * 4)})`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(dive.evalShip.vacuumPull, 260), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.rotate(ship.angle);

    // Shield hit flash halo
    if (ship.shieldFlash > 0.05) {
      ctx.strokeStyle = `rgba(255, 92, 147, ${ship.shieldFlash})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rear engine glow plume
    const speedMag = Math.hypot(ship.vx, ship.vy);
    const plume = 12 + Math.min(18, speedMag * 0.06) + Math.sin(t * 28) * 3;
    const pg = ctx.createLinearGradient(-16, 0, -16 - plume * 1.6, 0);
    pg.addColorStop(0, 'rgba(56, 232, 255, 0.85)');
    pg.addColorStop(1, 'rgba(124, 58, 237, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(-14, -7);
    ctx.lineTo(-14 - plume * 1.6, 0);
    ctx.lineTo(-14, 7);
    ctx.closePath();
    ctx.fill();

    // Draw EVERY mounted module tile from the Blueprint Grid!
    const tile = 10.5;
    // First pass: dark armored chassis backing
    ctx.fillStyle = '#141028';
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
    ctx.lineWidth = 1.2;
    for (const m of dive.evalShip.mounts) {
      const fx = -(m.r - 3) * tile;
      const fy = (m.c - 3) * tile;
      ctx.fillRect(fx - tile * 0.54, fy - tile * 0.54, tile * 1.08, tile * 1.08);
      ctx.strokeRect(fx - tile * 0.54, fy - tile * 0.54, tile * 1.08, tile * 1.08);
    }

    // Second pass: glowing module cores & emitters
    for (const m of dive.evalShip.mounts) {
      const fx = -(m.r - 3) * tile;
      const fy = (m.c - 3) * tile;
      ctx.fillStyle = m.def.color;
      if (m.id === 'reactor') {
        ctx.beginPath();
        ctx.arc(fx, fy, 4.6 + Math.sin(t * 8) * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.id === 'laser') {
        ctx.fillRect(fx - 3, fy - 3, 7, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(fx + 2, fy - 1.2, 4, 2.4);
      } else if (m.id === 'mortar') {
        ctx.beginPath();
        ctx.arc(fx, fy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#29150b';
        ctx.beginPath();
        ctx.arc(fx + 1.2, fy, 2.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.id === 'arc') {
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(fx, fy, 3.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(fx - 3.4, fy - 3.4, 6.8, 6.8);
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // HUD UPDATER
  // =========================================================================
  function updateResourceTopBar() {
    document.getElementById('resOre').textContent = fmtNum(state.ore);
    document.getElementById('resAstral').textContent = fmtNum(state.astral);
    document.getElementById('resRelic').textContent = fmtNum(state.relicShards);
  }

  function updateDiveHud() {
    updateResourceTopBar();
    const timerPct = clamp((dive.timeLeft / dive.maxTime) * 100, 0, 100);
    const timerFill = document.getElementById('diveTimerFill');
    timerFill.style.width = timerPct + '%';
    timerFill.classList.toggle('low', dive.timeLeft <= 10);
    document.getElementById('diveTimerText').textContent = dive.timeLeft.toFixed(1) + 's';

    if (dive.coreCell) {
      const corePct = clamp((Math.max(0, dive.coreCell.hp) / dive.coreCell.maxHp) * 100, 0, 100);
      document.getElementById('coreHpFill').style.width = corePct + '%';
      document.getElementById('coreHpText').textContent = `${fmtNum(Math.max(0, dive.coreCell.hp))} / ${fmtNum(dive.coreCell.maxHp)}`;
      const badge = document.getElementById('coreStatusBadge');
      badge.textContent = dive.coreExposed ? 'EXPOSED' : 'SHIELDED';
      badge.classList.toggle('exposed', dive.coreExposed);
    }

    document.getElementById('mawComboVal').textContent = `x${dive.mawCombo.toFixed(1)}`;
    const comboPct = clamp((dive.mawComboTimer / 3.2) * 100, 0, 100);
    document.getElementById('mawComboFill').style.width = comboPct + '%';

    const pulsePct = clamp((1 - dive.pulseCd / dive.pulseMaxCd) * 100, 0, 100);
    document.getElementById('pulseCdFill').style.width = pulsePct + '%';
    document.getElementById('pulseCdText').textContent = dive.pulseCd <= 0 ? 'READY' : dive.pulseCd.toFixed(1) + 's';
  }

  // =========================================================================
  // HANGAR UI: WORLD SELECTOR
  // =========================================================================
  function renderWorldSelector() {
    const wrap = document.getElementById('worldSelectorList');
    wrap.innerHTML = '';

    DATA.WORLDS.forEach((w, idx) => {
      const unlocked = idx < state.unlockedWorlds;
      const cleared = !!state.clearedWorlds[w.id];
      const btn = document.createElement('button');
      btn.className = 'world-chip' + (idx === state.selectedWorld ? ' selected' : '') + (!unlocked ? ' locked' : '');
      btn.title = unlocked ? `${w.name}: ${w.mechanicDesc}` : 'Shatter the previous Planetoid Singularity Core to unlock!';
      btn.innerHTML = `
        <span class="world-chip-name">${idx + 1}. ${w.name}</span>
        <span class="world-chip-meta">${unlocked ? `x${w.oreMult} Ore • +${w.astralReward}✦` : 'LOCKED'}</span>
        ${cleared ? '<span class="cleared-pip" title="Core Shattered">★</span>' : ''}
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          AUDIO.init();
          AUDIO.playUi('click');
          state.selectedWorld = idx;
          saveState();
          rebuildNebulaBackdrop(idx);
          dive.world = DATA.WORLDS[idx];
          generatePlanetoid(dive.world);
          renderWorldSelector();
        });
      }
      wrap.appendChild(btn);
    });

    const curW = DATA.WORLDS[state.selectedWorld];
    const dur = Math.round(computePlayerBonuses().diveDuration);
    document.getElementById('launchWorldLabel').textContent = `${curW.name} • ${dur}s Dive • x${curW.oreMult} Ore`;
  }

  // =========================================================================
  // HANGAR TAB 1: MODULAR SHIP BAY (7x7 GRID + DRAG/DROP + ADJACENCY CONDUITS)
  // =========================================================================
  let selectedGridPos = null; // { r, c }
  let selectedInvIdx = null;  // index in state.moduleInventory
  let dragPayload = null;

  function renderShipBay() {
    const evalShip = evaluateShipGrid();

    // 1. Module Foundry Shop
    const shopEl = document.getElementById('moduleShopList');
    shopEl.innerHTML = '';

    for (const modId of DATA.MODULE_ORDER) {
      const def = DATA.MODULES[modId];
      const cost = getModuleCost(modId);
      const canAfford = state.ore >= cost;
      const ownedTotal = evalShip.counts[modId] + state.moduleInventory.filter((m) => m === modId).length;

      const item = document.createElement('div');
      item.className = 'shop-item' + (canAfford ? '' : ' cant-afford');
      item.innerHTML = `
        <div class="shop-badge" style="background:${hexToRgba(def.color, 0.22)};color:${def.color};border-color:${hexToRgba(def.color, 0.6)}">${def.icon}</div>
        <div class="shop-info">
          <div class="shop-name">${def.name} ${def.isBooster ? '<span class="shop-tag-boost">ADJ</span>' : ''}</div>
          <div class="shop-stat">${def.shortStat}</div>
        </div>
        <div class="shop-cost">
          ◆ ${fmtNum(cost)}
          <span class="shop-owned">Owned: ${ownedTotal}</span>
        </div>
      `;
      item.addEventListener('mouseenter', () => {
        showModuleInspector(`<strong>${def.name}</strong> — ${def.desc}`);
      });
      item.addEventListener('click', () => {
        AUDIO.init();
        if (state.ore < cost) return;
        state.ore -= cost;
        state.modulePurchases[modId] = (state.modulePurchases[modId] || 0) + 1;

        // Auto-mount onto best open slot nearest to Reactor Core (3,3), or put in Storage
        const openSlot = findBestOpenHullSlot();
        if (openSlot) {
          state.shipGrid[openSlot.r][openSlot.c] = modId;
        } else {
          state.moduleInventory.push(modId);
        }
        AUDIO.playUi('snap');
        saveState();
        refreshAllUI();
      });
      shopEl.appendChild(item);
    }

    // 2. 7x7 Blueprint Grid Cells
    const gridEl = document.getElementById('shipGridCells');
    gridEl.innerHTML = '';

    const mountLookup = {};
    evalShip.mounts.forEach((m) => { mountLookup[`${m.r},${m.c}`] = m; });

    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const unlocked = isSlotUnlocked(r, c);
        const modId = state.shipGrid[r][c];
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.dataset.r = r;
        cell.dataset.c = c;

        if (!unlocked) {
          cell.classList.add('locked-slot');
          cell.title = 'Unlock outer hull bulkheads in the Engineering Constellation branch!';
        } else if (modId) {
          const def = DATA.MODULES[modId];
          const mount = mountLookup[`${r},${c}`];
          cell.classList.add('occupied');
          if (modId === 'reactor') cell.classList.add('core-cell');
          if (selectedGridPos && selectedGridPos.r === r && selectedGridPos.c === c) {
            cell.classList.add('selected-cell');
          }
          cell.style.background = `linear-gradient(145deg, ${hexToRgba(def.color, 0.34)}, rgba(16, 11, 34, 0.92))`;
          cell.style.borderColor = hexToRgba(def.color, 0.78);

          let pipsHtml = '';
          if (mount && mount.activeBoosters.length > 0) {
            pipsHtml = '<div class="cell-synergy-pips">' +
              mount.activeBoosters.map((bid) => `<span class="syn-pip" style="color:${DATA.MODULES[bid].color};background:${DATA.MODULES[bid].color}"></span>`).join('') +
              '</div>';
          }
          cell.innerHTML = `<span class="cell-code" style="color:${def.accent}">${def.icon}</span>${pipsHtml}`;

          if (modId !== 'reactor') {
            cell.draggable = true;
            cell.addEventListener('dragstart', (ev) => {
              dragPayload = { from: 'grid', r, c };
              ev.dataTransfer.effectAllowed = 'move';
            });
            cell.addEventListener('contextmenu', (ev) => {
              ev.preventDefault();
              AUDIO.init();
              state.moduleInventory.push(modId);
              state.shipGrid[r][c] = null;
              selectedGridPos = null;
              AUDIO.playUi('click');
              saveState();
              renderShipBay();
            });
          }

          cell.addEventListener('mouseenter', () => {
            if (!mount) return;
            const bonusParts = [];
            if (mount.dmgMult > 1.001) bonusParts.push(`+${Math.round((mount.dmgMult - 1) * 100)}% DMG`);
            if (mount.rateMult > 1.001) bonusParts.push(`+${Math.round((mount.rateMult - 1) * 100)}% SPD`);
            if (mount.forks > 0) bonusParts.push(`+${mount.forks} FORK`);
            const synTxt = bonusParts.length > 0
              ? ` <span style="color:#ffd166">[Synergy: ${bonusParts.join(' • ')}]</span>`
              : '';
            const hint = modId === 'reactor' ? '' : ' <em style="color:#a699c9">(Drag to move • Right-Click to store)</em>';
            showModuleInspector(`<strong>${def.name}</strong>${synTxt} — ${def.desc}${hint}`);
          });
        } else {
          cell.classList.add('empty-slot');
        }

        if (unlocked) {
          cell.addEventListener('dragover', (ev) => {
            if (r === 3 && c === 3) return;
            ev.preventDefault();
            cell.classList.add('drag-over');
          });
          cell.addEventListener('dragleave', () => cell.classList.remove('drag-over'));
          cell.addEventListener('drop', (ev) => {
            ev.preventDefault();
            cell.classList.remove('drag-over');
            if (!dragPayload || (r === 3 && c === 3)) return;
            handleModuleDrop(dragPayload, r, c);
            dragPayload = null;
          });
          cell.addEventListener('click', () => handleGridCellClick(r, c));
        }

        gridEl.appendChild(cell);
      }
    }

    // 3. Glowing SVG Adjacency Synergy Conduits
    const svg = document.getElementById('shipGridLines');
    svg.innerHTML = '';
    const cellStep = 420 / 7;
    const seenPairs = new Set();
    for (const lk of evalShip.links) {
      const key = `${lk.r1},${lk.c1}-${lk.r2},${lk.c2}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const x1 = (lk.c1 + 0.5) * cellStep;
      const y1 = (lk.r1 + 0.5) * cellStep;
      const x2 = (lk.c2 + 0.5) * cellStep;
      const y2 = (lk.r2 + 0.5) * cellStep;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      line.setAttribute('stroke', lk.color);
      line.setAttribute('stroke-width', '3');
      line.setAttribute('stroke-opacity', '0.72');
      line.setAttribute('stroke-linecap', 'round');
      svg.appendChild(line);
    }

    // 4. Live Ship Telemetry Stats
    const statsEl = document.getElementById('shipStatsGrid');
    const b = evalShip.bonuses;
    const totalDrones = evalShip.mounts
      .filter((m) => m.id === 'slammer')
      .reduce((acc, m) => acc + m.def.drones + b.slammerBonusCount + (m.forks > 0 ? 1 : 0), 0);

    const statEntries = [
      ['EST. PEAK DPS', fmtNum(evalShip.totalEstimatedDps)],
      ['SYNERGY LINKS', evalShip.links.length],
      ['MINING LASERS', evalShip.counts.laser],
      ['SLAMMER DRONES', totalDrones],
      ['MORTARS / ARCS', `${evalShip.counts.mortar} / ${evalShip.counts.arc}`],
      ['VACUUM PULL', `${Math.round(evalShip.vacuumPull)}px`],
      ['CRIT CHANCE', `${Math.round(b.critChance * 100)}%`],
      ['ORE MULTIPLIER', `x${(b.oreMult * (1 + evalShip.vacuumMawBonus)).toFixed(2)}`]
    ];
    statsEl.innerHTML = statEntries.map(([k, v]) => `
      <div class="stat-box"><span class="st-k">${k}</span><span class="st-v">${v}</span></div>
    `).join('');

    // 5. Hangar Storage Inventory
    const invEl = document.getElementById('moduleInventoryList');
    invEl.innerHTML = '';
    if (state.moduleInventory.length === 0) {
      invEl.innerHTML = '<div class="inv-empty">No stored modules. Right-click any mounted module on the grid to store it here, or buy new modules from the Foundry.</div>';
    } else {
      state.moduleInventory.forEach((modId, idx) => {
        const def = DATA.MODULES[modId];
        const chip = document.createElement('div');
        chip.className = 'inv-chip' + (selectedInvIdx === idx ? ' selected' : '');
        chip.style.borderColor = hexToRgba(def.color, 0.65);
        chip.style.color = def.accent;
        chip.draggable = true;
        chip.innerHTML = `<span>${def.icon}</span><span>${def.name}</span>`;
        chip.addEventListener('dragstart', () => {
          dragPayload = { from: 'inv', idx };
        });
        chip.addEventListener('click', () => {
          AUDIO.init();
          AUDIO.playUi('click');
          selectedGridPos = null;
          selectedInvIdx = selectedInvIdx === idx ? null : idx;
          renderShipBay();
        });
        invEl.appendChild(chip);
      });
    }
  }

  function findBestOpenHullSlot() {
    let best = null;
    let bestScore = Infinity;
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if (!isSlotUnlocked(r, c) || state.shipGrid[r][c]) continue;
        const d = Math.abs(r - 3) + Math.abs(c - 3);
        if (d < bestScore) {
          bestScore = d;
          best = { r, c };
        }
      }
    }
    return best;
  }

  function handleModuleDrop(payload, tr, tc) {
    AUDIO.init();
    if (tr === 3 && tc === 3) return;
    if (payload.from === 'grid') {
      if (payload.r === tr && payload.c === tc) return;
      const src = state.shipGrid[payload.r][payload.c];
      const dst = state.shipGrid[tr][tc];
      state.shipGrid[tr][tc] = src;
      state.shipGrid[payload.r][payload.c] = dst;
    } else if (payload.from === 'inv') {
      const modId = state.moduleInventory.splice(payload.idx, 1)[0];
      if (!modId) return;
      const prev = state.shipGrid[tr][tc];
      if (prev) state.moduleInventory.push(prev);
      state.shipGrid[tr][tc] = modId;
    }
    selectedGridPos = null;
    selectedInvIdx = null;
    AUDIO.playUi('snap');
    saveState();
    renderShipBay();
  }

  function handleGridCellClick(r, c) {
    AUDIO.init();
    if (r === 3 && c === 3) return;

    // Place selected inventory item
    if (selectedInvIdx !== null) {
      handleModuleDrop({ from: 'inv', idx: selectedInvIdx }, r, c);
      return;
    }

    // Move/swap selected grid module
    if (selectedGridPos) {
      if (selectedGridPos.r === r && selectedGridPos.c === c) {
        selectedGridPos = null;
        renderShipBay();
      } else {
        handleModuleDrop({ from: 'grid', r: selectedGridPos.r, c: selectedGridPos.c }, r, c);
      }
      return;
    }

    if (state.shipGrid[r][c]) {
      selectedGridPos = { r, c };
      AUDIO.playUi('click');
      renderShipBay();
    }
  }

  function showModuleInspector(html) {
    document.getElementById('selectedModuleInspector').innerHTML = html;
  }

  // =========================================================================
  // HANGAR TAB 2: ZOOMABLE / PANNABLE CONSTELLATION SKILL WEB (33 NODES)
  // =========================================================================
  const conCanvas = document.getElementById('constellationCanvas');
  const conCtx = conCanvas.getContext('2d');
  const conCam = {
    x: 0,
    y: 0,
    zoom: 0.92,
    dragging: false,
    lastX: 0,
    lastY: 0,
    lastClientX: 0,
    lastClientY: 0,
    moved: false,
    hoverNode: null
  };

  function getNodeCost(node) {
    const rank = getSkillRank(node.id);
    return Math.round(node.baseCost * Math.pow(node.costMult, rank));
  }

  function isNodeReachable(node) {
    if (!node.requires || node.requires.length === 0) return true;
    return node.requires.some((reqId) => getSkillRank(reqId) > 0);
  }

  function canBuyNode(node) {
    const rank = getSkillRank(node.id);
    if (rank >= node.maxRank) return false;
    if (!isNodeReachable(node)) return false;
    const cost = getNodeCost(node);
    return node.currency === 'astral' ? state.astral >= cost : state.ore >= cost;
  }

  function buyConstellationNode(node) {
    if (!canBuyNode(node)) return;
    const cost = getNodeCost(node);
    if (node.currency === 'astral') state.astral -= cost;
    else state.ore -= cost;
    state.skills[node.id] = getSkillRank(node.id) + 1;
    AUDIO.playUi('upgrade');
    saveState();
    refreshAllUI();
    updateConstellationTooltip(node, conCam.lastClientX, conCam.lastClientY);
  }

  function resizeConstellationCanvas() {
    const shell = conCanvas.parentElement;
    if (!shell) return;
    const rect = shell.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    conCanvas.width = Math.floor(rect.width * DPR);
    conCanvas.height = Math.floor(rect.height * DPR);
    conCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    renderConstellation();
  }

  function screenToConWorld(sx, sy) {
    const rect = conCanvas.getBoundingClientRect();
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.5;
    return {
      wx: (sx - cx) / conCam.zoom - conCam.x,
      wy: (sy - cy) / conCam.zoom - conCam.y
    };
  }

  function renderConstellation() {
    const rect = conCanvas.getBoundingClientRect();
    const cw = rect.width;
    const ch = rect.height;
    if (cw < 10 || ch < 10) return;

    conCtx.clearRect(0, 0, cw, ch);

    // Count unlocked stars
    let awakened = 0;
    for (const n of DATA.CONSTELLATION_NODES) {
      if (getSkillRank(n.id) > 0) awakened++;
    }
    document.getElementById('constellationCount').textContent = `Stars Awakened: ${awakened} / ${DATA.CONSTELLATION_NODES.length}`;

    conCtx.save();
    conCtx.translate(cw * 0.5, ch * 0.5);
    conCtx.scale(conCam.zoom, conCam.zoom);
    conCtx.translate(conCam.x, conCam.y);

    // Subtle concentric celestial guide rings
    conCtx.strokeStyle = 'rgba(155, 118, 255, 0.08)';
    conCtx.lineWidth = 1;
    for (const rad of [145, 285, 425]) {
      conCtx.beginPath();
      conCtx.arc(0, 0, rad, 0, Math.PI * 2);
      conCtx.stroke();
    }

    const nodeById = {};
    DATA.CONSTELLATION_NODES.forEach((n) => { nodeById[n.id] = n; });

    // 1. Constellation Connection Lines
    for (const n of DATA.CONSTELLATION_NODES) {
      const nRank = getSkillRank(n.id);
      const bm = DATA.BRANCH_META[n.branch];
      for (const reqId of n.requires) {
        const parent = nodeById[reqId];
        if (!parent) continue;
        const pRank = getSkillRank(parent.id);
        const lit = nRank > 0 && pRank > 0;
        const reachable = pRank > 0;

        conCtx.beginPath();
        conCtx.moveTo(parent.x, parent.y);
        conCtx.lineTo(n.x, n.y);
        conCtx.strokeStyle = lit
          ? bm.color
          : (reachable ? hexToRgba(bm.color, 0.42) : 'rgba(130, 115, 175, 0.16)');
        conCtx.lineWidth = lit ? 3 : (reachable ? 2 : 1.2);
        conCtx.stroke();
      }
    }

    // 2. Glowing Star Nodes
    for (const n of DATA.CONSTELLATION_NODES) {
      const rank = getSkillRank(n.id);
      const maxed = rank >= n.maxRank;
      const reachable = isNodeReachable(n);
      const affordable = canBuyNode(n);
      const hovered = conCam.hoverNode === n;
      const bm = DATA.BRANCH_META[n.branch];
      const rad = n.id === 'origin' ? 25 : (n.currency === 'astral' ? 21 : 18);

      // Outer glow halo
      if (rank > 0 || affordable || hovered) {
        const g = conCtx.createRadialGradient(n.x, n.y, 4, n.x, n.y, rad * 2.1);
        g.addColorStop(0, hexToRgba(bm.color, hovered ? 0.65 : (affordable ? 0.45 : 0.35)));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        conCtx.fillStyle = g;
        conCtx.beginPath();
        conCtx.arc(n.x, n.y, rad * 2.1, 0, Math.PI * 2);
        conCtx.fill();
      }

      // Node Body
      conCtx.beginPath();
      conCtx.arc(n.x, n.y, rad, 0, Math.PI * 2);
      conCtx.fillStyle = maxed
        ? bm.color
        : (rank > 0 ? hexToRgba(bm.color, 0.38) : (reachable ? '#1a1236' : '#0c081a'));
      conCtx.fill();

      conCtx.lineWidth = hovered ? 3 : (affordable ? 2.4 : 1.6);
      conCtx.strokeStyle = affordable
        ? '#ffd166'
        : (rank > 0 ? bm.color : (reachable ? hexToRgba(bm.color, 0.6) : 'rgba(130,115,175,0.28)'));
      conCtx.stroke();

      // Rank Label inside star
      conCtx.font = '800 11px "Cascadia Code", monospace';
      conCtx.textAlign = 'center';
      conCtx.textBaseline = 'middle';
      conCtx.fillStyle = maxed ? '#090514' : (reachable ? '#ffffff' : 'rgba(180,170,210,0.4)');
      conCtx.fillText(`${rank}/${n.maxRank}`, n.x, n.y);

      // Star Name below node
      conCtx.font = '700 11px "Segoe UI", sans-serif';
      conCtx.fillStyle = reachable ? '#e9e2fb' : 'rgba(170, 160, 200, 0.38)';
      conCtx.fillText(n.name, n.x, n.y + rad + 13);
    }

    conCtx.restore();
  }

  function updateConstellationTooltip(node, clientX, clientY) {
    const tip = document.getElementById('constellationTooltip');
    if (!node) {
      tip.classList.add('hidden');
      return;
    }
    const rank = getSkillRank(node.id);
    const maxed = rank >= node.maxRank;
    const reachable = isNodeReachable(node);
    const cost = getNodeCost(node);
    const bm = DATA.BRANCH_META[node.branch];
    const currSym = node.currency === 'astral' ? '✦ Astral' : '◆ Ore';
    const hasFunds = node.currency === 'astral' ? state.astral >= cost : state.ore >= cost;

    const previewRank = Math.max(1, Math.min(node.maxRank, rank === 0 ? 1 : rank));
    const nextHint = !maxed && rank > 0 ? `<br><span style="color:#38e8ff">Next Rank: ${node.statPerRank}</span>` : '';

    let costHtml = '';
    if (maxed) {
      costHtml = '<span style="color:#3cf2a6">★ MAXED OUT</span>';
    } else if (!reachable) {
      costHtml = '<span style="color:#ff6b8b">Locked — Awaken a connected parent star first</span>';
    } else {
      costHtml = `<span style="color:${hasFunds ? '#ffd166' : '#ff6b8b'}">Cost: ${fmtNum(cost)} ${currSym} ${hasFunds ? '(Click to Awaken)' : '(Need More)'}</span>`;
    }

    tip.innerHTML = `
      <div class="ct-head">
        <span class="ct-name">${node.name}</span>
        <span class="ct-rank">${rank} / ${node.maxRank}</span>
      </div>
      <div class="ct-branch" style="color:${bm.color}">${bm.name} Constellation</div>
      <div class="ct-desc">${node.desc(previewRank)}${nextHint}</div>
      <div class="ct-cost">${costHtml}</div>
    `;
    tip.classList.remove('hidden');

    const shellRect = conCanvas.parentElement.getBoundingClientRect();
    let left = clientX - shellRect.left + 16;
    let top = clientY - shellRect.top + 16;
    if (left + 280 > shellRect.width) left = clientX - shellRect.left - 285;
    if (top + 160 > shellRect.height) top = clientY - shellRect.top - 165;
    tip.style.left = clamp(left, 10, shellRect.width - 280) + 'px';
    tip.style.top = clamp(top, 10, shellRect.height - 155) + 'px';
  }

  function setupConstellationEvents() {
    conCanvas.addEventListener('mousedown', (ev) => {
      conCam.dragging = true;
      conCam.moved = false;
      conCam.lastX = ev.clientX;
      conCam.lastY = ev.clientY;
    });
    window.addEventListener('mouseup', () => { conCam.dragging = false; });
    conCanvas.addEventListener('mousemove', (ev) => {
      const rect = conCanvas.getBoundingClientRect();
      conCam.lastClientX = ev.clientX;
      conCam.lastClientY = ev.clientY;

      if (conCam.dragging) {
        const dx = ev.clientX - conCam.lastX;
        const dy = ev.clientY - conCam.lastY;
        if (Math.hypot(dx, dy) > 3) conCam.moved = true;
        conCam.x += dx / conCam.zoom;
        conCam.y += dy / conCam.zoom;
        conCam.lastX = ev.clientX;
        conCam.lastY = ev.clientY;
        renderConstellation();
        return;
      }

      const { wx, wy } = screenToConWorld(ev.clientX - rect.left, ev.clientY - rect.top);
      let found = null;
      for (const n of DATA.CONSTELLATION_NODES) {
        if (dist(wx, wy, n.x, n.y) <= 26) {
          found = n;
          break;
        }
      }
      conCam.hoverNode = found;
      conCanvas.style.cursor = found ? 'pointer' : 'grab';
      renderConstellation();
      updateConstellationTooltip(found, ev.clientX, ev.clientY);
    });

    conCanvas.addEventListener('mouseleave', () => {
      conCam.hoverNode = null;
      updateConstellationTooltip(null);
      renderConstellation();
    });

    conCanvas.addEventListener('click', () => {
      if (conCam.moved || !conCam.hoverNode) return;
      AUDIO.init();
      buyConstellationNode(conCam.hoverNode);
    });

    conCanvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.14 : 0.88;
      conCam.zoom = clamp(conCam.zoom * factor, 0.45, 2.1);
      renderConstellation();
    }, { passive: false });

    document.getElementById('btnZoomIn').addEventListener('click', () => {
      conCam.zoom = clamp(conCam.zoom * 1.2, 0.45, 2.1);
      renderConstellation();
    });
    document.getElementById('btnZoomOut').addEventListener('click', () => {
      conCam.zoom = clamp(conCam.zoom * 0.84, 0.45, 2.1);
      renderConstellation();
    });
    document.getElementById('btnZoomReset').addEventListener('click', () => {
      conCam.x = 0;
      conCam.y = 0;
      conCam.zoom = 0.92;
      renderConstellation();
    });
  }

  // =========================================================================
  // HANGAR TAB 3: DETERMINISTIC RELIC FORGE (LAST EPOCH / POE CRAFTING)
  // =========================================================================
  let selectedRelicId = null;
  const FORGE_RELIC_COST = 5;

  function rollRelicAffixes(count, sealedAffix) {
    const pool = DATA.RELIC_AFFIXES.filter((a) => !sealedAffix || a.id !== sealedAffix.id);
    const chosen = [];
    const worldBonus = Math.min(2, Math.floor((state.unlockedWorlds - 1) * 0.6));
    while (chosen.length < count && pool.length > 0) {
      const idx = randInt(0, pool.length - 1);
      const pick = pool.splice(idx, 1)[0];
      const tier = clamp(randInt(1, 2 + worldBonus), 1, 4);
      chosen.push({ id: pick.id, tier });
    }
    return chosen;
  }

  function forgeNewRelic() {
    AUDIO.init();
    if (state.relicShards < FORGE_RELIC_COST) return;
    state.relicShards -= FORGE_RELIC_COST;

    const prefix = DATA.RELIC_PREFIXES[randInt(0, DATA.RELIC_PREFIXES.length - 1)];
    const noun = DATA.RELIC_NOUNS[randInt(0, DATA.RELIC_NOUNS.length - 1)];
    const glyph = DATA.RELIC_GLYPHS[randInt(0, DATA.RELIC_GLYPHS.length - 1)];

    const relic = {
      id: state.nextRelicId++,
      name: `${prefix} ${noun}`,
      glyph,
      affixes: rollRelicAffixes(3, null),
      sealedIndex: -1,
      corrupted: false,
      corruptionId: null
    };

    state.relics.push(relic);
    // Auto-equip if slot available
    if (state.equippedRelicIds.length < getMaxRelicSlots()) {
      state.equippedRelicIds.push(relic.id);
    }
    selectedRelicId = relic.id;
    AUDIO.playRelicDrop();
    saveState();
    refreshAllUI();
  }

  function renderRelicForge() {
    const maxSlots = getMaxRelicSlots();
    const eqRelics = getEquippedRelics();
    const eqSet = new Set(state.equippedRelicIds);
    const vaultRelics = state.relics.filter((r) => !eqSet.has(r.id));

    document.getElementById('equippedSlotCount').textContent = `${eqRelics.length} / ${maxSlots} Slots`;
    const forgeBtn = document.getElementById('btnForgeRelic');
    forgeBtn.disabled = state.relicShards < FORGE_RELIC_COST;
    document.getElementById('forgeRelicCost').textContent = `${FORGE_RELIC_COST} Relic Shards`;

    const affixMap = {};
    DATA.RELIC_AFFIXES.forEach((a) => { affixMap[a.id] = a; });
    const corrMap = {};
    DATA.RELIC_CORRUPTIONS.forEach((c) => { corrMap[c.id] = c; });

    function buildRelicCard(r) {
      const card = document.createElement('div');
      card.className = 'relic-card' + (r.id === selectedRelicId ? ' selected' : '') + (r.corrupted ? ' corrupted' : '');
      const corr = r.corrupted && r.corruptionId ? corrMap[r.corruptionId] : null;
      const lines = r.affixes.map((af, idx) => {
        const def = affixMap[af.id];
        const val = def.tiers[af.tier - 1];
        const sealed = r.sealedIndex === idx;
        return `<span class="${sealed ? 'sealed-line' : ''}">${sealed ? '🔒 ' : ''}T${af.tier} +${val}${def.unit} ${def.label}</span>`;
      }).join('');
      const corrLine = corr ? `<span class="corrupt-line">✦ ${corr.name}</span>` : '';

      card.innerHTML = `
        <div class="relic-card-top">
          <span class="relic-title"><span class="relic-glyph">${r.glyph}</span>${r.name}</span>
          <span class="relic-badge ${r.corrupted ? 'corrupt' : ''}">${r.corrupted ? 'CORRUPTED' : 'FORGED'}</span>
        </div>
        <div class="relic-mini-affixes">${lines}${corrLine}</div>
      `;
      card.addEventListener('click', () => {
        AUDIO.init();
        AUDIO.playUi('click');
        selectedRelicId = r.id;
        renderRelicForge();
      });
      return card;
    }

    // Equipped list
    const eqEl = document.getElementById('equippedRelicsList');
    eqEl.innerHTML = '';
    eqRelics.forEach((r) => eqEl.appendChild(buildRelicCard(r)));
    for (let i = eqRelics.length; i < maxSlots; i++) {
      const empty = document.createElement('div');
      empty.className = 'relic-slot-empty';
      empty.textContent = `Empty Relic Chamber ${i + 1} — Forge or Equip from Vault`;
      eqEl.appendChild(empty);
    }

    // Vault list
    const vaultEl = document.getElementById('relicVaultList');
    vaultEl.innerHTML = '';
    if (vaultRelics.length === 0) {
      vaultEl.innerHTML = '<div class="relic-slot-empty">Relic Vault empty. Extra forged relics are stored here.</div>';
    } else {
      vaultRelics.forEach((r) => vaultEl.appendChild(buildRelicCard(r)));
    }

    // Anvil Workbench
    const anvil = document.getElementById('relicAnvilPanel');
    const selected = state.relics.find((r) => r.id === selectedRelicId);
    if (!selected) {
      anvil.innerHTML = '<div class="empty-anvil">Select an equipped or vaulted Relic to craft, upgrade specific affix tiers (T1→T5), Seal a favorite mod while reforging others, or Corrupt it for a build-defining Void Mutation!</div>';
      return;
    }

    const isEquipped = eqSet.has(selected.id);
    const ampMult = 1 + getSkillRank('eng_relic_amp') * 0.22;
    const corr = selected.corrupted && selected.corruptionId ? corrMap[selected.corruptionId] : null;

    anvil.innerHTML = '';

    // Header
    const head = document.createElement('div');
    head.className = 'anvil-header';
    head.innerHTML = `
      <div>
        <div class="anvil-name">${selected.glyph} ${selected.name}</div>
        <div class="anvil-meta">${selected.corrupted ? 'CORRUPTED — Void-Locked' : 'Deterministic Craftable Relic'}${ampMult > 1 ? ` • Amplified +${Math.round((ampMult - 1) * 100)}%` : ''}</div>
      </div>
      <span class="relic-badge ${selected.corrupted ? 'corrupt' : ''}">${isEquipped ? 'EQUIPPED' : 'VAULTED'}</span>
    `;
    anvil.appendChild(head);

    // Affix Rows
    const list = document.createElement('div');
    list.className = 'anvil-affix-list';

    selected.affixes.forEach((af, idx) => {
      const def = affixMap[af.id];
      const val = Math.round(def.tiers[af.tier - 1] * ampMult);
      const nextVal = af.tier < 5 ? Math.round(def.tiers[af.tier] * ampMult) : null;
      const upCost = af.tier * 3;
      const isSealed = selected.sealedIndex === idx;

      const row = document.createElement('div');
      row.className = 'affix-row' + (isSealed ? ' sealed' : '');
      row.innerHTML = `
        <div class="tier-pill ${af.tier === 5 ? 't5' : ''}">T${af.tier}</div>
        <div class="affix-text">
          +${val}${def.unit} ${def.label}
          <small>${nextVal !== null ? `Next Tier (T${af.tier + 1}): +${nextVal}${def.unit}` : 'Maximum Tier Reached'}</small>
        </div>
      `;

      const upBtn = document.createElement('button');
      upBtn.className = 'craft-btn';
      upBtn.textContent = af.tier >= 5 ? 'MAX' : `▲ T${af.tier + 1} (${upCost}❖)`;
      upBtn.disabled = selected.corrupted || af.tier >= 5 || state.relicShards < upCost;
      upBtn.addEventListener('click', () => {
        AUDIO.init();
        if (selected.corrupted || af.tier >= 5 || state.relicShards < upCost) return;
        state.relicShards -= upCost;
        af.tier++;
        AUDIO.playUi('upgrade');
        saveState();
        refreshAllUI();
      });

      const sealBtn = document.createElement('button');
      sealBtn.className = 'craft-btn' + (isSealed ? ' seal-active' : '');
      sealBtn.textContent = isSealed ? '🔒 SEALED' : 'SEAL (3❖)';
      sealBtn.title = 'Seal this affix so Reforge keeps it locked while rerolling other mods!';
      sealBtn.disabled = selected.corrupted || (!isSealed && state.relicShards < 3);
      sealBtn.addEventListener('click', () => {
        AUDIO.init();
        if (selected.corrupted) return;
        if (isSealed) {
          selected.sealedIndex = -1;
        } else {
          if (state.relicShards < 3) return;
          state.relicShards -= 3;
          selected.sealedIndex = idx;
        }
        AUDIO.playUi('snap');
        saveState();
        refreshAllUI();
      });

      row.appendChild(upBtn);
      row.appendChild(sealBtn);
      list.appendChild(row);
    });
    anvil.appendChild(list);

    // Corruption Implicit Display
    if (corr) {
      const cBox = document.createElement('div');
      cBox.className = 'corruption-box';
      cBox.innerHTML = `<strong>✦ VOID CORRUPTION IMPLICIT: ${corr.name.toUpperCase()}</strong><p>${corr.desc}</p>`;
      anvil.appendChild(cBox);
    }

    // Bottom Action Bar
    const actions = document.createElement('div');
    actions.className = 'anvil-actions';

    // Equip / Unequip
    const eqBtn = document.createElement('button');
    eqBtn.className = 'craft-btn';
    eqBtn.textContent = isEquipped ? 'UNEQUIP TO VAULT' : 'EQUIP RELIC';
    eqBtn.disabled = !isEquipped && state.equippedRelicIds.length >= maxSlots;
    eqBtn.addEventListener('click', () => {
      AUDIO.init();
      if (isEquipped) {
        state.equippedRelicIds = state.equippedRelicIds.filter((id) => id !== selected.id);
      } else if (state.equippedRelicIds.length < maxSlots) {
        state.equippedRelicIds.push(selected.id);
      }
      AUDIO.playUi('snap');
      saveState();
      refreshAllUI();
    });

    // Reforge Unsealed Affixes
    const reforgeCost = 3;
    const refBtn = document.createElement('button');
    refBtn.className = 'craft-btn';
    refBtn.textContent = `↻ REFORGE UNSEALED (${reforgeCost}❖)`;
    refBtn.disabled = selected.corrupted || state.relicShards < reforgeCost;
    refBtn.addEventListener('click', () => {
      AUDIO.init();
      if (selected.corrupted || state.relicShards < reforgeCost) return;
      state.relicShards -= reforgeCost;
      const sealedAf = selected.sealedIndex >= 0 ? selected.affixes[selected.sealedIndex] : null;
      const rolled = rollRelicAffixes(sealedAf ? 2 : 3, sealedAf);
      if (sealedAf) {
        rolled.splice(selected.sealedIndex, 0, sealedAf);
      }
      selected.affixes = rolled;
      AUDIO.playUi('snap');
      saveState();
      refreshAllUI();
    });

    // Corrupt Relic (Void Implicit Mutation!)
    const corruptCost = 7;
    const corBtn = document.createElement('button');
    corBtn.className = 'craft-btn corrupt-btn';
    corBtn.textContent = selected.corrupted ? 'VOID-CORRUPTED' : `✦ CORRUPT RELIC (${corruptCost}❖)`;
    corBtn.title = 'Permanently locks crafting and grafts a wild build-defining Void Mutation onto this Relic!';
    corBtn.disabled = selected.corrupted || state.relicShards < corruptCost;
    corBtn.addEventListener('click', () => {
      AUDIO.init();
      if (selected.corrupted || state.relicShards < corruptCost) return;
      state.relicShards -= corruptCost;
      selected.corrupted = true;
      const pick = DATA.RELIC_CORRUPTIONS[randInt(0, DATA.RELIC_CORRUPTIONS.length - 1)];
      selected.corruptionId = pick.id;
      AUDIO.playUi('corrupt');
      saveState();
      refreshAllUI();
    });

    // Salvage Relic
    const salBtn = document.createElement('button');
    salBtn.className = 'craft-btn danger';
    salBtn.textContent = 'SALVAGE (+3❖)';
    salBtn.addEventListener('click', () => {
      AUDIO.init();
      state.equippedRelicIds = state.equippedRelicIds.filter((id) => id !== selected.id);
      state.relics = state.relics.filter((r) => r.id !== selected.id);
      state.relicShards += 3;
      selectedRelicId = state.relics.length > 0 ? state.relics[0].id : null;
      AUDIO.playUi('click');
      saveState();
      refreshAllUI();
    });

    actions.appendChild(eqBtn);
    actions.appendChild(refBtn);
    actions.appendChild(corBtn);
    actions.appendChild(salBtn);
    anvil.appendChild(actions);
  }

  // =========================================================================
  // GLOBAL UI REFRESH & EVENT WIRING
  // =========================================================================
  function refreshAllUI() {
    updateResourceTopBar();
    renderWorldSelector();
    renderShipBay();
    renderConstellation();
    renderRelicForge();

    const btnAuto = document.getElementById('btnAutoFire');
    btnAuto.textContent = `AUTO-FIRE: ${state.settings.autoFire ? 'ON' : 'OFF'}`;
    btnAuto.classList.toggle('active', state.settings.autoFire);

    const btnMute = document.getElementById('btnMute');
    btnMute.textContent = `SFX: ${state.settings.muted ? 'OFF' : 'ON'}`;
    AUDIO.setMuted(state.settings.muted);
  }

  function setupEvents() {
    window.addEventListener('resize', handleResize);

    // Canvas Mouse & Keyboard Controls
    canvas.addEventListener('mousemove', (ev) => {
      input.mx = ev.clientX;
      input.my = ev.clientY;
    });
    canvas.addEventListener('mousedown', (ev) => {
      AUDIO.init();
      if (mode !== 'dive') return;
      if (ev.button === 0) input.lmb = true;
      if (ev.button === 2) tryActivateGravityPulse();
    });
    window.addEventListener('mouseup', (ev) => {
      if (ev.button === 0) input.lmb = false;
    });
    canvas.addEventListener('contextmenu', (ev) => {
      if (mode === 'dive') ev.preventDefault();
    });

    window.addEventListener('keydown', (ev) => {
      if (ev.target && (ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'INPUT')) return;
      input.keys[ev.code] = true;

      if (ev.code === 'Space') {
        if (mode === 'dive') {
          ev.preventDefault();
          tryActivateGravityPulse();
        }
      } else if (ev.code === 'KeyF') {
        state.settings.autoFire = !state.settings.autoFire;
        saveState();
        refreshAllUI();
      } else if (ev.code === 'KeyM') {
        state.settings.muted = !state.settings.muted;
        saveState();
        refreshAllUI();
      } else if (ev.code === 'Escape' && mode === 'dive') {
        finishDive(false);
      }
    });
    window.addEventListener('keyup', (ev) => {
      input.keys[ev.code] = false;
    });

    // Top Bar Buttons
    document.getElementById('btnAutoFire').addEventListener('click', () => {
      AUDIO.init();
      state.settings.autoFire = !state.settings.autoFire;
      AUDIO.playUi('click');
      saveState();
      refreshAllUI();
    });

    document.getElementById('btnMute').addEventListener('click', () => {
      AUDIO.init();
      state.settings.muted = !state.settings.muted;
      saveState();
      refreshAllUI();
    });

    document.getElementById('btnExtractEarly').addEventListener('click', () => {
      if (mode === 'dive') finishDive(false);
    });

    // Launch Dive & Summary Dismiss
    document.getElementById('btnLaunchDive').addEventListener('click', () => startDive());
    document.getElementById('btnDismissSummary').addEventListener('click', () => {
      document.getElementById('diveSummaryBanner').classList.add('hidden');
    });

    // Hangar Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        AUDIO.init();
        AUDIO.playUi('click');
        const target = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
        if (target === 'constellation') {
          setTimeout(resizeConstellationCanvas, 20);
        } else if (target === 'ship') {
          renderShipBay();
        } else if (target === 'relics') {
          renderRelicForge();
        }
      });
    });

    // Relic Forge CTA
    document.getElementById('btnForgeRelic').addEventListener('click', forgeNewRelic);

    // Save / Export / Reset Modal
    const saveModal = document.getElementById('saveModal');
    const saveArea = document.getElementById('saveTextarea');
    const saveMsg = document.getElementById('saveStatusMsg');

    document.getElementById('btnSaveModal').addEventListener('click', () => {
      saveMsg.textContent = '';
      saveArea.value = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
      saveModal.classList.remove('hidden');
    });
    document.getElementById('btnCloseSaveModal').addEventListener('click', () => {
      saveModal.classList.add('hidden');
    });
    document.getElementById('btnExportSave').addEventListener('click', () => {
      const code = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
      saveArea.value = code;
      saveArea.select();
      try {
        navigator.clipboard.writeText(code);
        saveMsg.textContent = 'Save string copied to clipboard!';
      } catch (e) {
        saveMsg.textContent = 'Save string generated — copy from the box above.';
      }
    });
    document.getElementById('btnImportSave').addEventListener('click', () => {
      try {
        const decoded = decodeURIComponent(escape(atob(saveArea.value.trim())));
        const parsed = JSON.parse(decoded);
        if (!parsed || typeof parsed.ore !== 'number') throw new Error('Invalid');
        localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
        loadState();
        refreshAllUI();
        saveMsg.textContent = 'Save imported successfully!';
      } catch (e) {
        saveMsg.textContent = 'Invalid save code — please check and try again.';
      }
    });
    document.getElementById('btnResetSave').addEventListener('click', () => {
      if (!confirm('Reset ALL Voidcore Breaker progress? This cannot be undone.')) return;
      localStorage.removeItem(SAVE_KEY);
      state = createDefaultState();
      selectedRelicId = null;
      selectedGridPos = null;
      selectedInvIdx = null;
      saveState();
      rebuildNebulaBackdrop(0);
      dive.world = DATA.WORLDS[0];
      generatePlanetoid(dive.world);
      refreshAllUI();
      saveMsg.textContent = 'Progress reset to fresh Dreadnought.';
    });

    setupConstellationEvents();
  }

  // =========================================================================
  // ANIMATION LOOP & BOOTSTRAP
  // =========================================================================
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (mode === 'dive') {
      updateDive(dt);
    } else {
      // Gently rotate preview planetoid behind Orbital Hangar
      dive.planetAngle += dive.world.rotSpeed * 0.45 * dt;
      updateCellWorldPositions();
    }

    renderArena(now);
    requestAnimationFrame(loop);
  }

  function boot() {
    loadState();
    handleResize();
    dive.world = DATA.WORLDS[state.selectedWorld];
    rebuildNebulaBackdrop(state.selectedWorld);
    generatePlanetoid(dive.world);
    setupEvents();
    refreshAllUI();
    requestAnimationFrame(loop);
  }

  boot();
})();
