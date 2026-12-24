/**
 * 《森森不息》Canvas 森林光尘、落叶、同色光环与冬雪飘落特效引擎
 */
(function () {
  const PALETTES = {
    leaf:   ['#84cc16', '#22c55e', '#15803d', '#eab308'],
    gold:   ['#fde047', '#f59e0b', '#fef08a', '#fb923c'],
    winter: ['#e0f2fe', '#bae6fd', '#ffffff', '#7dd3fc'],
    autumn: ['#f97316', '#dc2626', '#eab308', '#b45309'],
    forest: ['#34d399', '#84cc16', '#fde047', '#38bdf8']
  };

  class ForestVfx {
    constructor() {
      this.canvas = null;
      this.ctx = null;
      this.particles = [];
      this.rings = [];
      this.ambientSnow = [];
      this.ambientMotes = [];
      this.winterLevel = 0;
      this.running = false;
    }

    init() {
      this.canvas = document.getElementById('fxCanvas');
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.seedAmbientMotes();
    }

    seedAmbientMotes() {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      this.ambientMotes = [];
      const count = 14;
      for (let i = 0; i < count; i++) {
        this.ambientMotes.push({
          x: Math.random() * window.innerWidth,
          y: Math.random() * window.innerHeight,
          r: 1.2 + Math.random() * 2.2,
          vx: (Math.random() - 0.5) * 0.22,
          vy: -0.12 - Math.random() * 0.22,
          phase: Math.random() * Math.PI * 2,
          color: i % 3 === 0 ? '#fde047' : '#bef264'
        });
      }
      this.startLoop();
    }

    resize() {
      if (!this.canvas || !this.ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = window.innerWidth * dpr;
      this.canvas.height = window.innerHeight * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setWinterLevel(level) {
      this.winterLevel = Math.max(0, Math.min(3, Number(level) || 0));
      const target = this.winterLevel === 0 ? 0 : this.winterLevel * 20;
      while (this.ambientSnow.length < target) {
        this.ambientSnow.push({
          x: Math.random() * window.innerWidth,
          y: Math.random() * window.innerHeight,
          r: 1.5 + Math.random() * 2.8,
          vy: 0.45 + Math.random() * 0.95,
          vx: (Math.random() - 0.5) * 0.5,
          phase: Math.random() * Math.PI * 2
        });
      }
      if (this.ambientSnow.length > target) this.ambientSnow.length = target;
      if (target > 0) this.startLoop();
    }

    ring(x, y, color = '#fde047', maxRadius = 120) {
      if (!this.ctx) this.init();
      this.rings.push({ x, y, r: 16, maxRadius, alpha: 0.85, color });
      this.startLoop();
    }

    burst(x, y, paletteKey = 'leaf', count = 24) {
      if (!this.ctx) this.init();
      const palette = PALETTES[paletteKey] || PALETTES.leaf;
      if (paletteKey === 'gold' || paletteKey === 'forest') {
        this.ring(x, y, palette[0], paletteKey === 'gold' ? 145 : 95);
      }
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 1.8 + Math.random() * 5.0;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 4 + Math.random() * 5,
          alpha: 1,
          decay: 0.014 + Math.random() * 0.012,
          color: palette[i % palette.length],
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.16,
          shape: paletteKey === 'winter' ? 'snow' : (i % 3 === 0 ? 'spark' : 'leaf')
        });
      }
      this.startLoop();
    }

    winterFlurry() {
      const w = window.innerWidth;
      for (let i = 0; i < 4; i++) {
        setTimeout(() => {
          this.burst(w * (0.2 + i * 0.2), window.innerHeight * 0.25, 'winter', 30);
        }, i * 110);
      }
    }

    celebrate() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ['gold', 'leaf', 'autumn', 'forest', 'gold'].forEach((k, idx) => {
        setTimeout(() => {
          this.burst(w * (0.18 + idx * 0.16), h * (0.26 + (idx % 2) * 0.18), k, 32);
        }, idx * 140);
      });
    }

    startLoop() {
      if (this.running) return;
      this.running = true;
      const tick = () => {
        if (!this.ctx) {
          this.running = false;
          return;
        }
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.ctx.clearRect(0, 0, w, h);

        // 森林阳光微光孢子（寒冬前呈现，入冬后渐隐）
        if (this.winterLevel < 2 && this.ambientMotes.length > 0) {
          const moteStrength = this.winterLevel === 0 ? 0.34 : 0.16;
          for (const m of this.ambientMotes) {
            m.phase += 0.018;
            m.x += m.vx + Math.sin(m.phase) * 0.2;
            m.y += m.vy;
            if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
            if (m.x < -10) m.x = w + 10;
            if (m.x > w + 10) m.x = -10;
            const pulse = 0.55 + 0.45 * Math.sin(m.phase * 1.4);
            this.ctx.save();
            this.ctx.globalAlpha = moteStrength * pulse;
            this.ctx.fillStyle = m.color;
            this.ctx.shadowColor = m.color;
            this.ctx.shadowBlur = 8;
            this.ctx.beginPath();
            this.ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
          }
        }

        // 飘雪环境粒子
        for (const s of this.ambientSnow) {
          s.phase += 0.02;
          s.x += s.vx + Math.sin(s.phase) * 0.35;
          s.y += s.vy;
          if (s.y > h + 8) { s.y = -8; s.x = Math.random() * w; }
          if (s.x < -8) s.x = w + 8;
          if (s.x > w + 8) s.x = -8;
          this.ctx.save();
          this.ctx.globalAlpha = 0.58;
          this.ctx.fillStyle = '#e0f2fe';
          this.ctx.beginPath();
          this.ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          this.ctx.fill();
          this.ctx.restore();
        }

        // 扩张光环
        for (let i = this.rings.length - 1; i >= 0; i--) {
          const rg = this.rings[i];
          rg.r += (rg.maxRadius - rg.r) * 0.11 + 2.2;
          rg.alpha -= 0.028;
          if (rg.alpha <= 0) {
            this.rings.splice(i, 1);
            continue;
          }
          this.ctx.save();
          this.ctx.globalAlpha = Math.max(0, rg.alpha);
          this.ctx.strokeStyle = rg.color;
          this.ctx.lineWidth = 2.4;
          this.ctx.shadowColor = rg.color;
          this.ctx.shadowBlur = 12;
          this.ctx.beginPath();
          this.ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
          this.ctx.stroke();
          this.ctx.restore();
        }

        // 瞬时特效粒子
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const p = this.particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += p.shape === 'leaf' ? 0.08 : 0.06;
          p.vx *= 0.985;
          p.rot += p.vrot;
          p.alpha -= p.decay;
          if (p.alpha <= 0) {
            this.particles.splice(i, 1);
            continue;
          }
          this.ctx.save();
          this.ctx.globalAlpha = Math.max(0, p.alpha);
          this.ctx.translate(p.x, p.y);
          this.ctx.rotate(p.rot);
          this.ctx.fillStyle = p.color;
          if (p.shape === 'leaf') {
            this.ctx.beginPath();
            this.ctx.ellipse(0, 0, p.size, p.size * 0.48, 0, 0, Math.PI * 2);
            this.ctx.fill();
          } else if (p.shape === 'snow') {
            this.ctx.beginPath();
            this.ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
            this.ctx.fill();
          } else {
            this.ctx.beginPath();
            this.ctx.moveTo(0, -p.size);
            this.ctx.lineTo(p.size * 0.5, 0);
            this.ctx.lineTo(0, p.size);
            this.ctx.lineTo(-p.size * 0.5, 0);
            this.ctx.closePath();
            this.ctx.fill();
          }
          this.ctx.restore();
        }

        if (this.particles.length > 0 || this.rings.length > 0 || this.ambientSnow.length > 0 || this.ambientMotes.length > 0) {
          requestAnimationFrame(tick);
        } else {
          this.running = false;
        }
      };
      requestAnimationFrame(tick);
    }
  }

  window.ForestVfx = new ForestVfx();
})();
