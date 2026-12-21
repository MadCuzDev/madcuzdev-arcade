(function () {
  'use strict';

  const UNITS = [
    {
      id: 'scorplings',
      name: 'Scrap Scorplings',
      cost: 2,
      count: 5,
      role: 'Swarm',
      tags: ['Ground', 'Melee', 'Fast', 'Bridge Cap'],
      hp: 78,
      damage: 14,
      attackRate: 1.35,
      range: 24,
      speed: 108,
      radius: 10,
      isAir: false,
      hitsAir: false,
      hitsGround: true,
      isMelee: true,
      armored: false,
      aggroRange: 170,
      formation: 'swarm',
      summary: '5-unit clockwork insectoid pack. Rapidly claims bridges and overwhelms single-target foes.',
      color: '#52f0c8',
      accent: '#ffe066'
    },
    {
      id: 'vanguard',
      name: 'Aegis Vanguard',
      cost: 4,
      count: 2,
      role: 'Tank',
      tags: ['Ground', 'Armored', 'Frontal Shield'],
      hp: 360,
      damage: 26,
      attackRate: 0.9,
      range: 30,
      speed: 58,
      radius: 16,
      isAir: false,
      hitsAir: false,
      hitsGround: true,
      isMelee: true,
      armored: true,
      frontalShield: 0.55,
      aggroRange: 155,
      formation: 'line',
      summary: 'Twin armored tower-shield knights. Frontal energy bulwark blocks 55% of incoming ranged fire.',
      color: '#4fc3ff',
      accent: '#d8f6ff'
    },
    {
      id: 'snipers',
      name: 'Rail-Snipers',
      cost: 4,
      count: 2,
      role: 'Marksman',
      tags: ['Ground', 'Anti-Air', 'Piercing'],
      hp: 135,
      damage: 56,
      attackRate: 0.58,
      range: 295,
      speed: 68,
      radius: 12,
      isAir: false,
      hitsAir: true,
      hitsGround: true,
      isMelee: false,
      armored: false,
      pierceLength: 145,
      laserAimTime: 0.45,
      aggroRange: 310,
      formation: 'pair',
      summary: 'Long-range electromagnetic marksmen. Locks on with visible lasers and fires piercing rail slugs.',
      color: '#38e8ff',
      accent: '#a9fbff'
    },
    {
      id: 'mortar',
      name: 'Plasma Mortar',
      cost: 5,
      count: 1,
      role: 'Siege',
      tags: ['Ground', 'Armored', 'Huge AoE'],
      hp: 460,
      damage: 98,
      attackRate: 0.38,
      range: 315,
      minRange: 65,
      speed: 44,
      radius: 20,
      isAir: false,
      hitsAir: false,
      hitsGround: true,
      isMelee: false,
      armored: true,
      splashRadius: 72,
      projectileArc: true,
      aggroRange: 330,
      formation: 'single',
      summary: 'Heavy hex-legged artillery walker. Lobs arcing plasma shells that obliterate swarms and fortifications.',
      color: '#ff9f43',
      accent: '#ffec99'
    },
    {
      id: 'banelings',
      name: 'Volatile Banelings',
      cost: 3,
      count: 3,
      role: 'Demolisher',
      tags: ['Ground', 'Suicide AoE', 'Fast'],
      hp: 95,
      damage: 118,
      attackRate: 1.0,
      range: 26,
      speed: 114,
      radius: 12,
      isAir: false,
      hitsAir: false,
      hitsGround: true,
      isMelee: true,
      armored: false,
      isSuicide: true,
      splashRadius: 68,
      aggroRange: 195,
      formation: 'wedge',
      summary: 'Unstable alchemical rollers. Detonate on impact in massive acid-plasma explosions.',
      color: '#a3ff3b',
      accent: '#e2ff99'
    },
    {
      id: 'strider',
      name: 'Arc Strider',
      cost: 4,
      count: 1,
      role: 'Caster',
      tags: ['Ground', 'Anti-Air', 'Chain Lightning'],
      hp: 245,
      damage: 42,
      attackRate: 0.88,
      range: 205,
      speed: 68,
      radius: 15,
      isAir: false,
      hitsAir: true,
      hitsGround: true,
      isMelee: false,
      armored: false,
      chainTargets: 3,
      chainRange: 115,
      aggroRange: 230,
      formation: 'single',
      summary: 'Floating crystalline conduit. Unleashes arcing lightning bolts that jump across 3 ground or air targets.',
      color: '#79b8ff',
      accent: '#e3f2ff'
    },
    {
      id: 'valkyries',
      name: 'Sky-Valkyries',
      cost: 5,
      count: 2,
      role: 'Air Assault',
      tags: ['Flying', 'Anti-Air', 'Immune to Melee'],
      hp: 255,
      damage: 30,
      attackRate: 1.45,
      range: 168,
      speed: 92,
      radius: 15,
      isAir: true,
      hitsAir: true,
      hitsGround: true,
      isMelee: false,
      armored: false,
      aggroRange: 230,
      formation: 'pair',
      summary: 'Twin aerial interceptor gunships. Soar over chasms immune to ground melee while strafing both lanes.',
      color: '#67e8f9',
      accent: '#fef08a'
    },
    {
      id: 'drone',
      name: 'Repair Drone',
      cost: 3,
      count: 1,
      role: 'Support',
      tags: ['Flying', 'Healer', 'Sustains Frontline'],
      hp: 215,
      damage: 0,
      healPerSec: 46,
      attackRate: 1.0,
      range: 165,
      speed: 78,
      radius: 14,
      isAir: true,
      hitsAir: false,
      hitsGround: false,
      isSupport: true,
      isMelee: false,
      armored: false,
      aggroRange: 240,
      formation: 'single',
      summary: 'Hovering nanite medic. Projects a continuous restoration beam to the most injured nearby ally.',
      color: '#34d399',
      accent: '#fde68a'
    },
    {
      id: 'assassin',
      name: 'Chrono Assassin',
      cost: 4,
      count: 1,
      role: 'Flanker',
      tags: ['Ground', 'Blink Strike', 'Backline Killer'],
      hp: 245,
      damage: 62,
      attackRate: 1.38,
      range: 28,
      speed: 102,
      radius: 13,
      isAir: false,
      hitsAir: false,
      hitsGround: true,
      isMelee: true,
      armored: false,
      blinkBehind: true,
      blinkRange: 210,
      blinkCooldown: 5.5,
      aggroRange: 250,
      formation: 'single',
      summary: 'Phase-blade stalker. Teleports directly behind enemy tanks to execute mortars, snipers, and casters.',
      color: '#c084fc',
      accent: '#f5d0fe'
    },
    {
      id: 'colossus',
      name: 'Iron Colossus',
      cost: 7,
      count: 1,
      role: 'Titan',
      tags: ['Ground', 'Armored', 'Gatling + Slam'],
      hp: 1180,
      damage: 44,
      attackRate: 1.7,
      range: 155,
      speed: 42,
      radius: 25,
      isAir: false,
      hitsAir: true,
      hitsGround: true,
      isMelee: false,
      armored: true,
      slamCooldown: 4.0,
      slamDamage: 88,
      slamRadius: 96,
      aggroRange: 225,
      formation: 'single',
      summary: 'Towering arcane dreadnought. Fires twin rotary cannons at air & ground and triggers seismic ground slams.',
      color: '#f5a623',
      accent: '#fff3bf'
    }
  ];

  const UNIT_MAP = {};
  UNITS.forEach(function (u) { UNIT_MAP[u.id] = u; });

  const GEMS = [
    {
      id: 'mitosis',
      name: 'Mitosis Gem',
      short: 'MITOSIS',
      glyph: '◈',
      socketType: 'DEX',
      color: '#34d399',
      glow: 'rgba(52, 211, 153, 0.55)',
      desc: 'Squads & light units (HP ≤ 400) deploy +1 bonus unit. Heavy siege/titans split into 2 mini-constructs on death.'
    },
    {
      id: 'chain_arc',
      name: 'Chain Arc Gem',
      short: 'CHAIN',
      glyph: '⚡',
      socketType: 'INT',
      color: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.55)',
      desc: 'Attacks bounce arcane lightning to 2 nearby enemies for 45% damage. Repair Drone heals bounce to +1 ally.'
    },
    {
      id: 'volatile_core',
      name: 'Volatile Core Gem',
      short: 'VOLATILE',
      glyph: '✦',
      socketType: 'CHAOS',
      color: '#c084fc',
      glow: 'rgba(192, 132, 252, 0.55)',
      desc: 'Detonates on death in a violet shockwave dealing 75 + 22% Max HP AoE damage to nearby ground & air foes.'
    },
    {
      id: 'aegis_cap',
      name: 'Aegis Capacitor',
      short: 'AEGIS',
      glyph: '⬡',
      socketType: 'INT',
      color: '#22d3ee',
      glow: 'rgba(34, 211, 238, 0.55)',
      desc: 'Spawns with a regenerating energy shield equal to 35% of Max HP (recharges after 3.5s without taking hits).'
    },
    {
      id: 'vampiric',
      name: 'Vampiric Siphon',
      short: 'LEECH',
      glyph: '♦',
      socketType: 'STR',
      color: '#f43f5e',
      glow: 'rgba(244, 63, 94, 0.55)',
      desc: 'Restores health equal to 25% of all damage dealt. Repair Drone gains +30% bonus healing output instead.'
    },
    {
      id: 'overclock',
      name: 'Overclock Coil',
      short: 'HASTE',
      glyph: '»',
      socketType: 'DEX',
      color: '#fbbf24',
      glow: 'rgba(251, 191, 36, 0.55)',
      desc: 'Boosts attack speed (or heal rate) and movement speed by +35% with amber turbo discharges.'
    },
    {
      id: 'siege_breaker',
      name: 'Siege Breaker',
      short: 'BREAKER',
      glyph: '▲',
      socketType: 'STR',
      color: '#fb923c',
      glow: 'rgba(251, 146, 60, 0.55)',
      desc: 'Deals +60% bonus damage to Armored units, Energy Shields, Frontal Shields, and Master Citadels.'
    },
    {
      id: 'frost_payload',
      name: 'Frost Payload',
      short: 'FROST',
      glyph: '❄',
      socketType: 'INT',
      color: '#93c5fd',
      glow: 'rgba(147, 197, 253, 0.55)',
      desc: 'Hits chill targets for 2.6s, slowing movement and attack speed by 35% with crystalline ice bursts.'
    }
  ];

  const GEM_MAP = {};
  GEMS.forEach(function (g) { GEM_MAP[g.id] = g; });

  const PERKS = [
    {
      tier: 1,
      level: 2,
      xpNeeded: 100,
      name: 'Arcane Conduit',
      short: '+15% Mana & Tower ROF',
      desc: 'Permanent +15% Mana Regeneration and +20% Citadel defense cannon fire rate.'
    },
    {
      tier: 2,
      level: 4,
      xpNeeded: 260,
      name: 'Bridgewright Surge',
      short: 'Bridge Speed + Barrier',
      desc: 'Allied units crossing a friendly bridge gain +22% Move Speed and a 65 HP Arcane Barrier.'
    },
    {
      tier: 3,
      level: 6,
      xpNeeded: 460,
      name: 'Titan Overdrive',
      short: '+18% Stats & Faster Powers',
      desc: 'Newly deployed units gain +18% Max HP & +15% Damage. Commander Powers charge 35% faster.'
    }
  ];

  const COMMANDERS = [
    {
      id: 'swarm_matriarch',
      stage: 1,
      name: 'Vexa, Swarm Matriarch',
      title: 'Hive Fabricator',
      accent: '#84cc16',
      towerHp: 2200,
      manaMult: 0.94,
      aiStyle: 'swarm',
      deck: ['scorplings', 'banelings', 'scorplings', 'vanguard', 'drone', 'strider', 'snipers', 'banelings'],
      favored: ['scorplings', 'banelings', 'vanguard', 'drone'],
      enemyGems: {
        scorplings: ['overclock']
      },
      telemetry: 'Relentless dual-lane swarm pressure designed to seize both bridges early and flood your Citadel.',
      warning: 'Bring Plasma Mortar, Arc Strider, or Volatile Core / Chain Arc gems to wipe clustered packs.',
      autoCounter: ['mortar', 'strider', 'vanguard', 'valkyries', 'snipers', 'scorplings', 'drone', 'colossus']
    },
    {
      id: 'iron_bastion',
      stage: 2,
      name: 'Warden Kraus, Iron Bastion',
      title: 'Citadel Siege-Lord',
      accent: '#f59e0b',
      towerHp: 2600,
      manaMult: 1.0,
      aiStyle: 'siege',
      deck: ['vanguard', 'colossus', 'drone', 'mortar', 'snipers', 'vanguard', 'strider', 'scorplings'],
      favored: ['vanguard', 'colossus', 'drone', 'mortar'],
      enemyGems: {
        vanguard: ['aegis_cap'],
        colossus: ['vampiric']
      },
      telemetry: 'Armored phalanx anchored by Aegis Vanguards, Repair Drones, and a shielded Iron Colossus.',
      warning: 'Heavy Armor & Rear Artillery — slot Siege Breaker gems, Chrono Assassin, or Sky-Valkyries!',
      autoCounter: ['assassin', 'valkyries', 'snipers', 'colossus', 'strider', 'banelings', 'vanguard', 'drone']
    },
    {
      id: 'sky_armada',
      stage: 3,
      name: 'Admiral Lyra, Sky Armada',
      title: 'Aether Wing Commander',
      accent: '#38bdf8',
      towerHp: 2750,
      manaMult: 1.05,
      aiStyle: 'air',
      deck: ['valkyries', 'drone', 'snipers', 'strider', 'valkyries', 'vanguard', 'scorplings', 'assassin'],
      favored: ['valkyries', 'strider', 'drone', 'snipers'],
      enemyGems: {
        valkyries: ['overclock'],
        strider: ['frost_payload']
      },
      telemetry: 'Dominates the skies with twin Sky-Valkyrie wings backed by Repair Drones and Arc Striders.',
      warning: 'Heavy Air Superiority — ground-only armies will be shredded! Bring Rail-Snipers, Arc Strider, and Sky-Valkyries.',
      autoCounter: ['snipers', 'strider', 'valkyries', 'colossus', 'vanguard', 'scorplings', 'drone', 'assassin']
    },
    {
      id: 'phantom_syndicate',
      stage: 4,
      name: 'Nyx, Phantom Syndicate',
      title: 'Chrono-Blade Broker',
      accent: '#c084fc',
      towerHp: 2900,
      manaMult: 1.1,
      aiStyle: 'flank',
      deck: ['assassin', 'banelings', 'snipers', 'strider', 'assassin', 'scorplings', 'valkyries', 'mortar'],
      favored: ['assassin', 'banelings', 'snipers', 'strider'],
      enemyGems: {
        assassin: ['vampiric', 'overclock'],
        banelings: ['volatile_core']
      },
      telemetry: 'High-lethality ambush squadrons blinking past frontlines to assassinate artillery while Banelings clear lanes.',
      warning: 'Backline Assassination Threat — shield backliners with Aegis Capacitor, Frost Payload, or air cover!',
      autoCounter: ['valkyries', 'vanguard', 'strider', 'scorplings', 'snipers', 'colossus', 'drone', 'banelings']
    },
    {
      id: 'mirror_overlord',
      stage: 5,
      name: 'Archon Malakor, Mirror Overlord',
      title: 'Grandmaster of the Forge',
      accent: '#ef4444',
      towerHp: 3300,
      manaMult: 1.16,
      aiStyle: 'master',
      deck: ['colossus', 'valkyries', 'assassin', 'mortar', 'snipers', 'strider', 'vanguard', 'drone'],
      favored: ['colossus', 'valkyries', 'assassin', 'mortar'],
      enemyGems: {
        colossus: ['aegis_cap', 'siege_breaker'],
        valkyries: ['chain_arc'],
        assassin: ['frost_payload'],
        mortar: ['volatile_core']
      },
      telemetry: 'Adaptive Grandmaster deploying fully-socketed elite units across both lanes with ruthless bridge timing.',
      warning: 'All-Range Elite Threat — maintain dual-bridge XP, counter his Colossus & Valkyries, and chain Gravity Vortex + AoE!',
      autoCounter: ['colossus', 'valkyries', 'snipers', 'strider', 'vanguard', 'assassin', 'mortar', 'drone']
    }
  ];

  function buildEndlessCommander(wave) {
    const idx = (wave - 1) % COMMANDERS.length;
    const base = COMMANDERS[idx];
    const tier = wave - 5;
    const gemIds = GEMS.map(function (g) { return g.id; });
    const enemyGems = {};
    const deckSet = Array.from(new Set(base.deck));
    deckSet.forEach(function (uid, i) {
      const g1 = gemIds[(wave * 3 + i * 2) % gemIds.length];
      const g2 = gemIds[(wave * 5 + i * 3 + 1) % gemIds.length];
      enemyGems[uid] = tier >= 3 && g1 !== g2 ? [g1, g2] : [g1];
    });
    return {
      id: 'endless_' + wave,
      stage: wave,
      isEndless: true,
      name: 'Escalation Wave ' + wave + ' — ' + base.name.split(',')[0],
      title: 'Ascended ' + base.title,
      accent: '#ff4757',
      towerHp: Math.round(3300 + tier * 380),
      manaMult: Math.min(1.55, 1.16 + tier * 0.055),
      aiStyle: base.aiStyle,
      deck: base.deck.slice(),
      favored: base.favored.slice(),
      enemyGems: enemyGems,
      telemetry: 'Escalation Wave ' + wave + ': ' + base.telemetry + ' Enemy units carry forged Support Gems (+' + Math.round(tier * 6) + '% HP/DMG scaling).',
      warning: base.warning,
      unitScale: 1 + tier * 0.06,
      autoCounter: base.autoCounter.slice()
    };
  }

  const DEFAULT_DECK = [
    'scorplings',
    'vanguard',
    'snipers',
    'mortar',
    'strider',
    'valkyries',
    'drone',
    'colossus'
  ];

  window.IRON_DATA = {
    UNITS: UNITS,
    UNIT_MAP: UNIT_MAP,
    GEMS: GEMS,
    GEM_MAP: GEM_MAP,
    PERKS: PERKS,
    COMMANDERS: COMMANDERS,
    DEFAULT_DECK: DEFAULT_DECK,
    buildEndlessCommander: buildEndlessCommander
  };
})();
