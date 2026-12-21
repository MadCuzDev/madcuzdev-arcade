(function () {
  "use strict";

  const D = window.Decimal;
  const DATA = window.RUNE_DATA;
  const AUDIO = window.RuneAudio;
  const WORLD = window.RuneWorld;
  const SAVE_KEY = "runecore_incremental_save_v1";

  // =========================================================================
  // BREAK ETERNITY DECIMAL HELPERS & FORMATTER (10^^1e308 SUPPORT)
  // =========================================================================
  const SUFFIXES = ["", "K", "M", "B", "T", "Qa"];

  function safeDec(x) {
    if (x instanceof D) {
      if (x.isNan() || !x.isFinite()) return D.dZero;
      return x.lt(0) ? D.dZero : x;
    }
    if (x === null || x === undefined || x === "" || typeof x === "boolean") return D.dZero;
    try {
      const d = new D(x);
      if (d.isNan() || !d.isFinite()) return D.dZero;
      return d.lt(0) ? D.dZero : d;
    } catch (e) {
      return D.dZero;
    }
  }

  function toDec(val, fallback) {
    const fb = fallback instanceof D ? fallback : new D(fallback || 0);
    if (val === null || val === undefined || val === "" || typeof val === "boolean") return fb;
    if (typeof val === "number") {
      if (!Number.isFinite(val) || val < 0) return fb;
      return new D(val);
    }
    if (val instanceof D) {
      if (val.isNan() || !val.isFinite() || val.lt(0)) return fb;
      return val;
    }
    if (typeof val === "string") {
      const s = val.trim();
      if (!s || /^nan$/i.test(s) || /infinity/i.test(s)) return fb;
      try {
        const d = new D(s);
        if (d.isNan() || !d.isFinite() || d.lt(0)) return fb;
        return d;
      } catch (e) {
        return fb;
      }
    }
    return fb;
  }

  function fmt(val, decimals, forceSci) {
    let d;
    try {
      d = val instanceof D ? val : new D(val === undefined || val === null ? 0 : val);
    } catch (e) {
      return "0";
    }
    if (d.isNan()) return "0";
    if (!d.isFinite()) return d.sign < 0 ? "-∞" : "∞";
    if (d.eq(0)) return "0";

    const neg = d.lt(0);
    const a = d.abs();
    const signStr = neg ? "-" : "";

    // Very small positive values (< 0.01)
    if (a.lt(0.01)) {
      if (a.layer === 0 || (a.layer === 1 && a.mag > -1e6)) {
        let mant = a.m;
        let exp = Math.floor(a.e);
        if (mant >= 9.995) {
          mant /= 10;
          exp += 1;
        }
        return signStr + mant.toFixed(2) + "e" + exp;
      }
      return signStr + "0";
    }

    // Standard small values (< 1000)
    if (a.lt(1000)) {
      const v = a.toNumber();
      const dec = decimals !== undefined ? decimals : (v < 10 ? 2 : v < 100 ? 1 : 0);
      return signStr + (dec === 0 ? Math.floor(v).toString() : v.toFixed(dec));
    }

    // Suffix range (1e3 to < 1e18), unless scientific is forced for exponent display
    if (!forceSci && a.lt(1e18)) {
      const v = a.toNumber();
      let tier = Math.floor(Math.log10(v) / 3);
      if (tier < 1) tier = 1;
      if (tier < SUFFIXES.length) {
        let scaled = v / Math.pow(10, tier * 3);
        if (scaled >= 999.95) {
          tier++;
          if (tier < SUFFIXES.length) {
            scaled = v / Math.pow(10, tier * 3);
          }
        }
        if (tier < SUFFIXES.length) {
          const str = scaled >= 100 ? scaled.toFixed(1) : scaled.toFixed(2);
          return signStr + str + SUFFIXES[tier];
        }
      }
    }

    // Scientific notation (1e18 to < 1e1,000,000)
    if (a.layer === 0 || (a.layer === 1 && a.mag < 1e6)) {
      let mant = a.m;
      let exp = Math.floor(a.e);
      if (mant >= 9.995) {
        mant /= 10;
        exp += 1;
      }
      if (exp < 1e6) {
        return signStr + mant.toFixed(2) + "e" + exp;
      }
    }

    // Hyper-exponential notation (e1.23e6, e4.56e12, ee1.23e6)
    if ((a.layer === 1 && a.mag >= 1e6) || a.layer === 2) {
      return signStr + "e" + fmt(a.log10(), undefined, true);
    }

    // Tetration / F-notation (layer >= 3)
    const sl = a.slog();
    if (sl.gte(1e6)) return signStr + "F" + fmt(sl, undefined, true);
    return signStr + "F" + sl.toNumber().toFixed(2);
  }

  function fmtOdds(n) {
    if (n <= 1.05) return "1 in 1";
    if (n < 10) return "1 in " + n.toFixed(1);
    if (n < 10000) return "1 in " + Math.round(n).toLocaleString("en-US");
    return "1 in " + fmt(n, 1);
  }

  function fmtDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return h + "h " + m + "m " + r + "s";
    if (m > 0) return m + "m " + r + "s";
    return r + "s";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // =========================================================================
  // GAME STATE (100% BACKWARD-COMPATIBLE WITH runecore_incremental_save_v1)
  // =========================================================================
  function createFreshState() {
    const gens = {};
    DATA.GENERATORS.forEach(function (g) { gens[g.id] = 0; });
    const fluxUpg = {};
    DATA.FLUX_UPGRADES.forEach(function (u) { fluxUpg[u.id] = 0; });
    const prestigeUpg = {};
    DATA.PRESTIGE_UPGRADES.forEach(function (u) { prestigeUpg[u.id] = 0; });
    const ascensionUpg = {};
    DATA.ASCENSION_UPGRADES.forEach(function (u) { ascensionUpg[u.id] = 0; });
    const voidUpg = {};
    DATA.VOID_UPGRADES.forEach(function (u) { voidUpg[u.id] = 0; });
    const runeCounts = {};
    DATA.RUNES.forEach(function (r) { runeCounts[r.id] = 0; });

    return {
      version: 1,
      energy: D.dZero,
      runEnergy: D.dZero,
      totalEnergy: D.dZero,
      pp: D.dZero,
      runPP: D.dZero,
      totalPP: D.dZero,
      ac: D.dZero,
      runAC: D.dZero,
      totalAC: D.dZero,
      ve: D.dZero,
      totalVE: D.dZero,
      scrap: 0,

      gens: gens,
      fluxUpg: fluxUpg,
      prestigeUpg: prestigeUpg,
      ascensionUpg: ascensionUpg,
      voidUpg: voidUpg,

      auto: {
        harvest: false,
        buyL1: false,
        buyL2: false,
        buyL3: false,
        prestige: false,
        prestigeMult: 2,
        ascend: false,
        ascendMult: 2,
        rollRunes: false,
        rollAltar: "basic",
        openBoxes: false,
        openBoxId: "bronze_crate"
      },

      pets: [],
      eggsHatched: 0,
      gear: [],
      autoSalvage: "none",
      nextUid: 1,

      runeCounts: runeCounts,
      equippedRunes: [],
      totalRolls: 0,
      recentRolls: [],
      runeBulk: 1,

      stats: {
        clicks: 0,
        prestiges: 0,
        ascensions: 0,
        voids: 0,
        boxesOpened: 0,
        startTime: Date.now()
      },
      lastTickTime: Date.now(),
      muted: false,
      volumes: Object.assign({}, AUDIO.DEFAULT_VOLUMES)
    };
  }

  let state = createFreshState();

  // UI view state
  let activeModal = null; // null | "pets" | "runes" | "gear" | "upgrades" | "auto"
  let activeLayer = "flux";
  let buyMode = "1";
  let gearSlotFilter = "all";
  let equipModalTarget = null; // { petUid, slot }
  let lastUnboxBatch = [];
  let dirtyUI = true;
  let dirtyAuto = true;
  let currentZoneId = "core";

  // Derived stats cache
  let computed = {};

  // Automation timers
  const autoTimers = {
    harvest: 0,
    buyL1: 0,
    buyL2: 0,
    buyL3: 0,
    prestige: 0,
    ascend: 0,
    rollRunes: 0,
    openBoxes: 0
  };

  // =========================================================================
  // COST & STAT CALCULATIONS
  // =========================================================================
  function getGenCost(genDef, owned) {
    return new D(genDef.baseCost).mul(D.pow(genDef.costMult, owned));
  }

  function getGenBulkInfo(genDef, owned, mode, budget) {
    const b = safeDec(budget);
    if (mode === "1") {
      const c = getGenCost(genDef, owned);
      return { count: 1, cost: c, canBuy: b.gte(c) };
    }
    if (mode === "10") {
      const total = D.sumGeometricSeries(10, genDef.baseCost, genDef.costMult, owned);
      return { count: 10, cost: total, canBuy: b.gte(total) };
    }
    const affordDec = D.affordGeometricSeries(b, genDef.baseCost, genDef.costMult, owned);
    let count = affordDec.gte(1e12) ? 1e12 : Math.floor(affordDec.toNumber());
    if (!Number.isFinite(count) || count < 0) count = 0;
    if (count === 0) {
      return { count: 1, cost: getGenCost(genDef, owned), canBuy: false };
    }
    let total = D.sumGeometricSeries(count, genDef.baseCost, genDef.costMult, owned);
    let guard = 0;
    while (count > 0 && total.gt(b) && guard < 8) {
      count--;
      guard++;
      total = count > 0 ? D.sumGeometricSeries(count, genDef.baseCost, genDef.costMult, owned) : D.dZero;
    }
    if (count <= 0 || total.gt(b)) {
      const c1 = getGenCost(genDef, owned);
      if (b.gte(c1)) return { count: 1, cost: c1, canBuy: true };
      return { count: 1, cost: c1, canBuy: false };
    }
    return { count: count, cost: total, canBuy: true };
  }

  function getUpgCost(upgDef, level) {
    if (level >= upgDef.maxLevel) return D.dInf;
    return new D(upgDef.baseCost).mul(D.pow(upgDef.costMult, level));
  }

  function getCurrency(code) {
    if (code === "energy") return state.energy;
    if (code === "pp") return state.pp;
    if (code === "ac") return state.ac;
    if (code === "ve") return state.ve;
    return D.dZero;
  }

  function spendCurrency(code, amount) {
    const amt = safeDec(amount);
    if (getCurrency(code).lt(amt)) return false;
    if (code === "energy") state.energy = safeDec(state.energy.sub(amt));
    else if (code === "pp") state.pp = safeDec(state.pp.sub(amt));
    else if (code === "ac") state.ac = safeDec(state.ac.sub(amt));
    else if (code === "ve") state.ve = safeDec(state.ve.sub(amt));
    return true;
  }

  function currencyIcon(code) {
    if (code === "energy") return "⚡";
    if (code === "pp") return "✦ PP";
    if (code === "ac") return "❖ AC";
    if (code === "ve") return "◎ VE";
    return "";
  }

  function getGearByUid(uid) {
    if (!uid) return null;
    for (let i = 0; i < state.gear.length; i++) {
      if (state.gear[i].uid === uid) return state.gear[i];
    }
    return null;
  }

  function getPetByUid(uid) {
    for (let i = 0; i < state.pets.length; i++) {
      if (state.pets[i].uid === uid) return state.pets[i];
    }
    return null;
  }

  function findPetHoldingGear(gearUid) {
    for (let i = 0; i < state.pets.length; i++) {
      const g = state.pets[i].gear;
      if (g.collar === gearUid || g.claws === gearUid || g.aura === gearUid) {
        return state.pets[i];
      }
    }
    return null;
  }

  function getGearEffectiveStats(item, gearBoostMult) {
    const lvlMult = (1 + item.level * 0.25) * (gearBoostMult || 1);
    const out = {};
    const keys = Object.keys(item.stats);
    for (let i = 0; i < keys.length; i++) {
      out[keys[i]] = item.stats[keys[i]] * lvlMult;
    }
    return out;
  }

  function scoreGear(item) {
    const s = getGearEffectiveStats(item, 1);
    return (
      (s.energyMult || 0) * 10 +
      (s.ppMult || 0) * 18 +
      (s.acMult || 0) * 28 +
      (s.passivePctAdd || 0) * 25 +
      (s.runeLuck || 0) * 22 +
      (s.lootLuck || 0) * 20
    );
  }

  function formatBonusMap(map, prefix) {
    const parts = [];
    const p = prefix || "+";
    if (map.allMult) parts.push(p + fmt(map.allMult * 100, 0) + "% ALL");
    if (map.energyMult) parts.push(p + fmt(map.energyMult * 100, 0) + "% Flux");
    if (map.clickMult) parts.push(p + fmt(map.clickMult * 100, 0) + "% Click");
    if (map.ppMult) parts.push(p + fmt(map.ppMult * 100, 0) + "% PP");
    if (map.acMult) parts.push(p + fmt(map.acMult * 100, 0) + "% AC");
    if (map.veMult) parts.push(p + fmt(map.veMult * 100, 0) + "% VE");
    if (map.passivePctAdd) parts.push("+" + map.passivePctAdd.toFixed(1) + "%/s ALL");
    if (map.passivePP) parts.push("+" + map.passivePP.toFixed(2) + "% PP/s");
    if (map.passiveAC) parts.push("+" + map.passiveAC.toFixed(2) + "% AC/s");
    if (map.passiveVE) parts.push("+" + map.passiveVE.toFixed(2) + "% VE/s");
    if (map.runeLuck) parts.push("+" + fmt(map.runeLuck * 100, 0) + "% Rune Luck");
    if (map.lootLuck) parts.push("+" + fmt(map.lootLuck * 100, 0) + "% Box Luck");
    if (map.critChance) parts.push("+" + Math.round(map.critChance * 100) + "% Crit");
    if (map.autoSpeed) parts.push("+" + Math.round(map.autoSpeed * 100) + "% Auto Speed");
    if (map.gearBoost) parts.push("+" + Math.round(map.gearBoost * 100) + "% Gear Stats");
    return parts.join(" • ") || "Cosmetic";
  }

  function recalcStats() {
    const fu = state.fluxUpg;
    const pu = state.prestigeUpg;
    const au = state.ascensionUpg;
    const vu = state.voidUpg;

    const maxPetSlots = 3 + (pu.p_squad1 || 0) + (au.a_squad2 || 0) + (vu.v_squad3 || 0);
    const runePowerMult = 1.0 * (pu.p_socket1 ? 1.75 : 1.0) * (au.a_socket2 ? 2.5 : 1.0);
    const hasBulk25 = (au.a_bulk || 0) >= 1;

    // 1. Pet Squad bonuses
    const equippedPets = state.pets.filter(function (p) { return p.equipped; });
    let gearBoostMult = 1;
    equippedPets.forEach(function (pet) {
      const def = DATA.getPetDef(pet.defId);
      const tMult = DATA.PET_TIERS[pet.tier].mult;
      if (def && def.bonuses.gearBoost) {
        gearBoostMult += def.bonuses.gearBoost * tMult;
      }
    });

    let petEnergyAdd = 0, petClickAdd = 0, petPPAdd = 0, petACAdd = 0, petVEAdd = 0, petAllAdd = 0;
    let petPassiveAdd = 0, petRuneLuckAdd = 0, petLootLuckAdd = 0, petCritAdd = 0, petAutoSpeedAdd = 0;
    let totalGearScore = 0;

    equippedPets.forEach(function (pet) {
      const def = DATA.getPetDef(pet.defId);
      if (!def) return;
      const tMult = DATA.PET_TIERS[pet.tier].mult;
      const b = def.bonuses;
      if (b.energyMult) petEnergyAdd += b.energyMult * tMult;
      if (b.clickMult) petClickAdd += b.clickMult * tMult;
      if (b.ppMult) petPPAdd += b.ppMult * tMult;
      if (b.acMult) petACAdd += b.acMult * tMult;
      if (b.veMult) petVEAdd += b.veMult * tMult;
      if (b.allMult) petAllAdd += b.allMult * tMult;
      if (b.passivePctAdd) petPassiveAdd += b.passivePctAdd * tMult;
      if (b.runeLuck) petRuneLuckAdd += b.runeLuck * tMult;
      if (b.lootLuck) petLootLuckAdd += b.lootLuck * tMult;
      if (b.critChance) petCritAdd += b.critChance * tMult;
      if (b.autoSpeed) petAutoSpeedAdd += b.autoSpeed * tMult;

      ["collar", "claws", "aura"].forEach(function (slot) {
        const item = getGearByUid(pet.gear[slot]);
        if (!item) return;
        totalGearScore += scoreGear(item) * gearBoostMult;
        const gs = getGearEffectiveStats(item, gearBoostMult);
        if (gs.energyMult) petEnergyAdd += gs.energyMult;
        if (gs.ppMult) petPPAdd += gs.ppMult;
        if (gs.acMult) petACAdd += gs.acMult;
        if (gs.passivePctAdd) petPassiveAdd += gs.passivePctAdd;
        if (gs.runeLuck) petRuneLuckAdd += gs.runeLuck;
        if (gs.lootLuck) petLootLuckAdd += gs.lootLuck;
      });
    });

    // 2. Rune bonuses (ALL discovered runes are ALWAYS active simultaneously!)
    let runeEnergyAdd = 0, runeClickAdd = 0, runePPAdd = 0, runeACAdd = 0, runeVEAdd = 0, runeAllAdd = 0;
    let runePassivePP = 0, runePassiveAC = 0, runePassiveVE = 0;
    let runeLuckFromRunes = 0, lootLuckFromRunes = 0;
    let runesDiscovered = 0;

    DATA.RUNES.forEach(function (r) {
      const cnt = state.runeCounts[r.id] || 0;
      if (cnt <= 0) return;
      runesDiscovered++;
      const stack = Math.log2(1 + cnt);
      const mult = stack * runePowerMult;
      const b = r.bonuses;
      if (b.energyMult) runeEnergyAdd += b.energyMult * mult;
      if (b.clickMult) runeClickAdd += b.clickMult * mult;
      if (b.ppMult) runePPAdd += b.ppMult * mult;
      if (b.acMult) runeACAdd += b.acMult * mult;
      if (b.veMult) runeVEAdd += b.veMult * mult;
      if (b.allMult) runeAllAdd += b.allMult * mult;
      if (b.passivePP) runePassivePP += b.passivePP * mult;
      if (b.passiveAC) runePassiveAC += b.passiveAC * mult;
      if (b.passiveVE) runePassiveVE += b.passiveVE * mult;
      if (b.runeLuck) runeLuckFromRunes += b.runeLuck * mult;
      if (b.lootLuck) lootLuckFromRunes += b.lootLuck * mult;
    });

    // 3. Layer Currency Passive Multipliers (Break Eternity smooth-but-brisk curve!)
    const safePP = safeDec(state.pp);
    const safeAC = safeDec(state.ac);
    const safeVE = safeDec(state.ve);
    const ppOwnedMult = D.dOne.add(safePP.pow(0.32).mul(0.55));
    const acOwnedMult = D.dOne.add(safeAC.pow(0.34).mul(0.85));
    const veOwnedMult = D.dOne.add(safeVE.pow(0.38).mul(1.35));

    const voidCollapseMult = D.pow(2.2, vu.v_collapse || 0);
    const allLayerMult = new D(1 + (petAllAdd + runeAllAdd) * 0.5).mul(veOwnedMult).mul(voidCollapseMult);

    // 4. Flux Generators & Energy/s
    let totalGens = 0;
    let baseProd = D.dZero;
    DATA.GENERATORS.forEach(function (g) {
      const c = state.gens[g.id] || 0;
      totalGens += c;
      if (c > 0) baseProd = baseProd.add(new D(g.baseProd).mul(c));
    });

    const genOverclock = D.pow(1.35, fu.u_gen || 0);
    const synergyMult = D.dOne.add(new D(totalGens).mul(0.015 * (fu.u_synergy || 0)));
    const prestigeSurgeEnergy = D.pow(1.45, pu.p_mult || 0);

    const globalEnergyMult = safeDec(
      ppOwnedMult
        .mul(acOwnedMult)
        .mul(allLayerMult)
        .mul(prestigeSurgeEnergy)
        .mul(synergyMult)
        .mul(1 + (petEnergyAdd + runeEnergyAdd) * 0.55)
    );

    const energyPerSec = baseProd.gt(0) ? safeDec(baseProd.mul(genOverclock).mul(globalEnergyMult)) : D.dZero;

    const clickPower = safeDec(
      new D(1.5)
        .mul(D.pow(1.45, fu.u_click || 0))
        .mul(globalEnergyMult)
        .mul(1 + (petClickAdd + runeClickAdd) * 0.55)
        .add(energyPerSec.mul(0.03))
    );

    const critChance = Math.min(0.75, (fu.u_crit || 0) * 0.06 + petCritAdd * 0.75);
    const critMult = 3.0;

    // 5. Prestige, Ascension, Void Gain Multipliers
    const ppMult = safeDec(
      D.pow(1.22, pu.p_mult || 0)
        .mul(acOwnedMult)
        .mul(allLayerMult)
        .mul(1 + (petPPAdd + runePPAdd) * 0.45)
    );

    const acMult = safeDec(
      new D((au.a_altar3 || 0) ? 1.8 : 1)
        .mul(allLayerMult)
        .mul(1 + (petACAdd + runeACAdd) * 0.45)
    );

    const veMult = safeDec(
      allLayerMult.mul(1 + (petVEAdd + runeVEAdd) * 0.45)
    );

    // 6. Pending Layer Currencies
    const safeRunE = safeDec(state.runEnergy);
    const safeRunPP = safeDec(state.runPP);
    const safeRunAC = safeDec(state.runAC);
    const rawPendingPP = safeRunE.gte(12000) ? safeDec(safeRunE.div(12000).pow(0.36).mul(ppMult)) : D.dZero;
    const rawPendingAC = safeRunPP.gte(1200) ? safeDec(safeRunPP.div(1200).pow(0.36).mul(acMult)) : D.dZero;
    const rawPendingVE = safeRunAC.gte(1000) ? safeDec(safeRunAC.div(1000).pow(0.36).mul(veMult)) : D.dZero;

    // 7. % PER SECOND PASSIVE GENERATION (softcapped past 20%/s to keep pacing exciting without 5-second blowups)
    const softcapPct = function (raw) {
      return raw <= 20 ? raw : 20 + Math.pow(raw - 20, 0.55) * 2.2;
    };
    const collapsePctAll = (vu.v_collapse || 0) * 0.5;
    const hasPPPassiveSource = (pu.p_passive_pp || 0) > 0 || runePassivePP > 0 || (state.stats.prestiges > 0 && petPassiveAdd > 0);
    const ppPassivePct = hasPPPassiveSource
      ? softcapPct((pu.p_passive_pp || 0) * 1.0 + petPassiveAdd * 0.35 + runePassivePP * 0.35 + collapsePctAll)
      : 0;

    const hasACPassiveSource = (au.a_passive_ac || 0) > 0 || runePassiveAC > 0 || (state.stats.ascensions > 0 && petPassiveAdd > 0);
    const acPassivePct = hasACPassiveSource
      ? softcapPct((au.a_passive_ac || 0) * 0.8 + (state.stats.ascensions > 0 ? petPassiveAdd * 0.2 : 0) + runePassiveAC * 0.3 + collapsePctAll)
      : 0;

    const hasVEPassiveSource = (vu.v_passive_ve || 0) > 0 || runePassiveVE > 0 || (state.stats.voids > 0 && petPassiveAdd > 0);
    const vePassivePct = hasVEPassiveSource
      ? softcapPct((vu.v_passive_ve || 0) * 0.6 + (state.stats.voids > 0 ? petPassiveAdd * 0.15 : 0) + runePassiveVE * 0.25 + collapsePctAll)
      : 0;

    const ppPerSec = ppPassivePct > 0 ? safeDec(rawPendingPP.mul(ppPassivePct / 100)) : D.dZero;
    const acPerSec = acPassivePct > 0 ? safeDec(rawPendingAC.mul(acPassivePct / 100)) : D.dZero;
    const vePerSec = vePassivePct > 0 ? safeDec(rawPendingVE.mul(vePassivePct / 100)) : D.dZero;

    // 8. Luck & Automation Speed
    const runeLuck =
      1 +
      (fu.u_rluck || 0) * 0.20 +
      (pu.p_turbo || 0) * 0.30 +
      (au.a_bulk || 0) * 0.55 +
      (vu.v_reliquary || 0) * 1.20 +
      petRuneLuckAdd * 0.45 +
      runeLuckFromRunes * 0.45;

    const lootLuck =
      1 +
      (fu.u_lluck || 0) * 0.18 +
      ((pu.p_autoloot || 0) ? 0.25 : 0) +
      (au.a_bulk || 0) * 0.45 +
      (vu.v_reliquary || 0) * 1.00 +
      petLootLuckAdd * 0.45 +
      lootLuckFromRunes * 0.45;

    const autoSpeedMult = 1 + (pu.p_turbo || 0) * 0.30 + petAutoSpeedAdd * 0.5;

    computed = {
      maxPetSlots: maxPetSlots,
      runePowerMult: runePowerMult,
      runeTotals: {
        energyMult: runeEnergyAdd,
        clickMult: runeClickAdd,
        ppMult: runePPAdd,
        acMult: runeACAdd,
        veMult: runeVEAdd,
        allMult: runeAllAdd,
        passivePctAdd: runePassivePP + runePassiveAC + runePassiveVE,
        runeLuck: runeLuckFromRunes,
        lootLuck: lootLuckFromRunes
      },
      hasBulk25: hasBulk25,
      equippedPets: equippedPets,
      gearBoostMult: gearBoostMult,
      totalGearScore: totalGearScore,
      runesDiscovered: runesDiscovered,
      ppOwnedMult: ppOwnedMult,
      acOwnedMult: acOwnedMult,
      veOwnedMult: veOwnedMult,
      globalEnergyMult: globalEnergyMult,
      genOverclock: genOverclock,
      energyPerSec: energyPerSec,
      clickPower: clickPower,
      critChance: critChance,
      critMult: critMult,
      ppMult: ppMult,
      acMult: acMult,
      veMult: veMult,
      rawPendingPP: rawPendingPP,
      rawPendingAC: rawPendingAC,
      rawPendingVE: rawPendingVE,
      ppPassivePct: ppPassivePct,
      acPassivePct: acPassivePct,
      vePassivePct: vePassivePct,
      ppPerSec: ppPerSec,
      acPerSec: acPerSec,
      vePerSec: vePerSec,
      runeLuck: runeLuck,
      lootLuck: lootLuck,
      autoSpeedMult: autoSpeedMult
    };
  }

  // =========================================================================
  // TOASTS
  // =========================================================================
  function showToast(html, variant) {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "toast" + (variant ? " toast-" + variant : "");
    el.innerHTML = html;
    stack.appendChild(el);
    while (stack.children.length > 5) {
      stack.removeChild(stack.firstChild);
    }
    setTimeout(function () {
      el.style.transition = "opacity 0.35s, transform 0.35s";
      el.style.opacity = "0";
      el.style.transform = "translateX(16px)";
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 360);
    }, 3600);
  }

  // =========================================================================
  // GAMEPLAY ACTIONS: HARVEST, GENERATORS, UPGRADES, RESETS
  // =========================================================================
  function harvestCore(wx, wy, isAuto) {
    const isCrit = Math.random() < computed.critChance;
    const gain = safeDec(computed.clickPower.mul(isCrit ? computed.critMult : 1));
    state.energy = safeDec(state.energy.add(gain));
    state.runEnergy = safeDec(state.runEnergy.add(gain));
    state.totalEnergy = safeDec(state.totalEnergy.add(gain));
    if (!isAuto) {
      state.stats.clicks++;
      AUDIO.playClick(isCrit);
    }
    WORLD.pulseCore(isCrit ? 1.35 : 0.85);
    const px = wx !== undefined ? wx : (Math.random() - 0.5) * 34;
    const py = wy !== undefined ? wy : -45 + (Math.random() - 0.5) * 28;
    WORLD.spawnParticles(px, py, isCrit ? "#fcd34d" : "#38bdf8", isCrit ? 14 : 6);
    if (!isAuto || Math.random() < 0.38) {
      WORLD.spawnFloatText(
        px,
        py - 12,
        (isCrit ? "CRIT +" : "+") + fmt(gain) + " ⚡",
        isCrit ? "#fde047" : "#7dd3fc",
        isCrit ? 16 : 13
      );
    }
    return { gain: gain, isCrit: isCrit };
  }

  function buyGenerator(genId, forcedMode) {
    const def = DATA.GENERATORS.find(function (g) { return g.id === genId; });
    if (!def) return false;
    const owned = state.gens[genId] || 0;
    const info = getGenBulkInfo(def, owned, forcedMode || buyMode, state.energy);
    if (!info.canBuy) return false;
    state.energy = safeDec(state.energy.sub(info.cost));
    state.gens[genId] = owned + info.count;
    recalcStats();
    dirtyUI = true;
    return true;
  }

  function buyUpgrade(layer, upgId, silent) {
    let list, map, curr;
    if (layer === "flux") { list = DATA.FLUX_UPGRADES; map = state.fluxUpg; curr = "energy"; }
    else if (layer === "prestige") { list = DATA.PRESTIGE_UPGRADES; map = state.prestigeUpg; curr = "pp"; }
    else if (layer === "ascension") { list = DATA.ASCENSION_UPGRADES; map = state.ascensionUpg; curr = "ac"; }
    else { list = DATA.VOID_UPGRADES; map = state.voidUpg; curr = "ve"; }

    const def = list.find(function (u) { return u.id === upgId; });
    if (!def) return false;
    const lvl = map[upgId] || 0;
    if (lvl >= def.maxLevel) return false;
    const cost = getUpgCost(def, lvl);
    if (!spendCurrency(curr, cost)) return false;

    map[upgId] = lvl + 1;

    if (upgId === "p_autoharvest" && lvl === 0) state.auto.harvest = true;
    if (upgId === "p_autobuy_l1" && lvl === 0) state.auto.buyL1 = true;
    if (upgId === "a_autobuy_l2" && lvl === 0) state.auto.buyL2 = true;
    if (upgId === "v_autobuy_l3" && lvl === 0) state.auto.buyL3 = true;

    if (!silent) {
      if ((upgId === "p_altar2" || upgId === "a_altar3") && lvl === 0) {
        AUDIO.playBridgeUnlock();
      } else {
        AUDIO.playBuy();
      }
    }
    recalcStats();
    dirtyUI = true;
    dirtyAuto = true;
    return true;
  }

  function doPrestige(isAuto) {
    const gain = computed.rawPendingPP.floor();
    if (gain.lt(1)) return { ok: false, gain: D.dZero };
    state.pp = safeDec(state.pp.add(gain));
    state.runPP = safeDec(state.runPP.add(gain));
    state.totalPP = safeDec(state.totalPP.add(gain));
    state.stats.prestiges++;

    state.energy = D.dZero;
    state.runEnergy = D.dZero;
    DATA.GENERATORS.forEach(function (g) { state.gens[g.id] = 0; });
    DATA.FLUX_UPGRADES.forEach(function (u) { state.fluxUpg[u.id] = 0; });

    recalcStats();
    WORLD.pulseCore(2.2);
    if (!isAuto) {
      AUDIO.playPrestigeWarp(2);
      WORLD.shake(10);
      showToast("<strong>✦ Prestige Complete!</strong> Gained <span class='txt-prestige'>+" + fmt(gain) + " PP</span>. Step on Prestige Pads to unlock Auto-Buy &amp; %/s Siphon!", "epic");
    }
    dirtyUI = true;
    dirtyAuto = true;
    return { ok: true, gain: gain };
  }

  function doAscension(isAuto) {
    const gain = computed.rawPendingAC.floor();
    if (gain.lt(1)) return { ok: false, gain: D.dZero };
    state.ac = safeDec(state.ac.add(gain));
    state.runAC = safeDec(state.runAC.add(gain));
    state.totalAC = safeDec(state.totalAC.add(gain));
    state.stats.ascensions++;

    const keepAuto = (state.ascensionUpg.a_keep || 0) >= 1;

    state.energy = D.dZero;
    state.runEnergy = D.dZero;
    state.pp = keepAuto ? new D(25) : D.dZero;
    state.runPP = keepAuto ? new D(25) : D.dZero;
    DATA.GENERATORS.forEach(function (g) { state.gens[g.id] = 0; });
    DATA.FLUX_UPGRADES.forEach(function (u) { state.fluxUpg[u.id] = 0; });
    DATA.PRESTIGE_UPGRADES.forEach(function (u) {
      if (keepAuto && (u.id === "p_autoharvest" || u.id === "p_autobuy_l1" || u.id === "p_altar2" || u.id === "p_autoloot" || u.id === "p_squad1" || u.id === "p_socket1")) {
        return;
      }
      state.prestigeUpg[u.id] = 0;
    });

    recalcStats();
    WORLD.pulseCore(2.6);
    if (!isAuto) {
      AUDIO.playPrestigeWarp(3);
      WORLD.shake(13);
      showToast("<strong>❖ Celestial Ascension!</strong> Gained <span class='txt-ascension'>+" + fmt(gain) + " AC</span>!", "legendary");
    }
    dirtyUI = true;
    dirtyAuto = true;
    return { ok: true, gain: gain };
  }

  function doVoidConvergence() {
    const gain = computed.rawPendingVE.floor();
    if (gain.lt(1)) return { ok: false, gain: D.dZero };
    state.ve = safeDec(state.ve.add(gain));
    state.totalVE = safeDec(state.totalVE.add(gain));
    state.stats.voids++;

    state.energy = D.dZero;
    state.runEnergy = D.dZero;
    state.pp = new D(50);
    state.runPP = new D(50);
    state.ac = D.dZero;
    state.runAC = D.dZero;
    DATA.GENERATORS.forEach(function (g) { state.gens[g.id] = 0; });
    DATA.FLUX_UPGRADES.forEach(function (u) { state.fluxUpg[u.id] = 0; });
    DATA.PRESTIGE_UPGRADES.forEach(function (u) {
      if (u.id === "p_autoharvest" || u.id === "p_autobuy_l1" || u.id === "p_altar2" || u.id === "p_autoloot" || u.id === "p_squad1" || u.id === "p_socket1") return;
      state.prestigeUpg[u.id] = 0;
    });
    DATA.ASCENSION_UPGRADES.forEach(function (u) {
      if (u.id === "a_autobuy_l2" || u.id === "a_keep" || u.id === "a_altar3" || u.id === "a_squad2" || u.id === "a_socket2" || u.id === "a_bulk") return;
      state.ascensionUpg[u.id] = 0;
    });

    recalcStats();
    WORLD.pulseCore(3.0);
    WORLD.shake(16);
    AUDIO.playPrestigeWarp(4);
    showToast("<strong>◎ VOID CONVERGENCE!</strong> Gained <span class='txt-void'>+" + fmt(gain) + " VE</span>! Exponential multipliers ignited!", "mythic");
    dirtyUI = true;
    dirtyAuto = true;
    return { ok: true, gain: gain };
  }

  // =========================================================================
  // RUNE ALTARS (AUTHENTIC ROBLOX 1-IN-N RNG)
  // =========================================================================
  function isAltarUnlocked(altarDef) {
    if (!altarDef.unlockUpgrade) return true;
    if (altarDef.unlockUpgrade === "p_altar2") return (state.prestigeUpg.p_altar2 || 0) >= 1;
    if (altarDef.unlockUpgrade === "a_altar3") return (state.ascensionUpg.a_altar3 || 0) >= 1;
    return true;
  }

  function getRuneBulk() {
    const b = state.runeBulk || 1;
    if (b === 25 && !computed.hasBulk25) return 5;
    return b;
  }

  function cycleRuneBulk() {
    const cur = getRuneBulk();
    if (cur === 1) state.runeBulk = 5;
    else if (cur === 5 && computed.hasBulk25) state.runeBulk = 25;
    else state.runeBulk = 1;
    dirtyUI = true;
    return state.runeBulk;
  }

  function rollSingleRune(altarDef) {
    const runes = altarDef.runes.map(function (id) { return DATA.getRuneDef(id); });
    for (let i = runes.length - 1; i >= 1; i--) {
      const r = runes[i];
      const effN = Math.max(1.25, r.odds / computed.runeLuck);
      if (Math.random() < 1 / effN) {
        return r;
      }
    }
    return runes[0];
  }

  function rollAltar(altarId, count, isAuto, fromWorldPad) {
    const altar = DATA.getAltarDef(altarId);
    if (!altar || !isAltarUnlocked(altar)) return { actual: 0, bestRune: null };

    let actual = 0;
    let bestRune = null;
    const newlyDiscovered = [];

    for (let i = 0; i < count; i++) {
      if (!spendCurrency(altar.currency, altar.cost)) break;
      actual++;
      state.totalRolls++;
      const rolled = rollSingleRune(altar);
      const prev = state.runeCounts[rolled.id] || 0;
      state.runeCounts[rolled.id] = prev + 1;
      if (prev === 0) newlyDiscovered.push(rolled);
      if (!bestRune || rolled.odds > bestRune.odds) bestRune = rolled;
    }

    if (actual === 0) return { actual: 0, bestRune: null };

    if (bestRune) {
      state.recentRolls.unshift({
        id: bestRune.id,
        name: bestRune.name,
        rarity: bestRune.rarity,
        odds: bestRune.odds,
        glyph: bestRune.glyph,
        batch: actual
      });
      if (state.recentRolls.length > 10) state.recentRolls.length = 10;

      const rInfo = DATA.RARITIES[bestRune.rarity];
      const soundChan = isAuto ? "auto" : "loot";
      if (bestRune.odds >= 100) {
        if (!fromWorldPad) {
          WORLD.spawnAltarPillar(altarId, rInfo.color, bestRune.glyph + " " + bestRune.name + " (" + fmtOdds(bestRune.odds) + ")");
        }
        AUDIO.playRarityFanfare(bestRune.rarity, soundChan);
        showToast(
          "<strong>" + bestRune.glyph + " " + escapeHtml(bestRune.name) + "</strong> (" + fmtOdds(bestRune.odds) + ")!<br>" +
          "<span class='muted-xs'>Rarity Light Pillar ignited on " + altar.name + "!</span>",
          bestRune.rarity
        );
      } else if (!isAuto) {
        if (!fromWorldPad && bestRune.odds >= 25) {
          WORLD.spawnAltarPillar(altarId, rInfo.color, bestRune.glyph + " " + bestRune.name);
        }
        AUDIO.playRarityFanfare(bestRune.rarity, "loot");
      }
    }

    recalcStats();
    dirtyUI = true;
    return { actual: actual, bestRune: bestRune };
  }

  function toggleRuneSocket(runeId) {
    if ((state.runeCounts[runeId] || 0) <= 0) return;
    const idx = state.equippedRunes.indexOf(runeId);
    if (idx !== -1) {
      state.equippedRunes.splice(idx, 1);
    } else {
      if (state.equippedRunes.length >= computed.maxRuneSockets) {
        state.equippedRunes.shift();
      }
      state.equippedRunes.push(runeId);
    }
    AUDIO.playBuy();
    recalcStats();
    dirtyUI = true;
  }

  function equipBestRunes() {
    const owned = DATA.RUNES.filter(function (r) { return (state.runeCounts[r.id] || 0) > 0; });
    owned.sort(function (a, b) {
      const scoreA = a.odds * Math.log2(1 + state.runeCounts[a.id]);
      const scoreB = b.odds * Math.log2(1 + state.runeCounts[b.id]);
      return scoreB - scoreA;
    });
    state.equippedRunes = owned.slice(0, computed.maxRuneSockets).map(function (r) { return r.id; });
    AUDIO.playBuy();
    recalcStats();
    dirtyUI = true;
  }

  // =========================================================================
  // PETS, KITTENS, EGG HATCHERY & FUSION
  // =========================================================================
  function getEggCost(eggDef) {
    if (eggDef.id === "starlight_egg" && state.eggsHatched === 0) return new D(eggDef.firstCost);
    return new D(eggDef.cost);
  }

  function rollPetFromEgg(eggDef) {
    if (eggDef.id === "starlight_egg" && state.eggsHatched === 0) {
      return "stardust_kitten";
    }
    const luck = Math.pow(computed.lootLuck, 0.35);
    const weights = eggDef.pool.map(function (entry, idx) {
      const boost = idx >= 2 ? 1 + (luck - 1) * (0.25 * idx) : 1;
      return { id: entry.id, w: entry.weight * boost };
    });
    let sum = 0;
    weights.forEach(function (x) { sum += x.w; });
    let r = Math.random() * sum;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i].w;
      if (r <= 0) return weights[i].id;
    }
    return weights[0].id;
  }

  function hatchEgg(eggId, count) {
    const eggDef = DATA.getEggDef(eggId);
    if (!eggDef) return { hatched: 0, bestPetDef: null };
    let hatched = 0;
    let bestPetDef = null;
    let anyKitten = false;

    for (let i = 0; i < count; i++) {
      const cost = getEggCost(eggDef);
      if (!spendCurrency(eggDef.currency, cost)) break;
      const petDefId = rollPetFromEgg(eggDef);
      const petDef = DATA.getPetDef(petDefId);
      state.eggsHatched++;
      hatched++;

      const currentEquipped = state.pets.filter(function (p) { return p.equipped; }).length;
      const autoEquip = currentEquipped < computed.maxPetSlots;

      state.pets.push({
        uid: "p_" + (state.nextUid++),
        defId: petDefId,
        tier: 0,
        equipped: autoEquip,
        gear: { collar: null, claws: null, aura: null }
      });

      if (petDef.species === "kitten") anyKitten = true;
      if (!bestPetDef || DATA.RARITY_ORDER.indexOf(petDef.rarity) > DATA.RARITY_ORDER.indexOf(bestPetDef.rarity)) {
        bestPetDef = petDef;
      }
    }

    if (hatched === 0) return { hatched: 0, bestPetDef: null };

    if (anyKitten) {
      AUDIO.playKittenHatch();
    } else if (bestPetDef) {
      AUDIO.playRarityFanfare(bestPetDef.rarity);
    }

    if (bestPetDef) {
      showToast(
        "<strong>🐱 Hatched " + (hatched > 1 ? hatched + " Pets! Best: " : "") + escapeHtml(bestPetDef.name) + "</strong>" +
        "<br><span class='muted-xs'>" + escapeHtml(bestPetDef.desc) + "</span>",
        bestPetDef.rarity
      );
    }

    recalcStats();
    dirtyUI = true;
    return { hatched: hatched, bestPetDef: bestPetDef };
  }

  function toggleEquipPet(petUid) {
    const pet = getPetByUid(petUid);
    if (!pet) return;
    if (pet.equipped) {
      pet.equipped = false;
    } else {
      const active = state.pets.filter(function (p) { return p.equipped; });
      if (active.length >= computed.maxPetSlots) {
        active[active.length - 1].equipped = false;
      }
      pet.equipped = true;
    }
    AUDIO.playBuy();
    recalcStats();
    dirtyUI = true;
  }

  function fusePetsGroup(defId, tier) {
    if (tier >= 3) return false;
    const matches = state.pets.filter(function (p) { return p.defId === defId && p.tier === tier; });
    if (matches.length < 3) return false;

    matches.sort(function (a, b) {
      const ga = (a.equipped ? 10 : 0) + (a.gear.collar ? 1 : 0) + (a.gear.claws ? 1 : 0) + (a.gear.aura ? 1 : 0);
      const gb = (b.equipped ? 10 : 0) + (b.gear.collar ? 1 : 0) + (b.gear.claws ? 1 : 0) + (b.gear.aura ? 1 : 0);
      return gb - ga;
    });

    const keeper = matches[0];
    const consumed1 = matches[1];
    const consumed2 = matches[2];
    consumed1.gear = { collar: null, claws: null, aura: null };
    consumed2.gear = { collar: null, claws: null, aura: null };

    keeper.tier = tier + 1;
    state.pets = state.pets.filter(function (p) {
      return p.uid !== consumed1.uid && p.uid !== consumed2.uid;
    });

    const def = DATA.getPetDef(defId);
    const tInfo = DATA.PET_TIERS[keeper.tier];
    AUDIO.playPetFuse();
    const pl = WORLD.getPlayer();
    WORLD.spawnParticles(pl.x, pl.y, "#fcd34d", 26);
    showToast("<strong>✦ Pet Fusion!</strong> Created <strong>" + tInfo.label + " " + escapeHtml(def.name) + " (" + tInfo.mult + "×)</strong>!", "legendary");
    recalcStats();
    dirtyUI = true;
    return true;
  }

  function fuseAllPossible() {
    let fusedCount = 0;
    let progress = true;
    while (progress) {
      progress = false;
      for (let t = 0; t < 3; t++) {
        for (let i = 0; i < DATA.PETS.length; i++) {
          const defId = DATA.PETS[i].id;
          const cnt = state.pets.filter(function (p) { return p.defId === defId && p.tier === t; }).length;
          if (cnt >= 3) {
            if (fusePetsGroup(defId, t)) {
              fusedCount++;
              progress = true;
            }
          }
        }
      }
    }
    if (fusedCount === 0) {
      showToast("Need 3 identical pets of the same tier to fuse into ★ Golden / ★★ Rainbow / ★★★ Cosmic!", "");
    }
  }

  // =========================================================================
  // LOOTBOXES, GEAR LOADOUT, UPGRADING & AUTO-SALVAGE
  // =========================================================================
  function getAdjustedBoxWeights(boxDef) {
    const luck = computed.lootLuck || 1;
    const out = {};
    let total = 0;
    DATA.RARITY_ORDER.forEach(function (r, idx) {
      const base = boxDef.weights[r] || 0;
      if (base <= 0) {
        out[r] = 0;
        return;
      }
      const factor = idx === 0 ? 1 / Math.pow(luck, 0.45) : idx === 1 ? 1 / Math.pow(luck, 0.15) : Math.pow(luck, 0.35 * (idx - 1));
      out[r] = base * factor;
      total += out[r];
    });
    const pct = {};
    DATA.RARITY_ORDER.forEach(function (r) {
      pct[r] = total > 0 ? (out[r] / total) * 100 : 0;
    });
    return pct;
  }

  function generateGearItem(boxDef) {
    const pct = getAdjustedBoxWeights(boxDef);
    let roll = Math.random() * 100;
    let rarity = "common";
    for (let i = 0; i < DATA.RARITY_ORDER.length; i++) {
      const r = DATA.RARITY_ORDER[i];
      roll -= pct[r];
      if (roll <= 0 && pct[r] > 0) {
        rarity = r;
        break;
      }
    }

    const slots = ["collar", "claws", "aura"];
    const slot = slots[Math.floor(Math.random() * slots.length)];
    const names = DATA.GEAR_TEMPLATES[slot][rarity];
    const name = names[Math.floor(Math.random() * names.length)];
    const rMult = DATA.RARITIES[rarity].mult;
    const m = rMult * (0.9 + Math.random() * 0.25);

    const stats = {};
    if (slot === "collar") {
      stats.ppMult = +(0.22 * m).toFixed(2);
      stats.passivePctAdd = +(0.35 * Math.pow(m, 0.65)).toFixed(2);
      if (DATA.RARITY_ORDER.indexOf(rarity) >= 3) {
        stats.acMult = +(0.18 * m).toFixed(2);
      }
    } else if (slot === "claws") {
      stats.energyMult = +(0.45 * m).toFixed(2);
      stats.ppMult = +(0.15 * m).toFixed(2);
    } else {
      stats.runeLuck = +(0.22 * m).toFixed(2);
      stats.lootLuck = +(0.20 * m).toFixed(2);
      stats.energyMult = +(0.25 * m).toFixed(2);
    }

    return {
      uid: "g_" + (state.nextUid++),
      slot: slot,
      rarity: rarity,
      name: name,
      level: 0,
      stats: stats
    };
  }

  function openLootbox(boxId, count, isAuto, fromWorldPad) {
    const boxDef = DATA.getBoxDef(boxId);
    if (!boxDef) return { opened: 0, bestItem: null, salvaged: 0, scrapGained: 0 };

    let opened = 0;
    let salvaged = 0;
    let scrapGained = 0;
    let bestRarityIdx = -1;
    let bestItem = null;
    const keptItems = [];
    const salvageThreshold = state.autoSalvage === "none" ? -1 : DATA.RARITY_ORDER.indexOf(state.autoSalvage);

    for (let i = 0; i < count; i++) {
      if (!spendCurrency(boxDef.currency, boxDef.cost)) break;
      opened++;
      state.stats.boxesOpened++;
      const item = generateGearItem(boxDef);
      const rIdx = DATA.RARITY_ORDER.indexOf(item.rarity);
      if (rIdx > bestRarityIdx) {
        bestRarityIdx = rIdx;
        bestItem = item;
      }

      if (salvageThreshold > 0 && rIdx < salvageThreshold) {
        salvaged++;
        const sGain = DATA.RARITIES[item.rarity].scrap;
        state.scrap += sGain;
        scrapGained += sGain;
      } else {
        state.gear.push(item);
        keptItems.push(item);
      }
    }

    if (opened === 0) return { opened: 0, bestItem: null, salvaged: 0, scrapGained: 0 };

    if (state.gear.length > 120) autoTrimExcessGear();

    let playedFanfare = false;
    if (!isAuto) {
      lastUnboxBatch = keptItems.slice(0, 12);
      if (keptItems.length === 0 && salvaged > 0) {
        lastUnboxBatch = [{ salvagedSummary: true, count: salvaged, scrap: scrapGained }];
      }
      if (bestItem) {
        AUDIO.playRarityFanfare(bestItem.rarity, "loot");
        playedFanfare = true;
      }
    }

    if (bestItem && bestRarityIdx >= 4) {
      const rInfo = DATA.RARITIES[bestItem.rarity];
      if (!fromWorldPad) {
        WORLD.spawnLootPillar(boxId, rInfo.color, "🎁 " + bestItem.name + " (" + rInfo.name + ")");
      }
      if (!playedFanfare) AUDIO.playRarityFanfare(bestItem.rarity, isAuto ? "auto" : "loot");
      showToast(
        "<strong>🎁 " + rInfo.name.toUpperCase() + " GEAR!</strong> " + escapeHtml(bestItem.name) +
        "<br><span class='muted-xs'>" + formatBonusMap(bestItem.stats) + "</span>",
        bestItem.rarity
      );
    }

    recalcStats();
    dirtyUI = true;
    return { opened: opened, bestItem: bestItem, salvaged: salvaged, scrapGained: scrapGained };
  }

  function autoTrimExcessGear() {
    const unequipped = state.gear.filter(function (g) { return !findPetHoldingGear(g.uid); });
    unequipped.sort(function (a, b) { return scoreGear(a) - scoreGear(b); });
    while (state.gear.length > 90 && unequipped.length > 0) {
      const victim = unequipped.shift();
      state.scrap += DATA.RARITIES[victim.rarity].scrap;
      state.gear = state.gear.filter(function (x) { return x.uid !== victim.uid; });
    }
  }

  function equipGearOnPet(petUid, slot, gearUid) {
    const pet = getPetByUid(petUid);
    if (!pet) return;
    if (gearUid === null) {
      pet.gear[slot] = null;
    } else {
      const holder = findPetHoldingGear(gearUid);
      if (holder) {
        if (holder.gear.collar === gearUid) holder.gear.collar = null;
        if (holder.gear.claws === gearUid) holder.gear.claws = null;
        if (holder.gear.aura === gearUid) holder.gear.aura = null;
      }
      pet.gear[slot] = gearUid;
    }
    AUDIO.playBuy();
    recalcStats();
    dirtyUI = true;
  }

  function autoEquipBestLoadout() {
    const activePets = state.pets.filter(function (p) { return p.equipped; });
    if (activePets.length === 0) {
      showToast("Hatch and equip a Pet first (walk North to the Starlight Egg Incubator for your Starter Kitten!).", "");
      return;
    }
    state.pets.forEach(function (p) {
      p.gear = { collar: null, claws: null, aura: null };
    });
    ["collar", "claws", "aura"].forEach(function (slot) {
      const candidates = state.gear
        .filter(function (g) { return g.slot === slot; })
        .sort(function (a, b) { return scoreGear(b) - scoreGear(a); });
      for (let i = 0; i < activePets.length && i < candidates.length; i++) {
        activePets[i].gear[slot] = candidates[i].uid;
      }
    });
    AUDIO.playBuy();
    recalcStats();
    dirtyUI = true;
    showToast("<strong>⚡ Best Loadout Equipped!</strong> Your trailing Pets now wear your strongest Collars, Claws &amp; Auras!", "");
  }

  function getGearUpgradeCost(item) {
    const base = DATA.RARITIES[item.rarity].scrap * 2;
    return Math.round(base * Math.pow(1.65, item.level));
  }

  function upgradeGear(gearUid) {
    const item = getGearByUid(gearUid);
    if (!item || item.level >= 10) return false;
    const cost = getGearUpgradeCost(item);
    if (state.scrap < cost) return false;
    state.scrap -= cost;
    item.level++;
    AUDIO.playBuy();
    recalcStats();
    dirtyUI = true;
    return true;
  }

  function salvageGear(gearUid) {
    const item = getGearByUid(gearUid);
    if (!item) return;
    const holder = findPetHoldingGear(gearUid);
    if (holder) {
      if (holder.gear.collar === gearUid) holder.gear.collar = null;
      if (holder.gear.claws === gearUid) holder.gear.claws = null;
      if (holder.gear.aura === gearUid) holder.gear.aura = null;
    }
    const scrap = Math.round(DATA.RARITIES[item.rarity].scrap * (1 + item.level * 0.5));
    state.scrap += scrap;
    state.gear = state.gear.filter(function (g) { return g.uid !== gearUid; });
    AUDIO.playClick(false);
    recalcStats();
    dirtyUI = true;
  }

  function salvageAllUnequipped() {
    let cnt = 0;
    let totalScrap = 0;
    state.gear = state.gear.filter(function (item) {
      if (findPetHoldingGear(item.uid)) return true;
      cnt++;
      totalScrap += Math.round(DATA.RARITIES[item.rarity].scrap * (1 + item.level * 0.5));
      return false;
    });
    if (cnt === 0) {
      showToast("No unequipped gear to salvage.", "");
      return;
    }
    state.scrap += totalScrap;
    AUDIO.playBuy();
    recalcStats();
    dirtyUI = true;
    showToast("<strong>♻ Salvaged " + cnt + " items</strong> for <strong>+" + fmt(totalScrap) + " Star Scrap</strong>!", "");
  }

  // =========================================================================
  // AUTOMATION RUNNER (PREVIOUS-LAYER AUTOMATION)
  // =========================================================================
  function runAutomations(dt) {
    const speed = computed.autoSpeedMult;
    const pu = state.prestigeUpg;
    const au = state.ascensionUpg;
    const vu = state.voidUpg;

    if (state.auto.harvest && (pu.p_autoharvest || 0) >= 1) {
      const rate = (2 + pu.p_autoharvest * 2) * speed;
      autoTimers.harvest += dt;
      if (autoTimers.harvest >= 1 / Math.max(1, rate)) {
        autoTimers.harvest = 0;
        harvestCore(undefined, undefined, true);
      }
    }

    if (state.auto.buyL1 && (pu.p_autobuy_l1 || 0) >= 1) {
      autoTimers.buyL1 += dt * speed;
      if (autoTimers.buyL1 >= 0.35) {
        autoTimers.buyL1 = 0;
        let boughtAny = false;
        DATA.FLUX_UPGRADES.forEach(function (u) {
          if (buyUpgrade("flux", u.id, true)) boughtAny = true;
        });
        for (let i = DATA.GENERATORS.length - 1; i >= 0; i--) {
          if (buyGenerator(DATA.GENERATORS[i].id, "max")) boughtAny = true;
        }
        if (boughtAny) recalcStats();
      }
    }

    if (state.auto.buyL2 && (au.a_autobuy_l2 || 0) >= 1) {
      autoTimers.buyL2 += dt * speed;
      if (autoTimers.buyL2 >= 0.5) {
        autoTimers.buyL2 = 0;
        DATA.PRESTIGE_UPGRADES.forEach(function (u) {
          buyUpgrade("prestige", u.id, true);
        });
      }
    }

    if (state.auto.buyL3 && (vu.v_autobuy_l3 || 0) >= 1) {
      autoTimers.buyL3 += dt * speed;
      if (autoTimers.buyL3 >= 0.6) {
        autoTimers.buyL3 = 0;
        DATA.ASCENSION_UPGRADES.forEach(function (u) {
          buyUpgrade("ascension", u.id, true);
        });
      }
    }

    if (state.auto.prestige && (au.a_autoprestige || 0) >= 1) {
      autoTimers.prestige += dt;
      if (autoTimers.prestige >= 1.5) {
        autoTimers.prestige = 0;
        const target = D.max(10, state.pp.mul(state.auto.prestigeMult || 2));
        if (computed.rawPendingPP.floor().gte(target)) {
          doPrestige(true);
        }
      }
    }

    if (state.auto.ascend && (vu.v_autoascend || 0) >= 1) {
      autoTimers.ascend += dt;
      if (autoTimers.ascend >= 2.0) {
        autoTimers.ascend = 0;
        const target = D.max(5, state.ac.mul(state.auto.ascendMult || 2));
        if (computed.rawPendingAC.floor().gte(target)) {
          doAscension(true);
        }
      }
    }

    if (state.auto.rollRunes && (pu.p_altar2 || 0) >= 1) {
      autoTimers.rollRunes += dt * speed;
      if (autoTimers.rollRunes >= 0.85) {
        autoTimers.rollRunes = 0;
        const batch = computed.hasBulk25 ? 5 : 1;
        rollAltar(state.auto.rollAltar || "basic", batch, true, false);
      }
    }

    if (state.auto.openBoxes && (pu.p_autoloot || 0) >= 1) {
      autoTimers.openBoxes += dt * speed;
      if (autoTimers.openBoxes >= 1.2) {
        autoTimers.openBoxes = 0;
        const batch = computed.hasBulk25 ? 5 : 1;
        openLootbox(state.auto.openBoxId || "bronze_crate", batch, true, false);
      }
    }
  }

  // =========================================================================
  // MODAL CONTROLLER
  // =========================================================================
  const MODAL_IDS = {
    pets: "modalPets",
    runes: "modalRunes",
    gear: "modalGear",
    upgrades: "modalUpgrades",
    auto: "autoDrawer"
  };

  function closeAllModals() {
    Object.keys(MODAL_IDS).forEach(function (k) {
      const el = document.getElementById(MODAL_IDS[k]);
      if (el) el.classList.add("hidden");
    });
    const eq = document.getElementById("equipModal");
    if (eq) eq.classList.add("hidden");
    const st = document.getElementById("settingsModal");
    if (st) st.classList.add("hidden");
    activeModal = null;
  }

  function openModal(name) {
    if (activeModal === name) {
      closeAllModals();
      return;
    }
    closeAllModals();
    const id = MODAL_IDS[name];
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("hidden");
    activeModal = name;
    WORLD.clearKeys();
    WORLD.handleCanvasLeave();
    renderActiveModal();
  }

  function renderActiveModal(fromDirtyUI) {
    if (activeModal === "pets") renderPetsModal();
    else if (activeModal === "runes") renderRunesModal();
    else if (activeModal === "gear") {
      // Don't destroy an open <select> dropdown in the Gear modal while user is picking Auto-Salvage
      const ae = document.activeElement;
      const modalEl = document.getElementById("modalGear");
      if (fromDirtyUI && ae && ae.tagName === "SELECT" && modalEl && modalEl.contains(ae)) return;
      renderGearModal();
    }
    else if (activeModal === "upgrades") renderUpgradesModal();
    else if (activeModal === "auto" && !fromDirtyUI) renderAutoDrawer();
  }

  // =========================================================================
  // FAST FLOATING HUD & WORLD PROMPT UPDATES
  // =========================================================================
  function updateZoneBadge(zoneId) {
    currentZoneId = zoneId;
    const zones = WORLD.getZones();
    const z = zones.find(function (x) { return x.id === zoneId; }) || zones[0];
    const nameEl = document.getElementById("hudZoneName");
    const dotEl = document.getElementById("hudZoneDot");
    const badgeEl = document.getElementById("hudZoneBadge");
    if (nameEl) nameEl.textContent = z.name;
    if (dotEl) {
      dotEl.style.background = z.color;
      dotEl.style.boxShadow = "0 0 10px " + z.color;
    }
    if (badgeEl) badgeEl.style.borderColor = z.color;

    const pills = document.querySelectorAll("#teleportPills .tp-pill");
    pills.forEach(function (p) {
      p.classList.toggle("active", p.dataset.tp === zoneId);
    });
  }

  function updateWorldTooltip(info) {
    const el = document.getElementById("worldTooltip");
    if (!el) return;
    if (!info || activeModal) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    el.style.borderTopColor = info.color || "#38bdf8";
    let html =
      '<div class="wt-head">' +
        '<span class="wt-title">' + escapeHtml(info.title) + '</span>' +
        (info.badge ? '<span class="wt-badge">' + escapeHtml(info.badge) + '</span>' : '') +
      '</div>' +
      (info.desc ? '<div class="wt-desc">' + escapeHtml(info.desc) + '</div>' : '');
    if (info.effect || info.nextEffect) {
      html += '<div class="wt-effect">' +
        escapeHtml(info.effect || "") +
        (info.nextEffect ? '<span class="wt-next">' + escapeHtml(info.nextEffect) + '</span>' : '') +
      '</div>';
    }
    html +=
      '<div class="wt-foot">' +
        '<span class="' + (info.costCls || "wt-cost-no") + '">' + escapeHtml(info.costText || "") + '</span>' +
        '<span class="wt-hint">' + escapeHtml(info.hint || "") + '</span>' +
      '</div>';
    el.innerHTML = html;

    // Position smoothly near cursor, clamped inside viewport
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const tw = el.offsetWidth || 292;
    const th = el.offsetHeight || 150;
    let left = info.x + 18;
    let top = info.y - 12;
    if (left + tw + 12 > vw) left = info.x - tw - 18;
    if (top + th + 12 > vh) top = vh - th - 12;
    if (left < 10) left = 10;
    if (top < 62) top = 62;
    el.style.left = left + "px";
    el.style.top = top + "px";
  }

  function updateWorldPrompt(data) {
    const box = document.getElementById("worldPrompt");
    if (!box) return;
    if (!data) {
      box.classList.add("hidden");
      return;
    }
    box.classList.remove("hidden");
    box.style.borderColor = data.color || "#38bdf8";
    document.getElementById("promptTitle").textContent = data.title;
    document.getElementById("promptDetail").textContent = data.detail;
    const fill = document.getElementById("promptBarFill");
    const pct = Math.max(0, Math.min(100, (data.progress || 0) * 100));
    fill.style.width = pct.toFixed(1) + "%";
    fill.style.background = data.color || "#38bdf8";
  }

  function updateFastHUD() {
    document.getElementById("statEnergy").textContent = fmt(state.energy);
    document.getElementById("statEnergyRate").textContent = "+" + fmt(computed.energyPerSec) + "/s";

    document.getElementById("statPP").textContent = fmt(state.pp);
    const ppRateEl = document.getElementById("statPPRate");
    if (computed.ppPassivePct > 0 && computed.rawPendingPP.gt(0)) {
      ppRateEl.textContent = "(+" + computed.ppPassivePct.toFixed(1) + "%/s = +" + fmt(computed.ppPerSec) + "/s)";
    } else if (computed.rawPendingPP.gte(1)) {
      ppRateEl.textContent = "Ready: +" + fmt(computed.rawPendingPP.floor(), 0) + " PP";
    } else {
      ppRateEl.textContent = "Reset at 12K ⚡";
    }

    const pillAC = document.getElementById("pillAC");
    const acUnlocked = state.totalPP.gte(30) || state.totalAC.gt(0);
    pillAC.classList.toggle("locked-soft", !acUnlocked);
    document.getElementById("statAC").textContent = fmt(state.ac);
    const acRateEl = document.getElementById("statACRate");
    if (computed.acPassivePct > 0 && computed.rawPendingAC.gt(0)) {
      acRateEl.textContent = "(+" + computed.acPassivePct.toFixed(1) + "%/s = +" + fmt(computed.acPerSec) + "/s)";
    } else if (computed.rawPendingAC.gte(1)) {
      acRateEl.textContent = "Ready: +" + fmt(computed.rawPendingAC.floor(), 0) + " AC";
    } else {
      acRateEl.textContent = "Unlocks at 1.2K PP";
    }

    const pillVE = document.getElementById("pillVE");
    const veUnlocked = state.totalAC.gte(20) || state.totalVE.gt(0);
    pillVE.classList.toggle("locked-soft", !veUnlocked);
    document.getElementById("statVE").textContent = fmt(state.ve);
    const veRateEl = document.getElementById("statVERate");
    if (computed.vePassivePct > 0 && computed.rawPendingVE.gt(0)) {
      veRateEl.textContent = "(+" + computed.vePassivePct.toFixed(1) + "%/s = +" + fmt(computed.vePerSec) + "/s)";
    } else if (computed.rawPendingVE.gte(1)) {
      veRateEl.textContent = "Ready: +" + fmt(computed.rawPendingVE.floor(), 0) + " VE";
    } else {
      veRateEl.textContent = "Unlocks at 1K AC";
    }

    document.getElementById("statScrap").textContent = fmt(state.scrap, 0);
    document.getElementById("statLuckMini").textContent = "Luck " + computed.runeLuck.toFixed(2) + "×";

    // Floating World HUD Chips
    document.getElementById("hudClickPower").textContent = "Click: +" + fmt(computed.clickPower) + " ⚡";
    document.getElementById("hudRuneLuck").textContent = "Rune Luck: " + computed.runeLuck.toFixed(2) + "×";
    document.getElementById("hudLootLuck").textContent = "Box Luck: " + computed.lootLuck.toFixed(2) + "×";
    document.getElementById("hudGlobalMult").textContent = "Mult: " + fmt(computed.globalEnergyMult) + "×";
    document.getElementById("hudSquadCount").textContent = "Squad: " + computed.equippedPets.length + " / " + computed.maxPetSlots;
    document.getElementById("hudPPPct").textContent = "PP " + computed.ppPassivePct.toFixed(1) + "%/s";
    document.getElementById("hudACPct").textContent = "AC " + computed.acPassivePct.toFixed(1) + "%/s";
    document.getElementById("hudVEPct").textContent = "VE " + computed.vePassivePct.toFixed(1) + "%/s";
    document.getElementById("hudBulkMode").textContent = "Bulk ×" + getRuneBulk();

    // Floating Milestone Guide CTA
    const cta = document.getElementById("worldQuickCta");
    if (state.eggsHatched === 0 && state.energy.gte(25)) {
      cta.classList.remove("hidden");
      cta.textContent = "🐱 Starter Kitten Ready (25 ⚡) — Warp to Pet Sanctuary!";
      cta.dataset.action = "warp_pets";
    } else if (state.stats.boxesOpened === 0 && state.eggsHatched > 0 && state.energy.gte(120)) {
      cta.classList.remove("hidden");
      cta.textContent = "🎁 Bronze Crate Ready (120 ⚡) — Warp to Lootbox Pavilion!";
      cta.dataset.action = "warp_pets";
    } else if (state.totalRolls === 0 && state.energy.gte(150)) {
      cta.classList.remove("hidden");
      cta.textContent = "◈ Rune Altar Ready (150 ⚡) — Warp to East Rune Plaza!";
      cta.dataset.action = "warp_runes";
    } else if (state.stats.prestiges === 0 && computed.rawPendingPP.gte(1)) {
      cta.classList.remove("hidden");
      cta.textContent = "✦ Prestige Ready (+" + fmt(computed.rawPendingPP.floor(), 0) + " PP) — Warp to Prestige Sanctum!";
      cta.dataset.action = "warp_prestige";
    } else {
      cta.classList.add("hidden");
    }

    // Dock Notification Dots
    document.getElementById("dotPets").classList.toggle("hidden", !(state.eggsHatched === 0 && state.energy.gte(25)));
    document.getElementById("dotLoot").classList.toggle("hidden", !(state.stats.boxesOpened === 0 && state.energy.gte(120)));
    document.getElementById("dotRunes").classList.toggle("hidden", !(state.totalRolls === 0 && state.energy.gte(150)));
    document.getElementById("dotUpgrades").classList.toggle("hidden", !(state.stats.prestiges === 0 && computed.rawPendingPP.gte(1)));

    // Active automation badge count
    let activeAutoCount = 0;
    const pu = state.prestigeUpg, au = state.ascensionUpg, vu = state.voidUpg;
    if (state.auto.harvest && pu.p_autoharvest) activeAutoCount++;
    if (state.auto.buyL1 && pu.p_autobuy_l1) activeAutoCount++;
    if (state.auto.buyL2 && au.a_autobuy_l2) activeAutoCount++;
    if (state.auto.buyL3 && vu.v_autobuy_l3) activeAutoCount++;
    if (state.auto.prestige && au.a_autoprestige) activeAutoCount++;
    if (state.auto.ascend && vu.v_autoascend) activeAutoCount++;
    if (state.auto.rollRunes && pu.p_altar2) activeAutoCount++;
    if (state.auto.openBoxes && pu.p_autoloot) activeAutoCount++;
    document.getElementById("autoActiveCount").textContent = String(activeAutoCount);
    document.getElementById("dockAutoCount").textContent = String(activeAutoCount);

    // Update reset banners & affordability inside open modal
    if (activeModal === "upgrades") {
      updateResetBanners();
      refreshModalAffordability();
    } else if (activeModal) {
      refreshModalAffordability();
    }
  }

  function updateResetBanners() {
    const pendPP = computed.rawPendingPP.floor();
    document.getElementById("ppBonusDisplay").textContent = "+" + fmt(computed.ppOwnedMult.sub(1).mul(100), 0) + "%";
    document.getElementById("pendingPPDisplay").textContent = "+" + fmt(pendPP, 0) + " PP";
    document.getElementById("nextPPInfo").textContent = pendPP.gte(1)
      ? "Run Flux: " + fmt(state.runEnergy) + " ⚡"
      : "Need " + fmt(new D(12000).sub(state.runEnergy).max(0)) + " more run ⚡";
    document.getElementById("btnDoPrestige").disabled = pendPP.lt(1);
    document.getElementById("ppPassiveDetail").textContent =
      "Passive %/s: " + computed.ppPassivePct.toFixed(1) + "%/s of pending PP = +" + fmt(computed.ppPerSec) + " PP/s";
    document.getElementById("layerBtnPrestige").classList.toggle("ready-glow", pendPP.gte(1) && state.stats.prestiges === 0);

    const pendAC = computed.rawPendingAC.floor();
    document.getElementById("acBonusDisplay").textContent = fmt(computed.acOwnedMult) + "×";
    document.getElementById("pendingACDisplay").textContent = "+" + fmt(pendAC, 0) + " AC";
    document.getElementById("nextACInfo").textContent = pendAC.gte(1)
      ? "Run PP: " + fmt(state.runPP)
      : "Need " + fmt(new D(1200).sub(state.runPP).max(0)) + " more run PP";
    document.getElementById("btnDoAscension").disabled = pendAC.lt(1);
    document.getElementById("acPassiveDetail").textContent =
      "Passive %/s: " + computed.acPassivePct.toFixed(1) + "%/s of pending AC = +" + fmt(computed.acPerSec) + " AC/s";

    const pendVE = computed.rawPendingVE.floor();
    document.getElementById("veBonusDisplay").textContent = fmt(computed.veOwnedMult) + "×";
    document.getElementById("pendingVEDisplay").textContent = "+" + fmt(pendVE, 0) + " VE";
    document.getElementById("nextVEInfo").textContent = pendVE.gte(1)
      ? "Run AC: " + fmt(state.runAC)
      : "Need " + fmt(new D(1000).sub(state.runAC).max(0)) + " more run AC";
    document.getElementById("btnDoVoid").disabled = pendVE.lt(1);
    document.getElementById("vePassiveDetail").textContent =
      "Passive %/s: " + computed.vePassivePct.toFixed(1) + "%/s of pending VE = +" + fmt(computed.vePerSec) + " VE/s";
  }

  function refreshModalAffordability() {
    if (activeModal === "upgrades") {
      if (activeLayer === "flux") {
        DATA.GENERATORS.forEach(function (g) {
          const btn = document.getElementById("buyGen_" + g.id);
          const card = document.getElementById("cardGen_" + g.id);
          if (!btn || !card) return;
          const info = getGenBulkInfo(g, state.gens[g.id] || 0, buyMode, state.energy);
          btn.disabled = !info.canBuy;
          btn.classList.toggle("can-buy", info.canBuy);
          card.classList.toggle("affordable", info.canBuy);
          btn.textContent = "Buy ×" + fmt(info.count, 0) + " — " + fmt(info.cost) + " ⚡";
        });
        DATA.FLUX_UPGRADES.forEach(function (u) {
          updateUpgBtnState("flux", u, state.fluxUpg[u.id] || 0, state.energy, "⚡", "can-buy");
        });
      } else if (activeLayer === "prestige") {
        DATA.PRESTIGE_UPGRADES.forEach(function (u) {
          updateUpgBtnState("prestige", u, state.prestigeUpg[u.id] || 0, state.pp, "✦ PP", "can-buy-prestige");
        });
      } else if (activeLayer === "ascension") {
        DATA.ASCENSION_UPGRADES.forEach(function (u) {
          updateUpgBtnState("ascension", u, state.ascensionUpg[u.id] || 0, state.ac, "❖ AC", "can-buy-ascension");
        });
      } else if (activeLayer === "void") {
        DATA.VOID_UPGRADES.forEach(function (u) {
          updateUpgBtnState("void", u, state.voidUpg[u.id] || 0, state.ve, "◎ VE", "can-buy-void");
        });
      }
    } else if (activeModal === "runes") {
      DATA.RUNE_ALTARS.forEach(function (a) {
        const unlocked = isAltarUnlocked(a);
        const bal = getCurrency(a.currency);
        [1, 5, 25].forEach(function (n) {
          const btn = document.getElementById("rollBtn_" + a.id + "_" + n);
          if (!btn) return;
          btn.disabled = !(unlocked && (n < 25 || computed.hasBulk25) && bal.gte(new D(a.cost).mul(n)));
        });
      });
    } else if (activeModal === "pets") {
      DATA.PET_EGGS.forEach(function (e) {
        const bal = getCurrency(e.currency);
        const c1 = getEggCost(e);
        const b1 = document.getElementById("hatchBtn_" + e.id + "_1");
        const b5 = document.getElementById("hatchBtn_" + e.id + "_5");
        if (b1) b1.disabled = bal.lt(c1);
        if (b5) b5.disabled = bal.lt(new D(e.cost).mul(5));
      });
    } else if (activeModal === "gear") {
      DATA.LOOTBOXES.forEach(function (b) {
        const bal = getCurrency(b.currency);
        [1, 5, 25].forEach(function (n) {
          const btn = document.getElementById("boxBtn_" + b.id + "_" + n);
          if (!btn) return;
          btn.disabled = !((n < 25 || computed.hasBulk25) && bal.gte(new D(b.cost).mul(n)));
        });
      });
    }
  }

  function updateUpgBtnState(layer, u, lvl, budget, icon, buyCls) {
    const btn = document.getElementById("buyUpg_" + layer + "_" + u.id);
    const card = document.getElementById("cardUpg_" + layer + "_" + u.id);
    if (!btn || !card) return;
    if (lvl >= u.maxLevel) {
      btn.disabled = true;
      btn.className = "card-buy-btn";
      btn.textContent = "✓ MAXED";
      card.classList.add("maxed");
      card.classList.remove("affordable");
    } else {
      const cost = getUpgCost(u, lvl);
      const can = budget.gte(cost);
      btn.disabled = !can;
      btn.className = "card-buy-btn" + (can ? " " + buyCls : "");
      card.classList.toggle("affordable", can);
      btn.textContent = "Upgrade — " + fmt(cost) + " " + icon;
    }
  }

  // =========================================================================
  // MODAL CONTENT RENDERERS
  // =========================================================================
  function renderAutoDrawer() {
    const grid = document.getElementById("autoGrid");
    if (!grid) return;
    const pu = state.prestigeUpg, au = state.ascensionUpg, vu = state.voidUpg;

    const routines = [
      { key: "harvest", title: "🤖 Auto-Harvest Core", unlocked: (pu.p_autoharvest || 0) >= 1, req: "Unlock on Prestige Island", extra: "Rate: " + ((2 + (pu.p_autoharvest || 0) * 2) * computed.autoSpeedMult).toFixed(1) + "/s" },
      { key: "buyL1", title: "⚡ Auto-Buy Layer 1 (Flux)", unlocked: (pu.p_autobuy_l1 || 0) >= 1, req: "Unlock on Prestige Island", extra: "Buys Generators & Flux Upgrades" },
      { key: "buyL2", title: "✦ Auto-Buy Layer 2 (Prestige)", unlocked: (au.a_autobuy_l2 || 0) >= 1, req: "Unlock on Ascension Island", extra: "Buys all Prestige Upgrades" },
      { key: "buyL3", title: "❖ Auto-Buy Layer 3 (Ascension)", unlocked: (vu.v_autobuy_l3 || 0) >= 1, req: "Unlock on Singularity Island", extra: "Buys all Ascension Upgrades" },
      { key: "prestige", title: "🔄 Auto-Prestige", unlocked: (au.a_autoprestige || 0) >= 1, req: "Unlock on Ascension Island", extra: "Triggers at ≥ 2× current PP" },
      { key: "ascend", title: "🌀 Auto-Ascend", unlocked: (vu.v_autoascend || 0) >= 1, req: "Unlock on Singularity Island", extra: "Triggers at ≥ 2× current AC" },
      { key: "rollRunes", title: "◈ Auto-Roll Runes", unlocked: (pu.p_altar2 || 0) >= 1, req: "Unlock Arcane Obelisk (PP)", selectType: "altar" },
      { key: "openBoxes", title: "🎁 Auto-Open Lootboxes", unlocked: (pu.p_autoloot || 0) >= 1, req: "Unlock Auto-Lootbox (PP)", selectType: "box" }
    ];

    grid.innerHTML = routines.map(function (r) {
      const on = r.unlocked && !!state.auto[r.key];
      let subHtml = '<div class="auto-sub-row">' + (r.unlocked ? escapeHtml(r.extra || "") : "🔒 " + escapeHtml(r.req)) + "</div>";
      if (r.unlocked && r.selectType === "altar") {
        subHtml =
          '<div class="auto-sub-row">Target: <select class="glass-select" data-auto-select="rollAltar">' +
          '<option value="basic"' + (state.auto.rollAltar === "basic" ? " selected" : "") + ">Basic Pedestal (⚡)</option>" +
          '<option value="arcane"' + (state.auto.rollAltar === "arcane" ? " selected" : "") + ">Arcane Obelisk (PP)</option>" +
          ((au.a_altar3 || 0) >= 1 ? '<option value="singularity"' + (state.auto.rollAltar === "singularity" ? " selected" : "") + ">Singularity Altar (AC)</option>" : "") +
          "</select></div>";
      } else if (r.unlocked && r.selectType === "box") {
        subHtml =
          '<div class="auto-sub-row">Target: <select class="glass-select" data-auto-select="openBoxId">' +
          DATA.LOOTBOXES.map(function (b) {
            return '<option value="' + b.id + '"' + (state.auto.openBoxId === b.id ? " selected" : "") + ">" + b.name + "</option>";
          }).join("") +
          "</select></div>";
      }
      return (
        '<div class="auto-card ' + (r.unlocked ? "unlocked" : "locked") + (on ? " active" : "") + '">' +
          '<div class="auto-card-top">' +
            '<span class="auto-card-title">' + r.title + "</span>" +
            '<button class="auto-toggle ' + (on ? "on" : "") + '" data-auto-key="' + r.key + '"' + (r.unlocked ? "" : " disabled") + ">" + (on ? "ON" : "OFF") + "</button>" +
          "</div>" +
          subHtml +
        "</div>"
      );
    }).join("");
  }

  function renderUpgradesModal() {
    updateResetBanners();
    const genWrap = document.getElementById("generatorsList");
    genWrap.innerHTML = DATA.GENERATORS.map(function (g) {
      const owned = state.gens[g.id] || 0;
      const info = getGenBulkInfo(g, owned, buyMode, state.energy);
      const eachProd = new D(g.baseProd).mul(computed.genOverclock).mul(computed.globalEnergyMult);
      const totProd = eachProd.mul(owned);
      return (
        '<div class="game-card ' + (info.canBuy ? "affordable" : "") + '" id="cardGen_' + g.id + '">' +
          '<div class="card-top">' +
            '<div class="card-title-row">' +
              '<div class="card-icon">' + g.icon + "</div>" +
              '<div><div class="card-name">' + escapeHtml(g.name) + '</div><div class="muted-xs">+' + fmt(eachProd) + "/s each</div></div>" +
            "</div>" +
            '<span class="card-count">×' + fmt(owned, 0) + "</span>" +
          "</div>" +
          '<div class="card-desc">' + escapeHtml(g.desc) + "</div>" +
          '<div class="card-stat-line">Output: +' + fmt(totProd) + " ⚡/s</div>" +
          '<button class="card-buy-btn ' + (info.canBuy ? "can-buy" : "") + '" id="buyGen_' + g.id + '" data-buy-gen="' + g.id + '"' + (info.canBuy ? "" : " disabled") + ">" +
            "Buy ×" + fmt(info.count, 0) + " — " + fmt(info.cost) + " ⚡" +
          "</button>" +
        "</div>"
      );
    }).join("");

    renderUpgradeGrid("flux", DATA.FLUX_UPGRADES, state.fluxUpg, state.energy, "⚡", "can-buy", "fluxUpgradesList");
    renderUpgradeGrid("prestige", DATA.PRESTIGE_UPGRADES, state.prestigeUpg, state.pp, "✦ PP", "can-buy-prestige", "prestigeUpgradesList");
    renderUpgradeGrid("ascension", DATA.ASCENSION_UPGRADES, state.ascensionUpg, state.ac, "❖ AC", "can-buy-ascension", "ascensionUpgradesList");
    renderUpgradeGrid("void", DATA.VOID_UPGRADES, state.voidUpg, state.ve, "◎ VE", "can-buy-void", "voidUpgradesList");
  }

  function renderUpgradeGrid(layer, list, map, budget, icon, buyCls, containerId) {
    const wrap = document.getElementById(containerId);
    if (!wrap) return;
    wrap.innerHTML = list.map(function (u) {
      const lvl = map[u.id] || 0;
      const maxed = lvl >= u.maxLevel;
      const cost = getUpgCost(u, lvl);
      const can = !maxed && budget.gte(cost);
      return (
        '<div class="game-card ' + (maxed ? "maxed" : can ? "affordable" : "") + '" id="cardUpg_' + layer + "_" + u.id + '">' +
          '<div class="card-top">' +
            '<div class="card-title-row">' +
              '<div class="card-icon">' + u.icon + "</div>" +
              '<div><div class="card-name">' + escapeHtml(u.name) + "</div></div>" +
            "</div>" +
            '<span class="card-count">Lv ' + lvl + "/" + u.maxLevel + "</span>" +
          "</div>" +
          '<div class="card-desc">' + escapeHtml(u.desc) + "</div>" +
          '<div class="card-stat-line">Effect: ' + escapeHtml(u.statText(lvl)) + "</div>" +
          '<button class="card-buy-btn ' + (can ? buyCls : "") + '" id="buyUpg_' + layer + "_" + u.id + '" data-buy-upg="' + layer + ":" + u.id + '"' + (can ? "" : " disabled") + ">" +
            (maxed ? "✓ MAXED" : "Upgrade — " + fmt(cost) + " " + icon) +
          "</button>" +
        "</div>"
      );
    }).join("");
  }

  function renderRunesModal() {
    document.getElementById("runeLuckStat").textContent = computed.runeLuck.toFixed(2) + "×";
    document.getElementById("runeRollsStat").textContent = fmt(state.totalRolls, 0);
    document.getElementById("runeDiscoveredStat").textContent = computed.runesDiscovered + " / " + DATA.RUNES.length;
    document.getElementById("runePowerStat").textContent = computed.runePowerMult.toFixed(1) + "×";

    const summaryEl = document.getElementById("runeActiveSummary");
    if (summaryEl) {
      if (computed.runesDiscovered === 0) {
        summaryEl.innerHTML = '<span class="muted-sm">Roll any Rune on East Island to start stacking permanent bonuses — <strong>every discovered Rune is automatically active at the same time!</strong></span>';
      } else {
        const totals = {};
        Object.keys(computed.runeTotals).forEach(function (k) {
          if (computed.runeTotals[k] > 0) totals[k] = computed.runeTotals[k];
        });
        summaryEl.innerHTML =
          '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">' +
            '<span class="rarity-pill" style="color:#34d399;">✦ ALL ' + computed.runesDiscovered + ' DISCOVERED RUNES ACTIVE (' + computed.runePowerMult.toFixed(1) + '× POWER)</span>' +
            '<span class="card-stat-line" style="font-size:0.78rem;">' + escapeHtml(formatBonusMap(totals)) + '</span>' +
          '</div>';
      }
    }

    const altarWrap = document.getElementById("runeAltarsGrid");
    altarWrap.innerHTML = DATA.RUNE_ALTARS.map(function (a, idx) {
      const unlocked = isAltarUnlocked(a);
      const bal = getCurrency(a.currency);
      const previewRunes = a.runes.map(function (id) { return DATA.getRuneDef(id); });
      const topRune = previewRunes[previewRunes.length - 1];
      const topEff = Math.max(1.25, topRune.odds / computed.runeLuck);
      const autoOn = state.auto.rollRunes && state.auto.rollAltar === a.id;

      return (
        '<div class="altar-card altar-' + (idx + 1) + (unlocked ? "" : " locked") + '">' +
          '<div class="card-top">' +
            '<div>' +
              '<div class="card-name" style="color:' + a.color + '">' + a.short + ": " + escapeHtml(a.name) + "</div>" +
              '<div class="muted-xs">Cost: ' + fmt(a.cost, 0) + " " + currencyIcon(a.currency) + " / roll</div>" +
            "</div>" +
            (unlocked && (state.prestigeUpg.p_altar2 || 0) >= 1
              ? '<button class="auto-toggle ' + (autoOn ? "on" : "") + '" data-altar-auto="' + a.id + '">Auto ' + (autoOn ? "ON" : "OFF") + "</button>"
              : '<span class="card-count">' + (unlocked ? "Open" : "Locked") + "</span>") +
          "</div>" +
          '<div class="muted-xs">Top Drop: <strong class="rarity-' + topRune.rarity + '">' + topRune.glyph + " " + escapeHtml(topRune.name) + "</strong> (" + fmtOdds(topRune.odds) + " → <strong>" + fmtOdds(topEff) + "</strong>)</div>" +
          (unlocked
            ? '<div class="roll-btn-row">' +
                '<button class="btn-accent btn-xs" id="rollBtn_' + a.id + '_1" data-roll-altar="' + a.id + ':1"' + (bal.lt(a.cost) ? " disabled" : "") + ">Roll ×1</button>" +
                '<button class="btn-accent btn-xs" id="rollBtn_' + a.id + '_5" data-roll-altar="' + a.id + ':5"' + (bal.lt(new D(a.cost).mul(5)) ? " disabled" : "") + ">Roll ×5</button>" +
                '<button class="btn-secondary btn-xs" id="rollBtn_' + a.id + '_25" data-roll-altar="' + a.id + ':25"' + (!computed.hasBulk25 || bal.lt(new D(a.cost).mul(25)) ? " disabled" : "") + ">" + (computed.hasBulk25 ? "Roll ×25" : "🔒 ×25") + "</button>" +
              "</div>"
            : '<div class="muted-xs">🔒 ' + escapeHtml(a.unlockDesc) + "</div>") +
        "</div>"
      );
    }).join("");

    const feed = document.getElementById("runeRollFeed");
    if (state.recentRolls.length === 0) {
      feed.innerHTML = '<span class="muted-xs">Stand on a Rune Pedestal or roll an altar to discover your first Rune!</span>';
    } else {
      feed.innerHTML = '<span class="muted-xs">Recent:</span>' + state.recentRolls.map(function (rr) {
        return '<span class="roll-chip rarity-' + rr.rarity + '">' + rr.glyph + " " + escapeHtml(rr.name) + " (" + fmtOdds(rr.odds) + ")</span>";
      }).join("");
    }

    const idxWrap = document.getElementById("runeIndexGrid");
    idxWrap.innerHTML = DATA.RUNES.map(function (r) {
      const cnt = state.runeCounts[r.id] || 0;
      const disc = cnt > 0;
      const effN = Math.max(1.25, r.odds / computed.runeLuck);
      const stack = disc ? Math.log2(1 + cnt) * computed.runePowerMult : computed.runePowerMult;
      const scaled = {};
      Object.keys(r.bonuses).forEach(function (k) { scaled[k] = r.bonuses[k] * stack; });

      return (
        '<div class="rune-card rarity-' + r.rarity + (disc ? " equipped" : " undiscovered") + '">' +
          '<div class="card-top">' +
            '<strong>' + r.glyph + " " + escapeHtml(r.name) + "</strong>" +
            '<span class="rarity-pill">' + DATA.RARITIES[r.rarity].name + "</span>" +
          "</div>" +
          '<div class="rune-odds-line">' +
            '<span>Base: ' + fmtOdds(r.odds) + "</span>" +
            '<span class="txt-cyan">Live: ' + fmtOdds(effN) + "</span>" +
          "</div>" +
          '<div class="muted-xs">Owned: <strong>×' + fmt(cnt, 0) + "</strong>" + (disc ? " • <span class='txt-green'>✦ ACTIVE</span>" : "") + "</div>" +
          '<div class="card-stat-line" style="font-size:0.7rem;">' + (disc ? formatBonusMap(scaled) : "1st drop: " + formatBonusMap(scaled)) + "</div>" +
          '<div class="muted-xs">Altar: ' + escapeHtml(DATA.getAltarDef(r.altar).short) + "</div>" +
        "</div>"
      );
    }).join("");
  }

  function renderPetsModal() {
    document.getElementById("petSquadStat").textContent = computed.equippedPets.length + " / " + computed.maxPetSlots;
    document.getElementById("petOwnedStat").textContent = String(state.pets.length);
    document.getElementById("petGearPowerStat").textContent = "+" + fmt(computed.totalGearScore, 0) + " pts";

    const squadWrap = document.getElementById("activeSquadGrid");
    let squadHtml = "";
    for (let i = 0; i < computed.maxPetSlots; i++) {
      const pet = computed.equippedPets[i];
      if (!pet) {
        squadHtml +=
          '<div class="pet-squad-card empty-slot">' +
            '<div style="font-size:1.6rem;">🐾</div>' +
            '<strong>Active Slot #' + (i + 1) + "</strong>" +
            '<p class="muted-xs">Hatch an Egg below or stand on the Starlight Egg Incubator on North Island!</p>' +
          "</div>";
        continue;
      }
      const def = DATA.getPetDef(pet.defId);
      const tInfo = DATA.PET_TIERS[pet.tier];
      const scaled = {};
      Object.keys(def.bonuses).forEach(function (k) { scaled[k] = def.bonuses[k] * tInfo.mult; });

      const slotsHtml = ["collar", "claws", "aura"].map(function (slot) {
        const sDef = DATA.GEAR_SLOTS[slot];
        const item = getGearByUid(pet.gear[slot]);
        if (item) {
          return (
            '<button class="equip-slot-btn has-item rarity-' + item.rarity + '" data-open-equip="' + pet.uid + ":" + slot + '">' +
              '<span class="equip-slot-label">' + sDef.icon + " " + sDef.short + "</span>" +
              '<span class="equip-slot-name">' + escapeHtml(item.name) + (item.level > 0 ? " +" + item.level : "") + "</span>" +
            "</button>"
          );
        }
        return (
          '<button class="equip-slot-btn" data-open-equip="' + pet.uid + ":" + slot + '">' +
            '<span class="equip-slot-label">' + sDef.icon + " " + sDef.short + "</span>" +
            '<span class="equip-slot-name muted-xs">+ Equip</span>' +
          "</button>"
        );
      }).join("");

      squadHtml +=
        '<div class="pet-squad-card rarity-' + def.rarity + '">' +
          '<div class="pet-head">' +
            '<div class="pet-avatar">' + DATA.getPetSvg(def) + "</div>" +
            '<div class="pet-info">' +
              '<div class="pet-name-row">' +
                '<strong>' + escapeHtml(def.name) + "</strong>" +
                '<span class="pet-tier-badge ' + tInfo.cls + '">' + tInfo.label + " " + tInfo.mult + "×</span>" +
              "</div>" +
              '<div class="card-stat-line" style="font-size:0.7rem;margin-top:3px;">' + escapeHtml(formatBonusMap(scaled)) + "</div>" +
            "</div>" +
            '<button class="btn-ghost btn-xs" data-toggle-pet="' + pet.uid + '" title="Unequip from squad">✕</button>' +
          "</div>" +
          '<div class="loadout-row">' + slotsHtml + "</div>" +
        "</div>";
    }
    squadWrap.innerHTML = squadHtml;

    const eggWrap = document.getElementById("petEggsGrid");
    eggWrap.innerHTML = DATA.PET_EGGS.map(function (e) {
      const c1 = getEggCost(e);
      const bal = getCurrency(e.currency);
      const isStarter = e.id === "starlight_egg" && state.eggsHatched === 0;
      const poolText = e.pool.map(function (p) {
        return DATA.getPetDef(p.id).name + " (" + p.weight + "%)";
      }).join(" • ");

      return (
        '<div class="egg-card' + (isStarter ? " starter-highlight" : "") + '">' +
          '<div class="card-top">' +
            '<div class="card-title-row">' +
              '<div class="card-icon">' + e.icon + "</div>" +
              '<div><div class="card-name">' + escapeHtml(e.name) + (isStarter ? " 🌟" : "") + '</div><div class="muted-xs">' + fmt(c1, 0) + " " + currencyIcon(e.currency) + "</div></div>" +
            "</div>" +
          "</div>" +
          '<div class="card-desc">' + escapeHtml(e.desc) + "</div>" +
          '<div class="muted-xs" style="line-height:1.3;">' + escapeHtml(poolText) + "</div>" +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:2px;">' +
            '<button class="btn-accent btn-xs" id="hatchBtn_' + e.id + '_1" data-hatch-egg="' + e.id + ':1"' + (bal.lt(c1) ? " disabled" : "") + ">Hatch ×1 (" + fmt(c1, 0) + ")</button>" +
            '<button class="btn-secondary btn-xs" id="hatchBtn_' + e.id + '_5" data-hatch-egg="' + e.id + ':5"' + (bal.lt(new D(e.cost).mul(5)) ? " disabled" : "") + ">Hatch ×5 (" + fmt(e.cost * 5, 0) + ")</button>" +
          "</div>" +
        "</div>"
      );
    }).join("");

    const rosterWrap = document.getElementById("petRosterGrid");
    if (state.pets.length === 0) {
      rosterWrap.innerHTML = '<div class="muted-sm">No pets yet! Harvest 25 ⚡ Flux Energy and hatch your guaranteed Starter Stardust Kitten!</div>';
      return;
    }

    const counts = {};
    state.pets.forEach(function (p) {
      const k = p.defId + ":" + p.tier;
      counts[k] = (counts[k] || 0) + 1;
    });

    const sortedPets = state.pets.slice().sort(function (a, b) {
      if (a.equipped !== b.equipped) return a.equipped ? -1 : 1;
      const ra = DATA.RARITY_ORDER.indexOf(DATA.getPetDef(a.defId).rarity);
      const rb = DATA.RARITY_ORDER.indexOf(DATA.getPetDef(b.defId).rarity);
      if (ra !== rb) return rb - ra;
      return b.tier - a.tier;
    });

    rosterWrap.innerHTML = sortedPets.map(function (pet) {
      const def = DATA.getPetDef(pet.defId);
      const tInfo = DATA.PET_TIERS[pet.tier];
      const dupCount = counts[pet.defId + ":" + pet.tier] || 0;
      const canFuse = pet.tier < 3 && dupCount >= 3;
      const nextTier = pet.tier < 3 ? DATA.PET_TIERS[pet.tier + 1] : null;
      const gearCount = (pet.gear.collar ? 1 : 0) + (pet.gear.claws ? 1 : 0) + (pet.gear.aura ? 1 : 0);

      return (
        '<div class="pet-roster-card rarity-' + def.rarity + '">' +
          '<div class="pet-head">' +
            '<div class="pet-avatar" style="width:42px;height:42px;">' + DATA.getPetSvg(def) + "</div>" +
            '<div class="pet-info">' +
              '<div class="pet-name-row"><strong style="font-size:0.82rem;">' + escapeHtml(def.name) + "</strong></div>" +
              '<div style="display:flex;gap:4px;margin-top:2px;flex-wrap:wrap;">' +
                '<span class="pet-tier-badge ' + tInfo.cls + '">' + tInfo.label + " " + tInfo.mult + "×</span>" +
                (gearCount > 0 ? '<span class="card-count">' + gearCount + "/3 Gear</span>" : "") +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
            '<button class="' + (pet.equipped ? "btn-ghost" : "btn-accent") + ' btn-xs" data-toggle-pet="' + pet.uid + '">' + (pet.equipped ? "Unequip" : "Equip Squad") + "</button>" +
            (canFuse ? '<button class="btn-secondary btn-xs" data-fuse-pet="' + pet.defId + ":" + pet.tier + '">✦ Fuse 3 → ' + nextTier.label + "</button>" : "") +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  function renderGearModal() {
    document.getElementById("lootLuckStat").textContent = computed.lootLuck.toFixed(2) + "×";
    document.getElementById("lootScrapStat").textContent = fmt(state.scrap, 0);
    document.getElementById("lootInvCountStat").textContent = String(state.gear.length);
    document.getElementById("autoSalvageSelect").value = state.autoSalvage || "none";

    const boxWrap = document.getElementById("lootboxesGrid");
    boxWrap.innerHTML = DATA.LOOTBOXES.map(function (b) {
      const bal = getCurrency(b.currency);
      const pct = getAdjustedBoxWeights(b);
      const oddsLine = DATA.RARITY_ORDER.filter(function (r) { return pct[r] >= 0.05; }).map(function (r) {
        return '<span class="rarity-' + r + '">' + DATA.RARITIES[r].name[0] + ": " + pct[r].toFixed(pct[r] < 1 ? 1 : 0) + "%</span>";
      }).join(" • ");
      const autoOn = state.auto.openBoxes && state.auto.openBoxId === b.id;

      return (
        '<div class="lootbox-card" style="border-color:' + b.color + '66">' +
          '<div class="card-top">' +
            '<div class="card-title-row">' +
              '<div class="card-icon" style="border-color:' + b.color + '">' + b.icon + "</div>" +
              '<div><div class="card-name">' + escapeHtml(b.name) + '</div><div class="muted-xs">' + fmt(b.cost, 0) + " " + currencyIcon(b.currency) + "</div></div>" +
            "</div>" +
            ((state.prestigeUpg.p_autoloot || 0) >= 1
              ? '<button class="auto-toggle ' + (autoOn ? "on" : "") + '" data-box-auto="' + b.id + '">Auto ' + (autoOn ? "ON" : "OFF") + "</button>"
              : "") +
          "</div>" +
          '<div class="card-desc">' + escapeHtml(b.desc) + "</div>" +
          '<div class="muted-xs" style="font-family:var(--font-mono);">' + oddsLine + "</div>" +
          '<div class="roll-btn-row">' +
            '<button class="btn-accent btn-xs" id="boxBtn_' + b.id + '_1" data-open-box="' + b.id + ':1"' + (bal.lt(b.cost) ? " disabled" : "") + ">Open ×1</button>" +
            '<button class="btn-accent btn-xs" id="boxBtn_' + b.id + '_5" data-open-box="' + b.id + ':5"' + (bal.lt(new D(b.cost).mul(5)) ? " disabled" : "") + ">Open ×5</button>" +
            '<button class="btn-secondary btn-xs" id="boxBtn_' + b.id + '_25" data-open-box="' + b.id + ':25"' + (!computed.hasBulk25 || bal.lt(new D(b.cost).mul(25)) ? " disabled" : "") + ">" + (computed.hasBulk25 ? "Open ×25" : "🔒 ×25") + "</button>" +
          "</div>" +
        "</div>"
      );
    }).join("");

    const showBox = document.getElementById("unboxShowcase");
    const showCards = document.getElementById("unboxShowcaseCards");
    if (lastUnboxBatch.length > 0) {
      showBox.classList.remove("hidden");
      showCards.innerHTML = lastUnboxBatch.map(function (it) {
        if (it.salvagedSummary) {
          return '<div class="unbox-item rarity-uncommon"><strong>♻ Auto-Salvaged ' + it.count + ' items</strong><div class="muted-xs">Gained +' + fmt(it.scrap, 0) + " Star Scrap</div></div>";
        }
        const sDef = DATA.GEAR_SLOTS[it.slot];
        return (
          '<div class="unbox-item rarity-' + it.rarity + '">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;">' +
              '<strong>' + sDef.icon + " " + escapeHtml(it.name) + "</strong>" +
              '<span class="rarity-pill">' + DATA.RARITIES[it.rarity].name + "</span>" +
            "</div>" +
            '<div class="card-stat-line" style="font-size:0.7rem;margin-top:4px;">' + escapeHtml(formatBonusMap(it.stats)) + "</div>" +
          "</div>"
        );
      }).join("");
    } else {
      showBox.classList.add("hidden");
    }

    const armory = document.getElementById("gearArmoryGrid");
    const filtered = state.gear
      .filter(function (g) { return gearSlotFilter === "all" || g.slot === gearSlotFilter; })
      .sort(function (a, b) { return scoreGear(b) - scoreGear(a); });

    if (filtered.length === 0) {
      armory.innerHTML = '<div class="muted-sm">No gear in this filter yet. Stand on a Lootbox Pedestal on North Island or open a Crate above!</div>';
      return;
    }

    armory.innerHTML = filtered.slice(0, 48).map(function (item) {
      const sDef = DATA.GEAR_SLOTS[item.slot];
      const holder = findPetHoldingGear(item.uid);
      const holderDef = holder ? DATA.getPetDef(holder.defId) : null;
      const effStats = getGearEffectiveStats(item, computed.gearBoostMult);
      const upgCost = getGearUpgradeCost(item);
      const canUpg = item.level < 10 && state.scrap >= upgCost;

      return (
        '<div class="gear-card rarity-' + item.rarity + '">' +
          '<div class="card-top">' +
            '<div>' +
              '<strong style="font-size:0.84rem;">' + sDef.icon + " " + escapeHtml(item.name) + (item.level > 0 ? " +" + item.level : "") + "</strong>" +
              '<div class="muted-xs">' + sDef.name + (holderDef ? " • On " + escapeHtml(holderDef.name) : "") + "</div>" +
            "</div>" +
            '<span class="rarity-pill">' + DATA.RARITIES[item.rarity].name + "</span>" +
          "</div>" +
          '<div class="card-stat-line" style="font-size:0.71rem;">' + escapeHtml(formatBonusMap(effStats)) + "</div>" +
          '<div class="gear-actions">' +
            (item.level < 10
              ? '<button class="btn-accent btn-xs" data-upg-gear="' + item.uid + '"' + (canUpg ? "" : " disabled") + ">⬆ +" + (item.level + 1) + " (" + fmt(upgCost, 0) + " ⚙)</button>"
              : '<span class="card-count">MAX +10</span>') +
            '<button class="btn-danger-soft btn-xs" data-salvage-gear="' + item.uid + '">♻ +' + fmt(Math.round(DATA.RARITIES[item.rarity].scrap * (1 + item.level * 0.5)), 0) + " ⚙</button>" +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  function openEquipModal(petUid, slot) {
    const pet = getPetByUid(petUid);
    if (!pet) return;
    equipModalTarget = { petUid: petUid, slot: slot };
    const def = DATA.getPetDef(pet.defId);
    const sDef = DATA.GEAR_SLOTS[slot];

    document.getElementById("equipModalTitle").textContent = sDef.icon + " " + sDef.name + " for " + def.name;
    document.getElementById("equipModalSub").textContent = "Select an item from your Armory or unequip the current piece.";

    const body = document.getElementById("equipModalBody");
    const items = state.gear
      .filter(function (g) { return g.slot === slot; })
      .sort(function (a, b) { return scoreGear(b) - scoreGear(a); });

    let html = "";
    if (pet.gear[slot]) {
      html += '<button class="btn-danger-soft btn-sm" data-modal-equip="none">Unequip Current ' + sDef.short + "</button>";
    }
    if (items.length === 0) {
      html += '<div class="muted-sm">No ' + sDef.name + " items in your Armory yet! Stand on a Lootbox Pedestal on North Island!</div>";
    } else {
      html += '<div class="gear-grid">' + items.map(function (item) {
        const isCurrent = pet.gear[slot] === item.uid;
        const holder = findPetHoldingGear(item.uid);
        const holderName = holder ? DATA.getPetDef(holder.defId).name : null;
        const eff = getGearEffectiveStats(item, computed.gearBoostMult);
        return (
          '<div class="gear-card rarity-' + item.rarity + '">' +
            '<div class="card-top">' +
              '<strong>' + escapeHtml(item.name) + (item.level > 0 ? " +" + item.level : "") + "</strong>" +
              '<span class="rarity-pill">' + DATA.RARITIES[item.rarity].name + "</span>" +
            "</div>" +
            '<div class="card-stat-line" style="font-size:0.7rem;">' + escapeHtml(formatBonusMap(eff)) + "</div>" +
            '<div class="muted-xs">' + (isCurrent ? "Currently equipped here" : holderName ? "Equipped on " + escapeHtml(holderName) : "Available") + "</div>" +
            '<button class="btn-accent btn-xs" data-modal-equip="' + item.uid + '"' + (isCurrent ? " disabled" : "") + ">" + (isCurrent ? "Equipped" : "Equip Here") + "</button>" +
          "</div>"
        );
      }).join("") + "</div>";
    }
    body.innerHTML = html;
    document.getElementById("equipModal").classList.remove("hidden");
  }

  function renderSettingsModal() {
    const elapsed = Math.max(1, (Date.now() - state.stats.startTime) / 1000);
    const items = [
      ["Play Time", fmtDuration(elapsed)],
      ["Total Flux Earned", fmt(state.totalEnergy) + " ⚡"],
      ["Total PP Earned", fmt(state.totalPP) + " ✦"],
      ["Total AC / VE Earned", fmt(state.totalAC) + " ❖ / " + fmt(state.totalVE) + " ◎"],
      ["Core Clicks", fmt(state.stats.clicks, 0)],
      ["Prestiges / Asc / Void", state.stats.prestiges + " / " + state.stats.ascensions + " / " + state.stats.voids],
      ["Rune Rolls / Found", fmt(state.totalRolls, 0) + " / " + computed.runesDiscovered + "/18"],
      ["Eggs / Lootboxes", state.eggsHatched + " / " + state.stats.boxesOpened]
    ];
    document.getElementById("statsSummaryGrid").innerHTML = items.map(function (pair) {
      return '<div class="stat-box"><span class="muted-xs">' + pair[0] + "</span><strong>" + pair[1] + "</strong></div>";
    }).join("");
  }

  // =========================================================================
  // PERSISTENCE & OFFLINE PROGRESS
  // =========================================================================
  function saveGame(showNotice) {
    state.lastTickTime = Date.now();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      if (showNotice) {
        document.getElementById("saveStatusMsg").textContent = "Saved at " + new Date().toLocaleTimeString() + "!";
        showToast("💾 Game saved!", "");
      }
    } catch (e) {
      // Ignore quota errors
    }
  }

  function mergeLoadedState(raw) {
    const fresh = createFreshState();
    const merged = Object.assign(fresh, raw || {});
    merged.gens = Object.assign(fresh.gens, (raw && raw.gens) || {});
    merged.fluxUpg = Object.assign(fresh.fluxUpg, (raw && raw.fluxUpg) || {});
    merged.prestigeUpg = Object.assign(fresh.prestigeUpg, (raw && raw.prestigeUpg) || {});
    merged.ascensionUpg = Object.assign(fresh.ascensionUpg, (raw && raw.ascensionUpg) || {});
    merged.voidUpg = Object.assign(fresh.voidUpg, (raw && raw.voidUpg) || {});
    merged.auto = Object.assign(fresh.auto, (raw && raw.auto) || {});
    merged.runeCounts = Object.assign(fresh.runeCounts, (raw && raw.runeCounts) || {});
    merged.stats = Object.assign(fresh.stats, (raw && raw.stats) || {});
    merged.volumes = Object.assign({}, AUDIO.DEFAULT_VOLUMES, (raw && raw.volumes) || {});
    if (!Array.isArray(merged.pets)) merged.pets = [];
    if (!Array.isArray(merged.gear)) merged.gear = [];
    if (!Array.isArray(merged.equippedRunes)) merged.equippedRunes = [];
    if (!Array.isArray(merged.recentRolls)) merged.recentRolls = [];

    // Parse numbers OR Break Eternity strings & heal any previously corrupted (null/NaN/Infinity) currencies without losing pets, gear, runes, or upgrades!
    const isBadRaw = function (val) {
      if (val === undefined) return false;
      if (val === null) return true;
      if (typeof val === "number") return !Number.isFinite(val);
      if (typeof val === "string") {
        const s = val.trim();
        if (!s || /^nan$/i.test(s) || /infinity/i.test(s)) return true;
        try {
          const d = new D(s);
          return d.isNan() || !d.isFinite();
        } catch (e) {
          return true;
        }
      }
      if (val instanceof D) return val.isNan() || !val.isFinite();
      return true;
    };
    const wasCorrupted = !!(raw && (
      isBadRaw(raw.energy) || isBadRaw(raw.pp) || isBadRaw(raw.ac) || isBadRaw(raw.ve)
    ));

    merged.scrap = (typeof merged.scrap === "number" && Number.isFinite(merged.scrap) && merged.scrap >= 0) ? merged.scrap : 0;
    merged.energy = toDec(merged.energy, wasCorrupted ? new D(1e12) : D.dZero);
    merged.runEnergy = toDec(merged.runEnergy, merged.energy);
    merged.totalEnergy = toDec(merged.totalEnergy, merged.energy);
    merged.pp = toDec(merged.pp, (wasCorrupted && merged.stats.prestiges > 0) ? new D(1e6) : D.dZero);
    merged.runPP = toDec(merged.runPP, merged.pp);
    merged.totalPP = toDec(merged.totalPP, merged.pp);
    merged.ac = toDec(merged.ac, (wasCorrupted && merged.stats.ascensions > 0) ? new D(1e4) : D.dZero);
    merged.runAC = toDec(merged.runAC, merged.ac);
    merged.totalAC = toDec(merged.totalAC, merged.ac);
    merged.ve = toDec(merged.ve, (wasCorrupted && merged.stats.voids > 0) ? new D(100) : D.dZero);
    merged.totalVE = toDec(merged.totalVE, merged.ve);
    return merged;
  }

  function syncAudioUI() {
    const vols = AUDIO.getVolumes();
    const map = {
      master: ["volMaster", "volLblMaster"],
      auto: ["volAuto", "volLblAuto"],
      loot: ["volLoot", "volLblLoot"],
      core: ["volCore", "volLblCore"],
      ui: ["volUi", "volLblUi"],
      prestige: ["volPrestige", "volLblPrestige"]
    };
    Object.keys(map).forEach(function (ch) {
      const pct = Math.round((vols[ch] !== undefined ? vols[ch] : 0.75) * 100);
      const inp = document.getElementById(map[ch][0]);
      const lbl = document.getElementById(map[ch][1]);
      if (inp) inp.value = String(pct);
      if (lbl) lbl.textContent = pct + "%";
    });
    const muteBtn = document.getElementById("btnMute");
    const muteAll = document.getElementById("btnMuteAllToggle");
    const isOff = state.muted || vols.master <= 0.001;
    if (muteBtn) muteBtn.textContent = isOff ? "🔇" : "🔊";
    if (muteAll) muteAll.textContent = state.muted ? "Unmute" : "Mute All";
  }

  function loadGame() {
    try {
      const str = localStorage.getItem(SAVE_KEY);
      if (!str) return;
      const parsed = JSON.parse(str);
      state = mergeLoadedState(parsed);
      AUDIO.setMuted(!!state.muted);
      AUDIO.setVolumes(state.volumes);
      syncAudioUI();

      recalcStats();
      const now = Date.now();
      const awaySec = Math.min(12 * 3600, Math.max(0, (now - (state.lastTickTime || now)) / 1000));
      if (awaySec >= 30 && (computed.energyPerSec.gt(0) || computed.ppPerSec.gt(0) || computed.acPerSec.gt(0) || computed.vePerSec.gt(0))) {
        const effSec = awaySec * 0.85;
        const gEnergy = safeDec(computed.energyPerSec.mul(effSec));
        const gPP = safeDec(computed.ppPerSec.mul(effSec));
        const gAC = safeDec(computed.acPerSec.mul(effSec));
        const gVE = safeDec(computed.vePerSec.mul(effSec));

        state.energy = safeDec(state.energy.add(gEnergy)); state.runEnergy = safeDec(state.runEnergy.add(gEnergy)); state.totalEnergy = safeDec(state.totalEnergy.add(gEnergy));
        state.pp = safeDec(state.pp.add(gPP)); state.runPP = safeDec(state.runPP.add(gPP)); state.totalPP = safeDec(state.totalPP.add(gPP));
        state.ac = safeDec(state.ac.add(gAC)); state.runAC = safeDec(state.runAC.add(gAC)); state.totalAC = safeDec(state.totalAC.add(gAC));
        state.ve = safeDec(state.ve.add(gVE)); state.totalVE = safeDec(state.totalVE.add(gVE));
        recalcStats();

        const body = document.getElementById("offlineModalBody");
        body.innerHTML =
          '<p class="muted-sm">You were away for <strong>' + fmtDuration(awaySec) + "</strong>. Your Floating Archipelago &amp; passive %/s siphons kept humming!</p>" +
          '<div class="stats-summary-grid">' +
            '<div class="stat-box"><span class="muted-xs">Flux Energy</span><strong class="txt-cyan">+' + fmt(gEnergy) + " ⚡</strong></div>" +
            '<div class="stat-box"><span class="muted-xs">Passive Prestige (%/s)</span><strong class="txt-prestige">+' + fmt(gPP) + " ✦</strong></div>" +
            '<div class="stat-box"><span class="muted-xs">Passive Ascension (%/s)</span><strong class="txt-ascension">+' + fmt(gAC) + " ❖</strong></div>" +
            '<div class="stat-box"><span class="muted-xs">Passive Void (%/s)</span><strong class="txt-void">+' + fmt(gVE) + " ◎</strong></div>" +
          "</div>";
        document.getElementById("offlineModal").classList.remove("hidden");
      }
    } catch (e) {
      state = createFreshState();
    }
  }

  // =========================================================================
  // EVENT WIRING (KEYBOARD, WORLD CLICK, MINIMAP, DOCK & MODALS)
  // =========================================================================
  function switchLayer(layer) {
    activeLayer = layer;
    document.querySelectorAll(".subtab-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.layer === layer);
    });
    document.getElementById("layerFlux").classList.toggle("active", layer === "flux");
    document.getElementById("layerPrestige").classList.toggle("active", layer === "prestige");
    document.getElementById("layerAscension").classList.toggle("active", layer === "ascension");
    document.getElementById("layerVoid").classList.toggle("active", layer === "void");
    dirtyUI = true;
  }

  function bindEvents() {
    // 1. World Canvas Left-Click (Walk there or Click Central Crystal Core!)
    const worldCanvas = document.getElementById("worldCanvas");
    worldCanvas.addEventListener("pointerdown", function (ev) {
      if (ev.button !== 0) return;
      const rect = worldCanvas.getBoundingClientRect();
      WORLD.handleCanvasClick(ev.clientX - rect.left, ev.clientY - rect.top);
    });
    worldCanvas.addEventListener("pointermove", function (ev) {
      const rect = worldCanvas.getBoundingClientRect();
      WORLD.handleCanvasHover(ev.clientX - rect.left, ev.clientY - rect.top, ev.clientX, ev.clientY);
    });
    worldCanvas.addEventListener("pointerleave", function () {
      WORLD.handleCanvasLeave();
    });
    worldCanvas.addEventListener("wheel", function (ev) {
      if (activeModal) return;
      ev.preventDefault();
      WORLD.handleWheel(ev.deltaY);
    }, { passive: false });

    // 2. Minimap Click & Teleport Pills
    const miniCanvas = document.getElementById("minimapCanvas");
    miniCanvas.addEventListener("click", function (ev) {
      const rect = miniCanvas.getBoundingClientRect();
      const sx = (ev.clientX - rect.left) * (miniCanvas.width / rect.width);
      const sy = (ev.clientY - rect.top) * (miniCanvas.height / rect.height);
      WORLD.handleMinimapClick(sx, sy);
    });
    document.getElementById("teleportPills").addEventListener("click", function (ev) {
      const btn = ev.target.closest("[data-tp]");
      if (!btn) return;
      WORLD.teleportTo(btn.dataset.tp);
    });

    // 3. Milestone Guide CTA
    document.getElementById("worldQuickCta").addEventListener("click", function () {
      const act = this.dataset.action;
      if (act === "warp_pets") WORLD.teleportTo("pets");
      else if (act === "warp_runes") WORLD.teleportTo("runes");
      else if (act === "warp_prestige") WORLD.teleportTo("prestige");
    });

    // 4. Keyboard Movement & Hotkeys
    window.addEventListener("keydown", function (ev) {
      const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : "";
      if (tag === "textarea" || tag === "input" || tag === "select") return;

      if (ev.code === "Escape") {
        closeAllModals();
        return;
      }
      if (ev.code === "KeyP") { openModal("pets"); return; }
      if (ev.code === "KeyR") { openModal("runes"); return; }
      if (ev.code === "KeyG") { openModal("gear"); return; }
      if (ev.code === "KeyU") { openModal("upgrades"); return; }
      if (ev.code === "KeyT") { openModal("auto"); return; }

      if (!activeModal && document.getElementById("settingsModal").classList.contains("hidden")) {
        if (ev.code === "Space" || ev.code.indexOf("Arrow") === 0) {
          ev.preventDefault();
        }
        WORLD.setKey(ev.code, true);
      }
    });
    window.addEventListener("keyup", function (ev) {
      WORLD.setKey(ev.code, false);
    });
    window.addEventListener("blur", function () {
      WORLD.clearKeys();
    });

    // 5. Action Dock Buttons
    document.querySelectorAll("[data-open-modal]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openModal(btn.dataset.openModal);
      });
    });

    // 6. Modal Close Buttons & Backdrop Click
    document.querySelectorAll("[data-close-modal]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        closeAllModals();
      });
    });
    ["modalPets", "modalRunes", "modalGear", "modalUpgrades", "autoDrawer"].forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("click", function (ev) {
        if (ev.target === el) closeAllModals();
      });
    });

    // 7. Header Buttons
    document.getElementById("btnToggleAutoDrawer").addEventListener("click", function () {
      document.getElementById("audioPopover").classList.add("hidden");
      openModal("auto");
    });
    document.getElementById("btnCloseAutoDrawer").addEventListener("click", function () {
      closeAllModals();
    });
    document.getElementById("btnMute").addEventListener("click", function (ev) {
      ev.stopPropagation();
      const pop = document.getElementById("audioPopover");
      pop.classList.toggle("hidden");
      if (!pop.classList.contains("hidden")) syncAudioUI();
    });
    document.getElementById("btnMuteAllToggle").addEventListener("click", function () {
      state.muted = !state.muted;
      AUDIO.setMuted(state.muted);
      syncAudioUI();
      saveGame(false);
    });
    document.getElementById("btnResetAudio").addEventListener("click", function () {
      state.muted = false;
      state.volumes = Object.assign({}, AUDIO.DEFAULT_VOLUMES);
      AUDIO.setMuted(false);
      AUDIO.setVolumes(state.volumes);
      syncAudioUI();
      AUDIO.previewChannel("master");
      saveGame(false);
    });
    document.querySelectorAll(".vol-slider").forEach(function (sl) {
      sl.addEventListener("input", function () {
        const ch = this.dataset.vol;
        const v = Math.max(0, Math.min(1, Number(this.value) / 100));
        if (!state.volumes) state.volumes = Object.assign({}, AUDIO.DEFAULT_VOLUMES);
        state.volumes[ch] = v;
        if (state.muted && v > 0) {
          state.muted = false;
          AUDIO.setMuted(false);
        }
        AUDIO.setVolume(ch, v);
        syncAudioUI();
        AUDIO.previewChannel(ch);
      });
    });
    document.addEventListener("pointerdown", function (ev) {
      const pop = document.getElementById("audioPopover");
      if (!pop || pop.classList.contains("hidden")) return;
      if (!pop.contains(ev.target) && ev.target.id !== "btnMute") {
        pop.classList.add("hidden");
      }
    });
    syncAudioUI();
    document.getElementById("btnSettings").addEventListener("click", function () {
      document.getElementById("audioPopover").classList.add("hidden");
      closeAllModals();
      WORLD.clearKeys();
      renderSettingsModal();
      document.getElementById("settingsModal").classList.remove("hidden");
    });

    // 8. Layer Subtabs & Buy Mode in Upgrades Modal
    document.querySelectorAll(".subtab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { switchLayer(btn.dataset.layer); });
    });
    document.getElementById("buyModeGroup").addEventListener("click", function (ev) {
      const btn = ev.target.closest("[data-buy]");
      if (!btn) return;
      buyMode = btn.dataset.buy;
      this.querySelectorAll(".pill-btn").forEach(function (b) { b.classList.toggle("active", b === btn); });
      dirtyUI = true;
    });
    document.getElementById("btnDoPrestige").addEventListener("click", function () { doPrestige(false); });
    document.getElementById("btnDoAscension").addEventListener("click", function () { doAscension(false); });
    document.getElementById("btnDoVoid").addEventListener("click", function () { doVoidConvergence(); });

    // 9. Automation Matrix Delegation
    document.getElementById("autoGrid").addEventListener("click", function (ev) {
      const btn = ev.target.closest("[data-auto-key]");
      if (!btn || btn.disabled) return;
      const k = btn.dataset.autoKey;
      state.auto[k] = !state.auto[k];
      AUDIO.playBuy();
      dirtyAuto = true;
      dirtyUI = true;
    });
    document.getElementById("autoGrid").addEventListener("change", function (ev) {
      const sel = ev.target.closest("[data-auto-select]");
      if (!sel) return;
      state.auto[sel.dataset.autoSelect] = sel.value;
      dirtyAuto = true;
      dirtyUI = true;
    });

    // 10. Modal Toolbar Buttons
    document.getElementById("btnAutoEquipLoadout").addEventListener("click", autoEquipBestLoadout);
    document.getElementById("btnAutoEquipFromLoot").addEventListener("click", autoEquipBestLoadout);
    document.getElementById("btnFuseAllPets").addEventListener("click", fuseAllPossible);
    document.getElementById("btnCloseUnboxShowcase").addEventListener("click", function () {
      lastUnboxBatch = [];
      dirtyUI = true;
    });
    document.getElementById("autoSalvageSelect").addEventListener("change", function () {
      state.autoSalvage = this.value;
      showToast("Auto-Salvage filter set to: <strong>" + this.options[this.selectedIndex].text + "</strong>", "");
    });
    document.getElementById("gearSlotFilter").addEventListener("click", function (ev) {
      const btn = ev.target.closest("[data-slot]");
      if (!btn) return;
      gearSlotFilter = btn.dataset.slot;
      this.querySelectorAll(".pill-btn").forEach(function (b) { b.classList.toggle("active", b === btn); });
      dirtyUI = true;
    });
    document.getElementById("btnSalvageUnequipped").addEventListener("click", salvageAllUnequipped);

    // 11. Unified Click Delegation across all Modal Bodies
    ["modalPetsBody", "modalRunesBody", "modalGearBody", "modalUpgradesBody"].forEach(function (bodyId) {
      const el = document.getElementById(bodyId);
      if (!el) return;
      el.addEventListener("click", function (ev) {
        const t = ev.target;

        const genBtn = t.closest("[data-buy-gen]");
        if (genBtn) { if (buyGenerator(genBtn.dataset.buyGen)) AUDIO.playBuy(); return; }

        const upgBtn = t.closest("[data-buy-upg]");
        if (upgBtn) {
          const parts = upgBtn.dataset.buyUpg.split(":");
          buyUpgrade(parts[0], parts[1], false);
          return;
        }

        const rollBtn = t.closest("[data-roll-altar]");
        if (rollBtn) {
          const parts = rollBtn.dataset.rollAltar.split(":");
          rollAltar(parts[0], parseInt(parts[1], 10), false, false);
          return;
        }

        const altarAutoBtn = t.closest("[data-altar-auto]");
        if (altarAutoBtn) {
          const aid = altarAutoBtn.dataset.altarAuto;
          if (state.auto.rollRunes && state.auto.rollAltar === aid) {
            state.auto.rollRunes = false;
          } else {
            state.auto.rollRunes = true;
            state.auto.rollAltar = aid;
          }
          AUDIO.playBuy();
          dirtyAuto = true;
          dirtyUI = true;
          return;
        }

        const toggleRuneEl = t.closest("[data-toggle-rune]");
        if (toggleRuneEl) { toggleRuneSocket(toggleRuneEl.dataset.toggleRune); return; }

        const hatchBtn = t.closest("[data-hatch-egg]");
        if (hatchBtn) {
          const parts = hatchBtn.dataset.hatchEgg.split(":");
          hatchEgg(parts[0], parseInt(parts[1], 10));
          return;
        }

        const petToggle = t.closest("[data-toggle-pet]");
        if (petToggle) { toggleEquipPet(petToggle.dataset.togglePet); return; }

        const fuseBtn = t.closest("[data-fuse-pet]");
        if (fuseBtn) {
          const parts = fuseBtn.dataset.fusePet.split(":");
          fusePetsGroup(parts[0], parseInt(parts[1], 10));
          return;
        }

        const slotBtn = t.closest("[data-open-equip]");
        if (slotBtn) {
          const parts = slotBtn.dataset.openEquip.split(":");
          openEquipModal(parts[0], parts[1]);
          return;
        }

        const boxBtn = t.closest("[data-open-box]");
        if (boxBtn) {
          const parts = boxBtn.dataset.openBox.split(":");
          openLootbox(parts[0], parseInt(parts[1], 10), false, false);
          return;
        }

        const boxAutoBtn = t.closest("[data-box-auto]");
        if (boxAutoBtn) {
          const bid = boxAutoBtn.dataset.boxAuto;
          if (state.auto.openBoxes && state.auto.openBoxId === bid) {
            state.auto.openBoxes = false;
          } else {
            state.auto.openBoxes = true;
            state.auto.openBoxId = bid;
          }
          AUDIO.playBuy();
          dirtyAuto = true;
          dirtyUI = true;
          return;
        }

        const upgGearBtn = t.closest("[data-upg-gear]");
        if (upgGearBtn) { upgradeGear(upgGearBtn.dataset.upgGear); return; }

        const salvGearBtn = t.closest("[data-salvage-gear]");
        if (salvGearBtn) { salvageGear(salvGearBtn.dataset.salvageGear); }
      });
    });

    // 12. Equip / Offline / Settings Modal Events
    document.getElementById("btnCloseEquipModal").addEventListener("click", function () {
      document.getElementById("equipModal").classList.add("hidden");
    });
    document.getElementById("equipModalBody").addEventListener("click", function (ev) {
      const btn = ev.target.closest("[data-modal-equip]");
      if (!btn || !equipModalTarget) return;
      const val = btn.dataset.modalEquip === "none" ? null : btn.dataset.modalEquip;
      equipGearOnPet(equipModalTarget.petUid, equipModalTarget.slot, val);
      document.getElementById("equipModal").classList.add("hidden");
    });

    document.getElementById("btnCloseOfflineModal").addEventListener("click", function () {
      document.getElementById("offlineModal").classList.add("hidden");
    });
    document.getElementById("btnClaimOffline").addEventListener("click", function () {
      document.getElementById("offlineModal").classList.add("hidden");
      AUDIO.playBuy();
    });

    document.getElementById("btnCloseSettingsModal").addEventListener("click", function () {
      document.getElementById("settingsModal").classList.add("hidden");
    });
    document.getElementById("btnSaveNow").addEventListener("click", function () { saveGame(true); });
    document.getElementById("btnExportSave").addEventListener("click", function () {
      saveGame(false);
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
      const box = document.getElementById("saveStringBox");
      box.value = encoded;
      box.select();
      document.getElementById("saveStatusMsg").textContent = "Save exported! Copy the text above to back up your progress.";
    });
    document.getElementById("btnImportSave").addEventListener("click", function () {
      const raw = document.getElementById("saveStringBox").value.trim();
      if (!raw) return;
      try {
        const json = decodeURIComponent(escape(atob(raw)));
        const parsed = JSON.parse(json);
        state = mergeLoadedState(parsed);
        recalcStats();
        dirtyUI = true;
        dirtyAuto = true;
        saveGame(false);
        document.getElementById("saveStatusMsg").textContent = "Save imported successfully!";
        showToast("📥 Save imported!", "epic");
        renderSettingsModal();
      } catch (e) {
        document.getElementById("saveStatusMsg").textContent = "Invalid save string. Please check and try again.";
      }
    });
    document.getElementById("btnHardReset").addEventListener("click", function () {
      if (!window.confirm("Hard Reset ALL Runecore Incremental progress? This cannot be undone!")) return;
      localStorage.removeItem(SAVE_KEY);
      state = createFreshState();
      lastUnboxBatch = [];
      recalcStats();
      WORLD.teleportTo("core");
      dirtyUI = true;
      dirtyAuto = true;
      document.getElementById("settingsModal").classList.add("hidden");
      showToast("🗑 Progress reset to a brand new Floating Island!", "");
    });

    window.addEventListener("beforeunload", function () { saveGame(false); });
  }

  // =========================================================================
  // MAIN SIMULATION & 60FPS WORLD LOOP
  // =========================================================================
  let lastFrame = performance.now();
  let hudAccum = 0;
  let saveAccum = 0;

  function stepSimulation(dt) {
    // 1. Passive Flux Energy & %/s Prestige/Ascension/Void Generation (Break Eternity arbitrary scale)
    const dEnergy = safeDec(computed.energyPerSec.mul(dt));
    if (dEnergy.gt(0)) {
      state.energy = safeDec(state.energy.add(dEnergy));
      state.runEnergy = safeDec(state.runEnergy.add(dEnergy));
      state.totalEnergy = safeDec(state.totalEnergy.add(dEnergy));
    }
    if (computed.ppPerSec.gt(0)) {
      const dPP = safeDec(computed.ppPerSec.mul(dt));
      state.pp = safeDec(state.pp.add(dPP));
      state.runPP = safeDec(state.runPP.add(dPP));
      state.totalPP = safeDec(state.totalPP.add(dPP));
    }
    if (computed.acPerSec.gt(0)) {
      const dAC = safeDec(computed.acPerSec.mul(dt));
      state.ac = safeDec(state.ac.add(dAC));
      state.runAC = safeDec(state.runAC.add(dAC));
      state.totalAC = safeDec(state.totalAC.add(dAC));
    }
    if (computed.vePerSec.gt(0)) {
      const dVE = safeDec(computed.vePerSec.mul(dt));
      state.ve = safeDec(state.ve.add(dVE));
      state.totalVE = safeDec(state.totalVE.add(dVE));
    }

    recalcStats();
    runAutomations(dt);
    WORLD.updateAndDraw(dt);

    hudAccum += dt;
    if (dirtyUI) {
      dirtyUI = false;
      if (activeModal) renderActiveModal(true);
      updateFastHUD();
      hudAccum = 0;
    } else if (hudAccum >= 0.1) {
      hudAccum = 0;
      updateFastHUD();
    }

    if (dirtyAuto) {
      const ae = document.activeElement;
      const autoEl = document.getElementById("autoDrawer");
      const userInAutoSelect = ae && (ae.tagName === "SELECT" || ae.tagName === "INPUT") && autoEl && autoEl.contains(ae);
      if (!userInAutoSelect) {
        dirtyAuto = false;
        if (activeModal === "auto") renderAutoDrawer();
      }
    }

    saveAccum += dt;
    if (saveAccum >= 15) {
      saveAccum = 0;
      saveGame(false);
    }
  }

  function tick(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    stepSimulation(dt);
    requestAnimationFrame(tick);
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================
  function init() {
    loadGame();
    recalcStats();

    WORLD.init({
      getState: function () { return state; },
      getComputed: function () { return computed; },
      getGearByUid: getGearByUid,
      fmt: fmt,
      fmtOdds: fmtOdds,
      currencyIcon: currencyIcon,
      getGenCost: getGenCost,
      getUpgCost: getUpgCost,
      getEggCost: getEggCost,
      isAltarUnlocked: isAltarUnlocked,
      getRuneBulk: getRuneBulk,
      cycleRuneBulk: cycleRuneBulk,
      onCoreSiphon: function (wx, wy) { return harvestCore(wx, wy, false); },
      onCoreClick: function (wx, wy) { return harvestCore(wx, wy, false); },
      onBuyGenerator: function (genId) { return buyGenerator(genId, "1"); },
      onBuyUpgrade: function (layer, upgId) { return buyUpgrade(layer, upgId, true); },
      onRollAltar: function (altarId, bulk) { return rollAltar(altarId, bulk, false, true); },
      onHatchEgg: function (eggId) { return hatchEgg(eggId, 1); },
      onOpenLootbox: function (boxId, bulk) { return openLootbox(boxId, bulk, false, true); },
      onPrestige: function () { return doPrestige(false); },
      onAscend: function () { return doAscension(false); },
      onVoid: function () { return doVoidConvergence(); },
      onOpenModal: function (name) { openModal(name); },
      onZoneChanged: updateZoneBadge,
      onPromptChanged: updateWorldPrompt,
      onHoverChanged: updateWorldTooltip,
      onFirstMove: function () {
        const hint = document.getElementById("controlHint");
        if (hint) hint.classList.add("faded");
      }
    });

    bindEvents();
    updateZoneBadge(currentZoneId);
    updateFastHUD();
    requestAnimationFrame(tick);
  }

  window.RuneGame = {
    getState: function () { return state; },
    getComputed: function () { return computed; },
    fmt: fmt,
    recalcStats: recalcStats,
    mergeLoadedState: mergeLoadedState,
    setState: function (s) { state = s; recalcStats(); dirtyUI = true; dirtyAuto = true; },
    harvestCore: harvestCore,
    buyGenerator: buyGenerator,
    buyUpgrade: buyUpgrade,
    hatchEgg: hatchEgg,
    openLootbox: openLootbox,
    rollAltar: rollAltar,
    doPrestige: doPrestige,
    doAscension: doAscension,
    doVoidConvergence: doVoidConvergence,
    step: stepSimulation,
    openModal: openModal,
    closeAllModals: closeAllModals
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
