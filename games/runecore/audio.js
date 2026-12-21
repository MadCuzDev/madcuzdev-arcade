(function () {
  "use strict";

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let muted = false;
  let lastClickTime = 0;
  let lastStepTime = 0;
  let lastPopTime = 0;
  let lastAutoFanfareTime = 0;
  let lastPreviewTime = 0;

  const DEFAULT_VOLUMES = {
    master: 0.85,
    auto: 0.25,
    loot: 0.80,
    core: 0.75,
    ui: 0.75,
    prestige: 0.85
  };

  let volumes = Object.assign({}, DEFAULT_VOLUMES);

  function clampVol(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0.75;
    return Math.max(0, Math.min(1, n));
  }

  function effectiveVol(baseVol, channel) {
    if (muted) return 0;
    const m = clampVol(volumes.master);
    const ch = channel && volumes[channel] !== undefined ? clampVol(volumes[channel]) : 1;
    return (baseVol || 0.08) * m * ch;
  }

  function ensureCtx() {
    if (muted || !AudioCtx) return null;
    if (volumes.master <= 0.001) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, vol, slideTo, delay, channel) {
    const finalVol = effectiveVol(vol, channel);
    if (finalVol <= 0.0005) return;
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(finalVol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  const RuneAudio = {
    DEFAULT_VOLUMES: DEFAULT_VOLUMES,

    setMuted: function (val) {
      muted = !!val;
    },
    isMuted: function () {
      return muted;
    },
    setVolumes: function (map) {
      if (!map || typeof map !== "object") return;
      Object.keys(DEFAULT_VOLUMES).forEach(function (k) {
        if (map[k] !== undefined) volumes[k] = clampVol(map[k]);
      });
    },
    setVolume: function (channel, val) {
      if (volumes[channel] === undefined) return;
      volumes[channel] = clampVol(val);
    },
    getVolumes: function () {
      return Object.assign({}, volumes);
    },
    previewChannel: function (channel) {
      const now = performance.now();
      if (now - lastPreviewTime < 140) return;
      lastPreviewTime = now;
      if (channel === "auto") {
        playTone(659.25, 0.12, "triangle", 0.08, 880, 0, "auto");
      } else if (channel === "loot") {
        playTone(523.25, 0.14, "triangle", 0.085, 783.99, 0, "loot");
      } else if (channel === "core") {
        playTone(400, 0.09, "triangle", 0.075, 580, 0, "core");
      } else if (channel === "ui") {
        playTone(480, 0.08, "sine", 0.07, 720, 0, "ui");
      } else if (channel === "prestige") {
        playTone(260, 0.22, "triangle", 0.08, 660, 0, "prestige");
      } else {
        playTone(587.33, 0.11, "sine", 0.075, 880, 0, "master");
      }
    },

    playClick: function (isCrit) {
      const now = performance.now();
      if (now - lastClickTime < 35) return;
      lastClickTime = now;
      if (isCrit) {
        playTone(587.33, 0.14, "triangle", 0.09, 1174.66, 0, "core");
        playTone(880, 0.16, "sine", 0.07, 1318.5, 0.04, "core");
      } else {
        const base = 360 + Math.random() * 90;
        playTone(base, 0.085, "triangle", 0.06, base * 1.45, 0, "core");
      }
    },
    playBuy: function () {
      playTone(440, 0.08, "sine", 0.06, 660, 0, "ui");
      playTone(660, 0.1, "triangle", 0.05, 880, 0.045, "ui");
    },
    playPlateStep: function () {
      const now = performance.now();
      if (now - lastStepTime < 90) return;
      lastStepTime = now;
      playTone(210, 0.055, "square", 0.032, 145, 0, "core");
      playTone(520, 0.07, "triangle", 0.045, 680, 0.015, "core");
    },
    playPadPop: function () {
      const now = performance.now();
      if (now - lastPopTime < 70) return;
      lastPopTime = now;
      const base = 480 + Math.random() * 70;
      playTone(base, 0.075, "sine", 0.065, base * 1.6, 0, "ui");
      playTone(base * 1.5, 0.09, "triangle", 0.05, base * 2.0, 0.035, "ui");
    },
    playJump: function () {
      playTone(240, 0.13, "sine", 0.065, 560, 0, "core");
      playTone(360, 0.09, "triangle", 0.035, 720, 0.025, "core");
    },
    playBridgeUnlock: function () {
      const notes = [392, 523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (n, idx) {
        playTone(n, 0.28, "triangle", 0.07, n * 1.03, idx * 0.055, "prestige");
      });
    },
    playWarp: function () {
      playTone(320, 0.18, "sine", 0.06, 880, 0, "core");
      playTone(640, 0.22, "triangle", 0.05, 1320, 0.04, "core");
    },
    playRollTick: function (channel) {
      const ch = channel || "loot";
      const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const f = pentatonic[Math.floor(Math.random() * pentatonic.length)];
      playTone(f, 0.09, "sine", 0.055, f * 1.12, 0, ch);
    },
    playRarityFanfare: function (rarity, channel) {
      const ch = channel || "loot";
      // Throttle rapid auto-roll/auto-loot fanfares so they never overlap harshly
      if (ch === "auto") {
        if (volumes.auto <= 0.001) return;
        const now = performance.now();
        if (now - lastAutoFanfareTime < 260) return;
        lastAutoFanfareTime = now;
      }
      if (rarity === "common" || rarity === "uncommon") {
        this.playRollTick(ch);
        return;
      }
      if (rarity === "rare") {
        playTone(523.25, 0.16, "triangle", 0.08, null, 0, ch);
        playTone(659.25, 0.18, "triangle", 0.08, null, 0.07, ch);
        playTone(783.99, 0.24, "sine", 0.09, null, 0.14, ch);
        return;
      }
      if (rarity === "epic") {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach(function (n, idx) {
          playTone(n, 0.24, "triangle", 0.085, null, idx * 0.065, ch);
        });
        return;
      }
      if (rarity === "legendary") {
        const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.5];
        notes.forEach(function (n, idx) {
          playTone(n, 0.34, idx % 2 === 0 ? "triangle" : "sine", 0.09, null, idx * 0.06, ch);
        });
        return;
      }
      // Mythic shimmer chord
      const notes = [392, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98];
      notes.forEach(function (n, idx) {
        playTone(n, 0.5, "triangle", 0.09, n * 1.01, idx * 0.055, ch);
      });
    },
    playKittenHatch: function () {
      playTone(659.25, 0.14, "sine", 0.085, 880, 0, "loot");
      playTone(880, 0.16, "triangle", 0.08, 1046.5, 0.09, "loot");
      playTone(1046.5, 0.22, "sine", 0.09, 1318.5, 0.17, "loot");
      playTone(220, 0.22, "sine", 0.04, 240, 0.04, "loot");
    },
    playPetFuse: function () {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach(function (n, idx) {
        playTone(n, 0.28, "triangle", 0.08, null, idx * 0.055, "loot");
      });
    },
    playPrestigeWarp: function (tier) {
      const base = tier === 4 ? 140 : tier === 3 ? 180 : 220;
      playTone(base, 0.45, "sawtooth", 0.05, base * 3.2, 0, "prestige");
      playTone(base * 2, 0.55, "triangle", 0.08, base * 4.5, 0.08, "prestige");
      playTone(base * 3, 0.65, "sine", 0.08, base * 6.0, 0.18, "prestige");
    }
  };

  window.RuneAudio = RuneAudio;
})();
