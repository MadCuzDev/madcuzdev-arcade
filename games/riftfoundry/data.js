(function () {
  'use strict';

  var BUILDINGS = {
    extractor: {
      id: 'extractor',
      name: 'Flux Extractor',
      key: '1',
      cost: 35,
      hp: 165,
      radius: 22,
      range: 270,
      linkRange: 340,
      color: '#36f1cd',
      coreColor: '#b9fff0',
      desc: 'Auto-mines nearby Flux Asteroids and pumps wireless Flux power into linked Foundries.'
    },
    hive: {
      id: 'hive',
      name: 'Slammer Hive',
      key: '2',
      cost: 55,
      hp: 195,
      radius: 24,
      range: 480,
      linkRange: 340,
      color: '#ff7b54',
      coreColor: '#ffd4c6',
      maxDrones: 3,
      spawnCd: 2.3,
      desc: 'Launches autonomous physics-ramming Slammer Drones that shatter asteroids and crush enemies.'
    },
    turret: {
      id: 'turret',
      name: 'Arc Turret',
      key: '3',
      cost: 45,
      hp: 175,
      radius: 21,
      range: 390,
      linkRange: 340,
      color: '#56b4ff',
      coreColor: '#d0edff',
      fireCd: 0.42,
      damage: 20,
      desc: 'Fires high-voltage plasma bolts. Scales fire rate and damage strongly when powered by Extractors.'
    },
    conduit: {
      id: 'conduit',
      name: 'Conduit Relay',
      key: '4',
      cost: 25,
      hp: 135,
      radius: 16,
      range: 250,
      linkRange: 440,
      color: '#c77dff',
      coreColor: '#f0d8ff',
      desc: 'Extends wireless network reach, boosts link overdrive, and ignites into Laser Tripwires.'
    }
  };

  var CHIPS = [
    // ===== COMMAND RIG (6) =====
    {
      id: 'split_shot',
      name: 'Split Barrel',
      channel: 'rig',
      short: 'Split',
      desc: 'Primary cannon fires +2 angled plasma bolts (+1 per extra stack) with tight fanned spread.',
      synergy: 'Synergizes with Railgun Bore & Voltaic Rounds for room-wide arcs.'
    },
    {
      id: 'railgun_pierce',
      name: 'Railgun Bore',
      channel: 'rig',
      short: 'Rail',
      desc: 'Primary shots become high-velocity rail slugs piercing +2 targets (+2/stack) with +28% damage.',
      synergy: 'Cuts straight through Phalanx formations and clusters of asteroids.'
    },
    {
      id: 'chain_lightning',
      name: 'Voltaic Rounds',
      channel: 'rig',
      short: 'Volt',
      desc: 'Primary weapon impacts arc chain lightning to 2 nearby hostiles (+2/stack) for 55% damage.',
      synergy: 'Multiply procs with Split Barrel and Cyclone Receiver.'
    },
    {
      id: 'volatile_shatter',
      name: 'Volatile Shatter',
      channel: 'rig',
      short: 'Shatter',
      desc: 'Enemies and asteroids you destroy detonate in a plasma shockwave dealing AoE damage & cracking nearby rocks.',
      synergy: 'Triggers chain explosions across dense Swarmer packs.'
    },
    {
      id: 'vampiric_hull',
      name: 'Siphon Matrix',
      channel: 'rig',
      short: 'Siphon',
      desc: 'Kills restore +5 Shield & +2.5 Hull (+3/+1.5 per stack) and permanently boost Max Shield by +20%.',
      synergy: 'Keeps you aggressive while pushing deep Overclock waves.'
    },
    {
      id: 'rapid_overclock',
      name: 'Cyclone Receiver',
      channel: 'rig',
      short: 'Cyclone',
      desc: '+32% Rig Fire Rate, +18% Projectile Velocity, and -15% Dash/Nova/Surge cooldowns per stack.',
      synergy: 'Amplifies every on-hit Rig chip exponentially.'
    },

    // ===== SWARM HIVES (5) =====
    {
      id: 'mitosis',
      name: 'Swarm Mitosis',
      channel: 'hive',
      short: 'Mitosis',
      desc: 'When a Slammer Drone kills an enemy or shatters an asteroid, it splits into 2 fast Mini-Slammers!',
      synergy: 'Turns every rock field into a cascading drone avalanche.'
    },
    {
      id: 'arc_detonation',
      name: 'Arc Detonation',
      channel: 'hive',
      short: 'ArcSlam',
      desc: 'Slammer impacts discharge chain lightning across nearby hostiles and shock-crack nearby asteroids.',
      synergy: 'Combines explosively with Swarm Mitosis and Siege Plating.'
    },
    {
      id: 'scrap_refund',
      name: 'Kinetic Salvage',
      channel: 'hive',
      short: 'Salvage',
      desc: 'Slammer impacts extract +3 instant Flux (+2/stack) and shake loose bonus Flux Crystals.',
      synergy: 'Self-funds rapid factory expansion mid-wave.'
    },
    {
      id: 'berserk_thrusters',
      name: 'Berserk Thrusters',
      channel: 'hive',
      short: 'Berserk',
      desc: '+35% Drone speed, +42% slam damage, and +1 max active Slammer per Hive.',
      synergy: 'Drastically increases swarm DPS against Rift Leviathans.'
    },
    {
      id: 'kinetic_armor',
      name: 'Siege Plating',
      channel: 'hive',
      short: 'Siege',
      desc: 'Slammers survive +1 extra ramming impact before expiring and deal 2x damage to Phalanx Shields & Bosses.',
      synergy: 'Doubles Arc Detonation & Kinetic Salvage triggers per drone.'
    },

    // ===== CONDUIT GRID (5) =====
    {
      id: 'laser_tripwire',
      name: 'Laser Tripwire',
      channel: 'grid',
      short: 'Tripwire',
      desc: 'Ignites every glowing Conduit link beam into a searing plasma tripwire that burns enemies crossing it!',
      synergy: 'Weave Conduit webs around Extractors to slice through Swarmers.'
    },
    {
      id: 'superconductor',
      name: 'Superconductor',
      channel: 'grid',
      short: 'SuperC',
      desc: '+50% fire rate, drone launch rate, and mining speed for all linked Foundries (+40%/stack).',
      synergy: 'Turn a single Extractor cluster into a hyper-charged factory core.'
    },
    {
      id: 'capacitor_pulse',
      name: 'Capacitor Pulse',
      channel: 'grid',
      short: 'CapZap',
      desc: 'Conduits and Extractors periodically unleash high-voltage arc zaps that damage and briefly stun nearby foes.',
      synergy: 'Protects your mining outposts from flanking Swarmers.'
    },
    {
      id: 'magnet_field',
      name: 'Graviton Harvester',
      channel: 'grid',
      short: 'Magnet',
      desc: '+180px crystal & shard pull radius around BOTH your Command Rig and every deployed Foundry.',
      synergy: 'Never miss Flux Crystals or Shards across the entire arena.'
    },
    {
      id: 'aegis_grid',
      name: 'Aegis Mesh',
      channel: 'grid',
      short: 'Aegis',
      desc: '+45% Max HP & shield regen for all Foundries, plus 25% damage reduction for your Rig near linked beams.',
      synergy: 'Makes your factory grid an unbreakable defensive fortress.'
    }
  ];

  // Orbital Constellation Skill Tree (18 nodes across Core, Pilot, Swarm, Foundry, Rift + 2 Keystones)
  var CONSTELLATION_NODES = [
    {
      id: 'core_anchor',
      name: 'Rift Anchor',
      branch: 'core',
      glyph: '✦',
      cost: 0,
      x: 500,
      y: 300,
      parents: [],
      desc: 'Orbital tether established. Grants access to the four Orbital Constellation branches.'
    },

    // PILOT BRANCH (Top-Left)
    {
      id: 'pilot_hull',
      name: 'Reinforced Chassis',
      branch: 'pilot',
      glyph: '◈',
      cost: 25,
      x: 375,
      y: 235,
      parents: ['core_anchor'],
      desc: '+35 Max Hull and +25 Max Shield on every deployment.'
    },
    {
      id: 'pilot_flux',
      name: 'Reserve Capacitor',
      branch: 'pilot',
      glyph: '◆',
      cost: 40,
      x: 245,
      y: 245,
      parents: ['pilot_hull'],
      desc: 'Begin every deployment with +55 bonus Flux so you can build an instant linked factory.'
    },
    {
      id: 'pilot_guns',
      name: 'Plasma Calibration',
      branch: 'pilot',
      glyph: '⚡',
      cost: 45,
      x: 345,
      y: 130,
      parents: ['pilot_hull'],
      desc: '+22% Command Rig primary damage and +12% Critical Hit Chance (2x crit damage).'
    },
    {
      id: 'pilot_dash',
      name: 'Phase Capacitors',
      branch: 'pilot',
      glyph: '»',
      cost: 60,
      x: 210,
      y: 135,
      parents: ['pilot_guns', 'pilot_flux'],
      desc: '-25% cooldown on Dash, Pulse Nova, and Overcharge Surge. Dash leaves an electric wake.'
    },

    // SWARM BRANCH (Top-Right)
    {
      id: 'swarm_speed',
      name: 'Vector Thrusters',
      branch: 'swarm',
      glyph: '➤',
      cost: 30,
      x: 625,
      y: 235,
      parents: ['core_anchor'],
      desc: '+25% Slammer Drone flight speed and +25% kinetic impact damage.'
    },
    {
      id: 'swarm_cap',
      name: 'Expanded Bays',
      branch: 'swarm',
      glyph: '⬢',
      cost: 50,
      x: 655,
      y: 130,
      parents: ['swarm_speed'],
      desc: '+1 Max active Slammer Drone per Hive and +20% faster launch speed.'
    },
    {
      id: 'swarm_crit',
      name: 'Razor Carapace',
      branch: 'swarm',
      glyph: '✸',
      cost: 65,
      x: 785,
      y: 175,
      parents: ['swarm_speed', 'swarm_cap'],
      desc: 'Slammer Drones gain 28% Critical Hit Chance for double impact damage & rock shatter.'
    },

    // KEYSTONE 1 (Top Apex)
    {
      id: 'keystone_carrier',
      name: 'Zero-Static Carrier',
      branch: 'keystone',
      keystone: true,
      glyph: '♛',
      cost: 115,
      x: 500,
      y: 78,
      parents: ['pilot_guns', 'swarm_cap'],
      desc: 'KEYSTONE: Your Command Rig gains an integrated onboard Slammer Hive (auto-launches Slammers!), +130% pickup radius, and +50% Rig fire rate.'
    },

    // FOUNDRY BRANCH (Bottom-Left)
    {
      id: 'foundry_cost',
      name: 'Nanoforge Efficiency',
      branch: 'foundry',
      glyph: '⬡',
      cost: 30,
      x: 375,
      y: 365,
      parents: ['core_anchor'],
      desc: '-15% Flux construction cost on all Micro-Foundries (Extractors, Hives, Turrets, Conduits).'
    },
    {
      id: 'foundry_hp',
      name: 'Hex-Plate Bastion',
      branch: 'foundry',
      glyph: '⛨',
      cost: 45,
      x: 245,
      y: 365,
      parents: ['foundry_cost'],
      desc: '+45% Max HP for all Foundries and steady automatic hull nanite repair.'
    },
    {
      id: 'foundry_range',
      name: 'Long-Wave Relays',
      branch: 'foundry',
      glyph: '◎',
      cost: 55,
      x: 345,
      y: 470,
      parents: ['foundry_cost'],
      desc: '+25% Wireless Link Range and +20% Turret & Extractor operating reach.'
    },
    {
      id: 'foundry_power',
      name: 'Arc Overvolt',
      branch: 'foundry',
      glyph: '☍',
      cost: 70,
      x: 210,
      y: 465,
      parents: ['foundry_hp', 'foundry_range'],
      desc: '+28% Arc Turret bolt damage and +30% Flux Extractor mining yield.'
    },

    // RIFT BRANCH (Bottom-Right)
    {
      id: 'rift_shards',
      name: 'Shard Resonance',
      branch: 'rift',
      glyph: '✧',
      cost: 35,
      x: 625,
      y: 365,
      parents: ['core_anchor'],
      desc: '+30% Rift Shards dropped from all enemies, bosses, and crystal asteroids.'
    },
    {
      id: 'rift_salvage',
      name: 'Emergency Tether',
      branch: 'rift',
      glyph: '⚓',
      cost: 50,
      x: 765,
      y: 365,
      parents: ['rift_shards'],
      desc: 'Salvage 65% of unbanked Rift Shards on Hull Breach (up from 40%).'
    },
    {
      id: 'rift_draft',
      name: 'Circuit Insight',
      branch: 'rift',
      glyph: '⟐',
      cost: 65,
      x: 655,
      y: 470,
      parents: ['rift_shards'],
      desc: 'Begin every deployment with 1 free Circuit Draft immediately ready to socket!'
    },
    {
      id: 'rift_reroll',
      name: 'Quantum Reroll',
      branch: 'rift',
      glyph: '↻',
      cost: 60,
      x: 785,
      y: 465,
      parents: ['rift_salvage', 'rift_draft'],
      desc: 'Your first Circuit Draft reroll each wave is FREE, and all Critical Hits deal +25% bonus damage.'
    },

    // KEYSTONE 2 (Bottom Apex)
    {
      id: 'keystone_overheated',
      name: 'Overheated Grid',
      branch: 'keystone',
      keystone: true,
      glyph: '☢',
      cost: 115,
      x: 500,
      y: 522,
      parents: ['foundry_range', 'rift_draft'],
      desc: 'KEYSTONE: All Conduit links permanently ignite with Laser Tripwire from Wave 1 (+60% burn DPS), and destroyed Foundries detonate in colossal Plasma Novas.'
    }
  ];

  var ENEMIES = {
    swarmer: {
      id: 'swarmer',
      name: 'Rift Swarmer',
      hp: 36,
      speed: 175,
      radius: 13,
      damage: 12,
      xp: 12,
      flux: 5,
      shardChance: 0.16,
      color: '#ff477e',
      accent: '#ff9ebb'
    },
    phalanx: {
      id: 'phalanx',
      name: 'Shielded Phalanx',
      hp: 125,
      shield: 85,
      speed: 96,
      radius: 21,
      damage: 18,
      xp: 28,
      flux: 11,
      shardChance: 0.45,
      color: '#ff924c',
      accent: '#ffe0b5'
    },
    artillery: {
      id: 'artillery',
      name: 'Siege Artillery',
      hp: 105,
      speed: 74,
      radius: 20,
      damage: 24,
      xp: 32,
      flux: 13,
      shardChance: 0.55,
      color: '#ff595e',
      accent: '#ffd166'
    },
    splitter: {
      id: 'splitter',
      name: 'Splitter Mine',
      hp: 78,
      speed: 118,
      radius: 18,
      damage: 20,
      xp: 24,
      flux: 9,
      shardChance: 0.4,
      color: '#d966ff',
      accent: '#f5d0ff'
    },
    mini_swarmer: {
      id: 'mini_swarmer',
      name: 'Volatile Shardling',
      hp: 20,
      speed: 225,
      radius: 9,
      damage: 9,
      xp: 5,
      flux: 2,
      shardChance: 0.08,
      color: '#f72585',
      accent: '#ffd6e8'
    },
    leviathan: {
      id: 'leviathan',
      name: 'RIFT LEVIATHAN',
      hp: 1850,
      speed: 62,
      radius: 66,
      damage: 30,
      xp: 180,
      flux: 80,
      shardChance: 1.0,
      color: '#ff2e63',
      accent: '#ffd166'
    }
  };

  function getWavePlan(wave) {
    var isBoss = wave >= 4 && wave % 2 === 0;
    var scale = 1 + (wave - 1) * 0.24;
    var list = [];

    if (wave === 1) {
      pushMany(list, 'swarmer', 11);
      pushMany(list, 'phalanx', 2);
    } else if (wave === 2) {
      pushMany(list, 'swarmer', 12);
      pushMany(list, 'phalanx', 4);
      pushMany(list, 'splitter', 3);
    } else if (wave === 3) {
      pushMany(list, 'swarmer', 14);
      pushMany(list, 'phalanx', 5);
      pushMany(list, 'artillery', 3);
      pushMany(list, 'splitter', 4);
    } else {
      var sw = 12 + wave * 3;
      var ph = 3 + Math.floor(wave * 1.1);
      var ar = 2 + Math.floor(wave * 0.75);
      var sp = 3 + Math.floor(wave * 0.8);
      pushMany(list, 'swarmer', Math.min(34, sw));
      pushMany(list, 'phalanx', Math.min(12, ph));
      pushMany(list, 'artillery', Math.min(9, ar));
      pushMany(list, 'splitter', Math.min(10, sp));
      if (isBoss) {
        list.push('leviathan');
      }
    }

    // Shuffle non-boss entries so spawns feel organic
    for (var i = list.length - 1; i > 0; i--) {
      if (list[i] === 'leviathan') continue;
      var j = Math.floor(Math.random() * (i + 1));
      if (list[j] === 'leviathan') continue;
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }

    return {
      wave: wave,
      isBoss: isBoss,
      hpScale: scale,
      dmgScale: 1 + (wave - 1) * 0.14,
      spawnInterval: Math.max(0.32, 1.08 - wave * 0.075),
      spawns: list
    };
  }

  function pushMany(arr, type, count) {
    for (var i = 0; i < count; i++) arr.push(type);
  }

  window.RiftData = {
    BUILDINGS: BUILDINGS,
    CHIPS: CHIPS,
    CONSTELLATION_NODES: CONSTELLATION_NODES,
    ENEMIES: ENEMIES,
    getWavePlan: getWavePlan
  };
})();
