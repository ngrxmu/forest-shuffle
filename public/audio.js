/**
 * 《森森不息》Web Audio 森林生态程序化音效引擎（带动态限幅与自然泛音层次）
 */
(function () {
  class ForestAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = localStorage.getItem('fs_muted') === '1';
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, this.ctx.currentTime);
        comp.knee.setValueAtTime(18, this.ctx.currentTime);
        comp.ratio.setValueAtTime(4, this.ctx.currentTime);
        comp.attack.setValueAtTime(0.005, this.ctx.currentTime);
        comp.release.setValueAtTime(0.14, this.ctx.currentTime);
        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0.92, this.ctx.currentTime);
        master.connect(comp);
        comp.connect(this.ctx.destination);
        this.master = master;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(m) {
      this.muted = Boolean(m);
      localStorage.setItem('fs_muted', this.muted ? '1' : '0');
    }

    toggle() {
      this.setMuted(!this.muted);
      return !this.muted;
    }

    playTone(freq, dur, type = 'sine', gainVal = 0.08, delay = 0, slideTo = null) {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(5400, freq * 4.5), t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(gainVal, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }

    playNoiseBurst(dur = 0.09, freq = 1400, gainVal = 0.05, delay = 0) {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const t0 = ctx.currentTime + delay;
      const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.35);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, t0);
      filter.Q.setValueAtTime(1.6, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
    }

    playClick() {
      this.playTone(580, 0.055, 'triangle', 0.048, 0, 680);
      this.playTone(1160, 0.035, 'sine', 0.018, 0.005);
    }

    playDraw() {
      this.playNoiseBurst(0.085, 2200, 0.055, 0);
      this.playTone(460, 0.09, 'sine', 0.042, 0.018, 660);
    }

    playPlantTree() {
      this.playTone(164.8, 0.19, 'triangle', 0.095, 0, 123.5);
      this.playNoiseBurst(0.16, 1150, 0.052, 0.035);
      this.playTone(329.6, 0.22, 'sine', 0.055, 0.065);
      this.playTone(493.88, 0.26, 'sine', 0.05, 0.125);
      this.playTone(659.25, 0.3, 'triangle', 0.04, 0.18);
    }

    playPlayDweller() {
      this.playTone(523.25, 0.12, 'sine', 0.055, 0);
      this.playTone(659.25, 0.16, 'triangle', 0.065, 0.055);
      this.playTone(783.99, 0.22, 'sine', 0.052, 0.115);
      this.playTone(1046.5, 0.18, 'sine', 0.028, 0.16);
    }

    playBonus() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((n, i) => {
        this.playTone(n, 0.38, 'triangle', 0.068, i * 0.05);
        this.playTone(n * 2, 0.24, 'sine', 0.02, i * 0.05 + 0.015);
      });
    }

    playExtraTurn() {
      const notes = [440, 554.37, 659.25, 880, 1108.73];
      notes.forEach((n, i) => this.playTone(n, 0.28, 'triangle', 0.07, i * 0.055));
    }

    playCave() {
      this.playTone(220, 0.16, 'triangle', 0.08, 0, 155);
      this.playTone(329.6, 0.2, 'sine', 0.055, 0.07, 440);
    }

    playSweep() {
      this.playNoiseBurst(0.32, 920, 0.075, 0);
      this.playTone(440, 0.24, 'sine', 0.048, 0.04, 210);
    }

    playWinter() {
      const notes = [1174.66, 1046.5, 880, 783.99, 1318.5, 1567.98];
      notes.forEach((n, i) => {
        this.playTone(n, 0.62, 'sine', 0.058, i * 0.085);
      });
    }

    playYourTurn() {
      this.playTone(587.33, 0.13, 'sine', 0.05, 0);
      this.playTone(880, 0.22, 'triangle', 0.06, 0.085);
    }

    playWin() {
      const seq = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5, 1567.98];
      seq.forEach((n, i) => {
        this.playTone(n, 0.42, 'triangle', 0.078, i * 0.09);
        if (i === seq.length - 1) {
          this.playTone(523.25, 0.75, 'sine', 0.055, i * 0.09);
          this.playTone(783.99, 0.75, 'sine', 0.048, i * 0.09);
        }
      });
    }
  }

  window.ForestAudio = new ForestAudio();
})();
