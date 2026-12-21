(function () {
  'use strict';

  var AudioFX = window.RiftAudio;
  var Data = window.RiftData;

  var SAVE_KEY = 'riftfoundry_save_v1';
  var WORLD_RADIUS = 1620;
  var PI2 = Math.PI * 2;

  // ===== PERSISTENT SAVE =====
  function defaultSave() {
    return {
      bankedShards: 0,
      unlockedNodes: ['core_anchor'],
      stats: {
        bestWave: 0,
        totalRuns: 0,
        totalKills: 0,
        totalExtracted: 0,
        bossesKilled: 0
      }
    };
  }

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      var parsed = JSON.parse(raw);
      var def = defaultSave();
      parsed.bankedShards = typeof parsed.bankedShards === 'number' ? Math.max(0, Math.floor(parsed.bankedShards)) : 0;
      if (!Array.isArray(parsed.unlockedNodes) || parsed.unlockedNodes.indexOf('core_anchor') === -1) {
        parsed.unlockedNodes = ['core_anchor'];
      }
      parsed.stats = Object.assign(def.stats, parsed.stats || {});
      return parsed;
    } catch (e) {
      return defaultSave();
    }
  }

  function persistSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
    } catch (e) {}
  }

  var saveData = loadSave();

  function hasMeta(id) {
    return saveData.unlockedNodes.indexOf(id) !== -1;
  }

  // ===== DOM REFERENCES =====
  var canvas = document.getElementById('gameCanvas');
  var ctx = canvas.getContext('2d');

  var el = {
    hud: document.getElementById('hud'),
    shieldText: document.getElementById('shieldText'),
    shieldBar: document.getElementById('shieldBar'),
    hullText: document.getElementById('hullText'),
    hullBar: document.getElementById('hullBar'),
    levelLabel: document.getElementById('levelLabel'),
    xpText: document.getElementById('xpText'),
    xpBar: document.getElementById('xpBar'),
    socketsRig: document.getElementById('socketsRig'),
    socketsHive: document.getElementById('socketsHive'),
    socketsGrid: document.getElementById('socketsGrid'),
    socketTooltip: document.getElementById('socketTooltip'),
    waveBadge: document.getElementById('waveBadge'),
    depthBadge: document.getElementById('depthBadge'),
    multBadge: document.getElementById('multBadge'),
    waveStatus: document.getElementById('waveStatus'),
    enemyCount: document.getElementById('enemyCount'),
    waveBar: document.getElementById('waveBar'),
    bossHud: document.getElementById('bossHud'),
    bossName: document.getElementById('bossName'),
    bossPhase: document.getElementById('bossPhase'),
    bossBar: document.getElementById('bossBar'),
    extractBanner: document.getElementById('extractBanner'),
    extractSub: document.getElementById('extractSub'),
    extractTimer: document.getElementById('extractTimer'),
    btnExtractNow: document.getElementById('btnExtractNow'),
    btnOverclockNow: document.getElementById('btnOverclockNow'),
    fluxText: document.getElementById('fluxText'),
    shardText: document.getElementById('shardText'),
    btnDraftQueue: document.getElementById('btnDraftQueue'),
    draftCountBadge: document.getElementById('draftCountBadge'),
    btnAutofire: document.getElementById('btnAutofire'),
    btnMute: document.getElementById('btnMute'),
    btnPause: document.getElementById('btnPause'),
    statFoundries: document.getElementById('statFoundries'),
    statLinks: document.getElementById('statLinks'),
    statDrones: document.getElementById('statDrones'),
    abDash: document.getElementById('abDash'),
    cdDash: document.getElementById('cdDash'),
    abNova: document.getElementById('abNova'),
    cdNova: document.getElementById('cdNova'),
    abOvercharge: document.getElementById('abOvercharge'),
    cdOvercharge: document.getElementById('cdOvercharge'),
    abSlowmo: document.getElementById('abSlowmo'),
    buildHint: document.getElementById('buildHint'),
    buildHintText: document.getElementById('buildHintText'),
    toastContainer: document.getElementById('toastContainer'),
    titleOverlay: document.getElementById('titleOverlay'),
    titleBankedShards: document.getElementById('titleBankedShards'),
    btnStartRun: document.getElementById('btnStartRun'),
    btnOpenConstellation: document.getElementById('btnOpenConstellation'),
    titleStats: document.getElementById('titleStats'),
    draftModal: document.getElementById('draftModal'),
    draftTitle: document.getElementById('draftTitle'),
    btnRerollDraft: document.getElementById('btnRerollDraft'),
    rerollCostText: document.getElementById('rerollCostText'),
    btnCloseDraft: document.getElementById('btnCloseDraft'),
    draftChoices: document.getElementById('draftChoices'),
    draftFluxText: document.getElementById('draftFluxText'),
    constellationModal: document.getElementById('constellationModal'),
    constBankedShards: document.getElementById('constBankedShards'),
    btnRefundTree: document.getElementById('btnRefundTree'),
    btnCloseConstellation: document.getElementById('btnCloseConstellation'),
    constSvg: document.getElementById('constSvg'),
    constNodesLayer: document.getElementById('constNodesLayer'),
    constInspectorContent: document.getElementById('constInspectorContent'),
    btnWipeSave: document.getElementById('btnWipeSave'),
    pauseModal: document.getElementById('pauseModal'),
    btnResume: document.getElementById('btnResume'),
    btnAbortRun: document.getElementById('btnAbortRun'),
    summaryModal: document.getElementById('summaryModal'),
    summaryEyebrow: document.getElementById('summaryEyebrow'),
    summaryTitle: document.getElementById('summaryTitle'),
    summarySubtitle: document.getElementById('summarySubtitle'),
    summaryGrid: document.getElementById('summaryGrid'),
    btnSummaryConstellation: document.getElementById('btnSummaryConstellation'),
    btnSummaryRedeploy: document.getElementById('btnSummaryRedeploy'),
    btnSummaryTitle: document.getElementById('btnSummaryTitle')
  };

  // ===== UTILITIES =====
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rand(lo, hi) {
    return lo + Math.random() * (hi - lo);
  }

  function distSq(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return dx * dx + dy * dy;
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function angleDiff(a, b) {
    var d = (b - a + Math.PI) % PI2 - Math.PI;
    return d < -Math.PI ? d + PI2 : d;
  }

  function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq < 0.0001) return distSq(px, py, x1, y1);
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    var projX = x1 + t * dx;
    var projY = y1 + t * dy;
    return distSq(px, py, projX, projY);
  }

  function showToast(msg, borderColor) {
    var div = document.createElement('div');
    div.className = 'toast';
    div.textContent = msg;
    if (borderColor) div.style.borderColor = borderColor;
    el.toastContainer.appendChild(div);
    setTimeout(function () {
      div.style.transition = 'opacity 0.35s, transform 0.35s';
      div.style.opacity = '0';
      div.style.transform = 'translateX(20px)';
      setTimeout(function () {
        if (div.parentNode) div.parentNode.removeChild(div);
      }, 360);
    }, 2600);
  }

  // ===== BACKGROUND PARALLAX ASSETS =====
  var vw = 1280;
  var vh = 720;
  var dpr = 1;
  var starLayers = [];
  var dustMotes = [];
  var nebulaCanvas = null;

  function buildBackgroundAssets() {
    starLayers = [];
    var counts = [140, 100, 60];
    var speeds = [0.08, 0.2, 0.42];
    var colors = ['#8db6ff', '#d9eeff', '#72ffe8', '#e5b8ff', '#ffdca8'];
    for (var l = 0; l < 3; l++) {
      var arr = [];
      for (var i = 0; i < counts[l]; i++) {
        arr.push({
          x: Math.random() * 2400,
          y: Math.random() * 2400,
          r: (l === 2 ? rand(1.1, 2.3) : rand(0.6, 1.6)),
          alpha: rand(0.28, 0.92),
          twinkle: rand(0, PI2),
          twinkleSpd: rand(1.2, 3.6),
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
      starLayers.push({ parallax: speeds[l], stars: arr });
    }

    dustMotes = [];
    for (var d = 0; d < 75; d++) {
      dustMotes.push({
        x: rand(-WORLD_RADIUS, WORLD_RADIUS),
        y: rand(-WORLD_RADIUS, WORLD_RADIUS),
        vx: rand(-12, 12),
        vy: rand(-12, 12),
        r: rand(1.2, 3.0),
        color: Math.random() < 0.5 ? '#36f1cd' : '#9d7dff',
        alpha: rand(0.12, 0.35)
      });
    }

    // Pre-render rich bioluminescent nebula tile onto an offscreen canvas
    nebulaCanvas = document.createElement('canvas');
    nebulaCanvas.width = 1024;
    nebulaCanvas.height = 1024;
    var nctx = nebulaCanvas.getContext('2d');
    nctx.clearRect(0, 0, 1024, 1024);

    var blobs = [
      { x: 240, y: 260, r: 340, c1: 'rgba(20, 118, 138, 0.26)', c2: 'rgba(10, 42, 74, 0)' },
      { x: 760, y: 300, r: 360, c1: 'rgba(116, 46, 178, 0.22)', c2: 'rgba(42, 12, 82, 0)' },
      { x: 520, y: 740, r: 390, c1: 'rgba(26, 152, 132, 0.2)', c2: 'rgba(8, 36, 52, 0)' },
      { x: 820, y: 800, r: 280, c1: 'rgba(186, 54, 118, 0.16)', c2: 'rgba(54, 12, 42, 0)' },
      { x: 200, y: 780, r: 310, c1: 'rgba(44, 86, 184, 0.2)', c2: 'rgba(12, 22, 64, 0)' }
    ];
    for (var b = 0; b < blobs.length; b++) {
      var bl = blobs[b];
      var g = nctx.createRadialGradient(bl.x, bl.y, 12, bl.x, bl.y, bl.r);
      g.addColorStop(0, bl.c1);
      g.addColorStop(1, bl.c2);
      nctx.fillStyle = g;
      nctx.beginPath();
      nctx.arc(bl.x, bl.y, bl.r, 0, PI2);
      nctx.fill();
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
  }

  window.addEventListener('resize', resize);

  // ===== GAME STATE =====
  var mode = 'title'; // 'title' | 'playing' | 'paused' | 'draft' | 'summary'
  var constellationReturnMode = 'title';
  var time = 0;
  var hitStop = 0;
  var shakeMag = 0;
  var shakeX = 0;
  var shakeY = 0;
  var autoFire = false;

  var cam = { x: 0, y: 0 };

  var keys = {};
  var mouse = {
    sx: 0,
    sy: 0,
    wx: 0,
    wy: 0,
    down: false
  };

  var run = null;
  var selectedBuild = null;
  var activeDraftOptions = [];
  var selectedConstNodeId = 'core_anchor';

  function createEmptyRun() {
    var maxHull = 120 + (hasMeta('pilot_hull') ? 35 : 0);
    var maxShield = 60 + (hasMeta('pilot_hull') ? 25 : 0);
    var startFlux = 90 + (hasMeta('pilot_flux') ? 55 : 0);

    return {
      player: {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        radius: 17,
        hull: maxHull,
        maxHull: maxHull,
        shield: maxShield,
        maxShield: maxShield,
        shieldDelay: 0,
        fireCd: 0,
        recoil: 0,
        dashCd: 0,
        dashMaxCd: 2.2,
        dashTime: 0,
        invuln: 0,
        novaCd: 0,
        novaMaxCd: 8.5,
        surgeCd: 0,
        surgeMaxCd: 15.0,
        surgeActive: 0,
        carrierTimer: 1.5,
        aegisActive: false,
        afterimages: []
      },
      flux: startFlux,
      shards: 0,
      xp: 0,
      level: 1,
      xpNext: 65,
      wave: 1,
      depth: 1,
      shardMult: 1.0,
      peakMult: 1.0,
      kills: 0,
      foundriesBuilt: 0,
      bossesKilled: 0,
      crystalCombo: 0,
      crystalComboTimer: 0,
      pendingDrafts: hasMeta('rift_draft') ? 1 : 0,
      freeRerollAvailable: hasMeta('rift_reroll'),
      rerollCost: 20,
      chips: {},

      // Wave manager
      wavePlan: null,
      waveSpawnIndex: 0,
      waveSpawnTimer: 0.8,
      waveTotalEnemies: 0,
      waveState: 'combat', // 'combat' | 'intermission' | 'extracting'
      waveIntermissionTimer: 0,
      pendingExtractionAfterDraft: false,

      // Extraction beacon
      beacon: null,

      // World entities
      asteroids: [],
      buildings: [],
      links: [],
      packets: [],
      drones: [],
      enemies: [],
      projectiles: [],
      enemyProjectiles: [],
      crystals: [],
      particles: [],
      rings: [],
      lightnings: [],
      floatTexts: [],
      idCounter: 1
    };
  }

  function chipStacks(id) {
    return (run && run.chips[id]) ? run.chips[id] : 0;
  }

  function buildingCost(type) {
    var base = Data.BUILDINGS[type].cost;
    if (hasMeta('foundry_cost')) {
      base = Math.round(base * 0.85);
    }
    return base;
  }

  function addShake(amount) {
    shakeMag = Math.min(24, Math.max(shakeMag, amount));
  }

  function addHitStop(sec) {
    hitStop = Math.min(0.06, Math.max(hitStop, sec));
  }

  // ===== SPAWN HELPERS =====
  function spawnRing(x, y, maxR, color, width, dur) {
    run.rings.push({
      x: x,
      y: y,
      r: 8,
      maxR: maxR,
      color: color,
      width: width || 3,
      life: dur || 0.35,
      maxLife: dur || 0.35
    });
  }

  function spawnParticles(x, y, count, color, speedLo, speedHi, sizeLo, sizeHi, lifeLo, lifeHi) {
    if (run.particles.length > 480) count = Math.ceil(count * 0.4);
    for (var i = 0; i < count; i++) {
      var a = Math.random() * PI2;
      var sp = rand(speedLo, speedHi);
      run.particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: rand(sizeLo, sizeHi),
        color: color,
        life: rand(lifeLo, lifeHi),
        maxLife: lifeHi,
        drag: 0.94
      });
    }
  }

  function spawnFloatText(x, y, text, color, scale) {
    if (run.floatTexts.length > 75) run.floatTexts.shift();
    run.floatTexts.push({
      x: x + rand(-10, 10),
      y: y + rand(-8, 6),
      vy: -48,
      text: text,
      color: color || '#ffffff',
      scale: scale || 1,
      life: 0.72,
      maxLife: 0.72
    });
  }

  function spawnLightning(x1, y1, x2, y2, color, width) {
    var pts = [];
    var segs = 6;
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len;
    var ny = dx / len;
    pts.push({ x: x1, y: y1 });
    for (var i = 1; i < segs; i++) {
      var t = i / segs;
      var jitter = rand(-1, 1) * Math.min(26, len * 0.14);
      pts.push({
        x: x1 + dx * t + nx * jitter,
        y: y1 + dy * t + ny * jitter
      });
    }
    pts.push({ x: x2, y: y2 });
    run.lightnings.push({
      pts: pts,
      color: color || '#6cf8ff',
      width: width || 2.2,
      life: 0.18,
      maxLife: 0.18
    });
  }

  function spawnAsteroid(x, y, sizeTier, isGeode) {
    var r = sizeTier === 3 ? rand(44, 56) : sizeTier === 2 ? rand(30, 40) : rand(20, 27);
    var verts = [];
    var sides = Math.floor(rand(7, 10));
    for (var i = 0; i < sides; i++) {
      var a = (i / sides) * PI2 + rand(-0.18, 0.18);
      var rad = r * rand(0.78, 1.14);
      verts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
    }
    var hp = (sizeTier === 3 ? 135 : sizeTier === 2 ? 78 : 42) * (1 + (run.wave - 1) * 0.12);
    run.asteroids.push({
      id: run.idCounter++,
      x: x,
      y: y,
      vx: rand(-9, 9),
      vy: rand(-9, 9),
      angle: rand(0, PI2),
      spin: rand(-0.32, 0.32),
      r: r,
      hp: hp,
      maxHp: hp,
      verts: verts,
      geode: !!isGeode,
      fluxYield: sizeTier === 3 ? 28 : sizeTier === 2 ? 17 : 10,
      flash: 0
    });
  }

  function seedInitialAsteroids() {
    // Rich starter cluster close enough for instant Extractor satisfaction
    var starterAngles = [0.4, 1.45, 2.5, 3.65, 4.7, 5.65];
    for (var s = 0; s < starterAngles.length; s++) {
      var sa = starterAngles[s] + rand(-0.2, 0.2);
      var sd = rand(180, 310);
      spawnAsteroid(Math.cos(sa) * sd, Math.sin(sa) * sd, s % 2 === 0 ? 2 : 3, s === 0);
    }
    // Mid and outer field
    for (var i = 0; i < 30; i++) {
      var a = Math.random() * PI2;
      var d = rand(360, WORLD_RADIUS - 140);
      var tier = Math.random() < 0.28 ? 3 : Math.random() < 0.65 ? 2 : 1;
      spawnAsteroid(Math.cos(a) * d, Math.sin(a) * d, tier, Math.random() < 0.22);
    }
  }

  function replenishAsteroids(targetCount) {
    var attempts = 0;
    while (run.asteroids.length < targetCount && attempts < 40) {
      attempts++;
      var a = Math.random() * PI2;
      var d = rand(460, WORLD_RADIUS - 130);
      var ax = Math.cos(a) * d;
      var ay = Math.sin(a) * d;
      if (dist(ax, ay, run.player.x, run.player.y) < 340) continue;
      var tier = Math.random() < 0.3 ? 3 : Math.random() < 0.65 ? 2 : 1;
      spawnAsteroid(ax, ay, tier, Math.random() < 0.24);
    }
  }

  function spawnCrystal(x, y, value, isShard) {
    var a = Math.random() * PI2;
    var sp = rand(45, 130);
    run.crystals.push({
      x: x,
      y: y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      val: value,
      isShard: !!isShard,
      r: isShard ? 7 : 5.5,
      rot: rand(0, PI2),
      life: 32
    });
  }

  // ===== MICRO-FOUNDRY NETWORK GRAPH =====
  function getBuildingLinkRange(b) {
    var base = Data.BUILDINGS[b.type].linkRange;
    return hasMeta('foundry_range') ? base * 1.25 : base;
  }

  function getBuildingRange(b) {
    var base = Data.BUILDINGS[b.type].range;
    return hasMeta('foundry_range') ? base * 1.2 : base;
  }

  function rebuildNetwork() {
    var blds = run.buildings;
    run.links = [];
    for (var i = 0; i < blds.length; i++) {
      blds[i].neighbors = [];
      blds[i].powerLevel = 0;
      blds[i].conduitBoost = 0;
    }

    // Connect valid pairs (up to 5 closest per building for crisp tactical web)
    var edgeKeys = {};
    for (var a = 0; a < blds.length; a++) {
      var ba = blds[a];
      var cands = [];
      for (var b = 0; b < blds.length; b++) {
        if (a === b) continue;
        var bb = blds[b];
        var maxR = Math.max(getBuildingLinkRange(ba), getBuildingLinkRange(bb));
        var d2 = distSq(ba.x, ba.y, bb.x, bb.y);
        if (d2 <= maxR * maxR) {
          cands.push({ idx: b, d2: d2 });
        }
      }
      cands.sort(function (u, v) { return u.d2 - v.d2; });
      var limit = Math.min(5, cands.length);
      for (var k = 0; k < limit; k++) {
        var nbIdx = cands[k].idx;
        var lo = Math.min(a, nbIdx);
        var hi = Math.max(a, nbIdx);
        var key = lo + '_' + hi;
        if (!edgeKeys[key]) {
          edgeKeys[key] = true;
          blds[lo].neighbors.push(blds[hi]);
          blds[hi].neighbors.push(blds[lo]);
          run.links.push({
            a: blds[lo],
            b: blds[hi],
            tripTick: 0
          });
        }
      }
    }

    // Connected component power propagation
    var visited = {};
    for (var s = 0; s < blds.length; s++) {
      if (visited[blds[s].id]) continue;
      var comp = [];
      var q = [blds[s]];
      visited[blds[s].id] = true;
      var extractors = 0;
      var conduits = 0;
      while (q.length > 0) {
        var cur = q.shift();
        comp.push(cur);
        if (cur.type === 'extractor') extractors++;
        if (cur.type === 'conduit') conduits++;
        for (var n = 0; n < cur.neighbors.length; n++) {
          var nb = cur.neighbors[n];
          if (!visited[nb.id]) {
            visited[nb.id] = true;
            q.push(nb);
          }
        }
      }
      for (var c = 0; c < comp.length; c++) {
        comp[c].powerLevel = extractors;
        comp[c].conduitBoost = Math.min(3, conduits);
      }
    }
  }

  function isTripwireActive() {
    return chipStacks('laser_tripwire') > 0 || hasMeta('keystone_overheated');
  }

  function canPlaceBuilding(type, wx, wy) {
    if (!type || !Data.BUILDINGS[type]) return { ok: false, reason: 'Invalid' };
    var cost = buildingCost(type);
    if (run.flux < cost) return { ok: false, reason: 'Need ' + cost + ' Flux' };
    if (Math.hypot(wx, wy) > WORLD_RADIUS - 55) return { ok: false, reason: 'Outside Rift Boundary' };

    var def = Data.BUILDINGS[type];
    for (var i = 0; i < run.buildings.length; i++) {
      var b = run.buildings[i];
      if (dist(wx, wy, b.x, b.y) < def.radius + b.radius + 16) {
        return { ok: false, reason: 'Too close to another Foundry' };
      }
    }
    for (var j = 0; j < run.asteroids.length; j++) {
      var ast = run.asteroids[j];
      if (dist(wx, wy, ast.x, ast.y) < def.radius + ast.r + 8) {
        return { ok: false, reason: 'Blocked by Asteroid' };
      }
    }
    return { ok: true };
  }

  function placeBuilding(type, wx, wy) {
    var check = canPlaceBuilding(type, wx, wy);
    if (!check.ok) {
      spawnFloatText(wx, wy - 18, check.reason, '#ff6b86', 0.95);
      return false;
    }
    var def = Data.BUILDINGS[type];
    var cost = buildingCost(type);
    run.flux -= cost;
    run.foundriesBuilt++;

    var hpMult = 1 + (hasMeta('foundry_hp') ? 0.45 : 0) + chipStacks('aegis_grid') * 0.45;
    var maxHp = Math.round(def.hp * hpMult);

    var b = {
      id: run.idCounter++,
      type: type,
      x: wx,
      y: wy,
      radius: def.radius,
      hp: maxHp,
      maxHp: maxHp,
      angle: 0,
      rotor: Math.random() * PI2,
      fireCd: 0.25,
      mineTick: 0,
      mineTarget: null,
      capCd: rand(1.0, 2.2),
      flash: 0,
      neighbors: [],
      powerLevel: 0,
      conduitBoost: 0,
      droneIds: []
    };

    var prevLinks = run.links.length;
    run.buildings.push(b);
    rebuildNetwork();

    AudioFX.playBuild();
    if (run.links.length > prevLinks) {
      AudioFX.playConduitSnap();
      for (var i = 0; i < b.neighbors.length; i++) {
        spawnLightning(b.x, b.y, b.neighbors[i].x, b.neighbors[i].y, def.color, 2.4);
      }
    }
    spawnRing(wx, wy, def.radius * 3.1, def.color, 3, 0.34);
    spawnParticles(wx, wy, 16, def.color, 50, 170, 1.8, 3.8, 0.25, 0.55);
    addShake(4);

    if (!keys['ShiftLeft'] && !keys['ShiftRight']) {
      setBuildMode(null);
    }
    return true;
  }

  function spawnFluxPacket(fromB, toB) {
    if (run.packets.length > 90) return;
    run.packets.push({
      from: fromB,
      to: toB,
      t: 0,
      speed: 1.55 + chipStacks('superconductor') * 0.5 + fromB.conduitBoost * 0.25,
      hops: 2
    });
  }

  // ===== SLAMMER DRONES =====
  function spawnSlammerDrone(originX, originY, ownerBuildingId, isMini) {
    var a = Math.random() * PI2;
    var speedBase = (isMini ? 340 : 285) * (1 + (hasMeta('swarm_speed') ? 0.25 : 0) + chipStacks('berserk_thrusters') * 0.35);
    var dmgBase = (isMini ? 15 : 26) * (1 + (hasMeta('swarm_speed') ? 0.25 : 0) + chipStacks('berserk_thrusters') * 0.42);
    if (isMini && chipStacks('mitosis') > 1) {
      dmgBase *= 1 + (chipStacks('mitosis') - 1) * 0.35;
    }

    var drone = {
      id: run.idCounter++,
      ownerId: ownerBuildingId || 0,
      isMini: !!isMini,
      x: originX + Math.cos(a) * 14,
      y: originY + Math.sin(a) * 14,
      vx: Math.cos(a) * speedBase * 0.8,
      vy: Math.sin(a) * speedBase * 0.8,
      angle: a,
      speed: speedBase,
      damage: dmgBase,
      radius: isMini ? 6.5 : 10,
      hitsLeft: (isMini ? 2 : 3) + chipStacks('kinetic_armor'),
      hitCd: 0,
      life: isMini ? 6.5 + chipStacks('mitosis') * 1.2 : 16,
      trail: []
    };
    run.drones.push(drone);
    AudioFX.playDroneLaunch();
    spawnParticles(originX, originY, isMini ? 5 : 8, '#ff9f6b', 40, 120, 1.5, 3, 0.15, 0.35);
    return drone;
  }

  // ===== COMBAT & DAMAGE =====
  function getCritRoll(isDrone) {
    var chance = isDrone
      ? (hasMeta('swarm_crit') ? 0.28 : 0.08)
      : (0.1 + (hasMeta('pilot_guns') ? 0.12 : 0));
    var isCrit = Math.random() < chance;
    var mult = isCrit ? (2.0 + (hasMeta('rift_reroll') ? 0.25 : 0)) : 1.0;
    return { isCrit: isCrit, mult: mult };
  }

  function chainLightningFrom(x, y, baseDamage, jumps, color, excludeId) {
    var hitIds = {};
    if (excludeId) hitIds[excludeId] = true;
    var cx = x;
    var cy = y;
    var range = 250;

    for (var j = 0; j < jumps; j++) {
      var best = null;
      var bestD2 = range * range;
      for (var i = 0; i < run.enemies.length; i++) {
        var e = run.enemies[i];
        if (e.dead || hitIds[e.id]) continue;
        var d2 = distSq(cx, cy, e.x, e.y);
        if (d2 < bestD2) {
          bestD2 = d2;
          best = e;
        }
      }
      if (!best) break;
      hitIds[best.id] = true;
      spawnLightning(cx, cy, best.x, best.y, color || '#6cf8ff', 2.4);
      AudioFX.playLightning();
      damageEnemy(best, baseDamage, false, 'lightning', cx, cy);
      cx = best.x;
      cy = best.y;
    }
  }

  function damageAsteroid(ast, dmg, source, hitX, hitY) {
    if (ast.hp <= 0) return false;
    ast.hp -= dmg;
    ast.flash = 0.12;
    spawnParticles(hitX || ast.x, hitY || ast.y, 4, ast.geode ? '#ffd166' : '#5cefff', 40, 130, 1.5, 3.2, 0.15, 0.35);

    if (ast.hp > 0) {
      if (dmg >= 14) AudioFX.playRockCrack();
      return false;
    }

    // Shatter asteroid!
    AudioFX.playRockShatter();
    addShake(ast.r > 40 ? 7 : 4.5);
    if (ast.r > 40) addHitStop(0.02);
    spawnRing(ast.x, ast.y, ast.r * 2.2, ast.geode ? '#ffd166' : '#36f1cd', 2.6, 0.3);
    spawnParticles(ast.x, ast.y, 18, ast.geode ? '#ffd166' : '#45f5dc', 60, 210, 2, 4.6, 0.25, 0.65);

    var count = ast.r > 42 ? 6 : ast.r > 28 ? 4 : 3;
    var valPer = Math.max(3, Math.round(ast.fluxYield / count));
    for (var c = 0; c < count; c++) {
      spawnCrystal(ast.x, ast.y, valPer, false);
    }

    // Rift Shard drop from golden geodes or lucky rocks
    if (ast.geode || Math.random() < 0.25) {
      var shardAmt = Math.max(1, Math.round((ast.geode ? 3 : 1) * run.shardMult * (hasMeta('rift_shards') ? 1.3 : 1)));
      spawnCrystal(ast.x, ast.y, shardAmt, true);
    }

    // Volatile Shatter on player kills
    if (source === 'player' && chipStacks('volatile_shatter') > 0) {
      triggerVolatileExplosion(ast.x, ast.y, 42 * chipStacks('volatile_shatter'), 130);
    }

    return true;
  }

  function triggerVolatileExplosion(x, y, dmg, rad) {
    AudioFX.playExplosion(false);
    spawnRing(x, y, rad, '#ff7b54', 3.5, 0.32);
    spawnParticles(x, y, 22, '#ff8f5c', 80, 260, 2, 4.5, 0.2, 0.55);
    addShake(6);

    for (var i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i];
      if (!e.dead && dist(x, y, e.x, e.y) <= rad + e.radius) {
        damageEnemy(e, dmg, false, 'explosion', x, y);
      }
    }
    for (var j = 0; j < run.asteroids.length; j++) {
      var a = run.asteroids[j];
      if (a.hp > 0 && dist(x, y, a.x, a.y) <= rad + a.r) {
        damageAsteroid(a, dmg * 0.9, 'explosion', a.x, a.y);
      }
    }
  }

  function damageEnemy(e, dmg, isCrit, source, fromX, fromY) {
    if (e.dead) return false;

    // Boss weakpoint check first
    if (e.type === 'leviathan' && e.weakpoints && fromX !== undefined && fromY !== undefined) {
      for (var w = 0; w < e.weakpoints.length; w++) {
        var wp = e.weakpoints[w];
        if (wp.hp <= 0) continue;
        var wx = e.x + Math.cos(e.wpAngle + wp.offset) * (e.radius + 14);
        var wy = e.y + Math.sin(e.wpAngle + wp.offset) * (e.radius + 14);
        if (dist(fromX, fromY, wx, wy) < 42) {
          wp.hp -= dmg * 1.15;
          wp.flash = 0.14;
          spawnFloatText(wx, wy - 14, Math.round(dmg * 1.15) + '!', '#ffd166', 1.15);
          if (wp.hp <= 0) {
            AudioFX.playExplosion(true);
            addShake(14);
            addHitStop(0.045);
            spawnRing(wx, wy, 130, '#ffd166', 4.5, 0.42);
            spawnParticles(wx, wy, 32, '#ffd166', 90, 280, 2.2, 5.2, 0.3, 0.75);
            showToast('LEVIATHAN WEAKPOINT SHATTERED!', '#ffd166');
            var bonus = Math.round(e.maxHp * 0.12);
            e.hp -= bonus;
            spawnFloatText(e.x, e.y - 40, '-' + bonus + ' CORE BREACH!', '#ffd166', 1.45);
            for (var s = 0; s < 3; s++) {
              spawnCrystal(wx, wy, Math.max(2, Math.round(3 * run.shardMult)), true);
            }
          }
          break;
        }
      }
    }

    // Phalanx front energy shield absorption
    if (e.shield > 0 && fromX !== undefined && fromY !== undefined) {
      var hitAng = Math.atan2(fromY - e.y, fromX - e.x);
      if (Math.abs(angleDiff(e.angle, hitAng)) < 1.15) {
        var shieldDmg = source === 'drone' && chipStacks('kinetic_armor') > 0 ? dmg * 2.0 : dmg * 0.8;
        e.shield = Math.max(0, e.shield - shieldDmg);
        e.shieldFlash = 0.15;
        spawnParticles(e.x + Math.cos(hitAng) * e.radius, e.y + Math.sin(hitAng) * e.radius, 6, '#62d9ff', 40, 140, 1.5, 3, 0.12, 0.28);
        spawnFloatText(e.x, e.y - e.radius, Math.round(shieldDmg), '#62d9ff', 0.85);
        AudioFX.playHit(false);
        return false;
      }
    }

    var finalDmg = dmg;
    if (e.type === 'leviathan' && source === 'drone' && chipStacks('kinetic_armor') > 0) {
      finalDmg *= 2.0;
    }

    e.hp -= finalDmg;
    e.flash = 0.1;
    AudioFX.playHit(isCrit);

    if (finalDmg >= 4) {
      spawnFloatText(
        e.x,
        e.y - e.radius - 4,
        isCrit ? Math.round(finalDmg) + '!' : String(Math.round(finalDmg)),
        isCrit ? '#ffd166' : (source === 'tripwire' ? '#e39eff' : '#ffffff'),
        isCrit ? 1.28 : 0.92
      );
    }

    if (e.hp > 0) return false;

    // Enemy killed!
    e.dead = true;
    run.kills++;
    saveData.stats.totalKills++;

    var isBoss = e.type === 'leviathan';
    AudioFX.playExplosion(isBoss);
    addShake(isBoss ? 18 : 5.5);
    if (isBoss) addHitStop(0.055);
    else if (isCrit) addHitStop(0.018);

    spawnRing(e.x, e.y, e.radius * (isBoss ? 4.2 : 2.5), e.color, isBoss ? 5 : 2.5, isBoss ? 0.6 : 0.3);
    spawnParticles(e.x, e.y, isBoss ? 65 : 16, e.color, 70, isBoss ? 360 : 210, 2, isBoss ? 6 : 4, 0.25, isBoss ? 1.0 : 0.55);

    // XP & Level-up
    grantXp(e.xp);

    // Flux Crystal drop
    var crystalDrops = isBoss ? 12 : (e.flux >= 10 ? 2 : 1);
    var perVal = Math.max(2, Math.round(e.flux / crystalDrops));
    for (var c = 0; c < crystalDrops; c++) {
      spawnCrystal(e.x, e.y, perVal, false);
    }

    // Rift Shard drop
    var shardRate = e.shardChance;
    if (isBoss) {
      run.bossesKilled++;
      saveData.stats.bossesKilled++;
      var bossShards = Math.round(28 * run.shardMult * (hasMeta('rift_shards') ? 1.3 : 1));
      for (var bs = 0; bs < 7; bs++) {
        spawnCrystal(e.x, e.y, Math.max(2, Math.round(bossShards / 7)), true);
      }
      showToast('RIFT LEVIATHAN DESTROYED! +' + bossShards + ' SHARDS DROPPED', '#ffd166');
    } else if (Math.random() < shardRate) {
      var shVal = Math.max(1, Math.round((e.type === 'phalanx' || e.type === 'artillery' ? 2 : 1) * run.shardMult * (hasMeta('rift_shards') ? 1.3 : 1)));
      spawnCrystal(e.x, e.y, shVal, true);
    }

    // Splitter Mine splits into 3 mini-swarmers
    if (e.type === 'splitter') {
      for (var sp = 0; sp < 3; sp++) {
        var sa = (sp / 3) * PI2 + Math.random();
        spawnEnemy('mini_swarmer', e.x + Math.cos(sa) * 18, e.y + Math.sin(sa) * 18, run.wavePlan ? run.wavePlan.hpScale : 1, run.wavePlan ? run.wavePlan.dmgScale : 1);
      }
    }

    // Siphon Matrix heal on kill
    var vamp = chipStacks('vampiric_hull');
    if (vamp > 0) {
      var p = run.player;
      p.shield = Math.min(p.maxShield, p.shield + 5 + (vamp - 1) * 3);
      p.hull = Math.min(p.maxHull, p.hull + 2.5 + (vamp - 1) * 1.5);
    }

    // Volatile Shatter
    if (source === 'player' && chipStacks('volatile_shatter') > 0) {
      triggerVolatileExplosion(e.x, e.y, 44 * chipStacks('volatile_shatter'), 135);
    }

    return true;
  }

  function grantXp(amount) {
    run.xp += amount;
    while (run.xp >= run.xpNext) {
      run.xp -= run.xpNext;
      run.level++;
      run.xpNext = Math.round(run.xpNext * 1.34 + 28);
      run.pendingDrafts++;
      AudioFX.playDraftOpen();
      showToast('CIRCUIT LEVEL ' + run.level + '! Press [TAB] to Socket Chip', '#c77dff');
    }
  }

  function damagePlayer(dmg) {
    var p = run.player;
    if (p.invuln > 0 || p.dashTime > 0 || mode !== 'playing') return;

    if (p.aegisActive && chipStacks('aegis_grid') > 0) {
      dmg *= 0.75;
    }

    p.shieldDelay = 3.2;
    p.invuln = 0.28;
    AudioFX.playDamage();
    addShake(10);
    spawnParticles(p.x, p.y, 12, '#ff477e', 60, 190, 1.8, 3.8, 0.2, 0.45);

    if (p.shield > 0) {
      var absorbed = Math.min(p.shield, dmg);
      p.shield -= absorbed;
      dmg -= absorbed;
    }
    if (dmg > 0) {
      p.hull = Math.max(0, p.hull - dmg);
    }

    if (p.hull <= 0) {
      endRun(false);
    }
  }

  function damageBuilding(b, dmg) {
    b.hp -= dmg;
    b.flash = 0.12;
    if (b.hp > 0) return;

    // Foundry destroyed
    AudioFX.playExplosion(true);
    addShake(9);
    spawnRing(b.x, b.y, 90, Data.BUILDINGS[b.type].color, 3.5, 0.38);
    spawnParticles(b.x, b.y, 26, Data.BUILDINGS[b.type].color, 70, 220, 2, 4.5, 0.25, 0.65);

    // Overheated Grid Keystone: Colossal Plasma Nova!
    if (hasMeta('keystone_overheated')) {
      showToast('OVERHEATED FOUNDRY DETONATION!', '#ff7b54');
      triggerVolatileExplosion(b.x, b.y, 170, 230);
    }

    var idx = run.buildings.indexOf(b);
    if (idx !== -1) run.buildings.splice(idx, 1);
    rebuildNetwork();
  }

  // ===== ENEMY SPAWNING & WAVES =====
  function spawnEnemy(type, x, y, hpScale, dmgScale) {
    var def = Data.ENEMIES[type];
    var e = {
      id: run.idCounter++,
      type: type,
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      angle: Math.atan2(run.player.y - y, run.player.x - x),
      radius: def.radius,
      hp: Math.round(def.hp * hpScale),
      maxHp: Math.round(def.hp * hpScale),
      shield: def.shield ? Math.round(def.shield * hpScale) : 0,
      maxShield: def.shield ? Math.round(def.shield * hpScale) : 0,
      speed: def.speed,
      damage: Math.round(def.damage * dmgScale),
      xp: def.xp,
      flux: def.flux,
      shardChance: def.shardChance,
      color: def.color,
      accent: def.accent,
      flash: 0,
      shieldFlash: 0,
      stun: 0,
      dead: false,
      fireCd: rand(1.1, 2.3),
      telegraph: 0,
      teleTargetX: 0,
      teleTargetY: 0,
      weavePhase: rand(0, PI2),
      tripImmunity: 0
    };

    if (type === 'leviathan') {
      var wpHp = Math.round(e.maxHp * 0.16);
      e.wpAngle = 0;
      e.weakpoints = [
        { offset: 0, hp: wpHp, maxHp: wpHp, flash: 0 },
        { offset: PI2 / 3, hp: wpHp, maxHp: wpHp, flash: 0 },
        { offset: (PI2 * 2) / 3, hp: wpHp, maxHp: wpHp, flash: 0 }
      ];
      e.phase = 1;
      e.aiTimer = 2.0;
      e.aiPattern = 0;
      e.laserState = 'idle'; // 'idle' | 'warn' | 'firing'
      e.laserTimer = 0;
      e.laserAngle = 0;
      e.laserSweepDir = 1;
      AudioFX.playBossWarn();
      addShake(14);
      showToast('WARNING: RIFT LEVIATHAN ENTERING SECTOR!', '#ff476f');
    }

    run.enemies.push(e);
    return e;
  }

  function startWave(waveNum) {
    run.wave = waveNum;
    run.wavePlan = Data.getWavePlan(waveNum);
    run.waveSpawnIndex = 0;
    run.waveSpawnTimer = 0.7;
    run.waveTotalEnemies = run.wavePlan.spawns.length;
    run.waveState = 'combat';
    run.beacon = null;
    if (hasMeta('rift_reroll')) run.freeRerollAvailable = true;

    replenishAsteroids(26);
    showToast('WAVE ' + waveNum + (run.wavePlan.isBoss ? ' — LEVIATHAN ALERT!' : ' INCOMING'), run.wavePlan.isBoss ? '#ff476f' : '#36f1cd');
  }

  function onWaveCleared() {
    run.flux += 22 + run.wave * 4;
    showToast('WAVE ' + run.wave + ' CLEARED! +' + (22 + run.wave * 4) + ' FLUX', '#36f1cd');
    if (run.wave > saveData.stats.bestWave) {
      saveData.stats.bestWave = run.wave;
      persistSave();
    }

    // Queue a wave-clear Circuit Draft
    run.pendingDrafts++;
    run.pendingExtractionAfterDraft = (run.wave % 2 === 0);
    openDraftModal();
  }

  function spawnExtractionBeacon() {
    var p = run.player;
    var a = rand(0, PI2);
    var d = rand(240, 340);
    var bx = clamp(p.x + Math.cos(a) * d, -WORLD_RADIUS + 200, WORLD_RADIUS - 200);
    var by = clamp(p.y + Math.sin(a) * d, -WORLD_RADIUS + 200, WORLD_RADIUS - 200);
    run.beacon = {
      x: bx,
      y: by,
      radius: 82,
      timer: 18.0,
      maxTimer: 18.0,
      channel: 0,
      channelNeeded: 1.6
    };
    run.waveState = 'extracting';
    AudioFX.playDraftOpen();
    showToast('RIFT EXTRACTION BEACON OPEN FOR 18s!', '#36f1cd');
  }

  function overclockDeeper() {
    if (!run || run.waveState !== 'extracting') return;
    run.beacon = null;
    run.depth++;
    run.shardMult = Number((1 + (run.depth - 1) * 0.65).toFixed(2));
    run.peakMult = Math.max(run.peakMult, run.shardMult);
    run.flux += 50;
    AudioFX.playOvercharge();
    addShake(10);
    spawnRing(run.player.x, run.player.y, 260, '#ff9f43', 4, 0.5);
    showToast('OVERCLOCKED TO DEPTH ' + run.depth + '! ×' + run.shardMult.toFixed(2) + ' SHARDS (+50 FLUX)', '#ff9f43');
    startWave(run.wave + 1);
  }

  function endRun(extracted) {
    mode = 'summary';
    selectedBuild = null;
    el.extractBanner.classList.add('hidden');
    el.bossHud.classList.add('hidden');
    el.buildHint.classList.add('hidden');

    var salvageRate = hasMeta('rift_salvage') ? 0.65 : 0.4;
    var bankedGain = extracted ? run.shards : Math.floor(run.shards * salvageRate);
    saveData.bankedShards += bankedGain;
    saveData.stats.totalRuns++;
    if (extracted) saveData.stats.totalExtracted++;
    if (run.wave > saveData.stats.bestWave) saveData.stats.bestWave = run.wave;
    persistSave();

    if (extracted) {
      AudioFX.playExtract();
      el.summaryEyebrow.textContent = 'RIFT EXTRACTION COMPLETE';
      el.summaryTitle.textContent = '100% CARGO SECURED';
      el.summarySubtitle.textContent = 'All unstable Rift Shards stabilized and transferred to your Orbital Foundry.';
    } else {
      AudioFX.playExplosion(true);
      el.summaryEyebrow.textContent = 'HULL BREACH // EMERGENCY SALVAGE';
      el.summaryTitle.textContent = 'COMMAND RIG LOST';
      el.summarySubtitle.textContent = 'Emergency tether salvaged ' + Math.round(salvageRate * 100) + '% of unbanked Rift Shards to your Orbital Foundry.';
    }

    el.summaryGrid.innerHTML =
      '<div class="sum-stat"><div class="label">WAVE REACHED</div><div class="val">WAVE ' + run.wave + '</div></div>' +
      '<div class="sum-stat"><div class="label">PEAK MULTIPLIER</div><div class="val">×' + run.peakMult.toFixed(2) + '</div></div>' +
      '<div class="sum-stat"><div class="label">HOSTILES SHATTERED</div><div class="val">' + run.kills + '</div></div>' +
      '<div class="sum-stat"><div class="label">FOUNDRIES DEPLOYED</div><div class="val">' + run.foundriesBuilt + '</div></div>' +
      '<div class="sum-stat gold"><div class="label">SHARDS BANKED</div><div class="val">+' + bankedGain + ' ✦</div></div>' +
      '<div class="sum-stat gold"><div class="label">TOTAL ORBITAL SHARDS</div><div class="val">' + saveData.bankedShards + ' ✦</div></div>';

    el.summaryModal.classList.remove('hidden');
    updateTitleStats();
  }

  // ===== CIRCUIT DRAFT UI =====
  function rollDraftChoices() {
    var pool = Data.CHIPS.slice();
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    // Try to include diverse channels when possible
    var picked = [];
    var seenCh = {};
    for (var k = 0; k < pool.length && picked.length < 3; k++) {
      if (!seenCh[pool[k].channel]) {
        seenCh[pool[k].channel] = true;
        picked.push(pool[k]);
      }
    }
    for (var m = 0; m < pool.length && picked.length < 3; m++) {
      if (picked.indexOf(pool[m]) === -1) picked.push(pool[m]);
    }
    activeDraftOptions = picked;
  }

  function renderDraftModal() {
    el.draftFluxText.textContent = Math.floor(run.flux);
    el.rerollCostText.textContent = run.freeRerollAvailable ? 'FREE' : String(run.rerollCost);
    el.draftTitle.textContent = 'SELECT A CIRCUIT CHIP (' + run.pendingDrafts + ' READY)';
    el.draftChoices.innerHTML = '';

    var chLabels = { rig: 'COMMAND RIG', hive: 'SWARM HIVES', grid: 'CONDUIT GRID' };
    for (var i = 0; i < activeDraftOptions.length; i++) {
      (function (chip) {
        var stacks = chipStacks(chip.id);
        var btn = document.createElement('button');
        btn.className = 'chip-card ' + chip.channel;
        btn.innerHTML =
          '<div class="chip-top">' +
            '<span class="chip-channel-badge">' + chLabels[chip.channel] + '</span>' +
            '<span class="chip-stack-badge">' + (stacks > 0 ? 'STACK ×' + stacks + ' → ×' + (stacks + 1) : 'NEW SOCKET') + '</span>' +
          '</div>' +
          '<div class="chip-name">' + chip.name + '</div>' +
          '<div class="chip-desc">' + chip.desc + '</div>' +
          '<div class="chip-synergy">' + chip.synergy + '</div>';
        btn.addEventListener('click', function () {
          socketChip(chip);
        });
        el.draftChoices.appendChild(btn);
      })(activeDraftOptions[i]);
    }
  }

  function openDraftModal() {
    if (!run || run.pendingDrafts <= 0) return;
    mode = 'draft';
    setBuildMode(null);
    if (activeDraftOptions.length === 0) rollDraftChoices();
    renderDraftModal();
    el.draftModal.classList.remove('hidden');
    AudioFX.playDraftOpen();
  }

  function socketChip(chip) {
    run.chips[chip.id] = (run.chips[chip.id] || 0) + 1;
    run.pendingDrafts = Math.max(0, run.pendingDrafts - 1);
    activeDraftOptions = [];
    AudioFX.playDraftPick();

    // Immediate passive stat hooks
    if (chip.id === 'vampiric_hull') {
      var gain = Math.round(run.player.maxShield * 0.2);
      run.player.maxShield += gain;
      run.player.shield = Math.min(run.player.maxShield, run.player.shield + gain);
    }
    if (chip.id === 'aegis_grid') {
      for (var i = 0; i < run.buildings.length; i++) {
        var b = run.buildings[i];
        var add = Math.round(Data.BUILDINGS[b.type].hp * 0.45);
        b.maxHp += add;
        b.hp += add;
      }
    }

    refreshCircuitHud();
    showToast('SOCKETED: ' + chip.name + ' (×' + run.chips[chip.id] + ')', chip.channel === 'rig' ? '#36f1cd' : chip.channel === 'hive' ? '#ff7b54' : '#c77dff');

    if (run.pendingDrafts > 0) {
      rollDraftChoices();
      renderDraftModal();
    } else {
      closeDraftModal();
    }
  }

  function closeDraftModal() {
    el.draftModal.classList.add('hidden');
    mode = 'playing';

    if (run.waveState === 'combat' && run.waveSpawnIndex >= run.wavePlan.spawns.length && run.enemies.length === 0) {
      if (run.pendingExtractionAfterDraft) {
        run.pendingExtractionAfterDraft = false;
        spawnExtractionBeacon();
      } else {
        run.waveState = 'intermission';
        run.waveIntermissionTimer = 2.0;
      }
    }
  }

  function refreshCircuitHud() {
    if (!run) return;
    var map = { rig: el.socketsRig, hive: el.socketsHive, grid: el.socketsGrid };
    var channels = ['rig', 'hive', 'grid'];
    for (var c = 0; c < channels.length; c++) {
      var ch = channels[c];
      var container = map[ch];
      container.innerHTML = '';
      var count = 0;
      for (var i = 0; i < Data.CHIPS.length; i++) {
        var chip = Data.CHIPS[i];
        if (chip.channel !== ch) continue;
        var st = chipStacks(chip.id);
        if (st <= 0) continue;
        count++;
        (function (chp, stacks) {
          var pill = document.createElement('span');
          pill.className = 'socket-pill ' + chp.channel;
          pill.innerHTML = chp.short + (stacks > 1 ? ' <span class="socket-stack">×' + stacks + '</span>' : '');
          pill.addEventListener('mouseenter', function (ev) {
            el.socketTooltip.innerHTML = '<strong>' + chp.name + ' (×' + stacks + ')</strong>' + chp.desc;
            el.socketTooltip.classList.remove('hidden');
            positionSocketTooltip(ev);
          });
          pill.addEventListener('mousemove', positionSocketTooltip);
          pill.addEventListener('mouseleave', function () {
            el.socketTooltip.classList.add('hidden');
          });
          container.appendChild(pill);
        })(chip, st);
      }
      if (count === 0) {
        var empty = document.createElement('span');
        empty.className = 'socket-empty';
        empty.textContent = 'Empty channel';
        container.appendChild(empty);
      }
    }
  }

  function positionSocketTooltip(ev) {
    el.socketTooltip.style.left = Math.min(vw - 265, ev.clientX + 14) + 'px';
    el.socketTooltip.style.top = Math.min(vh - 110, ev.clientY + 14) + 'px';
  }

  // ===== ORBITAL CONSTELLATION UI =====
  function isNodeAvailable(node) {
    if (hasMeta(node.id)) return false;
    if (!node.parents || node.parents.length === 0) return true;
    for (var i = 0; i < node.parents.length; i++) {
      if (hasMeta(node.parents[i])) return true;
    }
    return false;
  }

  function openConstellation(returnTo) {
    constellationReturnMode = returnTo || mode;
    el.titleOverlay.classList.add('hidden');
    el.summaryModal.classList.add('hidden');
    el.constellationModal.classList.remove('hidden');
    renderConstellation();
  }

  function closeConstellation() {
    el.constellationModal.classList.add('hidden');
    updateTitleStats();
    if (constellationReturnMode === 'summary') {
      el.summaryModal.classList.remove('hidden');
    } else {
      el.titleOverlay.classList.remove('hidden');
    }
  }

  function renderConstellation() {
    el.constBankedShards.textContent = saveData.bankedShards;
    var nodes = Data.CONSTELLATION_NODES;
    var byId = {};
    for (var i = 0; i < nodes.length; i++) byId[nodes[i].id] = nodes[i];

    // Draw SVG constellation lines
    var svgHtml = '';
    for (var j = 0; j < nodes.length; j++) {
      var n = nodes[j];
      for (var p = 0; p < n.parents.length; p++) {
        var par = byId[n.parents[p]];
        if (!par) continue;
        var both = hasMeta(n.id) && hasMeta(par.id);
        var half = hasMeta(n.id) || hasMeta(par.id);
        var stroke = both ? '#36f1cd' : half ? 'rgba(255, 209, 102, 0.52)' : 'rgba(130, 165, 220, 0.22)';
        var width = both ? 3.2 : 2;
        svgHtml += '<line x1="' + par.x + '" y1="' + par.y + '" x2="' + n.x + '" y2="' + n.y + '" stroke="' + stroke + '" stroke-width="' + width + '" stroke-linecap="round" />';
      }
    }
    el.constSvg.innerHTML = svgHtml;

    // Draw interactive node buttons
    el.constNodesLayer.innerHTML = '';
    for (var k = 0; k < nodes.length; k++) {
      (function (node) {
        var unlocked = hasMeta(node.id);
        var avail = isNodeAvailable(node);
        var btn = document.createElement('button');
        btn.className = 'const-node branch-' + node.branch +
          (node.keystone ? ' keystone' : '') +
          (unlocked ? ' unlocked' : avail ? ' available' : '') +
          (selectedConstNodeId === node.id ? ' selected' : '');
        btn.style.left = (node.x / 1000 * 100) + '%';
        btn.style.top = (node.y / 600 * 100) + '%';
        btn.innerHTML =
          '<div class="node-inner">' +
            '<span class="node-glyph">' + node.glyph + '</span>' +
            '<span class="node-cost">' + (unlocked ? 'ON' : node.cost + '✦') + '</span>' +
          '</div>' +
          '<span class="node-caption">' + node.name + '</span>';

        btn.addEventListener('click', function () {
          selectedConstNodeId = node.id;
          renderConstellation();
        });
        btn.addEventListener('dblclick', function () {
          tryUnlockNode(node);
        });
        el.constNodesLayer.appendChild(btn);
      })(nodes[k]);
    }

    renderConstellationInspector(byId[selectedConstNodeId] || nodes[0]);
  }

  function tryUnlockNode(node) {
    if (hasMeta(node.id)) return;
    if (!isNodeAvailable(node)) {
      showToast('Unlock an adjacent connected node first.', '#ff6b86');
      return;
    }
    if (saveData.bankedShards < node.cost) {
      showToast('Need ' + node.cost + ' Banked Rift Shards.', '#ff6b86');
      return;
    }
    saveData.bankedShards -= node.cost;
    saveData.unlockedNodes.push(node.id);
    persistSave();
    AudioFX.playUnlock();
    renderConstellation();
    updateTitleStats();
  }

  function renderConstellationInspector(node) {
    var unlocked = hasMeta(node.id);
    var avail = isNodeAvailable(node);
    var canAfford = saveData.bankedShards >= node.cost;

    var statusText = unlocked
      ? '✓ ACTIVE PERMANENT UPGRADE'
      : !avail
        ? 'LOCKED — Unlock a connected node first'
        : canAfford
          ? 'READY TO UNLOCK (' + node.cost + ' ✦)'
          : 'INSUFFICIENT SHARDS (Need ' + node.cost + ' ✦)';

    var html =
      '<div class="inspector-eyebrow">' + node.branch.toUpperCase() + (node.keystone ? ' // RULE-BREAKING KEYSTONE' : ' NODE') + '</div>' +
      '<h3>' + node.name + '</h3>' +
      '<p>' + node.desc + '</p>' +
      '<div class="inspector-status">' + statusText + '</div>';

    if (!unlocked) {
      html += '<button id="btnUnlockSelected" class="btn-primary small" style="width:100%" ' + (avail && canAfford ? '' : 'disabled') + '>UNLOCK FOR ' + node.cost + ' ✦</button>';
    }

    html +=
      '<div class="branch-legend">' +
        '<div><span class="dot dot-pilot"></span> Pilot Systems</div>' +
        '<div><span class="dot dot-swarm"></span> Swarm Hives</div>' +
        '<div><span class="dot dot-foundry"></span> Foundry Grid</div>' +
        '<div><span class="dot dot-rift"></span> Rift Salvage</div>' +
        '<div><span class="dot dot-keystone"></span> Rule-Breaking Keystones</div>' +
      '</div>';

    el.constInspectorContent.innerHTML = html;

    var unlockBtn = document.getElementById('btnUnlockSelected');
    if (unlockBtn) {
      if (!avail || !canAfford) unlockBtn.style.opacity = '0.45';
      unlockBtn.addEventListener('click', function () {
        tryUnlockNode(node);
      });
    }
  }

  function refundConstellation() {
    var refund = 0;
    for (var i = 0; i < Data.CONSTELLATION_NODES.length; i++) {
      var n = Data.CONSTELLATION_NODES[i];
      if (n.id !== 'core_anchor' && hasMeta(n.id)) {
        refund += n.cost;
      }
    }
    if (refund === 0) return;
    saveData.bankedShards += refund;
    saveData.unlockedNodes = ['core_anchor'];
    persistSave();
    AudioFX.playCrystal(4);
    renderConstellation();
    updateTitleStats();
  }

  // ===== PLAYER ACTIONS =====
  function setBuildMode(type) {
    selectedBuild = selectedBuild === type ? null : type;
    var types = ['extractor', 'hive', 'turret', 'conduit'];
    for (var i = 0; i < types.length; i++) {
      var btn = document.getElementById('build-' + types[i]);
      if (btn) btn.classList.toggle('selected', selectedBuild === types[i]);
    }
    if (selectedBuild) {
      el.buildHintText.textContent = 'PLACING ' + Data.BUILDINGS[selectedBuild].name.toUpperCase() +
        ' (' + buildingCost(selectedBuild) + ' ◆) — Left-Click to Deploy • Hold SHIFT for Slow-Mo • Right-Click / ESC to Cancel';
      el.buildHint.classList.remove('hidden');
    } else {
      el.buildHint.classList.add('hidden');
    }
  }

  function firePrimaryWeapon() {
    var p = run.player;
    var rateMult = (1 + chipStacks('rapid_overclock') * 0.32) * (hasMeta('keystone_carrier') ? 1.5 : 1.0);
    p.fireCd = 0.165 / rateMult;
    p.recoil = 7;

    var split = chipStacks('split_shot');
    var count = 1 + (split > 0 ? 2 + (split - 1) : 0);
    var spread = count === 1 ? 0 : Math.min(0.46, 0.11 * (count - 1));
    var rail = chipStacks('railgun_pierce');
    var spd = (rail > 0 ? 1120 : 760) * (1 + chipStacks('rapid_overclock') * 0.18);
    var dmg = 22 * (hasMeta('pilot_guns') ? 1.22 : 1) * (1 + rail * 0.28);
    if (count > 1) dmg *= 0.84;

    AudioFX.playShoot(rail > 0);
    addShake(rail > 0 ? 2.8 : 1.3);

    var noseX = p.x + Math.cos(p.angle) * 22;
    var noseY = p.y + Math.sin(p.angle) * 22;
    spawnParticles(noseX, noseY, 4, rail > 0 ? '#a8ffff' : '#36f1cd', 60, 160, 1.5, 2.8, 0.08, 0.18);

    for (var i = 0; i < count; i++) {
      var frac = count === 1 ? 0 : (i / (count - 1)) - 0.5;
      var ang = p.angle + frac * spread;
      run.projectiles.push({
        x: noseX,
        y: noseY,
        vx: Math.cos(ang) * spd + p.vx * 0.15,
        vy: Math.sin(ang) * spd + p.vy * 0.15,
        angle: ang,
        damage: dmg,
        radius: rail > 0 ? 5.5 : 4.5,
        pierce: rail * 2,
        rail: rail > 0,
        source: 'player',
        color: rail > 0 ? '#9efeff' : '#36f1cd',
        life: rail > 0 ? 0.95 : 1.05,
        hitIds: {}
      });
    }
  }

  function triggerDash() {
    var p = run.player;
    if (p.dashCd > 0) return;
    var cdMult = (hasMeta('pilot_dash') ? 0.75 : 1) * Math.pow(0.85, chipStacks('rapid_overclock'));
    p.dashMaxCd = 2.1 * cdMult;
    p.dashCd = p.dashMaxCd;
    p.dashTime = 0.24;
    p.invuln = 0.34;

    var ix = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
    var iy = (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0) - (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0);
    var ang = (ix !== 0 || iy !== 0) ? Math.atan2(iy, ix) : p.angle;
    p.vx = Math.cos(ang) * 860;
    p.vy = Math.sin(ang) * 860;

    AudioFX.playDash();
    addShake(4.5);
    spawnRing(p.x, p.y, 64, '#5cefff', 2.5, 0.25);
    spawnParticles(p.x, p.y, 16, '#5cefff', 70, 220, 2, 3.8, 0.18, 0.42);

    if (hasMeta('pilot_dash')) {
      chainLightningFrom(p.x, p.y, 26, 3, '#5cefff', 0);
    }
  }

  function triggerPulseNova() {
    var p = run.player;
    if (p.novaCd > 0) return;
    var cdMult = (hasMeta('pilot_dash') ? 0.75 : 1) * Math.pow(0.85, chipStacks('rapid_overclock'));
    p.novaMaxCd = 8.5 * cdMult;
    p.novaCd = p.novaMaxCd;

    var rad = 290;
    AudioFX.playNova();
    addShake(11);
    spawnRing(p.x, p.y, rad, '#36f1cd', 5, 0.45);
    spawnRing(p.x, p.y, rad * 0.72, '#c77dff', 3, 0.36);
    spawnParticles(p.x, p.y, 32, '#36f1cd', 120, 340, 2, 4.6, 0.25, 0.65);

    for (var i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i];
      if (e.dead) continue;
      var d = dist(p.x, p.y, e.x, e.y);
      if (d <= rad + e.radius) {
        var ang = Math.atan2(e.y - p.y, e.x - p.x);
        var push = e.type === 'leviathan' ? 90 : 380;
        e.vx += Math.cos(ang) * push;
        e.vy += Math.sin(ang) * push;
        e.stun = e.type === 'leviathan' ? 0.25 : 1.15;
        damageEnemy(e, 48 * (hasMeta('pilot_guns') ? 1.22 : 1), false, 'player', p.x, p.y);
      }
    }
    for (var j = 0; j < run.asteroids.length; j++) {
      var a = run.asteroids[j];
      if (a.hp > 0 && dist(p.x, p.y, a.x, a.y) <= rad + a.r) {
        damageAsteroid(a, 72, 'player', a.x, a.y);
      }
    }
  }

  function triggerOverchargeSurge() {
    var p = run.player;
    if (p.surgeCd > 0) return;
    var cdMult = (hasMeta('pilot_dash') ? 0.75 : 1) * Math.pow(0.85, chipStacks('rapid_overclock'));
    p.surgeMaxCd = 15.0 * cdMult;
    p.surgeCd = p.surgeMaxCd;
    p.surgeActive = 5.5;

    AudioFX.playOvercharge();
    addShake(7);
    spawnRing(p.x, p.y, 380, '#ffd166', 4, 0.5);
    showToast('OVERCHARGE SURGE ACTIVE (5.5s) — +100% FOUNDRY & DRONE SPEED!', '#ffd166');
    for (var i = 0; i < run.buildings.length; i++) {
      var b = run.buildings[i];
      if (dist(p.x, p.y, b.x, b.y) <= 520) {
        spawnLightning(p.x, p.y, b.x, b.y, '#ffd166', 3);
      }
    }
  }

  // ===== START / RESET RUN =====
  function startNewRun() {
    AudioFX.unlock();
    run = createEmptyRun();
    seedInitialAsteroids();
    startWave(1);

    selectedBuild = null;
    activeDraftOptions = [];
    mode = 'playing';

    el.titleOverlay.classList.add('hidden');
    el.summaryModal.classList.add('hidden');
    el.constellationModal.classList.add('hidden');
    el.pauseModal.classList.add('hidden');
    el.draftModal.classList.add('hidden');
    el.hud.classList.remove('hidden');

    updateBuildCostsUI();
    refreshCircuitHud();
    syncHud();

    if (run.pendingDrafts > 0) {
      showToast('CIRCUIT INSIGHT READY! Press [TAB] to Socket Starting Chip', '#c77dff');
    }
  }

  function updateBuildCostsUI() {
    var types = ['extractor', 'hive', 'turret', 'conduit'];
    for (var i = 0; i < types.length; i++) {
      var t = types[i];
      var costEl = document.getElementById('cost-' + t);
      if (costEl) costEl.textContent = buildingCost(t) + ' ◆';
    }
  }

  function updateTitleStats() {
    el.titleBankedShards.textContent = saveData.bankedShards;
    var s = saveData.stats;
    el.titleStats.textContent =
      'BEST WAVE: ' + s.bestWave +
      '  •  EXTRACTIONS: ' + s.totalExtracted +
      '  •  LEVIATHANS SLAIN: ' + s.bossesKilled +
      '  •  TOTAL SHATTERED: ' + s.totalKills;
  }

  // ===== TITLE SCENIC DEMO =====
  var demoTime = 0;
  function renderTitleDemo(dt) {
    demoTime += dt;
    cam.x = Math.cos(demoTime * 0.16) * 140;
    cam.y = Math.sin(demoTime * 0.12) * 90;
    drawBackdrop();

    ctx.save();
    ctx.translate(vw * 0.5 - cam.x, vh * 0.5 - cam.y);

    // Scenic glowing network demo
    var nodes = [
      { x: -240, y: -90, color: '#36f1cd', r: 24 },
      { x: 0, y: -150, color: '#c77dff', r: 17 },
      { x: 250, y: -70, color: '#ff7b54', r: 25 },
      { x: 180, y: 155, color: '#56b4ff', r: 22 },
      { x: -170, y: 145, color: '#c77dff', r: 17 }
    ];
    var edges = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [1, 4]];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var e = 0; e < edges.length; e++) {
      var a = nodes[edges[e][0]];
      var b = nodes[edges[e][1]];
      ctx.strokeStyle = 'rgba(120, 210, 255, 0.25)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(199, 125, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      var pt = (demoTime * 0.55 + e * 0.27) % 1;
      var px = lerp(a.x, b.x, pt);
      var py = lerp(a.y, b.y, pt);
      ctx.fillStyle = '#72ffe8';
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, PI2);
      ctx.fill();
    }

    for (var i = 0; i < nodes.length; i++) {
      var nd = nodes[i];
      drawHex(nd.x, nd.y, nd.r, demoTime * (i % 2 === 0 ? 0.4 : -0.4), nd.color, 'rgba(10,18,34,0.85)');
    }

    // Orbiting scenic slammers
    for (var d = 0; d < 6; d++) {
      var da = demoTime * 1.15 + d * (PI2 / 6);
      var dr = 220 + Math.sin(demoTime * 2 + d) * 45;
      var dx = Math.cos(da) * dr;
      var dy = Math.sin(da) * dr;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(da + Math.PI / 2);
      ctx.fillStyle = '#ff8f5c';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, 6);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
  }

  // ===== MAIN UPDATE LOOP =====
  function updateGame(rawDt) {
    if (hitStop > 0) {
      hitStop -= rawDt;
      return;
    }

    var slowHeld = !!(keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyF']);
    el.abSlowmo.classList.toggle('active', slowHeld);
    var timeScale = slowHeld ? 0.25 : 1.0;
    var dt = rawDt * timeScale;
    time += dt;

    var p = run.player;

    // Cooldowns & buffs
    if (p.fireCd > 0) p.fireCd -= dt;
    if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 36);
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.dashTime > 0) p.dashTime = Math.max(0, p.dashTime - dt);
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.novaCd > 0) p.novaCd = Math.max(0, p.novaCd - dt);
    if (p.surgeCd > 0) p.surgeCd = Math.max(0, p.surgeCd - dt);
    if (p.surgeActive > 0) p.surgeActive = Math.max(0, p.surgeActive - dt);

    if (run.crystalComboTimer > 0) {
      run.crystalComboTimer -= dt;
      if (run.crystalComboTimer <= 0) run.crystalCombo = 0;
    }

    // Shield recharge
    if (p.shieldDelay > 0) {
      p.shieldDelay -= dt;
    } else if (p.shield < p.maxShield) {
      p.shield = Math.min(p.maxShield, p.shield + (14 + p.maxShield * 0.08) * dt);
    }

    // Player movement
    var ix = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
    var iy = (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0) - (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0);
    if (ix !== 0 || iy !== 0) {
      var inv = 1 / Math.hypot(ix, iy);
      ix *= inv;
      iy *= inv;
    }

    var accel = p.dashTime > 0 ? 450 : 1480;
    p.vx += ix * accel * dt;
    p.vy += iy * accel * dt;
    var drag = Math.pow(p.dashTime > 0 ? 0.14 : 0.022, dt);
    p.vx *= drag;
    p.vy *= drag;

    var maxSpeed = p.dashTime > 0 ? 920 : 355;
    var curSpd = Math.hypot(p.vx, p.vy);
    if (curSpd > maxSpeed) {
      p.vx = (p.vx / curSpd) * maxSpeed;
      p.vy = (p.vy / curSpd) * maxSpeed;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Soft Rift Boundary containment
    var pDist = Math.hypot(p.x, p.y);
    if (pDist > WORLD_RADIUS - 28) {
      var ba = Math.atan2(p.y, p.x);
      p.x = Math.cos(ba) * (WORLD_RADIUS - 28);
      p.y = Math.sin(ba) * (WORLD_RADIUS - 28);
      p.vx *= -0.35;
      p.vy *= -0.35;
    }

    // Dash afterimages & thruster particles
    if (p.dashTime > 0) {
      p.afterimages.push({ x: p.x, y: p.y, angle: p.angle, life: 0.24, maxLife: 0.24 });
    }
    for (var ai = p.afterimages.length - 1; ai >= 0; ai--) {
      p.afterimages[ai].life -= dt;
      if (p.afterimages[ai].life <= 0) p.afterimages.splice(ai, 1);
    }
    if ((ix !== 0 || iy !== 0) && Math.random() < 0.7) {
      var backX = p.x - Math.cos(p.angle) * 16;
      var backY = p.y - Math.sin(p.angle) * 16;
      run.particles.push({
        x: backX + rand(-3, 3),
        y: backY + rand(-3, 3),
        vx: -ix * rand(70, 140) + rand(-25, 25),
        vy: -iy * rand(70, 140) + rand(-25, 25),
        r: rand(2, 4),
        color: p.surgeActive > 0 ? '#ffd166' : '#36f1cd',
        life: 0.22,
        maxLife: 0.22,
        drag: 0.92
      });
    }

    // Camera follow with mouse lead + shake
    mouse.wx = cam.x + (mouse.sx - vw * 0.5);
    mouse.wy = cam.y + (mouse.sy - vh * 0.5);
    p.angle = Math.atan2(mouse.wy - p.y, mouse.wx - p.x);

    var leadX = clamp((mouse.sx - vw * 0.5) * 0.14, -110, 110);
    var leadY = clamp((mouse.sy - vh * 0.5) * 0.14, -90, 90);
    cam.x = lerp(cam.x, p.x + leadX, 1 - Math.pow(0.001, rawDt));
    cam.y = lerp(cam.y, p.y + leadY, 1 - Math.pow(0.001, rawDt));

    if (shakeMag > 0.1) {
      shakeX = rand(-shakeMag, shakeMag);
      shakeY = rand(-shakeMag, shakeMag);
      shakeMag *= Math.pow(0.002, rawDt);
    } else {
      shakeMag = 0;
      shakeX = 0;
      shakeY = 0;
    }

    // Firing primary weapon (only when not placing a building)
    if (!selectedBuild && (mouse.down || autoFire) && p.fireCd <= 0) {
      firePrimaryWeapon();
    }

    // Keystone: Zero-Static Carrier onboard Slammer Hive
    if (hasMeta('keystone_carrier')) {
      p.carrierTimer -= dt;
      if (p.carrierTimer <= 0) {
        var onboardCount = 0;
        for (var cd = 0; cd < run.drones.length; cd++) {
          if (run.drones[cd].ownerId === -1 && !run.drones[cd].isMini) onboardCount++;
        }
        if (onboardCount < 3 + chipStacks('berserk_thrusters')) {
          spawnSlammerDrone(p.x, p.y, -1, false);
        }
        p.carrierTimer = 2.1 / (p.surgeActive > 0 ? 1.8 : 1);
      }
    }

    // Check Aegis Mesh aura near linked beams
    p.aegisActive = false;
    if (chipStacks('aegis_grid') > 0) {
      for (var al = 0; al < run.links.length; al++) {
        var lk = run.links[al];
        if (pointToSegmentDistSq(p.x, p.y, lk.a.x, lk.a.y, lk.b.x, lk.b.y) < 110 * 110) {
          p.aegisActive = true;
          break;
        }
      }
    }

    // Update world systems
    updateWaveSystem(dt);
    updateAsteroids(dt);
    updateBuildings(dt);
    updateLinksAndPackets(dt);
    updateDrones(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
    updateCrystals(dt);
    updateEffects(dt);
    syncHud();
  }

  function updateWaveSystem(dt) {
    if (run.waveState === 'combat') {
      if (run.waveSpawnIndex < run.wavePlan.spawns.length) {
        run.waveSpawnTimer -= dt;
        if (run.waveSpawnTimer <= 0) {
          var type = run.wavePlan.spawns[run.waveSpawnIndex++];
          var ang = Math.random() * PI2;
          var distFromPlayer = rand(680, 920);
          var sx = run.player.x + Math.cos(ang) * distFromPlayer;
          var sy = run.player.y + Math.sin(ang) * distFromPlayer;
          var sRad = Math.hypot(sx, sy);
          if (sRad > WORLD_RADIUS - 80) {
            sx = (sx / sRad) * (WORLD_RADIUS - 80);
            sy = (sy / sRad) * (WORLD_RADIUS - 80);
          }
          spawnEnemy(type, sx, sy, run.wavePlan.hpScale, run.wavePlan.dmgScale);
          run.waveSpawnTimer = run.wavePlan.spawnInterval;
        }
      } else if (run.enemies.length === 0) {
        onWaveCleared();
      }
    } else if (run.waveState === 'intermission') {
      run.waveIntermissionTimer -= dt;
      if (run.waveIntermissionTimer <= 0) {
        startWave(run.wave + 1);
      }
    } else if (run.waveState === 'extracting' && run.beacon) {
      var b = run.beacon;
      b.timer -= dt;
      if (dist(run.player.x, run.player.y, b.x, b.y) <= b.radius) {
        b.channel += dt;
        if (b.channel >= b.channelNeeded) {
          endRun(true);
          return;
        }
      } else {
        b.channel = Math.max(0, b.channel - dt * 0.8);
      }
      if (b.timer <= 0) {
        overclockDeeper();
      }
    }
  }

  function updateAsteroids(dt) {
    for (var i = run.asteroids.length - 1; i >= 0; i--) {
      var a = run.asteroids[i];
      if (a.hp <= 0) {
        run.asteroids.splice(i, 1);
        continue;
      }
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.angle += a.spin * dt;
      if (a.flash > 0) a.flash -= dt;

      var d = Math.hypot(a.x, a.y);
      if (d > WORLD_RADIUS - a.r - 20) {
        a.vx *= -0.9;
        a.vy *= -0.9;
      }

      // Gentle collision push with player
      var pd = dist(run.player.x, run.player.y, a.x, a.y);
      var minD = run.player.radius + a.r;
      if (pd < minD && pd > 0.01) {
        var nx = (run.player.x - a.x) / pd;
        var ny = (run.player.y - a.y) / pd;
        run.player.x = a.x + nx * minD;
        run.player.y = a.y + ny * minD;
      }
    }
  }

  function updateBuildings(dt) {
    var p = run.player;
    var superC = chipStacks('superconductor');
    var capPulse = chipStacks('capacitor_pulse');
    var aegis = chipStacks('aegis_grid');

    for (var i = run.buildings.length - 1; i >= 0; i--) {
      var b = run.buildings[i];
      if (b.flash > 0) b.flash -= dt;

      var surgeBoost = (p.surgeActive > 0 && dist(p.x, p.y, b.x, b.y) <= 520) ? 2.0 : 1.0;
      var linked = b.neighbors.length > 0;
      var powerMult = 1 + Math.min(3, b.powerLevel) * 0.28 + b.conduitBoost * 0.14 + (linked ? superC * (0.5 + Math.max(0, superC - 1) * 0.4) : 0);
      var speedMult = powerMult * surgeBoost;

      b.rotor += dt * (1.2 + (linked ? 1.4 : 0) + (surgeBoost > 1 ? 2.2 : 0));

      // Passive nanite / Aegis repair
      if (b.hp < b.maxHp) {
        var regen = (hasMeta('foundry_hp') ? 3.5 : 0) + (aegis > 0 && linked ? 6 * aegis : 0);
        if (regen > 0) b.hp = Math.min(b.maxHp, b.hp + regen * dt);
      }

      // Capacitor Pulse zap on Conduits & Extractors
      if (capPulse > 0 && (b.type === 'conduit' || b.type === 'extractor')) {
        b.capCd -= dt * surgeBoost;
        if (b.capCd <= 0) {
          b.capCd = Math.max(0.7, 2.3 - capPulse * 0.25);
          var zapTarget = findNearestEnemy(b.x, b.y, 260);
          if (zapTarget) {
            spawnLightning(b.x, b.y, zapTarget.x, zapTarget.y, '#c77dff', 2.8);
            AudioFX.playLightning();
            zapTarget.stun = Math.max(zapTarget.stun, 0.45);
            damageEnemy(zapTarget, 24 * capPulse, false, 'lightning', b.x, b.y);
          }
        }
      }

      // Type-specific logic
      if (b.type === 'extractor') {
        var range = getBuildingRange(b);
        var nearestAst = null;
        var bestD2 = range * range;
        for (var a = 0; a < run.asteroids.length; a++) {
          var ast = run.asteroids[a];
          var d2 = distSq(b.x, b.y, ast.x, ast.y);
          if (d2 < bestD2) {
            bestD2 = d2;
            nearestAst = ast;
          }
        }
        b.mineTarget = nearestAst;
        b.mineTick += dt * speedMult;

        var yieldMult = hasMeta('foundry_power') ? 1.3 : 1.0;
        if (nearestAst) {
          b.angle = Math.atan2(nearestAst.y - b.y, nearestAst.x - b.x);
          if (b.mineTick >= 0.48) {
            b.mineTick = 0;
            damageAsteroid(nearestAst, 10 * yieldMult, 'extractor', nearestAst.x, nearestAst.y);
            run.flux += 2.2 * yieldMult;
            if (b.neighbors.length > 0) {
              var dest = b.neighbors[Math.floor(Math.random() * b.neighbors.length)];
              spawnFluxPacket(b, dest);
            }
          }
        } else if (b.mineTick >= 1.6) {
          // Ambient rift siphon even without rocks
          b.mineTick = 0;
          run.flux += 2 * yieldMult;
          if (b.neighbors.length > 0) {
            spawnFluxPacket(b, b.neighbors[Math.floor(Math.random() * b.neighbors.length)]);
          }
        }
      } else if (b.type === 'hive') {
        var maxDrones = Data.BUILDINGS.hive.maxDrones + (hasMeta('swarm_cap') ? 1 : 0) + chipStacks('berserk_thrusters');
        var active = 0;
        for (var d = 0; d < run.drones.length; d++) {
          if (run.drones[d].ownerId === b.id && !run.drones[d].isMini) active++;
        }
        b.fireCd -= dt * speedMult * (hasMeta('swarm_cap') ? 1.2 : 1.0);
        if (b.fireCd <= 0 && active < maxDrones) {
          b.fireCd = Data.BUILDINGS.hive.spawnCd;
          spawnSlammerDrone(b.x, b.y, b.id, false);
        }
      } else if (b.type === 'turret') {
        b.fireCd -= dt * speedMult;
        var tRange = getBuildingRange(b);
        var tgt = findNearestEnemy(b.x, b.y, tRange);
        if (tgt) {
          b.angle = Math.atan2(tgt.y - b.y, tgt.x - b.x);
          if (b.fireCd <= 0) {
            b.fireCd = Data.BUILDINGS.turret.fireCd;
            var tDmg = Data.BUILDINGS.turret.damage * (hasMeta('foundry_power') ? 1.28 : 1.0) * (1 + Math.min(2, b.powerLevel) * 0.18);
            AudioFX.playTurret();
            run.projectiles.push({
              x: b.x + Math.cos(b.angle) * 20,
              y: b.y + Math.sin(b.angle) * 20,
              vx: Math.cos(b.angle) * 740,
              vy: Math.sin(b.angle) * 740,
              angle: b.angle,
              damage: tDmg,
              radius: 4,
              pierce: 0,
              rail: false,
              source: 'turret',
              color: '#62d9ff',
              life: 0.72,
              hitIds: {}
            });
          }
        }
      }
    }
  }

  function updateLinksAndPackets(dt) {
    // Laser Tripwire damage along all network links
    if (isTripwireActive()) {
      var stacks = Math.max(1, chipStacks('laser_tripwire'));
      var dps = (48 + (stacks - 1) * 32) * (hasMeta('keystone_overheated') ? 1.6 : 1.0);
      var hitRad = 14 + stacks * 3;
      for (var i = 0; i < run.links.length; i++) {
        var lk = run.links[i];
        lk.tripTick += dt;
        if (lk.tripTick >= 0.14) {
          lk.tripTick = 0;
          for (var j = 0; j < run.enemies.length; j++) {
            var e = run.enemies[j];
            if (e.dead) continue;
            var rSum = hitRad + e.radius;
            if (pointToSegmentDistSq(e.x, e.y, lk.a.x, lk.a.y, lk.b.x, lk.b.y) <= rSum * rSum) {
              damageEnemy(e, dps * 0.14, false, 'tripwire', (lk.a.x + lk.b.x) * 0.5, (lk.a.y + lk.b.y) * 0.5);
              spawnParticles(e.x, e.y, 2, '#e39eff', 30, 90, 1.5, 2.8, 0.1, 0.22);
            }
          }
        }
      }
    }

    // Update animated Flux resource packets traveling along network edges
    for (var p = run.packets.length - 1; p >= 0; p--) {
      var pk = run.packets[p];
      if (pk.from.hp <= 0 || pk.to.hp <= 0) {
        run.packets.splice(p, 1);
        continue;
      }
      pk.t += dt * pk.speed;
      if (pk.t >= 1) {
        // Relay further through Conduits
        if (pk.to.type === 'conduit' && pk.hops > 0 && pk.to.neighbors.length > 1) {
          var nextOptions = [];
          for (var n = 0; n < pk.to.neighbors.length; n++) {
            if (pk.to.neighbors[n] !== pk.from) nextOptions.push(pk.to.neighbors[n]);
          }
          if (nextOptions.length > 0) {
            pk.from = pk.to;
            pk.to = nextOptions[Math.floor(Math.random() * nextOptions.length)];
            pk.t = 0;
            pk.hops--;
            continue;
          }
        }
        run.packets.splice(p, 1);
      }
    }
  }

  function updateDrones(dt) {
    var surgeMult = run.player.surgeActive > 0 ? 1.45 : 1.0;
    var mitosis = chipStacks('mitosis');
    var arcDet = chipStacks('arc_detonation');
    var refund = chipStacks('scrap_refund');

    for (var i = run.drones.length - 1; i >= 0; i--) {
      var d = run.drones[i];
      d.life -= dt;
      if (d.hitCd > 0) d.hitCd -= dt;
      if (d.life <= 0 || d.hitsLeft <= 0) {
        spawnParticles(d.x, d.y, 8, '#ff8f5c', 40, 130, 1.5, 3, 0.15, 0.35);
        run.drones.splice(i, 1);
        continue;
      }

      // Find best target: prioritize enemies within 650px, else nearest asteroid
      var target = findNearestEnemy(d.x, d.y, 720);
      var targetIsRock = false;
      if (!target) {
        var bestR2 = 620 * 620;
        for (var a = 0; a < run.asteroids.length; a++) {
          var ast = run.asteroids[a];
          var d2 = distSq(d.x, d.y, ast.x, ast.y);
          if (d2 < bestR2) {
            bestR2 = d2;
            target = ast;
            targetIsRock = true;
          }
        }
      }

      var tx = target ? target.x : run.player.x + Math.cos(time * 2 + d.id) * 140;
      var ty = target ? target.y : run.player.y + Math.sin(time * 2 + d.id) * 140;
      var desiredAng = Math.atan2(ty - d.y, tx - d.x);
      var maxSpd = d.speed * surgeMult;

      d.vx += Math.cos(desiredAng) * maxSpd * 4.4 * dt;
      d.vy += Math.sin(desiredAng) * maxSpd * 4.4 * dt;
      var sp = Math.hypot(d.vx, d.vy);
      if (sp > maxSpd) {
        d.vx = (d.vx / sp) * maxSpd;
        d.vy = (d.vy / sp) * maxSpd;
      }

      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle = Math.atan2(d.vy, d.vx);

      d.trail.push({ x: d.x, y: d.y });
      if (d.trail.length > (chipStacks('berserk_thrusters') > 0 ? 10 : 6)) d.trail.shift();

      if (d.hitCd > 0) continue;

      // Check collision with enemies
      var slammed = false;
      for (var eIdx = 0; eIdx < run.enemies.length; eIdx++) {
        var en = run.enemies[eIdx];
        if (en.dead) continue;
        if (dist(d.x, d.y, en.x, en.y) <= d.radius + en.radius + 4) {
          var cr = getCritRoll(true);
          var killed = damageEnemy(en, d.damage * cr.mult, cr.isCrit, 'drone', d.x, d.y);
          var pushA = Math.atan2(en.y - d.y, en.x - d.x);
          if (en.type !== 'leviathan') {
            en.vx += Math.cos(pushA) * 230;
            en.vy += Math.sin(pushA) * 230;
          }
          // Ricochet bounce
          d.vx = -Math.cos(pushA) * maxSpd * 0.85 + rand(-90, 90);
          d.vy = -Math.sin(pushA) * maxSpd * 0.85 + rand(-90, 90);
          d.hitsLeft--;
          d.hitCd = 0.16;
          slammed = true;

          if (refund > 0) {
            var gain = 3 + (refund - 1) * 2;
            run.flux += gain;
            if (Math.random() < 0.35) spawnCrystal(en.x, en.y, 4, false);
          }
          if (arcDet > 0) {
            chainLightningFrom(d.x, d.y, 18 * arcDet, 2 + arcDet, '#ffb366', en.id);
          }
          if (killed && mitosis > 0 && !d.isMini && run.drones.length < 48) {
            spawnSlammerDrone(en.x, en.y, d.ownerId, true);
            spawnSlammerDrone(en.x, en.y, d.ownerId, true);
          }
          break;
        }
      }

      if (slammed) continue;

      // Check collision with asteroids
      for (var rIdx = 0; rIdx < run.asteroids.length; rIdx++) {
        var rock = run.asteroids[rIdx];
        if (rock.hp <= 0) continue;
        if (dist(d.x, d.y, rock.x, rock.y) <= d.radius + rock.r + 2) {
          var rCr = getCritRoll(true);
          var shattered = damageAsteroid(rock, d.damage * 1.15 * rCr.mult, 'drone', d.x, d.y);
          var bounceA = Math.atan2(d.y - rock.y, d.x - rock.x);
          d.vx = Math.cos(bounceA) * maxSpd * 0.9;
          d.vy = Math.sin(bounceA) * maxSpd * 0.9;
          d.hitsLeft--;
          d.hitCd = 0.18;
          if (refund > 0) run.flux += 3 + (refund - 1) * 2;
          if (arcDet > 0) {
            spawnRing(d.x, d.y, 85, '#ffb366', 2, 0.22);
            chainLightningFrom(d.x, d.y, 16 * arcDet, 2, '#ffb366', 0);
          }
          if (shattered && mitosis > 0 && !d.isMini && run.drones.length < 48) {
            spawnSlammerDrone(rock.x, rock.y, d.ownerId, true);
            spawnSlammerDrone(rock.x, rock.y, d.ownerId, true);
          }
          break;
        }
      }
    }
  }

  function findNearestEnemy(x, y, maxRange) {
    var best = null;
    var bestD2 = maxRange * maxRange;
    for (var i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i];
      if (e.dead) continue;
      var d2 = distSq(x, y, e.x, e.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  function updateEnemies(dt) {
    var p = run.player;
    for (var i = run.enemies.length - 1; i >= 0; i--) {
      var e = run.enemies[i];
      if (e.dead) {
        run.enemies.splice(i, 1);
        continue;
      }
      if (e.flash > 0) e.flash -= dt;
      if (e.shieldFlash > 0) e.shieldFlash -= dt;
      if (e.stun > 0) {
        e.stun -= dt;
        e.vx *= Math.pow(0.05, dt);
        e.vy *= Math.pow(0.05, dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        continue;
      }

      // Target player or close building
      var tgtX = p.x;
      var tgtY = p.y;
      var tgtBuilding = null;
      var dToPlayer = dist(e.x, e.y, p.x, p.y);
      if (e.type !== 'leviathan') {
        var bestBd = dToPlayer * 0.72;
        for (var bi = 0; bi < run.buildings.length; bi++) {
          var b = run.buildings[bi];
          var bd = dist(e.x, e.y, b.x, b.y);
          if (bd < bestBd) {
            bestBd = bd;
            tgtBuilding = b;
            tgtX = b.x;
            tgtY = b.y;
          }
        }
      }

      var angToTgt = Math.atan2(tgtY - e.y, tgtX - e.x);
      var dToTgt = dist(e.x, e.y, tgtX, tgtY);

      if (e.type === 'leviathan') {
        updateBossAI(e, dt, p);
      } else if (e.type === 'artillery') {
        e.angle = angToTgt;
        if (dToTgt > 350) {
          e.vx = lerp(e.vx, Math.cos(angToTgt) * e.speed, dt * 3);
          e.vy = lerp(e.vy, Math.sin(angToTgt) * e.speed, dt * 3);
        } else if (dToTgt < 210) {
          e.vx = lerp(e.vx, -Math.cos(angToTgt) * e.speed * 0.7, dt * 3);
          e.vy = lerp(e.vy, -Math.sin(angToTgt) * e.speed * 0.7, dt * 3);
        } else {
          e.vx *= Math.pow(0.08, dt);
          e.vy *= Math.pow(0.08, dt);
        }

        if (e.telegraph > 0) {
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            var fa = Math.atan2(e.teleTargetY - e.y, e.teleTargetX - e.x);
            run.enemyProjectiles.push({
              x: e.x + Math.cos(fa) * 22,
              y: e.y + Math.sin(fa) * 22,
              vx: Math.cos(fa) * 350,
              vy: Math.sin(fa) * 350,
              radius: 8,
              damage: e.damage,
              explosive: true,
              color: '#ffd166',
              life: 2.3
            });
            e.fireCd = 2.6;
          }
        } else {
          e.fireCd -= dt;
          if (e.fireCd <= 0 && dToTgt < 580) {
            e.telegraph = 1.05;
            e.teleTargetX = tgtX;
            e.teleTargetY = tgtY;
          }
        }
      } else {
        // Swarmer / Phalanx / Splitter / Mini
        e.weavePhase += dt * (e.type === 'swarmer' ? 4.8 : 2.2);
        var weave = e.type === 'swarmer' ? Math.sin(e.weavePhase) * 0.45 : 0;
        var moveA = angToTgt + weave;
        e.angle = e.type === 'phalanx' ? angToTgt : moveA;
        e.vx = lerp(e.vx, Math.cos(moveA) * e.speed, dt * 4.5);
        e.vy = lerp(e.vy, Math.sin(moveA) * e.speed, dt * 4.5);
      }

      // Soft separation between enemies
      for (var j = i - 1; j >= Math.max(0, i - 14); j--) {
        var o = run.enemies[j];
        if (o.dead) continue;
        var dx = e.x - o.x;
        var dy = e.y - o.y;
        var minSep = e.radius + o.radius;
        var d2 = dx * dx + dy * dy;
        if (d2 < minSep * minSep && d2 > 0.01) {
          var dd = Math.sqrt(d2);
          var push = (minSep - dd) * 2.5 * dt;
          var nx = dx / dd;
          var ny = dy / dd;
          e.x += nx * push;
          e.y += ny * push;
          o.x -= nx * push;
          o.y -= ny * push;
        }
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // Contact damage against player
      if (dist(e.x, e.y, p.x, p.y) < e.radius + p.radius) {
        damagePlayer(e.damage);
        if (e.type !== 'leviathan') {
          var ka = Math.atan2(e.y - p.y, e.x - p.x);
          e.vx = Math.cos(ka) * 210;
          e.vy = Math.sin(ka) * 210;
        }
      }

      // Contact damage against buildings
      for (var bk = run.buildings.length - 1; bk >= 0; bk--) {
        var bld = run.buildings[bk];
        if (dist(e.x, e.y, bld.x, bld.y) < e.radius + bld.radius + 2) {
          damageBuilding(bld, e.damage * dt * 2.2);
          if (e.type !== 'leviathan') {
            var ba = Math.atan2(e.y - bld.y, e.x - bld.x);
            e.x = bld.x + Math.cos(ba) * (e.radius + bld.radius + 2);
            e.y = bld.y + Math.sin(ba) * (e.radius + bld.radius + 2);
          }
        }
      }
    }
  }

  function updateBossAI(boss, dt, p) {
    boss.wpAngle += dt * (boss.phase === 2 ? 1.55 : 0.95);
    for (var w = 0; w < boss.weakpoints.length; w++) {
      if (boss.weakpoints[w].flash > 0) boss.weakpoints[w].flash -= dt;
    }

    if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.5) {
      boss.phase = 2;
      AudioFX.playBossWarn();
      addShake(15);
      spawnRing(boss.x, boss.y, 340, '#ffd166', 6, 0.65);
      showToast('RIFT LEVIATHAN ENRAGED — PHASE II!', '#ff476f');
    }

    var ang = Math.atan2(p.y - boss.y, p.x - boss.x);
    boss.angle = lerp(boss.angle, ang, dt * 2);
    var d = dist(boss.x, boss.y, p.x, p.y);
    var desired = 310;
    var spd = boss.speed * (boss.phase === 2 ? 1.3 : 1);
    if (d > desired + 40) {
      boss.vx = lerp(boss.vx, Math.cos(ang) * spd, dt * 2);
      boss.vy = lerp(boss.vy, Math.sin(ang) * spd, dt * 2);
    } else {
      // Strafe slowly
      boss.vx = lerp(boss.vx, Math.cos(ang + Math.PI * 0.5) * spd * 0.7, dt * 2);
      boss.vy = lerp(boss.vy, Math.sin(ang + Math.PI * 0.5) * spd * 0.7, dt * 2);
    }

    // Sweeping Rift Laser state machine
    if (boss.laserState === 'warn') {
      boss.laserTimer -= dt;
      if (boss.laserTimer <= 0) {
        boss.laserState = 'firing';
        boss.laserTimer = boss.phase === 2 ? 2.1 : 1.7;
        AudioFX.playOvercharge();
        addShake(7);
      }
      return;
    } else if (boss.laserState === 'firing') {
      boss.laserTimer -= dt;
      boss.laserAngle += boss.laserSweepDir * dt * (boss.phase === 2 ? 0.85 : 0.62);
      var lx2 = boss.x + Math.cos(boss.laserAngle) * 900;
      var ly2 = boss.y + Math.sin(boss.laserAngle) * 900;
      if (pointToSegmentDistSq(p.x, p.y, boss.x, boss.y, lx2, ly2) < (p.radius + 14) * (p.radius + 14)) {
        damagePlayer(22);
      }
      if (boss.laserTimer <= 0) {
        boss.laserState = 'idle';
        boss.aiTimer = boss.phase === 2 ? 1.5 : 2.1;
      }
      return;
    }

    boss.aiTimer -= dt;
    if (boss.aiTimer <= 0) {
      boss.aiPattern = (boss.aiPattern + 1) % 3;
      if (boss.aiPattern === 0) {
        // Spiral Plasma Barrage
        var shots = boss.phase === 2 ? 16 : 11;
        var baseA = ang;
        for (var s = 0; s < shots; s++) {
          var sa = baseA + (s / shots) * PI2;
          run.enemyProjectiles.push({
            x: boss.x + Math.cos(sa) * (boss.radius + 6),
            y: boss.y + Math.sin(sa) * (boss.radius + 6),
            vx: Math.cos(sa) * (boss.phase === 2 ? 310 : 250),
            vy: Math.sin(sa) * (boss.phase === 2 ? 310 : 250),
            radius: 7,
            damage: 18,
            explosive: false,
            color: '#ff477e',
            life: 3.1
          });
        }
        AudioFX.playNova();
        boss.aiTimer = boss.phase === 2 ? 1.6 : 2.2;
      } else if (boss.aiPattern === 1) {
        // Telegraphed Sweeping Rift Laser
        boss.laserState = 'warn';
        boss.laserTimer = 1.2;
        boss.laserSweepDir = Math.random() < 0.5 ? 1 : -1;
        boss.laserAngle = ang - boss.laserSweepDir * 0.55;
        AudioFX.playBossWarn();
      } else {
        // Swarmer Pod Launch
        var podCount = boss.phase === 2 ? 4 : 3;
        for (var k = 0; k < podCount; k++) {
          var pa = ang + rand(-1.2, 1.2);
          spawnEnemy('swarmer', boss.x + Math.cos(pa) * (boss.radius + 24), boss.y + Math.sin(pa) * (boss.radius + 24), run.wavePlan.hpScale, run.wavePlan.dmgScale);
        }
        spawnRing(boss.x, boss.y, 130, '#ff477e', 3, 0.35);
        boss.aiTimer = boss.phase === 2 ? 1.8 : 2.4;
      }
    }
  }

  function updateProjectiles(dt) {
    var chainStacks = chipStacks('chain_lightning');

    // Player & Turret projectiles
    for (var i = run.projectiles.length - 1; i >= 0; i--) {
      var pr = run.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.life <= 0) {
        run.projectiles.splice(i, 1);
        continue;
      }

      var consumed = false;
      // Hit enemies
      for (var eIdx = 0; eIdx < run.enemies.length; eIdx++) {
        var en = run.enemies[eIdx];
        if (en.dead || pr.hitIds[en.id]) continue;
        if (dist(pr.x, pr.y, en.x, en.y) <= pr.radius + en.radius + 2) {
          pr.hitIds[en.id] = true;
          var cr = pr.source === 'player' ? getCritRoll(false) : { isCrit: false, mult: 1 };
          damageEnemy(en, pr.damage * cr.mult, cr.isCrit, pr.source, pr.x, pr.y);
          spawnParticles(pr.x, pr.y, 5, pr.color, 50, 150, 1.5, 3, 0.12, 0.28);

          if (pr.source === 'player' && chainStacks > 0) {
            chainLightningFrom(en.x, en.y, pr.damage * 0.55, 2 * chainStacks, '#72f6ff', en.id);
          }

          if (pr.pierce > 0) {
            pr.pierce--;
          } else {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        run.projectiles.splice(i, 1);
        continue;
      }

      // Hit asteroids
      for (var aIdx = 0; aIdx < run.asteroids.length; aIdx++) {
        var ast = run.asteroids[aIdx];
        if (ast.hp <= 0 || pr.hitIds['a' + ast.id]) continue;
        if (dist(pr.x, pr.y, ast.x, ast.y) <= pr.radius + ast.r) {
          pr.hitIds['a' + ast.id] = true;
          damageAsteroid(ast, pr.damage, pr.source, pr.x, pr.y);
          if (pr.pierce > 0) {
            pr.pierce--;
          } else {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) run.projectiles.splice(i, 1);
    }

    // Enemy projectiles
    var p = run.player;
    for (var j = run.enemyProjectiles.length - 1; j >= 0; j--) {
      var ep = run.enemyProjectiles[j];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      if (ep.life <= 0) {
        if (ep.explosive) explodeEnemyShell(ep);
        run.enemyProjectiles.splice(j, 1);
        continue;
      }

      if (dist(ep.x, ep.y, p.x, p.y) <= ep.radius + p.radius) {
        if (ep.explosive) explodeEnemyShell(ep);
        else damagePlayer(ep.damage);
        run.enemyProjectiles.splice(j, 1);
        continue;
      }

      for (var bk = run.buildings.length - 1; bk >= 0; bk--) {
        var b = run.buildings[bk];
        if (dist(ep.x, ep.y, b.x, b.y) <= ep.radius + b.radius) {
          if (ep.explosive) explodeEnemyShell(ep);
          else damageBuilding(b, ep.damage);
          run.enemyProjectiles.splice(j, 1);
          break;
        }
      }
    }
  }

  function explodeEnemyShell(ep) {
    AudioFX.playExplosion(false);
    spawnRing(ep.x, ep.y, 72, '#ffd166', 3, 0.3);
    spawnParticles(ep.x, ep.y, 14, '#ff924c', 60, 180, 2, 4, 0.2, 0.45);
    if (dist(ep.x, ep.y, run.player.x, run.player.y) <= 72 + run.player.radius) {
      damagePlayer(ep.damage);
    }
    for (var i = run.buildings.length - 1; i >= 0; i--) {
      var b = run.buildings[i];
      if (dist(ep.x, ep.y, b.x, b.y) <= 72 + b.radius) {
        damageBuilding(b, ep.damage);
      }
    }
  }

  function updateCrystals(dt) {
    var p = run.player;
    var magStacks = chipStacks('magnet_field');
    var pullRad = (175 + magStacks * 180) * (hasMeta('keystone_carrier') ? 2.3 : 1.0);
    var foundryPullRad = 85 + magStacks * 180;

    for (var i = run.crystals.length - 1; i >= 0; i--) {
      var c = run.crystals[i];
      c.life -= dt;
      c.rot += dt * 3.2;
      if (c.life <= 0) {
        run.crystals.splice(i, 1);
        continue;
      }

      // Magnet pull toward player or nearest Foundry
      var pullX = p.x;
      var pullY = p.y;
      var dP = dist(c.x, c.y, p.x, p.y);
      var pulled = dP < pullRad;

      if (!pulled && magStacks > 0) {
        for (var b = 0; b < run.buildings.length; b++) {
          var bld = run.buildings[b];
          var dB = dist(c.x, c.y, bld.x, bld.y);
          if (dB < foundryPullRad) {
            pullX = bld.x;
            pullY = bld.y;
            pulled = true;
            if (dB < bld.radius + 10) {
              collectCrystal(c);
              run.crystals.splice(i, 1);
              pulled = false;
              dP = 9999;
              break;
            }
            break;
          }
        }
        if (dP === 9999) continue;
      }

      if (pulled) {
        var ang = Math.atan2(pullY - c.y, pullX - c.x);
        c.vx += Math.cos(ang) * 1450 * dt;
        c.vy += Math.sin(ang) * 1450 * dt;
      }

      c.vx *= Math.pow(0.06, dt);
      c.vy *= Math.pow(0.06, dt);
      c.x += c.vx * dt;
      c.y += c.vy * dt;

      if (dist(c.x, c.y, p.x, p.y) <= p.radius + c.r + 10) {
        collectCrystal(c);
        run.crystals.splice(i, 1);
      }
    }
  }

  function collectCrystal(c) {
    if (c.isShard) {
      run.shards += c.val;
      AudioFX.playShardPickup();
      spawnFloatText(c.x, c.y - 10, '+' + c.val + ' ✦', '#ffd166', 1.05);
    } else {
      run.flux += c.val;
      run.crystalCombo++;
      run.crystalComboTimer = 1.2;
      AudioFX.playCrystal(run.crystalCombo);
    }
    spawnParticles(c.x, c.y, 4, c.isShard ? '#ffd166' : '#36f1cd', 30, 90, 1.5, 2.8, 0.12, 0.25);
  }

  function updateEffects(dt) {
    for (var i = run.particles.length - 1; i >= 0; i--) {
      var pt = run.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        run.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= pt.drag;
      pt.vy *= pt.drag;
    }

    for (var r = run.rings.length - 1; r >= 0; r--) {
      var rg = run.rings[r];
      rg.life -= dt;
      if (rg.life <= 0) {
        run.rings.splice(r, 1);
        continue;
      }
      rg.r = lerp(rg.maxR, 8, rg.life / rg.maxLife);
    }

    for (var l = run.lightnings.length - 1; l >= 0; l--) {
      run.lightnings[l].life -= dt;
      if (run.lightnings[l].life <= 0) run.lightnings.splice(l, 1);
    }

    for (var f = run.floatTexts.length - 1; f >= 0; f--) {
      var ft = run.floatTexts[f];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) run.floatTexts.splice(f, 1);
    }

    for (var d = 0; d < dustMotes.length; d++) {
      var m = dustMotes[d];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x > WORLD_RADIUS) m.x = -WORLD_RADIUS;
      if (m.x < -WORLD_RADIUS) m.x = WORLD_RADIUS;
      if (m.y > WORLD_RADIUS) m.y = -WORLD_RADIUS;
      if (m.y < -WORLD_RADIUS) m.y = WORLD_RADIUS;
    }
  }

  // ===== HUD SYNCHRONIZATION =====
  function syncHud() {
    var p = run.player;
    el.shieldText.textContent = Math.ceil(p.shield) + ' / ' + p.maxShield;
    el.shieldBar.style.width = clamp((p.shield / Math.max(1, p.maxShield)) * 100, 0, 100) + '%';
    el.hullText.textContent = Math.ceil(p.hull) + ' / ' + p.maxHull;
    el.hullBar.style.width = clamp((p.hull / Math.max(1, p.maxHull)) * 100, 0, 100) + '%';
    el.levelLabel.textContent = 'LVL ' + run.level + ' CIRCUIT';
    el.xpText.textContent = Math.floor(run.xp) + ' / ' + run.xpNext + ' XP';
    el.xpBar.style.width = clamp((run.xp / Math.max(1, run.xpNext)) * 100, 0, 100) + '%';

    el.fluxText.textContent = Math.floor(run.flux);
    el.shardText.textContent = run.shards;

    el.waveBadge.textContent = 'WAVE ' + run.wave;
    el.depthBadge.textContent = 'DEPTH ' + run.depth;
    el.multBadge.textContent = '×' + run.shardMult.toFixed(2) + ' SHARDS';

    var remaining = (run.wavePlan ? run.wavePlan.spawns.length - run.waveSpawnIndex : 0) + run.enemies.length;
    el.enemyCount.textContent = remaining + ' HOSTILES';
    var progress = run.waveTotalEnemies > 0 ? clamp(1 - remaining / run.waveTotalEnemies, 0, 1) : 1;
    el.waveBar.style.width = (progress * 100) + '%';
    el.waveStatus.textContent = run.waveState === 'extracting'
      ? 'EXTRACTION WINDOW'
      : run.waveState === 'intermission'
        ? 'NEXT WAVE INCOMING'
        : (run.wavePlan && run.wavePlan.isBoss ? 'LEVIATHAN ENGAGED' : 'CLEARING SECTOR');

    // Boss bar
    var boss = null;
    for (var i = 0; i < run.enemies.length; i++) {
      if (run.enemies[i].type === 'leviathan') {
        boss = run.enemies[i];
        break;
      }
    }
    if (boss) {
      el.bossHud.classList.remove('hidden');
      el.bossName.textContent = 'RIFT LEVIATHAN // DEPTH ' + run.depth;
      el.bossPhase.textContent = boss.phase === 2 ? 'PHASE II — ENRAGED' : 'PHASE I';
      el.bossBar.style.width = clamp((boss.hp / boss.maxHp) * 100, 0, 100) + '%';
    } else {
      el.bossHud.classList.add('hidden');
    }

    // Extraction banner
    if (run.waveState === 'extracting' && run.beacon) {
      el.extractBanner.classList.remove('hidden');
      el.extractTimer.textContent = Math.max(0, run.beacon.timer).toFixed(1) + 's';
    } else {
      el.extractBanner.classList.add('hidden');
    }

    // Queued draft badge
    if (run.pendingDrafts > 0) {
      el.btnDraftQueue.classList.remove('hidden');
      el.draftCountBadge.textContent = run.pendingDrafts;
    } else {
      el.btnDraftQueue.classList.add('hidden');
    }

    el.statFoundries.textContent = run.buildings.length;
    el.statLinks.textContent = run.links.length;
    el.statDrones.textContent = run.drones.length;

    // Ability cooldown overlays
    syncAbilityCd(el.abDash, el.cdDash, p.dashCd, false);
    syncAbilityCd(el.abNova, el.cdNova, p.novaCd, false);
    syncAbilityCd(el.abOvercharge, el.cdOvercharge, p.surgeCd, p.surgeActive > 0);

    // Build slot affordability
    var types = ['extractor', 'hive', 'turret', 'conduit'];
    for (var t = 0; t < types.length; t++) {
      var btn = document.getElementById('build-' + types[t]);
      if (btn) btn.classList.toggle('unaffordable', run.flux < buildingCost(types[t]));
    }
  }

  function syncAbilityCd(slotEl, cdEl, cd, isBuffActive) {
    slotEl.classList.toggle('ready', cd <= 0);
    slotEl.classList.toggle('active-buff', !!isBuffActive);
    if (cd > 0) {
      cdEl.classList.add('cooling');
      cdEl.textContent = cd.toFixed(1);
    } else {
      cdEl.classList.remove('cooling');
      cdEl.textContent = '';
    }
  }

  // ===== RENDERING =====
  function drawBackdrop() {
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, vw, vh);

    // Parallax nebula tile
    if (nebulaCanvas) {
      var tile = 1024;
      var ox = ((-cam.x * 0.14) % tile + tile) % tile;
      var oy = ((-cam.y * 0.14) % tile + tile) % tile;
      for (var tx = -tile + ox; tx < vw + tile; tx += tile) {
        for (var ty = -tile + oy; ty < vh + tile; ty += tile) {
          ctx.drawImage(nebulaCanvas, tx, ty);
        }
      }
    }

    // Multi-layer parallax starfield
    var span = 2400;
    for (var l = 0; l < starLayers.length; l++) {
      var layer = starLayers[l];
      var px = cam.x * layer.parallax;
      var py = cam.y * layer.parallax;
      for (var s = 0; s < layer.stars.length; s++) {
        var st = layer.stars[s];
        var sx = ((st.x - px) % span + span) % span;
        var sy = ((st.y - py) % span + span) % span;
        if (sx > vw + 4 || sy > vh + 4) continue;
        var tw = 0.65 + 0.35 * Math.sin(time * st.twinkleSpd + st.twinkle);
        ctx.globalAlpha = st.alpha * tw;
        ctx.fillStyle = st.color;
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, PI2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Subtle hexagonal tactical grid in world space
    drawHexGrid();
  }

  function drawHexGrid() {
    var size = 78;
    var horiz = size * 1.5;
    var vert = size * Math.sqrt(3);
    var left = cam.x - vw * 0.5 - size * 2;
    var right = cam.x + vw * 0.5 + size * 2;
    var top = cam.y - vh * 0.5 - size * 2;
    var bottom = cam.y + vh * 0.5 + size * 2;

    var colStart = Math.floor(left / horiz);
    var colEnd = Math.ceil(right / horiz);
    var rowStart = Math.floor(top / vert);
    var rowEnd = Math.ceil(bottom / vert);

    ctx.save();
    ctx.translate(vw * 0.5 - cam.x + shakeX, vh * 0.5 - cam.y + shakeY);
    ctx.strokeStyle = 'rgba(72, 146, 224, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var col = colStart; col <= colEnd; col++) {
      var cx = col * horiz;
      var offset = (col & 1) ? vert * 0.5 : 0;
      for (var row = rowStart; row <= rowEnd; row++) {
        var cy = row * vert + offset;
        if (cx * cx + cy * cy > (WORLD_RADIUS + 140) * (WORLD_RADIUS + 140)) continue;
        for (var k = 0; k < 6; k++) {
          var a = (k * Math.PI) / 3;
          var vx = cx + Math.cos(a) * (size - 2);
          var vy = cy + Math.sin(a) * (size - 2);
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawHex(x, y, r, rot, stroke, fill) {
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = rot + (i * Math.PI) / 3;
      var vx = x + Math.cos(a) * r;
      var vy = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }

  function renderGame() {
    drawBackdrop();

    ctx.save();
    ctx.translate(vw * 0.5 - cam.x + shakeX, vh * 0.5 - cam.y + shakeY);

    // Floating dust motes
    for (var dm = 0; dm < dustMotes.length; dm++) {
      var m = dustMotes[dm];
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, PI2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Rift Arena Perimeter Ring
    ctx.save();
    ctx.strokeStyle = 'rgba(54, 241, 205, 0.25)';
    ctx.lineWidth = 6;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.arc(0, 0, WORLD_RADIUS, 0, PI2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Extraction Beacon
    if (run.beacon) renderBeacon(run.beacon);

    // Wireless Network Beams + Laser Tripwires
    renderNetworkLinks();

    // Flux Crystals & Rift Shards
    renderCrystals();

    // Faceted Flux Asteroids
    renderAsteroids();

    // Micro-Foundries
    renderBuildings();

    // Slammer Drones
    renderDrones();

    // Enemies & Bosses
    renderEnemies();

    // Command Rig
    renderPlayer();

    // Projectiles
    renderProjectiles();

    // Additive VFX Pass (Packets, Rings, Lightning, Particles)
    renderAdditiveVfx();

    // Build Ghost Blueprint
    if (selectedBuild && mode === 'playing') {
      renderBuildGhost();
    }

    // Floating damage numbers
    renderFloatTexts();

    ctx.restore();

    // Off-screen beacon indicator arrow
    if (run.beacon) renderBeaconPointer(run.beacon);

    // Tactical Slow-Mo chromatic border
    if (keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyF']) {
      var grad = ctx.createRadialGradient(vw * 0.5, vh * 0.5, Math.min(vw, vh) * 0.34, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.65);
      grad.addColorStop(0, 'rgba(54, 241, 205, 0)');
      grad.addColorStop(1, 'rgba(54, 241, 205, 0.18)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  function renderBeacon(b) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var pulse = 0.85 + 0.15 * Math.sin(time * 5);

    var g = ctx.createRadialGradient(b.x, b.y, 10, b.x, b.y, b.radius * 1.45);
    g.addColorStop(0, 'rgba(54, 241, 205, 0.42)');
    g.addColorStop(0.65, 'rgba(255, 209, 102, 0.18)');
    g.addColorStop(1, 'rgba(54, 241, 205, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 1.45, 0, PI2);
    ctx.fill();

    ctx.strokeStyle = '#36f1cd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * pulse, 0, PI2);
    ctx.stroke();

    // Channel progress ring
    if (b.channel > 0) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius + 10, -Math.PI / 2, -Math.PI / 2 + (b.channel / b.channelNeeded) * PI2);
      ctx.stroke();
    }

    drawHex(b.x, b.y, 26, time * 1.2, '#ffd166', 'rgba(54, 241, 205, 0.25)');
    ctx.restore();

    ctx.fillStyle = '#eaf2ff';
    ctx.font = '800 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXTRACT BEACON (' + Math.max(0, b.timer).toFixed(0) + 's)', b.x, b.y - b.radius - 10);
  }

  function renderBeaconPointer(b) {
    var sx = vw * 0.5 + (b.x - cam.x);
    var sy = vh * 0.5 + (b.y - cam.y);
    if (sx > 40 && sx < vw - 40 && sy > 40 && sy < vh - 40) return;

    var ang = Math.atan2(sy - vh * 0.5, sx - vw * 0.5);
    var px = clamp(vw * 0.5 + Math.cos(ang) * (Math.min(vw, vh) * 0.42), 54, vw - 54);
    var py = clamp(vh * 0.5 + Math.sin(ang) * (Math.min(vw, vh) * 0.42), 90, vh - 96);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = '#36f1cd';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, 10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderNetworkLinks() {
    var trip = isTripwireActive();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (var i = 0; i < run.links.length; i++) {
      var lk = run.links[i];
      var powered = lk.a.powerLevel > 0 || lk.b.powerLevel > 0;
      var pulse = 0.72 + 0.28 * Math.sin(time * 7 + i);

      // Outer glow
      ctx.strokeStyle = trip
        ? 'rgba(255, 76, 170, ' + (0.34 * pulse) + ')'
        : powered
          ? 'rgba(54, 241, 205, ' + (0.24 * pulse) + ')'
          : 'rgba(130, 175, 255, 0.12)';
      ctx.lineWidth = trip ? 10 : (powered ? 7 : 4);
      ctx.beginPath();
      ctx.moveTo(lk.a.x, lk.a.y);
      ctx.lineTo(lk.b.x, lk.b.y);
      ctx.stroke();

      // Inner plasma core
      ctx.strokeStyle = trip
        ? 'rgba(255, 210, 245, 0.92)'
        : powered
          ? 'rgba(150, 255, 238, 0.78)'
          : 'rgba(160, 195, 255, 0.35)';
      ctx.lineWidth = trip ? 2.6 : 1.7;
      ctx.beginPath();
      ctx.moveTo(lk.a.x, lk.a.y);
      ctx.lineTo(lk.b.x, lk.b.y);
      ctx.stroke();
    }

    // Extractor mining laser beams
    for (var b = 0; b < run.buildings.length; b++) {
      var bld = run.buildings[b];
      if (bld.type === 'extractor' && bld.mineTarget && bld.mineTarget.hp > 0) {
        var mt = bld.mineTarget;
        ctx.strokeStyle = 'rgba(54, 241, 205, 0.32)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(bld.x, bld.y);
        ctx.lineTo(mt.x, mt.y);
        ctx.stroke();

        ctx.strokeStyle = '#c9fff5';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bld.x, bld.y);
        ctx.lineTo(mt.x, mt.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function renderCrystals() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < run.crystals.length; i++) {
      var c = run.crystals[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.isShard ? '#ffd166' : '#36f1cd';
      ctx.beginPath();
      ctx.moveTo(0, -c.r * 1.35);
      ctx.lineTo(c.r * 0.95, 0);
      ctx.lineTo(0, c.r * 1.35);
      ctx.lineTo(-c.r * 0.95, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, c.r * 0.35, 0, PI2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function renderAsteroids() {
    for (var i = 0; i < run.asteroids.length; i++) {
      var a = run.asteroids[i];
      var dmgFrac = 1 - clamp(a.hp / a.maxHp, 0, 1);

      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle);

      // Outer rock polygon
      ctx.beginPath();
      for (var v = 0; v < a.verts.length; v++) {
        if (v === 0) ctx.moveTo(a.verts[v].x, a.verts[v].y);
        else ctx.lineTo(a.verts[v].x, a.verts[v].y);
      }
      ctx.closePath();
      ctx.fillStyle = a.flash > 0 ? '#3f5b7c' : (a.geode ? '#251e38' : '#162136');
      ctx.fill();
      ctx.strokeStyle = a.geode ? '#ffd166' : '#40b8c9';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glowing inner crystal core
      var coreColor = a.geode ? '#ffd166' : '#36f1cd';
      ctx.fillStyle = coreColor;
      ctx.globalAlpha = 0.25 + dmgFrac * 0.65;
      ctx.beginPath();
      for (var k = 0; k < a.verts.length; k++) {
        var fx = a.verts[k].x * 0.42;
        var fy = a.verts[k].y * 0.42;
        if (k === 0) ctx.moveTo(fx, fy);
        else ctx.lineTo(fx, fy);
      }
      ctx.closePath();
      ctx.fill();

      // Fissure cracks intensify as damaged!
      if (dmgFrac > 0.08) {
        ctx.strokeStyle = coreColor;
        ctx.globalAlpha = 0.45 + dmgFrac * 0.55;
        ctx.lineWidth = 1.4 + dmgFrac * 2.2;
        var crackCount = Math.min(a.verts.length, 2 + Math.floor(dmgFrac * 5));
        ctx.beginPath();
        for (var cr = 0; cr < crackCount; cr++) {
          var cv = a.verts[cr];
          ctx.moveTo(0, 0);
          ctx.lineTo(cv.x * 0.55, cv.y * 0.35);
          ctx.lineTo(cv.x * 0.92, cv.y * 0.92);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function renderBuildings() {
    var p = run.player;
    for (var i = 0; i < run.buildings.length; i++) {
      var b = run.buildings[i];
      var def = Data.BUILDINGS[b.type];
      var powered = b.powerLevel > 0 || b.type === 'extractor';
      var surged = p.surgeActive > 0 && dist(p.x, p.y, b.x, b.y) <= 520;

      // Halo glow when powered or surged
      if (powered || surged) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var g = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.radius * 2.1);
        g.addColorStop(0, surged ? 'rgba(255, 209, 102, 0.36)' : 'rgba(54, 241, 205, 0.22)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * 2.1, 0, PI2);
        ctx.fill();
        ctx.restore();
      }

      // Armored hex frame
      drawHex(b.x, b.y, b.radius, 0, b.flash > 0 ? '#ffffff' : def.color, 'rgba(10, 17, 32, 0.92)');

      // Rotating internal core / gears
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rotor);
      ctx.strokeStyle = def.coreColor;
      ctx.lineWidth = 1.8;
      if (b.type === 'extractor') {
        drawHex(0, 0, b.radius * 0.55, 0, def.color, 'rgba(54, 241, 205, 0.2)');
      } else if (b.type === 'hive') {
        for (var sp = 0; sp < 3; sp++) {
          var a = (sp / 3) * PI2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * b.radius * 0.7, Math.sin(a) * b.radius * 0.7);
          ctx.stroke();
        }
      } else if (b.type === 'conduit') {
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.52, 0, PI2);
        ctx.stroke();
      }
      ctx.restore();

      // Turret barrel
      if (b.type === 'turret') {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.fillStyle = '#9dd9ff';
        ctx.fillRect(2, -3.5, 19, 7);
        ctx.restore();
      }

      // Glowing center orb
      ctx.fillStyle = surged ? '#ffd166' : def.coreColor;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.type === 'conduit' ? 5.5 : 5, 0, PI2);
      ctx.fill();

      // HP bar if damaged
      if (b.hp < b.maxHp) {
        var bw = b.radius * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(b.x - bw * 0.5, b.y + b.radius + 6, bw, 4);
        ctx.fillStyle = def.color;
        ctx.fillRect(b.x - bw * 0.5, b.y + b.radius + 6, bw * clamp(b.hp / b.maxHp, 0, 1), 4);
      }
    }
  }

  function renderDrones() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var berserk = chipStacks('berserk_thrusters') > 0;
    for (var i = 0; i < run.drones.length; i++) {
      var d = run.drones[i];

      // Plasma trail
      if (d.trail.length > 1) {
        ctx.strokeStyle = berserk ? 'rgba(255, 209, 102, 0.55)' : 'rgba(255, 123, 84, 0.45)';
        ctx.lineWidth = d.isMini ? 2 : 3.2;
        ctx.beginPath();
        ctx.moveTo(d.trail[0].x, d.trail[0].y);
        for (var t = 1; t < d.trail.length; t++) ctx.lineTo(d.trail[t].x, d.trail[t].y);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);
      var r = d.radius;
      ctx.fillStyle = d.isMini ? '#ffb870' : (berserk ? '#ffd166' : '#ff7b54');
      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.lineTo(-r * 0.85, r * 0.82);
      ctx.lineTo(-r * 0.45, 0);
      ctx.lineTo(-r * 0.85, -r * 0.82);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fff5ea';
      ctx.beginPath();
      ctx.arc(r * 0.15, 0, r * 0.35, 0, PI2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function renderEnemies() {
    for (var i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i];
      ctx.save();
      ctx.translate(e.x, e.y);

      // Artillery telegraph
      if (e.type === 'artillery' && e.telegraph > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(e.teleTargetX - e.x, e.teleTargetY - e.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(e.teleTargetX - e.x, e.teleTargetY - e.y, 24 * (e.telegraph / 1.05) + 8, 0, PI2);
        ctx.stroke();
        ctx.restore();
      }

      // Boss laser telegraph & active beam
      if (e.type === 'leviathan' && e.laserState !== 'idle') {
        var lx = Math.cos(e.laserAngle) * 900;
        var ly = Math.sin(e.laserAngle) * 900;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (e.laserState === 'warn') {
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.72)';
          ctx.lineWidth = 3;
          ctx.setLineDash([16, 10]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(lx, ly);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = 'rgba(255, 46, 99, 0.45)';
          ctx.lineWidth = 34;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(lx, ly);
          ctx.stroke();

          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(lx, ly);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(lx, ly);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.rotate(e.angle);
      var fill = e.flash > 0 ? '#ffffff' : e.color;

      if (e.type === 'swarmer' || e.type === 'mini_swarmer') {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(e.radius * 1.25, 0);
        ctx.lineTo(-e.radius, e.radius * 0.85);
        ctx.lineTo(-e.radius * 0.4, 0);
        ctx.lineTo(-e.radius, -e.radius * 0.85);
        ctx.closePath();
        ctx.fill();
      } else if (e.type === 'phalanx') {
        drawHex(0, 0, e.radius, 0, e.accent, fill);
        if (e.shield > 0) {
          ctx.strokeStyle = e.shieldFlash > 0 ? '#ffffff' : '#5cefff';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 7, -1.1, 1.1);
          ctx.stroke();
        }
      } else if (e.type === 'artillery') {
        ctx.fillStyle = fill;
        ctx.strokeStyle = e.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (var a = 0; a < 3; a++) {
          var aa = (a / 3) * PI2;
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(aa) * e.radius * 1.15, Math.sin(aa) * e.radius * 1.15);
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.72, 0, PI2);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(4, -4, 18, 8);
      } else if (e.type === 'splitter') {
        ctx.rotate(time * 2.5);
        ctx.fillStyle = fill;
        ctx.beginPath();
        for (var sp = 0; sp < 8; sp++) {
          var rad = sp % 2 === 0 ? e.radius * 1.15 : e.radius * 0.55;
          var sa = (sp / 8) * PI2;
          if (sp === 0) ctx.moveTo(Math.cos(sa) * rad, Math.sin(sa) * rad);
          else ctx.lineTo(Math.cos(sa) * rad, Math.sin(sa) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, PI2);
        ctx.fill();
      } else if (e.type === 'leviathan') {
        ctx.rotate(-e.angle); // Draw Leviathan geometry independently
        drawHex(0, 0, e.radius, time * 0.3, e.phase === 2 ? '#ffd166' : '#ff477e', '#1a0918');
        drawHex(0, 0, e.radius * 0.66, -time * 0.7, '#ff7b54', 'rgba(255, 46, 99, 0.35)');

        // Pulsing boss core
        ctx.fillStyle = e.flash > 0 ? '#ffffff' : (e.phase === 2 ? '#ffd166' : '#ff477e');
        ctx.beginPath();
        ctx.arc(0, 0, 22 + Math.sin(time * 8) * 3, 0, PI2);
        ctx.fill();

        // Destructible orbiting Weakpoints
        for (var w = 0; w < e.weakpoints.length; w++) {
          var wp = e.weakpoints[w];
          if (wp.hp <= 0) continue;
          var wx = Math.cos(e.wpAngle + wp.offset) * (e.radius + 14);
          var wy = Math.sin(e.wpAngle + wp.offset) * (e.radius + 14);
          ctx.fillStyle = wp.flash > 0 ? '#ffffff' : '#ffd166';
          ctx.beginPath();
          ctx.arc(wx, wy, 12, 0, PI2);
          ctx.fill();
          ctx.strokeStyle = '#ff2e63';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }

      ctx.restore();

      // Non-boss HP bar when hurt
      if (e.type !== 'leviathan' && e.hp < e.maxHp) {
        var wBar = e.radius * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(e.x - wBar * 0.5, e.y - e.radius - 10, wBar, 3.5);
        ctx.fillStyle = e.color;
        ctx.fillRect(e.x - wBar * 0.5, e.y - e.radius - 10, wBar * clamp(e.hp / e.maxHp, 0, 1), 3.5);
      }
    }
  }

  function renderPlayer() {
    var p = run.player;

    // Dash afterimages
    for (var i = 0; i < p.afterimages.length; i++) {
      var ai = p.afterimages[i];
      ctx.save();
      ctx.translate(ai.x, ai.y);
      ctx.rotate(ai.angle);
      ctx.globalAlpha = (ai.life / ai.maxLife) * 0.45;
      drawRigShape(0, '#5cefff', 'rgba(54, 241, 205, 0.4)');
      ctx.restore();
    }

    // Overcharge Surge aura ring
    if (p.surgeActive > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 520, 0, PI2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    // Shield halo
    if (p.shield > 1) {
      ctx.strokeStyle = p.aegisActive ? 'rgba(199, 125, 255, 0.65)' : 'rgba(92, 239, 255, 0.42)';
      ctx.lineWidth = p.aegisActive ? 3.2 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 8, 0, PI2);
      ctx.stroke();
    }

    ctx.rotate(p.angle);
    if (p.invuln > 0 && Math.floor(time * 24) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    drawRigShape(p.recoil, '#36f1cd', '#0e2438');
    ctx.restore();
  }

  function drawRigShape(recoil, stroke, fill) {
    // Dual forward cannons with recoil
    ctx.fillStyle = '#92fff0';
    ctx.fillRect(7 - recoil, -11, 14, 3.6);
    ctx.fillRect(7 - recoil, 7.4, 14, 3.6);

    // Sleek Command Rig hull
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.lineTo(-4, 15);
    ctx.lineTo(-14, 10);
    ctx.lineTo(-9, 0);
    ctx.lineTo(-14, -10);
    ctx.lineTo(-4, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing cockpit core
    ctx.fillStyle = '#d4fff8';
    ctx.beginPath();
    ctx.arc(3, 0, 4.5, 0, PI2);
    ctx.fill();
  }

  function renderProjectiles() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (var i = 0; i < run.projectiles.length; i++) {
      var pr = run.projectiles[i];
      var tail = pr.rail ? 36 : 16;
      var ang = Math.atan2(pr.vy, pr.vx);
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = pr.rail ? 4.2 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y);
      ctx.lineTo(pr.x - Math.cos(ang) * tail, pr.y - Math.sin(ang) * tail);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius * 0.65, 0, PI2);
      ctx.fill();
    }

    for (var j = 0; j < run.enemyProjectiles.length; j++) {
      var ep = run.enemyProjectiles[j];
      ctx.fillStyle = ep.color;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, ep.radius * 1.25, 0, PI2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, ep.radius * 0.5, 0, PI2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderAdditiveVfx() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Flux Packets along conduits
    for (var k = 0; k < run.packets.length; k++) {
      var pk = run.packets[k];
      var px = lerp(pk.from.x, pk.to.x, pk.t);
      var py = lerp(pk.from.y, pk.to.y, pk.t);
      ctx.fillStyle = '#5effea';
      ctx.beginPath();
      ctx.arc(px, py, 5.2, 0, PI2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, PI2);
      ctx.fill();
    }

    // Shockwave rings
    for (var r = 0; r < run.rings.length; r++) {
      var rg = run.rings[r];
      ctx.globalAlpha = clamp(rg.life / rg.maxLife, 0, 1);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = rg.width;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, PI2);
      ctx.stroke();
    }

    // Lightning arcs
    for (var l = 0; l < run.lightnings.length; l++) {
      var lt = run.lightnings[l];
      ctx.globalAlpha = clamp(lt.life / lt.maxLife, 0, 1);
      ctx.strokeStyle = lt.color;
      ctx.lineWidth = lt.width;
      ctx.beginPath();
      ctx.moveTo(lt.pts[0].x, lt.pts[0].y);
      for (var p = 1; p < lt.pts.length; p++) ctx.lineTo(lt.pts[p].x, lt.pts[p].y);
      ctx.stroke();
    }

    // Particles
    for (var i = 0; i < run.particles.length; i++) {
      var pt = run.particles[i];
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, PI2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function renderBuildGhost() {
    var def = Data.BUILDINGS[selectedBuild];
    var wx = mouse.wx;
    var wy = mouse.wy;
    var check = canPlaceBuilding(selectedBuild, wx, wy);
    var color = check.ok ? def.color : '#ff476f';
    var linkRange = hasMeta('foundry_range') ? def.linkRange * 1.25 : def.linkRange;
    var opRange = hasMeta('foundry_range') ? def.range * 1.2 : def.range;

    ctx.save();
    // Operating range ring
    ctx.strokeStyle = check.ok ? 'rgba(54, 241, 205, 0.25)' : 'rgba(255, 71, 111, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(wx, wy, opRange, 0, PI2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Preview link lines to existing buildings
    if (check.ok) {
      ctx.strokeStyle = 'rgba(199, 125, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      for (var i = 0; i < run.buildings.length; i++) {
        var b = run.buildings[i];
        var maxR = Math.max(linkRange, getBuildingLinkRange(b));
        if (dist(wx, wy, b.x, b.y) <= maxR) {
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    drawHex(wx, wy, def.radius, 0, color, check.ok ? 'rgba(54, 241, 205, 0.2)' : 'rgba(255, 71, 111, 0.22)');
    ctx.restore();
  }

  function renderFloatTexts() {
    ctx.textAlign = 'center';
    for (var i = 0; i < run.floatTexts.length; i++) {
      var ft = run.floatTexts[i];
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.font = '800 ' + Math.round(13 * ft.scale) + 'px Segoe UI, sans-serif';
      ctx.fillStyle = '#000000';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  // ===== INPUT & UI BINDINGS =====
  function bindInputs() {
    window.addEventListener('keydown', function (e) {
      AudioFX.unlock();
      keys[e.code] = true;

      if (e.code === 'Tab') {
        e.preventDefault();
        if (mode === 'playing' && run && run.pendingDrafts > 0) {
          openDraftModal();
        } else if (mode === 'draft') {
          closeDraftModal();
        }
        return;
      }

      if (e.code === 'Escape') {
        if (selectedBuild) {
          setBuildMode(null);
        } else if (mode === 'playing') {
          setPaused(true);
        } else if (mode === 'paused') {
          setPaused(false);
        }
        return;
      }

      if (e.code === 'KeyP') {
        if (mode === 'playing') setPaused(true);
        else if (mode === 'paused') setPaused(false);
        return;
      }

      if (e.code === 'KeyM') {
        var muted = AudioFX.toggleMute();
        el.btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
        return;
      }

      if (mode !== 'playing' || !run) return;

      if (e.code === 'Space') {
        e.preventDefault();
        triggerDash();
      } else if (e.code === 'KeyQ') {
        triggerPulseNova();
      } else if (e.code === 'KeyE') {
        triggerOverchargeSurge();
      } else if (e.code === 'KeyR') {
        autoFire = !autoFire;
        el.btnAutofire.textContent = autoFire ? 'AUTO: ON' : 'AUTO: OFF';
        el.btnAutofire.classList.toggle('active', autoFire);
      } else if (e.code === 'Digit1') {
        setBuildMode('extractor');
      } else if (e.code === 'Digit2') {
        setBuildMode('hive');
      } else if (e.code === 'Digit3') {
        setBuildMode('turret');
      } else if (e.code === 'Digit4') {
        setBuildMode('conduit');
      }
    });

    window.addEventListener('keyup', function (e) {
      keys[e.code] = false;
    });

    canvas.addEventListener('mousemove', function (e) {
      mouse.sx = e.clientX;
      mouse.sy = e.clientY;
    });

    canvas.addEventListener('mousedown', function (e) {
      AudioFX.unlock();
      mouse.sx = e.clientX;
      mouse.sy = e.clientY;
      if (e.button === 2) {
        if (selectedBuild) setBuildMode(null);
        return;
      }
      if (e.button !== 0) return;
      if (mode !== 'playing' || !run) return;

      if (selectedBuild) {
        mouse.wx = cam.x + (mouse.sx - vw * 0.5);
        mouse.wy = cam.y + (mouse.sy - vh * 0.5);
        placeBuilding(selectedBuild, mouse.wx, mouse.wy);
      } else {
        mouse.down = true;
      }
    });

    window.addEventListener('mouseup', function (e) {
      if (e.button === 0) mouse.down = false;
    });

    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    // Build bar clicks
    var buildBtns = document.querySelectorAll('.build-slot');
    for (var i = 0; i < buildBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          AudioFX.unlock();
          if (mode === 'playing') setBuildMode(btn.getAttribute('data-build'));
        });
      })(buildBtns[i]);
    }

    // Ability bar clicks
    el.abDash.addEventListener('click', function () { if (mode === 'playing') triggerDash(); });
    el.abNova.addEventListener('click', function () { if (mode === 'playing') triggerPulseNova(); });
    el.abOvercharge.addEventListener('click', function () { if (mode === 'playing') triggerOverchargeSurge(); });

    // HUD controls
    el.btnDraftQueue.addEventListener('click', function () {
      if (mode === 'playing' && run && run.pendingDrafts > 0) openDraftModal();
    });
    el.btnAutofire.addEventListener('click', function () {
      autoFire = !autoFire;
      el.btnAutofire.textContent = autoFire ? 'AUTO: ON' : 'AUTO: OFF';
      el.btnAutofire.classList.toggle('active', autoFire);
    });
    el.btnMute.addEventListener('click', function () {
      var muted = AudioFX.toggleMute();
      el.btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    });
    el.btnPause.addEventListener('click', function () {
      if (mode === 'playing') setPaused(true);
      else if (mode === 'paused') setPaused(false);
    });

    // Extraction banner actions
    el.btnExtractNow.addEventListener('click', function () {
      if (mode === 'playing' && run && run.waveState === 'extracting') endRun(true);
    });
    el.btnOverclockNow.addEventListener('click', function () {
      if (mode === 'playing' && run && run.waveState === 'extracting') overclockDeeper();
    });

    // Title buttons
    el.btnStartRun.addEventListener('click', startNewRun);
    el.btnOpenConstellation.addEventListener('click', function () {
      AudioFX.unlock();
      openConstellation('title');
    });

    // Draft modal buttons
    el.btnRerollDraft.addEventListener('click', function () {
      if (!run) return;
      if (run.freeRerollAvailable) {
        run.freeRerollAvailable = false;
        rollDraftChoices();
        AudioFX.playDraftOpen();
        renderDraftModal();
      } else if (run.flux >= run.rerollCost) {
        run.flux -= run.rerollCost;
        rollDraftChoices();
        AudioFX.playDraftOpen();
        renderDraftModal();
      } else {
        showToast('Not enough Flux to reroll!', '#ff6b86');
      }
    });
    el.btnCloseDraft.addEventListener('click', closeDraftModal);

    // Constellation modal buttons
    el.btnCloseConstellation.addEventListener('click', closeConstellation);
    el.btnRefundTree.addEventListener('click', refundConstellation);
    el.btnWipeSave.addEventListener('click', function () {
      if (window.confirm('Reset all Orbital Constellation progress and banked Rift Shards?')) {
        saveData = defaultSave();
        persistSave();
        selectedConstNodeId = 'core_anchor';
        renderConstellation();
        updateTitleStats();
      }
    });

    // Pause modal buttons
    el.btnResume.addEventListener('click', function () { setPaused(false); });
    el.btnAbortRun.addEventListener('click', function () {
      el.pauseModal.classList.add('hidden');
      el.hud.classList.add('hidden');
      el.titleOverlay.classList.remove('hidden');
      mode = 'title';
      updateTitleStats();
    });

    // Summary modal buttons
    el.btnSummaryConstellation.addEventListener('click', function () {
      openConstellation('summary');
    });
    el.btnSummaryRedeploy.addEventListener('click', startNewRun);
    el.btnSummaryTitle.addEventListener('click', function () {
      el.summaryModal.classList.add('hidden');
      el.hud.classList.add('hidden');
      el.titleOverlay.classList.remove('hidden');
      mode = 'title';
      updateTitleStats();
    });
  }

  function setPaused(paused) {
    if (paused && mode === 'playing') {
      mode = 'paused';
      mouse.down = false;
      el.pauseModal.classList.remove('hidden');
    } else if (!paused && mode === 'paused') {
      mode = 'playing';
      el.pauseModal.classList.add('hidden');
    }
  }

  // ===== ANIMATION LOOP =====
  var lastTs = 0;
  function frame(ts) {
    var rawDt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (mode === 'title') {
      renderTitleDemo(rawDt);
    } else if (run) {
      if (mode === 'playing') {
        updateGame(rawDt);
      }
      renderGame();
    }

    requestAnimationFrame(frame);
  }

  // ===== INIT =====
  resize();
  buildBackgroundAssets();
  bindInputs();
  el.btnMute.textContent = AudioFX.isMuted() ? 'SFX: OFF' : 'SFX: ON';
  updateTitleStats();
  requestAnimationFrame(frame);
})();
