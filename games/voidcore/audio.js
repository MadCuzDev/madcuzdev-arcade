/* =========================================================================
   VOIDCORE BREAKER — Procedural Web Audio Synthesizer
   Pentatonic combo chimes, laser hum, rock crunches, mortars, supernova chord
   ========================================================================= */
(function (global) {
  'use strict';

  // Extended C-major / A-minor celestial pentatonic scale (Hz)
  const PENTATONIC = [
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.00, // A5
    1046.50, // C6
    1174.66, // D6
    1318.51, // E6
    1567.98, // G6
    1760.00, // A6
    2093.00, // C7
    2349.32  // D7
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.noiseBuf = null;
      this.beamOsc = null;
      this.beamOsc2 = null;
      this.beamGain = null;
      this.beamFilter = null;
      this.lastChimeTime = 0;
      this.lastCrackTime = 0;
      this.lastArcTime = 0;
      this.lastSlamTime = 0;
      this.lastMortarTime = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;

      // Subtle master compressor to keep heavy shatters silky smooth
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      // Shared white-noise buffer for rock crunches & blasts
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 0.6);
      this.noiseBuf = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Continuous mining beam hum rig (idle at 0 gain)
      this.beamOsc = this.ctx.createOscillator();
      this.beamOsc2 = this.ctx.createOscillator();
      this.beamFilter = this.ctx.createBiquadFilter();
      this.beamGain = this.ctx.createGain();

      this.beamOsc.type = 'sawtooth';
      this.beamOsc.frequency.value = 112;
      this.beamOsc2.type = 'triangle';
      this.beamOsc2.frequency.value = 168;

      this.beamFilter.type = 'lowpass';
      this.beamFilter.frequency.value = 340;
      this.beamFilter.Q.value = 4.2;

      this.beamGain.gain.value = 0;

      this.beamOsc.connect(this.beamFilter);
      this.beamOsc2.connect(this.beamFilter);
      this.beamFilter.connect(this.beamGain);
      this.beamGain.connect(this.master);

      this.beamOsc.start();
      this.beamOsc2.start();
    }

    setMuted(flag) {
      this.muted = !!flag;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
      }
    }

    setBeamHum(intensity, violet) {
      if (!this.ctx || !this.beamGain) return;
      const now = this.ctx.currentTime;
      const target = this.muted ? 0 : Math.min(0.11, intensity * 0.08);
      this.beamGain.gain.setTargetAtTime(target, now, 0.05);
      const baseFreq = violet ? 92 : 112;
      this.beamOsc.frequency.setTargetAtTime(baseFreq + intensity * 26, now, 0.08);
      this.beamOsc2.frequency.setTargetAtTime((baseFreq * 1.5) + intensity * 38, now, 0.08);
      this.beamFilter.frequency.setTargetAtTime(260 + intensity * 460, now, 0.08);
    }

    // Pentatonic pitch-escalating crystal pickup chime
    playShardChime(combo) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastChimeTime < 0.035) return;
      this.lastChimeTime = now;

      const idx = Math.min(PENTATONIC.length - 1, Math.floor((combo - 1) * 1.35 + (Math.random() * 1.2)));
      const freq = PENTATONIC[Math.max(0, idx)];

      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 2.003, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);

      const g2 = this.ctx.createGain();
      g2.gain.value = 0.25;

      osc.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);
      gain.connect(this.master);

      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.28);
      osc2.stop(now + 0.28);
    }

    // Rock fracture / shatter crunch
    playCrack(isOre, isCrit) {
      if (!this.ctx || this.muted || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      if (now - this.lastCrackTime < 0.04) return;
      this.lastCrackTime = now;

      // Crisp filtered noise burst
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = isOre ? 1150 : 620;
      filter.Q.value = isOre ? 2.4 : 1.2;

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(isCrit ? 0.24 : 0.16, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      src.connect(filter);
      filter.connect(ng);
      ng.connect(this.master);
      src.start(now);
      src.stop(now + 0.14);

      // Low tactile thud
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isCrit ? 190 : 140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      og.gain.setValueAtTime(isCrit ? 0.24 : 0.15, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(og);
      og.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.13);

      // Crystalline sparkle ping if ore
      if (isOre) {
        const ping = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        ping.type = 'sine';
        ping.frequency.setValueAtTime(1480 + Math.random() * 400, now);
        pg.gain.setValueAtTime(0.06, now);
        pg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        ping.connect(pg);
        pg.connect(this.master);
        ping.start(now);
        ping.stop(now + 0.17);
      }
    }

    // Plasma Mortar impact boom
    playMortar() {
      if (!this.ctx || this.muted || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      if (now - this.lastMortarTime < 0.07) return;
      this.lastMortarTime = now;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.31);

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(920, now);
      f.frequency.exponentialRampToValueAtTime(140, now + 0.25);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      src.connect(f);
      f.connect(ng);
      ng.connect(this.master);
      src.start(now);
      src.stop(now + 0.27);
    }

    // Arc Coil lightning snap
    playArc() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastArcTime < 0.065) return;
      this.lastArcTime = now;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1850 + Math.random() * 500, now);
      osc.frequency.exponentialRampToValueAtTime(310, now + 0.085);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.095);
    }

    // Slammer Drone kinetic hit
    playSlam() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastSlamTime < 0.055) return;
      this.lastSlamTime = now;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280 + Math.random() * 60, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);
      g.gain.setValueAtTime(0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    // Gravity Fracture Pulse (Right-Click / Spacebar)
    playGravityPulse() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.45);
      g.gain.setValueAtTime(0.38, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.5);

      const shimmer = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(420, now);
      shimmer.frequency.exponentialRampToValueAtTime(1260, now + 0.34);
      sg.gain.setValueAtTime(0.09, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      shimmer.connect(sg);
      sg.connect(this.master);
      shimmer.start(now);
      shimmer.stop(now + 0.38);
    }

    // Sentinel / Relic pickup chime
    playRelicDrop() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const notes = [659.25, 987.77, 1318.51];
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + i * 0.055);
        g.gain.setValueAtTime(0.001, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.14, now + i * 0.055 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.36);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.38);
      });
    }

    // Jaw-dropping Bass Drop + Celestial Major-9th Supernova Chord!
    playSupernova() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;

      // Sub-bass implosion drop
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(150, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 1.35);
      sg.gain.setValueAtTime(0.5, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      sub.connect(sg);
      sg.connect(this.master);
      sub.start(now);
      sub.stop(now + 1.5);

      // Celestial C-maj9 shimmer chord (C4, G4, B4, D5, E5, G5)
      const chord = [261.63, 392.00, 493.88, 587.33, 659.25, 783.99];
      chord.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + 0.06);
        osc.frequency.linearRampToValueAtTime(freq * 1.006, now + 1.7);
        g.gain.setValueAtTime(0.001, now + 0.05);
        g.gain.exponentialRampToValueAtTime(0.10, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 1.85);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + 0.05);
        osc.stop(now + 1.9);
      });
    }

    // Tactile UI click / snap / upgrade chime
    playUi(type) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      if (type === 'snap') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
        g.gain.setValueAtTime(0.12, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      } else if (type === 'upgrade') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(783.99, now + 0.055);
        osc.frequency.setValueAtTime(1046.5, now + 0.11);
        g.gain.setValueAtTime(0.13, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      } else if (type === 'corrupt') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.35);
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(640, now);
        g.gain.setValueAtTime(0.07, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      }
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }

  global.VOIDCORE_AUDIO = new SoundEngine();
})(window);
