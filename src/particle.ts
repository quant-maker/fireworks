// ============================================================
// particle.ts - 增强粒子系统：多色、光晕、火星、烟雾
// ============================================================

import { hsl, lerp, random } from './utils';

/** 颜色模式 */
export type ColorMode = 'single' | 'dual' | 'triple' | 'rainbow' | 'gradient';

export interface ParticleOptions {
  x: number;
  y: number;
  vx: number;
  vy: number;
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
  vx: number;
  vy: number;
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
  vx: number;
  vy: number;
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

  // 拖尾
  history: { x: number; y: number }[] = [];
  maxHistory = 8;

  // 子火星收集（由外部读取）
  pendingSparks: SparkData[] = [];
  private sparkTimer = 0;

  // 当前渲染色调（随时间变化）
  currentHue: number;

  constructor(opts: ParticleOptions) {
    this.x = opts.x;
    this.y = opts.y;
    this.vx = opts.vx;
    this.vy = opts.vy;
    this.hue = opts.hue;
    this.hue2 = opts.hue2 ?? ((opts.hue + 120) % 360);
    this.hue3 = opts.hue3 ?? ((opts.hue + 240) % 360);
    this.colorMode = opts.colorMode ?? 'single';
    this.currentHue = opts.hue;
    this.saturation = opts.saturation ?? 100;
    this.lightness = opts.lightness ?? 60;
    this.size = opts.size ?? 2.5;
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

    // 历史位置
    this.history.push({ x: this.x, y: this.y });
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
        this.gravity = lerp(this.gravity, 0, factor);
      }

      const distToTarget = Math.sqrt((this.x - tx) ** 2 + (this.y - ty) ** 2);
      if (distToTarget < 3 && progress > 0.6) {
        this.arrivedAtTarget = true;
        this.vx = 0;
        this.vy = 0;
        this.gravity = 0;
      }
    }

    // 物理
    this.vx *= this.friction;
    this.vy *= this.friction;
    this.vy += this.gravity;
    this.x += this.vx;
    this.y += this.vy;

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
        // 从 hue 渐变到 hue2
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
        // 亮度渐变，色调微转
        this.currentHue = (this.hue + (1 - lifeRatio) * 40) % 360;
        this.lightness = 80 * lifeRatio + 40 * (1 - lifeRatio);
        break;
      }
      default:
        this.currentHue = this.hue;
    }
  }

  private lerpHue(h1: number, h2: number, t: number): number {
    // 最短路径插值
    let diff = h2 - h1;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    return (h1 + diff * t + 360) % 360;
  }

  private emitSpark(): void {
    this.pendingSparks.push({
      x: this.x,
      y: this.y,
      vx: random(-0.8, 0.8),
      vy: random(-0.5, 1.5),
      life: random(0.2, 0.5),
      maxLife: 0.5,
      size: random(0.5, 1.2),
      hue: this.currentHue + random(-20, 20),
      saturation: 100,
      lightness: random(70, 95),
      isSmoke: false,
    });
  }

  private emitSmoke(): void {
    for (let i = 0; i < 2; i++) {
      this.pendingSparks.push({
        x: this.x + random(-2, 2),
        y: this.y + random(-2, 2),
        vx: random(-0.3, 0.3),
        vy: random(-0.8, -0.2),
        life: random(0.8, 1.5),
        maxLife: 1.5,
        size: random(3, 6),
        hue: 0,
        saturation: 0,
        lightness: 50,
        isSmoke: true,
      });
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (!this.active || this.dead) return;

    const h = this.currentHue;
    const s = this.saturation;
    const l = this.lightness;

    // 绘制拖尾
    if (this.history.length > 1) {
      for (let i = 0; i < this.history.length; i++) {
        const point = this.history[i];
        const ratio = (i + 1) / this.history.length;
        const a = this.alpha * ratio * 0.4;
        const sz = this.size * ratio * 0.8;
        ctx.beginPath();
        ctx.arc(point.x, point.y, sz, 0, Math.PI * 2);
        ctx.fillStyle = hsl(h, s, l, a);
        ctx.fill();
      }
    }

    // 粒子本体
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = hsl(h, s, l, this.alpha);
    ctx.fill();

    // 内核亮点
    if (this.alpha > 0.4 && this.size > 1) {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = hsl(h, Math.max(0, s - 40), Math.min(100, l + 30), this.alpha * 0.9);
      ctx.fill();
    }

    // 外层光晕
    if (this.alpha > 0.2 && this.size > 1.2) {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * 3, 0, Math.PI * 2);
      ctx.fillStyle = hsl(h, s, l + 15, this.alpha * 0.08);
      ctx.fill();

      // 更大的柔和光晕
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * 5, 0, Math.PI * 2);
      ctx.fillStyle = hsl(h, s, l + 20, this.alpha * 0.03);
      ctx.fill();
    }
  }
}
