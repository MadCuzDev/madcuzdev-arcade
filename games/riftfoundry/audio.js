(function () {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var muted = false;
  var lastPlay = {};
  var noiseBuffer = null;

  var STORAGE_KEY = 'riftfoundry_muted_v1';
  try {
    muted = localStorage.getItem(STORAGE_KEY) === '1';
  } catch (e) {
    muted = false;
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.28;
      masterGain.connect(ctx.destination);
      buildNoiseBuffer();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function buildNoiseBuffer() {
    if (!ctx) return;
    var length = ctx.sampleRate * 1.0;
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = noiseBuffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  function throttled(tag, minMs) {
    var now = performance.now();
    if (lastPlay[tag] && now - lastPlay[tag] < minMs) return true;
    lastPlay[tag] = now;
    return false;
  }

  function playTone(opts) {
    var ac = ensureContext();
    if (!ac) return;
    var now = ac.currentTime + (opts.delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq || 440, now);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + (opts.dur || 0.12));
    }

    var vol = opts.vol != null ? opts.vol : 0.25;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + (opts.attack || 0.006));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (opts.dur || 0.12));

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + (opts.dur || 0.12) + 0.02);
  }

  function playNoise(opts) {
    var ac = ensureContext();
    if (!ac || !noiseBuffer) return;
    var now = ac.currentTime + (opts.delay || 0);
    var src = ac.createBufferSource();
    src.buffer = noiseBuffer;

    var filter = ac.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 1200, now);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + (opts.dur || 0.15));
    }
    filter.Q.value = opts.q || 1.2;

    var gain = ac.createGain();
    var vol = opts.vol != null ? opts.vol : 0.22;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (opts.dur || 0.15));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
    src.stop(now + (opts.dur || 0.15) + 0.02);
  }

  var RiftAudio = {
    unlock: function () {
      ensureContext();
    },

    isMuted: function () {
      return muted;
    },

    toggleMute: function () {
      muted = !muted;
      try {
        localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
      } catch (e) {}
      if (!muted) ensureContext();
      return muted;
    },

    playShoot: function (railgun) {
      if (throttled('shoot', 38)) return;
      var jitter = 0.94 + Math.random() * 0.12;
      if (railgun) {
        playTone({ type: 'sawtooth', freq: 980 * jitter, freqEnd: 170, dur: 0.14, vol: 0.19 });
        playTone({ type: 'triangle', freq: 1520 * jitter, freqEnd: 420, dur: 0.1, vol: 0.14 });
        playNoise({ filterType: 'highpass', freq: 2400, dur: 0.07, vol: 0.12 });
      } else {
        playTone({ type: 'triangle', freq: 690 * jitter, freqEnd: 210, dur: 0.085, vol: 0.17 });
        playTone({ type: 'sine', freq: 1120 * jitter, freqEnd: 340, dur: 0.06, vol: 0.08 });
      }
    },

    playTurret: function () {
      if (throttled('turret', 55)) return;
      var j = 0.9 + Math.random() * 0.2;
      playTone({ type: 'square', freq: 880 * j, freqEnd: 320, dur: 0.065, vol: 0.08 });
    },

    playHit: function (crit) {
      if (throttled('hit', 35)) return;
      var j = 0.92 + Math.random() * 0.16;
      if (crit) {
        playTone({ type: 'triangle', freq: 1260 * j, freqEnd: 740, dur: 0.11, vol: 0.2 });
        playTone({ type: 'sine', freq: 1860 * j, freqEnd: 1400, dur: 0.09, vol: 0.14 });
      } else {
        playTone({ type: 'sine', freq: 420 * j, freqEnd: 180, dur: 0.055, vol: 0.1 });
      }
    },

    playCrystal: function (combo) {
      if (throttled('crystal', 28)) return;
      var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
      var idx = Math.min(scale.length - 1, (combo || 0) % scale.length);
      var f = scale[idx] * (0.98 + Math.random() * 0.04);
      playTone({ type: 'sine', freq: f, freqEnd: f * 1.18, dur: 0.13, vol: 0.14 });
      playTone({ type: 'triangle', freq: f * 2, freqEnd: f * 2.1, dur: 0.08, vol: 0.06 });
    },

    playShardPickup: function () {
      if (throttled('shard', 45)) return;
      playTone({ type: 'sine', freq: 740, freqEnd: 1110, dur: 0.18, vol: 0.22 });
      playTone({ type: 'triangle', freq: 1480, freqEnd: 1975, dur: 0.22, vol: 0.14, delay: 0.04 });
    },

    playRockCrack: function () {
      if (throttled('crack', 50)) return;
      playNoise({ filterType: 'bandpass', freq: 900, freqEnd: 350, dur: 0.09, vol: 0.15, q: 2.0 });
      playTone({ type: 'triangle', freq: 260, freqEnd: 110, dur: 0.08, vol: 0.12 });
    },

    playRockShatter: function () {
      if (throttled('shatter', 60)) return;
      playNoise({ filterType: 'bandpass', freq: 1600, freqEnd: 420, dur: 0.22, vol: 0.24, q: 1.4 });
      playTone({ type: 'sine', freq: 920, freqEnd: 1440, dur: 0.16, vol: 0.12 });
      playTone({ type: 'sawtooth', freq: 170, freqEnd: 65, dur: 0.18, vol: 0.16 });
    },

    playBuild: function () {
      playTone({ type: 'triangle', freq: 220, freqEnd: 440, dur: 0.14, vol: 0.24 });
      playTone({ type: 'sine', freq: 660, freqEnd: 880, dur: 0.16, vol: 0.16, delay: 0.05 });
      playNoise({ filterType: 'highpass', freq: 1800, dur: 0.06, vol: 0.1 });
    },

    playConduitSnap: function () {
      if (throttled('snap', 60)) return;
      playTone({ type: 'sine', freq: 780, freqEnd: 1560, dur: 0.12, vol: 0.14 });
      playNoise({ filterType: 'bandpass', freq: 3200, dur: 0.07, vol: 0.11, q: 3.0 });
    },

    playDroneLaunch: function () {
      if (throttled('drone', 70)) return;
      var j = 0.92 + Math.random() * 0.16;
      playTone({ type: 'sine', freq: 240 * j, freqEnd: 620 * j, dur: 0.09, vol: 0.11 });
    },

    playDash: function () {
      playNoise({ filterType: 'bandpass', freq: 2600, freqEnd: 520, dur: 0.2, vol: 0.24, q: 1.5 });
      playTone({ type: 'sine', freq: 520, freqEnd: 180, dur: 0.16, vol: 0.18 });
    },

    playNova: function () {
      playTone({ type: 'sine', freq: 190, freqEnd: 48, dur: 0.42, vol: 0.34 });
      playTone({ type: 'triangle', freq: 540, freqEnd: 120, dur: 0.35, vol: 0.22 });
      playNoise({ filterType: 'lowpass', freq: 1800, freqEnd: 240, dur: 0.34, vol: 0.22 });
    },

    playOvercharge: function () {
      playTone({ type: 'sawtooth', freq: 220, freqEnd: 660, dur: 0.36, vol: 0.16 });
      playTone({ type: 'sine', freq: 440, freqEnd: 1320, dur: 0.4, vol: 0.2, delay: 0.05 });
    },

    playLightning: function () {
      if (throttled('zap', 45)) return;
      playNoise({ filterType: 'bandpass', freq: 3600, freqEnd: 1200, dur: 0.09, vol: 0.16, q: 2.8 });
      playTone({ type: 'sawtooth', freq: 1450, freqEnd: 460, dur: 0.06, vol: 0.08 });
    },

    playExplosion: function (big) {
      if (throttled('boom', big ? 40 : 65)) return;
      var dur = big ? 0.42 : 0.22;
      playTone({ type: 'sine', freq: big ? 130 : 160, freqEnd: 34, dur: dur, vol: big ? 0.36 : 0.24 });
      playNoise({ filterType: 'lowpass', freq: big ? 950 : 1200, freqEnd: 160, dur: dur, vol: big ? 0.3 : 0.18 });
    },

    playDamage: function () {
      if (throttled('dmg', 120)) return;
      playTone({ type: 'sawtooth', freq: 165, freqEnd: 72, dur: 0.16, vol: 0.26 });
      playNoise({ filterType: 'bandpass', freq: 650, dur: 0.1, vol: 0.18 });
    },

    playDraftOpen: function () {
      playTone({ type: 'sine', freq: 392, freqEnd: 523.25, dur: 0.24, vol: 0.18 });
      playTone({ type: 'triangle', freq: 523.25, freqEnd: 783.99, dur: 0.28, vol: 0.16, delay: 0.07 });
    },

    playDraftPick: function () {
      playTone({ type: 'triangle', freq: 523.25, dur: 0.14, vol: 0.2 });
      playTone({ type: 'sine', freq: 659.25, dur: 0.16, vol: 0.2, delay: 0.06 });
      playTone({ type: 'sine', freq: 1046.5, dur: 0.26, vol: 0.22, delay: 0.12 });
    },

    playBossWarn: function () {
      playTone({ type: 'sawtooth', freq: 110, freqEnd: 92, dur: 0.55, vol: 0.24 });
      playTone({ type: 'sawtooth', freq: 112.5, freqEnd: 94, dur: 0.55, vol: 0.22 });
      playTone({ type: 'sawtooth', freq: 110, freqEnd: 82, dur: 0.65, vol: 0.24, delay: 0.6 });
    },

    playExtract: function () {
      var notes = [440, 554.37, 659.25, 880, 1108.73];
      for (var i = 0; i < notes.length; i++) {
        playTone({ type: 'triangle', freq: notes[i], dur: 0.36, vol: 0.16, delay: i * 0.065 });
      }
    },

    playUnlock: function () {
      playTone({ type: 'sine', freq: 587.33, dur: 0.2, vol: 0.2 });
      playTone({ type: 'triangle', freq: 880, dur: 0.28, vol: 0.2, delay: 0.06 });
      playTone({ type: 'sine', freq: 1174.66, dur: 0.35, vol: 0.18, delay: 0.12 });
    }
  };

  window.RiftAudio = RiftAudio;
})();
