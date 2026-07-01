// ============================================================================
// effects.js — Sistema leve de partículas e animações (flashes, brilhos, etc.)
// ============================================================================
(function (NS) {
  'use strict';

  class Particle {
    constructor(x, y, vx, vy, color, life, size) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.color = color;
      this.life = life;
      this.maxLife = life;
      this.size = size;
    }

    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vy += 260 * dt; // leve gravidade
      this.vx *= 0.98;
      this.life -= dt;
    }

    get alpha() {
      return Math.max(0, this.life / this.maxLife);
    }
  }

  // Flash de linha: um retângulo que aparece e desaparece rapidamente sobre a linha limpa
  class LineFlash {
    constructor(x, y, w, h, color, life = 0.28) {
      this.x = x;
      this.y = y;
      this.w = w;
      this.h = h;
      this.color = color;
      this.life = life;
      this.maxLife = life;
    }
    update(dt) {
      this.life -= dt;
    }
    get alpha() {
      return Math.max(0, this.life / this.maxLife);
    }
  }

  // Texto flutuante (combo, T-SPIN, TETRIS!, B2B, etc.)
  class FloatingText {
    constructor(x, y, text, color, life = 1.0, size = 20) {
      this.x = x;
      this.y = y;
      this.text = text;
      this.color = color;
      this.life = life;
      this.maxLife = life;
      this.size = size;
    }
    update(dt) {
      this.y -= 24 * dt;
      this.life -= dt;
    }
    get alpha() {
      return Math.max(0, this.life / this.maxLife);
    }
  }

  class EffectsSystem {
    constructor() {
      this.particles = [];
      this.flashes = [];
      this.texts = [];
      this.shake = 0; // intensidade de tremor de tela (para hard drop/garbage)
    }

    update(dt) {
      this.particles.forEach((p) => p.update(dt));
      this.particles = this.particles.filter((p) => p.life > 0);

      this.flashes.forEach((f) => f.update(dt));
      this.flashes = this.flashes.filter((f) => f.life > 0);

      this.texts.forEach((t) => t.update(dt));
      this.texts = this.texts.filter((t) => t.life > 0);

      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 18);
    }

    addShake(amount) {
      this.shake = Math.min(10, this.shake + amount);
    }

    // Explosão de partículas ao limpar uma linha (px,py = canto superior esquerdo da linha)
    spawnLineClear(px, py, width, cellSize, colorGlow) {
      this.flashes.push(new LineFlash(px, py, width, cellSize, colorGlow));
      const count = 18;
      for (let i = 0; i < count; i++) {
        const x = px + Math.random() * width;
        const y = py + cellSize / 2;
        const angle = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 120;
        this.particles.push(
          new Particle(
            x,
            y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed - 60,
            colorGlow,
            0.5 + Math.random() * 0.4,
            2 + Math.random() * 3
          )
        );
      }
    }

    spawnLockDust(px, py, cellSize, colorGlow) {
      for (let i = 0; i < 4; i++) {
        this.particles.push(
          new Particle(
            px + Math.random() * cellSize,
            py + cellSize,
            (Math.random() - 0.5) * 60,
            -Math.random() * 40,
            colorGlow,
            0.25,
            1.5
          )
        );
      }
    }

    spawnText(x, y, text, color, size = 20) {
      this.texts.push(new FloatingText(x, y, text, color, 1.1, size));
    }

    draw(ctx) {
      for (const f of this.flashes) {
        ctx.save();
        ctx.globalAlpha = f.alpha * 0.85;
        ctx.fillStyle = f.color;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 20;
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.restore();
      }

      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const t of this.texts) {
        ctx.save();
        ctx.globalAlpha = t.alpha;
        ctx.fillStyle = t.color;
        ctx.shadowColor = t.color;
        ctx.shadowBlur = 12;
        ctx.font = `bold ${t.size}px 'Orbitron', sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      }
    }
  }

  NS.EffectsSystem = EffectsSystem;
})(window.TVS = window.TVS || {});
