/**
 * 《森森不息》Web Audio 森林生态程序化音效引擎
 */
(function () {
  class ForestAudio {
    constructor() {
      this.ctx = null;
      this.muted = localStorage.getItem('fs_muted') === '1';
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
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
      if (!ctx) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(gainVal, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    playNoiseBurst(dur = 0.09, freq = 1400, gainVal = 0.05, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t0 = ctx.currentTime + delay;
      const bufferSize = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, t0);
      filter.Q.setValueAtTime(1.5, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t0);
    }

    // 轻柔点选木片音
    playClick() {
      this.playTone(540, 0.06, 'triangle', 0.05, 0, 620);
    }

    // 抽牌纸张翻动音
    playDraw() {
      this.playNoiseBurst(0.08, 1900, 0.055, 0);
      this.playTone(480, 0.09, 'sine', 0.045, 0.02, 640);
    }

    // 种树：沉稳木质落根 + 树叶沙沙
    playPlantTree() {
      this.playTone(196, 0.16, 'triangle', 0.09, 0, 146.8);
      this.playNoiseBurst(0.14, 1200, 0.05, 0.04);
      this.playTone(392, 0.22, 'sine', 0.06, 0.07);
      this.playTone(523.25, 0.26, 'sine', 0.055, 0.14);
    }

    // 生态生灵栖息：清脆林间鸟鸣感
    playPlayDweller() {
      this.playTone(523.25, 0.12, 'sine', 0.06, 0);
      this.playTone(659.25, 0.16, 'triangle', 0.07, 0.06);
      this.playTone(783.99, 0.2, 'sine', 0.055, 0.12);
    }

    // 触发同色奖励（Bonus）：阳光竖琴琶音
    playBonus() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, i) => {
        this.playTone(n, 0.34, 'triangle', 0.075, i * 0.055);
      });
    }

    // 额外回合号角
    playExtraTurn() {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, i) => this.playTone(n, 0.26, 'triangle', 0.075, i * 0.06));
    }

    // 收入洞穴
    playCave() {
      this.playTone(260, 0.14, 'triangle', 0.08, 0, 180);
      this.playTone(330, 0.18, 'sine', 0.06, 0.08, 420);
    }

    // 林间空地满 10 张落叶清扫
    playSweep() {
      this.playNoiseBurst(0.28, 950, 0.07, 0);
      this.playTone(440, 0.22, 'sine', 0.05, 0.05, 220);
    }

    // 寒冬降临冬季卡：清冷风铃
    playWinter() {
      const notes = [1046.5, 987.77, 783.99, 659.25, 1318.5];
      notes.forEach((n, i) => {
        this.playTone(n, 0.55, 'sine', 0.065, i * 0.09);
      });
    }

    // 轮到你提示音
    playYourTurn() {
      this.playTone(587.33, 0.13, 'sine', 0.055, 0);
      this.playTone(880, 0.2, 'sine', 0.065, 0.09);
    }

    // 终局胜利乐章
    playWin() {
      const seq = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
      seq.forEach((n, i) => {
        this.playTone(n, 0.36, 'triangle', 0.085, i * 0.095);
      });
    }
  }

  window.ForestAudio = new ForestAudio();
})();
