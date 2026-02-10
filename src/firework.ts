// ============================================================
// firework.ts - 3D 烟花类：世界坐标系 (Y轴朝上, 地面Y=0)
// ============================================================

import { Particle } from './particle';
import type { ParticleOptions, SparkData } from './particle';
import { generateExplosion, randomPattern } from './patterns';
import type { PatternName } from './patterns';
import { random, randomHue } from './utils';
import { Renderer, hslToRgb } from './renderer';

export interface FireworkOptions {
  /** 发射位置 X（世界坐标，范围约 -80~80） */
  startX: number;
  /** 爆炸目标高度 Y（世界坐标，范围约 40~90） */
  targetY?: number;
  pattern?: PatternName;
  hue?: number;
  customParticles?: ParticleOptions[];
}

export class Firework {
  rocketX: number;
  rocketY: number;
  rocketZ: number;
  rocketVy: number;   // 正值=向上
  targetY: number;
  rocketHue: number;
  rocketTrail: { x: number; y: number; z: number; alpha: number }[] = [];

  exploded = false;
  particles: Particle[] = [];
  pattern: PatternName;
  customParticles?: ParticleOptions[];

  // 子火星和烟雾
  sparks: SparkData[] = [];

  done = false;

  // 发射体火花粒子
  private rocketSparks: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; hue: number }[] = [];

  constructor(opts: FireworkOptions) {
    this.rocketX = opts.startX;
    this.rocketY = 0; // 从地面发射
    this.rocketZ = random(-30, 30); // 随机深度
    this.targetY = opts.targetY ?? random(40, 90); // 世界空间目标高度
    this.rocketVy = random(3.5, 5.5); // 正值=向上
    this.rocketHue = opts.hue ?? randomHue();
    this.pattern = opts.pattern ?? randomPattern();
    this.customParticles = opts.customParticles;
  }

  update(dt: number): void {
    if (this.done) return;

    if (!this.exploded) {
      // 记录拖尾
      this.rocketTrail.push({ x: this.rocketX, y: this.rocketY, z: this.rocketZ, alpha: 1 });
      if (this.rocketTrail.length > 18) {
        this.rocketTrail.shift();
      }

      // 发射体火花（向下飘落）
      for (let i = 0; i < 4; i++) {
        this.rocketSparks.push({
          x: this.rocketX + random(-0.5, 0.5),
          y: this.rocketY + random(-1, 0),
          z: this.rocketZ + random(-0.8, 0.8),
          vx: random(-0.4, 0.4),
          vy: random(-1.2, -0.2), // 向下飘落
          vz: random(-0.15, 0.15),
          life: random(0.2, 0.5),
          size: random(0.3, 0.8),
          hue: this.rocketHue + random(-30, 30),
        });
      }

      // 更新发射体火花
      for (let i = this.rocketSparks.length - 1; i >= 0; i--) {
        const sp = this.rocketSparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.z += sp.vz;
        sp.vy -= 0.02; // 重力向下
        sp.life -= dt;
        if (sp.life <= 0) {
          this.rocketSparks.splice(i, 1);
        }
      }

      // 火箭微微摇晃
      this.rocketX += random(-0.15, 0.15);
      this.rocketY += this.rocketVy;
      this.rocketVy -= 0.025; // 重力减速（负方向=减小向上速度）

      // 到达目标高度或速度接近零时爆炸
      if (this.rocketY >= this.targetY || this.rocketVy <= 0.3) {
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
        sp.z += sp.vz;
        if (sp.isSmoke) {
          sp.vy += 0.01; // 烟雾上升（正方向=向上）
          sp.size += 0.03; // 扩散
        } else {
          sp.vy -= 0.05; // 火星下落（负方向=向下）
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
        const p = new Particle({ ...opts, x: cx, y: cy });
        p.z = this.rocketZ;
        this.particles.push(p);
      }
    } else {
      const particleOpts = generateExplosion(this.pattern, cx, cy, this.rocketHue);
      for (const opts of particleOpts) {
        const p = new Particle(opts);
        p.z = this.rocketZ; // 从火箭深度开始
        this.particles.push(p);
      }
    }

    // 清除发射体火花
    this.rocketSparks.length = 0;
  }

  /** 将此烟花的所有视觉元素提交到 Renderer */
  submitToRenderer(renderer: Renderer): void {
    if (this.done) return;

    if (!this.exploded) {
      // 发射体拖尾
      if (this.rocketTrail.length > 1) {
        for (let i = 0; i < this.rocketTrail.length; i++) {
          const point = this.rocketTrail[i];
          const ratio = (i + 1) / this.rocketTrail.length;
          const alpha = ratio * 0.7;
          const size = ratio * 1.2;
          const [r, g, b] = hslToRgb(this.rocketHue, 80, 70 + ratio * 20);
          renderer.addRocket(point.x, point.y, point.z, size, alpha, r, g, b);
        }
      }

      // 发射体火花
      for (const sp of this.rocketSparks) {
        const a = sp.life / 0.5;
        const [r, g, b] = hslToRgb(sp.hue, 100, 75 + a * 15);
        renderer.addRocket(sp.x, sp.y, sp.z, sp.size, a * 0.8, r, g, b);
      }

      // 发射体本体
      const [r1, g1, b1] = hslToRgb(this.rocketHue, 50, 95);
      renderer.addRocket(this.rocketX, this.rocketY, this.rocketZ, 1.5, 1.0, r1, g1, b1);

      // 中等光晕
      const [r2, g2, b2] = hslToRgb(this.rocketHue, 80, 80);
      renderer.addRocket(this.rocketX, this.rocketY, this.rocketZ - 0.1, 3, 0.4, r2, g2, b2);

      // 大光晕
      const [r3, g3, b3] = hslToRgb(this.rocketHue, 80, 70);
      renderer.addRocket(this.rocketX, this.rocketY, this.rocketZ - 0.2, 5, 0.12, r3, g3, b3);
    } else {
      // 子火星和烟雾（先提交，在粒子底下）
      for (const sp of this.sparks) {
        const a = sp.life / sp.maxLife;
        if (sp.isSmoke) {
          // 烟雾：灰色，较暗
          renderer.addSpark(sp.x, sp.y, sp.z, sp.size, a * 0.15, 0.39, 0.39, 0.43);
        } else {
          const [r, g, b] = hslToRgb(sp.hue, sp.saturation, sp.lightness);
          renderer.addSpark(sp.x, sp.y, sp.z, sp.size, a * 0.9, r, g, b);
        }
      }

      // 爆炸粒子
      for (const p of this.particles) {
        if (!p.active || p.dead) continue;

        const h = p.currentHue;
        const s = p.saturation;
        const l = p.lightness;
        const [r, g, b] = hslToRgb(h, s, l);

        // 拖尾
        if (p.history.length > 1) {
          for (let i = 0; i < p.history.length; i++) {
            const point = p.history[i];
            const ratio = (i + 1) / p.history.length;
            const a = p.alpha * ratio * 0.4;
            const sz = p.size * ratio * 0.8;
            renderer.addParticle(point.x, point.y, point.z, sz, a, r, g, b);
          }
        }

        // 粒子本体
        renderer.addParticle(p.x, p.y, p.z, p.size, p.alpha, r, g, b);

        // 内核亮点
        if (p.alpha > 0.4 && p.size > 0.5) {
          const [ri, gi, bi] = hslToRgb(h, Math.max(0, s - 40), Math.min(100, l + 30));
          renderer.addParticle(p.x, p.y, p.z + 0.1, p.size * 0.4, p.alpha * 0.9, ri, gi, bi);
        }

        // 外层光晕
        if (p.alpha > 0.2 && p.size > 0.6) {
          renderer.addGlow(p.x, p.y, p.z, p.size * 3, p.alpha * 0.08, r, g, b);
          renderer.addGlow(p.x, p.y, p.z - 0.1, p.size * 5, p.alpha * 0.03, r, g, b);
        }
      }
    }
  }
}
