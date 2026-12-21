(function () {
  "use strict";

  const RARITY_ORDER = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];

  const RARITIES = {
    common:    { id: "common",    name: "Common",    color: "#94a3b8", mult: 1.0, scrap: 6 },
    uncommon:  { id: "uncommon",  name: "Uncommon",  color: "#34d399", mult: 1.45, scrap: 15 },
    rare:      { id: "rare",      name: "Rare",      color: "#38bdf8", mult: 2.15, scrap: 38 },
    epic:      { id: "epic",      name: "Epic",      color: "#c084fc", mult: 3.3, scrap: 95 },
    legendary: { id: "legendary", name: "Legendary", color: "#fbbf24", mult: 5.2, scrap: 260 },
    mythic:    { id: "mythic",    name: "Mythic",    color: "#fb7185", mult: 8.5, scrap: 750 }
  };

  const PET_TIERS = [
    { tier: 0, label: "Normal",      short: "",    mult: 1, cls: "tier-0" },
    { tier: 1, label: "★ Golden",    short: "★",   mult: 2, cls: "tier-1" },
    { tier: 2, label: "★★ Rainbow",  short: "★★",  mult: 4, cls: "tier-2" },
    { tier: 3, label: "★★★ Cosmic",  short: "★★★", mult: 8, cls: "tier-3" }
  ];

  // LAYER 1: 6 FLUX GENERATORS
  const GENERATORS = [
    { id: "spark",    name: "Flux Spark",        icon: "✦",  baseCost: 15,      costMult: 1.18, baseProd: 2.0,   desc: "Tiny resonant shard humming with raw Flux." },
    { id: "conduit",  name: "Arc Conduit",       icon: "⚡",  baseCost: 140,     costMult: 1.19, baseProd: 12,    desc: "Channels twin lightning coils into the Rune Core." },
    { id: "prism",    name: "Prism Array",       icon: "◈",  baseCost: 1400,    costMult: 1.20, baseProd: 75,    desc: "Refracts starlight into dense Flux beams." },
    { id: "turbine",  name: "Aether Turbine",    icon: "❂",  baseCost: 14000,   costMult: 1.21, baseProd: 480,   desc: "Spins celestial wind across runic rings." },
    { id: "spire",    name: "Quantum Spire",     icon: "▲",  baseCost: 160000,  costMult: 1.22, baseProd: 3200,  desc: "Harvests zero-point ripples from folded space." },
    { id: "reactor",  name: "Starlight Reactor", icon: "✺",  baseCost: 2200000, costMult: 1.24, baseProd: 24000, desc: "Ignites miniature suns beneath the Shrine." }
  ];

  // LAYER 1: 6 FLUX UPGRADES
  const FLUX_UPGRADES = [
    { id: "u_click",   name: "Resonant Tap",     icon: "👆", baseCost: 25,    costMult: 2.75, maxLevel: 30, desc: "Multiplies Crystal Core click & siphon power by ×1.45 per level.", statText: function (lvl) { return "Click ×" + Math.pow(1.45, lvl).toFixed(2); } },
    { id: "u_gen",     name: "Flux Overclock",   icon: "⚙️", baseCost: 220,   costMult: 3.3,  maxLevel: 25, desc: "Multiplies ALL Flux Generator output by ×1.35 per level.", statText: function (lvl) { return "Generators ×" + Math.pow(1.35, lvl).toFixed(2); } },
    { id: "u_crit",    name: "Critical Surge",   icon: "💥", baseCost: 450,   costMult: 3.5,  maxLevel: 10, desc: "+6% Crit Harvest chance (×3.0 burst) per level.", statText: function (lvl) { return (lvl * 6) + "% Crit (×3.0)"; } },
    { id: "u_rluck",   name: "Rune Sensitivity", icon: "🔮", baseCost: 800,   costMult: 3.8,  maxLevel: 20, desc: "+20% Rune Luck per level for rarer 1-in-N rolls.", statText: function (lvl) { return "+" + (lvl * 20) + "% Rune Luck"; } },
    { id: "u_lluck",   name: "Crate Magnet",     icon: "🧲", baseCost: 950,   costMult: 3.8,  maxLevel: 20, desc: "+18% Lootbox Luck per level for Epic/Legendary/Mythic gear.", statText: function (lvl) { return "+" + (lvl * 18) + "% Box Luck"; } },
    { id: "u_synergy", name: "Core Harmonics",   icon: "🎵", baseCost: 2400,  costMult: 4.6,  maxLevel: 15, desc: "+1.5% Flux Energy per total generator owned per level.", statText: function (lvl) { return "+" + (lvl * 1.5).toFixed(1) + "% per Generator"; } }
  ];

  // LAYER 2: 9 PRESTIGE UPGRADES (Currency: PP)
  const PRESTIGE_UPGRADES = [
    { id: "p_autoharvest", name: "Auto-Harvest Core",     icon: "🤖", baseCost: 1,   costMult: 2.8, maxLevel: 5,  desc: "Unlocks Auto-Harvest toggle! Automatically harvests the Core (3×/s + 1.5×/s per extra level).", statText: function (lvl) { return lvl ? (1.5 + lvl * 1.5).toFixed(1) + " harvests/s" : "Locked"; } },
    { id: "p_autobuy_l1",  name: "Layer 1 Auto-Buy",      icon: "⚡", baseCost: 3,   costMult: 1,   maxLevel: 1,  desc: "Unlocks toggleable Auto-Buy for all Layer 1 Generators & Flux Upgrades!", statText: function (lvl) { return lvl ? "UNLOCKED" : "Locked"; } },
    { id: "p_passive_pp",  name: "Prestige Siphon (%/s)", icon: "💧", baseCost: 4,   costMult: 2.6, maxLevel: 10, desc: "Passively generates +1.0% per second of your PENDING Prestige Points without resetting!", statText: function (lvl) { return "+" + (lvl * 1.0).toFixed(1) + "% pending PP/s"; } },
    { id: "p_mult",        name: "Prestige Surge",        icon: "✦",  baseCost: 5,   costMult: 2.9, maxLevel: 25, desc: "×1.45 Flux Energy & ×1.22 Prestige Points gain per level.", statText: function (lvl) { return "Flux ×" + Math.pow(1.45, lvl).toFixed(2) + ", PP ×" + Math.pow(1.22, lvl).toFixed(2); } },
    { id: "p_squad1",      name: "Pet Squad Slot IV",     icon: "🐱", baseCost: 14,  costMult: 1,   maxLevel: 1,  desc: "Expands your Active Pet Squad from 3 → 4 orbiting companions!", statText: function (lvl) { return lvl ? "+1 Active Pet Slot" : "3 → 4 Slots"; } },
    { id: "p_altar2",      name: "Arcane Obelisk + Auto-Roll", icon: "◈", baseCost: 22, costMult: 1, maxLevel: 1, desc: "Unlocks Rune Altar II (up to 1-in-20,000!) AND the Auto-Roll Runes toggle!", statText: function (lvl) { return lvl ? "Altar II + Auto-Roll" : "Locked"; } },
    { id: "p_socket1",     name: "Rune Resonance I",       icon: "💠", baseCost: 45,  costMult: 1,   maxLevel: 1,  desc: "Multiplies ALL active Rune bonuses by ×1.75 simultaneously!", statText: function (lvl) { return lvl ? "ALL Runes ×1.75" : "Locked"; } },
    { id: "p_autoloot",    name: "Auto-Lootbox Engine",   icon: "🎁", baseCost: 75,  costMult: 1,   maxLevel: 1,  desc: "Unlocks Auto-Open Lootboxes toggle & boosts Neon Vault drops (+25% Box Luck).", statText: function (lvl) { return lvl ? "UNLOCKED (+25% Luck)" : "Locked"; } },
    { id: "p_turbo",       name: "Altar & Box Turbo",     icon: "⏩", baseCost: 90,  costMult: 2.9, maxLevel: 10, desc: "+30% Auto-Roll/Auto-Unbox speed & +30% Rune Luck per level.", statText: function (lvl) { return "+" + (lvl * 30) + "% Speed, +" + (lvl * 30) + "% Luck"; } }
  ];

  // LAYER 3: 8 ASCENSION UPGRADES (Currency: AC)
  const ASCENSION_UPGRADES = [
    { id: "a_autobuy_l2",  name: "Prestige Auto-Buy",      icon: "🤖", baseCost: 1,   costMult: 1,   maxLevel: 1,  desc: "Unlocks toggleable Auto-Buy for all Layer 2 Prestige Upgrades!", statText: function (lvl) { return lvl ? "UNLOCKED" : "Locked"; } },
    { id: "a_autoprestige",name: "Auto-Prestige Engine",   icon: "🔄", baseCost: 3,   costMult: 1,   maxLevel: 1,  desc: "Unlocks Auto-Prestige toggle to harvest Prestige cycles automatically.", statText: function (lvl) { return lvl ? "UNLOCKED" : "Locked"; } },
    { id: "a_passive_ac",  name: "Ascension Flow (%/s)",   icon: "💧", baseCost: 4,   costMult: 2.7, maxLevel: 10, desc: "Passively generates +0.8% per second of your PENDING Ascension Crystals!", statText: function (lvl) { return "+" + (lvl * 0.8).toFixed(1) + "% pending AC/s"; } },
    { id: "a_bulk",        name: "Bulk x25 & Luck Mastery",icon: "✨", baseCost: 8,   costMult: 3.1, maxLevel: 10, desc: "Unlocks x25 Bulk Roll/Unbox at Lv.1, plus +55% Rune Luck & +45% Box Luck per level!", statText: function (lvl) { return lvl ? "x25 Ready | +" + (lvl * 55) + "% Luck" : "Locked"; } },
    { id: "a_keep",        name: "Eternal Automation",     icon: "🛡️", baseCost: 14,  costMult: 1,   maxLevel: 1,  desc: "Start every Ascension keeping Layer 1/2 automation unlocks & +25 starter PP!", statText: function (lvl) { return lvl ? "ACTIVE" : "Locked"; } },
    { id: "a_squad2",      name: "Pet Squad Slot V",       icon: "🐾", baseCost: 26,  costMult: 1,   maxLevel: 1,  desc: "Expands your Active Pet Squad from 4 → 5 orbiting companions!", statText: function (lvl) { return lvl ? "+1 Active Pet Slot" : "4 → 5 Slots"; } },
    { id: "a_altar3",      name: "Singularity Altar III",  icon: "🌟", baseCost: 55,  costMult: 1,   maxLevel: 1,  desc: "Unlocks Rune Altar III (up to 1-in-2.5M Omega Cat-Core!) & ×1.8 Ascension gain.", statText: function (lvl) { return lvl ? "Altar III + ×1.8 AC" : "Locked"; } },
    { id: "a_socket2",     name: "Rune Resonance II",      icon: "👑", baseCost: 110, costMult: 1,   maxLevel: 1,  desc: "Multiplies ALL active Rune bonuses by another ×2.5 simultaneously!", statText: function (lvl) { return lvl ? "ALL Runes ×2.5" : "Locked"; } }
  ];

  // LAYER 4: 6 VOID UPGRADES (Currency: VE)
  const VOID_UPGRADES = [
    { id: "v_autobuy_l3",  name: "Ascension Auto-Buy",     icon: "🤖", baseCost: 1,   costMult: 1,   maxLevel: 1,  desc: "Unlocks toggleable Auto-Buy for all Layer 3 Ascension Upgrades!", statText: function (lvl) { return lvl ? "UNLOCKED" : "Locked"; } },
    { id: "v_autoascend",  name: "Auto-Ascend Engine",     icon: "🌀", baseCost: 3,   costMult: 1,   maxLevel: 1,  desc: "Unlocks Auto-Ascend toggle to cycle Ascension automatically.", statText: function (lvl) { return lvl ? "UNLOCKED" : "Locked"; } },
    { id: "v_passive_ve",  name: "Void Convergence (%/s)", icon: "💧", baseCost: 4,   costMult: 2.8, maxLevel: 10, desc: "Passively generates +0.6% per second of your PENDING Void Essence!", statText: function (lvl) { return "+" + (lvl * 0.6).toFixed(1) + "% pending VE/s"; } },
    { id: "v_squad3",      name: "Pet Squad Slot VI",      icon: "🐈", baseCost: 10,  costMult: 1,   maxLevel: 1,  desc: "Expands your Active Pet Squad to the full 6 orbiting companions!", statText: function (lvl) { return lvl ? "6 Active Pet Slots" : "5 → 6 Slots"; } },
    { id: "v_reliquary",   name: "Singularity Attunement", icon: "💎", baseCost: 18,  costMult: 3.0, maxLevel: 10, desc: "+120% Rune Luck & +100% Lootbox Luck per level for Mythic drops!", statText: function (lvl) { return "+" + (lvl * 120) + "% Rune, +" + (lvl * 100) + "% Box"; } },
    { id: "v_collapse",    name: "Exponential Core Collapse", icon: "🌌", baseCost: 35, costMult: 3.4, maxLevel: 25, desc: "×2.2 ALL Currencies (Flux, PP, AC, VE) & +0.5% ALL pending %/s per level!", statText: function (lvl) { return "×" + Math.pow(2.2, lvl).toFixed(1) + " ALL, +" + (lvl * 0.5).toFixed(1) + "% ALL/s"; } }
  ];

  // 9 PETS (INCLUDING 3 ADORABLE KITTENS!)
  const PETS = [
    {
      id: "stardust_kitten", name: "Stardust Kitten", species: "kitten", rarity: "common",
      colors: { primary: "#c4b5fd", secondary: "#f9a8d4", accent: "#38bdf8", eye: "#fde047" },
      desc: "Purring cosmic kitten that boosts Flux Energy & Click Power!",
      bonuses: { energyMult: 0.65, clickMult: 0.85 }
    },
    {
      id: "ember_fox", name: "Ember Fox", species: "fox", rarity: "uncommon",
      colors: { primary: "#fb923c", secondary: "#fef08a", accent: "#ef4444", eye: "#fef9c3" },
      desc: "Blazing flame-tailed fox boosting Flux Energy & Crit Harvest!",
      bonuses: { energyMult: 1.15, critChance: 0.08 }
    },
    {
      id: "clockwork_corgi", name: "Clockwork Corgi", species: "corgi", rarity: "rare",
      colors: { primary: "#fbbf24", secondary: "#fef3c7", accent: "#2dd4bf", eye: "#0f172a" },
      desc: "Brass-geared pup accelerating % per second passive rates & Prestige!",
      bonuses: { passivePctAdd: 1.5, ppMult: 0.75 }
    },
    {
      id: "crystal_owl", name: "Crystal Owl", species: "owl", rarity: "rare",
      colors: { primary: "#38bdf8", secondary: "#bae6fd", accent: "#818cf8", eye: "#fde047" },
      desc: "Sapphire-winged sage boosting Prestige Points & Ascension Crystals!",
      bonuses: { ppMult: 0.95, acMult: 0.65 }
    },
    {
      id: "cyber_kitten", name: "Neon Cyber-Kitten", species: "kitten", rarity: "epic",
      colors: { primary: "#22d3ee", secondary: "#e879f9", accent: "#f43f5e", eye: "#5eead4" },
      desc: "Holo-visor cyber kitten supercharging % per second & Auto-Buy speed!",
      bonuses: { passivePctAdd: 3.0, autoSpeed: 0.5, energyMult: 1.6 }
    },
    {
      id: "quantum_axolotl", name: "Quantum Axolotl", species: "axolotl", rarity: "epic",
      colors: { primary: "#f472b6", secondary: "#fbcfe8", accent: "#c084fc", eye: "#1e1b4b" },
      desc: "Smiling pink quantum friend boosting Lootbox Rarity Luck & Gear Stats!",
      bonuses: { lootLuck: 0.85, gearBoost: 0.35 }
    },
    {
      id: "plasma_dragon", name: "Plasma Dragon", species: "dragon", rarity: "legendary",
      colors: { primary: "#a855f7", secondary: "#f472b6", accent: "#38bdf8", eye: "#fde047" },
      desc: "Ion-winged wyrm magnifying Rune Luck & Ascension Crystal gain!",
      bonuses: { runeLuck: 1.6, acMult: 1.4, energyMult: 2.8 }
    },
    {
      id: "void_kitten", name: "Celestial Void-Kitten", species: "kitten", rarity: "mythic",
      colors: { primary: "#312e81", secondary: "#fcd34d", accent: "#fb7185", eye: "#fef08a" },
      desc: "Mythic star-crowned kitten giving HUGE Energy, Prestige & Rune Luck!",
      bonuses: { energyMult: 6.0, ppMult: 3.5, runeLuck: 3.2, passivePctAdd: 2.5 }
    },
    {
      id: "astral_phoenix", name: "Astral Phoenix", species: "phoenix", rarity: "mythic",
      colors: { primary: "#f59e0b", secondary: "#fb7185", accent: "#38bdf8", eye: "#ffffff" },
      desc: "Immortal prism firebird amplifying ALL Layers & Void Essence!",
      bonuses: { allMult: 3.5, veMult: 2.2, passivePctAdd: 3.5 }
    }
  ];

  const PET_EGGS = [
    {
      id: "starlight_egg", name: "Starlight Egg", icon: "🥚",
      currency: "energy", firstCost: 25, cost: 500,
      desc: "First hatch guarantees an adorable Stardust Kitten!",
      pool: [
        { id: "stardust_kitten", weight: 46 },
        { id: "ember_fox",       weight: 28 },
        { id: "clockwork_corgi", weight: 15 },
        { id: "crystal_owl",     weight: 8 },
        { id: "cyber_kitten",    weight: 3 }
      ]
    },
    {
      id: "arcane_egg", name: "Arcane Egg", icon: "🔮",
      currency: "pp", cost: 45,
      desc: "High odds for Neon Cyber-Kitten, Quantum Axolotl & Plasma Dragon!",
      pool: [
        { id: "clockwork_corgi", weight: 22 },
        { id: "crystal_owl",     weight: 24 },
        { id: "cyber_kitten",    weight: 26 },
        { id: "quantum_axolotl", weight: 20 },
        { id: "plasma_dragon",   weight: 6.5 },
        { id: "void_kitten",     weight: 1.5 }
      ]
    },
    {
      id: "celestial_egg", name: "Celestial Egg", icon: "🌟",
      currency: "ac", cost: 35,
      desc: "Mythic hatchery for Celestial Void-Kitten & Astral Phoenix!",
      pool: [
        { id: "cyber_kitten",    weight: 18 },
        { id: "quantum_axolotl", weight: 20 },
        { id: "plasma_dragon",   weight: 30 },
        { id: "void_kitten",     weight: 18 },
        { id: "astral_phoenix",  weight: 14 }
      ]
    }
  ];

  // 4 TIERS OF LOOTBOXES & 3 EQUIPMENT SLOTS
  const GEAR_SLOTS = {
    collar: { id: "collar", name: "Collar / Charm", short: "Collar", icon: "🔔" },
    claws:  { id: "claws",  name: "Claws / Weapon", short: "Claws",  icon: "⚔️" },
    aura:   { id: "aura",   name: "Aura / Halo",    short: "Aura",   icon: "✨" }
  };

  const GEAR_TEMPLATES = {
    collar: {
      common:    ["Starlight Bell", "Flux Ribbon"],
      uncommon:  ["Emerald Collar", "Chrono Tag"],
      rare:      ["Sapphire Charm", "Pulse Pendant"],
      epic:      ["Nebula Locket", "Cyber Choker"],
      legendary: ["Solaris Collar", "Aether Medallion"],
      mythic:    ["Singularity Bell", "Crown of Whiskers"]
    },
    claws: {
      common:    ["Prism Claws", "Spark Mittens"],
      uncommon:  ["Viper Talons", "Arc Bracers"],
      rare:      ["Cyber Gauntlets", "Frost Fangs"],
      epic:      ["Plasma Talons", "Rift Blades"],
      legendary: ["Starfire Claws", "Hyperion Scepter"],
      mythic:    ["Voidripper Claws", "Omega Cat-Blade"]
    },
    aura: {
      common:    ["Glimmer Halo", "Mist Ring"],
      uncommon:  ["Verdant Ring", "Pulse Veil"],
      rare:      ["Nebula Halo", "Comet Orbit"],
      epic:      ["Crown of Luck", "Quantum Wings"],
      legendary: ["Solar Halo", "Astral Wings"],
      mythic:    ["Cosmic Singularity Aura", "Transcendent Halo"]
    }
  };

  const LOOTBOXES = [
    {
      id: "bronze_crate", name: "Bronze Crate", icon: "📦",
      currency: "energy", cost: 200, color: "#fb923c",
      desc: "Affordable starter crate packed with Collars, Claws & Auras.",
      weights: { common: 54, uncommon: 30, rare: 12.5, epic: 3.0, legendary: 0.45, mythic: 0.05 }
    },
    {
      id: "neon_vault", name: "Neon Vault", icon: "🧰",
      currency: "pp", cost: 40, color: "#38bdf8",
      desc: "Prestige-powered vault rich in Rare, Epic & Legendary gear.",
      weights: { common: 0, uncommon: 34, rare: 38, epic: 21, legendary: 6.2, mythic: 0.8 }
    },
    {
      id: "astral_chest", name: "Astral Chest", icon: "👑",
      currency: "ac", cost: 30, color: "#c084fc",
      desc: "Ascended chest overflowing with Epic, Legendary & Mythic relics.",
      weights: { common: 0, uncommon: 0, rare: 26, epic: 42, legendary: 25, mythic: 7 }
    },
    {
      id: "singularity_reliquary", name: "Singularity Reliquary", icon: "🌌",
      currency: "ve", cost: 15, color: "#fb7185",
      desc: "Void-forged reliquary guaranteeing Epic+ with huge Mythic odds!",
      weights: { common: 0, uncommon: 0, rare: 0, epic: 20, legendary: 48, mythic: 32 }
    }
  ];

  // 3 RUNE ALTARS & 18 AUTHENTIC 1-IN-N ROBLOX RUNES
  const RUNE_ALTARS = [
    {
      id: "basic", name: "Basic Pedestal", short: "Altar I",
      currency: "energy", cost: 240, color: "#38bdf8",
      unlockDesc: "Available immediately",
      runes: ["spark_rune", "prism_rune", "chrono_rune", "whisker_rune", "aether_rune", "nova_rune"]
    },
    {
      id: "arcane", name: "Arcane Obelisk", short: "Altar II",
      currency: "pp", cost: 45, color: "#c084fc",
      unlockUpgrade: "p_altar2", unlockDesc: "Unlock via Prestige Upgrade",
      runes: ["eclipse_rune", "quantum_rune", "nebula_rune", "cyberpaw_rune", "astral_rune", "chronos_rune"]
    },
    {
      id: "singularity", name: "Singularity Altar", short: "Altar III",
      currency: "ac", cost: 35, color: "#fbbf24",
      unlockUpgrade: "a_altar3", unlockDesc: "Unlock via Ascension Upgrade",
      runes: ["voidshard_rune", "rift_rune", "sigil_rune", "hyperion_rune", "infinity_rune", "omega_cat_rune"]
    }
  ];

  const RUNES = [
    // Altar I (6 Runes)
    { id: "spark_rune",     altar: "basic",       name: "Spark Rune",         odds: 2,       rarity: "common",    glyph: "✦",  bonuses: { energyMult: 0.25 } },
    { id: "prism_rune",     altar: "basic",       name: "Prism Rune",         odds: 5,       rarity: "common",    glyph: "◈",  bonuses: { clickMult: 0.45, energyMult: 0.15 } },
    { id: "chrono_rune",    altar: "basic",       name: "Chrono Rune",        odds: 12,      rarity: "uncommon",  glyph: "◷",  bonuses: { energyMult: 0.35, passivePP: 0.25 } },
    { id: "whisker_rune",   altar: "basic",       name: "Whisker Rune",       odds: 35,      rarity: "rare",      glyph: "🐾", bonuses: { energyMult: 0.6, clickMult: 0.6, lootLuck: 0.15 } },
    { id: "aether_rune",    altar: "basic",       name: "Aether Rune",        odds: 100,     rarity: "epic",      glyph: "✧",  bonuses: { ppMult: 0.75, passivePP: 0.55 } },
    { id: "nova_rune",      altar: "basic",       name: "Nova Rune",          odds: 350,     rarity: "legendary", glyph: "✺",  bonuses: { energyMult: 1.4, runeLuck: 0.35 } },

    // Altar II (6 Runes)
    { id: "eclipse_rune",   altar: "arcane",      name: "Eclipse Rune",       odds: 8,       rarity: "uncommon",  glyph: "◐",  bonuses: { ppMult: 0.55 } },
    { id: "quantum_rune",   altar: "arcane",      name: "Quantum Rune",       odds: 25,      rarity: "rare",      glyph: "⚛",  bonuses: { passivePP: 0.9, energyMult: 0.65 } },
    { id: "nebula_rune",    altar: "arcane",      name: "Nebula Rune",        odds: 120,     rarity: "epic",      glyph: "☁",  bonuses: { acMult: 0.85, lootLuck: 0.55 } },
    { id: "cyberpaw_rune",  altar: "arcane",      name: "Cyber-Paw Rune",     odds: 1200,    rarity: "epic",      glyph: "🐱", bonuses: { energyMult: 1.8, ppMult: 1.2, passivePP: 1.2 } },
    { id: "astral_rune",    altar: "arcane",      name: "Astral Rune",        odds: 5000,    rarity: "legendary", glyph: "✴",  bonuses: { ppMult: 2.6, passiveAC: 0.75, runeLuck: 0.75 } },
    { id: "chronos_rune",   altar: "arcane",      name: "Chronos Crown",      odds: 20000,   rarity: "mythic",    glyph: "♛",  bonuses: { allMult: 3.5, runeLuck: 1.4, passivePP: 2.0 } },

    // Altar III (6 Runes)
    { id: "voidshard_rune", altar: "singularity", name: "Void Shard Rune",    odds: 10,      rarity: "rare",      glyph: "◆",  bonuses: { acMult: 0.95 } },
    { id: "rift_rune",      altar: "singularity", name: "Rift Weaver Rune",   odds: 45,      rarity: "epic",      glyph: "⌘",  bonuses: { passiveAC: 1.3, ppMult: 1.4 } },
    { id: "sigil_rune",     altar: "singularity", name: "Singularity Sigil",  odds: 400,     rarity: "legendary", glyph: "❖",  bonuses: { veMult: 1.8, lootLuck: 1.3 } },
    { id: "hyperion_rune",  altar: "singularity", name: "Hyperion Core",      odds: 100000,  rarity: "mythic",    glyph: "☀",  bonuses: { allMult: 6.5, passiveAC: 2.2, runeLuck: 2.2 } },
    { id: "infinity_rune",  altar: "singularity", name: "Infinity Glyph",     odds: 500000,  rarity: "mythic",    glyph: "∞",  bonuses: { allMult: 14.0, passiveVE: 2.2, lootLuck: 2.8 } },
    { id: "omega_cat_rune", altar: "singularity", name: "Omega Cat-Core Rune",odds: 2500000, rarity: "mythic",    glyph: "🐈", bonuses: { allMult: 38.0, runeLuck: 4.5, passivePP: 5.0, passiveAC: 5.0, passiveVE: 5.0 } }
  ];

  // Crisp procedural SVG portrait generator for all 9 Pets (with bespoke adorable Kittens!)
  function getPetSvg(petDef) {
    const c = petDef.colors;
    const sp = petDef.species;
    let body = "";

    if (sp === "kitten") {
      const isCyber = petDef.id === "cyber_kitten";
      const isVoid = petDef.id === "void_kitten";
      body =
        // Swishing tail
        '<path d="M46 46 Q58 38 54 26" fill="none" stroke="' + c.primary + '" stroke-width="4.5" stroke-linecap="round"/>' +
        // Cute body
        '<ellipse cx="32" cy="45" rx="14" ry="11" fill="' + c.primary + '"/>' +
        '<ellipse cx="32" cy="47" rx="8" ry="6" fill="' + c.secondary + '" opacity="0.6"/>' +
        // Pointed cat ears
        '<polygon points="15,25 19,8 29,20" fill="' + c.primary + '"/>' +
        '<polygon points="49,25 45,8 35,20" fill="' + c.primary + '"/>' +
        '<polygon points="18,22 20,12 26,19" fill="' + c.secondary + '"/>' +
        '<polygon points="46,22 44,12 38,19" fill="' + c.secondary + '"/>' +
        // Head
        '<circle cx="32" cy="29" r="15" fill="' + c.primary + '"/>' +
        // Cyber visor OR starry brow
        (isCyber
          ? '<rect x="19" y="23" width="26" height="9" rx="4.5" fill="#0f172a" stroke="' + c.accent + '" stroke-width="1.5"/>' +
            '<circle cx="26" cy="27.5" r="2.6" fill="' + c.eye + '"/>' +
            '<circle cx="38" cy="27.5" r="2.6" fill="' + c.eye + '"/>'
          : '<circle cx="26" cy="28" r="3.2" fill="#0f172a"/>' +
            '<circle cx="38" cy="28" r="3.2" fill="#0f172a"/>' +
            '<circle cx="25.2" cy="27" r="1.4" fill="' + c.eye + '"/>' +
            '<circle cx="37.2" cy="27" r="1.4" fill="' + c.eye + '"/>') +
        // Void crown / Stardust forehead star
        (isVoid
          ? '<polygon points="24,13 28,6 32,12 36,6 40,13" fill="' + c.secondary + '"/>' +
            '<circle cx="24" cy="20" r="1.2" fill="#fff"/><circle cx="40" cy="21" r="1.1" fill="#fff"/>'
          : '<circle cx="32" cy="19" r="2.1" fill="' + c.accent + '"/>') +
        // Nose & w-smile + whiskers
        '<polygon points="30.5,32 33.5,32 32,34" fill="' + c.secondary + '"/>' +
        '<path d="M28 35 Q30 37.5 32 35 Q34 37.5 36 35" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>' +
        '<path d="M12 31 L20 32 M13 35 L20 34 M52 31 L44 32 M51 35 L44 34" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1.2" stroke-linecap="round"/>';
    } else if (sp === "fox") {
      body =
        '<path d="M44 46 Q60 32 52 18 Q44 26 42 40" fill="' + c.primary + '"/>' +
        '<path d="M52 18 Q55 24 49 27 Q47 22 52 18" fill="' + c.secondary + '"/>' +
        '<ellipse cx="30" cy="45" rx="13" ry="10" fill="' + c.primary + '"/>' +
        '<polygon points="15,24 18,7 28,20" fill="' + c.primary + '"/>' +
        '<polygon points="45,24 42,7 32,20" fill="' + c.primary + '"/>' +
        '<polygon points="17,28 30,40 43,28 30,17" fill="' + c.primary + '"/>' +
        '<polygon points="22,31 30,39 38,31 30,33" fill="' + c.secondary + '"/>' +
        '<circle cx="25" cy="27" r="2.6" fill="#0f172a"/><circle cx="35" cy="27" r="2.6" fill="#0f172a"/>' +
        '<circle cx="24.5" cy="26.2" r="1.1" fill="' + c.eye + '"/><circle cx="34.5" cy="26.2" r="1.1" fill="' + c.eye + '"/>' +
        '<circle cx="30" cy="36" r="2" fill="#0f172a"/>';
    } else if (sp === "corgi") {
      body =
        '<circle cx="48" cy="40" r="7" fill="none" stroke="' + c.accent + '" stroke-width="3" stroke-dasharray="3 2"/>' +
        '<ellipse cx="31" cy="44" rx="15" ry="10" fill="' + c.primary + '"/>' +
        '<ellipse cx="31" cy="46" rx="9" ry="6" fill="' + c.secondary + '"/>' +
        '<ellipse cx="20" cy="17" rx="5.5" ry="10" transform="rotate(-14 20 17)" fill="' + c.primary + '"/>' +
        '<ellipse cx="42" cy="17" rx="5.5" ry="10" transform="rotate(14 42 17)" fill="' + c.primary + '"/>' +
        '<circle cx="31" cy="29" r="14" fill="' + c.primary + '"/>' +
        '<ellipse cx="31" cy="34" rx="9" ry="7" fill="' + c.secondary + '"/>' +
        '<circle cx="25" cy="27" r="2.7" fill="#0f172a"/><circle cx="37" cy="27" r="2.7" fill="#0f172a"/>' +
        '<circle cx="31" cy="32" r="2.4" fill="#0f172a"/>' +
        '<path d="M27 36 Q31 40 35 36" fill="none" stroke="#0f172a" stroke-width="1.6" stroke-linecap="round"/>';
    } else if (sp === "owl") {
      body =
        '<ellipse cx="16" cy="38" rx="6" ry="12" transform="rotate(18 16 38)" fill="' + c.accent + '"/>' +
        '<ellipse cx="48" cy="38" rx="6" ry="12" transform="rotate(-18 48 38)" fill="' + c.accent + '"/>' +
        '<ellipse cx="32" cy="36" rx="15" ry="18" fill="' + c.primary + '"/>' +
        '<ellipse cx="32" cy="41" rx="10" ry="11" fill="' + c.secondary + '" opacity="0.85"/>' +
        '<polygon points="18,18 22,10 27,18" fill="' + c.accent + '"/>' +
        '<polygon points="46,18 42,10 37,18" fill="' + c.accent + '"/>' +
        '<circle cx="25" cy="27" r="6" fill="#0f172a"/><circle cx="39" cy="27" r="6" fill="#0f172a"/>' +
        '<circle cx="25" cy="27" r="3.3" fill="' + c.eye + '"/><circle cx="39" cy="27" r="3.3" fill="' + c.eye + '"/>' +
        '<polygon points="29,31 35,31 32,37" fill="#fbbf24"/>';
    } else if (sp === "axolotl") {
      body =
        '<path d="M16 23 L7 17 M15 29 L6 29 M16 35 L8 40 M48 23 L57 17 M49 29 L58 29 M48 35 L56 40" stroke="' + c.accent + '" stroke-width="3.6" stroke-linecap="round"/>' +
        '<ellipse cx="32" cy="46" rx="13" ry="9" fill="' + c.primary + '"/>' +
        '<ellipse cx="32" cy="30" rx="16" ry="13" fill="' + c.secondary + '"/>' +
        '<circle cx="25" cy="28" r="2.8" fill="' + c.eye + '"/><circle cx="39" cy="28" r="2.8" fill="' + c.eye + '"/>' +
        '<circle cx="24" cy="27" r="1" fill="#fff"/><circle cx="38" cy="27" r="1" fill="#fff"/>' +
        '<path d="M25 34 Q32 39 39 34" fill="none" stroke="' + c.eye + '" stroke-width="1.8" stroke-linecap="round"/>';
    } else if (sp === "dragon") {
      body =
        '<polygon points="6,26 24,30 14,48" fill="' + c.secondary + '" opacity="0.85"/>' +
        '<polygon points="58,26 40,30 50,48" fill="' + c.secondary + '" opacity="0.85"/>' +
        '<polygon points="22,17 17,6 27,15" fill="' + c.accent + '"/>' +
        '<polygon points="42,17 47,6 37,15" fill="' + c.accent + '"/>' +
        '<ellipse cx="32" cy="44" rx="12" ry="11" fill="' + c.primary + '"/>' +
        '<polygon points="20,26 32,14 44,26 38,38 26,38" fill="' + c.primary + '"/>' +
        '<polygon points="24,25 29,27 25,29" fill="' + c.eye + '"/><polygon points="40,25 35,27 39,29" fill="' + c.eye + '"/>' +
        '<circle cx="32" cy="44" r="4" fill="' + c.accent + '"/>';
    } else {
      // Astral Phoenix
      body =
        '<path d="M8 22 Q18 14 28 32 Q14 44 6 36 Z" fill="' + c.secondary + '"/>' +
        '<path d="M56 22 Q46 14 36 32 Q50 44 58 36 Z" fill="' + c.secondary + '"/>' +
        '<polygon points="26,15 32,4 38,15" fill="' + c.accent + '"/>' +
        '<ellipse cx="32" cy="36" rx="11" ry="16" fill="' + c.primary + '"/>' +
        '<circle cx="32" cy="23" r="9" fill="' + c.primary + '"/>' +
        '<circle cx="28" cy="22" r="2.2" fill="' + c.eye + '"/><circle cx="36" cy="22" r="2.2" fill="' + c.eye + '"/>' +
        '<polygon points="30,25 34,25 32,31" fill="#fef08a"/>' +
        '<path d="M26 50 L22 59 M32 51 L32 61 M38 50 L42 59" stroke="' + c.accent + '" stroke-width="2.5" stroke-linecap="round"/>';
    }

    return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">' + body + "</svg>";
  }

  function findById(list, id) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  window.RUNE_DATA = {
    RARITY_ORDER: RARITY_ORDER,
    RARITIES: RARITIES,
    PET_TIERS: PET_TIERS,
    GENERATORS: GENERATORS,
    FLUX_UPGRADES: FLUX_UPGRADES,
    PRESTIGE_UPGRADES: PRESTIGE_UPGRADES,
    ASCENSION_UPGRADES: ASCENSION_UPGRADES,
    VOID_UPGRADES: VOID_UPGRADES,
    PETS: PETS,
    PET_EGGS: PET_EGGS,
    GEAR_SLOTS: GEAR_SLOTS,
    GEAR_TEMPLATES: GEAR_TEMPLATES,
    LOOTBOXES: LOOTBOXES,
    RUNE_ALTARS: RUNE_ALTARS,
    RUNES: RUNES,
    getPetSvg: getPetSvg,
    getPetDef: function (id) { return findById(PETS, id); },
    getRuneDef: function (id) { return findById(RUNES, id); },
    getAltarDef: function (id) { return findById(RUNE_ALTARS, id); },
    getBoxDef: function (id) { return findById(LOOTBOXES, id); },
    getEggDef: function (id) { return findById(PET_EGGS, id); }
  };
})();
