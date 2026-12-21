(function () {
  'use strict';

  const STORAGE_MUTE = 'ironlegion_muted_v1';

  class IronAudioEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.noiseBuffer = null;
      this.lastPlayed = {};
      try {
        this.muted = localStorage.getItem(STORAGE_MUTE) === '1';
      } catch (e) {
        this.muted = false;
      }
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      if (!this.noiseBuffer && this.ctx) {
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 1.2);
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    }

    canPlay(key, minGapMs) {
      const now = performance.now();
      const prev = this.lastPlayed[key] || 0;
      if (now - prev < minGapMs) return false;
      this.lastPlayed[key] = now;
      return true;
    }

    toggleMute() {
      this.muted = !this.muted;
      try {
        localStorage.setItem(STORAGE_MUTE, this.muted ? '1' : '0');
      } catch (e) {}
      return this.muted;
    }

    playUiClick() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('ui', 40)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.045);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    }

    playGemSocket(inserting) {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('gem', 55)) return;
      const t = ctx.currentTime;
      const notes = inserting ? [587.3, 880, 1174.6] : [660, 440];
      notes.forEach(function (freq, idx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const st = t + idx * 0.035;
        osc.frequency.setValueAtTime(freq, st);
        gain.gain.setValueAtTime(0.001, st);
        gain.gain.linearRampToValueAtTime(0.1, st + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.15);
      });
    }

    playWarHorn() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('horn', 500)) return;
      const t = ctx.currentTime;
      const freqs = [110, 164.81, 220];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320, t);
      filter.frequency.exponentialRampToValueAtTime(1400, t + 0.35);
      filter.frequency.exponentialRampToValueAtTime(420, t + 1.3);
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, t);
      master.gain.linearRampToValueAtTime(0.18, t + 0.16);
      master.gain.setValueAtTime(0.16, t + 0.72);
      master.gain.exponentialRampToValueAtTime(0.001, t + 1.38);
      filter.connect(master);
      master.connect(ctx.destination);
      freqs.forEach(function (f) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * 0.96, t);
        osc.frequency.linearRampToValueAtTime(f, t + 0.12);
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + 1.42);
      });
    }

    playCardDeploy(cost) {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('deploy', 65)) return;
      const t = ctx.currentTime;
      // Low arcane thump
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(150 - Math.min(cost, 7) * 8, t);
      sub.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      subGain.gain.setValueAtTime(0.18, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(t);
      sub.stop(t + 0.19);
      // Crystalline ping
      const ping = ctx.createOscillator();
      const pingGain = ctx.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(420 + cost * 52, t);
      ping.frequency.exponentialRampToValueAtTime(640 + cost * 60, t + 0.09);
      pingGain.gain.setValueAtTime(0.08, t);
      pingGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      ping.connect(pingGain);
      pingGain.connect(ctx.destination);
      ping.start(t);
      ping.stop(t + 0.13);
    }

    playBridgeCapture(isPlayer) {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('bridge', 180)) return;
      const t = ctx.currentTime;
      const notes = isPlayer ? [440, 554.37, 659.25, 880] : [311.13, 277.18, 220];
      notes.forEach(function (f, i) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = isPlayer ? 'triangle' : 'sawtooth';
        const st = t + i * 0.055;
        osc.frequency.setValueAtTime(f, st);
        gain.gain.setValueAtTime(0.001, st);
        gain.gain.linearRampToValueAtTime(isPlayer ? 0.1 : 0.075, st + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.26);
      });
    }

    playLaserSnap() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('laser', 65)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1450, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.11);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    }

    playPulseShot() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('pulse', 55)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(640, t);
      osc.frequency.exponentialRampToValueAtTime(220, t + 0.055);
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.065);
    }

    playMortarLob() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('mortar_lob', 140)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.14);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    }

    playExplosion(big) {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay(big ? 'big_boom' : 'boom', big ? 90 : 75)) return;
      const t = ctx.currentTime;
      const dur = big ? 0.42 : 0.26;
      // Noise burst
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(big ? 920 : 1200, t);
        filter.frequency.exponentialRampToValueAtTime(110, t + dur);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(big ? 0.2 : 0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(t);
        src.stop(t + dur + 0.02);
      }
      // Sub punch
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(big ? 115 : 145, t);
      sub.frequency.exponentialRampToValueAtTime(30, t + dur * 0.85);
      subGain.gain.setValueAtTime(big ? 0.2 : 0.11, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.9);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(t);
      sub.stop(t + dur);
    }

    playLightning() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('lightning', 70)) return;
      const t = ctx.currentTime;
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2600, t);
        bp.Q.value = 2.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        src.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        src.start(t);
        src.stop(t + 0.1);
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.setValueAtTime(1420, t + 0.025);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.095);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.11);
    }

    playColossusStomp() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('stomp', 200)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(92, t);
      osc.frequency.exponentialRampToValueAtTime(26, t + 0.34);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    }

    playShieldClang() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('shield', 85)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180, t);
      osc.frequency.exponentialRampToValueAtTime(720, t + 0.085);
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    }

    playBlink() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('blink', 120)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(1320, t + 0.11);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    }

    playVortex() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('vortex', 300)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, t);
      osc.frequency.exponentialRampToValueAtTime(68, t + 0.75);
      lfo.frequency.value = 14;
      lfoGain.gain.value = 35;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      lfo.start(t);
      osc.start(t);
      lfo.stop(t + 0.8);
      osc.stop(t + 0.8);
    }

    playOverclock() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('overclock', 300)) return;
      const t = ctx.currentTime;
      [330, 495, 660].forEach(function (freq, idx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * 0.8, t + idx * 0.04);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.4, t + 0.45);
        gain.gain.setValueAtTime(0.075, t + idx * 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t + idx * 0.04);
        osc.stop(t + 0.58);
      });
    }

    playPerkUnlock() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('perk', 300)) return;
      const t = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const st = t + i * 0.06;
        osc.frequency.setValueAtTime(f, st);
        gain.gain.setValueAtTime(0.11, st);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.38);
      });
    }

    playTowerHit() {
      const ctx = this.ensureContext();
      if (!ctx || !this.canPlay('tower_hit', 140)) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(130, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.14);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    }

    playVictory() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.playExplosion(true);
      const t = ctx.currentTime + 0.15;
      const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
      notes.forEach(function (f, i) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const st = t + i * 0.09;
        osc.frequency.setValueAtTime(f, st);
        gain.gain.setValueAtTime(0.001, st);
        gain.gain.linearRampToValueAtTime(0.12, st + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.68);
      });
    }

    playDefeat() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.playExplosion(true);
      const t = ctx.currentTime + 0.15;
      const notes = [246.94, 220.0, 196.0, 146.83];
      notes.forEach(function (f, i) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        const st = t + i * 0.14;
        osc.frequency.setValueAtTime(f, st);
        gain.gain.setValueAtTime(0.09, st);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.55);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.58);
      });
    }
  }

  window.IronAudio = new IronAudioEngine();
})();
