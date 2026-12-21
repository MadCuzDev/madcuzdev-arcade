(function () {
  "use strict";

  const D = window.Decimal;
  const DATA = window.RUNE_DATA;
  const AUDIO = window.RuneAudio;

  // =========================================================================
  // WORLD GEOMETRY: 6 CONNECTED FLOATING ISLANDS & ENERGY BRIDGES
  // =========================================================================
  const WORLD_BOUNDS = { minX: -1520, maxX: 1520, minY: -1200, maxY: 1140 };

  const ISLANDS = [
    {
      id: "core",
      name: "CENTRAL FLUX PLAZA",
      short: "Core",
      x: -440, y: -310, w: 880, h: 680,
      spawnX: 0, spawnY: 115,
      color: "#38bdf8",
      surfaceA: "#131c3d",
      surfaceB: "#0c122b",
      cliffColor: "#0a0f26",
      gridColor: "rgba(56, 189, 248, 0.08)"
    },
    {
      id: "runes",
      name: "RUNE ALTAR PLAZA",
      short: "Runes",
      x: 620, y: -340, w: 820, h: 680,
      spawnX: 720, spawnY: 120,
      color: "#22d3ee",
      surfaceA: "#10203e",
      surfaceB: "#09132b",
      cliffColor: "#071024",
      gridColor: "rgba(34, 211, 238, 0.085)"
    },
    {
      id: "pets",
      name: "PET SANCTUARY & LOOTBOX PAVILION",
      short: "Pets & Crates",
      x: -480, y: -1120, w: 960, h: 640,
      spawnX: 0, spawnY: -535,
      color: "#f472b6",
      surfaceA: "#22163c",
      surfaceB: "#130d29",
      cliffColor: "#110a24",
      gridColor: "rgba(244, 114, 182, 0.085)"
    },
    {
      id: "prestige",
      name: "PRESTIGE SANCTUM",
      short: "Prestige",
      x: -1360, y: -330, w: 740, h: 670,
      spawnX: -690, spawnY: 0,
      color: "#c084fc",
      surfaceA: "#1e143e",
      surfaceB: "#110c2a",
      cliffColor: "#0f0924",
      gridColor: "rgba(192, 132, 252, 0.085)"
    },
    {
      id: "ascension",
      name: "ASCENSION SANCTUM",
      short: "Ascension",
      x: -1430, y: -1120, w: 850, h: 620,
      spawnX: -990, spawnY: -555,
      color: "#fbbf24",
      surfaceA: "#261d18",
      surfaceB: "#161116",
      cliffColor: "#140e12",
      gridColor: "rgba(251, 191, 36, 0.085)"
    },
    {
      id: "void",
      name: "SINGULARITY RIFT",
      short: "Singularity",
      x: -1340, y: 520, w: 760, h: 540,
      spawnX: -960, spawnY: 575,
      color: "#fb7185",
      surfaceA: "#271024",
      surfaceB: "#140818",
      cliffColor: "#120714",
      gridColor: "rgba(251, 113, 133, 0.09)"
    }
  ];

  // Energy bridges connecting islands (axis-aligned for rock-solid walkable union!)
  const BRIDGES = [
    { id: "b_east",  from: "core",     to: "runes",     x: 420,   y: -52,  w: 220, h: 104, dir: "h", color: "#22d3ee" },
    { id: "b_north", from: "core",     to: "pets",      x: -56,   y: -500, w: 112, h: 210, dir: "v", color: "#f472b6" },
    { id: "b_west",  from: "core",     to: "prestige",  x: -640,  y: -52,  w: 220, h: 104, dir: "h", color: "#c084fc" },
    { id: "b_gold",  from: "prestige", to: "ascension", x: -1046, y: -520, w: 112, h: 210, dir: "v", color: "#fbbf24" },
    { id: "b_void1", from: "prestige", to: "void",      x: -1046, y: 320,  w: 112, h: 220, dir: "v", color: "#fb7185" },
    // Direct South-West Crimson-Void Walkway from Core Plaza -> Void Island
    { id: "b_void2", from: "core",     to: "void",      x: -260,  y: 350,  w: 100, h: 460, dir: "v", color: "#fb7185" },
    { id: "b_void3", from: "core",     to: "void",      x: -600,  y: 710,  w: 440, h: 100, dir: "h", color: "#fb7185" }
  ];

  // Combined walkable rectangles for instant collision containment
  const WALK_RECTS = [];
  ISLANDS.forEach(function (isl) {
    WALK_RECTS.push({ x: isl.x + 14, y: isl.y + 14, w: isl.w - 28, h: isl.h - 28, islandId: isl.id });
  });
  BRIDGES.forEach(function (br) {
    WALK_RECTS.push({ x: br.x, y: br.y, w: br.w, h: br.h, islandId: br.from });
  });

  // Graph waypoints for smart cross-island click-to-walk auto-pathing
  const ZONE_CENTERS = {
    core:      { x: 0,     y: 110 },
    runes:     { x: 1030,  y: 90 },
    pets:      { x: 0,     y: -710 },
    prestige:  { x: -990,  y: 0 },
    ascension: { x: -990,  y: -700 },
    void:      { x: -960,  y: 760 }
  };

  const ZONE_LINKS = {
    core: [
      { to: "runes",    pts: [{ x: 430, y: 0 }, { x: 630, y: 0 }] },
      { to: "pets",     pts: [{ x: 0, y: -300 }, { x: 0, y: -500 }] },
      { to: "prestige", pts: [{ x: -430, y: 0 }, { x: -630, y: 0 }] },
      { to: "void",     pts: [{ x: -210, y: 360 }, { x: -210, y: 760 }, { x: -590, y: 760 }] }
    ],
    runes: [
      { to: "core",     pts: [{ x: 630, y: 0 }, { x: 430, y: 0 }] }
    ],
    pets: [
      { to: "core",     pts: [{ x: 0, y: -500 }, { x: 0, y: -300 }] }
    ],
    prestige: [
      { to: "core",      pts: [{ x: -630, y: 0 }, { x: -430, y: 0 }] },
      { to: "ascension", pts: [{ x: -990, y: -320 }, { x: -990, y: -510 }] },
      { to: "void",      pts: [{ x: -990, y: 330 }, { x: -990, y: 530 }] }
    ],
    ascension: [
      { to: "prestige",  pts: [{ x: -990, y: -510 }, { x: -990, y: -320 }] }
    ],
    void: [
      { to: "prestige",  pts: [{ x: -990, y: 530 }, { x: -990, y: 330 }] },
      { to: "core",      pts: [{ x: -590, y: 760 }, { x: -210, y: 760 }, { x: -210, y: 360 }] }
    ]
  };

  // Central Crystal Flux Core spec
  const FLUX_CORE = { x: 0, y: -25, siphonR: 118, clickR: 76 };

  // =========================================================================
  // BUILD ALL PHYSICAL FLOOR PADS, PEDESTALS & PORTALS
  // =========================================================================
  function buildPads() {
    const list = [];

    // 1. CENTRAL FLUX PLAZA: 6 Generator Pads in a clean glowing arc
    const genCoords = [
      { x: -315, y: -140 },
      { x: -195, y: -215 },
      { x: -65,  y: -242 },
      { x: 65,   y: -242 },
      { x: 195,  y: -215 },
      { x: 315,  y: -140 }
    ];
    DATA.GENERATORS.forEach(function (g, i) {
      list.push({
        id: "pad_gen_" + g.id,
        kind: "gen",
        zone: "core",
        genId: g.id,
        def: g,
        x: genCoords[i].x,
        y: genCoords[i].y,
        w: 108,
        h: 64,
        color: "#38bdf8",
        depress: 0
      });
    });

    // 2. CENTRAL FLUX PLAZA: 6 Flux Upgrade Pads in a clean row south of Core
    DATA.FLUX_UPGRADES.forEach(function (u, i) {
      list.push({
        id: "pad_upg_flux_" + u.id,
        kind: "upg",
        layer: "flux",
        currency: "energy",
        zone: "core",
        upgId: u.id,
        def: u,
        x: -335 + i * 134,
        y: 265,
        w: 116,
        h: 68,
        color: "#38bdf8",
        depress: 0
      });
    });

    // 3. EAST ISLAND — RUNE ALTAR PLAZA: 3 Rune Pedestal Pressure Plates
    const altarX = [790, 1030, 1270];
    DATA.RUNE_ALTARS.forEach(function (a, i) {
      list.push({
        id: "pad_altar_" + a.id,
        kind: "altar",
        zone: "runes",
        altarId: a.id,
        def: a,
        x: altarX[i],
        y: 25,
        pedX: altarX[i],
        pedY: -98,
        w: 152,
        h: 88,
        color: a.color,
        depress: 0
      });
    });

    // Rune Bulk Toggle Pad & Rune Index Terminal Pad
    list.push({
      id: "pad_rune_bulk",
      kind: "bulk_toggle",
      zone: "runes",
      x: 865,
      y: 215,
      w: 175,
      h: 74,
      color: "#38bdf8",
      depress: 0
    });
    list.push({
      id: "pad_rune_terminal",
      kind: "modal",
      modal: "runes",
      zone: "runes",
      x: 1165,
      y: 215,
      w: 205,
      h: 74,
      color: "#c084fc",
      title: "◈ RUNE INDEX",
      sub: "All Active & 1-in-N Odds [R]",
      depress: 0
    });

    // 4. NORTH ISLAND — PET SANCTUARY & LOOTBOX PAVILION
    const eggSpecs = [
      { eggId: "starlight_egg", x: 0,    y: -600, w: 186, h: 86, color: "#f472b6" },
      { eggId: "arcane_egg",    x: -245, y: -600, w: 154, h: 78, color: "#c084fc" },
      { eggId: "celestial_egg", x: 245,  y: -600, w: 154, h: 78, color: "#fbbf24" }
    ];
    eggSpecs.forEach(function (es) {
      const def = DATA.getEggDef(es.eggId);
      list.push({
        id: "pad_egg_" + es.eggId,
        kind: "egg",
        zone: "pets",
        eggId: es.eggId,
        def: def,
        x: es.x,
        y: es.y,
        w: es.w,
        h: es.h,
        color: es.color,
        depress: 0
      });
    });

    // 4 Lootbox Pedestal Pressure Plates
    const boxX = [-330, -110, 110, 330];
    DATA.LOOTBOXES.forEach(function (b, i) {
      list.push({
        id: "pad_box_" + b.id,
        kind: "lootbox",
        zone: "pets",
        boxId: b.id,
        def: b,
        x: boxX[i],
        y: -815,
        pedX: boxX[i],
        pedY: -928,
        w: 152,
        h: 82,
        color: b.color,
        depress: 0
      });
    });

    // Armory & Pet Loadout Anvil Pad
    list.push({
      id: "pad_armory_anvil",
      kind: "modal",
      modal: "pets",
      zone: "pets",
      x: 0,
      y: -1042,
      w: 220,
      h: 70,
      color: "#fbbf24",
      title: "🐱 PETS & ARMORY ANVIL",
      sub: "Squad, Gear & Fusion [P / G]",
      depress: 0
    });

    // 5. WEST ISLAND — PRESTIGE SANCTUM
    list.push({
      id: "pad_portal_prestige",
      kind: "portal",
      portalType: "prestige",
      zone: "prestige",
      x: -990,
      y: -200,
      w: 194,
      h: 102,
      color: "#c084fc",
      depress: 0
    });
    // 9 Prestige Upgrade Floor Buttons (3x3 Roblox Button Grid)
    DATA.PRESTIGE_UPGRADES.forEach(function (u, i) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      list.push({
        id: "pad_upg_prestige_" + u.id,
        kind: "upg",
        layer: "prestige",
        currency: "pp",
        zone: "prestige",
        upgId: u.id,
        def: u,
        x: -1205 + col * 215,
        y: -20 + row * 116,
        w: 178,
        h: 72,
        color: "#c084fc",
        depress: 0
      });
    });

    // 6. NORTH-WEST ISLAND — ASCENSION SANCTUM
    list.push({
      id: "pad_portal_ascension",
      kind: "portal",
      portalType: "ascension",
      zone: "ascension",
      x: -1005,
      y: -975,
      w: 194,
      h: 102,
      color: "#fbbf24",
      depress: 0
    });
    // 8 Ascension Upgrade Floor Buttons (4x2 Roblox Button Grid)
    DATA.ASCENSION_UPGRADES.forEach(function (u, i) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      list.push({
        id: "pad_upg_ascension_" + u.id,
        kind: "upg",
        layer: "ascension",
        currency: "ac",
        zone: "ascension",
        upgId: u.id,
        def: u,
        x: -1298 + col * 195,
        y: -785 + row * 124,
        w: 168,
        h: 72,
        color: "#fbbf24",
        depress: 0
      });
    });

    // 7. SOUTH-WEST ISLAND — SINGULARITY RIFT
    list.push({
      id: "pad_portal_void",
      kind: "portal",
      portalType: "void",
      zone: "void",
      x: -960,
      y: 640,
      w: 194,
      h: 102,
      color: "#fb7185",
      depress: 0
    });
    // 6 Void Upgrade Floor Buttons (3x2 Roblox Button Grid)
    DATA.VOID_UPGRADES.forEach(function (u, i) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      list.push({
        id: "pad_upg_void_" + u.id,
        kind: "upg",
        layer: "void",
        currency: "ve",
        zone: "void",
        upgId: u.id,
        def: u,
        x: -1178 + col * 218,
        y: 825 + row * 118,
        w: 184,
        h: 72,
        color: "#fb7185",
        depress: 0
      });
    });

    return list;
  }

  // =========================================================================
  // COLLISION & PATHFINDING HELPERS
  // =========================================================================
  function isPointWalkable(x, y) {
    for (let i = 0; i < WALK_RECTS.length; i++) {
      const r = WALK_RECTS[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return true;
      }
    }
    return false;
  }

  function findIslandAt(x, y) {
    for (let i = 0; i < ISLANDS.length; i++) {
      const isl = ISLANDS[i];
      if (x >= isl.x && x <= isl.x + isl.w && y >= isl.y && y <= isl.y + isl.h) {
        return isl.id;
      }
    }
    for (let i = 0; i < BRIDGES.length; i++) {
      const br = BRIDGES[i];
      if (x >= br.x && x <= br.x + br.w && y >= br.y && y <= br.y + br.h) {
        return br.from;
      }
    }
    // Nearest island fallback
    let best = ISLANDS[0].id;
    let bestDist = Infinity;
    for (let i = 0; i < ISLANDS.length; i++) {
      const isl = ISLANDS[i];
      const cx = isl.x + isl.w * 0.5;
      const cy = isl.y + isl.h * 0.5;
      const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d < bestDist) {
        bestDist = d;
        best = isl.id;
      }
    }
    return best;
  }

  function clampToNearestWalkable(x, y) {
    if (isPointWalkable(x, y)) return { x: x, y: y };
    let bestX = x, bestY = y, bestD = Infinity;
    for (let i = 0; i < WALK_RECTS.length; i++) {
      const r = WALK_RECTS[i];
      const cx = Math.max(r.x, Math.min(r.x + r.w, x));
      const cy = Math.max(r.y, Math.min(r.y + r.h, y));
      const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d < bestD) {
        bestD = d;
        bestX = cx;
        bestY = cy;
      }
    }
    return { x: bestX, y: bestY };
  }

  function isLineWalkable(x1, y1, x2, y2) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.ceil(dist / 24));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!isPointWalkable(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return false;
    }
    return true;
  }

  function computeWaypoints(sx, sy, tx, ty) {
    const dest = clampToNearestWalkable(tx, ty);
    if (isLineWalkable(sx, sy, dest.x, dest.y)) {
      return [dest];
    }
    const startZone = findIslandAt(sx, sy);
    const endZone = findIslandAt(dest.x, dest.y);
    if (startZone === endZone) {
      return [dest];
    }
    // BFS over the 6-island graph
    const queue = [{ zone: startZone, path: [] }];
    const visited = {};
    visited[startZone] = true;
    while (queue.length > 0) {
      const cur = queue.shift();
      const links = ZONE_LINKS[cur.zone] || [];
      for (let i = 0; i < links.length; i++) {
        const lk = links[i];
        if (visited[lk.to]) continue;
        const nextPath = cur.path.concat(lk.pts);
        if (lk.to === endZone) {
          nextPath.push(dest);
          return nextPath;
        }
        visited[lk.to] = true;
        queue.push({ zone: lk.to, path: nextPath });
      }
    }
    return [dest];
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // =========================================================================
  // MAIN WORLD ENGINE SINGLETON
  // =========================================================================
  const RuneWorld = {
    canvas: null,
    ctx: null,
    miniCanvas: null,
    miniCtx: null,
    w: 1200,
    h: 720,
    hooks: null,
    pads: [],
    crystals: [],
    starsFar: [],
    starsNear: [],
    particles: [],
    floats: [],
    pillars: [],
    shockwaves: [],
    beams: [],
    time: 0,
    corePulse: 0,
    shakeMag: 0,
    hasMovedOnce: false,

    // Player state
    player: {
      x: 0,
      y: 115,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      facingX: 0,
      facingY: -1,
      stride: 0,
      sprinting: false,
      zone: "core",
      waypoints: [],
      clickMarker: null, // { x, y, life }
      dustTimer: 0,
      siphonTimer: 0,
      activePadId: null,
      padHoldTimer: 0,
      padActionTimer: 0,
      padCharge: 0,
      padTriggeredOnce: false
    },

    // Trailing pet physics map (petUid -> { x, y, vx, vy, hopPhase, zapTimer })
    petFollowers: {},

    // Camera state (smooth damped follow + mouse wheel zoom)
    cam: { x: 0, y: 80, zoom: 1, targetZoom: 1 },

    // Hover tooltip state
    hoveredPadId: null,
    hoverCore: false,
    pointer: { inside: false, sx: 0, sy: 0, clientX: 0, clientY: 0 },

    // Pressed keys
    keys: {},

    init: function (hooks) {
      this.hooks = hooks;
      this.canvas = document.getElementById("worldCanvas");
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.miniCanvas = document.getElementById("minimapCanvas");
      this.miniCtx = this.miniCanvas ? this.miniCanvas.getContext("2d") : null;
      this.pads = buildPads();

      // Generate parallax starfield
      this.starsFar = [];
      this.starsNear = [];
      for (let i = 0; i < 120; i++) {
        this.starsFar.push({
          x: Math.random() * 2200,
          y: Math.random() * 1400,
          r: 0.7 + Math.random() * 1.4,
          phase: Math.random() * Math.PI * 2,
          speed: 0.7 + Math.random() * 1.6,
          tint: i % 5 === 0 ? "#bae6fd" : i % 7 === 0 ? "#f5d0fe" : "#e2e8f0"
        });
      }
      for (let i = 0; i < 65; i++) {
        this.starsNear.push({
          x: Math.random() * 2200,
          y: Math.random() * 1400,
          r: 1.2 + Math.random() * 2.1,
          phase: Math.random() * Math.PI * 2,
          speed: 1.2 + Math.random() * 2.4,
          tint: i % 3 === 0 ? "#7dd3fc" : i % 4 === 0 ? "#fde68a" : "#f9a8d4"
        });
      }

      // Generate floating perimeter crystals around each island
      this.crystals = [];
      ISLANDS.forEach(function (isl) {
        const offsets = [
          { x: isl.x - 28, y: isl.y - 16 },
          { x: isl.x + isl.w + 28, y: isl.y - 14 },
          { x: isl.x - 26, y: isl.y + isl.h + 18 },
          { x: isl.x + isl.w + 26, y: isl.y + isl.h + 18 },
          { x: isl.x + isl.w * 0.5, y: isl.y - 32 },
          { x: isl.x + isl.w * 0.5, y: isl.y + isl.h + 36 }
        ];
        offsets.forEach(function (pt, idx) {
          // Don't place crystal right on top of a bridge
          let onBridge = false;
          for (let b = 0; b < BRIDGES.length; b++) {
            const br = BRIDGES[b];
            if (pt.x > br.x - 36 && pt.x < br.x + br.w + 36 && pt.y > br.y - 36 && pt.y < br.y + br.h + 36) {
              onBridge = true;
              break;
            }
          }
          if (!onBridge) {
            RuneWorld.crystals.push({
              x: pt.x,
              y: pt.y,
              color: isl.color,
              size: 11 + (idx % 3) * 4,
              phase: Math.random() * Math.PI * 2
            });
          }
        });
      });

      this.resize();
      if (typeof window !== "undefined") {
        window.addEventListener("resize", this.resize.bind(this));
      }
    },

    resize: function () {
      if (!this.canvas || !this.ctx) return;
      const parent = this.canvas.parentElement;
      const rect = parent ? parent.getBoundingClientRect() : { width: 1200, height: 720 };
      const dpr = Math.min((typeof window !== "undefined" && window.devicePixelRatio) || 1, 2);
      this.w = Math.max(320, rect.width || 1200);
      this.h = Math.max(240, rect.height || 720);
      this.canvas.width = Math.floor(this.w * dpr);
      this.canvas.height = Math.floor(this.h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },

    setKey: function (code, down) {
      if (down && (code === "Space") && this.player.z <= 0.1) {
        this.player.vz = 330;
        if (AUDIO && AUDIO.playJump) AUDIO.playJump();
        this.spawnParticles(this.player.x, this.player.y + 8, "#7dd3fc", 8);
      }
      this.keys[code] = !!down;
      if (down && (code === "KeyW" || code === "KeyA" || code === "KeyS" || code === "KeyD" || code.indexOf("Arrow") === 0)) {
        // Manual movement cancels click-to-walk queue
        this.player.waypoints = [];
        this.markFirstMove();
      }
    },

    clearKeys: function () {
      this.keys = {};
    },

    markFirstMove: function () {
      if (!this.hasMovedOnce) {
        this.hasMovedOnce = true;
        if (this.hooks && this.hooks.onFirstMove) this.hooks.onFirstMove();
      }
    },

    screenToWorld: function (sx, sy) {
      const z = this.cam.zoom || 1;
      return {
        x: (sx - this.w * 0.5) / z + this.cam.x,
        y: (sy - this.h * 0.5) / z + this.cam.y
      };
    },

    handleWheel: function (deltaY) {
      const factor = deltaY > 0 ? 0.88 : 1.13;
      this.cam.targetZoom = Math.max(0.42, Math.min(1.85, this.cam.targetZoom * factor));
    },

    handleCanvasClick: function (sx, sy) {
      const wp = this.screenToWorld(sx, sy);
      // Check if player clicked on the Central Crystal Core for a juicy manual harvest burst!
      const distCore = Math.hypot(wp.x - FLUX_CORE.x, wp.y - (FLUX_CORE.y - 16));
      if (distCore <= FLUX_CORE.clickR) {
        if (this.hooks && this.hooks.onCoreClick) {
          this.hooks.onCoreClick(wp.x, wp.y);
        }
        return;
      }
      this.setWalkTarget(wp.x, wp.y);
    },

    handleCanvasHover: function (sx, sy, clientX, clientY) {
      this.pointer.inside = true;
      this.pointer.sx = sx;
      this.pointer.sy = sy;
      this.pointer.clientX = clientX;
      this.pointer.clientY = clientY;
      this.updateHoverState();
    },

    handleCanvasLeave: function () {
      this.pointer.inside = false;
      this.hoveredPadId = null;
      this.hoverCore = false;
      if (this.canvas) this.canvas.style.cursor = "default";
      if (this.hooks && this.hooks.onHoverChanged) this.hooks.onHoverChanged(null);
    },

    updateHoverState: function () {
      if (!this.hooks || !this.hooks.onHoverChanged) return;
      if (!this.pointer.inside) return;

      const wp = this.screenToWorld(this.pointer.sx, this.pointer.sy);
      const state = this.hooks.getState();
      const computed = this.hooks.getComputed();
      const fmt = this.hooks.fmt;
      const curIcon = this.hooks.currencyIcon;

      // Check pressure plates first
      let hitPad = null;
      for (let i = 0; i < this.pads.length; i++) {
        const pad = this.pads[i];
        if (
          wp.x >= pad.x - pad.w * 0.5 &&
          wp.x <= pad.x + pad.w * 0.5 &&
          wp.y >= pad.y - pad.h * 0.5 &&
          wp.y <= pad.y + pad.h * 0.5
        ) {
          hitPad = pad;
          break;
        }
      }

      if (hitPad) {
        this.hoveredPadId = hitPad.id;
        this.hoverCore = false;
        if (this.canvas) this.canvas.style.cursor = "pointer";

        let info = {
          x: this.pointer.clientX,
          y: this.pointer.clientY,
          color: hitPad.color || "#38bdf8",
          title: "",
          badge: "",
          desc: "",
          effect: "",
          nextEffect: "",
          costText: "",
          costCls: "wt-cost-no",
          hint: "Walk onto plate"
        };

        if (hitPad.kind === "gen") {
          const owned = state.gens[hitPad.genId] || 0;
          const cost = this.hooks.getGenCost(hitPad.def, owned);
          const can = state.energy.gte(cost);
          const eachProd = new D(hitPad.def.baseProd).mul(computed.genOverclock).mul(computed.globalEnergyMult);
          const totProd = eachProd.mul(owned);
          info.color = can ? "#34d399" : "#38bdf8";
          info.title = hitPad.def.icon + " " + hitPad.def.name;
          info.badge = "OWNED ×" + fmt(owned, 0);
          info.desc = hitPad.def.desc;
          info.effect = "Each: +" + fmt(eachProd) + " ⚡/s";
          info.nextEffect = "Total output: " + fmt(totProd) + " ⚡/s";
          info.costText = fmt(cost) + " ⚡";
          info.costCls = can ? "wt-cost-ok" : "wt-cost-no";
          info.hint = can ? "Stand to rapid-buy!" : "Click plate to walk";
        } else if (hitPad.kind === "upg") {
          const map = hitPad.layer === "flux" ? state.fluxUpg
            : hitPad.layer === "prestige" ? state.prestigeUpg
            : hitPad.layer === "ascension" ? state.ascensionUpg
            : state.voidUpg;
          const lvl = map[hitPad.upgId] || 0;
          const maxed = lvl >= hitPad.def.maxLevel;
          const cost = this.hooks.getUpgCost(hitPad.def, lvl);
          const bal = hitPad.currency === "energy" ? state.energy
            : hitPad.currency === "pp" ? state.pp
            : hitPad.currency === "ac" ? state.ac
            : state.ve;
          const can = !maxed && bal.gte(cost);
          info.color = maxed ? "#fbbf24" : can ? "#34d399" : hitPad.color;
          info.title = hitPad.def.icon + " " + hitPad.def.name;
          info.badge = maxed ? "✓ MAXED" : ("Lv " + lvl + " / " + hitPad.def.maxLevel);
          info.desc = hitPad.def.desc;
          info.effect = "Current: " + hitPad.def.statText(lvl);
          if (!maxed) info.nextEffect = "Next Lv: " + hitPad.def.statText(lvl + 1);
          info.costText = maxed ? "MAX LEVEL" : (fmt(cost) + " " + curIcon(hitPad.currency));
          info.costCls = maxed ? "wt-cost-max" : can ? "wt-cost-ok" : "wt-cost-no";
          info.hint = maxed ? "Fully upgraded" : can ? "Stand to upgrade!" : "Click plate to walk";
        } else if (hitPad.kind === "altar") {
          const unlocked = this.hooks.isAltarUnlocked(hitPad.def);
          const bulk = this.hooks.getRuneBulk();
          const bal = hitPad.def.currency === "energy" ? state.energy : hitPad.def.currency === "pp" ? state.pp : state.ac;
          const can = unlocked && bal.gte(hitPad.def.cost);
          const altarRunes = DATA.RUNES.filter(function (r) { return r.altar === hitPad.altarId; });
          const rarest = altarRunes[altarRunes.length - 1];
          const effOdds = rarest ? Math.max(1, Math.round(rarest.odds / computed.runeLuck)) : 0;
          info.color = hitPad.color;
          info.title = "◈ " + hitPad.def.name;
          info.badge = unlocked ? ("BULK ×" + bulk) : "LOCKED";
          info.desc = unlocked
            ? ("Stand on this pressure plate to continuously roll 1-in-N Roblox Runes! ALL discovered runes are permanently active at the same time and stack forever.")
            : ("Unlock requirement: " + hitPad.def.unlockDesc);
          if (rarest) {
            info.effect = "Top Rune: " + rarest.glyph + " " + rarest.name + " (" + this.hooks.fmtOdds(rarest.odds) + ")";
            info.nextEffect = "With " + computed.runeLuck.toFixed(2) + "× Luck: " + this.hooks.fmtOdds(effOdds);
          }
          info.costText = fmt(hitPad.def.cost, 0) + " " + curIcon(hitPad.def.currency) + " / roll";
          info.costCls = can ? "wt-cost-ok" : "wt-cost-no";
          info.hint = unlocked ? "Stand on plate to roll" : "Unlock via Upgrades";
        } else if (hitPad.kind === "egg") {
          const cost = this.hooks.getEggCost(hitPad.def);
          const bal = hitPad.def.currency === "energy" ? state.energy : hitPad.def.currency === "pp" ? state.pp : state.ac;
          const can = bal.gte(cost);
          const firstKitten = hitPad.eggId === "starlight_egg" && state.eggsHatched === 0;
          info.color = firstKitten ? "#fde047" : hitPad.color;
          info.title = hitPad.def.icon + " " + hitPad.def.name;
          info.badge = firstKitten ? "1ST HATCH!" : "PET EGG";
          info.desc = firstKitten
            ? "Your first hatch is GUARANTEED to be an adorable Stardust Kitten that follows you around the islands and wears Lootbox gear!"
            : "Stand on this incubator plate to hatch companion pets! Fuse 3 duplicates into Golden / Rainbow / Cosmic tiers.";
          const activePetCount = computed.equippedPets ? computed.equippedPets.length : 0;
          const maxPetSlots = computed.maxPetSlots || 3;
          info.effect = "Active Squad: " + activePetCount + " / " + maxPetSlots + " slots";
          if (hitPad.def.pool && hitPad.def.pool.length) {
            const petNames = hitPad.def.pool.map(function (entry) {
              const pid = entry.id || entry.petId;
              const pd = DATA.getPetDef(pid);
              return pd ? pd.name : pid;
            });
            info.nextEffect = "Contains: " + petNames.join(", ");
          }
          info.costText = fmt(cost, 0) + " " + curIcon(hitPad.def.currency);
          info.costCls = can ? "wt-cost-ok" : "wt-cost-no";
          info.hint = can ? "Stand to hatch!" : "Need more currency";
        } else if (hitPad.kind === "lootbox") {
          const bal = hitPad.def.currency === "energy" ? state.energy : hitPad.def.currency === "pp" ? state.pp : hitPad.def.currency === "ac" ? state.ac : state.ve;
          const can = bal.gte(hitPad.def.cost);
          info.color = hitPad.color;
          info.title = "🎁 " + hitPad.def.name;
          info.badge = "LOOTBOX ×" + this.hooks.getRuneBulk();
          info.desc = "Stand on this plate to unbox Pet Equipment (Collars, Claws, & Auras) for your Kitten & Pet Squad loadouts!";
          info.effect = "Box Luck: " + computed.lootLuck.toFixed(2) + "× · Auto-Salvage supported";
          info.costText = fmt(hitPad.def.cost, 0) + " " + curIcon(hitPad.def.currency);
          info.costCls = can ? "wt-cost-ok" : "wt-cost-no";
          info.hint = can ? "Stand to unbox!" : "Need more currency";
        } else if (hitPad.kind === "portal") {
          const t = hitPad.portalType;
          const pend = t === "prestige" ? computed.rawPendingPP.floor()
            : t === "ascension" ? computed.rawPendingAC.floor()
            : computed.rawPendingVE.floor();
          const pct = t === "prestige" ? computed.ppPassivePct
            : t === "ascension" ? computed.acPassivePct
            : computed.vePassivePct;
          const cLbl = t === "prestige" ? "PP" : t === "ascension" ? "AC" : "VE";
          const ready = pend.gte(1);
          info.color = hitPad.color;
          info.title = t === "prestige" ? "✦ Prestige Portal" : t === "ascension" ? "❖ Ascension Portal" : "◎ Singularity Portal";
          info.badge = ready ? ("+" + fmt(pend, 0) + " " + cLbl) : "LOCKED";
          info.desc = t === "prestige"
            ? "Resets Layer 1 Flux & Generators for Prestige Points (PP). Keeps Pets, Gear, & Runes! Unlocks L1 Auto-Buy & % per second PP."
            : t === "ascension"
              ? "Resets Flux & Prestige for Ascension Crystals (AC). Unlocks Prestige Auto-Buy, Auto-Prestige, Bulk ×25, & % per second AC."
              : "Resets Layers 1–3 for Void Essence (VE). Unlocks Ascension Auto-Buy, Auto-Ascend, Slot VI, & exponential multipliers.";
          info.effect = "Pending Gain: +" + fmt(pend, 0) + " " + cLbl;
          info.nextEffect = "Passive Rate: +" + pct.toFixed(1) + "%/s";
          info.costText = ready ? "HOLD 0.9s ON PLATE" : (t === "prestige" ? "Requires 12.0K ⚡" : t === "ascension" ? "Requires 1.20K PP" : "Requires 1.00K AC");
          info.costCls = ready ? "wt-cost-ok" : "wt-cost-no";
          info.hint = "Safe 0.9s hold charge";
        } else if (hitPad.kind === "bulk_toggle") {
          info.color = "#38bdf8";
          info.title = "⚡ Bulk Mode Toggle";
          info.badge = "×" + this.hooks.getRuneBulk();
          info.desc = "Cycles your Rune Altar & Lootbox bulk opening count (×1 → ×5 → ×25 once unlocked via Ascension).";
          info.effect = "Current Bulk: ×" + this.hooks.getRuneBulk() + " per trigger";
          info.costText = "FREE";
          info.costCls = "wt-cost-ok";
          info.hint = "Step on plate to toggle";
        } else if (hitPad.kind === "modal") {
          info.color = hitPad.color;
          info.title = hitPad.title;
          info.badge = "TERMINAL";
          info.desc = "Stand on this terminal pad to open the " + hitPad.sub + " menu (or use the bottom hotbar anytime).";
          info.costText = "INTERACT";
          info.costCls = "wt-cost-ok";
          info.hint = "Step on plate to open";
        }

        this.hooks.onHoverChanged(info);
        return;
      }

      // Check Central Crystal Core hover
      const distCore = Math.hypot(wp.x - FLUX_CORE.x, wp.y - (FLUX_CORE.y - 16));
      if (distCore <= FLUX_CORE.clickR + 12) {
        this.hoveredPadId = null;
        this.hoverCore = true;
        if (this.canvas) this.canvas.style.cursor = "pointer";
        this.hooks.onHoverChanged({
          x: this.pointer.clientX,
          y: this.pointer.clientY,
          color: "#38bdf8",
          title: "✦ Crystal Flux Core",
          badge: "INTERACTIVE",
          desc: "Stand inside the glowing blue ring to auto-siphon Flux Energy, or click the crystal directly for bonus manual harvest bursts!",
          effect: "Harvest Power: +" + fmt(computed.clickPower) + " ⚡ per pulse/click",
          nextEffect: "Crit Chance: " + Math.round(computed.critChance * 100) + "% (×3.5 burst)",
          costText: "CLICK OR STAND NEAR",
          costCls: "wt-cost-ok",
          hint: "Center of Plaza"
        });
        return;
      }

      if (this.hoveredPadId !== null || this.hoverCore) {
        this.hoveredPadId = null;
        this.hoverCore = false;
        if (this.canvas) this.canvas.style.cursor = "default";
        this.hooks.onHoverChanged(null);
      }
    },

    setWalkTarget: function (wx, wy) {
      this.markFirstMove();
      const waypoints = computeWaypoints(this.player.x, this.player.y, wx, wy);
      this.player.waypoints = waypoints;
      const finalPt = waypoints[waypoints.length - 1];
      this.player.clickMarker = { x: finalPt.x, y: finalPt.y, life: 0.75, maxLife: 0.75 };
    },

    teleportTo: function (zoneId) {
      const isl = ISLANDS.find(function (z) { return z.id === zoneId; });
      if (!isl) return;
      this.markFirstMove();
      this.player.x = isl.spawnX;
      this.player.y = isl.spawnY;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.waypoints = [];
      this.player.activePadId = null;
      this.player.padCharge = 0;
      this.player.zone = isl.id;
      this.cam.x = isl.spawnX;
      this.cam.y = isl.spawnY;

      // Snap pets near player so they warp with you!
      const keys = Object.keys(this.petFollowers);
      for (let i = 0; i < keys.length; i++) {
        this.petFollowers[keys[i]].x = isl.spawnX + (Math.random() - 0.5) * 60;
        this.petFollowers[keys[i]].y = isl.spawnY + 34 + (Math.random() - 0.5) * 30;
      }

      this.spawnPillarAt(isl.spawnX, isl.spawnY, isl.color, "✦ " + isl.short.toUpperCase());
      this.spawnShockwave(isl.spawnX, isl.spawnY, isl.color, 130);
      if (AUDIO && AUDIO.playWarp) AUDIO.playWarp();
      if (this.hooks && this.hooks.onZoneChanged) this.hooks.onZoneChanged(isl.id);
    },

    handleMinimapClick: function (mx, my) {
      if (!this.miniCanvas) return;
      const mw = this.miniCanvas.width;
      const mh = this.miniCanvas.height;
      const worldW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
      const worldH = WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY;
      const wx = WORLD_BOUNDS.minX + (mx / mw) * worldW;
      const wy = WORLD_BOUNDS.minY + (my / mh) * worldH;
      const zoneId = findIslandAt(wx, wy);
      this.teleportTo(zoneId);
    },

    pulseCore: function (amt) {
      this.corePulse = Math.min(2.8, this.corePulse + amt);
    },

    shake: function (mag) {
      this.shakeMag = Math.max(this.shakeMag, mag);
    },

    spawnParticles: function (wx, wy, color, count) {
      for (let i = 0; i < count; i++) {
        if (this.particles.length > 260) this.particles.shift();
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 175;
        this.particles.push({
          x: wx,
          y: wy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          life: 0.4 + Math.random() * 0.45,
          maxLife: 0.85,
          r: 2 + Math.random() * 3.4,
          color: color
        });
      }
    },

    spawnFloatText: function (wx, wy, text, color, size) {
      if (this.floats.length > 36) this.floats.shift();
      this.floats.push({
        x: wx,
        y: wy,
        vy: -56 - Math.random() * 20,
        text: text,
        color: color || "#e0f2fe",
        size: size || 14,
        life: 1.15,
        maxLife: 1.15
      });
    },

    spawnPillarAt: function (wx, wy, color, label) {
      this.pillars.push({
        x: wx,
        y: wy,
        color: color,
        label: label || "",
        life: 2.35,
        maxLife: 2.35
      });
      this.spawnParticles(wx, wy, color, 26);
    },

    spawnAltarPillar: function (altarId, color, label) {
      const pad = this.pads.find(function (p) { return p.kind === "altar" && p.altarId === altarId; });
      if (pad) {
        this.spawnPillarAt(pad.pedX, pad.pedY, color, label);
      } else {
        this.spawnPillarAt(FLUX_CORE.x, FLUX_CORE.y, color, label);
      }
    },

    spawnLootPillar: function (boxId, color, label) {
      const pad = this.pads.find(function (p) { return p.kind === "lootbox" && p.boxId === boxId; });
      if (pad) {
        this.spawnPillarAt(pad.pedX, pad.pedY, color, label);
      } else {
        this.spawnPillarAt(this.player.x, this.player.y, color, label);
      }
    },

    spawnShockwave: function (wx, wy, color, maxR) {
      this.shockwaves.push({
        x: wx,
        y: wy,
        color: color,
        maxR: maxR || 420,
        life: 0.9,
        maxLife: 0.9
      });
    },

    spawnBeam: function (x1, y1, x2, y2, color) {
      this.beams.push({
        x1: x1, y1: y1, x2: x2, y2: y2,
        color: color,
        life: 0.24,
        maxLife: 0.24
      });
    },

    getPlayer: function () {
      return {
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        zone: this.player.zone,
        activePadId: this.player.activePadId
      };
    },

    getPads: function () {
      return this.pads;
    },

    getZones: function () {
      return ISLANDS;
    },

    // =========================================================================
    // SIMULATION UPDATE (AVATAR, PETS, PRESSURE PLATES, FX)
    // =========================================================================
    update: function (dt) {
      this.time += dt;
      this.corePulse = Math.max(0, this.corePulse - dt * 3.4);
      this.shakeMag = Math.max(0, this.shakeMag - dt * 28);

      this.updatePlayer(dt);
      this.updatePets(dt);
      this.updateCoreSiphon(dt);
      this.updatePressurePlates(dt);
      if (this.pointer.inside) this.updateHoverState();
      this.updateFx(dt);

      // Smooth damped camera follow & zoom
      const followRate = 1 - Math.exp(-8.5 * dt);
      this.cam.x += (this.player.x - this.cam.x) * followRate;
      this.cam.y += (this.player.y - this.cam.y) * followRate;
      const zoomRate = 1 - Math.exp(-12 * dt);
      this.cam.zoom += (this.cam.targetZoom - this.cam.zoom) * zoomRate;
    },

    updatePlayer: function (dt) {
      const p = this.player;
      let ix = 0;
      let iy = 0;
      if (this.keys.KeyW || this.keys.ArrowUp) iy -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) iy += 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) ix -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) ix += 1;

      const sprinting = !!(this.keys.ShiftLeft || this.keys.ShiftRight);
      const baseSpeed = sprinting ? 415 : 275;
      p.sprinting = sprinting && (ix !== 0 || iy !== 0);

      if (ix !== 0 || iy !== 0) {
        const len = Math.hypot(ix, iy);
        ix /= len;
        iy /= len;
        p.vx = ix * baseSpeed;
        p.vy = iy * baseSpeed;
        p.facingX = ix;
        p.facingY = iy;
      } else if (p.waypoints.length > 0) {
        const target = p.waypoints[0];
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 12) {
          p.waypoints.shift();
          p.vx *= 0.6;
          p.vy *= 0.6;
        } else {
          const spd = 330;
          p.vx = (dx / dist) * spd;
          p.vy = (dy / dist) * spd;
          p.facingX = dx / dist;
          p.facingY = dy / dist;
        }
      } else {
        // Crisp deceleration
        const damp = Math.exp(-16 * dt);
        p.vx *= damp;
        p.vy *= damp;
        if (Math.abs(p.vx) < 2) p.vx = 0;
        if (Math.abs(p.vy) < 2) p.vy = 0;
      }

      // Move with smooth wall sliding on island/bridge boundaries
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      if (isPointWalkable(nx, ny)) {
        p.x = nx;
        p.y = ny;
      } else if (isPointWalkable(nx, p.y)) {
        p.x = nx;
        p.vy = 0;
      } else if (isPointWalkable(p.x, ny)) {
        p.y = ny;
        p.vx = 0;
      } else {
        // Cancel stuck waypoint if blocked
        p.vx = 0;
        p.vy = 0;
        if (p.waypoints.length > 0) p.waypoints.shift();
      }

      // Jump physics
      if (p.z > 0 || p.vz > 0) {
        p.z += p.vz * dt;
        p.vz -= 1050 * dt;
        if (p.z <= 0) {
          p.z = 0;
          p.vz = 0;
          this.spawnParticles(p.x, p.y + 8, "rgba(186,230,253,0.7)", 5);
        }
      }

      // Walk stride animation + sprint dust trail
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 20) {
        p.stride += dt * (p.sprinting ? 16 : 11);
        if (p.sprinting && p.z < 2) {
          p.dustTimer += dt;
          if (p.dustTimer >= 0.055) {
            p.dustTimer = 0;
            this.particles.push({
              x: p.x + (Math.random() - 0.5) * 10,
              y: p.y + 10,
              vx: -p.facingX * 30 + (Math.random() - 0.5) * 20,
              vy: -p.facingY * 30 + (Math.random() - 0.5) * 20,
              life: 0.32,
              maxLife: 0.32,
              r: 3 + Math.random() * 2.5,
              color: "#7dd3fc"
            });
          }
        }
      } else {
        p.stride = 0;
      }

      if (p.clickMarker) {
        p.clickMarker.life -= dt;
        if (p.clickMarker.life <= 0) p.clickMarker = null;
      }

      // Zone detection
      const newZone = findIslandAt(p.x, p.y);
      if (newZone !== p.zone) {
        p.zone = newZone;
        if (this.hooks && this.hooks.onZoneChanged) {
          this.hooks.onZoneChanged(newZone);
        }
      }
    },

    updatePets: function (dt) {
      if (!this.hooks) return;
      const computed = this.hooks.getComputed();
      const activePets = (computed && computed.equippedPets) || [];
      const p = this.player;
      const backAngle = Math.atan2(-p.facingY, -p.facingX);
      const count = activePets.length;
      const liveUids = {};

      for (let i = 0; i < count; i++) {
        const pet = activePets[i];
        liveUids[pet.uid] = true;
        let f = this.petFollowers[pet.uid];
        if (!f) {
          f = {
            x: p.x + Math.cos(backAngle) * 46 + (Math.random() - 0.5) * 20,
            y: p.y + Math.sin(backAngle) * 46 + (Math.random() - 0.5) * 20,
            vx: 0,
            vy: 0,
            hopPhase: i * 1.15,
            zapTimer: i * 0.45
          };
          this.petFollowers[pet.uid] = f;
        }

        // Curved fan formation trailing behind the avatar!
        const spread = count === 1 ? 0 : ((i / (count - 1)) - 0.5) * Math.min(2.1, 0.55 * count);
        const row = i >= 3 ? 1 : 0;
        const radius = 56 + row * 38;
        const ang = backAngle + spread;
        const tx = p.x + Math.cos(ang) * radius;
        const ty = p.y + Math.sin(ang) * radius;

        // Spring-damped follow
        const stiffness = 14;
        const damping = 5.4;
        f.vx += (tx - f.x) * stiffness * dt;
        f.vy += (ty - f.y) * stiffness * dt;
        const damp = Math.exp(-damping * dt);
        f.vx *= damp;
        f.vy *= damp;
        f.x += f.vx * dt;
        f.y += f.vy * dt;

        const spd = Math.hypot(f.vx, f.vy);
        f.hopPhase += dt * (spd > 25 ? 11.5 : 4.2);

        // If near the Central Flux Core, pets fire periodic energy beams into the Core!
        const distToCore = Math.hypot(f.x - FLUX_CORE.x, f.y - FLUX_CORE.y);
        if (distToCore < 220) {
          f.zapTimer += dt;
          if (f.zapTimer >= 2.1) {
            f.zapTimer = 0;
            const def = DATA.getPetDef(pet.defId);
            const claws = this.hooks.getGearByUid(pet.gear.claws);
            const col = claws ? DATA.RARITIES[claws.rarity].color : (def ? def.colors.accent : "#38bdf8");
            this.spawnBeam(f.x, f.y - 10, FLUX_CORE.x, FLUX_CORE.y - 14, col);
            this.pulseCore(0.28);
            this.spawnParticles(FLUX_CORE.x, FLUX_CORE.y - 10, col, 4);
          }
        }
      }

      // Clean up unequipped followers
      const existing = Object.keys(this.petFollowers);
      for (let i = 0; i < existing.length; i++) {
        if (!liveUids[existing[i]]) delete this.petFollowers[existing[i]];
      }
    },

    updateCoreSiphon: function (dt) {
      if (!this.hooks) return;
      const p = this.player;
      const dist = Math.hypot(p.x - FLUX_CORE.x, p.y - FLUX_CORE.y);
      if (dist <= FLUX_CORE.siphonR && !p.activePadId) {
        p.siphonTimer += dt;
        if (p.siphonTimer >= 0.22) {
          p.siphonTimer = 0;
          this.spawnBeam(p.x, p.y - 22 - p.z, FLUX_CORE.x, FLUX_CORE.y - 14, "#38bdf8");
          if (this.hooks.onCoreSiphon) {
            this.hooks.onCoreSiphon(FLUX_CORE.x + (Math.random() - 0.5) * 30, FLUX_CORE.y - 24);
          }
        }
      } else {
        p.siphonTimer = 0.14;
      }
    },

    updatePressurePlates: function (dt) {
      if (!this.hooks) return;
      const p = this.player;
      const state = this.hooks.getState();
      const computed = this.hooks.getComputed();

      // Detect which pad the player is standing on
      let standingPad = null;
      for (let i = 0; i < this.pads.length; i++) {
        const pad = this.pads[i];
        const inside =
          p.x >= pad.x - pad.w * 0.5 &&
          p.x <= pad.x + pad.w * 0.5 &&
          p.y >= pad.y - pad.h * 0.5 &&
          p.y <= pad.y + pad.h * 0.5;
        if (inside) standingPad = pad;

        // Smooth physical depression animation
        const targetDep = inside ? 1 : 0;
        pad.depress += (targetDep - pad.depress) * Math.min(1, dt * 16);
      }

      if (!standingPad) {
        if (p.activePadId !== null) {
          p.activePadId = null;
          p.padHoldTimer = 0;
          p.padActionTimer = 0;
          p.padCharge = 0;
          p.padTriggeredOnce = false;
        }
        // Check if standing in Core Siphon Ring for contextual prompt
        const distCore = Math.hypot(p.x - FLUX_CORE.x, p.y - FLUX_CORE.y);
        if (distCore <= FLUX_CORE.siphonR) {
          this.hooks.onPromptChanged({
            title: "⚡ FLUX CORE SIPHON RING",
            detail: "Siphoning +" + this.hooks.fmt(computed.clickPower) + " ⚡/pulse • Click the Core for extra burst clicks!",
            color: "#38bdf8",
            progress: (p.siphonTimer / 0.22),
            active: true
          });
        } else {
          this.hooks.onPromptChanged(null);
        }
        return;
      }

      // Stepped onto a new pad!
      const justEntered = p.activePadId !== standingPad.id;
      if (justEntered) {
        p.activePadId = standingPad.id;
        p.padHoldTimer = 0;
        p.padActionTimer = 0;
        p.padCharge = 0;
        p.padTriggeredOnce = false;
        if (AUDIO && AUDIO.playPlateStep) AUDIO.playPlateStep();
        this.spawnParticles(standingPad.x, standingPad.y, standingPad.color, 6);
      }

      p.padHoldTimer += dt;
      let prompt = null;

      if (standingPad.kind === "gen") {
        const owned = state.gens[standingPad.genId] || 0;
        const cost = this.hooks.getGenCost(standingPad.def, owned);
        const can = state.energy.gte(cost);
        if (justEntered) {
          if (this.hooks.onBuyGenerator(standingPad.genId)) {
            if (AUDIO && AUDIO.playPadPop) AUDIO.playPadPop();
            this.spawnParticles(standingPad.x, standingPad.y, "#34d399", 10);
            this.spawnFloatText(standingPad.x, standingPad.y - 24, "+1 " + standingPad.def.name, "#6ee7b7", 13);
          }
          p.padActionTimer = 0;
        } else {
          p.padActionTimer += dt;
          if (p.padActionTimer >= 0.18) {
            p.padActionTimer = 0;
            if (this.hooks.onBuyGenerator(standingPad.genId)) {
              if (AUDIO && AUDIO.playPadPop) AUDIO.playPadPop();
              this.spawnParticles(standingPad.x, standingPad.y, "#34d399", 7);
              this.spawnFloatText(standingPad.x, standingPad.y - 24, "+1 " + standingPad.def.name, "#6ee7b7", 12);
            }
          }
        }
        p.padCharge = can ? Math.min(1, p.padActionTimer / 0.18) : 0;
        prompt = {
          title: standingPad.def.icon + " " + standingPad.def.name.toUpperCase() + " (×" + this.hooks.fmt(state.gens[standingPad.genId] || 0, 0) + ")",
          detail: can
            ? "Rapid-buying while standing! Cost: " + this.hooks.fmt(this.hooks.getGenCost(standingPad.def, state.gens[standingPad.genId] || 0)) + " ⚡"
            : "Need " + this.hooks.fmt(this.hooks.getGenCost(standingPad.def, state.gens[standingPad.genId] || 0)) + " ⚡ — " + standingPad.def.desc,
          color: can ? "#34d399" : "#94a3b8",
          progress: p.padCharge,
          active: true
        };
      } else if (standingPad.kind === "upg") {
        const map = standingPad.layer === "flux" ? state.fluxUpg
          : standingPad.layer === "prestige" ? state.prestigeUpg
          : standingPad.layer === "ascension" ? state.ascensionUpg
          : state.voidUpg;
        const lvl = map[standingPad.upgId] || 0;
        const maxed = lvl >= standingPad.def.maxLevel;
        const cost = this.hooks.getUpgCost(standingPad.def, lvl);
        const bal = standingPad.currency === "energy" ? state.energy
          : standingPad.currency === "pp" ? state.pp
          : standingPad.currency === "ac" ? state.ac
          : state.ve;
        const can = !maxed && bal.gte(cost);

        if (!maxed) {
          if (justEntered) {
            if (this.hooks.onBuyUpgrade(standingPad.layer, standingPad.upgId)) {
              if (AUDIO && AUDIO.playPadPop) AUDIO.playPadPop();
              this.spawnParticles(standingPad.x, standingPad.y, "#34d399", 12);
              this.spawnFloatText(standingPad.x, standingPad.y - 26, standingPad.def.name + " Lv." + (lvl + 1) + "!", "#6ee7b7", 13);
            }
            p.padActionTimer = 0;
          } else {
            p.padActionTimer += dt;
            if (p.padActionTimer >= 0.18) {
              p.padActionTimer = 0;
              if (this.hooks.onBuyUpgrade(standingPad.layer, standingPad.upgId)) {
                if (AUDIO && AUDIO.playPadPop) AUDIO.playPadPop();
                this.spawnParticles(standingPad.x, standingPad.y, "#34d399", 8);
                this.spawnFloatText(standingPad.x, standingPad.y - 26, standingPad.def.name + " Lv." + ((map[standingPad.upgId] || 0)) + "!", "#6ee7b7", 12);
              }
            }
          }
        }
        const curLvl = map[standingPad.upgId] || 0;
        const curMax = curLvl >= standingPad.def.maxLevel;
        const curCost = this.hooks.getUpgCost(standingPad.def, curLvl);
        p.padCharge = (!curMax && can) ? Math.min(1, p.padActionTimer / 0.18) : 0;
        prompt = {
          title: standingPad.def.icon + " " + standingPad.def.name.toUpperCase() + " (Lv " + curLvl + "/" + standingPad.def.maxLevel + ")",
          detail: curMax
            ? "✓ MAXED — " + standingPad.def.statText(curLvl)
            : (can ? "Upgrading! " : "Cost: " + this.hooks.fmt(curCost) + " " + this.hooks.currencyIcon(standingPad.currency) + " • ") + standingPad.def.desc,
          color: curMax ? "#fbbf24" : can ? "#34d399" : standingPad.color,
          progress: p.padCharge,
          active: true
        };
      } else if (standingPad.kind === "altar") {
        const unlocked = this.hooks.isAltarUnlocked(standingPad.def);
        const bulk = this.hooks.getRuneBulk();
        const interval = Math.max(0.22, 0.58 / Math.pow(computed.autoSpeedMult, 0.55));
        const bal = standingPad.def.currency === "energy" ? state.energy
          : standingPad.def.currency === "pp" ? state.pp
          : state.ac;
        const canAfford = unlocked && bal.gte(standingPad.def.cost);

        if (canAfford) {
          p.padActionTimer += dt;
          p.padCharge = Math.min(1, p.padActionTimer / interval);
          if (p.padActionTimer >= interval) {
            p.padActionTimer = 0;
            const res = this.hooks.onRollAltar(standingPad.altarId, bulk);
            if (res && res.actual > 0 && res.bestRune) {
              const rCol = DATA.RARITIES[res.bestRune.rarity].color;
              this.spawnParticles(standingPad.pedX, standingPad.pedY, rCol, res.bestRune.odds >= 35 ? 24 : 10);
              this.spawnFloatText(
                standingPad.pedX,
                standingPad.pedY - 46,
                this.hooks.fmtOdds(res.bestRune.odds) + " · " + res.bestRune.name + (res.actual > 1 ? " (×" + res.actual + ")" : "") + "!",
                rCol,
                res.bestRune.odds >= 100 ? 16 : 13
              );
              if (res.bestRune.odds >= 100) {
                this.spawnPillarAt(standingPad.pedX, standingPad.pedY, rCol, res.bestRune.glyph + " " + res.bestRune.name + " (" + this.hooks.fmtOdds(res.bestRune.odds) + ")");
                if (res.bestRune.rarity === "mythic" || res.bestRune.rarity === "legendary") {
                  this.shake(res.bestRune.rarity === "mythic" ? 11 : 6);
                }
              } else if (res.bestRune.odds >= 12) {
                this.spawnPillarAt(standingPad.pedX, standingPad.pedY, rCol, res.bestRune.glyph + " " + res.bestRune.name);
              }
            }
          }
        } else {
          p.padCharge = 0;
          p.padActionTimer = 0;
        }
        prompt = {
          title: "◈ " + standingPad.def.name.toUpperCase() + (unlocked ? "" : " (LOCKED)"),
          detail: !unlocked
            ? "🔒 " + standingPad.def.unlockDesc
            : canAfford
              ? "Standing on " + standingPad.def.name + " — Rolling ×" + bulk + " Runes... (Luck " + computed.runeLuck.toFixed(2) + "×)"
              : "Need " + this.hooks.fmt(standingPad.def.cost, 0) + " " + this.hooks.currencyIcon(standingPad.def.currency) + " per roll (Luck " + computed.runeLuck.toFixed(2) + "×)",
          color: standingPad.color,
          progress: p.padCharge,
          active: true
        };
      } else if (standingPad.kind === "bulk_toggle") {
        if (justEntered) {
          const newBulk = this.hooks.cycleRuneBulk();
          if (AUDIO && AUDIO.playPadPop) AUDIO.playPadPop();
          this.spawnParticles(standingPad.x, standingPad.y, "#38bdf8", 12);
          this.spawnFloatText(standingPad.x, standingPad.y - 28, "Bulk Mode: ×" + newBulk, "#7dd3fc", 15);
        }
        p.padCharge = 0;
        const curBulk = this.hooks.getRuneBulk();
        prompt = {
          title: "⚡ RUNE & CRATE BULK TOGGLE — ×" + curBulk,
          detail: "Step off & back on to cycle ×1 / ×5" + (computed.hasBulk25 ? " / ×25" : " (Unlock ×25 in Ascension)"),
          color: "#38bdf8",
          progress: 0,
          active: true
        };
      } else if (standingPad.kind === "egg") {
        const cost = this.hooks.getEggCost(standingPad.def);
        const bal = standingPad.def.currency === "energy" ? state.energy
          : standingPad.def.currency === "pp" ? state.pp
          : state.ac;
        const canAfford = bal.gte(cost);
        const interval = 0.65;

        if (canAfford) {
          p.padActionTimer += dt;
          p.padCharge = Math.min(1, p.padActionTimer / interval);
          if (p.padActionTimer >= interval) {
            p.padActionTimer = 0;
            const res = this.hooks.onHatchEgg(standingPad.eggId);
            if (res && res.hatched > 0 && res.bestPetDef) {
              const rCol = DATA.RARITIES[res.bestPetDef.rarity].color;
              this.spawnPillarAt(standingPad.x, standingPad.y - 16, rCol, "🐱 " + res.bestPetDef.name + "!");
              this.spawnShockwave(standingPad.x, standingPad.y, rCol, 180);
              this.spawnFloatText(standingPad.x, standingPad.y - 45, "Hatched " + res.bestPetDef.name + "!", rCol, 16);
            }
          }
        } else {
          p.padCharge = 0;
          p.padActionTimer = 0;
        }
        const isFirstKitten = standingPad.eggId === "starlight_egg" && state.eggsHatched === 0;
        prompt = {
          title: standingPad.def.icon + " " + standingPad.def.name.toUpperCase() + (isFirstKitten ? " — GUARANTEED KITTEN!" : ""),
          detail: canAfford
            ? "Hatching! Cost: " + this.hooks.fmt(cost, 0) + " " + this.hooks.currencyIcon(standingPad.def.currency)
            : "Need " + this.hooks.fmt(cost, 0) + " " + this.hooks.currencyIcon(standingPad.def.currency) + " — " + standingPad.def.desc,
          color: standingPad.color,
          progress: p.padCharge,
          active: true
        };
      } else if (standingPad.kind === "lootbox") {
        const bulk = this.hooks.getRuneBulk();
        const bal = standingPad.def.currency === "energy" ? state.energy
          : standingPad.def.currency === "pp" ? state.pp
          : standingPad.def.currency === "ac" ? state.ac
          : state.ve;
        const canAfford = bal.gte(standingPad.def.cost);
        const interval = Math.max(0.28, 0.68 / Math.pow(computed.autoSpeedMult, 0.5));

        if (canAfford) {
          p.padActionTimer += dt;
          p.padCharge = Math.min(1, p.padActionTimer / interval);
          if (p.padActionTimer >= interval) {
            p.padActionTimer = 0;
            const res = this.hooks.onOpenLootbox(standingPad.boxId, bulk);
            if (res && res.opened > 0 && res.bestItem) {
              const rInfo = DATA.RARITIES[res.bestItem.rarity];
              const rIdx = DATA.RARITY_ORDER.indexOf(res.bestItem.rarity);
              this.spawnParticles(standingPad.pedX, standingPad.pedY, rInfo.color, rIdx >= 3 ? 24 : 12);
              this.spawnFloatText(
                standingPad.pedX,
                standingPad.pedY - 40,
                "🎁 " + res.bestItem.name + " [" + rInfo.name + "]" + (res.opened > 1 ? " ×" + res.opened : ""),
                rInfo.color,
                rIdx >= 4 ? 16 : 13
              );
              if (rIdx >= 3) {
                this.spawnPillarAt(standingPad.pedX, standingPad.pedY, rInfo.color, "🎁 " + res.bestItem.name + " (" + rInfo.name + ")");
                if (rIdx >= 4) this.shake(rIdx === 5 ? 11 : 6);
              }
            }
          }
        } else {
          p.padCharge = 0;
          p.padActionTimer = 0;
        }
        prompt = {
          title: standingPad.def.icon + " " + standingPad.def.name.toUpperCase(),
          detail: canAfford
            ? "Unboxing ×" + bulk + " Crates... (Box Luck " + computed.lootLuck.toFixed(2) + "×)"
            : "Need " + this.hooks.fmt(standingPad.def.cost, 0) + " " + this.hooks.currencyIcon(standingPad.def.currency) + " — " + standingPad.def.desc,
          color: standingPad.color,
          progress: p.padCharge,
          active: true
        };
      } else if (standingPad.kind === "modal") {
        if (!p.padTriggeredOnce) {
          p.padActionTimer += dt;
          p.padCharge = Math.min(1, p.padActionTimer / 0.35);
          if (p.padActionTimer >= 0.35) {
            p.padTriggeredOnce = true;
            p.padCharge = 0;
            this.hooks.onOpenModal(standingPad.modal);
          }
        }
        prompt = {
          title: standingPad.title,
          detail: standingPad.sub + " — Hold briefly to open!",
          color: standingPad.color,
          progress: p.padCharge,
          active: true
        };
      } else if (standingPad.kind === "portal") {
        const type = standingPad.portalType;
        const pending = type === "prestige" ? computed.rawPendingPP.floor()
          : type === "ascension" ? computed.rawPendingAC.floor()
          : computed.rawPendingVE.floor();
        const ready = pending.gte(1);
        const labelCurr = type === "prestige" ? "PP" : type === "ascension" ? "AC" : "VE";
        const reqText = type === "prestige" ? "Need 12.0K run ⚡ Flux"
          : type === "ascension" ? "Need 1.20K run PP"
          : "Need 1.00K run AC";

        if (ready && !p.padTriggeredOnce) {
          p.padActionTimer += dt;
          p.padCharge = Math.min(1, p.padActionTimer / 0.9);
          if (p.padActionTimer >= 0.9) {
            p.padTriggeredOnce = true;
            p.padCharge = 0;
            let res = null;
            if (type === "prestige") res = this.hooks.onPrestige();
            else if (type === "ascension") res = this.hooks.onAscend();
            else res = this.hooks.onVoid();
            if (res && res.ok) {
              this.spawnShockwave(standingPad.x, standingPad.y, standingPad.color, 650);
              this.spawnPillarAt(standingPad.x, standingPad.y, standingPad.color, "+" + this.hooks.fmt(res.gain, 0) + " " + labelCurr + "!");
              this.shake(type === "void" ? 16 : type === "ascension" ? 13 : 10);
            }
          }
        } else {
          p.padCharge = 0;
          if (!ready) p.padActionTimer = 0;
        }
        const verb = type === "prestige" ? "Prestige" : type === "ascension" ? "Ascend" : "Converge Void";
        prompt = {
          title: (type === "prestige" ? "✦ PRESTIGE PORTAL" : type === "ascension" ? "❖ ASCENSION PORTAL" : "◎ SINGULARITY PORTAL"),
          detail: ready
            ? "Hold to " + verb + " for +" + this.hooks.fmt(pending, 0) + " " + labelCurr + "!"
            : reqText + " (Walk across safely — requires 0.9s hold when ready)",
          color: standingPad.color,
          progress: p.padCharge,
          active: true
        };
      }

      this.hooks.onPromptChanged(prompt);
    },

    updateFx: function (dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
      }
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const f = this.floats[i];
        f.life -= dt;
        if (f.life <= 0) {
          this.floats.splice(i, 1);
          continue;
        }
        f.y += f.vy * dt;
      }
      for (let i = this.pillars.length - 1; i >= 0; i--) {
        const pl = this.pillars[i];
        pl.life -= dt;
        if (pl.life <= 0) this.pillars.splice(i, 1);
      }
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.life -= dt;
        if (sw.life <= 0) this.shockwaves.splice(i, 1);
      }
      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.life -= dt;
        if (b.life <= 0) this.beams.splice(i, 1);
      }
    },

    // =========================================================================
    // FULL 2.5D RENDER PIPELINE
    // =========================================================================
    updateAndDraw: function (dt) {
      this.update(dt);
      if (this.ctx) {
        this.drawWorld(this.ctx);
      }
      if (this.miniCtx) {
        this.drawMinimap(this.miniCtx);
      }
    },

    drawWorld: function (ctx) {
      const w = this.w;
      const h = this.h;
      const state = this.hooks.getState();
      const computed = this.hooks.getComputed();

      // 1. Deep Cosmic Void Backdrop with Parallax Nebula & Stars
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.82);
      bg.addColorStop(0, "#14193f");
      bg.addColorStop(0.55, "#080b1f");
      bg.addColorStop(1, "#03050e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Soft Parallax Nebula Clouds
      this.drawParallaxNebula(ctx, w * 0.35 - this.cam.x * 0.1, h * 0.35 - this.cam.y * 0.1, 320, "rgba(139, 92, 246, 0.10)");
      this.drawParallaxNebula(ctx, w * 0.72 - this.cam.x * 0.12, h * 0.65 - this.cam.y * 0.12, 360, "rgba(56, 189, 248, 0.09)");
      this.drawParallaxNebula(ctx, w * 0.5 - this.cam.x * 0.08, h * 0.2 - this.cam.y * 0.08, 280, "rgba(244, 114, 182, 0.07)");

      // Parallax Stars
      this.drawParallaxStars(ctx, this.starsFar, 0.14);
      this.drawParallaxStars(ctx, this.starsNear, 0.28);

      // Apply Camera + Screen Shake Transform
      const sx = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag : 0;
      const sy = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag : 0;

      ctx.save();
      ctx.translate(w * 0.5 + sx, h * 0.5 + sy);
      ctx.scale(this.cam.zoom, this.cam.zoom);
      ctx.translate(-this.cam.x, -this.cam.y);

      // 2. Animated Energy Bridges (drawn beneath island neon lips)
      this.drawBridges(ctx);

      // 3. 2.5D Floating Islands (beveled cliff undersides, grid tiles, neon edges, floor signage)
      this.drawIslands(ctx);

      // 4. Floating Perimeter Crystals
      this.drawPerimeterCrystals(ctx);

      // 5. Glowing Floor Directional Guide Stripes
      this.drawFloorGuides(ctx);

      // 6. Central Flux Core Siphon Floor Ring
      this.drawCoreFloorRing(ctx, computed);

      // 7. Physical Pressure Plates & Floor Upgrade Buttons
      this.drawAllPads(ctx, state, computed);

      // 8. Click-to-Walk Destination Ring
      if (this.player.clickMarker) {
        const cm = this.player.clickMarker;
        const t = cm.life / cm.maxLife;
        ctx.save();
        ctx.strokeStyle = "#38bdf8";
        ctx.globalAlpha = t;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cm.x, cm.y, 10 + (1 - t) * 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 9. Depth-Sorted World Entities (Core, Pedestals, Avatar, Trailing Pets!)
      const renderables = [];

      // Central Crystal Flux Core
      renderables.push({
        y: FLUX_CORE.y,
        draw: function () { RuneWorld.drawCentralCrystalCore(ctx, state); }
      });

      // Rune Pedestals + Lootbox Pedestals + Egg Cradles
      for (let i = 0; i < this.pads.length; i++) {
        const pad = this.pads[i];
        if (pad.kind === "altar") {
          renderables.push({
            y: pad.pedY,
            draw: function () { RuneWorld.drawRunePedestal(ctx, pad, state, computed); }
          });
        } else if (pad.kind === "lootbox") {
          renderables.push({
            y: pad.pedY,
            draw: function () { RuneWorld.drawLootboxPedestal(ctx, pad, state); }
          });
        } else if (pad.kind === "egg") {
          renderables.push({
            y: pad.y - 36,
            draw: function () { RuneWorld.drawEggIncubatorProp(ctx, pad, state); }
          });
        }
      }

      // Trailing Equipped Pets!
      const activePets = (computed && computed.equippedPets) || [];
      for (let i = 0; i < activePets.length; i++) {
        const pet = activePets[i];
        const f = this.petFollowers[pet.uid];
        const def = DATA.getPetDef(pet.defId);
        if (!f || !def) continue;
        (function (petObj, defObj, fol, idx) {
          renderables.push({
            y: fol.y,
            draw: function () { RuneWorld.drawPetFollower(ctx, petObj, defObj, fol, idx); }
          });
        })(pet, def, f, i);
      }

      // Player Avatar
      renderables.push({
        y: this.player.y,
        draw: function () { RuneWorld.drawPlayerAvatar(ctx); }
      });

      renderables.sort(function (a, b) { return a.y - b.y; });
      for (let i = 0; i < renderables.length; i++) {
        renderables[i].draw();
      }

      // 10. Plasma Beams
      for (let i = 0; i < this.beams.length; i++) {
        const b = this.beams[i];
        const a = b.life / b.maxLife;
        ctx.save();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.92;
        ctx.lineWidth = 2.5 + a * 3;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.restore();
      }

      // 11. World-Space Floating Holographic Odds Boards (above Rune Pedestals!)
      for (let i = 0; i < this.pads.length; i++) {
        const pad = this.pads[i];
        if (pad.kind === "altar") {
          this.drawHolographicOddsBoard(ctx, pad, computed);
        }
      }

      // 12. Expanding Shockwaves
      for (let i = 0; i < this.shockwaves.length; i++) {
        const sw = this.shockwaves[i];
        const t = 1 - sw.life / sw.maxLife;
        const r = 20 + t * sw.maxR;
        ctx.save();
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.lineWidth = 4 + (1 - t) * 8;
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y, r, r * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 13. Dramatic Vertical Rarity Light Pillars
      for (let i = 0; i < this.pillars.length; i++) {
        const pl = this.pillars[i];
        const t = pl.life / pl.maxLife;
        const alpha = t < 0.25 ? t / 0.25 : 1;
        const pw = (24 + (1 - t) * 28) * alpha;
        ctx.save();
        const grad = ctx.createLinearGradient(pl.x - pw, 0, pl.x + pw, 0);
        grad.addColorStop(0, "transparent");
        grad.addColorStop(0.32, pl.color);
        grad.addColorStop(0.5, "#ffffff");
        grad.addColorStop(0.68, pl.color);
        grad.addColorStop(1, "transparent");
        ctx.globalAlpha = alpha * 0.78;
        ctx.fillStyle = grad;
        ctx.fillRect(pl.x - pw, pl.y - 540, pw * 2, 540);

        // Expanding base ring
        const rr = (1 - t) * 84 + 14;
        ctx.strokeStyle = pl.color;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        ctx.ellipse(pl.x, pl.y, rr, rr * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();

        if (pl.label) {
          ctx.globalAlpha = Math.min(1, alpha * 1.25);
          ctx.font = "800 14px 'Segoe UI', system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = pl.color;
          ctx.shadowBlur = 14;
          ctx.fillText(pl.label, pl.x, pl.y - 115 - (1 - t) * 42);
        }
        ctx.restore();
      }

      // 14. Particles
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 15. World-Space Floating Hologram Popups
      for (let i = 0; i < this.floats.length; i++) {
        const f = this.floats[i];
        ctx.save();
        ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.45);
        ctx.font = "800 " + f.size + "px ui-monospace, Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = f.color;
        ctx.shadowColor = "#020617";
        ctx.shadowBlur = 7;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }

      ctx.restore();
    },

    drawParallaxNebula: function (ctx, x, y, r, color) {
      const g = ctx.createRadialGradient(x, y, 8, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    },

    drawParallaxStars: function (ctx, list, factor) {
      const w = this.w;
      const h = this.h;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        let sx = (s.x - this.cam.x * factor) % (w + 160);
        let sy = (s.y - this.cam.y * factor) % (h + 160);
        if (sx < -40) sx += w + 160;
        if (sy < -40) sy += h + 160;
        const a = 0.28 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * s.speed + s.phase));
        ctx.globalAlpha = a;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },

    drawBridges: function (ctx) {
      for (let i = 0; i < BRIDGES.length; i++) {
        const br = BRIDGES[i];
        ctx.save();
        // Drop shadow into cosmic abyss
        ctx.fillStyle = "rgba(2, 4, 14, 0.55)";
        ctx.fillRect(br.x + 4, br.y + 16, br.w, br.h);

        // Glowing hard-light bridge deck
        ctx.fillStyle = "rgba(14, 22, 52, 0.88)";
        ctx.fillRect(br.x, br.y, br.w, br.h);

        // Translucent energy sheen
        ctx.fillStyle = br.color;
        ctx.globalAlpha = 0.14;
        ctx.fillRect(br.x, br.y, br.w, br.h);
        ctx.globalAlpha = 1;

        // Neon side rails
        ctx.strokeStyle = br.color;
        ctx.lineWidth = 3;
        ctx.shadowColor = br.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        if (br.dir === "h") {
          ctx.moveTo(br.x, br.y + 3); ctx.lineTo(br.x + br.w, br.y + 3);
          ctx.moveTo(br.x, br.y + br.h - 3); ctx.lineTo(br.x + br.w, br.y + br.h - 3);
        } else {
          ctx.moveTo(br.x + 3, br.y); ctx.lineTo(br.x + 3, br.y + br.h);
          ctx.moveTo(br.x + br.w - 3, br.y); ctx.lineTo(br.x + br.w - 3, br.y + br.h);
        }
        ctx.stroke();

        // Flowing animated energy pulses along the bridge
        ctx.shadowBlur = 0;
        ctx.strokeStyle = br.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.45;
        const offset = (this.time * 48) % 36;
        if (br.dir === "h") {
          for (let x = br.x + offset; x < br.x + br.w - 10; x += 36) {
            ctx.beginPath();
            ctx.moveTo(x, br.y + 18);
            ctx.lineTo(x + 12, br.y + br.h * 0.5);
            ctx.lineTo(x, br.y + br.h - 18);
            ctx.stroke();
          }
        } else {
          for (let y = br.y + offset; y < br.y + br.h - 10; y += 36) {
            ctx.beginPath();
            ctx.moveTo(br.x + 18, y);
            ctx.lineTo(br.x + br.w * 0.5, y + 12);
            ctx.lineTo(br.x + br.w - 18, y);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    },

    drawIslands: function (ctx) {
      for (let i = 0; i < ISLANDS.length; i++) {
        const isl = ISLANDS[i];
        ctx.save();

        // 1. Deep void shadow under floating island
        ctx.fillStyle = "rgba(1, 3, 12, 0.72)";
        roundRectPath(ctx, isl.x + 10, isl.y + 36, isl.w, isl.h, 28);
        ctx.fill();

        // 2. Extruded 2.5D stone/obsidian cliff slab
        ctx.fillStyle = isl.cliffColor;
        roundRectPath(ctx, isl.x, isl.y + 22, isl.w, isl.h, 26);
        ctx.fill();
        ctx.strokeStyle = isl.color;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;

        // 3. Top deck gradient
        const grad = ctx.createRadialGradient(
          isl.x + isl.w * 0.5, isl.y + isl.h * 0.45, 30,
          isl.x + isl.w * 0.5, isl.y + isl.h * 0.5, Math.max(isl.w, isl.h) * 0.65
        );
        grad.addColorStop(0, isl.surfaceA);
        grad.addColorStop(1, isl.surfaceB);
        ctx.fillStyle = grad;
        roundRectPath(ctx, isl.x, isl.y, isl.w, isl.h, 26);
        ctx.fill();

        // 4. Crisp glowing tile grid clipped inside island
        ctx.save();
        roundRectPath(ctx, isl.x + 3, isl.y + 3, isl.w - 6, isl.h - 6, 24);
        ctx.clip();
        ctx.strokeStyle = isl.gridColor;
        ctx.lineWidth = 1;
        const step = 48;
        ctx.beginPath();
        for (let gx = Math.ceil(isl.x / step) * step; gx < isl.x + isl.w; gx += step) {
          ctx.moveTo(gx, isl.y);
          ctx.lineTo(gx, isl.y + isl.h);
        }
        for (let gy = Math.ceil(isl.y / step) * step; gy < isl.y + isl.h; gy += step) {
          ctx.moveTo(isl.x, gy);
          ctx.lineTo(isl.x + isl.w, gy);
        }
        ctx.stroke();

        // Bold etched Zone Floor Title Banner
        ctx.font = "900 16px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = isl.color;
        ctx.globalAlpha = 0.36;
        ctx.fillText(isl.name, isl.x + isl.w * 0.5, isl.y + 32);
        ctx.restore();

        // 5. Crisp Neon Top Perimeter Rim
        ctx.strokeStyle = isl.color;
        ctx.lineWidth = 2.6;
        ctx.shadowColor = isl.color;
        ctx.shadowBlur = 12;
        roundRectPath(ctx, isl.x, isl.y, isl.w, isl.h, 26);
        ctx.stroke();

        ctx.restore();
      }
    },

    drawPerimeterCrystals: function (ctx) {
      for (let i = 0; i < this.crystals.length; i++) {
        const c = this.crystals[i];
        const bob = Math.sin(this.time * 2.1 + c.phase) * 7;
        const s = c.size;
        ctx.save();
        ctx.translate(c.x, c.y + bob);
        ctx.fillStyle = c.color;
        ctx.shadowColor = c.color;
        ctx.shadowBlur = 14;
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.35);
        ctx.lineTo(s * 0.72, 0);
        ctx.lineTo(0, s * 1.1);
        ctx.lineTo(-s * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.2);
        ctx.lineTo(s * 0.35, -s * 0.1);
        ctx.lineTo(0, s * 0.25);
        ctx.lineTo(-s * 0.35, -s * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    },

    drawFloorGuides: function (ctx) {
      const guides = [
        { x: 350,  y: 0,    text: "RUNE ALTARS →",   color: "#22d3ee" },
        { x: 0,    y: -292, text: "↑ PETS & CRATES", color: "#f472b6" },
        { x: -350, y: 0,    text: "← PRESTIGE",      color: "#c084fc" },
        { x: -210, y: 342,  text: "↓ SINGULARITY",   color: "#fb7185" },
        { x: -990, y: -306, text: "↑ ASCENSION",     color: "#fbbf24" },
        { x: -990, y: 318,  text: "↓ SINGULARITY",   color: "#fb7185" }
      ];
      ctx.save();
      ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < guides.length; i++) {
        const g = guides[i];
        ctx.fillStyle = "rgba(7, 11, 28, 0.78)";
        roundRectPath(ctx, g.x - 66, g.y - 12, 132, 24, 12);
        ctx.fill();
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = g.color;
        ctx.fillText(g.text, g.x, g.y + 0.5);
      }
      ctx.restore();
    },

    drawCoreFloorRing: function (ctx, computed) {
      const cx = FLUX_CORE.x;
      const cy = FLUX_CORE.y;
      const r = FLUX_CORE.siphonR;
      const eps = computed.energyPerSec instanceof D ? computed.energyPerSec : D.dZero;
      const epsLog = eps.gt(0) ? eps.add(1).log10().toNumber() : 0;
      const spin = 1 + Math.min(3, (Number.isFinite(epsLog) ? epsLog : 3) * 0.22);

      ctx.save();
      // Ambient floor glow
      const glow = ctx.createRadialGradient(cx, cy, 16, cx, cy, r * 1.18);
      glow.addColorStop(0, "rgba(56, 189, 248, 0.22)");
      glow.addColorStop(0.75, "rgba(139, 92, 246, 0.08)");
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // Rotating runic circles
      ctx.translate(cx, cy);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.lineWidth = 2.2;
      ctx.setLineDash([14, 10]);
      ctx.save();
      ctx.rotate(this.time * 0.45 * spin);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = "rgba(192, 132, 252, 0.38)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 8]);
      ctx.save();
      ctx.rotate(-this.time * 0.35 * spin);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);

      // Floor label
      ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(186, 230, 253, 0.8)";
      ctx.fillText("STAND TO SIPHON · CLICK CORE", 0, r - 14);
      ctx.restore();
    },

    drawAllPads: function (ctx, state, computed) {
      const fmt = this.hooks.fmt;
      const curIcon = this.hooks.currencyIcon;

      for (let i = 0; i < this.pads.length; i++) {
        const pad = this.pads[i];
        const x = pad.x - pad.w * 0.5;
        const y = pad.y - pad.h * 0.5;
        const dep = pad.depress * 5;
        const isStanding = this.player.activePadId === pad.id;
        const isHovered = this.hoveredPadId === pad.id;

        // Determine visual state (affordable green, dim slate, gold maxed, or themed neon)
        let rim = pad.color;
        let fillTop = "#172044";
        let fillBot = "#0d132e";
        let line1 = "";
        let line2 = "";
        let line3 = "";
        let pulseGlow = false;

        if (pad.kind === "gen") {
          const owned = state.gens[pad.genId] || 0;
          const cost = this.hooks.getGenCost(pad.def, owned);
          const can = state.energy.gte(cost);
          rim = can ? "#34d399" : "#475569";
          fillTop = can ? "#0f3636" : "#121830";
          fillBot = can ? "#071f24" : "#0b0f21";
          pulseGlow = can;
          line1 = pad.def.icon + " " + pad.def.name;
          line2 = "×" + fmt(owned, 0);
          line3 = fmt(cost) + " ⚡";
        } else if (pad.kind === "upg") {
          const map = pad.layer === "flux" ? state.fluxUpg
            : pad.layer === "prestige" ? state.prestigeUpg
            : pad.layer === "ascension" ? state.ascensionUpg
            : state.voidUpg;
          const lvl = map[pad.upgId] || 0;
          const maxed = lvl >= pad.def.maxLevel;
          const cost = this.hooks.getUpgCost(pad.def, lvl);
          const bal = pad.currency === "energy" ? state.energy
            : pad.currency === "pp" ? state.pp
            : pad.currency === "ac" ? state.ac
            : state.ve;
          const can = !maxed && bal.gte(cost);
          if (maxed) {
            rim = "#fbbf24";
            fillTop = "#3b2c10";
            fillBot = "#221807";
          } else if (can) {
            rim = "#34d399";
            fillTop = "#0f3834";
            fillBot = "#072021";
            pulseGlow = true;
          } else {
            rim = "#475569";
            fillTop = "#121830";
            fillBot = "#0b0f21";
          }
          line1 = pad.def.icon + " " + pad.def.name;
          line2 = maxed ? "✓ MAXED" : ("Lv " + lvl + "/" + pad.def.maxLevel);
          line3 = maxed ? "GOLD" : (fmt(cost) + " " + curIcon(pad.currency));
        } else if (pad.kind === "altar") {
          const unlocked = this.hooks.isAltarUnlocked(pad.def);
          const bal = pad.def.currency === "energy" ? state.energy : pad.def.currency === "pp" ? state.pp : state.ac;
          const can = unlocked && bal.gte(pad.def.cost);
          rim = !unlocked ? "#475569" : can ? pad.color : "#64748b";
          fillTop = !unlocked ? "#11162a" : can ? "#17254a" : "#121933";
          pulseGlow = can;
          line1 = unlocked ? "STAND TO ROLL" : "🔒 LOCKED";
          line2 = pad.def.name;
          line3 = unlocked ? (fmt(pad.def.cost, 0) + " " + curIcon(pad.def.currency) + " · ×" + this.hooks.getRuneBulk()) : pad.def.unlockDesc;
        } else if (pad.kind === "bulk_toggle") {
          rim = "#38bdf8";
          fillTop = "#12294a";
          line1 = "⚡ BULK MODE";
          line2 = "CURRENT: ×" + this.hooks.getRuneBulk();
          line3 = "Step to toggle";
        } else if (pad.kind === "egg") {
          const cost = this.hooks.getEggCost(pad.def);
          const bal = pad.def.currency === "energy" ? state.energy : pad.def.currency === "pp" ? state.pp : state.ac;
          const can = bal.gte(cost);
          const firstKitten = pad.eggId === "starlight_egg" && state.eggsHatched === 0;
          rim = firstKitten ? "#fde047" : (can ? pad.color : "#475569");
          fillTop = firstKitten ? "#3c1a47" : (can ? "#2b163d" : "#121830");
          pulseGlow = firstKitten || can;
          line1 = firstKitten ? "🐱 STAND TO HATCH KITTEN!" : (pad.def.icon + " " + pad.def.name);
          line2 = firstKitten ? "Guaranteed Stardust Kitten!" : "STAND TO HATCH";
          line3 = fmt(cost, 0) + " " + curIcon(pad.def.currency);
        } else if (pad.kind === "lootbox") {
          const bal = pad.def.currency === "energy" ? state.energy : pad.def.currency === "pp" ? state.pp : pad.def.currency === "ac" ? state.ac : state.ve;
          const can = bal.gte(pad.def.cost);
          rim = can ? pad.color : "#475569";
          fillTop = can ? "#201e44" : "#121830";
          pulseGlow = can;
          line1 = "STAND TO UNBOX";
          line2 = pad.def.name;
          line3 = fmt(pad.def.cost, 0) + " " + curIcon(pad.def.currency) + " · ×" + this.hooks.getRuneBulk();
        } else if (pad.kind === "modal") {
          rim = pad.color;
          fillTop = "#1b2148";
          line1 = pad.title;
          line2 = pad.sub;
          line3 = "STAND TO OPEN";
        } else if (pad.kind === "portal") {
          const t = pad.portalType;
          const pend = t === "prestige" ? computed.rawPendingPP.floor()
            : t === "ascension" ? computed.rawPendingAC.floor()
            : computed.rawPendingVE.floor();
          const pct = t === "prestige" ? computed.ppPassivePct
            : t === "ascension" ? computed.acPassivePct
            : computed.vePassivePct;
          const cLbl = t === "prestige" ? "PP" : t === "ascension" ? "AC" : "VE";
          const ready = pend.gte(1);
          rim = ready ? pad.color : "#475569";
          fillTop = ready ? "#281442" : "#13172c";
          pulseGlow = ready;
          line1 = t === "prestige" ? "✦ PRESTIGE PORTAL" : t === "ascension" ? "❖ ASCENSION PORTAL" : "◎ SINGULARITY PORTAL";
          line2 = ready ? ("+" + fmt(pend, 0) + " " + cLbl + " READY!") : (t === "prestige" ? "Need 12.0K ⚡" : t === "ascension" ? "Need 1.20K PP" : "Need 1.00K AC");
          line3 = pct > 0 ? ("Passive: +" + pct.toFixed(1) + "%/s") : "Hold 0.9s to Reset";
        }

        ctx.save();

        // Outer pulsing aura for affordable / ready / hovered pads
        if (pulseGlow || isStanding || isHovered) {
          const pulse = 0.25 + 0.2 * Math.sin(this.time * 4.5 + i);
          ctx.shadowColor = isHovered ? "#ffffff" : rim;
          ctx.shadowBlur = isStanding ? 22 : isHovered ? 18 : 12;
          ctx.strokeStyle = isHovered ? "#ffffff" : rim;
          ctx.globalAlpha = isStanding ? 0.95 : isHovered ? 0.9 : pulse + 0.35;
          ctx.lineWidth = isStanding ? 3 : isHovered ? 2.5 : 2;
          roundRectPath(ctx, x - 3, y - 3 + dep, pad.w + 6, pad.h + 6, 14);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.shadowBlur = 0;
        }

        // 2.5D Base Bevel (fixed to floor)
        ctx.fillStyle = "#060918";
        roundRectPath(ctx, x, y + 6, pad.w, pad.h, 12);
        ctx.fill();

        // Depressible Top Plate Cap
        const pGrad = ctx.createLinearGradient(x, y + dep, x, y + pad.h + dep);
        pGrad.addColorStop(0, fillTop);
        pGrad.addColorStop(1, fillBot);
        ctx.fillStyle = pGrad;
        roundRectPath(ctx, x, y + dep, pad.w, pad.h, 12);
        ctx.fill();

        // Plate Border
        ctx.strokeStyle = rim;
        ctx.lineWidth = isStanding ? 2.6 : 1.8;
        ctx.stroke();

        // Portal swirling vortex overlay
        if (pad.kind === "portal") {
          ctx.save();
          ctx.translate(pad.x, pad.y + dep);
          ctx.rotate(this.time * 1.4);
          ctx.strokeStyle = pad.color;
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = 2;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.ellipse(0, 0, pad.w * 0.42, pad.h * 0.38, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Crisp Button Typography
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const cy = pad.y + dep;
        ctx.font = "800 10.5px 'Segoe UI', system-ui, sans-serif";
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(this.truncateText(line1, pad.w - 12), pad.x, cy - 16);

        ctx.font = "700 10px ui-monospace, Consolas, monospace";
        ctx.fillStyle = rim;
        ctx.fillText(this.truncateText(line2, pad.w - 12), pad.x, cy + 1);

        ctx.font = "800 10.5px ui-monospace, Consolas, monospace";
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(this.truncateText(line3, pad.w - 12), pad.x, cy + 17);

        ctx.restore();
      }
    },

    truncateText: function (str, maxW) {
      const maxChars = Math.max(8, Math.floor(maxW / 6.3));
      if (str.length <= maxChars) return str;
      return str.slice(0, maxChars - 1) + "…";
    },

    // =========================================================================
    // WORLD PROPS: CORE, RUNE PEDESTALS, LOOTBOXES, EGGS, HOLOGRAM BOARDS
    // =========================================================================
    drawCentralCrystalCore: function (ctx, state) {
      const cx = FLUX_CORE.x;
      const cy = FLUX_CORE.y;
      const breathe = 1 + Math.sin(this.time * 2.8) * 0.05 + this.corePulse * 0.14;
      const r = 38 * breathe;
      const bob = Math.sin(this.time * 2.4) * 6;

      ctx.save();
      // Stone Pedestal Base
      ctx.fillStyle = "#0b1128";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 42, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Core Glow
      const auraCol = state.totalVE.gt(0) ? "rgba(251, 113, 133, 0.36)"
        : state.totalAC.gt(0) ? "rgba(251, 191, 36, 0.34)"
        : state.totalPP.gt(0) ? "rgba(192, 132, 252, 0.34)"
        : "rgba(56, 189, 248, 0.36)";
      const g = ctx.createRadialGradient(cx, cy - 28 + bob, 6, cx, cy - 28 + bob, r * 2.1);
      g.addColorStop(0, auraCol);
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy - 28 + bob, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Floating Faceted Crystal Octahedron
      ctx.translate(cx, cy - 30 + bob);
      ctx.rotate(Math.sin(this.time * 1.1) * 0.08);
      const cg = ctx.createLinearGradient(-r, -r, r, r);
      if (state.totalVE.gt(0)) {
        cg.addColorStop(0, "#fda4af"); cg.addColorStop(0.5, "#e879f9"); cg.addColorStop(1, "#38bdf8");
      } else if (state.totalAC.gt(0)) {
        cg.addColorStop(0, "#fef08a"); cg.addColorStop(0.5, "#fbbf24"); cg.addColorStop(1, "#c084fc");
      } else {
        cg.addColorStop(0, "#bae6fd"); cg.addColorStop(0.5, "#38bdf8"); cg.addColorStop(1, "#a855f7");
      }
      ctx.fillStyle = cg;
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = 24 + this.corePulse * 14;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.24);
      ctx.lineTo(r * 0.82, -r * 0.18);
      ctx.lineTo(r * 0.58, r * 0.72);
      ctx.lineTo(0, r * 1.18);
      ctx.lineTo(-r * 0.58, r * 0.72);
      ctx.lineTo(-r * 0.82, -r * 0.18);
      ctx.closePath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,0.34)";
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 0.4, -r * 0.08);
      ctx.lineTo(0, r * 0.34);
      ctx.lineTo(-r * 0.4, -r * 0.08);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.24); ctx.lineTo(0, r * 1.18);
      ctx.moveTo(-r * 0.82, -r * 0.18); ctx.lineTo(r * 0.82, -r * 0.18);
      ctx.stroke();

      ctx.restore();
    },

    drawRunePedestal: function (ctx, pad, state) {
      const px = pad.pedX;
      const py = pad.pedY;
      const unlocked = this.hooks.isAltarUnlocked(pad.def);
      const bob = Math.sin(this.time * 2.5 + px * 0.01) * 6;

      ctx.save();
      ctx.globalAlpha = unlocked ? 1 : 0.45;

      // Pedestal shadow & glow
      const g = ctx.createRadialGradient(px, py + 8, 6, px, py + 8, 56);
      g.addColorStop(0, pad.color);
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.globalAlpha = unlocked ? 0.35 : 0.1;
      ctx.beginPath();
      ctx.ellipse(px, py + 8, 56, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = unlocked ? 1 : 0.45;

      // Towering 2.5D Obelisk Plinth
      ctx.fillStyle = "#121a3a";
      ctx.strokeStyle = pad.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px - 34, py + 12);
      ctx.lineTo(px - 24, py - 44);
      ctx.lineTo(px + 24, py - 44);
      ctx.lineTo(px + 34, py + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Engraved vertical glow vein
      ctx.strokeStyle = pad.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py - 34);
      ctx.lineTo(px, py + 2);
      ctx.stroke();

      // Floating Glowing Rune Crystal
      ctx.translate(px, py - 68 + bob);
      ctx.fillStyle = pad.color;
      ctx.shadowColor = pad.color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 18);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    },

    drawHolographicOddsBoard: function (ctx, pad, computed) {
      const px = pad.pedX;
      const py = pad.pedY - 126;
      const dist = Math.hypot(this.player.x - pad.x, this.player.y - pad.y);
      const near = dist < 340;
      const runes = pad.def.runes.map(function (id) { return DATA.getRuneDef(id); });
      const top3 = [runes[runes.length - 1], runes[runes.length - 2], runes[runes.length - 3]];
      const bw = near ? 196 : 168;
      const bh = near ? 86 : 64;
      const floatY = Math.sin(this.time * 2.1 + px * 0.02) * 3;

      ctx.save();
      ctx.translate(px, py + floatY);

      // Translucent Hologram Card
      ctx.fillStyle = "rgba(8, 13, 34, 0.86)";
      ctx.strokeStyle = pad.color;
      ctx.lineWidth = near ? 2 : 1.3;
      ctx.shadowColor = pad.color;
      ctx.shadowBlur = near ? 14 : 6;
      roundRectPath(ctx, -bw * 0.5, -bh * 0.5, bw, bh, 10);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Header
      ctx.textAlign = "center";
      ctx.font = "800 10.5px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = pad.color;
      ctx.fillText(pad.def.short.toUpperCase() + " · " + pad.def.name.toUpperCase(), 0, -bh * 0.5 + 14);

      // Top Rarest Runes + Live Luck-boosted Odds!
      const rows = near ? top3 : top3.slice(0, 2);
      ctx.font = "700 9.5px ui-monospace, Consolas, monospace";
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const eff = Math.max(1.25, r.odds / (computed.runeLuck || 1));
        const rCol = DATA.RARITIES[r.rarity].color;
        ctx.fillStyle = rCol;
        const txt = near
          ? (r.glyph + " " + r.name + " · " + this.hooks.fmtOdds(eff))
          : (r.glyph + " " + this.hooks.fmtOdds(r.odds));
        ctx.fillText(txt, 0, -bh * 0.5 + 32 + i * 16);
      }

      if (near) {
        ctx.font = "700 8.5px ui-monospace, Consolas, monospace";
        ctx.fillStyle = "#94a3b8";
        ctx.fillText("Live Luck: " + (computed.runeLuck || 1).toFixed(2) + "×", 0, bh * 0.5 - 9);
      }
      ctx.restore();
    },

    drawLootboxPedestal: function (ctx, pad) {
      const px = pad.pedX;
      const py = pad.pedY;
      const isActive = this.player.activePadId === pad.id;
      const shakeX = isActive ? Math.sin(this.time * 42) * 3 : 0;
      const bob = Math.sin(this.time * 2.8 + px * 0.015) * 5;

      ctx.save();
      // Glow plinth
      ctx.fillStyle = "#12193a";
      ctx.strokeStyle = pad.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, py + 12, 34, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Stylized 2.5D Floating Lootbox Crate
      ctx.translate(px + shakeX, py - 24 + bob);
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = pad.color;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = pad.color;
      ctx.shadowBlur = isActive ? 22 : 12;
      roundRectPath(ctx, -22, -20, 44, 38, 8);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Crate lid strap & latch
      ctx.fillStyle = pad.color;
      ctx.fillRect(-22, -5, 44, 5);
      ctx.fillRect(-5, -20, 10, 38);
      ctx.fillStyle = "#fef08a";
      roundRectPath(ctx, -6, -8, 12, 11, 3);
      ctx.fill();

      ctx.restore();
    },

    drawEggIncubatorProp: function (ctx, pad, state) {
      const ex = pad.x;
      const ey = pad.y - 44;
      const firstKitten = pad.eggId === "starlight_egg" && state.eggsHatched === 0;
      const wobble = Math.sin(this.time * (firstKitten ? 6.5 : 3.2) + ex) * (firstKitten ? 0.14 : 0.06);
      const bob = Math.sin(this.time * 3.0 + ex) * 5;

      ctx.save();
      ctx.translate(ex, ey + bob);
      ctx.rotate(wobble);

      // Glowing Egg Shape
      ctx.fillStyle = pad.color;
      ctx.shadowColor = firstKitten ? "#fde047" : pad.color;
      ctx.shadowBlur = firstKitten ? 24 : 14;
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Cute star spots on egg
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.arc(-5, -6, 3.2, 0, Math.PI * 2);
      ctx.arc(6, 2, 2.6, 0, Math.PI * 2);
      ctx.arc(-3, 8, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Big pulsing beacon above Starlight Egg until first kitten is hatched!
      if (firstKitten) {
        const by = ey - 38 + Math.sin(this.time * 5) * 6;
        ctx.save();
        ctx.font = "900 12px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fef08a";
        ctx.shadowColor = "#f472b6";
        ctx.shadowBlur = 14;
        ctx.fillText("▼ HATCH YOUR FREE-BOOST STARDUST KITTEN! ▼", ex, by);
        ctx.restore();
      }
    },

    // =========================================================================
    // ROBLOX-STYLE COSMIC AVATAR & TRAILING PET SQUAD (KITTENS!)
    // =========================================================================
    drawPlayerAvatar: function (ctx) {
      const p = this.player;
      const x = p.x;
      const y = p.y;
      const z = p.z;
      const walkSin = Math.sin(p.stride);
      const isMoving = Math.hypot(p.vx, p.vy) > 20;

      ctx.save();

      // 1. Radial Progress Ring right under player's feet when standing on a Pressure Plate!
      if (p.padCharge > 0.01) {
        ctx.save();
        ctx.translate(x, y + 6);
        ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "#38bdf8";
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, 28, -Math.PI * 0.5, -Math.PI * 0.5 + p.padCharge * Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Ground Cast Shadow (scales smaller when jumping!)
      const shadowScale = Math.max(0.45, 1 - z / 150);
      ctx.fillStyle = "rgba(2, 6, 23, 0.55)";
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 16 * shadowScale, 7.5 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Translate up by jump height + walk bob
      const bob = isMoving && z <= 0.1 ? Math.abs(Math.sin(p.stride)) * 3.5 : Math.sin(this.time * 3.2) * 1.5;
      ctx.translate(x, y - z - bob);

      // 3. Roblox-Style Legs (animated stride)
      const legL = isMoving ? walkSin * 4.5 : 0;
      const legR = isMoving ? -walkSin * 4.5 : 0;
      ctx.fillStyle = "#1e3a8a";
      ctx.strokeStyle = "#60a5fa";
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, -10, -4 + legL, 8, 13, 3); ctx.fill(); ctx.stroke();
      roundRectPath(ctx, 2, -4 + legR, 8, 13, 3);  ctx.fill(); ctx.stroke();

      // 4. Rounded Blocky Cosmic Torso
      const torsoGrad = ctx.createLinearGradient(-12, -24, 12, -2);
      torsoGrad.addColorStop(0, "#38bdf8");
      torsoGrad.addColorStop(1, "#6366f1");
      ctx.fillStyle = torsoGrad;
      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = 1.6;
      ctx.shadowColor = p.sprinting ? "#38bdf8" : "rgba(56,189,248,0.45)";
      ctx.shadowBlur = p.sprinting ? 16 : 8;
      roundRectPath(ctx, -12, -23, 24, 21, 6);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Glowing Rune Core Emblem on Chest
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.moveTo(0, -18); ctx.lineTo(4.5, -12.5); ctx.lineTo(0, -7); ctx.lineTo(-4.5, -12.5);
      ctx.closePath();
      ctx.fill();

      // 5. Swinging Arms
      const armL = isMoving ? -walkSin * 5 : 0;
      const armR = isMoving ? walkSin * 5 : 0;
      ctx.fillStyle = "#7dd3fc";
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, -17.5, -21 + armL, 6, 15, 3); ctx.fill(); ctx.stroke();
      roundRectPath(ctx, 11.5, -21 + armR, 6, 15, 3);  ctx.fill(); ctx.stroke();

      // 6. Stylized Blocky-Rounded Head + Directional Visor
      ctx.fillStyle = "#e0f2fe";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, -11, -43, 22, 20, 7);
      ctx.fill();
      ctx.stroke();

      // Directional Cosmic Visor
      const vx = Math.max(-4, Math.min(4, p.facingX * 4));
      const vy = Math.max(-2, Math.min(2, p.facingY * 2));
      ctx.fillStyle = "#0f172a";
      roundRectPath(ctx, -8 + vx * 0.6, -37 + vy * 0.4, 16, 8, 3.5);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(-3.2 + vx * 0.7, -33 + vy * 0.4, 2, 0, Math.PI * 2);
      ctx.arc(3.2 + vx * 0.7, -33 + vy * 0.4, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // 7. Crisp Floating Nameplate ("YOU")
      ctx.font = "900 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(8, 12, 28, 0.78)";
      roundRectPath(ctx, -20, -61, 40, 14, 7);
      ctx.fill();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#e0f2fe";
      ctx.fillText("YOU", 0, -51);

      ctx.restore();
    },

    drawPetFollower: function (ctx, pet, def, f, idx) {
      const hop = Math.abs(Math.sin(f.hopPhase)) * 7;
      const x = f.x;
      const y = f.y;
      const c = def.colors;
      const auraItem = this.hooks.getGearByUid(pet.gear.aura);
      const collarItem = this.hooks.getGearByUid(pet.gear.collar);

      ctx.save();
      // Ground shadow
      ctx.fillStyle = "rgba(2, 6, 23, 0.45)";
      ctx.beginPath();
      ctx.ellipse(x, y + 10, 12, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(x, y - 6 - hop);

      // 1. Equipped Aura / Halo Ring!
      if (auraItem) {
        const aCol = DATA.RARITIES[auraItem.rarity].color;
        ctx.save();
        ctx.rotate(this.time * 1.9 + idx);
        ctx.strokeStyle = aCol;
        ctx.lineWidth = 2;
        ctx.shadowColor = aCol;
        ctx.shadowBlur = 11;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = aCol;
        ctx.lineWidth = 1.8;
        ctx.shadowColor = aCol;
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.ellipse(0, -19, 10, 3.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Tier Shimmer (Golden / Rainbow / Cosmic)
      if (pet.tier > 0) {
        const tierGlow = pet.tier === 1 ? "#fcd34d"
          : pet.tier === 2 ? "hsl(" + ((this.time * 150 + idx * 60) % 360) + ", 95%, 68%)"
          : "#f472b6";
        ctx.shadowColor = tierGlow;
        ctx.shadowBlur = 14;
      }

      // 2. Species Sprite (Extra Adorable Kittens!)
      if (def.species === "kitten") {
        const wag = Math.sin(this.time * 5.6 + idx) * 5;
        // Swishing tail
        ctx.strokeStyle = c.primary;
        ctx.lineWidth = 3.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(9, 6);
        ctx.quadraticCurveTo(19, 2 + wag * 0.5, 16, -7 + wag);
        ctx.stroke();

        // Body
        ctx.fillStyle = c.primary;
        ctx.beginPath();
        ctx.ellipse(0, 7, 10, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pointed cat ears
        ctx.beginPath();
        ctx.moveTo(-11, -4); ctx.lineTo(-8.5, -16); ctx.lineTo(-2, -8); ctx.closePath();
        ctx.moveTo(11, -4);  ctx.lineTo(8.5, -16);  ctx.lineTo(2, -8);  ctx.closePath();
        ctx.fill();
        ctx.fillStyle = c.secondary;
        ctx.beginPath();
        ctx.moveTo(-9, -5); ctx.lineTo(-8, -12.5); ctx.lineTo(-4, -7.5); ctx.closePath();
        ctx.moveTo(9, -5);  ctx.lineTo(8, -12.5);  ctx.lineTo(4, -7.5);  ctx.closePath();
        ctx.fill();

        // Head
        ctx.fillStyle = c.primary;
        ctx.beginPath();
        ctx.arc(0, -3, 11, 0, Math.PI * 2);
        ctx.fill();

        // Eyes or Cyber Visor
        const blinking = Math.sin(this.time * 0.95 + idx * 2.1) > 0.96;
        if (def.id === "cyber_kitten") {
          ctx.fillStyle = "#0f172a";
          ctx.strokeStyle = c.accent;
          ctx.lineWidth = 1.3;
          roundRectPath(ctx, -9, -6.5, 18, 6.5, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = c.eye;
          ctx.beginPath();
          ctx.arc(-4, -3.2, 1.9, 0, Math.PI * 2);
          ctx.arc(4, -3.2, 1.9, 0, Math.PI * 2);
          ctx.fill();
        } else if (blinking) {
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-6.5, -3); ctx.lineTo(-2.8, -3);
          ctx.moveTo(2.8, -3);  ctx.lineTo(6.5, -3);
          ctx.stroke();
        } else {
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.arc(-4.4, -3.2, 2.5, 0, Math.PI * 2);
          ctx.arc(4.4, -3.2, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = c.eye;
          ctx.beginPath();
          ctx.arc(-4.9, -3.8, 1.15, 0, Math.PI * 2);
          ctx.arc(3.9, -3.8, 1.15, 0, Math.PI * 2);
          ctx.fill();
        }

        // Void-Kitten Crown
        if (def.id === "void_kitten") {
          ctx.fillStyle = c.secondary;
          ctx.beginPath();
          ctx.moveTo(-5.5, -13); ctx.lineTo(-3, -19); ctx.lineTo(0, -14); ctx.lineTo(3, -19); ctx.lineTo(5.5, -13);
          ctx.closePath();
          ctx.fill();
        }

        // Cute nose & smile
        ctx.fillStyle = c.secondary;
        ctx.beginPath();
        ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-2.8, 1.8); ctx.quadraticCurveTo(-1.4, 3.6, 0, 1.8); ctx.quadraticCurveTo(1.4, 3.6, 2.8, 1.8);
        ctx.stroke();
      } else if (def.species === "fox") {
        ctx.fillStyle = c.primary;
        ctx.beginPath(); ctx.ellipse(11, 5, 8.5, 4.5, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.secondary;
        ctx.beginPath(); ctx.arc(16, 1, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.primary;
        ctx.beginPath();
        ctx.moveTo(-10, -4); ctx.lineTo(-8, -15); ctx.lineTo(-2, -8);
        ctx.moveTo(10, -4);  ctx.lineTo(8, -15);  ctx.lineTo(2, -8);
        ctx.fill();
        ctx.beginPath(); ctx.arc(0, -1, 10.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.secondary;
        ctx.beginPath(); ctx.ellipse(0, 3.5, 6.5, 4.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.beginPath(); ctx.arc(-4, -2, 2, 0, Math.PI * 2); ctx.arc(4, -2, 2, 0, Math.PI * 2); ctx.fill();
      } else if (def.species === "corgi") {
        ctx.fillStyle = c.primary;
        ctx.beginPath(); ctx.ellipse(-6.5, -11, 3.8, 7, -0.25, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(6.5, -11, 3.8, 7, 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.secondary;
        ctx.beginPath(); ctx.ellipse(0, 3.5, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.beginPath(); ctx.arc(-4, -2, 2, 0, Math.PI * 2); ctx.arc(4, -2, 2, 0, Math.PI * 2); ctx.arc(0, 2, 1.8, 0, Math.PI * 2); ctx.fill();
      } else if (def.species === "owl") {
        ctx.fillStyle = c.accent;
        ctx.beginPath(); ctx.ellipse(-11, 2, 4.5, 8.5, 0.3, 0, Math.PI * 2); ctx.ellipse(11, 2, 4.5, 8.5, -0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.primary;
        ctx.beginPath(); ctx.ellipse(0, 1, 10.5, 12.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.beginPath(); ctx.arc(-4, -2.5, 3.8, 0, Math.PI * 2); ctx.arc(4, -2.5, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.eye;
        ctx.beginPath(); ctx.arc(-4, -2.5, 2, 0, Math.PI * 2); ctx.arc(4, -2.5, 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath(); ctx.moveTo(-2, 1); ctx.lineTo(2, 1); ctx.lineTo(0, 5); ctx.closePath(); ctx.fill();
      } else if (def.species === "axolotl") {
        ctx.strokeStyle = c.accent;
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-10, -4); ctx.lineTo(-16, -9);
        ctx.moveTo(-11, 0);  ctx.lineTo(-17, 0);
        ctx.moveTo(-10, 4);  ctx.lineTo(-15, 8);
        ctx.moveTo(10, -4);  ctx.lineTo(16, -9);
        ctx.moveTo(11, 0);   ctx.lineTo(17, 0);
        ctx.moveTo(10, 4);   ctx.lineTo(15, 8);
        ctx.stroke();
        ctx.fillStyle = c.secondary;
        ctx.beginPath(); ctx.ellipse(0, 0, 12, 9.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.eye;
        ctx.beginPath(); ctx.arc(-4.5, -1.5, 2, 0, Math.PI * 2); ctx.arc(4.5, -1.5, 2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = c.eye; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(0, 1.5, 3.8, 0.2, Math.PI - 0.2); ctx.stroke();
      } else if (def.species === "dragon") {
        const flap = Math.sin(this.time * 7 + idx) * 5;
        ctx.fillStyle = c.secondary;
        ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-20, -7 + flap); ctx.lineTo(-14, 9); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(5, 0);  ctx.lineTo(20, -7 + flap);  ctx.lineTo(14, 9);  ctx.closePath(); ctx.fill();
        ctx.fillStyle = c.primary;
        ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.eye;
        ctx.beginPath(); ctx.arc(-4, -2, 2.1, 0, Math.PI * 2); ctx.arc(4, -2, 2.1, 0, Math.PI * 2); ctx.fill();
      } else {
        const flap = Math.sin(this.time * 6.5 + idx) * 6;
        ctx.fillStyle = c.secondary;
        ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-21, -9 + flap); ctx.lineTo(-15, 10); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(4, 0);  ctx.lineTo(21, -9 + flap);  ctx.lineTo(15, 10);  ctx.closePath(); ctx.fill();
        ctx.fillStyle = c.primary;
        ctx.beginPath(); ctx.ellipse(0, 1, 8.5, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.accent;
        ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(0, -17); ctx.lineTo(4, -9); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(-3.2, -3, 1.7, 0, Math.PI * 2); ctx.arc(3.2, -3, 1.7, 0, Math.PI * 2); ctx.fill();
      }

      // 3. Equipped Collar Gem!
      if (collarItem) {
        const colColor = DATA.RARITIES[collarItem.rarity].color;
        ctx.fillStyle = colColor;
        ctx.shadowColor = colColor;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(0, 7.5, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    },

    // =========================================================================
    // INTERACTIVE MINI-MAP RENDERER
    // =========================================================================
    drawMinimap: function (ctx) {
      const mw = this.miniCanvas.width;
      const mh = this.miniCanvas.height;
      const worldW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
      const worldH = WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY;
      const state = this.hooks.getState();
      const computed = this.hooks.getComputed();

      function mx(wx) { return ((wx - WORLD_BOUNDS.minX) / worldW) * mw; }
      function my(wy) { return ((wy - WORLD_BOUNDS.minY) / worldH) * mh; }
      const sx = mw / worldW;
      const sy = mh / worldH;

      ctx.clearRect(0, 0, mw, mh);
      ctx.fillStyle = "rgba(6, 10, 26, 0.92)";
      ctx.fillRect(0, 0, mw, mh);

      // Bridges
      for (let i = 0; i < BRIDGES.length; i++) {
        const br = BRIDGES[i];
        ctx.fillStyle = br.color;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(mx(br.x), my(br.y), Math.max(2, br.w * sx), Math.max(2, br.h * sy));
      }
      ctx.globalAlpha = 1;

      // Islands
      for (let i = 0; i < ISLANDS.length; i++) {
        const isl = ISLANDS[i];
        ctx.fillStyle = isl.surfaceA;
        ctx.strokeStyle = isl.color;
        ctx.lineWidth = 1.4;
        ctx.fillRect(mx(isl.x), my(isl.y), isl.w * sx, isl.h * sy);
        ctx.strokeRect(mx(isl.x), my(isl.y), isl.w * sx, isl.h * sy);
      }

      // Highlight Affordable Pads & Ready Portals!
      for (let i = 0; i < this.pads.length; i++) {
        const pad = this.pads[i];
        let dotCol = null;
        if (pad.kind === "gen") {
          if (state.energy.gte(this.hooks.getGenCost(pad.def, state.gens[pad.genId] || 0))) dotCol = "#34d399";
        } else if (pad.kind === "upg") {
          const map = pad.layer === "flux" ? state.fluxUpg : pad.layer === "prestige" ? state.prestigeUpg : pad.layer === "ascension" ? state.ascensionUpg : state.voidUpg;
          const lvl = map[pad.upgId] || 0;
          const bal = pad.currency === "energy" ? state.energy : pad.currency === "pp" ? state.pp : pad.currency === "ac" ? state.ac : state.ve;
          if (lvl < pad.def.maxLevel && bal.gte(this.hooks.getUpgCost(pad.def, lvl))) dotCol = "#34d399";
        } else if (pad.kind === "egg" && pad.eggId === "starlight_egg" && state.eggsHatched === 0 && state.energy.gte(25)) {
          dotCol = "#fde047";
        } else if (pad.kind === "portal") {
          const pend = pad.portalType === "prestige" ? computed.rawPendingPP : pad.portalType === "ascension" ? computed.rawPendingAC : computed.rawPendingVE;
          if (pend.gte(1)) dotCol = pad.color;
        }
        if (dotCol) {
          ctx.fillStyle = dotCol;
          ctx.beginPath();
          ctx.arc(mx(pad.x), my(pad.y), pad.kind === "portal" ? 4.2 : 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Live Player Dot
      const px = mx(this.player.x);
      const py = my(this.player.y);
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  };

  window.RuneWorld = RuneWorld;
})();
