// ============================================================
// particle.ts - 3D 粒子系统：多色、光晕、火星、烟雾
// ============================================================

import { lerp, random } from './utils';

/** 颜色模式 */
export type ColorMode = 'single' | 'dual' | 'triple' | 'rainbow' | 'gradient';

export interface ParticleOptions {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** z 轴速度 (3D 深度) */
  vz?: number;
  /** 主色调 */
  hue: number;
  /** 第二色调（双色/三色模式） */
  hue2?: number;
  /** 第三色调 */
  hue3?: number;
  /** 颜色模式 */
  colorMode?: ColorMode;
  saturation?: number;
  lightness?: number;
  size?: number;
  life?: number;
  gravity?: number;
  friction?: number;
  twinkle?: boolean;
  trail?: boolean;
  /** 目标位置（文字烟花） */
  targetX?: number;
  targetY?: number;
  /** 延迟激活（秒） */
  delay?: number;
  /** 是否产生子火星 */
  sparks?: boolean;
  /** 烟雾粒子 */
  smoke?: boolean;
  /** 闪光粒子（亮白色短寿命） */
  flash?: boolean;
}

/** 子火星/烟雾粒子（轻量版） */
export interface SparkData {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
  saturation: number;
  lightness: number;
  isSmoke: boolean;
}

export class Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hue: number;
  hue2: number;
  hue3: number;
  colorMode: ColorMode;
  saturation: number;
  lightness: number;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
  friction: number;
  twinkle: boolean;
  trail: boolean;
  alpha = 1;
  dead = false;
  sparks: boolean;
  smoke: boolean;
  flash: boolean;

  // 文字烟花
  targetX?: number;
  targetY?: number;
  hasTarget = false;
  arrivedAtTarget = false;

  // 延迟
  delay: number;
  delayTimer = 0;
  active = true;

  // 拖尾（3D 历史位置）
  history: { x: number; y: number; z: number }[] = [];
  maxHistory = 8;

  // 子火星收集（由外部读取）
  pendingSparks: SparkData[] = [];
  private sparkTimer = 0;

  // 当前渲染色调（随时间变化）
  currentHue: number;

  constructor(opts: ParticleOptions) {
    this.x = opts.x;
    this.y = opts.y;
    this.z = 0; // 初始 z=0，由爆炸模式设置
    this.vx = opts.vx;
    this.vy = opts.vy;
    this.vz = opts.vz ?? 0;
    this.hue = opts.hue;
    this.hue2 = opts.hue2 ?? ((opts.hue + 120) % 360);
    this.hue3 = opts.hue3 ?? ((opts.hue + 240) % 360);
    this.colorMode = opts.colorMode ?? 'single';
    this.currentHue = opts.hue;
    this.saturation = opts.saturation ?? 100;
    this.lightness = opts.lightness ?? 60;
    this.size = opts.size ?? 1.2;
    this.life = opts.life ?? 1.5;
    this.maxLife = this.life;
    this.gravity = opts.gravity ?? 0.06;
    this.friction = opts.friction ?? 0.98;
    this.twinkle = opts.twinkle ?? false;
    this.trail = opts.trail ?? false;
    this.sparks = opts.sparks ?? false;
    this.smoke = opts.smoke ?? false;
    this.flash = opts.flash ?? false;
    this.delay = opts.delay ?? 0;

    if (this.delay > 0) {
      this.active = false;
      this.delayTimer = this.delay;
    }

    if (opts.targetX !== undefined && opts.targetY !== undefined) {
      this.targetX = opts.targetX;
      this.targetY = opts.targetY;
      this.hasTarget = true;
    }

    if (this.trail) {
      this.maxHistory = 14;
    }
  }

  update(dt: number): void {
    if (!this.active) {
      this.delayTimer -= dt;
      if (this.delayTimer <= 0) {
        this.active = true;
      }
      return;
    }

    // 历史位置 (3D)
    this.history.push({ x: this.x, y: this.y, z: this.z });
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }

    // 文字烟花聚拢逻辑
    if (this.hasTarget && !this.arrivedAtTarget) {
      const tx = this.targetX!;
      const ty = this.targetY!;
      const progress = 1 - this.life / this.maxLife;

      if (progress > 0.3) {
        const factor = Math.min(1, (progress - 0.3) / 0.5);
        this.vx = lerp(this.vx, (tx - this.x) * 3, factor * 0.08);
        this.vy = lerp(this.vy, (ty - this.y) * 3, factor * 0.08);
        this.vz = lerp(this.vz, -this.z * 3, factor * 0.08); // 收回 z 轴
        this.gravity = lerp(this.gravity, 0, factor);
      }

      const distToTarget = Math.sqrt((this.x - tx) ** 2 + (this.y - ty) ** 2);
      if (distToTarget < 3 && progress > 0.6) {
        this.arrivedAtTarget = true;
        this.vx = 0;
        this.vy = 0;
        this.vz = 0;
        this.gravity = 0;
      }
    }

    // 物理 (世界坐标: Y轴朝上, 重力向下为负)
    this.vx *= this.friction;
    this.vy *= this.friction;
    this.vz *= this.friction;
    this.vy -= this.gravity; // gravity 值为正，但方向向下
    this.x += this.vx;
    this.y += this.vy;
    this.z += this.vz;

    // 生命
    this.life -= dt;
    if (this.life <= 0) {
      this.dead = true;
      // 死亡时产生烟雾
      if (this.smoke && this.size > 1.5) {
        this.emitSmoke();
      }
      return;
    }

    const lifeRatio = this.life / this.maxLife;
    this.alpha = lifeRatio;

    // 更新颜色
    this.updateColor(lifeRatio);

    // 闪烁
    if (this.twinkle) {
      this.alpha *= 0.3 + 0.7 * Math.abs(Math.sin(Date.now() * 0.015 + this.x * 0.5 + this.y * 0.3));
    }

    // 闪光粒子快速衰减
    if (this.flash) {
      this.lightness = 80 + 20 * lifeRatio;
      this.saturation = 30 * (1 - lifeRatio);
    }

    // 到达目标保持明亮
    if (this.arrivedAtTarget) {
      this.alpha = Math.max(this.alpha, 0.8);
    }

    // 子火星发射
    if (this.sparks && this.alpha > 0.3) {
      this.sparkTimer += dt;
      if (this.sparkTimer > 0.08) {
        this.sparkTimer = 0;
        if (Math.random() < 0.4) {
          this.emitSpark();
        }
      }
    }
  }

  private updateColor(lifeRatio: number): void {
    switch (this.colorMode) {
      case 'dual': {
        const t = 1 - lifeRatio;
        this.currentHue = this.lerpHue(this.hue, this.hue2, t);
        break;
      }
      case 'triple': {
        const t = 1 - lifeRatio;
        if (t < 0.5) {
          this.currentHue = this.lerpHue(this.hue, this.hue2, t * 2);
        } else {
          this.currentHue = this.lerpHue(this.hue2, this.hue3, (t - 0.5) * 2);
        }
        break;
      }
      case 'rainbow': {
        this.currentHue = (this.hue + (1 - lifeRatio) * 360) % 360;
        break;
      }
      case 'gradient': {
        this.currentHue = (this.hue + (1 - lifeRatio) * 40) % 360;
        this.lightness = 80 * lifeRatio + 40 * (1 - lifeRatio);
        break;
      }
      default:
        this.currentHue = this.hue;
    }
  }

  private lerpHue(h1: number, h2: number, t: number): number {
    let diff = h2 - h1;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    return (h1 + diff * t + 360) % 360;
  }

  private emitSpark(): void {
    this.pendingSparks.push({
      x: this.x,
      y: this.y,
      z: this.z,
      vx: random(-0.8, 0.8),
      vy: random(-1.5, 0.5), // 向下飘落为主
      vz: random(-0.5, 0.5),
      life: random(0.2, 0.5),
      maxLife: 0.5,
      size: random(0.3, 0.8),
      hue: this.currentHue + random(-20, 20),
      saturation: 100,
      lightness: random(70, 95),
      isSmoke: false,
    });
  }

  private emitSmoke(): void {
    for (let i = 0; i < 2; i++) {
      this.pendingSparks.push({
        x: this.x + random(-1, 1),
        y: this.y + random(-1, 1),
        z: this.z + random(-0.5, 0.5),
        vx: random(-0.3, 0.3),
        vy: random(0.2, 0.8), // 烟雾上升（正方向=向上）
        vz: random(-0.2, 0.2),
        life: random(0.8, 1.5),
        maxLife: 1.5,
        size: random(1.5, 3),
        hue: 0,
        saturation: 0,
        lightness: 50,
        isSmoke: true,
      });
    }
  }
}
