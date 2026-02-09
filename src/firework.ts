// ============================================================
// firework.ts - 增强烟花类：火花飞溅、烟雾、发射体火花
// ============================================================

import { Particle } from './particle';
import type { ParticleOptions, SparkData } from './particle';
import { generateExplosion, randomPattern } from './patterns';
import type { PatternName } from './patterns';
import { random, randomHue, hsl } from './utils';

export interface FireworkOptions {
  startX: number;
  targetY?: number;
  canvasWidth: number;
  canvasHeight: number;
  pattern?: PatternName;
  hue?: number;
  customParticles?: ParticleOptions[];
}

export class Firework {
  rocketX: number;
  rocketY: number;
  rocketVy: number;
  targetY: number;
  rocketHue: number;
  rocketTrail: { x: number; y: number; alpha: number }[] = [];

  exploded = false;
  particles: Particle[] = [];
  pattern: PatternName;
  customParticles?: ParticleOptions[];

  // 子火星和烟雾
  sparks: SparkData[] = [];

  done = false;
  canvasWidth: number;
  canvasHeight: number;

  // 发射体火花粒子
  private rocketSparks: { x: number; y: number; vx: number; vy: number; life: number; size: number; hue: number }[] = [];

  constructor(opts: FireworkOptions) {
    this.canvasWidth = opts.canvasWidth;
    this.canvasHeight = opts.canvasHeight;
    this.rocketX = opts.startX;
    this.rocketY = opts.canvasHeight;
    this.targetY = opts.targetY ?? random(opts.canvasHeight * 0.08, opts.canvasHeight * 0.38);
    this.rocketVy = -(random(11, 15));
    this.rocketHue = opts.hue ?? randomHue();
    this.pattern = opts.pattern ?? randomPattern();
    this.customParticles = opts.customParticles;
  }

  update(dt: number): void {
    if (this.done) return;

    if (!this.exploded) {
      // 记录拖尾
      this.rocketTrail.push({ x: this.rocketX, y: this.rocketY, alpha: 1 });
      if (this.rocketTrail.length > 18) {
        this.rocketTrail.shift();
      }

      // 发射体火花
      for (let i = 0; i < 4; i++) {
        this.rocketSparks.push({
          x: this.rocketX + random(-2, 2),
          y: this.rocketY + random(0, 4),
          vx: random(-1.5, 1.5),
          vy: random(1, 4),
          life: random(0.2, 0.5),
          size: random(0.8, 2),
          hue: this.rocketHue + random(-30, 30),
        });
      }

      // 更新发射体火花
      for (let i = this.rocketSparks.length - 1; i >= 0; i--) {
        const sp = this.rocketSparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.05;
        sp.life -= dt;
        if (sp.life <= 0) {
          this.rocketSparks.splice(i, 1);
        }
      }

      this.rocketX += random(-0.5, 0.5);
      this.rocketY += this.rocketVy;
      this.rocketVy += 0.07;

      if (this.rocketY <= this.targetY || this.rocketVy >= -1) {
        this.explode();
      }
    } else {
      // 更新爆炸粒子
      let allDead = true;
      for (const p of this.particles) {
        if (!p.dead) {
          p.update(dt);
          // 收集子火星
          if (p.pendingSparks.length > 0) {
            for (const sp of p.pendingSparks) {
              this.sparks.push(sp);
            }
            p.pendingSparks.length = 0;
          }
          if (!p.dead) allDead = false;
        }
      }

      // 更新子火星/烟雾
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        if (sp.isSmoke) {
          sp.vy -= 0.01; // 烟雾上升
          sp.size += 0.03; // 扩散
        } else {
          sp.vy += 0.05; // 火星下落
        }
        sp.life -= dt;
        if (sp.life <= 0) {
          this.sparks.splice(i, 1);
        }
      }

      if (allDead && this.sparks.length === 0) {
        this.done = true;
      }
    }
  }

  private explode(): void {
    this.exploded = true;
    const cx = this.rocketX;
    const cy = this.rocketY;

    if (this.customParticles) {
      for (const opts of this.customParticles) {
        this.particles.push(new Particle({ ...opts, x: cx, y: cy }));
      }
    } else {
      const particleOpts = generateExplosion(this.pattern, cx, cy, this.rocketHue);
      for (const opts of particleOpts) {
        this.particles.push(new Particle(opts));
      }
    }

    // 清除发射体火花
    this.rocketSparks.length = 0;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.done) return;

    if (!this.exploded) {
      // 发射体拖尾（渐变线）
      if (this.rocketTrail.length > 1) {
        for (let i = 0; i < this.rocketTrail.length; i++) {
          const point = this.rocketTrail[i];
          const ratio = (i + 1) / this.rocketTrail.length;
          const alpha = ratio * 0.7;
          const size = ratio * 3;

          ctx.beginPath();
          ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
          ctx.fillStyle = hsl(this.rocketHue, 80, 70 + ratio * 20, alpha);
          ctx.fill();
        }
      }

      // 发射体火花
      for (const sp of this.rocketSparks) {
        const a = sp.life / 0.5;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fillStyle = hsl(sp.hue, 100, 75 + a * 15, a * 0.8);
        ctx.fill();
      }

      // 发射体本体（亮点 + 大光晕）
      ctx.beginPath();
      ctx.arc(this.rocketX, this.rocketY, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = hsl(this.rocketHue, 50, 95, 1);
      ctx.fill();

      // 中等光晕
      ctx.beginPath();
      ctx.arc(this.rocketX, this.rocketY, 8, 0, Math.PI * 2);
      ctx.fillStyle = hsl(this.rocketHue, 80, 80, 0.4);
      ctx.fill();

      // 大光晕
      ctx.beginPath();
      ctx.arc(this.rocketX, this.rocketY, 15, 0, Math.PI * 2);
      ctx.fillStyle = hsl(this.rocketHue, 80, 70, 0.12);
      ctx.fill();
    } else {
      // 绘制子火星和烟雾（先画，在粒子底下）
      for (const sp of this.sparks) {
        const a = sp.life / sp.maxLife;
        if (sp.isSmoke) {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(100, 100, 110, ${a * 0.15})`;
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
          ctx.fillStyle = hsl(sp.hue, sp.saturation, sp.lightness, a * 0.9);
          ctx.fill();
        }
      }

      // 绘制爆炸粒子
      for (const p of this.particles) {
        p.draw(ctx);
      }
    }
  }
}
