/* =========================================================================
   VOIDCORE BREAKER — Game Data Definitions
   Worlds, Ship Modules, Adjacency Rules, Constellation Skill Web, Relics
   ========================================================================= */
(function (global) {
  'use strict';

  const WORLDS = [
    {
      id: 'cobalt',
      index: 0,
      name: 'Cobalt Asteroid',
      subtitle: 'Balanced Silicate Crust & Rich Ore Veins',
      radius: 6, // 127 hexes
      baseHp: 28,
      coreHp: 420,
      oreMult: 1.0,
      astralReward: 3,
      relicBonus: 4,
      rotSpeed: 0.11,
      sentinelRate: 16,
      unlockCost: 0,
      mechanicName: 'Rich Cobalt Veins',
      mechanicDesc: 'High density of glowing cobalt & emerald ore veins. Ideal proving ground for your Dreadnought.',
      colors: {
        bg1: '#070514',
        bg2: '#140b2e',
        nebulaA: 'rgba(88, 48, 210, 0.22)',
        nebulaB: 'rgba(20, 160, 220, 0.16)',
        crust: ['#24283b', '#2f354c', '#1c2030'],
        mantle: ['#1d3b5c', '#23527c', '#184e59'],
        magma: ['#7a3319', '#a8471c', '#d46b24'],
        ore: '#38e8ff',
        ore2: '#3cf2a6',
        core: '#7df9ff',
        coreGlow: '#3b82f6',
        crack: '#5ce1ff'
      }
    },
    {
      id: 'magma',
      index: 1,
      name: 'Magma Forge',
      subtitle: 'Volatile Pyroclastic Pockets & Chain Detonations',
      radius: 6,
      baseHp: 75,
      coreHp: 1150,
      oreMult: 2.3,
      astralReward: 6,
      relicBonus: 7,
      rotSpeed: 0.14,
      sentinelRate: 14,
      unlockCost: 0, // unlocked by shattering Cobalt Core
      mechanicName: 'Chain Magma Pockets',
      mechanicDesc: 'Volatile amber pockets erupt on shatter, dealing massive chain-detonation damage to neighboring strata.',
      colors: {
        bg1: '#110409',
        bg2: '#290c14',
        nebulaA: 'rgba(230, 75, 25, 0.22)',
        nebulaB: 'rgba(155, 30, 110, 0.18)',
        crust: ['#2c1c24', '#3d242c', '#21141a'],
        mantle: ['#59231f', '#783123', '#612826'],
        magma: ['#c94414', '#f26a1b', '#ff9b26'],
        ore: '#ffae33',
        ore2: '#ff5252',
        core: '#ffe066',
        coreGlow: '#ff5500',
        crack: '#ff8c2b'
      }
    },
    {
      id: 'cryo',
      index: 2,
      name: 'Cryo Prism',
      subtitle: 'Refractive Crystalline Strata & Beam Amplification',
      radius: 6,
      baseHp: 195,
      coreHp: 3100,
      oreMult: 5.2,
      astralReward: 11,
      relicBonus: 11,
      rotSpeed: 0.16,
      sentinelRate: 13,
      unlockCost: 0,
      mechanicName: 'Refractive Crystal Strata',
      mechanicDesc: 'Prism cells refract Mining Lasers & Arc Coils into 2 bonus high-energy ricochet beams!',
      colors: {
        bg1: '#040c18',
        bg2: '#091f36',
        nebulaA: 'rgba(56, 200, 255, 0.22)',
        nebulaB: 'rgba(140, 80, 255, 0.18)',
        crust: ['#1c304a', '#264263', '#15253b'],
        mantle: ['#23547a', '#2e7299', '#39639c'],
        magma: ['#5c3d99', '#8157cc', '#a97bff'],
        ore: '#80f5ff',
        ore2: '#d599ff',
        core: '#e6fcff',
        coreGlow: '#38bdf8',
        crack: '#a5f3fc'
      }
    },
    {
      id: 'dyson',
      index: 3,
      name: 'Dyson Relic',
      subtitle: 'Ancient Armored Alloy Shell & Active Defense Turrets',
      radius: 7, // 169 hexes
      baseHp: 480,
      coreHp: 8400,
      oreMult: 12.5,
      astralReward: 18,
      relicBonus: 16,
      rotSpeed: 0.12,
      sentinelRate: 12,
      unlockCost: 0,
      mechanicName: 'Alloy Plates & Defense Turrets',
      mechanicDesc: 'Armored outer plates hold massive bounties. Embedded Defense Turrets drop bonus Relic Shards when destroyed!',
      colors: {
        bg1: '#0b0905',
        bg2: '#1f180b',
        nebulaA: 'rgba(235, 175, 45, 0.19)',
        nebulaB: 'rgba(70, 180, 165, 0.16)',
        crust: ['#3b362b', '#4d4637', '#2b2720'],
        mantle: ['#63532c', '#7d6833', '#355c54'],
        magma: ['#a37d24', '#d4a635', '#f5cb42'],
        ore: '#ffd966',
        ore2: '#45f2c8',
        core: '#fff2a6',
        coreGlow: '#eab308',
        crack: '#fde047'
      }
    },
    {
      id: 'abyssal',
      index: 4,
      name: 'Abyssal Star',
      subtitle: 'Collapsed Void Matter & Singularity Jackpot',
      radius: 7,
      baseHp: 1350,
      coreHp: 24000,
      oreMult: 32.0,
      astralReward: 34,
      relicBonus: 26,
      rotSpeed: 0.19,
      sentinelRate: 10,
      unlockCost: 0,
      mechanicName: 'Dense Void Matter (x32 Loot)',
      mechanicDesc: 'Extreme density Void Matter with volatile singularities, double Sentinel relic drops, and colossal Astral rewards.',
      colors: {
        bg1: '#05020c',
        bg2: '#19062e',
        nebulaA: 'rgba(180, 40, 255, 0.25)',
        nebulaB: 'rgba(255, 40, 145, 0.18)',
        crust: ['#1c112e', '#291842', '#130b21'],
        mantle: ['#3d1666', '#561c8c', '#451459'],
        magma: ['#8f1d7e', '#c72699', '#ff47b6'],
        ore: '#f066ff',
        ore2: '#ff6b9d',
        core: '#ffffff',
        coreGlow: '#d946ef',
        crack: '#f472b6'
      }
    }
  ];

  // 8 Ship Modules + Reactor Core
  const MODULES = {
    reactor: {
      id: 'reactor',
      name: 'Void Reactor Core',
      category: 'core',
      color: '#ffd166',
      accent: '#fff3b0',
      icon: 'CORE',
      baseCost: 0,
      costScale: 1,
      desc: 'Heart of your Dreadnought. Provides +15% power to directly adjacent modules.',
      shortStat: 'Core +15% Adj',
      isWeapon: false,
      isBooster: true
    },
    laser: {
      id: 'laser',
      name: 'Mining Laser',
      category: 'weapon',
      color: '#38e8ff',
      accent: '#b8f6ff',
      icon: 'LSR',
      baseCost: 45,
      costScale: 1.48,
      baseDps: 24,
      range: 430,
      desc: 'Focused continuous thermal beam. Melts straight through strata toward the Core.',
      shortStat: '24 DPS Beam',
      isWeapon: true,
      isBooster: false
    },
    slammer: {
      id: 'slammer',
      name: 'Slammer Bay',
      category: 'weapon',
      color: '#3cf2a6',
      accent: '#c2ffe4',
      icon: 'SLM',
      baseCost: 75,
      costScale: 1.52,
      baseDps: 22,
      drones: 2,
      desc: 'Launches 2 autonomous Slammer Drones that orbit and high-speed ram planetoid cells.',
      shortStat: '2 Drones / Ram',
      isWeapon: true,
      isBooster: false
    },
    mortar: {
      id: 'mortar',
      name: 'Plasma Mortar',
      category: 'weapon',
      color: '#ff8c38',
      accent: '#ffd8b0',
      icon: 'MRT',
      baseCost: 110,
      costScale: 1.54,
      baseDmg: 48,
      fireInterval: 1.55,
      splashRadius: 68,
      desc: 'Fires heavy AoE plasma shells that crack entire clusters of hexagonal strata at once.',
      shortStat: '48 AoE Blast',
      isWeapon: true,
      isBooster: false
    },
    arc: {
      id: 'arc',
      name: 'Arc Coil',
      category: 'weapon',
      color: '#c084fc',
      accent: '#f0dbff',
      icon: 'ARC',
      baseCost: 135,
      costScale: 1.55,
      baseDmg: 26,
      fireInterval: 0.72,
      chains: 3,
      desc: 'Discharges chain lightning across exposed ore veins & prioritizes Core Sentinels.',
      shortStat: '26 DMG / 3 Chains',
      isWeapon: true,
      isBooster: false
    },
    vacuum: {
      id: 'vacuum',
      name: 'Gravity Vacuum',
      category: 'utility',
      color: '#f472b6',
      accent: '#fbcfe8',
      icon: 'VAC',
      baseCost: 90,
      costScale: 1.55,
      pullBonus: 95,
      mawBonus: 0.14,
      desc: 'Expands shard magnetic pull radius (+95px) and boosts Void Maw ore yield (+14%).',
      shortStat: '+95 Pull / +14% Ore',
      isWeapon: false,
      isBooster: false
    },
    capacitor: {
      id: 'capacitor',
      name: 'Power Capacitor',
      category: 'booster',
      color: '#fbbf24',
      accent: '#fef08a',
      icon: 'CAP',
      baseCost: 120,
      costScale: 1.58,
      dmgBonus: 0.45,
      sizeBonus: 0.22,
      desc: 'ADJACENCY BOOSTER: Grants +45% damage & +22% beam/blast size to orthogonally adjacent weapons.',
      shortStat: 'Adj +45% DMG',
      isWeapon: false,
      isBooster: true
    },
    thruster: {
      id: 'thruster',
      name: 'Overclock Thruster',
      category: 'booster',
      color: '#34d399',
      accent: '#a7f3d0',
      icon: 'OVC',
      baseCost: 130,
      costScale: 1.58,
      rateBonus: 0.35,
      desc: 'ADJACENCY BOOSTER: Grants +35% fire rate, beam tick rate, & drone ram speed to adjacent modules.',
      shortStat: 'Adj +35% Speed',
      isWeapon: false,
      isBooster: true
    },
    prism: {
      id: 'prism',
      name: 'Prism Splitter',
      category: 'booster',
      color: '#60a5fa',
      accent: '#dbeafe',
      icon: 'PRM',
      baseCost: 185,
      costScale: 1.62,
      forkBonus: 2,
      desc: 'ADJACENCY BOOSTER: Adjacent Lasers & Arcs fork into +2 extra beams! Mortars drop bomblets; Bays spawn +1 mini-slammer.',
      shortStat: 'Adj +2 Fork',
      isWeapon: false,
      isBooster: true
    }
  };

  const MODULE_ORDER = ['laser', 'slammer', 'mortar', 'arc', 'vacuum', 'capacitor', 'thruster', 'prism'];

  // 33 Constellation Skill Web Nodes (1 center + 4 branches x 8 nodes)
  // Coordinates are in virtual star-map space around (0, 0)
  const CONSTELLATION_NODES = [
    // CENTER ORIGIN
    {
      id: 'origin',
      name: 'Void Awakening',
      branch: 'origin',
      x: 0,
      y: 0,
      maxRank: 5,
      currency: 'ore',
      baseCost: 40,
      costMult: 2.1,
      requires: [],
      desc: (r) => `+${(r * 15)}% All Weapon Damage & +${(r * 10)}% Ore Harvested.`,
      statPerRank: '+15% All Damage & +10% Ore'
    },

    // ============ BRANCH 1: FRACTURE (North-West / Top-Left, Crimson-Amber) ============
    {
      id: 'frac_beam',
      name: 'Focused Plasma',
      branch: 'fracture',
      x: -115,
      y: -95,
      maxRank: 5,
      currency: 'ore',
      baseCost: 70,
      costMult: 2.0,
      requires: ['origin'],
      desc: (r) => `+${r * 22}% Mining Laser & Plasma Mortar damage.`,
      statPerRank: '+22% Laser & Mortar DMG'
    },
    {
      id: 'frac_crit',
      name: 'Faultline Resonance',
      branch: 'fracture',
      x: -230,
      y: -145,
      maxRank: 5,
      currency: 'ore',
      baseCost: 140,
      costMult: 2.1,
      requires: ['frac_beam'],
      desc: (r) => `+${r * 7}% Crit Shatter chance (deals 2.2x damage and sprays extra sparks).`,
      statPerRank: '+7% Crit Chance (2.2x)'
    },
    {
      id: 'frac_aoe',
      name: 'Seismic Shockwave',
      branch: 'fracture',
      x: -145,
      y: -215,
      maxRank: 4,
      currency: 'ore',
      baseCost: 190,
      costMult: 2.25,
      requires: ['frac_beam'],
      desc: (r) => `+${r * 18}% Mortar Blast & Gravity Pulse AoE radius.`,
      statPerRank: '+18% Blast & Pulse AoE'
    },
    {
      id: 'frac_chain',
      name: 'Tectonic Cascade',
      branch: 'fracture',
      x: -295,
      y: -265,
      maxRank: 4,
      currency: 'ore',
      baseCost: 420,
      costMult: 2.4,
      requires: ['frac_crit', 'frac_aoe'],
      desc: (r) => `Shattered cells have a ${r * 18}% chance to detonate neighboring cells for 55% max HP.`,
      statPerRank: '+18% Shatter Chain Blast'
    },
    {
      id: 'frac_pulse',
      name: 'Gravity Overdrive',
      branch: 'fracture',
      x: -60,
      y: -310,
      maxRank: 4,
      currency: 'ore',
      baseCost: 340,
      costMult: 2.2,
      requires: ['frac_aoe'],
      desc: (r) => `Gravity Fracture Pulse cools down ${r * 12}% faster & deals +${r * 45}% damage.`,
      statPerRank: '-12% Pulse CD & +45% Pulse DMG'
    },
    {
      id: 'frac_pierce',
      name: 'Mantle Piercer',
      branch: 'fracture',
      x: -385,
      y: -175,
      maxRank: 4,
      currency: 'ore',
      baseCost: 650,
      costMult: 2.5,
      requires: ['frac_crit'],
      desc: (r) => `Weapons deal +${r * 30}% bonus damage to damaged cells below 60% HP.`,
      statPerRank: '+30% Execute DMG (<60% HP)'
    },
    {
      id: 'frac_burn',
      name: 'Molten Afterburn',
      branch: 'fracture',
      x: -235,
      y: -380,
      maxRank: 3,
      currency: 'astral',
      baseCost: 4,
      costMult: 2.2,
      requires: ['frac_chain', 'frac_pulse'],
      desc: (r) => `All hits scorch strata, dealing +${r * 16}% extra thermal DPS over 2 seconds.`,
      statPerRank: '+16% Thermal DoT Burn'
    },
    {
      id: 'frac_supernova',
      name: 'Core Cataclysm',
      branch: 'fracture',
      x: -390,
      y: -375,
      maxRank: 3,
      currency: 'astral',
      baseCost: 8,
      costMult: 2.5,
      requires: ['frac_chain', 'frac_pierce'],
      desc: (r) => `+${r * 50}% damage to the Inner Singularity Core & +${r * 25}% Supernova loot shower!`,
      statPerRank: '+50% Core DMG & +25% Core Loot'
    },

    // ============ BRANCH 2: SWARM (North-East / Top-Right, Emerald-Teal) ============
    {
      id: 'swarm_speed',
      name: 'Kinetic Thrusters',
      branch: 'swarm',
      x: 115,
      y: -95,
      maxRank: 5,
      currency: 'ore',
      baseCost: 75,
      costMult: 2.0,
      requires: ['origin'],
      desc: (r) => `+${r * 16}% Slammer Drone speed & +${r * 20}% Slammer ram damage.`,
      statPerRank: '+16% Drone Speed & +20% DMG'
    },
    {
      id: 'swarm_count',
      name: 'Expanded Hangar Bays',
      branch: 'swarm',
      x: 235,
      y: -140,
      maxRank: 3,
      currency: 'ore',
      baseCost: 220,
      costMult: 2.7,
      requires: ['swarm_speed'],
      desc: (r) => `Every Slammer Bay launches +${r} additional autonomous Slammer Drone(s).`,
      statPerRank: '+1 Drone per Slammer Bay'
    },
    {
      id: 'swarm_arc',
      name: 'Voltaic Conduits',
      branch: 'swarm',
      x: 145,
      y: -215,
      maxRank: 4,
      currency: 'ore',
      baseCost: 170,
      costMult: 2.2,
      requires: ['swarm_speed'],
      desc: (r) => `Arc Coils jump to +${r} additional target(s) and deal +${r * 18}% damage.`,
      statPerRank: '+1 Arc Chain & +18% Arc DMG'
    },
    {
      id: 'swarm_mitosis',
      name: 'Kinetic Mitosis',
      branch: 'swarm',
      x: 310,
      y: -260,
      maxRank: 3,
      currency: 'ore',
      baseCost: 520,
      costMult: 2.6,
      requires: ['swarm_count', 'swarm_arc'],
      desc: (r) => `Slammer impacts have a ${r * 22}% chance to split off a temporary Mini-Slammer for 4s!`,
      statPerRank: '+22% Mitosis Split Chance'
    },
    {
      id: 'swarm_hunter',
      name: 'Sentinel Interceptor',
      branch: 'swarm',
      x: 70,
      y: -315,
      maxRank: 4,
      currency: 'ore',
      baseCost: 310,
      costMult: 2.2,
      requires: ['swarm_arc'],
      desc: (r) => `Slammers & Arcs deal +${r * 40}% damage to Core Sentinels & Turrets, extending dive time by +${r}s on kill.`,
      statPerRank: '+40% vs Sentinels & +1s Bonus Time'
    },
    {
      id: 'swarm_slam',
      name: 'Shockwave Rams',
      branch: 'swarm',
      x: 390,
      y: -165,
      maxRank: 4,
      currency: 'ore',
      baseCost: 620,
      costMult: 2.4,
      requires: ['swarm_count'],
      desc: (r) => `Slammer Drone impacts create a ${32 + r * 14}px kinetic splash hitting adjacent cells.`,
      statPerRank: '+14px Slammer Impact Splash'
    },
    {
      id: 'swarm_overcharge',
      name: 'Hive Overclock',
      branch: 'swarm',
      x: 240,
      y: -380,
      maxRank: 3,
      currency: 'astral',
      baseCost: 4,
      costMult: 2.2,
      requires: ['swarm_mitosis', 'swarm_hunter'],
      desc: (r) => `All Ship weapon fire rates and Slammer attack cadence increased by +${r * 14}%.`,
      statPerRank: '+14% Global Fire Rate'
    },
    {
      id: 'swarm_singularity',
      name: 'Swarm Singularity',
      branch: 'swarm',
      x: 395,
      y: -370,
      maxRank: 3,
      currency: 'astral',
      baseCost: 8,
      costMult: 2.5,
      requires: ['swarm_mitosis', 'swarm_slam'],
      desc: (r) => `Every ${Math.max(4, 10 - r * 2)}th Slammer impact unleashes a free chain lightning burst!`,
      statPerRank: 'Slammer Arc Lightning Burst'
    },

    // ============ BRANCH 3: VOID MAW (South-West / Bottom-Left, Violet-Magenta) ============
    {
      id: 'maw_yield',
      name: 'Accretion Hunger',
      branch: 'maw',
      x: -115,
      y: 95,
      maxRank: 5,
      currency: 'ore',
      baseCost: 65,
      costMult: 1.95,
      requires: ['origin'],
      desc: (r) => `+${r * 20}% Ore value from every crystal shard consumed by the Void Maw.`,
      statPerRank: '+20% Shard Ore Value'
    },
    {
      id: 'maw_duration',
      name: 'Temporal Anchor',
      branch: 'maw',
      x: -235,
      y: 135,
      maxRank: 5,
      currency: 'ore',
      baseCost: 120,
      costMult: 2.1,
      requires: ['maw_yield'],
      desc: (r) => `+${r * 6} seconds added to every Dive duration (base 50s).`,
      statPerRank: '+6s Dive Duration'
    },
    {
      id: 'maw_combo',
      name: 'Harmonic Resonance',
      branch: 'maw',
      x: -145,
      y: 215,
      maxRank: 5,
      currency: 'ore',
      baseCost: 165,
      costMult: 2.15,
      requires: ['maw_yield'],
      desc: (r) => `Void Maw combo climbs +${r * 25}% faster and raises max combo cap by +${r * 3.0}x!`,
      statPerRank: '+25% Combo Gain & +3.0x Cap'
    },
    {
      id: 'maw_pull',
      name: 'Graviton Well',
      branch: 'maw',
      x: -310,
      y: 255,
      maxRank: 4,
      currency: 'ore',
      baseCost: 340,
      costMult: 2.25,
      requires: ['maw_duration', 'maw_combo'],
      desc: (r) => `+${r * 65}px global shard pull range & shards spiral into the Void Maw +${r * 25}% faster.`,
      statPerRank: '+65px Pull & +25% Shard Speed'
    },
    {
      id: 'maw_relics',
      name: 'Relic Siphon',
      branch: 'maw',
      x: -65,
      y: 315,
      maxRank: 4,
      currency: 'ore',
      baseCost: 390,
      costMult: 2.35,
      requires: ['maw_combo'],
      desc: (r) => `+${r * 25}% Relic Shards from Sentinels, Turrets, & Core Shatters.`,
      statPerRank: '+25% Relic Shard Drops'
    },
    {
      id: 'maw_vortex',
      name: 'Micro-Singularities',
      branch: 'maw',
      x: -395,
      y: 165,
      maxRank: 3,
      currency: 'ore',
      baseCost: 580,
      costMult: 2.5,
      requires: ['maw_duration'],
      desc: (r) => `Ore Vein shatters have a ${r * 16}% chance to spawn a Black Hole Vortex that shreds nearby rock!`,
      statPerRank: '+16% Vortex Spawn on Ore Break'
    },
    {
      id: 'maw_astral',
      name: 'Astral Condenser',
      branch: 'maw',
      x: -235,
      y: 380,
      maxRank: 3,
      currency: 'astral',
      baseCost: 4,
      costMult: 2.3,
      requires: ['maw_pull', 'maw_relics'],
      desc: (r) => `+${r * 35}% Astral Cores earned when shattering a Planetoid Singularity Core.`,
      statPerRank: '+35% Astral Core Yield'
    },
    {
      id: 'maw_feast',
      name: 'Event Horizon Feast',
      branch: 'maw',
      x: -390,
      y: 375,
      maxRank: 3,
      currency: 'astral',
      baseCost: 8,
      costMult: 2.5,
      requires: ['maw_pull', 'maw_vortex'],
      desc: (r) => `Void Maw combo also grants +${r * 6}% Weapon Damage per 1.0x combo multiplier!`,
      statPerRank: '+6% DMG per 1x Maw Combo'
    },

    // ============ BRANCH 4: ENGINEERING (South-East / Bottom-Right, Cyan-Gold) ============
    {
      id: 'eng_hull1',
      name: 'Modular Bulkheads I',
      branch: 'engineering',
      x: 115,
      y: 95,
      maxRank: 1,
      currency: 'ore',
      baseCost: 160,
      costMult: 1,
      requires: ['origin'],
      desc: () => 'Unlocks 12 outer Dreadnought Blueprint slots (cardinal wings of the 7x7 hull grid)!',
      statPerRank: 'Unlock +12 Ship Grid Slots'
    },
    {
      id: 'eng_cap',
      name: 'Superconducting Bus',
      branch: 'engineering',
      x: 235,
      y: 140,
      maxRank: 4,
      currency: 'ore',
      baseCost: 220,
      costMult: 2.25,
      requires: ['eng_hull1'],
      desc: (r) => `Power Capacitor adjacency bonus increased by +${r * 15}% (base +45%).`,
      statPerRank: '+15% Capacitor Synergy'
    },
    {
      id: 'eng_ovc',
      name: 'Chrono-Capacitors',
      branch: 'engineering',
      x: 145,
      y: 215,
      maxRank: 4,
      currency: 'ore',
      baseCost: 230,
      costMult: 2.25,
      requires: ['eng_hull1'],
      desc: (r) => `Overclock Thruster adjacency speed bonus increased by +${r * 12}% (base +35%).`,
      statPerRank: '+12% Thruster Synergy'
    },
    {
      id: 'eng_hull2',
      name: 'Dreadnought Frame II',
      branch: 'engineering',
      x: 310,
      y: 260,
      maxRank: 1,
      currency: 'astral',
      baseCost: 5,
      costMult: 1,
      requires: ['eng_cap', 'eng_ovc'],
      desc: () => 'Unlocks the remaining 12 corner slots — full 7x7 (49-slot) Modular Dreadnought Grid!',
      statPerRank: 'Unlock Full 7x7 Hull Grid'
    },
    {
      id: 'eng_discount',
      name: 'Automated Foundry',
      branch: 'engineering',
      x: 70,
      y: 315,
      maxRank: 4,
      currency: 'ore',
      baseCost: 300,
      costMult: 2.15,
      requires: ['eng_ovc'],
      desc: (r) => `Ship Modules cost ${r * 10}% less Ore in the Ship Bay.`,
      statPerRank: '-10% Module Ore Cost'
    },
    {
      id: 'eng_prism',
      name: 'Hyper-Refraction',
      branch: 'engineering',
      x: 395,
      y: 165,
      maxRank: 3,
      currency: 'ore',
      baseCost: 620,
      costMult: 2.6,
      requires: ['eng_cap'],
      desc: (r) => `Prism Splitters grant +${r * 15}% extra damage to forked beams & +${r} extra Prism fork on rank 3!`,
      statPerRank: '+15% Fork DMG (Rank 3: +1 Fork)'
    },
    {
      id: 'eng_relic_slot',
      name: 'Fourth Relic Chamber',
      branch: 'engineering',
      x: 240,
      y: 380,
      maxRank: 1,
      currency: 'astral',
      baseCost: 7,
      costMult: 1,
      requires: ['eng_hull2', 'eng_discount'],
      desc: () => 'Unlocks a 4th equipped Relic Slot in your Relic Forge!',
      statPerRank: '+1 Equipped Relic Slot (4 Max)'
    },
    {
      id: 'eng_relic_amp',
      name: 'Void Resonance Matrix',
      branch: 'engineering',
      x: 395,
      y: 375,
      maxRank: 3,
      currency: 'astral',
      baseCost: 9,
      costMult: 2.4,
      requires: ['eng_hull2', 'eng_prism'],
      desc: (r) => `All equipped Relic affix stats are amplified by +${r * 22}%!`,
      statPerRank: '+22% Relic Affix Power'
    }
  ];

  const BRANCH_META = {
    origin: { name: 'Origin', color: '#ffd166', glow: 'rgba(255, 209, 102, 0.5)' },
    fracture: { name: 'Fracture', color: '#ff6b4a', glow: 'rgba(255, 107, 74, 0.5)' },
    swarm: { name: 'Swarm', color: '#3cf2a6', glow: 'rgba(60, 242, 166, 0.5)' },
    maw: { name: 'Void Maw', color: '#c084fc', glow: 'rgba(192, 132, 252, 0.5)' },
    engineering: { name: 'Engineering', color: '#38e8ff', glow: 'rgba(56, 232, 255, 0.5)' }
  };

  // Relic Affix Pool (Deterministic T1 -> T5 Upgradeable)
  const RELIC_AFFIXES = [
    {
      id: 'allDmg',
      label: 'All Weapon Damage',
      unit: '%',
      tiers: [10, 18, 28, 42, 62]
    },
    {
      id: 'fireRate',
      label: 'Weapon Fire & Drone Speed',
      unit: '%',
      tiers: [8, 14, 22, 32, 46]
    },
    {
      id: 'oreMult',
      label: 'Ore Harvest Yield',
      unit: '%',
      tiers: [12, 22, 35, 52, 75]
    },
    {
      id: 'critChance',
      label: 'Crit Shatter Chance',
      unit: '%',
      tiers: [5, 9, 14, 20, 28]
    },
    {
      id: 'aoeSize',
      label: 'Blast & Fracture AoE',
      unit: '%',
      tiers: [12, 20, 30, 44, 60]
    },
    {
      id: 'coreDmg',
      label: 'Singularity Core Damage',
      unit: '%',
      tiers: [18, 32, 48, 70, 100]
    },
    {
      id: 'diveTime',
      label: 'Bonus Dive Duration',
      unit: 's',
      tiers: [4, 7, 11, 16, 22]
    },
    {
      id: 'comboGain',
      label: 'Void Maw Combo Gain',
      unit: '%',
      tiers: [15, 28, 44, 65, 95]
    },
    {
      id: 'relicGain',
      label: 'Relic Shard Drop Rate',
      unit: '%',
      tiers: [15, 28, 42, 60, 85]
    },
    {
      id: 'adjBoost',
      label: 'Ship Adjacency Synergy',
      unit: '%',
      tiers: [10, 18, 28, 40, 58]
    },
    {
      id: 'pulseCd',
      label: 'Fracture Pulse Haste',
      unit: '%',
      tiers: [10, 18, 26, 36, 48]
    },
    {
      id: 'pullRange',
      label: 'Vacuum Pull Radius',
      unit: 'px',
      tiers: [40, 75, 115, 165, 230]
    }
  ];

  // Wild Void Corruption Implicits (Build-Defining!)
  const RELIC_CORRUPTIONS = [
    {
      id: 'violet_beams',
      name: 'Violet Annihilation',
      desc: '+100% Shatter AoE & All Mining Beams turn Deep Violet (+25% Beam DMG)'
    },
    {
      id: 'shard_slammer',
      name: 'Mitosis Singularity',
      desc: 'Every 10th Shard eaten by the Void Maw spawns a free Mini-Slammer Drone!'
    },
    {
      id: 'arc_overload',
      name: 'Stormbreaker Conduit',
      desc: 'Arc Coils chain +3 extra times and stun Core Sentinels on hit!'
    },
    {
      id: 'pulse_echo',
      name: 'Fracture Echo',
      desc: 'Gravity Fracture Pulse triggers a second 75% power Echo Shockwave 0.55s later!'
    },
    {
      id: 'chrono_feast',
      name: 'Chrono-Reaper',
      desc: 'Core Sentinel & Turret kills grant +5s Dive Time and +50% Relic Shards!'
    },
    {
      id: 'cluster_mortar',
      name: 'Cluster Annihilator',
      desc: 'Plasma Mortars burst into 3 homing mini-plasma bomblets on impact!'
    },
    {
      id: 'maw_floor',
      name: 'Hungering Horizon',
      desc: 'Void Maw combo builds 1.8x faster and never decays below x2.5!'
    },
    {
      id: 'core_breaker',
      name: 'Star-Cracker Protocol',
      desc: '+140% Damage to the Inner Singularity Core & exposed inner strata!'
    }
  ];

  const RELIC_PREFIXES = [
    'Obsidian', 'Astral', 'Chrono', 'Voidforged', 'Shattered',
    'Singularity', 'Aetherial', 'Molten', 'Prismatic', 'Abyssal', 'Gilded', 'Eclipse'
  ];
  const RELIC_NOUNS = [
    'Lens', 'Catalyst', 'Dynamo', 'Heart', 'Prism', 'Sigil',
    'Monolith', 'Crucible', 'Shard', 'Compass', 'Engine', 'Crown'
  ];
  const RELIC_GLYPHS = ['◈', '❖', '✦', '⬡', '✧', '❂', '✴', '⟐'];

  global.VOIDCORE_DATA = {
    WORLDS,
    MODULES,
    MODULE_ORDER,
    CONSTELLATION_NODES,
    BRANCH_META,
    RELIC_AFFIXES,
    RELIC_CORRUPTIONS,
    RELIC_PREFIXES,
    RELIC_NOUNS,
    RELIC_GLYPHS
  };
})(window);
