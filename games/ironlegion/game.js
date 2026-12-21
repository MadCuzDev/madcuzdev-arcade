(function () {
  'use strict';

  // Defensive polyfill for older Canvas 2D engines without roundRect
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rad = Math.min(r || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
      this.moveTo(x + rad, y);
      this.lineTo(x + w - rad, y);
      this.quadraticCurveTo(x + w, y, x + w, y + rad);
      this.lineTo(x + w, y + h - rad);
      this.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      this.lineTo(x + rad, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - rad);
      this.lineTo(x, y + rad);
      this.quadraticCurveTo(x, y, x + rad, y);
      this.closePath();
      return this;
    };
  }

  const DATA = window.IRON_DATA;
  const AUDIO = window.IronAudio;

  const STORAGE_KEY = 'ironlegion_save_v1';

  // Logical battlefield dimensions
  const ARENA_W = 1200;
  const ARENA_H = 680;
  const CHASM_X1 = 536;
  const CHASM_X2 = 664;
  const DEPLOY_MAX_X = 518;
  const RIVAL_MIN_X = 682;

  const BRIDGES_DEF = [
    { id: 'north', label: 'NORTH', x: 600, y: 185, w: 180, h: 112 },
    { id: 'south', label: 'SOUTH', x: 600, y: 495, w: 180, h: 112 }
  ];

  const TOWER_POS = {
    player: { x: 104, y: 340, r: 54 },
    rival: { x: 1096, y: 340, r: 54 }
  };

  // ---------- UTILITY HELPERS ----------
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function dist(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + (r < 10 ? '0' + r : '' + r);
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  // ---------- PERSISTENT SAVE STATE ----------
  function defaultSave() {
    const inv = {};
    DATA.GEMS.forEach(function (g) { inv[g.id] = 1; });
    return {
      stage: 1,
      campaignCleared: false,
      endlessWave: 6,
      deck: DATA.DEFAULT_DECK.slice(),
      sockets: {
        scorplings: ['overclock'],
        mortar: ['volatile_core']
      },
      gemInventory: inv
    };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultSave();
      const parsed = JSON.parse(raw);
      const def = defaultSave();
      const save = {
        stage: clamp(Number(parsed.stage) || 1, 1, 5),
        campaignCleared: Boolean(parsed.campaignCleared),
        endlessWave: Math.max(6, Number(parsed.endlessWave) || 6),
        deck: Array.isArray(parsed.deck) && parsed.deck.length === 8
          ? parsed.deck.filter(function (id) { return Boolean(DATA.UNIT_MAP[id]); })
          : def.deck,
        sockets: parsed.sockets && typeof parsed.sockets === 'object' ? parsed.sockets : def.sockets,
        gemInventory: parsed.gemInventory && typeof parsed.gemInventory === 'object' ? parsed.gemInventory : def.gemInventory
      };
      if (save.deck.length !== 8) save.deck = def.deck;
      DATA.GEMS.forEach(function (g) {
        if (typeof save.gemInventory[g.id] !== 'number' || save.gemInventory[g.id] < 1) {
          save.gemInventory[g.id] = 1;
        }
      });
      return save;
    } catch (e) {
      return defaultSave();
    }
  }

  function persistSave(save) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch (e) {}
  }

  // Count how many copies of a gem are currently socketed in active deck
  function countSocketedGem(save, gemId) {
    let used = 0;
    Object.keys(save.sockets).forEach(function (uid) {
      const arr = save.sockets[uid] || [];
      arr.forEach(function (gid) {
        if (gid === gemId) used++;
      });
    });
    return used;
  }

  function getAvailableGemCount(save, gemId) {
    return Math.max(0, (save.gemInventory[gemId] || 0) - countSocketedGem(save, gemId));
  }

  // ---------- CUSTOM CANVAS 2D UNIT SPRITE RENDERER ----------
  function drawUnitSprite(ctx, unitId, team, animT, opts) {
    const o = opts || {};
    const scale = o.scale || 1;
    const isPlayer = team === 'player';
    const primary = isPlayer ? '#38e8ff' : '#ff5768';
    const armor = isPlayer ? '#213452' : '#4a1d2a';
    const armorHi = isPlayer ? '#3b5d8a' : '#7b2c3d';
    const trim = isPlayer ? '#f5c25b' : '#ff9f43';
    const core = isPlayer ? '#7df9ff' : '#ff8a5b';
    const walk = Math.sin(animT * 10);
    const bob = Math.sin(animT * 5) * 1.6;
    const recoil = o.recoil || 0;

    ctx.save();
    ctx.scale(scale, scale);

    if (unitId === 'scorplings') {
      // 6 scuttling jagged insectoid legs
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.8;
      for (let side = -1; side <= 1; side += 2) {
        for (let i = -1; i <= 1; i++) {
          const swing = Math.sin(animT * 18 + i * 1.4 + side) * 3.5;
          ctx.beginPath();
          ctx.moveTo(i * 3, side * 3);
          ctx.lineTo(i * 4.5 + swing * 0.5, side * 9.5);
          ctx.lineTo(i * 6 + swing, side * 12.5);
          ctx.stroke();
        }
      }
      // Segmented abdomen & thorax
      ctx.fillStyle = armor;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 6.5, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = armorHi;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(2, -5.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(2, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Mandibles
      ctx.strokeStyle = core;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(7, -2.5);
      ctx.lineTo(12, -4.5);
      ctx.moveTo(7, 2.5);
      ctx.lineTo(12, 4.5);
      ctx.stroke();
      // Dorsal glow core
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(-3.5, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (unitId === 'vanguard') {
      // Broad armored shoulders
      ctx.fillStyle = armor;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-10, -11, 16, 22, 5);
      ctx.fill();
      ctx.stroke();
      // Helmet crest
      ctx.fillStyle = armorHi;
      ctx.beginPath();
      ctx.arc(-1, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Visor glow
      ctx.fillStyle = core;
      ctx.fillRect(1, -3, 3.5, 6);
      // Energy lance on right
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-2, 10);
      ctx.lineTo(16 - recoil * 4, 8);
      ctx.stroke();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(21 - recoil * 4, 8);
      ctx.lineTo(14 - recoil * 4, 5);
      ctx.lineTo(14 - recoil * 4, 11);
      ctx.closePath();
      ctx.fill();
      // Curved frontal Tower Energy Shield
      const shieldGlow = o.shieldFlash > 0 ? 1 : 0.7;
      ctx.save();
      ctx.strokeStyle = isPlayer ? '#67e8f9' : '#ff7b89';
      ctx.fillStyle = isPlayer
        ? 'rgba(56, 232, 255, ' + (0.28 + shieldGlow * 0.25) + ')'
        : 'rgba(255, 71, 87, ' + (0.28 + shieldGlow * 0.25) + ')';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(4, 0, 14.5, -1.02, 1.02);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(4, 0, 14.5, -0.95, 0.95);
      ctx.lineTo(10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (unitId === 'snipers') {
      // Tactical cloak & hood
      ctx.fillStyle = armor;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-12, -7);
      ctx.lineTo(4, -5);
      ctx.lineTo(5, 5);
      ctx.lineTo(-12, 7);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Hooded head + optic visor
      ctx.fillStyle = armorHi;
      ctx.beginPath();
      ctx.arc(-2, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(1.5, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Long twin-rail electromagnetic rifle
      const rx = -recoil * 5;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.4;
      ctx.fillRect(1 + rx, -3.4, 19, 2.2);
      ctx.fillRect(1 + rx, 1.2, 19, 2.2);
      ctx.strokeRect(1 + rx, -3.4, 19, 6.8);
      // Glowing rail capacitor core
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(4 + rx, 0);
      ctx.lineTo(19 + rx, 0);
      ctx.stroke();
    } else if (unitId === 'mortar') {
      // 6 heavy mechanical spider legs
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.3;
        const step = Math.sin(animT * 6 + i * 2) * 2.2;
        const x1 = Math.cos(ang) * 11;
        const y1 = Math.sin(ang) * 11;
        const x2 = Math.cos(ang) * (20 + step);
        const y2 = Math.sin(ang) * (20 + step);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillStyle = armorHi;
        ctx.beginPath();
        ctx.arc(x2, y2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Hex armored hull
      ctx.fillStyle = armor;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 14.5;
        const py = Math.sin(a) * 14.5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Rotating heavy plasma cannon barrel
      const bx = -recoil * 6;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-4 + bx, -6, 22, 12, 3);
      ctx.fill();
      ctx.stroke();
      // Glowing plasma core chamber
      const pulse = 0.75 + Math.sin(animT * 7) * 0.25;
      ctx.fillStyle = isPlayer ? 'rgba(56, 232, 255, ' + pulse + ')' : 'rgba(255, 130, 67, ' + pulse + ')';
      ctx.beginPath();
      ctx.arc(3 + bx, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      // Muzzle ring
      ctx.fillStyle = '#ffcf66';
      ctx.fillRect(15 + bx, -5, 3.5, 10);
    } else if (unitId === 'banelings') {
      // Rolling volatile acid-plasma orb
      const pulse = 1 + Math.sin(animT * 14) * 0.1;
      ctx.scale(pulse, pulse);
      const sacColor = isPlayer ? '#a3ff3b' : '#ff6b35';
      const grad = ctx.createRadialGradient(-2, -2, 2, 0, 0, 11);
      grad.addColorStop(0, '#f7ffe0');
      grad.addColorStop(0.55, sacColor);
      grad.addColorStop(1, isPlayer ? '#2c6e1b' : '#7c1d1d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();
      // Rotating jagged brass containment ribs
      ctx.save();
      ctx.rotate(animT * 9);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (unitId === 'strider') {
      // Floating crystalline arcane mage
      ctx.translate(0, bob * 0.8);
      // Orbiting arcane shards
      for (let i = 0; i < 3; i++) {
        const a = animT * 3.2 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 14;
        const sy = Math.sin(a) * 12;
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(sx + 4, sy);
        ctx.lineTo(sx, sy - 3);
        ctx.lineTo(sx - 4, sy);
        ctx.lineTo(sx, sy + 3);
        ctx.closePath();
        ctx.fill();
      }
      // Faceted diamond spire body
      ctx.fillStyle = armor;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(0, -10);
      ctx.lineTo(-13, 0);
      ctx.lineTo(0, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Bright lightning prism core
      ctx.fillStyle = '#e0faff';
      ctx.beginPath();
      ctx.arc(1, 0, 4.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (unitId === 'valkyries') {
      // Swept-wing aerial interceptor gunship
      ctx.translate(0, bob);
      // Thruster exhaust cones
      const thrust = 7 + Math.sin(animT * 28) * 3;
      ctx.fillStyle = isPlayer ? 'rgba(56, 232, 255, 0.72)' : 'rgba(255, 110, 72, 0.72)';
      ctx.beginPath();
      ctx.moveTo(-11, -5);
      ctx.lineTo(-11 - thrust, -3.5);
      ctx.lineTo(-11, -2);
      ctx.moveTo(-11, 5);
      ctx.lineTo(-11 - thrust, 3.5);
      ctx.lineTo(-11, 2);
      ctx.fill();
      // Swept forward/back wings
      ctx.fillStyle = armor;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(2, -5);
      ctx.lineTo(-7, -17);
      ctx.lineTo(-12, -13);
      ctx.lineTo(-9, -4);
      ctx.lineTo(-13, 0);
      ctx.lineTo(-9, 4);
      ctx.lineTo(-12, 13);
      ctx.lineTo(-7, 17);
      ctx.lineTo(2, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Twin wingtip cannons
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-1, -10);
      ctx.lineTo(9 - recoil * 3, -10);
      ctx.moveTo(-1, 10);
      ctx.lineTo(9 - recoil * 3, 10);
      ctx.stroke();
      // Glowing canopy
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(4, 0, 5.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (unitId === 'drone') {
      // Hovering Repair Drone
      ctx.translate(0, bob);
      // Spinning outer gyro ring
      ctx.save();
      ctx.rotate(animT * 4.5);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // Inner brass/slate med chassis
      ctx.fillStyle = armor;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Emerald healing cross
      ctx.fillStyle = '#34d399';
      ctx.fillRect(-5, -1.8, 10, 3.6);
      ctx.fillRect(-1.8, -5, 3.6, 10);
    } else if (unitId === 'assassin') {
      // Phase-blade Chrono Assassin
      // Energy scarf trail
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(-11, Math.sin(animT * 14) * 5, -17, Math.cos(animT * 12) * 4);
      ctx.stroke();
      // Sleek cloaked torso
      ctx.fillStyle = '#1b1130';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-4, -9);
      ctx.lineTo(-9, 0);
      ctx.lineTo(-4, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Twin curved violet phase blades
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(2, -7);
      ctx.quadraticCurveTo(12, -10, 17, -4);
      ctx.moveTo(2, 7);
      ctx.quadraticCurveTo(12, 10, 17, 4);
      ctx.stroke();
      // Glowing eyes
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2, -2.5, 3, 1.8);
      ctx.fillRect(2, 0.7, 3, 1.8);
    } else if (unitId === 'colossus') {
      // Massive Iron Colossus Titan
      // Heavy hydraulic footsteps
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2;
      ctx.fillRect(-10 + walk * 2.5, -19, 10, 7);
      ctx.strokeRect(-10 + walk * 2.5, -19, 10, 7);
      ctx.fillRect(-10 - walk * 2.5, 12, 10, 7);
      ctx.strokeRect(-10 - walk * 2.5, 12, 10, 7);
      // Twin rotary Gatling shoulder pods
      const gx = -recoil * 4;
      ctx.fillStyle = armorHi;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-6 + gx, -23, 24, 9, 3);
      ctx.roundRect(-6 + gx, 14, 24, 9, 3);
      ctx.fill();
      ctx.stroke();
      // Rotary barrels
      ctx.strokeStyle = '#ffcf66';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(18 + gx, -20.5);
      ctx.lineTo(26 + gx, -20.5);
      ctx.moveTo(18 + gx, -16.5);
      ctx.lineTo(26 + gx, -16.5);
      ctx.moveTo(18 + gx, 16.5);
      ctx.lineTo(26 + gx, 16.5);
      ctx.moveTo(18 + gx, 20.5);
      ctx.lineTo(26 + gx, 20.5);
      ctx.stroke();
      // Armored dreadnought chassis
      ctx.fillStyle = armor;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(15, -10);
      ctx.lineTo(15, 10);
      ctx.lineTo(4, 16);
      ctx.lineTo(-14, 14);
      ctx.lineTo(-17, 0);
      ctx.lineTo(-14, -14);
      ctx.lineTo(4, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Reactor core + glowing visor
      const glow = ctx.createRadialGradient(2, 0, 2, 2, 0, 10);
      glow.addColorStop(0, '#fff7d6');
      glow.addColorStop(0.5, primary);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(2, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(8, -5.5, 4, 11);
    }

    ctx.restore();
  }

  // Generate crisp unit portrait data URLs for cards & Forge UI
  const PORTRAITS = { player: {}, rival: {} };
  function buildUnitPortraits() {
    const off = document.createElement('canvas');
    off.width = 96;
    off.height = 76;
    const octx = off.getContext('2d');
    ['player', 'rival'].forEach(function (team) {
      DATA.UNITS.forEach(function (u) {
        octx.clearRect(0, 0, off.width, off.height);
        // Subtle radial glow backdrop
        const bg = octx.createRadialGradient(48, 38, 4, 48, 38, 36);
        bg.addColorStop(0, team === 'player' ? 'rgba(56, 232, 255, 0.24)' : 'rgba(255, 71, 87, 0.24)');
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        octx.fillStyle = bg;
        octx.fillRect(0, 0, off.width, off.height);

        // Ground shadow
        octx.fillStyle = 'rgba(0,0,0,0.45)';
        octx.beginPath();
        octx.ellipse(48, u.isAir ? 60 : 53, 22, 8, 0, 0, Math.PI * 2);
        octx.fill();

        const sc = u.id === 'colossus' ? 1.25 : u.id === 'mortar' ? 1.38 : u.id === 'scorplings' ? 1.95 : 1.6;
        octx.save();
        octx.translate(48, u.isAir ? 32 : 38);
        drawUnitSprite(octx, u.id, team, 0.8, { scale: sc });
        octx.restore();
        PORTRAITS[team][u.id] = off.toDataURL('image/png');
      });
    });
  }

  // ---------- PRE-RENDERED OBSIDIAN ARENA BACKGROUND ----------
  function buildArenaBgCanvas() {
    const c = document.createElement('canvas');
    c.width = ARENA_W;
    c.height = ARENA_H;
    const ctx = c.getContext('2d');

    // Obsidian base gradient
    const base = ctx.createRadialGradient(ARENA_W * 0.5, ARENA_H * 0.5, 80, ARENA_W * 0.5, ARENA_H * 0.5, 720);
    base.addColorStop(0, '#181e2f');
    base.addColorStop(0.55, '#111624');
    base.addColorStop(1, '#090c14');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Weathered stone floor tiles
    const tile = 48;
    for (let y = 24; y < ARENA_H - 24; y += tile) {
      for (let x = 24; x < ARENA_W - 24; x += tile) {
        if (x > CHASM_X1 - 24 && x < CHASM_X2) continue;
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const shade = (hash - Math.floor(hash)) * 12;
        ctx.fillStyle = 'rgb(' + Math.floor(19 + shade) + ',' + Math.floor(24 + shade) + ',' + Math.floor(38 + shade * 1.2) + ')';
        ctx.fillRect(x + 1.5, y + 1.5, tile - 3, tile - 3);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }

    // Subtle faction floor glow on left (Player Cyan) and right (Rival Crimson)
    const leftGlow = ctx.createRadialGradient(120, 340, 20, 120, 340, 340);
    leftGlow.addColorStop(0, 'rgba(56, 232, 255, 0.14)');
    leftGlow.addColorStop(1, 'rgba(56, 232, 255, 0)');
    ctx.fillStyle = leftGlow;
    ctx.fillRect(0, 0, 540, ARENA_H);

    const rightGlow = ctx.createRadialGradient(1080, 340, 20, 1080, 340, 340);
    rightGlow.addColorStop(0, 'rgba(255, 71, 87, 0.14)');
    rightGlow.addColorStop(1, 'rgba(255, 71, 87, 0)');
    ctx.fillStyle = rightGlow;
    ctx.fillRect(660, 0, 540, ARENA_H);

    // Subtle etched combat lane guidelines
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 166, 35, 0.12)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 14]);
    [185, 495].forEach(function (ly) {
      ctx.beginPath();
      ctx.moveTo(155, 340);
      ctx.quadraticCurveTo(260, ly, 515, ly);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(1045, 340);
      ctx.quadraticCurveTo(940, ly, 685, ly);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();

    // Central Arcane Chasm / Abyss
    const chasmGrad = ctx.createLinearGradient(CHASM_X1, 0, CHASM_X2, 0);
    chasmGrad.addColorStop(0, '#04060b');
    chasmGrad.addColorStop(0.5, '#0c1326');
    chasmGrad.addColorStop(1, '#04060b');
    ctx.fillStyle = chasmGrad;
    ctx.fillRect(CHASM_X1, 18, CHASM_X2 - CHASM_X1, ARENA_H - 36);

    // Glowing arcane fissure lines inside the abyss
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(600, 22);
    ctx.lineTo(592, 120);
    ctx.lineTo(606, 280);
    ctx.lineTo(594, 380);
    ctx.lineTo(608, 570);
    ctx.lineTo(598, ARENA_H - 22);
    ctx.stroke();

    // Stone cliff edges along chasm
    ctx.strokeStyle = 'rgba(245, 166, 35, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(CHASM_X1, 20);
    ctx.lineTo(CHASM_X1, ARENA_H - 20);
    ctx.moveTo(CHASM_X2, 20);
    ctx.lineTo(CHASM_X2, ARENA_H - 20);
    ctx.stroke();

    // Outer Arena Runic Brass Border
    ctx.strokeStyle = 'rgba(245, 166, 35, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, ARENA_W - 36, ARENA_H - 36);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(25, 25, ARENA_W - 50, ARENA_H - 50);

    // Corner arcane sigil brackets
    const corners = [
      [28, 28, 1, 1],
      [ARENA_W - 28, 28, -1, 1],
      [28, ARENA_H - 28, 1, -1],
      [ARENA_W - 28, ARENA_H - 28, -1, -1]
    ];
    ctx.strokeStyle = '#f5a623';
    ctx.lineWidth = 2.5;
    corners.forEach(function (pt) {
      ctx.beginPath();
      ctx.moveTo(pt[0], pt[1] + pt[3] * 28);
      ctx.lineTo(pt[0], pt[1]);
      ctx.lineTo(pt[0] + pt[2] * 28, pt[1]);
      ctx.stroke();
    });

    return c;
  }

  // ---------- EFFECTIVE STATS WITH SUPPORT GEMS ----------
  function getEffectiveUnitStats(unitId, gemIds, perkTier3, unitScale) {
    const base = DATA.UNIT_MAP[unitId];
    const gems = gemIds || [];
    const has = function (id) { return gems.indexOf(id) !== -1; };
    const scale = unitScale || 1;
    let count = base.count;
    let splitsOnDeath = false;
    if (has('mitosis')) {
      if (base.hp <= 400) {
        count += 1;
      } else {
        splitsOnDeath = true;
      }
    }
    const perkHp = perkTier3 ? 1.18 : 1.0;
    const perkDmg = perkTier3 ? 1.15 : 1.0;
    const hp = Math.round(base.hp * scale * perkHp);
    const damage = Math.round(base.damage * scale * perkDmg);
    const healPerSec = base.healPerSec
      ? Math.round(base.healPerSec * scale * (has('vampiric') ? 1.3 : 1.0))
      : 0;
    const attackRate = base.attackRate * (has('overclock') ? 1.35 : 1.0);
    const speed = base.speed * (has('overclock') ? 1.35 : 1.0);
    const maxShield = has('aegis_cap') ? Math.round(hp * 0.35) : 0;

    return {
      base: base,
      count: count,
      hp: hp,
      damage: damage,
      healPerSec: healPerSec,
      attackRate: attackRate,
      speed: speed,
      maxShield: maxShield,
      splitsOnDeath: splitsOnDeath,
      hasChain: has('chain_arc'),
      hasVolatile: has('volatile_core'),
      hasAegis: has('aegis_cap'),
      hasVampiric: has('vampiric'),
      hasOverclock: has('overclock'),
      hasSiege: has('siege_breaker'),
      hasFrost: has('frost_payload'),
      gems: gems.slice()
    };
  }

  // ---------- MAIN APPLICATION ----------
  class IronLegionGame {
    constructor() {
      this.canvas = document.getElementById('battleCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.arenaBg = buildArenaBgCanvas();
      buildUnitPortraits();

      this.save = loadSave();
      this.screen = 'title'; // 'title' | 'forge' | 'battle' | 'result'
      this.mode = 'campaign'; // 'campaign' | 'endless'
      this.currentCommander = DATA.COMMANDERS[this.save.stage - 1];
      this.selectedForgeUnitId = this.save.deck[0];

      // Viewport transform for Arena -> Canvas
      this.view = { scale: 1, ox: 0, oy: 0, w: window.innerWidth, h: window.innerHeight };
      this.mouse = { x: 0, y: 0, ax: 300, ay: 340, inside: false };

      // Ambient background embers (always alive, even on title screen)
      this.embers = [];
      for (let i = 0; i < 42; i++) {
        this.embers.push({
          x: Math.random() * 1400,
          y: Math.random() * 800,
          vx: (Math.random() - 0.5) * 18,
          vy: -12 - Math.random() * 24,
          size: 1.2 + Math.random() * 2.4,
          alpha: 0.25 + Math.random() * 0.55,
          cyan: Math.random() < 0.45
        });
      }

      // Battle state
      this.battle = null;
      this.gameSpeed = 1;
      this.paused = false;
      this.lastFrameTime = performance.now();
      this.globalAnimT = 0;
      this.uiSyncTimer = 0;

      this.cacheDom();
      this.bindEvents();
      this.handleResize();
      this.updateTitleUI();
      this.updateMuteButton();

      // Build mana segments once
      let segHtml = '';
      for (let i = 0; i < 10; i++) segHtml += '<span></span>';
      this.dom.manaSegments.innerHTML = segHtml;

      requestAnimationFrame(this.loop.bind(this));
    }

    cacheDom() {
      this.dom = {
        hudTop: document.getElementById('battleHudTop'),
        hudBottom: document.getElementById('battleHudBottom'),
        playerHpFill: document.getElementById('playerHpFill'),
        playerHpText: document.getElementById('playerHpText'),
        playerLevelBadge: document.getElementById('playerLevelBadge'),
        playerXpFill: document.getElementById('playerXpFill'),
        perkSlots: document.getElementById('perkSlots'),
        stageBanner: document.getElementById('stageBanner'),
        matchTimer: document.getElementById('matchTimer'),
        frenzyBadge: document.getElementById('frenzyBadge'),
        bridgeStatus: document.getElementById('bridgeStatus'),
        rivalNameHud: document.getElementById('rivalNameHud'),
        rivalHpFill: document.getElementById('rivalHpFill'),
        rivalHpText: document.getElementById('rivalHpText'),
        rivalLevelBadge: document.getElementById('rivalLevelBadge'),
        btnSpeed: document.getElementById('btnSpeed'),
        btnPause: document.getElementById('btnPause'),
        btnMute: document.getElementById('btnMute'),
        btnRetreat: document.getElementById('btnRetreat'),

        powerVortex: document.getElementById('powerVortex'),
        vortexFill: document.getElementById('vortexFill'),
        vortexPct: document.getElementById('vortexPct'),
        powerOverclock: document.getElementById('powerOverclock'),
        overclockFill: document.getElementById('overclockFill'),
        overclockPct: document.getElementById('overclockPct'),

        manaValue: document.getElementById('manaValue'),
        manaRegenRate: document.getElementById('manaRegenRate'),
        manaFill: document.getElementById('manaFill'),
        manaSegments: document.getElementById('manaSegments'),
        handContainer: document.getElementById('handContainer'),
        nextCardSlot: document.getElementById('nextCardSlot'),
        deployHint: document.getElementById('deployHint'),

        titleOverlay: document.getElementById('titleOverlay'),
        titleProgressInfo: document.getElementById('titleProgressInfo'),
        btnPlayCampaign: document.getElementById('btnPlayCampaign'),
        btnPlayEndless: document.getElementById('btnPlayEndless'),
        btnNewCampaign: document.getElementById('btnNewCampaign'),

        forgeOverlay: document.getElementById('forgeOverlay'),
        forgeStageTag: document.getElementById('forgeStageTag'),
        forgeSubtitle: document.getElementById('forgeSubtitle'),
        btnForgeBack: document.getElementById('btnForgeBack'),
        btnAutoCounter: document.getElementById('btnAutoCounter'),
        btnLaunchBattle: document.getElementById('btnLaunchBattle'),
        rivalTelemetryCard: document.getElementById('rivalTelemetryCard'),
        rivalRosterList: document.getElementById('rivalRosterList'),
        rivalWarningBox: document.getElementById('rivalWarningBox'),
        deckCountLabel: document.getElementById('deckCountLabel'),
        activeDeckGrid: document.getElementById('activeDeckGrid'),
        selectedUnitInspector: document.getElementById('selectedUnitInspector'),
        gemVaultList: document.getElementById('gemVaultList'),
        unitRosterGrid: document.getElementById('unitRosterGrid'),

        resultOverlay: document.getElementById('resultOverlay'),
        resultBanner: document.getElementById('resultBanner'),
        resultSub: document.getElementById('resultSub'),
        resultStatsGrid: document.getElementById('resultStatsGrid'),
        resultMvpCard: document.getElementById('resultMvpCard'),
        resultRewardsBox: document.getElementById('resultRewardsBox'),
        btnResultNext: document.getElementById('btnResultNext'),
        btnResultRetry: document.getElementById('btnResultRetry'),
        btnResultTitle: document.getElementById('btnResultTitle'),

        pauseOverlay: document.getElementById('pauseOverlay'),
        btnResume: document.getElementById('btnResume'),
        btnPauseForge: document.getElementById('btnPauseForge'),
        btnPauseTitle: document.getElementById('btnPauseTitle'),

        tooltip: document.getElementById('cardTooltip')
      };
    }

    bindEvents() {
      const self = this;
      window.addEventListener('resize', function () { self.handleResize(); });

      // Title buttons
      this.dom.btnPlayCampaign.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.mode = 'campaign';
        self.currentCommander = DATA.COMMANDERS[self.save.stage - 1];
        self.openForge();
      });
      this.dom.btnPlayEndless.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.mode = 'endless';
        self.currentCommander = DATA.buildEndlessCommander(self.save.endlessWave);
        self.openForge();
      });
      this.dom.btnNewCampaign.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.save = defaultSave();
        persistSave(self.save);
        self.selectedForgeUnitId = self.save.deck[0];
        self.updateTitleUI();
      });

      // Forge buttons
      this.dom.btnForgeBack.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.showTitle();
      });
      this.dom.btnAutoCounter.addEventListener('click', function () {
        AUDIO.playGemSocket(true);
        if (self.currentCommander && self.currentCommander.autoCounter) {
          self.save.deck = self.currentCommander.autoCounter.slice(0, 8);
          self.selectedForgeUnitId = self.save.deck[0];
          persistSave(self.save);
          self.renderForge();
        }
      });
      this.dom.btnLaunchBattle.addEventListener('click', function () {
        if (self.save.deck.length !== 8) return;
        AUDIO.playWarHorn();
        self.startBattle();
      });

      // Battle HUD buttons
      this.dom.btnSpeed.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.gameSpeed = self.gameSpeed === 1 ? 1.5 : 1;
        self.dom.btnSpeed.textContent = self.gameSpeed.toFixed(1) + 'x';
        self.dom.btnSpeed.classList.toggle('active', self.gameSpeed > 1);
      });
      this.dom.btnPause.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.togglePause();
      });
      this.dom.btnMute.addEventListener('click', function () {
        AUDIO.toggleMute();
        self.updateMuteButton();
      });
      this.dom.btnRetreat.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.paused = false;
        self.dom.pauseOverlay.classList.add('hidden');
        self.openForge();
      });

      // Commander Power buttons
      this.dom.powerVortex.addEventListener('click', function () {
        self.selectPower('vortex');
      });
      this.dom.powerOverclock.addEventListener('click', function () {
        self.selectPower('overclock');
      });

      // Pause buttons
      this.dom.btnResume.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.togglePause(false);
      });
      this.dom.btnPauseForge.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.togglePause(false);
        self.openForge();
      });
      this.dom.btnPauseTitle.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.togglePause(false);
        self.showTitle();
      });

      // Result buttons
      this.dom.btnResultNext.addEventListener('click', function () {
        AUDIO.playUiClick();
        if (self.mode === 'campaign') {
          if (self.save.campaignCleared && self.currentCommander.stage === 5) {
            self.mode = 'endless';
            self.currentCommander = DATA.buildEndlessCommander(self.save.endlessWave);
          } else {
            self.currentCommander = DATA.COMMANDERS[self.save.stage - 1];
          }
        } else {
          self.currentCommander = DATA.buildEndlessCommander(self.save.endlessWave);
        }
        self.openForge();
      });
      this.dom.btnResultRetry.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.openForge();
      });
      this.dom.btnResultTitle.addEventListener('click', function () {
        AUDIO.playUiClick();
        self.showTitle();
      });

      // Canvas pointer interaction
      this.canvas.addEventListener('mousemove', function (e) {
        const rect = self.canvas.getBoundingClientRect();
        self.mouse.x = e.clientX - rect.left;
        self.mouse.y = e.clientY - rect.top;
        self.mouse.ax = (self.mouse.x - self.view.ox) / self.view.scale;
        self.mouse.ay = (self.mouse.y - self.view.oy) / self.view.scale;
        self.mouse.inside = true;
      });
      this.canvas.addEventListener('mouseleave', function () {
        self.mouse.inside = false;
      });
      this.canvas.addEventListener('mousedown', function (e) {
        if (self.screen !== 'battle' || !self.battle || self.paused || self.battle.ended) return;
        if (e.button === 2) {
          self.cancelSelection();
          return;
        }
        if (e.button === 0) {
          self.handleArenaClick();
        }
      });
      window.addEventListener('contextmenu', function (e) {
        if (self.screen === 'battle') {
          e.preventDefault();
          self.cancelSelection();
        }
      });

      // Keyboard hotkeys
      window.addEventListener('keydown', function (e) {
        if (self.screen !== 'battle' || !self.battle) return;
        if (e.code === 'Space') {
          e.preventDefault();
          if (!self.battle.ended) self.togglePause();
          return;
        }
        if (self.paused || self.battle.ended) return;
        if (e.key >= '1' && e.key <= '4') {
          self.selectHandSlot(parseInt(e.key, 10) - 1);
        } else if (e.key === 'q' || e.key === 'Q') {
          self.selectPower('vortex');
        } else if (e.key === 'e' || e.key === 'E') {
          self.selectPower('overclock');
        } else if (e.key === 'Escape') {
          self.cancelSelection();
        }
      });
    }

    handleResize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.view.w = w;
      this.view.h = h;

      const topPad = this.screen === 'battle' ? 80 : 28;
      const bottomPad = this.screen === 'battle' ? 174 : 28;
      const sidePad = 16;
      const availW = Math.max(320, w - sidePad * 2);
      const availH = Math.max(240, h - topPad - bottomPad);
      const scale = Math.min(availW / ARENA_W, availH / ARENA_H);
      this.view.scale = scale;
      this.view.ox = (w - ARENA_W * scale) * 0.5;
      this.view.oy = topPad + (availH - ARENA_H * scale) * 0.5;
    }

    updateMuteButton() {
      this.dom.btnMute.textContent = AUDIO.muted ? 'SFX OFF' : 'SFX ON';
      this.dom.btnMute.classList.toggle('active', !AUDIO.muted);
    }

    showTooltip(html, clientX, clientY) {
      const tt = this.dom.tooltip;
      tt.innerHTML = html;
      tt.classList.remove('hidden');
      const pad = 14;
      const rect = tt.getBoundingClientRect();
      let left = clientX + 16;
      let top = clientY - rect.height - 14;
      if (left + rect.width + pad > window.innerWidth) {
        left = window.innerWidth - rect.width - pad;
      }
      if (top < pad) {
        top = clientY + 18;
      }
      tt.style.left = Math.max(pad, left) + 'px';
      tt.style.top = Math.max(pad, top) + 'px';
    }

    hideTooltip() {
      this.dom.tooltip.classList.add('hidden');
    }

    buildUnitTooltipHtml(unitId, gemIds) {
      const st = getEffectiveUnitStats(unitId, gemIds, false, 1);
      const u = st.base;
      let gemsHtml = '';
      (gemIds || []).forEach(function (gid) {
        const g = DATA.GEM_MAP[gid];
        if (g) {
          gemsHtml += '<div class="tt-gem" style="border-left-color:' + g.color + '"><strong style="color:' + g.color + '">' + g.glyph + ' ' + g.name + ':</strong> ' + g.desc + '</div>';
        }
      });
      const dpsLine = u.isSupport
        ? 'HEAL: ' + st.healPerSec + '/s'
        : 'DMG: ' + st.damage + (u.isSuicide ? ' AoE' : ' (' + (st.damage * st.attackRate).toFixed(0) + ' DPS)');
      return (
        '<div class="tt-head"><span class="tt-name">' + u.name + '</span><span class="tt-cost">' + u.cost + ' MANA</span></div>' +
        '<div class="tt-tags">' + u.role + ' · ' + u.tags.join(' · ') + '</div>' +
        '<div class="tt-summary">' + u.summary + '</div>' +
        '<div class="tt-stats">' +
        '<span>SQUAD: x' + st.count + (st.splitsOnDeath ? ' (+Split)' : '') + '</span>' +
        '<span>HP: ' + st.hp + (st.maxShield ? ' +' + st.maxShield + ' SHD' : '') + '</span>' +
        '<span>' + dpsLine + '</span>' +
        '<span>RANGE: ' + u.range + ' · SPD: ' + Math.round(st.speed) + '</span>' +
        '</div>' +
        gemsHtml
      );
    }

    // ---------- SCREEN NAVIGATION ----------
    showTitle() {
      this.screen = 'title';
      this.battle = null;
      this.hideTooltip();
      this.dom.titleOverlay.classList.remove('hidden');
      this.dom.forgeOverlay.classList.add('hidden');
      this.dom.resultOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.hudTop.classList.add('hidden');
      this.dom.hudBottom.classList.add('hidden');
      this.handleResize();
      this.updateTitleUI();
    }

    updateTitleUI() {
      const totalGems = Object.keys(this.save.gemInventory).reduce(function (sum, k) {
        return sum + (this.save.gemInventory[k] || 0);
      }.bind(this), 0);
      const stageCmd = DATA.COMMANDERS[this.save.stage - 1];
      if (this.save.campaignCleared) {
        this.dom.titleProgressInfo.textContent =
          'CRUCIBLE CLEARED · ENDLESS WAVE ' + this.save.endlessWave + ' UNLOCKED · ' + totalGems + ' SUPPORT GEMS FORGED';
        this.dom.btnPlayCampaign.textContent = 'REPLAY STAGE ' + this.save.stage + ' — ' + stageCmd.name.split(',')[0].toUpperCase();
      } else {
        this.dom.titleProgressInfo.textContent =
          'CAMPAIGN STAGE ' + this.save.stage + '/5 (' + stageCmd.name + ') · ' + totalGems + ' SUPPORT GEMS IN VAULT';
        this.dom.btnPlayCampaign.textContent =
          this.save.stage === 1 ? 'ENTER CRUCIBLE CAMPAIGN' : 'CONTINUE STAGE ' + this.save.stage + ' / 5';
      }
      this.dom.btnPlayEndless.textContent = 'ENDLESS ESCALATION (WAVE ' + this.save.endlessWave + ')';
    }

    openForge() {
      this.screen = 'forge';
      this.battle = null;
      this.paused = false;
      this.hideTooltip();
      this.dom.titleOverlay.classList.add('hidden');
      this.dom.resultOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.hudTop.classList.add('hidden');
      this.dom.hudBottom.classList.add('hidden');
      this.dom.forgeOverlay.classList.remove('hidden');
      if (this.save.deck.indexOf(this.selectedForgeUnitId) === -1) {
        this.selectedForgeUnitId = this.save.deck[0] || DATA.UNITS[0].id;
      }
      this.handleResize();
      this.renderForge();
    }

    // ---------- COUNTER-FORGE UI ----------
    renderForge() {
      const self = this;
      const cmd = this.currentCommander;
      this.dom.forgeStageTag.textContent = cmd.isEndless
        ? 'COUNTER-FORGE · ENDLESS ESCALATION WAVE ' + cmd.stage
        : 'COUNTER-FORGE · CRUCIBLE STAGE ' + cmd.stage + ' / 5';

      // Left: Rival Telemetry
      this.dom.rivalTelemetryCard.innerHTML =
        '<h3>' + cmd.name + '</h3>' +
        '<div class="rival-role">' + cmd.title.toUpperCase() + '</div>' +
        '<p>' + cmd.telemetry + '</p>' +
        '<div class="rival-meta-row">' +
        '<span>CITADEL HP: ' + cmd.towerHp + '</span>' +
        '<span>MANA TEMPO: ' + Math.round(cmd.manaMult * 100) + '%</span>' +
        '</div>';

      // Favored enemy units
      let rivalHtml = '';
      const seenFav = {};
      cmd.favored.forEach(function (uid) {
        if (seenFav[uid]) return;
        seenFav[uid] = true;
        const u = DATA.UNIT_MAP[uid];
        const egems = (cmd.enemyGems && cmd.enemyGems[uid]) || [];
        let gemPills = '';
        egems.forEach(function (gid) {
          const g = DATA.GEM_MAP[gid];
          if (g) {
            gemPills += '<span class="mini-gem-pill" style="background:' + g.color + '">' + g.glyph + ' ' + g.short + '</span>';
          }
        });
        rivalHtml +=
          '<div class="rival-unit-row">' +
          '<img src="' + PORTRAITS.rival[uid] + '" alt="' + u.name + '" />' +
          '<div class="rival-unit-info">' +
          '<div class="rival-unit-name">' + u.name + ' <span style="color:#ff8e99;font-size:10px">(' + u.cost + 'M)</span></div>' +
          '<div class="rival-unit-tags">' + u.tags.join(' · ') + '</div>' +
          (gemPills ? '<div class="rival-gem-pills">' + gemPills + '</div>' : '') +
          '</div></div>';
      });
      this.dom.rivalRosterList.innerHTML = rivalHtml;
      this.dom.rivalWarningBox.innerHTML = '<strong>TACTICAL COUNTER-INTEL:</strong> ' + cmd.warning;

      // Center top: Active 8-Card Deck
      const avgMana = this.save.deck.length
        ? (this.save.deck.reduce(function (s, id) { return s + DATA.UNIT_MAP[id].cost; }, 0) / this.save.deck.length).toFixed(1)
        : '0.0';
      this.dom.deckCountLabel.textContent = this.save.deck.length + ' / 8 CARDS · AVG MANA ' + avgMana;
      this.dom.btnLaunchBattle.disabled = this.save.deck.length !== 8;
      this.dom.btnLaunchBattle.style.opacity = this.save.deck.length === 8 ? '1' : '0.45';

      this.dom.activeDeckGrid.innerHTML = '';
      this.save.deck.forEach(function (uid) {
        const u = DATA.UNIT_MAP[uid];
        const gems = self.save.sockets[uid] || [];
        const card = document.createElement('div');
        card.className = 'forge-deck-card' + (self.selectedForgeUnitId === uid ? ' active' : '');
        card.innerHTML =
          '<button class="forge-remove-btn" title="Remove from deck">×</button>' +
          '<div class="card-cost">' + u.cost + '</div>' +
          '<img class="card-portrait" src="' + PORTRAITS.player[uid] + '" alt="' + u.name + '" />' +
          '<div class="card-name">' + u.name + '</div>' +
          '<div class="card-role">' + u.role + '</div>' +
          self.buildSocketsHtml(gems);

        card.addEventListener('click', function (e) {
          if (e.target.classList.contains('forge-remove-btn')) {
            AUDIO.playUiClick();
            self.save.deck = self.save.deck.filter(function (id) { return id !== uid; });
            if (self.selectedForgeUnitId === uid) {
              self.selectedForgeUnitId = self.save.deck[0] || null;
            }
            persistSave(self.save);
            self.renderForge();
            return;
          }
          AUDIO.playUiClick();
          self.selectedForgeUnitId = uid;
          self.renderForge();
        });
        self.dom.activeDeckGrid.appendChild(card);
      });

      // Selected unit inspector + socket slots
      this.renderSelectedUnitInspector();

      // Gem Vault
      this.dom.gemVaultList.innerHTML = '';
      DATA.GEMS.forEach(function (g) {
        const avail = getAvailableGemCount(self.save, g.id);
        const total = self.save.gemInventory[g.id] || 0;
        const btn = document.createElement('button');
        btn.className = 'gem-item' + (avail <= 0 ? ' depleted' : '');
        btn.innerHTML =
          '<div class="gem-item-head">' +
          '<span class="gem-name-wrap"><span class="gem-dot" style="background:' + g.color + ';box-shadow:0 0 8px ' + g.glow + '">' + g.glyph + '</span>' + g.name + '</span>' +
          '<span class="gem-qty">' + avail + '/' + total + '</span>' +
          '</div>' +
          '<div class="gem-desc">' + g.desc + '</div>';
        btn.addEventListener('click', function () {
          if (!self.selectedForgeUnitId || avail <= 0) return;
          const uid = self.selectedForgeUnitId;
          const current = (self.save.sockets[uid] || []).slice();
          if (current.length >= 2) {
            // Replace oldest socket cleanly
            current.shift();
          }
          if (current.indexOf(g.id) !== -1) {
            return; // no duplicate identical gem on same card
          }
          current.push(g.id);
          self.save.sockets[uid] = current;
          AUDIO.playGemSocket(true);
          persistSave(self.save);
          self.renderForge();
        });
        self.dom.gemVaultList.appendChild(btn);
      });

      // Right: Full 10-Unit Roster
      this.dom.unitRosterGrid.innerHTML = '';
      DATA.UNITS.forEach(function (u) {
        const inDeck = self.save.deck.indexOf(u.id) !== -1;
        const row = document.createElement('div');
        row.className = 'roster-row' + (inDeck ? ' in-deck' : '');
        row.innerHTML =
          '<img src="' + PORTRAITS.player[u.id] + '" alt="' + u.name + '" />' +
          '<div class="roster-info">' +
          '<div class="roster-top"><span class="roster-name">' + u.name + '</span><span class="roster-cost">' + u.cost + 'M</span></div>' +
          '<div class="roster-meta">' + u.role + ' · ' + u.tags.slice(0, 2).join(' · ') + '</div>' +
          '</div>' +
          '<span class="roster-status">' + (inDeck ? 'IN DECK' : '+ ADD') + '</span>';

        row.addEventListener('click', function () {
          AUDIO.playUiClick();
          if (inDeck) {
            self.save.deck = self.save.deck.filter(function (id) { return id !== u.id; });
            if (self.selectedForgeUnitId === u.id) {
              self.selectedForgeUnitId = self.save.deck[0] || null;
            }
          } else {
            if (self.save.deck.length >= 8) {
              // Swap out the currently selected unit (or last card)
              const swapIdx = self.save.deck.indexOf(self.selectedForgeUnitId);
              if (swapIdx !== -1) {
                self.save.deck[swapIdx] = u.id;
              } else {
                self.save.deck[7] = u.id;
              }
            } else {
              self.save.deck.push(u.id);
            }
            self.selectedForgeUnitId = u.id;
          }
          persistSave(self.save);
          self.renderForge();
        });
        row.addEventListener('mousemove', function (e) {
          self.showTooltip(self.buildUnitTooltipHtml(u.id, self.save.sockets[u.id] || []), e.clientX, e.clientY);
        });
        row.addEventListener('mouseleave', function () { self.hideTooltip(); });
        self.dom.unitRosterGrid.appendChild(row);
      });
    }

    renderSelectedUnitInspector() {
      const self = this;
      const uid = this.selectedForgeUnitId;
      if (!uid || !DATA.UNIT_MAP[uid]) {
        this.dom.selectedUnitInspector.innerHTML = '<div style="color:#94a3b8;padding:12px 0">Select a unit card in your deck to socket PoE Support Gems.</div>';
        return;
      }
      const gems = this.save.sockets[uid] || [];
      const st = getEffectiveUnitStats(uid, gems, false, 1);
      const u = st.base;
      const dpsVal = u.isSupport ? st.healPerSec + '/s' : (st.damage * st.attackRate).toFixed(0) + ' DPS';

      const slotButtonsHtml = [0, 1].map(function (slotIdx) {
        const gid = gems[slotIdx];
        const g = gid ? DATA.GEM_MAP[gid] : null;
        if (g) {
          return (
            '<button class="socket-slot-btn filled" data-slot="' + slotIdx + '" style="border-color:' + g.color + ';box-shadow:0 0 12px ' + g.glow + '" title="Click to unsocket">' +
            '<span class="gem-dot" style="background:' + g.color + '">' + g.glyph + '</span>' +
            '<span>' + g.name + ' <span style="opacity:0.65">×</span></span>' +
            '</button>'
          );
        }
        return '<button class="socket-slot-btn" data-slot="' + slotIdx + '">○ Empty Socket ' + (slotIdx + 1) + '</button>';
      }).join('');

      this.dom.selectedUnitInspector.innerHTML =
        '<div class="insp-head">' +
        '<img src="' + PORTRAITS.player[uid] + '" alt="' + u.name + '" />' +
        '<div><div class="insp-title">' + u.name + ' <span style="color:#38e8ff">(' + u.cost + ' Mana)</span></div>' +
        '<div class="insp-tags">' + u.tags.join(' · ') + '</div></div>' +
        '</div>' +
        '<div style="color:#cbd5e1;font-size:11px;line-height:1.35">' + u.summary + '</div>' +
        '<div class="insp-stats">' +
        '<div class="stat-chip"><span>Squad Count</span><strong class="' + (st.count > u.count ? 'boosted' : '') + '">x' + st.count + (st.splitsOnDeath ? ' +Split' : '') + '</strong></div>' +
        '<div class="stat-chip"><span>HP / Shield</span><strong class="' + (st.maxShield > 0 ? 'boosted' : '') + '">' + st.hp + (st.maxShield ? ' +' + st.maxShield : '') + '</strong></div>' +
        '<div class="stat-chip"><span>' + (u.isSupport ? 'Heal Rate' : 'Offense') + '</span><strong class="' + (st.hasOverclock || st.hasSiege || (u.isSupport && st.hasVampiric) ? 'boosted' : '') + '">' + dpsVal + '</strong></div>' +
        '<div class="stat-chip"><span>Move / Range</span><strong class="' + (st.hasOverclock ? 'boosted' : '') + '">' + Math.round(st.speed) + ' / ' + u.range + '</strong></div>' +
        '</div>' +
        '<div class="socket-slots-row">' + slotButtonsHtml + '</div>';

      const slotBtns = this.dom.selectedUnitInspector.querySelectorAll('.socket-slot-btn.filled');
      slotBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          const idx = parseInt(btn.getAttribute('data-slot'), 10);
          const arr = (self.save.sockets[uid] || []).slice();
          arr.splice(idx, 1);
          self.save.sockets[uid] = arr;
          AUDIO.playGemSocket(false);
          persistSave(self.save);
          self.renderForge();
        });
      });
    }

    buildSocketsHtml(gemIds) {
      const g0 = gemIds && gemIds[0] ? DATA.GEM_MAP[gemIds[0]] : null;
      const g1 = gemIds && gemIds[1] ? DATA.GEM_MAP[gemIds[1]] : null;
      const s0 = g0
        ? '<span class="gem-socket filled" style="background:' + g0.color + ';box-shadow:0 0 8px ' + g0.glow + '" title="' + g0.name + '">' + g0.glyph + '</span>'
        : '<span class="gem-socket" title="Empty Socket"></span>';
      const s1 = g1
        ? '<span class="gem-socket filled" style="background:' + g1.color + ';box-shadow:0 0 8px ' + g1.glow + '" title="' + g1.name + '">' + g1.glyph + '</span>'
        : '<span class="gem-socket" title="Empty Socket"></span>';
      return '<div class="card-sockets">' + s0 + '<span class="socket-link"></span>' + s1 + '</div>';
    }

    // ---------- BATTLE INITIALIZATION ----------
    startBattle() {
      this.screen = 'battle';
      this.paused = false;
      this.hideTooltip();
      this.dom.titleOverlay.classList.add('hidden');
      this.dom.forgeOverlay.classList.add('hidden');
      this.dom.resultOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.hudTop.classList.remove('hidden');
      this.dom.hudBottom.classList.remove('hidden');
      this.handleResize();

      const cmd = this.currentCommander;
      const pOrder = shuffle(this.save.deck);
      const rOrder = shuffle(cmd.deck);

      this.battle = {
        time: 0,
        frenzy: false,
        ended: false,
        winner: null,
        endDelay: 0,
        commander: cmd,
        nextEntityId: 1,
        shake: 0,

        player: {
          mana: 4.5,
          maxMana: 10,
          baseRegen: 0.78,
          xp: 0,
          level: 1,
          perks: 0,
          hand: pOrder.slice(0, 4),
          queue: pOrder.slice(4),
          towerHp: 2500,
          towerMaxHp: 2500,
          towerCd: 0,
          towerAngle: 0,
          vortexCharge: 38,
          overclockCharge: 38,
          bridgeHoldSec: 0,
          unitsDeployed: 0,
          damageDealt: 0,
          unitDamageMap: {}
        },

        rival: {
          mana: 4.0,
          maxMana: 10,
          baseRegen: 0.76 * cmd.manaMult,
          xp: 0,
          level: 1,
          perks: 0,
          hand: rOrder.slice(0, 4),
          queue: rOrder.slice(4),
          towerHp: cmd.towerHp,
          towerMaxHp: cmd.towerHp,
          towerCd: 0,
          towerAngle: Math.PI,
          aiThinkTimer: 1.6,
          aiSurgeTimer: 26
        },

        bridges: BRIDGES_DEF.map(function (b) {
          return {
            id: b.id,
            label: b.label,
            x: b.x,
            y: b.y,
            w: b.w,
            h: b.h,
            control: 0, // -1 rival, +1 player
            owner: 'neutral',
            xpTimer: 0.8,
            pulse: 0
          };
        }),

        selectedSlot: -1, // 0..3
        selectedPower: null, // 'vortex' | 'overclock' | null

        units: [],
        projectiles: [],
        beams: [],
        lightnings: [],
        effects: [],
        zones: [], // vortex & overclock domes
        scorchMarks: [],
        xpOrbs: [],
        particles: [],
        floaters: []
      };

      this.dom.stageBanner.textContent = cmd.isEndless
        ? 'ENDLESS WAVE ' + cmd.stage + ' — ' + cmd.name.toUpperCase()
        : 'STAGE ' + cmd.stage + '/5 — ' + cmd.name.toUpperCase();
      this.dom.rivalNameHud.textContent = cmd.name.split(',')[0].toUpperCase();

      this.renderPerkSlots();
      this.renderHandUI();
      this.syncBattleHud();
      this.spawnFloater(600, 310, 'CLAIM THE BRIDGES!', '#ffcf66', 20);
    }

    togglePause(forceVal) {
      if (this.screen !== 'battle' || !this.battle || this.battle.ended) return;
      this.paused = typeof forceVal === 'boolean' ? forceVal : !this.paused;
      this.dom.pauseOverlay.classList.toggle('hidden', !this.paused);
      this.dom.btnPause.textContent = this.paused ? 'Resume' : 'Pause';
    }

    selectHandSlot(slotIdx) {
      if (!this.battle) return;
      const uid = this.battle.player.hand[slotIdx];
      if (!uid) return;
      const u = DATA.UNIT_MAP[uid];
      if (this.battle.selectedSlot === slotIdx) {
        this.battle.selectedSlot = -1;
      } else {
        this.battle.selectedSlot = slotIdx;
        this.battle.selectedPower = null;
        AUDIO.playUiClick();
      }
      this.updateSelectionVisuals();
      if (this.battle.selectedSlot !== -1 && this.battle.player.mana < u.cost) {
        this.dom.deployHint.textContent = 'Need ' + u.cost + ' Mana — waiting to charge...';
      }
    }

    selectPower(powerKey) {
      if (!this.battle) return;
      const charge = powerKey === 'vortex' ? this.battle.player.vortexCharge : this.battle.player.overclockCharge;
      if (charge < 100) return;
      if (this.battle.selectedPower === powerKey) {
        this.battle.selectedPower = null;
      } else {
        this.battle.selectedPower = powerKey;
        this.battle.selectedSlot = -1;
        AUDIO.playUiClick();
      }
      this.updateSelectionVisuals();
    }

    cancelSelection() {
      if (!this.battle) return;
      this.battle.selectedSlot = -1;
      this.battle.selectedPower = null;
      this.updateSelectionVisuals();
    }

    updateSelectionVisuals() {
      if (!this.battle) return;
      const cards = this.dom.handContainer.querySelectorAll('.unit-card');
      cards.forEach(function (el, idx) {
        el.classList.toggle('selected', idx === this.battle.selectedSlot);
      }.bind(this));
      this.dom.powerVortex.classList.toggle('selected', this.battle.selectedPower === 'vortex');
      this.dom.powerOverclock.classList.toggle('selected', this.battle.selectedPower === 'overclock');

      if (this.battle.selectedPower === 'vortex') {
        this.dom.deployHint.textContent = 'Click ANYWHERE to drop Gravity Vortex (RMB cancel)';
      } else if (this.battle.selectedPower === 'overclock') {
        this.dom.deployHint.textContent = 'Click ANYWHERE to deploy Overclock Dome (RMB cancel)';
      } else if (this.battle.selectedSlot !== -1) {
        const uid = this.battle.player.hand[this.battle.selectedSlot];
        this.dom.deployHint.textContent = 'Click LEFT HALF to deploy ' + DATA.UNIT_MAP[uid].name;
      } else {
        this.dom.deployHint.textContent = 'Keys 1–4 · Q/E Powers · RMB Cancel';
      }
    }

    renderPerkSlots() {
      const b = this.battle;
      if (!b) return;
      this.dom.perkSlots.innerHTML = DATA.PERKS.map(function (p) {
        const unlocked = b.player.perks >= p.tier;
        return '<span class="perk-pill' + (unlocked ? ' unlocked' : '') + '" title="Tier ' + p.tier + ' (' + p.name + '): ' + p.desc + '">P' + p.tier + '</span>';
      }).join('');
    }

    renderHandUI() {
      const self = this;
      const b = this.battle;
      if (!b) return;
      this.dom.handContainer.innerHTML = '';

      b.player.hand.forEach(function (uid, idx) {
        const u = DATA.UNIT_MAP[uid];
        const gems = self.save.sockets[uid] || [];
        const playable = b.player.mana >= u.cost;
        const card = document.createElement('div');
        card.className = 'unit-card ' + (playable ? 'playable' : 'unplayable') + (b.selectedSlot === idx ? ' selected' : '');
        card.setAttribute('data-cost', u.cost);
        card.innerHTML =
          '<span class="card-hotkey">' + (idx + 1) + '</span>' +
          '<span class="card-cost">' + u.cost + '</span>' +
          '<img class="card-portrait" src="' + PORTRAITS.player[uid] + '" alt="' + u.name + '" />' +
          '<div class="card-name">' + u.name + '</div>' +
          '<div class="card-role">' + u.role + '</div>' +
          self.buildSocketsHtml(gems);

        card.addEventListener('click', function () {
          self.selectHandSlot(idx);
        });
        card.addEventListener('mousemove', function (e) {
          self.showTooltip(self.buildUnitTooltipHtml(uid, gems), e.clientX, e.clientY);
        });
        card.addEventListener('mouseleave', function () {
          self.hideTooltip();
        });
        self.dom.handContainer.appendChild(card);
      });

      // Next card preview
      const nextId = b.player.queue[0];
      if (nextId) {
        const nu = DATA.UNIT_MAP[nextId];
        const ngems = this.save.sockets[nextId] || [];
        this.dom.nextCardSlot.innerHTML =
          '<span class="card-cost">' + nu.cost + '</span>' +
          '<img class="card-portrait" src="' + PORTRAITS.player[nextId] + '" alt="' + nu.name + '" />' +
          '<div class="card-name">' + nu.name + '</div>' +
          this.buildSocketsHtml(ngems);
      }
      this.updateSelectionVisuals();
    }

    // ---------- DEPLOYMENT & COMMANDER POWERS ----------
    handleArenaClick() {
      const b = this.battle;
      const ax = clamp(this.mouse.ax, 38, ARENA_W - 38);
      const ay = clamp(this.mouse.ay, 42, ARENA_H - 42);

      // Cast Commander Power
      if (b.selectedPower) {
        if (b.selectedPower === 'vortex' && b.player.vortexCharge >= 100) {
          b.player.vortexCharge = 0;
          b.zones.push({
            type: 'vortex',
            team: 'player',
            x: ax,
            y: ay,
            radius: 132,
            life: 4.2,
            maxLife: 4.2
          });
          AUDIO.playVortex();
          b.shake = Math.max(b.shake, 7);
          this.spawnFloater(ax, ay - 26, 'GRAVITY VORTEX!', '#c084fc', 15);
          b.selectedPower = null;
          this.updateSelectionVisuals();
        } else if (b.selectedPower === 'overclock' && b.player.overclockCharge >= 100) {
          b.player.overclockCharge = 0;
          b.zones.push({
            type: 'overclock',
            team: 'player',
            x: ax,
            y: ay,
            radius: 138,
            life: 5.5,
            maxLife: 5.5
          });
          AUDIO.playOverclock();
          this.spawnFloater(ax, ay - 26, 'OVERCLOCK DOME!', '#fbbf24', 15);
          b.selectedPower = null;
          this.updateSelectionVisuals();
        }
        return;
      }

      // Deploy Unit Card
      if (b.selectedSlot !== -1) {
        const uid = b.player.hand[b.selectedSlot];
        const u = DATA.UNIT_MAP[uid];
        if (!u || b.player.mana < u.cost) {
          this.spawnFloater(ax, ay, 'NOT ENOUGH MANA', '#ff7b89', 13);
          return;
        }
        const deployX = clamp(ax, 175, DEPLOY_MAX_X);
        const deployY = clamp(ay, 56, ARENA_H - 56);
        b.player.mana -= u.cost;
        const gems = this.save.sockets[uid] || [];
        this.deployUnitSquad('player', uid, deployX, deployY, gems, 1);
        AUDIO.playCardDeploy(u.cost);

        // Rotate card into back of queue and draw next
        b.player.queue.push(uid);
        b.player.hand[b.selectedSlot] = b.player.queue.shift();
        b.selectedSlot = -1;
        this.renderHandUI();
      }
    }

    getFormationOffsets(formation, count, radius) {
      const res = [];
      if (count <= 1) return [{ dx: 0, dy: 0 }];
      const gap = Math.max(24, radius * 2.15);
      if (formation === 'line' || formation === 'pair') {
        const half = (count - 1) * 0.5;
        for (let i = 0; i < count; i++) {
          res.push({ dx: 0, dy: (i - half) * gap });
        }
      } else if (formation === 'wedge') {
        for (let i = 0; i < count; i++) {
          const row = Math.floor((i + 1) / 2);
          const sign = i % 2 === 0 ? -1 : 1;
          res.push({ dx: -row * gap * 0.85, dy: i === 0 ? 0 : sign * row * gap * 0.78 });
        }
      } else {
        // Swarm ring / cluster
        for (let i = 0; i < count; i++) {
          if (i === 0) {
            res.push({ dx: 8, dy: 0 });
          } else {
            const a = ((i - 1) / (count - 1)) * Math.PI * 2;
            res.push({ dx: Math.cos(a) * gap * 0.85, dy: Math.sin(a) * gap * 0.85 });
          }
        }
      }
      return res;
    }

    deployUnitSquad(team, unitId, x, y, gems, scaleOverride, isMiniClone) {
      const b = this.battle;
      const side = team === 'player' ? b.player : b.rival;
      const unitScale = scaleOverride || (team === 'rival' ? (b.commander.unitScale || 1) : 1);
      const st = getEffectiveUnitStats(unitId, gems, side.perks >= 3, unitScale);
      const count = isMiniClone ? 2 : st.count;
      const offsets = this.getFormationOffsets(st.base.formation, count, st.base.radius);
      const dirSign = team === 'player' ? 1 : -1;
      const lane = y < ARENA_H * 0.5 ? 'north' : 'south';

      offsets.forEach(function (off) {
        const sx = clamp(x + off.dx * dirSign, 55, ARENA_W - 55);
        const sy = clamp(y + off.dy, 44, ARENA_H - 44);
        const miniMult = isMiniClone ? 0.48 : 1;
        const unit = {
          eid: b.nextEntityId++,
          unitId: unitId,
          team: team,
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          angle: team === 'player' ? 0 : Math.PI,
          lane: lane,
          radius: st.base.radius * (isMiniClone ? 0.72 : 1),
          scale: isMiniClone ? 0.7 : 1,
          isMini: Boolean(isMiniClone),

          hp: Math.round(st.hp * miniMult),
          maxHp: Math.round(st.hp * miniMult),
          shield: Math.round(st.maxShield * miniMult),
          maxShield: Math.round(st.maxShield * miniMult),
          shieldDelay: 0,
          tempBarrier: 0,

          damage: Math.round(st.damage * miniMult),
          healPerSec: Math.round(st.healPerSec * miniMult),
          attackRate: st.attackRate,
          range: st.base.range,
          minRange: st.base.minRange || 0,
          speed: st.speed * (isMiniClone ? 1.18 : 1),

          isAir: st.base.isAir,
          hitsAir: st.base.hitsAir,
          hitsGround: st.base.hitsGround,
          isMelee: st.base.isMelee,
          isSupport: Boolean(st.base.isSupport),
          isSuicide: Boolean(st.base.isSuicide),
          armored: Boolean(st.base.armored),
          frontalShield: st.base.frontalShield || 0,
          aggroRange: st.base.aggroRange,

          // Support Gem flags
          gems: st.gems,
          splitsOnDeath: isMiniClone ? false : st.splitsOnDeath,
          hasChain: st.hasChain,
          hasVolatile: st.hasVolatile,
          hasAegis: st.hasAegis,
          hasVampiric: st.hasVampiric,
          hasOverclock: st.hasOverclock,
          hasSiege: st.hasSiege,
          hasFrost: st.hasFrost,

          // Timers & state
          atkCd: 0.25,
          aimTimer: 0,
          aimTargetId: null,
          blinkCd: 0.4,
          slamCd: st.base.slamCooldown ? st.base.slamCooldown * 0.5 : 0,
          chillTimer: 0,
          overclockTimer: 0,
          bridgeBuffTimer: 0,
          recoil: 0,
          shieldFlash: 0,
          hitFlash: 0,
          animSeed: Math.random() * 10,
          healTargetId: null,
          dead: false
        };
        b.units.push(unit);
        // Spawn teleport ring effect
        b.effects.push({
          type: 'ring',
          x: sx,
          y: sy,
          r: unit.radius * 0.6,
          maxR: unit.radius * 2.5,
          color: team === 'player' ? '#38e8ff' : '#ff5768',
          life: 0.38,
          maxLife: 0.38
        });
      });

      if (team === 'player' && !isMiniClone) {
        b.player.unitsDeployed += count;
      }
    }

    // ---------- MAIN SIMULATION UPDATE ----------
    updateBattle(dt) {
      const b = this.battle;
      if (!b) return;

      b.shake = Math.max(0, b.shake - dt * 24);

      if (b.ended) {
        b.endDelay -= dt;
        this.updateVfxOnly(dt);
        if (b.endDelay <= 0 && this.screen === 'battle') {
          this.showResultModal();
        }
        return;
      }

      b.time += dt;

      // Mana Frenzy at 2:00 (120s)
      if (!b.frenzy && b.time >= 120) {
        b.frenzy = true;
        AUDIO.playWarHorn();
        this.spawnFloater(600, 260, 'MANA FRENZY! 2x REGEN', '#fbbf24', 24);
      }

      // Mana regeneration
      const frenzyMult = b.frenzy ? 2.0 : 1.0;
      const pRegen = b.player.baseRegen * (b.player.perks >= 1 ? 1.15 : 1.0) * frenzyMult;
      const rRegen = b.rival.baseRegen * (b.rival.perks >= 1 ? 1.15 : 1.0) * frenzyMult;
      b.player.mana = Math.min(b.player.maxMana, b.player.mana + pRegen * dt);
      b.rival.mana = Math.min(b.rival.maxMana, b.rival.mana + rRegen * dt);

      // Passive Commander Power charge
      const chargeRate = (b.player.perks >= 3 ? 1.35 : 1.0) * 1.7;
      b.player.vortexCharge = Math.min(100, b.player.vortexCharge + chargeRate * dt);
      b.player.overclockCharge = Math.min(100, b.player.overclockCharge + chargeRate * dt);

      // Update Bridges & XP Orbs
      this.updateBridges(dt);
      this.updateXpOrbs(dt);

      // Update Active Spell Zones (Vortex & Overclock Dome)
      this.updateZones(dt);

      // Update Rival AI Commander
      this.updateRivalAI(dt);

      // Update Master Towers
      this.updateTower('player', dt);
      this.updateTower('rival', dt);

      // Update Units
      this.updateUnits(dt);

      // Update Projectiles
      this.updateProjectiles(dt);

      // Update Visual Effects
      this.updateVfxOnly(dt);

      // Remove dead units
      b.units = b.units.filter(function (u) { return !u.dead; });

      // Check Victory / Defeat
      if (b.rival.towerHp <= 0) {
        this.triggerBattleEnd('player');
      } else if (b.player.towerHp <= 0) {
        this.triggerBattleEnd('rival');
      }
    }

    updateBridges(dt) {
      const b = this.battle;
      let playerHeldCount = 0;

      b.bridges.forEach(function (br) {
        br.pulse += dt * 3;
        let pUnits = 0;
        let rUnits = 0;
        for (let i = 0; i < b.units.length; i++) {
          const u = b.units[i];
          if (u.dead || u.isAir) continue; // Ground units claim bridges
          if (Math.abs(u.x - br.x) <= br.w * 0.5 && Math.abs(u.y - br.y) <= br.h * 0.5) {
            if (u.team === 'player') pUnits++;
            else rUnits++;
          }
        }
        if (pUnits > 0 && rUnits === 0) {
          const speed = 0.34 + Math.min(pUnits, 4) * 0.08;
          br.control = Math.min(1, br.control + speed * dt);
        } else if (rUnits > 0 && pUnits === 0) {
          const speed = 0.34 + Math.min(rUnits, 4) * 0.08;
          br.control = Math.max(-1, br.control - speed * dt);
        }

        const prevOwner = br.owner;
        if (br.control >= 1) br.owner = 'player';
        else if (br.control <= -1) br.owner = 'rival';
        else if (Math.abs(br.control) < 0.05) br.owner = 'neutral';

        if (br.owner !== prevOwner && br.owner !== 'neutral') {
          AUDIO.playBridgeCapture(br.owner === 'player');
          this.spawnFloater(
            br.x,
            br.y - 38,
            br.label + ' BRIDGE CAPTURED!',
            br.owner === 'player' ? '#38e8ff' : '#ff5768',
            14
          );
          b.effects.push({
            type: 'ring',
            x: br.x,
            y: br.y,
            r: 22,
            maxR: 92,
            color: br.owner === 'player' ? '#38e8ff' : '#ff5768',
            life: 0.55,
            maxLife: 0.55
          });
        }

        if (br.owner === 'player') playerHeldCount++;

        // Fire glowing XP energy orb back to controlling Citadel
        if (br.owner !== 'neutral') {
          br.xpTimer -= dt;
          if (br.xpTimer <= 0) {
            br.xpTimer = 1.15;
            const tPos = TOWER_POS[br.owner];
            b.xpOrbs.push({
              team: br.owner,
              x: br.x,
              y: br.y,
              sx: br.x,
              sy: br.y,
              tx: tPos.x,
              ty: tPos.y,
              t: 0,
              arcY: br.id === 'north' ? -55 : 55
            });
          }
        }
      }.bind(this));

      if (playerHeldCount > 0) {
        b.player.bridgeHoldSec += dt * (playerHeldCount === 2 ? 1.5 : 1);
      }
    }

    updateXpOrbs(dt) {
      const b = this.battle;
      for (let i = b.xpOrbs.length - 1; i >= 0; i--) {
        const orb = b.xpOrbs[i];
        orb.t += dt * 1.15;
        const u = Math.min(1, orb.t);
        const mx = (orb.sx + orb.tx) * 0.5;
        const my = (orb.sy + orb.ty) * 0.5 + orb.arcY;
        const inv = 1 - u;
        orb.x = inv * inv * orb.sx + 2 * inv * u * mx + u * u * orb.tx;
        orb.y = inv * inv * orb.sy + 2 * inv * u * my + u * u * orb.ty;

        if (Math.random() < 0.45) {
          b.particles.push({
            x: orb.x,
            y: orb.y,
            vx: (Math.random() - 0.5) * 18,
            vy: (Math.random() - 0.5) * 18,
            r: 2.2,
            color: orb.team === 'player' ? '#38e8ff' : '#ff6b35',
            life: 0.25,
            maxLife: 0.25
          });
        }

        if (u >= 1) {
          this.grantMasterXp(orb.team, 10);
          b.xpOrbs.splice(i, 1);
        }
      }
    }

    grantMasterXp(team, amount) {
      const b = this.battle;
      const side = team === 'player' ? b.player : b.rival;
      side.xp += amount;
      const newLevel = 1 + Math.floor(side.xp / 85);
      if (newLevel > side.level) {
        side.level = newLevel;
      }

      if (team === 'player') {
        const boost = side.perks >= 3 ? 1.35 : 1.0;
        side.vortexCharge = Math.min(100, side.vortexCharge + 2.4 * boost);
        side.overclockCharge = Math.min(100, side.overclockCharge + 2.4 * boost);
      }

      // Check Perk Tier unlocks
      DATA.PERKS.forEach(function (p) {
        if (side.perks < p.tier && side.xp >= p.xpNeeded) {
          side.perks = p.tier;
          if (team === 'player') {
            AUDIO.playPerkUnlock();
            this.renderPerkSlots();
            this.spawnFloater(TOWER_POS.player.x + 80, TOWER_POS.player.y - 70, 'PERK TIER ' + p.tier + ': ' + p.name.toUpperCase(), '#fbbf24', 16);
          }
        }
      }.bind(this));
    }

    updateZones(dt) {
      const b = this.battle;
      for (let i = b.zones.length - 1; i >= 0; i--) {
        const z = b.zones[i];
        z.life -= dt;
        if (z.life <= 0) {
          b.zones.splice(i, 1);
          continue;
        }
        for (let j = 0; j < b.units.length; j++) {
          const u = b.units[j];
          if (u.dead) continue;
          const d = dist(u.x, u.y, z.x, z.y);
          if (d > z.radius) continue;

          if (z.type === 'vortex' && u.team !== z.team) {
            // Pull inward & slow + minor crushing DPS
            const dx = z.x - u.x;
            const dy = z.y - u.y;
            const len = Math.max(1, d);
            const pull = (u.armored ? 72 : 128) * dt;
            u.x += (dx / len) * pull;
            u.y += (dy / len) * pull;
            u.chillTimer = Math.max(u.chillTimer, 0.35);
            this.applyDamageToUnit(u, 14 * dt, null, { ignoreShieldBlock: true, isDot: true });
          } else if (z.type === 'overclock' && u.team === z.team) {
            u.overclockTimer = Math.max(u.overclockTimer, 0.4);
            u.tempBarrier = Math.min(90, u.tempBarrier + 45 * dt);
          }
        }
      }
    }

    updateRivalAI(dt) {
      const b = this.battle;
      const ai = b.rival;
      ai.aiThinkTimer -= dt;
      if (ai.aiThinkTimer > 0) return;
      ai.aiThinkTimer = 0.85 + Math.random() * 0.65;

      // Pick best affordable card based on battlefield telemetry
      let playerAir = 0;
      let playerSwarm = 0;
      let northThreat = 0;
      let southThreat = 0;
      b.units.forEach(function (u) {
        if (u.team !== 'player' || u.dead) return;
        if (u.isAir) playerAir++;
        if (u.unitId === 'scorplings' || u.unitId === 'banelings') playerSwarm++;
        if (u.y < ARENA_H * 0.5) northThreat += u.x > 460 ? 2 : 1;
        else southThreat += u.x > 460 ? 2 : 1;
      });

      let bestSlot = -1;
      let bestScore = -999;

      for (let i = 0; i < ai.hand.length; i++) {
        const uid = ai.hand[i];
        const u = DATA.UNIT_MAP[uid];
        if (!u || ai.mana < u.cost) continue;

        let score = 10 + Math.random() * 6;
        if (playerAir >= 2 && u.hitsAir) score += 18;
        if (playerSwarm >= 3 && (u.splashRadius || u.chainTargets)) score += 16;
        if (ai.mana >= 8.5) score += u.cost * 2.5;
        if (b.commander.aiStyle === 'swarm' && u.cost <= 3) score += 7;
        if (b.commander.aiStyle === 'siege' && u.armored) score += 8;
        if (b.commander.aiStyle === 'air' && u.isAir) score += 9;
        if (b.commander.aiStyle === 'flank' && u.blinkBehind) score += 10;

        // Avoid waiting forever on 7-mana colossus when under attack
        if (score > bestScore) {
          bestScore = score;
          bestSlot = i;
        }
      }

      if (bestSlot === -1) return;

      // Decide whether to hold mana slightly for a bigger play unless capping
      const chosenId = ai.hand[bestSlot];
      const chosen = DATA.UNIT_MAP[chosenId];
      if (ai.mana < 7.5 && Math.random() < 0.28 && northThreat + southThreat < 3) {
        return;
      }

      // Choose lane: defend threatened lane or contest player-held bridge
      let targetLane = northThreat > southThreat ? 'north' : southThreat > northThreat ? 'south' : (Math.random() < 0.5 ? 'north' : 'south');
      if (b.bridges[0].owner === 'player' && b.bridges[1].owner !== 'player' && Math.random() < 0.65) {
        targetLane = 'north';
      } else if (b.bridges[1].owner === 'player' && b.bridges[0].owner !== 'player' && Math.random() < 0.65) {
        targetLane = 'south';
      }

      const deployX = chosen.range > 180
        ? 860 + Math.random() * 110
        : 710 + Math.random() * 140;
      const baseLaneY = targetLane === 'north' ? 185 : 495;
      const deployY = clamp(baseLaneY + (Math.random() - 0.5) * 95, 70, ARENA_H - 70);

      ai.mana -= chosen.cost;
      const enemyGems = (b.commander.enemyGems && b.commander.enemyGems[chosenId]) || [];
      this.deployUnitSquad('rival', chosenId, deployX, deployY, enemyGems);

      ai.queue.push(chosenId);
      ai.hand[bestSlot] = ai.queue.shift();
    }

    updateTower(team, dt) {
      const b = this.battle;
      const side = team === 'player' ? b.player : b.rival;
      const pos = TOWER_POS[team];
      side.towerCd -= dt;

      // Find nearest enemy unit within 255px
      let target = null;
      let bestD = 265;
      for (let i = 0; i < b.units.length; i++) {
        const u = b.units[i];
        if (u.dead || u.team === team) continue;
        const d = dist(pos.x, pos.y, u.x, u.y);
        if (d < bestD) {
          bestD = d;
          target = u;
        }
      }

      if (target) {
        side.towerAngle = Math.atan2(target.y - pos.y, target.x - pos.x);
        if (side.towerCd <= 0) {
          const rofMult = side.perks >= 1 ? 1.2 : 1.0;
          side.towerCd = 0.85 / rofMult;
          b.projectiles.push({
            kind: 'tower_bolt',
            team: team,
            sourceUnitId: null,
            x: pos.x + Math.cos(side.towerAngle) * 32,
            y: pos.y + Math.sin(side.towerAngle) * 32,
            target: target,
            tx: target.x,
            ty: target.y,
            speed: 520,
            damage: 42,
            color: team === 'player' ? '#38e8ff' : '#ff5768'
          });
          AUDIO.playPulseShot();
        }
      }
    }

    updateUnits(dt) {
      const b = this.battle;
      const units = b.units;

      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.dead) continue;

        u.atkCd = Math.max(0, u.atkCd - dt);
        u.blinkCd = Math.max(0, u.blinkCd - dt);
        u.slamCd = Math.max(0, u.slamCd - dt);
        u.chillTimer = Math.max(0, u.chillTimer - dt);
        u.overclockTimer = Math.max(0, u.overclockTimer - dt);
        u.bridgeBuffTimer = Math.max(0, u.bridgeBuffTimer - dt);
        u.recoil = Math.max(0, u.recoil - dt * 5);
        u.shieldFlash = Math.max(0, u.shieldFlash - dt * 3.5);
        u.hitFlash = Math.max(0, u.hitFlash - dt * 5);

        // Energy shield regen (Aegis Capacitor gem)
        if (u.maxShield > 0) {
          u.shieldDelay = Math.max(0, u.shieldDelay - dt);
          if (u.shieldDelay <= 0 && u.shield < u.maxShield) {
            u.shield = Math.min(u.maxShield, u.shield + u.maxShield * 0.2 * dt);
          }
        }
        // Decay temporary barrier slowly
        if (u.tempBarrier > 0 && u.overclockTimer <= 0 && u.bridgeBuffTimer <= 0) {
          u.tempBarrier = Math.max(0, u.tempBarrier - 12 * dt);
        }

        // Tier 2 Perk: Bridgewright Surge when crossing friendly bridge
        const side = u.team === 'player' ? b.player : b.rival;
        if (side.perks >= 2) {
          for (let bi = 0; bi < b.bridges.length; bi++) {
            const br = b.bridges[bi];
            if (br.owner === u.team && Math.abs(u.x - br.x) < br.w * 0.55 && Math.abs(u.y - br.y) < br.h * 0.55) {
              u.bridgeBuffTimer = 2.0;
              u.tempBarrier = Math.max(u.tempBarrier, 65);
            }
          }
        }

        const speedMult = (u.chillTimer > 0 ? 0.65 : 1.0) * (u.overclockTimer > 0 ? 1.25 : 1.0) * (u.bridgeBuffTimer > 0 ? 1.22 : 1.0);
        const atkSpeedMult = (u.chillTimer > 0 ? 0.65 : 1.0) * (u.overclockTimer > 0 ? 1.55 : 1.0);

        // REPAIR DRONE AI
        if (u.isSupport) {
          this.updateRepairDrone(u, dt, speedMult, atkSpeedMult);
          continue;
        }

        // Find best combat target (enemy unit or enemy Citadel)
        const enemyTeam = u.team === 'player' ? 'rival' : 'player';
        const enemyTower = TOWER_POS[enemyTeam];
        let target = this.findBestTarget(u);
        let targetingTower = false;
        let targetDist = Infinity;

        if (target) {
          targetDist = dist(u.x, u.y, target.x, target.y) - target.radius - u.radius;
        }
        const towerDist = dist(u.x, u.y, enemyTower.x, enemyTower.y) - enemyTower.r - u.radius;
        if (!target || towerDist < Math.min(targetDist, u.range + 15)) {
          if (towerDist <= u.aggroRange + 40 || !target) {
            target = null;
            targetingTower = true;
            targetDist = towerDist;
          }
        }

        // CHRONO ASSASSIN BLINK-BEHIND
        if (DATA.UNIT_MAP[u.unitId].blinkBehind && u.blinkCd <= 0 && target && !targetingTower) {
          // Prefer blinking onto backline artillery/support within blink range
          const backliner = this.findAssassinBlinkTarget(u);
          const blinkTarget = backliner || (targetDist > 55 && targetDist <= 215 ? target : null);
          if (blinkTarget) {
            const behindDir = u.team === 'player' ? 1 : -1;
            const bx = clamp(blinkTarget.x + behindDir * (blinkTarget.radius + 18), 65, ARENA_W - 65);
            const by = clamp(blinkTarget.y + (Math.random() - 0.5) * 18, 48, ARENA_H - 48);
            // Don't blink into the chasm
            if (bx < CHASM_X1 - 8 || bx > CHASM_X2 + 8 || Math.abs(by - 185) < 46 || Math.abs(by - 495) < 46) {
              // Violet afterimages along blink path
              for (let k = 0; k < 4; k++) {
                const frac = k / 4;
                b.effects.push({
                  type: 'blink_ghost',
                  team: u.team,
                  x: u.x + (bx - u.x) * frac,
                  y: u.y + (by - u.y) * frac,
                  angle: Math.atan2(by - u.y, bx - u.x),
                  life: 0.32 + frac * 0.08,
                  maxLife: 0.4
                });
              }
              u.x = bx;
              u.y = by;
              u.blinkCd = DATA.UNIT_MAP[u.unitId].blinkCooldown;
              u.atkCd = 0.1;
              AUDIO.playBlink();
              target = blinkTarget;
              targetDist = dist(u.x, u.y, target.x, target.y) - target.radius - u.radius;
            }
          }
        }

        // IRON COLOSSUS GROUND SLAM
        if (u.unitId === 'colossus' && u.slamCd <= 0) {
          let nearbyGround = 0;
          const slamR = DATA.UNIT_MAP.colossus.slamRadius;
          for (let j = 0; j < units.length; j++) {
            const o = units[j];
            if (!o.dead && o.team !== u.team && !o.isAir && dist(u.x, u.y, o.x, o.y) <= slamR) {
              nearbyGround++;
            }
          }
          if (nearbyGround > 0 || (targetingTower && targetDist <= slamR)) {
            u.slamCd = DATA.UNIT_MAP.colossus.slamCooldown / atkSpeedMult;
            AUDIO.playColossusStomp();
            b.shake = Math.max(b.shake, 6);
            b.effects.push({
              type: 'ring',
              x: u.x,
              y: u.y,
              r: 18,
              maxR: slamR,
              color: '#fbbf24',
              life: 0.42,
              maxLife: 0.42
            });
            const slamDmg = Math.round(DATA.UNIT_MAP.colossus.slamDamage * (u.isMini ? 0.5 : 1));
            for (let j = 0; j < units.length; j++) {
              const o = units[j];
              if (!o.dead && o.team !== u.team && !o.isAir && dist(u.x, u.y, o.x, o.y) <= slamR + o.radius) {
                this.applyDamageToUnit(o, slamDmg, u, { ignoreShieldBlock: true });
              }
            }
            if (towerDist <= slamR) {
              this.applyDamageToTower(enemyTeam, slamDmg, u);
            }
          }
        }

        // ATTACK OR MOVE
        const inRange = targetDist <= u.range && targetDist >= u.minRange - 35;
        if (inRange) {
          const tx = targetingTower ? enemyTower.x : target.x;
          const ty = targetingTower ? enemyTower.y : target.y;
          u.angle = Math.atan2(ty - u.y, tx - u.x);

          // Rail-Sniper visible laser aim lock
          if (u.unitId === 'snipers') {
            if (u.atkCd <= 0.45 && u.atkCd > 0) {
              u.aimTimer = 0.45 - u.atkCd;
              u.aimTargetPos = { x: tx, y: ty };
            } else {
              u.aimTargetPos = null;
            }
          }

          if (u.atkCd <= 0) {
            u.atkCd = (1 / u.attackRate) / atkSpeedMult;
            u.recoil = 1;
            u.aimTargetPos = null;
            this.performUnitAttack(u, target, targetingTower, enemyTeam);
          }
        } else {
          u.aimTargetPos = null;
          // Move toward target if within aggro, otherwise follow lane through bridge to enemy Citadel
          let destX, destY;
          if (target && !targetingTower && targetDist <= u.aggroRange) {
            destX = target.x;
            destY = target.y;
            // If ground unit needs to cross chasm to reach target, route via nearest bridge
            if (!u.isAir && ((u.x < CHASM_X1 && destX > CHASM_X1) || (u.x > CHASM_X2 && destX < CHASM_X2))) {
              const br = u.y < ARENA_H * 0.5 ? b.bridges[0] : b.bridges[1];
              destX = br.x;
              destY = br.y;
            }
          } else {
            const waypoint = this.getLaneWaypoint(u);
            destX = waypoint.x;
            destY = waypoint.y;
          }

          const dx = destX - u.x;
          const dy = destY - u.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          u.angle = Math.atan2(dy, dx);
          const step = u.speed * speedMult * dt;
          u.x += (dx / d) * step;
          u.y += (dy / d) * step;
        }
      }

      // Soft separation between units + strict chasm wall enforcement for ground units
      this.resolveCollisionsAndBounds();
    }

    updateRepairDrone(u, dt, speedMult, atkSpeedMult) {
      const b = this.battle;
      // Find lowest HP% injured ally (preferring nearby)
      let healTarget = null;
      let bestScore = -999;
      let followAlly = null;
      let bestAdvance = -999;

      for (let i = 0; i < b.units.length; i++) {
        const ally = b.units[i];
        if (ally.dead || ally.team !== u.team || ally.eid === u.eid || ally.isSupport) continue;
        const d = dist(u.x, u.y, ally.x, ally.y);
        const advance = u.team === 'player' ? ally.x : (ARENA_W - ally.x);
        if (advance > bestAdvance) {
          bestAdvance = advance;
          followAlly = ally;
        }
        if (ally.hp < ally.maxHp && d <= u.aggroRange + 70) {
          const missingRatio = 1 - ally.hp / ally.maxHp;
          const score = missingRatio * 100 - d * 0.16;
          if (score > bestScore) {
            bestScore = score;
            healTarget = ally;
          }
        }
      }

      if (healTarget && dist(u.x, u.y, healTarget.x, healTarget.y) <= u.range) {
        u.healTargetId = healTarget.eid;
        u.angle = Math.atan2(healTarget.y - u.y, healTarget.x - u.x);
        const healAmt = u.healPerSec * atkSpeedMult * dt;
        healTarget.hp = Math.min(healTarget.maxHp, healTarget.hp + healAmt);

        // Chain Arc Gem on Repair Drone bounces heal to a 2nd injured ally!
        let bounceAlly = null;
        if (u.hasChain) {
          let bestD = 135;
          for (let j = 0; j < b.units.length; j++) {
            const a2 = b.units[j];
            if (a2.dead || a2.team !== u.team || a2.eid === healTarget.eid || a2.eid === u.eid) continue;
            if (a2.hp < a2.maxHp) {
              const d2 = dist(healTarget.x, healTarget.y, a2.x, a2.y);
              if (d2 < bestD) {
                bestD = d2;
                bounceAlly = a2;
              }
            }
          }
          if (bounceAlly) {
            bounceAlly.hp = Math.min(bounceAlly.maxHp, bounceAlly.hp + healAmt * 0.65);
          }
        }
        u.healBounceTarget = bounceAlly;
      } else {
        u.healTargetId = null;
        u.healBounceTarget = null;
        let destX, destY;
        if (healTarget) {
          destX = healTarget.x;
          destY = healTarget.y;
        } else if (followAlly) {
          destX = followAlly.x + (u.team === 'player' ? -68 : 68);
          destY = followAlly.y;
        } else {
          const wp = this.getLaneWaypoint(u);
          destX = wp.x;
          destY = wp.y;
        }
        const dx = destX - u.x;
        const dy = destY - u.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 14) {
          u.angle = Math.atan2(dy, dx);
          u.x += (dx / d) * u.speed * speedMult * dt;
          u.y += (dy / d) * u.speed * speedMult * dt;
        }
      }
    }

    findBestTarget(u) {
      const b = this.battle;
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < b.units.length; i++) {
        const o = b.units[i];
        if (o.dead || o.team === u.team) continue;
        if (o.isAir && !u.hitsAir) continue;
        if (!o.isAir && !u.hitsGround) continue;
        const d = dist(u.x, u.y, o.x, o.y) - o.radius - u.radius;
        if (d > u.aggroRange) continue;
        if (u.minRange && d < u.minRange - 35) continue;
        // Slight preference for closer targets in same vertical half
        const lanePenalty = Math.abs(o.y - u.y) > 220 ? 75 : 0;
        const score = d + lanePenalty;
        if (score < bestScore) {
          bestScore = score;
          best = o;
        }
      }
      return best;
    }

    findAssassinBlinkTarget(u) {
      const b = this.battle;
      let best = null;
      let bestScore = -999;
      for (let i = 0; i < b.units.length; i++) {
        const o = b.units[i];
        if (o.dead || o.team === u.team || o.isAir) continue;
        const d = dist(u.x, u.y, o.x, o.y);
        if (d > 220 || d < 45) continue;
        const isBackline = o.unitId === 'mortar' || o.unitId === 'snipers' || o.unitId === 'strider';
        if (!isBackline) continue;
        const score = (o.unitId === 'mortar' ? 120 : 90) - d * 0.2;
        if (score > bestScore) {
          bestScore = score;
          best = o;
        }
      }
      return best;
    }

    getLaneWaypoint(u) {
      const b = this.battle;
      const enemyTower = TOWER_POS[u.team === 'player' ? 'rival' : 'player'];
      if (u.isAir) {
        return { x: enemyTower.x, y: enemyTower.y };
      }
      const br = u.lane === 'north' ? b.bridges[0] : b.bridges[1];
      if (u.team === 'player') {
        if (u.x < CHASM_X1 - 24) return { x: CHASM_X1 - 8, y: br.y };
        if (u.x < CHASM_X2 + 24) return { x: CHASM_X2 + 34, y: br.y };
        return { x: enemyTower.x, y: enemyTower.y };
      } else {
        if (u.x > CHASM_X2 + 24) return { x: CHASM_X2 + 8, y: br.y };
        if (u.x > CHASM_X1 - 24) return { x: CHASM_X1 - 34, y: br.y };
        return { x: enemyTower.x, y: enemyTower.y };
      }
    }

    performUnitAttack(u, target, targetingTower, enemyTeam) {
      const b = this.battle;
      const enemyTower = TOWER_POS[enemyTeam];
      const tx = targetingTower ? enemyTower.x : target.x;
      const ty = targetingTower ? enemyTower.y : target.y;

      // 1. VOLATILE BANELING SUICIDE DETONATION
      if (u.isSuicide) {
        this.detonateBaneling(u);
        return;
      }

      // 2. RAIL-SNIPER PIERCING RAIL BEAM
      if (u.unitId === 'snipers') {
        AUDIO.playLaserSnap();
        const ang = Math.atan2(ty - u.y, tx - u.x);
        const beamLen = dist(u.x, u.y, tx, ty) + 125;
        const ex = u.x + Math.cos(ang) * beamLen;
        const ey = u.y + Math.sin(ang) * beamLen;
        b.beams.push({
          x1: u.x + Math.cos(ang) * 16,
          y1: u.y + Math.sin(ang) * 16,
          x2: ex,
          y2: ey,
          color: u.team === 'player' ? '#67e8f9' : '#ff6b7a',
          width: 4.5,
          life: 0.24,
          maxLife: 0.24
        });
        // Hit all enemy units along the railgun line
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        let firstHit = null;
        for (let i = 0; i < b.units.length; i++) {
          const o = b.units[i];
          if (o.dead || o.team === u.team) continue;
          const rx = o.x - u.x;
          const ry = o.y - u.y;
          const proj = rx * dx + ry * dy;
          if (proj < 0 || proj > beamLen) continue;
          const perp = Math.abs(rx * -dy + ry * dx);
          if (perp <= o.radius + 9) {
            this.applyDamageToUnit(o, u.damage, u, { fromX: u.x, fromY: u.y, isRanged: true });
            if (!firstHit) firstHit = o;
          }
        }
        // Check tower hit along beam
        const trx = enemyTower.x - u.x;
        const tryy = enemyTower.y - u.y;
        const tProj = trx * dx + tryy * dy;
        const tPerp = Math.abs(trx * -dy + tryy * dx);
        if (tProj > 0 && tProj <= beamLen + enemyTower.r && tPerp <= enemyTower.r) {
          this.applyDamageToTower(enemyTeam, u.damage, u);
        }
        if (u.hasChain && firstHit) {
          this.triggerChainArc(u, firstHit, u.damage * 0.45, 2);
        }
        return;
      }

      // 3. PLASMA MORTAR ARCING SHELL
      if (u.unitId === 'mortar') {
        AUDIO.playMortarLob();
        b.projectiles.push({
          kind: 'mortar',
          team: u.team,
          source: u,
          sx: u.x,
          sy: u.y,
          x: u.x,
          y: u.y,
          tx: tx,
          ty: ty,
          t: 0,
          duration: clamp(dist(u.x, u.y, tx, ty) / 310, 0.55, 1.15),
          damage: u.damage,
          splash: DATA.UNIT_MAP.mortar.splashRadius,
          color: u.team === 'player' ? '#38e8ff' : '#ff9f43'
        });
        return;
      }

      // 4. ARC STRIDER CHAIN LIGHTNING
      if (u.unitId === 'strider') {
        AUDIO.playLightning();
        const extraChains = u.hasChain ? 2 : 0;
        const maxJumps = DATA.UNIT_MAP.strider.chainTargets + extraChains;
        if (targetingTower) {
          b.lightnings.push({ x1: u.x, y1: u.y, x2: enemyTower.x, y2: enemyTower.y, color: '#7dd3fc', life: 0.22, maxLife: 0.22 });
          this.applyDamageToTower(enemyTeam, u.damage, u);
        } else if (target) {
          b.lightnings.push({ x1: u.x, y1: u.y, x2: target.x, y2: target.y, color: '#7dd3fc', life: 0.22, maxLife: 0.22 });
          this.applyDamageToUnit(target, u.damage, u, { fromX: u.x, fromY: u.y, isRanged: true });
          this.triggerChainArc(u, target, u.damage * 0.72, maxJumps - 1);
        }
        return;
      }

      // 5. MELEE UNITS (Scorplings, Vanguard, Assassin)
      if (u.isMelee) {
        if (targetingTower) {
          this.applyDamageToTower(enemyTeam, u.damage, u);
        } else if (target) {
          this.applyDamageToUnit(target, u.damage, u, { fromX: u.x, fromY: u.y, isRanged: false });
          if (u.hasChain) {
            this.triggerChainArc(u, target, u.damage * 0.45, 2);
          }
        }
        // Small slash spark
        b.effects.push({
          type: 'slash',
          x: (u.x + tx) * 0.5,
          y: (u.y + ty) * 0.5,
          angle: u.angle,
          color: u.unitId === 'assassin' ? '#e879f9' : (u.team === 'player' ? '#67e8f9' : '#ff7b89'),
          life: 0.16,
          maxLife: 0.16
        });
        return;
      }

      // 6. STANDARD RANGED PROJECTILES (Sky-Valkyries, Iron Colossus Gatling)
      AUDIO.playPulseShot();
      b.projectiles.push({
        kind: u.unitId === 'colossus' ? 'gatling' : 'pulse',
        team: u.team,
        source: u,
        x: u.x + Math.cos(u.angle) * (u.radius + 4),
        y: u.y + Math.sin(u.angle) * (u.radius + 4),
        target: targetingTower ? null : target,
        targetTowerTeam: targetingTower ? enemyTeam : null,
        tx: tx,
        ty: ty,
        speed: u.unitId === 'colossus' ? 560 : 490,
        damage: u.damage,
        color: u.unitId === 'colossus' ? '#fbbf24' : (u.team === 'player' ? '#67e8f9' : '#ff6b6b')
      });
    }

    detonateBaneling(u) {
      const b = this.battle;
      if (u.dead) return;
      u.dead = true;
      const splash = DATA.UNIT_MAP.banelings.splashRadius;
      AUDIO.playExplosion(true);
      b.shake = Math.max(b.shake, 7);

      b.scorchMarks.push({ x: u.x, y: u.y, r: splash * 0.62, color: '#a3ff3b', life: 8, maxLife: 8 });
      b.effects.push({ type: 'ring', x: u.x, y: u.y, r: 10, maxR: splash, color: '#a3ff3b', life: 0.36, maxLife: 0.36 });
      this.spawnBurstParticles(u.x, u.y, '#a3ff3b', 18, 150);

      const enemyTeam = u.team === 'player' ? 'rival' : 'player';
      for (let i = 0; i < b.units.length; i++) {
        const o = b.units[i];
        if (o.dead || o.team === u.team || o.isAir) continue;
        if (dist(u.x, u.y, o.x, o.y) <= splash + o.radius) {
          this.applyDamageToUnit(o, u.damage, u, { ignoreShieldBlock: true });
        }
      }
      const enemyTower = TOWER_POS[enemyTeam];
      if (dist(u.x, u.y, enemyTower.x, enemyTower.y) <= splash + enemyTower.r) {
        this.applyDamageToTower(enemyTeam, u.damage, u);
      }
      // If also socketed with Volatile Core, double boom!
      if (u.hasVolatile) {
        this.triggerVolatileCoreExplosion(u);
      }
    }

    triggerChainArc(sourceUnit, firstTarget, dmg, bounces) {
      const b = this.battle;
      const hitIds = {};
      if (firstTarget) hitIds[firstTarget.eid] = true;
      let curr = firstTarget;
      AUDIO.playLightning();

      for (let step = 0; step < bounces; step++) {
        if (!curr) break;
        let next = null;
        let bestD = 120;
        for (let i = 0; i < b.units.length; i++) {
          const o = b.units[i];
          if (o.dead || o.team === sourceUnit.team || hitIds[o.eid]) continue;
          const d = dist(curr.x, curr.y, o.x, o.y);
          if (d < bestD) {
            bestD = d;
            next = o;
          }
        }
        if (!next) break;
        hitIds[next.eid] = true;
        b.lightnings.push({
          x1: curr.x,
          y1: curr.y,
          x2: next.x,
          y2: next.y,
          color: '#38bdf8',
          life: 0.22,
          maxLife: 0.22
        });
        this.applyDamageToUnit(next, dmg, sourceUnit, { ignoreShieldBlock: true });
        curr = next;
      }
    }

    triggerVolatileCoreExplosion(deadUnit) {
      const b = this.battle;
      const r = 88;
      const dmg = Math.round(75 + deadUnit.maxHp * 0.22);
      AUDIO.playExplosion(true);
      b.shake = Math.max(b.shake, 6);
      b.effects.push({ type: 'ring', x: deadUnit.x, y: deadUnit.y, r: 12, maxR: r, color: '#c084fc', life: 0.42, maxLife: 0.42 });
      this.spawnBurstParticles(deadUnit.x, deadUnit.y, '#c084fc', 16, 155);

      const enemyTeam = deadUnit.team === 'player' ? 'rival' : 'player';
      for (let i = 0; i < b.units.length; i++) {
        const o = b.units[i];
        if (o.dead || o.team === deadUnit.team) continue;
        if (dist(deadUnit.x, deadUnit.y, o.x, o.y) <= r + o.radius) {
          this.applyDamageToUnit(o, dmg, deadUnit, { ignoreShieldBlock: true });
        }
      }
      const et = TOWER_POS[enemyTeam];
      if (dist(deadUnit.x, deadUnit.y, et.x, et.y) <= r + et.r) {
        this.applyDamageToTower(enemyTeam, dmg, deadUnit);
      }
    }

    applyDamageToUnit(target, rawDmg, attacker, opts) {
      const b = this.battle;
      if (!target || target.dead) return;
      const o = opts || {};
      let dmg = rawDmg;

      // Siege Breaker gem bonus vs Armored or Energy Shields
      if (attacker && attacker.hasSiege && (target.armored || target.shield > 0 || target.frontalShield > 0)) {
        dmg *= 1.6;
        if (!o.isDot && Math.random() < 0.35) {
          this.spawnBurstParticles(target.x, target.y, '#fb923c', 4, 70);
        }
      }

      // Aegis Vanguard frontal shield damage reduction against ranged attacks
      if (target.frontalShield > 0 && o.isRanged && !o.ignoreShieldBlock && typeof o.fromX === 'number') {
        const toAttackerX = o.fromX - target.x;
        const toAttackerY = o.fromY - target.y;
        const len = Math.sqrt(toAttackerX * toAttackerX + toAttackerY * toAttackerY) || 1;
        const dot = (toAttackerX / len) * Math.cos(target.angle) + (toAttackerY / len) * Math.sin(target.angle);
        if (dot > 0.2) {
          dmg *= 1 - target.frontalShield;
          target.shieldFlash = 1;
          AUDIO.playShieldClang();
        }
      }

      // Frost Payload gem chill
      if (attacker && attacker.hasFrost) {
        target.chillTimer = Math.max(target.chillTimer, 2.6);
        if (!o.isDot && Math.random() < 0.35) {
          this.spawnBurstParticles(target.x, target.y, '#93c5fd', 3, 55);
        }
      }

      // Absorb with tempBarrier, then Aegis shield, then HP
      let rem = dmg;
      if (target.tempBarrier > 0) {
        const ab = Math.min(target.tempBarrier, rem);
        target.tempBarrier -= ab;
        rem -= ab;
      }
      if (rem > 0 && target.shield > 0) {
        const ab = Math.min(target.shield, rem);
        target.shield -= ab;
        target.shieldDelay = 3.5;
        rem -= ab;
        target.shieldFlash = 1;
      }
      if (rem > 0) {
        target.hp -= rem;
        target.hitFlash = 1;
      }

      // Track player damage stats & MVP
      if (attacker && attacker.team === 'player') {
        b.player.damageDealt += dmg;
        b.player.unitDamageMap[attacker.unitId] = (b.player.unitDamageMap[attacker.unitId] || 0) + dmg;
        // Vampiric Siphon heal
        if (attacker.hasVampiric && !attacker.dead) {
          attacker.hp = Math.min(attacker.maxHp, attacker.hp + dmg * 0.25);
          if (!o.isDot && Math.random() < 0.35) {
            b.particles.push({
              x: attacker.x,
              y: attacker.y - 6,
              vx: (Math.random() - 0.5) * 20,
              vy: -30,
              r: 2.5,
              color: '#f43f5e',
              life: 0.35,
              maxLife: 0.35
            });
          }
        }
      } else if (attacker && attacker.hasVampiric && !attacker.dead) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + dmg * 0.25);
      }

      if (target.hp <= 0 && !target.dead) {
        this.killUnit(target);
      }
    }

    applyDamageToTower(towerTeam, rawDmg, attacker) {
      const b = this.battle;
      const side = towerTeam === 'player' ? b.player : b.rival;
      let dmg = rawDmg;
      if (attacker && attacker.hasSiege) {
        dmg *= 1.6;
      }
      side.towerHp = Math.max(0, side.towerHp - dmg);
      AUDIO.playTowerHit();
      const pos = TOWER_POS[towerTeam];
      this.spawnBurstParticles(pos.x, pos.y, towerTeam === 'player' ? '#38e8ff' : '#ff6b35', 5, 95);

      if (attacker && attacker.team === 'player') {
        b.player.damageDealt += dmg;
        b.player.unitDamageMap[attacker.unitId] = (b.player.unitDamageMap[attacker.unitId] || 0) + dmg;
        if (attacker.hasVampiric && !attacker.dead) {
          attacker.hp = Math.min(attacker.maxHp, attacker.hp + dmg * 0.25);
        }
      }
    }

    killUnit(u) {
      const b = this.battle;
      u.dead = true;
      this.spawnBurstParticles(u.x, u.y, u.team === 'player' ? '#38e8ff' : '#ff5768', 10, 110);

      // Award commander power charge to player on enemy kill
      if (u.team === 'rival') {
        const mult = b.player.perks >= 3 ? 1.35 : 1.0;
        const gain = (u.armored ? 3.5 : 1.5) * mult;
        b.player.vortexCharge = Math.min(100, b.player.vortexCharge + gain);
        b.player.overclockCharge = Math.min(100, b.player.overclockCharge + gain);
      }

      // Volatile Core Gem detonation
      if (u.hasVolatile) {
        this.triggerVolatileCoreExplosion(u);
      }

      // Mitosis Gem heavy unit split on death
      if (u.splitsOnDeath) {
        this.spawnFloater(u.x, u.y - 16, 'MITOSIS SPLIT!', '#34d399', 13);
        this.deployUnitSquad(u.team, u.unitId, u.x, u.y, u.gems, 1, true);
      }
    }

    updateProjectiles(dt) {
      const b = this.battle;
      for (let i = b.projectiles.length - 1; i >= 0; i--) {
        const p = b.projectiles[i];
        if (p.kind === 'mortar') {
          p.t += dt / p.duration;
          const u = Math.min(1, p.t);
          p.x = p.sx + (p.tx - p.sx) * u;
          p.y = p.sy + (p.ty - p.sy) * u;
          p.z = Math.sin(u * Math.PI) * 115;

          if (Math.random() < 0.65) {
            b.particles.push({
              x: p.x,
              y: p.y - p.z,
              vx: (Math.random() - 0.5) * 20,
              vy: (Math.random() - 0.5) * 20,
              r: 3.2,
              color: p.color,
              life: 0.25,
              maxLife: 0.25
            });
          }

          if (u >= 1) {
            AUDIO.playExplosion(true);
            b.shake = Math.max(b.shake, 6.5);
            b.scorchMarks.push({ x: p.tx, y: p.ty, r: p.splash * 0.65, color: '#ff9f43', life: 9, maxLife: 9 });
            b.effects.push({ type: 'ring', x: p.tx, y: p.ty, r: 10, maxR: p.splash, color: p.color, life: 0.4, maxLife: 0.4 });
            this.spawnBurstParticles(p.tx, p.ty, p.color, 18, 155);

            const enemyTeam = p.team === 'player' ? 'rival' : 'player';
            let firstHit = null;
            for (let j = 0; j < b.units.length; j++) {
              const o = b.units[j];
              if (o.dead || o.team === p.team || o.isAir) continue;
              if (dist(p.tx, p.ty, o.x, o.y) <= p.splash + o.radius) {
                this.applyDamageToUnit(o, p.damage, p.source, { ignoreShieldBlock: true });
                if (!firstHit) firstHit = o;
              }
            }
            const et = TOWER_POS[enemyTeam];
            if (dist(p.tx, p.ty, et.x, et.y) <= p.splash + et.r) {
              this.applyDamageToTower(enemyTeam, p.damage, p.source);
            }
            if (p.source && p.source.hasChain && firstHit) {
              this.triggerChainArc(p.source, firstHit, p.damage * 0.45, 2);
            }
            b.projectiles.splice(i, 1);
          }
        } else {
          // Homing direct bolt / pulse / gatling
          if (p.target && !p.target.dead) {
            p.tx = p.target.x;
            p.ty = p.target.y;
          }
          const dx = p.tx - p.x;
          const dy = p.ty - p.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          const step = p.speed * dt;
          if (d <= step + 8) {
            if (p.targetTowerTeam) {
              this.applyDamageToTower(p.targetTowerTeam, p.damage, p.source);
            } else if (p.target && !p.target.dead) {
              this.applyDamageToUnit(p.target, p.damage, p.source, { fromX: p.x, fromY: p.y, isRanged: true });
              if (p.source && p.source.hasChain) {
                this.triggerChainArc(p.source, p.target, p.damage * 0.45, 2);
              }
            }
            this.spawnBurstParticles(p.tx, p.ty, p.color, 4, 65);
            b.projectiles.splice(i, 1);
          } else {
            p.x += (dx / d) * step;
            p.y += (dy / d) * step;
          }
        }
      }
    }

    resolveCollisionsAndBounds() {
      const b = this.battle;
      const units = b.units;
      for (let i = 0; i < units.length; i++) {
        const a = units[i];
        if (a.dead) continue;
        for (let j = i + 1; j < units.length; j++) {
          const c = units[j];
          if (c.dead || a.isAir !== c.isAir) continue;
          const dx = c.x - a.x;
          const dy = c.y - a.y;
          const minD = a.radius + c.radius;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.001 && d2 < minD * minD) {
            const d = Math.sqrt(d2);
            const push = (minD - d) * 0.35;
            const nx = dx / d;
            const ny = dy / d;
            a.x -= nx * push;
            a.y -= ny * push;
            c.x += nx * push;
            c.y += ny * push;
          }
        }

        // Clamp arena bounds
        a.x = clamp(a.x, 38, ARENA_W - 38);
        a.y = clamp(a.y, 40, ARENA_H - 40);

        // Prevent ground units from falling into the central chasm
        if (!a.isAir && a.x > CHASM_X1 - a.radius && a.x < CHASM_X2 + a.radius) {
          const onNorth = Math.abs(a.y - 185) <= 46;
          const onSouth = Math.abs(a.y - 495) <= 46;
          if (!onNorth && !onSouth) {
            // Guide smoothly onto nearest bridge deck or keep on near shore
            const brY = a.y < ARENA_H * 0.5 ? 185 : 495;
            if (Math.abs(a.y - brY) < 70) {
              a.y = clamp(a.y, brY - 44, brY + 44);
            } else if (a.x < 600) {
              a.x = CHASM_X1 - a.radius;
            } else {
              a.x = CHASM_X2 + a.radius;
            }
          }
        }

        // Keep units from clipping inside tower solid cores
        ['player', 'rival'].forEach(function (sideKey) {
          const tp = TOWER_POS[sideKey];
          const dx = a.x - tp.x;
          const dy = a.y - tp.y;
          const minD = tp.r + a.radius;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > 0.01 && d < minD) {
            a.x = tp.x + (dx / d) * minD;
            a.y = tp.y + (dy / d) * minD;
          }
        });
      }
    }

    updateVfxOnly(dt) {
      const b = this.battle;
      if (!b) return;
      [b.beams, b.lightnings, b.effects, b.scorchMarks, b.particles, b.floaters].forEach(function (list) {
        for (let i = list.length - 1; i >= 0; i--) {
          const item = list[i];
          item.life -= dt;
          if (item.vx) item.x += item.vx * dt;
          if (item.vy) item.y += item.vy * dt;
          if (item.life <= 0) list.splice(i, 1);
        }
      });
    }

    spawnBurstParticles(x, y, color, count, speed) {
      const b = this.battle;
      if (!b) return;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (0.35 + Math.random() * 0.85) * speed;
        b.particles.push({
          x: x,
          y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          r: 1.8 + Math.random() * 2.8,
          color: color,
          life: 0.25 + Math.random() * 0.35,
          maxLife: 0.6
        });
      }
    }

    spawnFloater(x, y, text, color, size) {
      if (!this.battle) return;
      this.battle.floaters.push({
        x: x,
        y: y,
        vy: -28,
        text: text,
        color: color || '#fff',
        size: size || 13,
        life: 1.35,
        maxLife: 1.35
      });
    }

    triggerBattleEnd(winner) {
      const b = this.battle;
      if (b.ended) return;
      b.ended = true;
      b.winner = winner;
      b.endDelay = 1.55;
      b.shake = 18;
      this.cancelSelection();

      const deadTower = TOWER_POS[winner === 'player' ? 'rival' : 'player'];
      if (winner === 'player') AUDIO.playVictory();
      else AUDIO.playDefeat();

      // Dramatic multi-stage Citadel shatter bursts
      for (let k = 0; k < 3; k++) {
        const ox = (Math.random() - 0.5) * 40;
        const oy = (Math.random() - 0.5) * 40;
        b.effects.push({
          type: 'ring',
          x: deadTower.x + ox,
          y: deadTower.y + oy,
          r: 15,
          maxR: 130 + k * 42,
          color: k === 1 ? '#fff' : (winner === 'player' ? '#ff9f43' : '#38e8ff'),
          life: 0.7 + k * 0.22,
          maxLife: 0.7 + k * 0.22
        });
        this.spawnBurstParticles(deadTower.x + ox, deadTower.y + oy, k === 0 ? '#ffcf66' : '#ff4757', 26, 240);
      }
      this.spawnFloater(deadTower.x, deadTower.y - 60, 'CITADEL SHATTERED!', '#ffcf66', 22);
    }

    showResultModal() {
      const b = this.battle;
      this.screen = 'result';
      const isWin = b.winner === 'player';

      this.dom.resultBanner.textContent = isWin ? 'VICTORY — CITADEL SHATTERED' : 'DEFEAT — CITADEL FALLEN';
      this.dom.resultBanner.className = 'result-banner ' + (isWin ? 'victory' : 'defeat');
      this.dom.resultSub.textContent = isWin
        ? b.commander.name + ' Defeated'
        : 'Overwhelmed by ' + b.commander.name + ' — Adjust Your Counter-Deck & Gems!';

      // Compute Bridge Control %
      const bridgePct = Math.min(100, Math.round((b.player.bridgeHoldSec / Math.max(1, b.time)) * 100));
      this.dom.resultStatsGrid.innerHTML =
        '<div class="res-stat"><div class="val">' + formatTime(b.time) + '</div><div class="lbl">Duration</div></div>' +
        '<div class="res-stat"><div class="val">' + bridgePct + '%</div><div class="lbl">Bridge Control</div></div>' +
        '<div class="res-stat"><div class="val">' + Math.round(b.player.damageDealt).toLocaleString() + '</div><div class="lbl">Damage Dealt</div></div>' +
        '<div class="res-stat"><div class="val">' + b.player.unitsDeployed + '</div><div class="lbl">Units Deployed</div></div>';

      // MVP Unit Card
      let mvpId = this.save.deck[0];
      let mvpDmg = -1;
      Object.keys(b.player.unitDamageMap).forEach(function (uid) {
        if (b.player.unitDamageMap[uid] > mvpDmg) {
          mvpDmg = b.player.unitDamageMap[uid];
          mvpId = uid;
        }
      });
      const mvpUnit = DATA.UNIT_MAP[mvpId];
      const mvpGems = (this.save.sockets[mvpId] || []).map(function (gid) {
        return DATA.GEM_MAP[gid] ? DATA.GEM_MAP[gid].name : '';
      }).filter(Boolean);
      this.dom.resultMvpCard.innerHTML =
        '<strong>MATCH MVP:</strong> ' + mvpUnit.name + ' — <strong>' + Math.max(0, Math.round(mvpDmg)).toLocaleString() + ' Damage</strong>' +
        (mvpGems.length ? ' · Forged with <span style="color:#fbbf24">' + mvpGems.join(' + ') + '</span>' : '');

      // Progression & Gem Rewards
      if (isWin) {
        const rewardGems = [];
        for (let r = 0; r < 2; r++) {
          const g = DATA.GEMS[Math.floor(Math.random() * DATA.GEMS.length)];
          this.save.gemInventory[g.id] = (this.save.gemInventory[g.id] || 0) + 1;
          rewardGems.push(g);
        }
        let progText = '';
        if (this.mode === 'campaign') {
          if (b.commander.stage >= 5) {
            this.save.campaignCleared = true;
            progText = 'CRUCIBLE CAMPAIGN CONQUERED! Endless Escalation Unlocked!';
          } else if (this.save.stage <= b.commander.stage) {
            this.save.stage = b.commander.stage + 1;
            progText = 'Advanced to Crucible Stage ' + this.save.stage + ' / 5!';
          }
        } else {
          this.save.endlessWave = Math.max(this.save.endlessWave, b.commander.stage + 1);
          progText = 'Endless Escalation Wave ' + this.save.endlessWave + ' Unlocked!';
        }
        persistSave(this.save);

        this.dom.resultRewardsBox.innerHTML =
          '<strong>FORGE REWARDS:</strong> +1 <span style="color:' + rewardGems[0].color + '">' + rewardGems[0].name + '</span> &amp; +1 <span style="color:' + rewardGems[1].color + '">' + rewardGems[1].name + '</span><br/>' +
          '<span style="color:#38e8ff">' + progText + '</span>';
        this.dom.btnResultNext.classList.remove('hidden');
        this.dom.btnResultNext.textContent = (this.mode === 'campaign' && b.commander.stage === 5)
          ? 'ENTER ENDLESS ESCALATION ▸'
          : 'NEXT STAGE COUNTER-FORGE ▸';
      } else {
        this.dom.resultRewardsBox.innerHTML =
          '<strong>TELEMETRY SAVED:</strong> Return to the Counter-Forge to swap units or re-socket Support Gems against ' + b.commander.name.split(',')[0] + '.';
        this.dom.btnResultNext.classList.add('hidden');
      }

      this.dom.resultOverlay.classList.remove('hidden');
    }

    // ---------- LIVE HUD SYNC ----------
    syncBattleHud() {
      const b = this.battle;
      if (!b) return;

      // Tower HP bars
      const pPct = clamp((b.player.towerHp / b.player.towerMaxHp) * 100, 0, 100);
      const rPct = clamp((b.rival.towerHp / b.rival.towerMaxHp) * 100, 0, 100);
      this.dom.playerHpFill.style.width = pPct + '%';
      this.dom.playerHpText.textContent = Math.ceil(b.player.towerHp) + ' / ' + b.player.towerMaxHp;
      this.dom.rivalHpFill.style.width = rPct + '%';
      this.dom.rivalHpText.textContent = Math.ceil(b.rival.towerHp) + ' / ' + b.rival.towerMaxHp;

      // Master Levels & XP bar
      this.dom.playerLevelBadge.textContent = 'LVL ' + b.player.level;
      this.dom.rivalLevelBadge.textContent = 'LVL ' + b.rival.level;
      const nextPerk = DATA.PERKS[b.player.perks];
      const prevXp = b.player.perks > 0 ? DATA.PERKS[b.player.perks - 1].xpNeeded : 0;
      const xpPct = nextPerk
        ? clamp(((b.player.xp - prevXp) / (nextPerk.xpNeeded - prevXp)) * 100, 0, 100)
        : 100;
      this.dom.playerXpFill.style.width = xpPct + '%';

      // Match clock & Frenzy
      this.dom.matchTimer.textContent = formatTime(b.time);
      this.dom.frenzyBadge.textContent = b.frenzy ? 'MANA FRENZY 2x!' : 'FRENZY @ 2:00';
      this.dom.frenzyBadge.classList.toggle('active', b.frenzy);

      // Bridges status
      const nOwner = b.bridges[0].owner.toUpperCase();
      const sOwner = b.bridges[1].owner.toUpperCase();
      this.dom.bridgeStatus.textContent = 'NORTH: ' + nOwner + ' · SOUTH: ' + sOwner + (nOwner === 'PLAYER' && sOwner === 'PLAYER' ? ' (2x XP!)' : '');

      // Mana bar
      const frenzyMult = b.frenzy ? 2.0 : 1.0;
      const pRegen = b.player.baseRegen * (b.player.perks >= 1 ? 1.15 : 1.0) * frenzyMult;
      this.dom.manaValue.textContent = b.player.mana.toFixed(1) + ' / 10';
      this.dom.manaRegenRate.textContent = '+' + pRegen.toFixed(2) + '/s';
      this.dom.manaFill.style.width = (b.player.mana / b.player.maxMana) * 100 + '%';

      // Update card playability classes cleanly without re-creating DOM nodes
      const cards = this.dom.handContainer.querySelectorAll('.unit-card');
      cards.forEach(function (card) {
        const cost = Number(card.getAttribute('data-cost'));
        const ok = b.player.mana >= cost;
        card.classList.toggle('playable', ok);
        card.classList.toggle('unplayable', !ok);
      });

      // Commander powers charge
      const vc = Math.floor(b.player.vortexCharge);
      const oc = Math.floor(b.player.overclockCharge);
      this.dom.vortexFill.style.width = vc + '%';
      this.dom.vortexPct.textContent = vc >= 100 ? 'READY [Q]' : vc + '%';
      this.dom.powerVortex.classList.toggle('ready', vc >= 100);

      this.dom.overclockFill.style.width = oc + '%';
      this.dom.overclockPct.textContent = oc >= 100 ? 'READY [E]' : oc + '%';
      this.dom.powerOverclock.classList.toggle('ready', oc >= 100);
    }

    // ---------- MAIN RENDERER ----------
    render() {
      const ctx = this.ctx;
      const w = this.view.w;
      const h = this.view.h;

      // Full-viewport deep obsidian void background
      ctx.fillStyle = '#06080f';
      ctx.fillRect(0, 0, w, h);

      // Ambient drifting sparks/embers across full screen
      for (let i = 0; i < this.embers.length; i++) {
        const e = this.embers[i];
        ctx.fillStyle = e.cyan
          ? 'rgba(56, 232, 255, ' + e.alpha + ')'
          : 'rgba(245, 166, 35, ' + e.alpha + ')';
        ctx.beginPath();
        ctx.arc(e.x % w, ((e.y % h) + h) % h, e.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Arena Transform + Screen Shake
      ctx.save();
      const shake = this.battle ? this.battle.shake : 0;
      const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
      const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
      ctx.translate(this.view.ox + sx, this.view.oy + sy);
      ctx.scale(this.view.scale, this.view.scale);

      // Draw pre-rendered obsidian stone battlefield
      ctx.drawImage(this.arenaBg, 0, 0);

      // Draw animated arcane chasm pulse
      const abyssPulse = 0.14 + Math.sin(this.globalAnimT * 2.4) * 0.06;
      const abyssGlow = ctx.createLinearGradient(CHASM_X1, 0, CHASM_X2, 0);
      abyssGlow.addColorStop(0, 'rgba(56,232,255,0)');
      abyssGlow.addColorStop(0.5, 'rgba(56,232,255,' + abyssPulse + ')');
      abyssGlow.addColorStop(1, 'rgba(56,232,255,0)');
      ctx.fillStyle = abyssGlow;
      ctx.fillRect(CHASM_X1, 20, CHASM_X2 - CHASM_X1, ARENA_H - 40);

      // Draw Bridges (live or atmospheric idle preview)
      this.renderBridges(ctx);

      if (this.battle) {
        this.renderScorchMarks(ctx);
        this.renderZones(ctx);
        this.renderDeploymentPreview(ctx);
        this.renderTowers(ctx);
        this.renderXpOrbs(ctx);
        this.renderUnits(ctx);
        this.renderProjectilesAndBeams(ctx);
        this.renderParticlesAndFloaters(ctx);
      } else {
        // Atmospheric idle towers on title/forge background
        this.renderIdleTowers(ctx);
      }

      ctx.restore();
    }

    renderBridges(ctx) {
      const bridges = this.battle ? this.battle.bridges : BRIDGES_DEF.map(function (b) {
        return { id: b.id, label: b.label, x: b.x, y: b.y, w: b.w, h: b.h, control: 0, owner: 'neutral' };
      });

      bridges.forEach(function (br) {
        const left = br.x - br.w * 0.5;
        const top = br.y - br.h * 0.5;

        // Bridge cast shadow into chasm
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(left + 6, top + 10, br.w, br.h);

        // Bridge stone deck
        const deckGrad = ctx.createLinearGradient(left, top, left + br.w, top);
        deckGrad.addColorStop(0, '#1e263b');
        deckGrad.addColorStop(0.5, '#27324d');
        deckGrad.addColorStop(1, '#1e263b');
        ctx.fillStyle = deckGrad;
        ctx.fillRect(left, top, br.w, br.h);

        // Runic side rails
        const railColor = br.owner === 'player'
          ? '#38e8ff'
          : br.owner === 'rival'
            ? '#ff5768'
            : '#f5a623';
        ctx.fillStyle = '#0e1320';
        ctx.fillRect(left, top, br.w, 8);
        ctx.fillRect(left, top + br.h - 8, br.w, 8);
        ctx.strokeStyle = railColor;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(left, top + 4);
        ctx.lineTo(left + br.w, top + 4);
        ctx.moveTo(left, top + br.h - 4);
        ctx.lineTo(left + br.w, top + br.h - 4);
        ctx.stroke();

        // Central Pulsing Capture Ring
        const pulse = 1 + Math.sin(this.globalAnimT * 4) * 0.05;
        const ringR = 34 * pulse;
        ctx.save();
        ctx.translate(br.x, br.y);

        // Radial glow floor
        const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
        glow.addColorStop(0, br.owner === 'player'
          ? 'rgba(56, 232, 255, 0.34)'
          : br.owner === 'rival'
            ? 'rgba(255, 71, 87, 0.34)'
            : 'rgba(245, 166, 35, 0.16)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 46, 0, Math.PI * 2);
        ctx.fill();

        // Base ring track
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Dynamic Capture Progress Arc
        if (Math.abs(br.control) > 0.02) {
          ctx.strokeStyle = br.control > 0 ? '#38e8ff' : '#ff5768';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.abs(br.control));
          ctx.stroke();
        }

        // Inner rune diamond
        ctx.fillStyle = railColor;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.fill();

        ctx.font = '700 9px Consolas, monospace';
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.textAlign = 'center';
        ctx.fillText(br.label + ' BRIDGE', 0, -40);
        ctx.restore();
      }.bind(this));
    }

    renderScorchMarks(ctx) {
      const list = this.battle.scorchMarks;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const a = clamp(s.life / s.maxLife, 0, 1) * 0.48;
        const g = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, s.r);
        g.addColorStop(0, 'rgba(5, 7, 12, ' + (a * 1.2) + ')');
        g.addColorStop(0.65, hexToRgba(s.color, a * 0.55));
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderZones(ctx) {
      const zones = this.battle.zones;
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        const fade = Math.min(1, z.life / 0.7);
        ctx.save();
        ctx.translate(z.x, z.y);

        if (z.type === 'vortex') {
          const g = ctx.createRadialGradient(0, 0, 8, 0, 0, z.radius);
          g.addColorStop(0, 'rgba(192, 132, 252, ' + (0.45 * fade) + ')');
          g.addColorStop(0.6, 'rgba(126, 34, 206, ' + (0.22 * fade) + ')');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.rotate(-this.globalAnimT * 4.5);
          ctx.strokeStyle = 'rgba(216, 180, 254, ' + (0.75 * fade) + ')';
          ctx.lineWidth = 2.4;
          for (let arm = 0; arm < 4; arm++) {
            ctx.rotate(Math.PI * 0.5);
            ctx.beginPath();
            ctx.arc(z.radius * 0.35, 0, z.radius * 0.45, 0.3, 2.3);
            ctx.stroke();
          }
        } else {
          const g = ctx.createRadialGradient(0, 0, 10, 0, 0, z.radius);
          g.addColorStop(0, 'rgba(251, 191, 36, ' + (0.26 * fade) + ')');
          g.addColorStop(0.75, 'rgba(56, 232, 255, ' + (0.18 * fade) + ')');
          g.addColorStop(1, 'rgba(56, 232, 255, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(251, 191, 36, ' + (0.8 * fade) + ')';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
    }

    renderDeploymentPreview(ctx) {
      const b = this.battle;
      if (b.ended || this.paused) return;

      // Commander power AoE preview
      if (b.selectedPower && this.mouse.inside) {
        const ax = clamp(this.mouse.ax, 38, ARENA_W - 38);
        const ay = clamp(this.mouse.ay, 42, ARENA_H - 42);
        const r = b.selectedPower === 'vortex' ? 132 : 138;
        const col = b.selectedPower === 'vortex' ? '#c084fc' : '#fbbf24';
        ctx.save();
        ctx.fillStyle = hexToRgba(col, 0.16);
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(ax, ay, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        return;
      }

      // Unit deployment zone & holographic squad preview
      if (b.selectedSlot !== -1) {
        const uid = b.player.hand[b.selectedSlot];
        const u = DATA.UNIT_MAP[uid];
        const gems = this.save.sockets[uid] || [];
        const st = getEffectiveUnitStats(uid, gems, b.player.perks >= 3, 1);

        // Highlight valid player deployment half
        ctx.save();
        ctx.fillStyle = 'rgba(56, 232, 255, 0.055)';
        ctx.fillRect(26, 26, DEPLOY_MAX_X - 26, ARENA_H - 52);
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(DEPLOY_MAX_X, 26);
        ctx.lineTo(DEPLOY_MAX_X, ARENA_H - 26);
        ctx.stroke();
        ctx.setLineDash([]);

        if (this.mouse.inside) {
          const dx = clamp(this.mouse.ax, 175, DEPLOY_MAX_X);
          const dy = clamp(this.mouse.ay, 56, ARENA_H - 56);
          const canAfford = b.player.mana >= u.cost;
          const tint = canAfford ? '#38e8ff' : '#ff5768';

          // Range preview circle
          ctx.fillStyle = hexToRgba(tint, 0.08);
          ctx.strokeStyle = hexToRgba(tint, 0.42);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(dx, dy, Math.max(40, u.range), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Lane direction indicator toward North or South bridge
          const br = dy < ARENA_H * 0.5 ? b.bridges[0] : b.bridges[1];
          ctx.strokeStyle = hexToRgba(tint, 0.55);
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(dx, dy);
          ctx.lineTo(br.x, br.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // Holographic formation silhouettes
          const offs = this.getFormationOffsets(u.formation, st.count, u.radius);
          ctx.globalAlpha = 0.72;
          offs.forEach(function (off) {
            ctx.save();
            ctx.translate(dx + off.dx, dy + off.dy);
            drawUnitSprite(ctx, uid, 'player', this.globalAnimT, { scale: 1 });
            ctx.restore();
          }.bind(this));
        }
        ctx.restore();
      }
    }

    renderIdleTowers(ctx) {
      this.drawSingleTower(ctx, 'player', 1, 0);
      this.drawSingleTower(ctx, 'rival', 1, Math.PI);
    }

    renderTowers(ctx) {
      const b = this.battle;
      this.drawSingleTower(ctx, 'player', b.player.towerHp / b.player.towerMaxHp, b.player.towerAngle);
      this.drawSingleTower(ctx, 'rival', b.rival.towerHp / b.rival.towerMaxHp, b.rival.towerAngle);
    }

    drawSingleTower(ctx, team, hpRatio, turretAngle) {
      const pos = TOWER_POS[team];
      const isPlayer = team === 'player';
      const primary = isPlayer ? '#38e8ff' : '#ff5768';
      const trim = isPlayer ? '#f5a623' : '#ff9f43';

      ctx.save();
      ctx.translate(pos.x, pos.y);

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 12, pos.r + 8, pos.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      if (hpRatio <= 0) {
        // Shattered ruin crater
        ctx.fillStyle = '#0d111d';
        ctx.strokeStyle = 'rgba(255, 110, 72, 0.4)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, pos.r * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        return;
      }

      // Octagonal fortress stone base
      ctx.fillStyle = isPlayer ? '#18243d' : '#351724';
      ctx.strokeStyle = trim;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * pos.r;
        const py = Math.sin(a) * pos.r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner arcane armor ring
      ctx.fillStyle = '#0f1628';
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pos.r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pulsing energy core
      const corePulse = 1 + Math.sin(this.globalAnimT * 4.5) * 0.12;
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 26 * corePulse);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, primary);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 26 * corePulse, 0, Math.PI * 2);
      ctx.fill();

      // Rotating defensive turret cannon
      ctx.save();
      ctx.rotate(turretAngle);
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2;
      ctx.fillRect(-6, -12, 34, 7);
      ctx.strokeRect(-6, -12, 34, 7);
      ctx.fillRect(-6, 5, 34, 7);
      ctx.strokeRect(-6, 5, 34, 7);
      ctx.restore();

      // Floating HP bar above Citadel
      const bw = 92;
      const bh = 9;
      ctx.fillStyle = 'rgba(5, 8, 16, 0.88)';
      ctx.fillRect(-bw * 0.5, -pos.r - 20, bw, bh);
      ctx.fillStyle = primary;
      ctx.fillRect(-bw * 0.5 + 1, -pos.r - 19, (bw - 2) * clamp(hpRatio, 0, 1), bh - 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-bw * 0.5, -pos.r - 20, bw, bh);

      ctx.restore();
    }

    renderXpOrbs(ctx) {
      const orbs = this.battle.xpOrbs;
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        const col = o.team === 'player' ? '#38e8ff' : '#ff6b35';
        const g = ctx.createRadialGradient(o.x, o.y, 1, o.x, o.y, 13);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(o.x, o.y, 13, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderUnits(ctx) {
      const b = this.battle;
      // Sort ground units first, air units on top, by Y for clean 2.5D depth
      const sorted = b.units.slice().sort(function (a, c) {
        if (a.isAir !== c.isAir) return a.isAir ? 1 : -1;
        return a.y - c.y;
      });

      // Draw Repair Drone healing beams & Rail-Sniper aiming lasers first
      for (let i = 0; i < sorted.length; i++) {
        const u = sorted[i];
        if (u.dead) continue;
        if (u.isSupport && u.healTargetId) {
          const target = b.units.find(function (x) { return x.eid === u.healTargetId && !x.dead; });
          if (target) {
            this.drawHealBeam(ctx, u.x, u.y - 18, target.x, target.y - (target.isAir ? 20 : 4));
            if (u.healBounceTarget && !u.healBounceTarget.dead) {
              this.drawHealBeam(ctx, target.x, target.y - 6, u.healBounceTarget.x, u.healBounceTarget.y - 6);
            }
          }
        }
        if (u.unitId === 'snipers' && u.aimTargetPos) {
          ctx.save();
          ctx.strokeStyle = u.team === 'player' ? 'rgba(56, 232, 255, 0.55)' : 'rgba(255, 71, 87, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(u.x, u.y);
          ctx.lineTo(u.aimTargetPos.x, u.aimTargetPos.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      for (let i = 0; i < sorted.length; i++) {
        const u = sorted[i];
        if (u.dead) continue;
        const alt = u.isAir ? 22 : 0;

        // Cast elliptical ground shadow
        ctx.fillStyle = u.isAir ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.48)';
        ctx.beginPath();
        ctx.ellipse(u.x, u.y + (u.isAir ? 10 : u.radius * 0.55), u.radius * 1.05, u.radius * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(u.x, u.y - alt);

        // Overclock / Bridge buff subtle amber aura
        if (u.overclockTimer > 0 || u.hasOverclock) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, u.radius + 5, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Draw custom animated sprite oriented along unit angle
        ctx.save();
        ctx.rotate(u.angle);
        drawUnitSprite(ctx, u.unitId, u.team, this.globalAnimT + u.animSeed, {
          scale: u.scale,
          recoil: u.recoil,
          shieldFlash: u.shieldFlash
        });
        ctx.restore();

        // Hit flash overlay
        if (u.hitFlash > 0.2) {
          ctx.fillStyle = 'rgba(255, 255, 255, ' + (u.hitFlash * 0.35) + ')';
          ctx.beginPath();
          ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Frost Chill visual overlay
        if (u.chillTimer > 0) {
          ctx.strokeStyle = 'rgba(147, 197, 253, 0.85)';
          ctx.fillStyle = 'rgba(147, 197, 253, 0.2)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, u.radius + 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Aegis Energy Shield Halo
        if (u.shield > 1 || u.tempBarrier > 1) {
          ctx.strokeStyle = u.tempBarrier > 1 ? '#fbbf24' : '#22d3ee';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, u.radius + 5.5, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Compact HP + Shield Bar above unit
        const bw = Math.max(24, u.radius * 2.1);
        const by = -u.radius - 11;
        ctx.fillStyle = 'rgba(5, 8, 16, 0.85)';
        ctx.fillRect(-bw * 0.5, by, bw, 4.5);
        ctx.fillStyle = u.team === 'player' ? '#22d3ee' : '#ff5768';
        ctx.fillRect(-bw * 0.5 + 0.5, by + 0.5, (bw - 1) * clamp(u.hp / u.maxHp, 0, 1), 3.5);
        if (u.shield > 1) {
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(-bw * 0.5 + 0.5, by - 2.2, (bw - 1) * clamp(u.shield / u.maxShield, 0, 1), 2);
        }

        // Tiny glowing socketed gem dots beneath HP bar
        if (u.gems && u.gems.length > 0) {
          for (let gi = 0; gi < u.gems.length; gi++) {
            const g = DATA.GEM_MAP[u.gems[gi]];
            if (!g) continue;
            ctx.fillStyle = g.color;
            ctx.beginPath();
            ctx.arc(-4 + gi * 8, by - 5, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      }
    }

    drawHealBeam(ctx, x1, y1, x2, y2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 - 12;
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    renderProjectilesAndBeams(ctx) {
      const b = this.battle;

      // Projectiles
      for (let i = 0; i < b.projectiles.length; i++) {
        const p = b.projectiles[i];
        if (p.kind === 'mortar') {
          // Ground target shadow & warning ring
          ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 10, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(p.color, 0.35);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p.tx, p.ty, p.splash * clamp(p.t, 0.2, 1), 0, Math.PI * 2);
          ctx.stroke();

          // Glowing arcing plasma shell
          const py = p.y - (p.z || 0);
          const g = ctx.createRadialGradient(p.x, py, 2, p.x, py, 14);
          g.addColorStop(0, '#fff');
          g.addColorStop(0.5, p.color);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, py, 14, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.kind === 'tower_bolt' ? 5 : 3.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      // Railgun piercing beams
      for (let i = 0; i < b.beams.length; i++) {
        const bm = b.beams[i];
        const a = clamp(bm.life / bm.maxLife, 0, 1);
        ctx.save();
        ctx.strokeStyle = hexToRgba(bm.color, a * 0.9);
        ctx.lineWidth = bm.width * a + 1.5;
        ctx.beginPath();
        ctx.moveTo(bm.x1, bm.y1);
        ctx.lineTo(bm.x2, bm.y2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + a + ')';
        ctx.lineWidth = 1.8 * a;
        ctx.stroke();
        ctx.restore();
      }

      // Procedural jagged Chain Lightning bolts
      for (let i = 0; i < b.lightnings.length; i++) {
        const lt = b.lightnings[i];
        const a = clamp(lt.life / lt.maxLife, 0, 1);
        ctx.save();
        ctx.strokeStyle = hexToRgba(lt.color, a);
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(lt.x1, lt.y1);
        const segs = 5;
        for (let s = 1; s < segs; s++) {
          const frac = s / segs;
          const jx = lt.x1 + (lt.x2 - lt.x1) * frac + (Math.random() - 0.5) * 18;
          const jy = lt.y1 + (lt.y2 - lt.y1) * frac + (Math.random() - 0.5) * 18;
          ctx.lineTo(jx, jy);
        }
        ctx.lineTo(lt.x2, lt.y2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + (a * 0.85) + ')';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
    }

    renderParticlesAndFloaters(ctx) {
      const b = this.battle;

      // Rings, slashes, blink ghosts
      for (let i = 0; i < b.effects.length; i++) {
        const ef = b.effects[i];
        const a = clamp(ef.life / ef.maxLife, 0, 1);
        if (ef.type === 'ring') {
          const r = ef.r + (ef.maxR - ef.r) * (1 - a);
          ctx.strokeStyle = hexToRgba(ef.color, a * 0.85);
          ctx.lineWidth = 3 * a + 1;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
          ctx.stroke();
        } else if (ef.type === 'slash') {
          ctx.save();
          ctx.translate(ef.x, ef.y);
          ctx.rotate(ef.angle);
          ctx.strokeStyle = hexToRgba(ef.color, a);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 14, -0.8, 0.8);
          ctx.stroke();
          ctx.restore();
        } else if (ef.type === 'blink_ghost') {
          ctx.save();
          ctx.translate(ef.x, ef.y);
          ctx.rotate(ef.angle);
          ctx.globalAlpha = a * 0.6;
          drawUnitSprite(ctx, 'assassin', ef.team || 'player', this.globalAnimT, { scale: 1 });
          ctx.restore();
        }
      }

      // Sparks & explosion particles
      for (let i = 0; i < b.particles.length; i++) {
        const pt = b.particles[i];
        const a = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = hexToRgba(pt.color, a);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * a + 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating tactical callouts
      ctx.textAlign = 'center';
      for (let i = 0; i < b.floaters.length; i++) {
        const fl = b.floaters[i];
        const a = clamp(fl.life / fl.maxLife, 0, 1);
        ctx.font = '800 ' + fl.size + 'px "Segoe UI", sans-serif';
        ctx.fillStyle = 'rgba(0, 0, 0, ' + (a * 0.75) + ')';
        ctx.fillText(fl.text, fl.x + 1.5, fl.y + 1.5);
        ctx.fillStyle = hexToRgba(fl.color, a);
        ctx.fillText(fl.text, fl.x, fl.y);
      }
    }

    // ---------- MAIN ANIMATION LOOP ----------
    loop(now) {
      const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      this.globalAnimT += rawDt;

      // Update ambient embers
      for (let i = 0; i < this.embers.length; i++) {
        const e = this.embers[i];
        e.x += e.vx * rawDt;
        e.y += e.vy * rawDt;
        if (e.y < -20) e.y = this.view.h + 20;
      }

      if (this.screen === 'battle' && this.battle && !this.paused) {
        const simDt = rawDt * (this.battle.ended ? 0.45 : this.gameSpeed);
        this.updateBattle(simDt);
        this.uiSyncTimer += rawDt;
        if (this.uiSyncTimer >= 0.08) {
          this.uiSyncTimer = 0;
          this.syncBattleHud();
        }
      }

      this.render();
      requestAnimationFrame(this.loop.bind(this));
    }
  }

  window.addEventListener('DOMContentLoaded', function () {
    window.IRON_GAME = new IronLegionGame();
  });
})();
