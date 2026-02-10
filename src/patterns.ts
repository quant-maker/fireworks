// ============================================================
// patterns.ts - 烟花爆炸样式（3D 增强版：所有粒子含 z 轴速度）
// ============================================================

import { random, randomInt, randomHue } from './utils';
import type { ParticleOptions } from './particle';
import type { ColorMode } from './particle';

export type PatternName =
  | 'circle'
  | 'star'
  | 'heart'
  | 'waterfall'
  | 'double'
  | 'twinkle'
  | 'spiral'
  | 'chrysanthemum'
  | 'ring'
  | 'crossette'
  | 'peony'
  | 'willow'
  | 'kamuro';

export const PATTERN_NAMES: PatternName[] = [
  'circle', 'star', 'heart', 'waterfall', 'double',
  'twinkle', 'spiral', 'chrysanthemum', 'ring',
  'crossette', 'peony', 'willow', 'kamuro',
];

export function randomPattern(): PatternName {
  return PATTERN_NAMES[Math.floor(Math.random() * PATTERN_NAMES.length)];
}

/** 随机颜色模式 */
function randomColorMode(): ColorMode {
  const modes: ColorMode[] = ['single', 'dual', 'triple', 'rainbow', 'gradient'];
  const weights = [0.2, 0.25, 0.2, 0.15, 0.2];
  let r = Math.random();
  for (let i = 0; i < modes.length; i++) {
    r -= weights[i];
    if (r <= 0) return modes[i];
  }
  return 'dual';
}

/** 生成对比鲜明的色调组 */
function colorSet(): { hue: number; hue2: number; hue3: number; mode: ColorMode } {
  const mode = randomColorMode();
  const hue = randomHue();
  let hue2 = (hue + 60 + random(0, 120)) % 360;
  let hue3 = (hue2 + 60 + random(0, 120)) % 360;

  if (Math.abs(hue - hue2) < 30) hue2 = (hue + 90) % 360;
  if (Math.abs(hue2 - hue3) < 30) hue3 = (hue2 + 90) % 360;

  return { hue, hue2, hue3, mode };
}

/** 3D 深度缩放因子 - 控制 z 轴扩散程度 */
const Z_SPREAD = 0.4;

export function generateExplosion(
  pattern: PatternName,
  cx: number,
  cy: number,
  baseHue?: number
): ParticleOptions[] {
  const colors = colorSet();
  if (baseHue !== undefined) colors.hue = baseHue;

  switch (pattern) {
    case 'circle': return circlePattern(cx, cy, colors);
    case 'star': return starPattern(cx, cy, colors);
    case 'heart': return heartPattern(cx, cy, colors);
    case 'waterfall': return waterfallPattern(cx, cy, colors);
    case 'double': return doublePattern(cx, cy, colors);
    case 'twinkle': return twinklePattern(cx, cy, colors);
    case 'spiral': return spiralPattern(cx, cy, colors);
    case 'chrysanthemum': return chrysanthemumPattern(cx, cy, colors);
    case 'ring': return ringPattern(cx, cy, colors);
    case 'crossette': return crossettePattern(cx, cy, colors);
    case 'peony': return peonyPattern(cx, cy, colors);
    case 'willow': return willowPattern(cx, cy, colors);
    case 'kamuro': return kamuroPattern(cx, cy, colors);
    default: return circlePattern(cx, cy, colors);
  }
}

type Colors = { hue: number; hue2: number; hue3: number; mode: ColorMode };

// ---- 圆形爆炸 (3D 球形) ----
function circlePattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = randomInt(100, 150);
  for (let i = 0; i < count; i++) {
    // 3D 球面均匀分布
    const theta = (Math.PI * 2 * i) / count + random(-0.1, 0.1);
    const phi = Math.acos(random(-1, 1)); // 球面均匀
    const speed = random(2, 8);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue: c.hue + random(-15, 15), hue2: c.hue2, hue3: c.hue3,
      colorMode: c.mode,
      saturation: random(85, 100), lightness: random(55, 75),
      size: random(1.8, 3.5), life: random(3.0, 5.0),
      gravity: 0.04, friction: 0.985,
      sparks: Math.random() < 0.3,
      smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 15, c.hue);
  return particles;
}

// ---- 星形 (3D) ----
function starPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const points = pick([5, 6, 8]);
  const count = 140;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const pointAngle = angle * points;
    const r = 3 + 5 * Math.abs(Math.cos(pointAngle / 2));
    const zSpread = random(-r, r) * Z_SPREAD;
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * r,
      vy: Math.sin(angle) * r,
      vz: zSpread,
      hue: c.hue + random(-15, 15), hue2: c.hue2, hue3: c.hue3,
      colorMode: c.mode,
      saturation: 100, lightness: random(60, 80),
      size: random(2, 3.5), life: random(2.5, 4.5),
      gravity: 0.03, friction: 0.98,
      sparks: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 20, c.hue);
  return particles;
}

// ---- 心形 (3D) ----
function heartPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = 180;
  const useRed = Math.random() > 0.3;
  const h = useRed ? random(340, 360) : c.hue;
  const h2 = useRed ? random(310, 340) : c.hue2;
  for (let i = 0; i < count; i++) {
    const t = (Math.PI * 2 * i) / count;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    const scale = random(0.3, 0.5);
    particles.push({
      x: cx, y: cy,
      vx: hx * scale, vy: hy * scale,
      vz: random(-2, 2) * Z_SPREAD,
      hue: h + random(-8, 8), hue2: h2, hue3: (h + 30) % 360,
      colorMode: useRed ? 'gradient' : c.mode,
      saturation: 100, lightness: random(55, 75),
      size: random(2.5, 4), life: random(3.0, 5.0),
      gravity: 0.02, friction: 0.98,
      sparks: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 25, h);
  return particles;
}

// ---- 瀑布/金雨 (3D) ----
function waterfallPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = 120;
  const goldHue = random(30, 50);
  for (let i = 0; i < count; i++) {
    const angle = random(-Math.PI * 0.8, Math.PI * 0.8) - Math.PI / 2;
    const speed = random(2, 7);
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed * 0.5,
      vy: Math.sin(angle) * speed * 0.3,
      vz: random(-3, 3) * Z_SPREAD,
      hue: goldHue + random(-10, 10), hue2: goldHue + 20, hue3: goldHue - 10,
      colorMode: 'gradient',
      saturation: 100, lightness: random(60, 85),
      size: random(1.5, 3), life: random(4.5, 7.0),
      gravity: 0.12, friction: 0.985,
      trail: true, sparks: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 10, goldHue);
  return particles;
}

// ---- 双层爆炸 (3D) ----
function doublePattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const h2 = (c.hue + 180) % 360;
  const innerCount = 70;
  for (let i = 0; i < innerCount; i++) {
    const theta = (Math.PI * 2 * i) / innerCount;
    const phi = Math.acos(random(-1, 1));
    const speed = random(2, 4.5);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue: c.hue + random(-10, 10), hue2: c.hue2, hue3: c.hue3,
      colorMode: c.mode,
      saturation: 100, lightness: random(60, 75),
      size: random(2, 3.5), life: random(2.5, 4.0),
      gravity: 0.04, friction: 0.98,
      sparks: true, smoke: true,
    });
  }
  // 外层延迟
  const outerCount = 90;
  for (let i = 0; i < outerCount; i++) {
    const theta = (Math.PI * 2 * i) / outerCount;
    const phi = Math.acos(random(-1, 1));
    const speed = random(5, 8);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue: h2 + random(-10, 10), hue2: (h2 + 60) % 360, hue3: c.hue,
      colorMode: 'dual',
      saturation: 100, lightness: random(55, 70),
      size: random(2, 3), life: random(3.5, 5.0),
      gravity: 0.04, friction: 0.985,
      delay: 0.3, sparks: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 25, c.hue);
  return particles;
}

// ---- 闪烁星 (3D) ----
function twinklePattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = randomInt(120, 160);
  for (let i = 0; i < count; i++) {
    const theta = (Math.PI * 2 * i) / count + random(-0.1, 0.1);
    const phi = Math.acos(random(-1, 1));
    const speed = random(1.5, 6);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue: c.hue + random(-25, 25), hue2: c.hue2, hue3: c.hue3,
      colorMode: 'rainbow',
      saturation: random(80, 100), lightness: random(70, 90),
      size: random(1.5, 4), life: random(4.5, 7.0),
      gravity: 0.03, friction: 0.985,
      twinkle: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 20, c.hue);
  return particles;
}

// ---- 螺旋 (3D) ----
function spiralPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const arms = pick([2, 3, 4]);
  const count = 150;
  for (let i = 0; i < count; i++) {
    const arm = i % arms;
    const t = (i / count) * Math.PI * 4;
    const baseAngle = (arm * Math.PI * 2) / arms;
    const angle = baseAngle + t;
    const speed = 1.5 + (i / count) * 6;
    const spin = 0.4;
    // 螺旋在 z 方向上也旋转
    const zVel = Math.sin(t) * speed * Z_SPREAD * 0.5;
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed + Math.cos(angle + Math.PI / 2) * spin,
      vy: Math.sin(angle) * speed + Math.sin(angle + Math.PI / 2) * spin,
      vz: zVel,
      hue: (c.hue + (i / count) * 120) % 360,
      hue2: (c.hue2 + (i / count) * 60) % 360,
      colorMode: 'rainbow',
      saturation: 100, lightness: random(55, 75),
      size: random(2, 3.5), life: random(3.0, 5.0),
      gravity: 0.025, friction: 0.985,
      sparks: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 15, c.hue);
  return particles;
}

// ---- 菊花 (3D 球形展开) ----
function chrysanthemumPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = 250;
  for (let i = 0; i < count; i++) {
    const theta = (Math.PI * 2 * i) / count + random(-0.05, 0.05);
    const phi = Math.acos(random(-1, 1));
    const speed = random(3, 9);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue: c.hue + random(-10, 10), hue2: c.hue2, hue3: c.hue3,
      colorMode: c.mode,
      saturation: 100, lightness: random(60, 80),
      size: random(1.2, 2.5), life: random(5.0, 8.0),
      gravity: 0.06, friction: 0.99,
      trail: true, sparks: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 30, c.hue);
  return particles;
}

// ---- 环形 (3D 环 + 球) ----
function ringPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = 90;
  const speed = random(4.5, 7);
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    // 环形粒子主要在 xy 平面，z 较小
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      vz: random(-1, 1) * Z_SPREAD,
      hue: c.hue + random(-10, 10), hue2: c.hue2, hue3: c.hue3,
      colorMode: c.mode,
      saturation: 100, lightness: random(60, 75),
      size: random(2.5, 4.5), life: random(2.0, 3.5),
      gravity: 0.01, friction: 0.98,
      smoke: true,
    });
  }
  const innerCount = 40;
  for (let i = 0; i < innerCount; i++) {
    const theta = (Math.PI * 2 * i) / innerCount;
    const phi = Math.acos(random(-1, 1));
    const s = random(1, 3);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * s,
      vy: Math.sin(phi) * Math.sin(theta) * s,
      vz: Math.cos(phi) * s * Z_SPREAD,
      hue: (c.hue + 60) % 360, hue2: c.hue2,
      colorMode: 'dual',
      saturation: 100, lightness: random(70, 90),
      size: random(1, 2.5), life: random(1.5, 2.5),
      gravity: 0.02, friction: 0.97,
    });
  }
  addFlashBurst(particles, cx, cy, 25, c.hue);
  return particles;
}

// ---- 交叉 (Crossette) - 3D 二次爆炸 ----
function crossettePattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const primaryCount = 16;
  for (let i = 0; i < primaryCount; i++) {
    const angle = (Math.PI * 2 * i) / primaryCount;
    const speed = random(5, 7);
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      vz: random(-2, 2) * Z_SPREAD,
      hue: c.hue, hue2: c.hue2, hue3: c.hue3,
      colorMode: c.mode,
      saturation: 100, lightness: random(65, 80),
      size: random(3, 5), life: random(1.0, 1.5),
      gravity: 0.03, friction: 0.98,
      trail: true, smoke: true,
    });
  }
  // 第二波：延迟后的密集小粒子
  for (let i = 0; i < primaryCount; i++) {
    const angle = (Math.PI * 2 * i) / primaryCount;
    const baseDist = 5;
    const bx = cx + Math.cos(angle) * baseDist * 6;
    const by = cy + Math.sin(angle) * baseDist * 6;
    const subCount = 12;
    for (let j = 0; j < subCount; j++) {
      const subTheta = (Math.PI * 2 * j) / subCount + random(-0.2, 0.2);
      const subPhi = Math.acos(random(-1, 1));
      const subSpeed = random(2, 4);
      particles.push({
        x: bx, y: by,
        vx: Math.sin(subPhi) * Math.cos(subTheta) * subSpeed,
        vy: Math.sin(subPhi) * Math.sin(subTheta) * subSpeed,
        vz: Math.cos(subPhi) * subSpeed * Z_SPREAD,
        hue: (c.hue + i * 20) % 360, hue2: c.hue2,
        colorMode: 'dual',
        saturation: 100, lightness: random(60, 80),
        size: random(1.5, 2.5), life: random(2.5, 4.0),
        gravity: 0.05, friction: 0.98,
        delay: 0.5 + random(0, 0.2),
        sparks: true, smoke: true,
      });
    }
  }
  addFlashBurst(particles, cx, cy, 20, c.hue);
  return particles;
}

// ---- 牡丹 (Peony) - 3D 大朵饱满 ----
function peonyPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = 200;
  for (let i = 0; i < count; i++) {
    const theta = random(0, Math.PI * 2);
    const phi = Math.acos(random(-1, 1));
    const speed = random(1, 8);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue: c.hue + random(-20, 20), hue2: c.hue2, hue3: c.hue3,
      colorMode: c.mode,
      saturation: random(90, 100), lightness: random(55, 75),
      size: random(2, 4.5), life: random(3.5, 6.0),
      gravity: 0.05, friction: 0.985,
      trail: true, sparks: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 35, c.hue);
  return particles;
}

// ---- 柳 (Willow) - 3D 长条下垂 ----
function willowPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = 180;
  const goldHue = random(35, 55);
  for (let i = 0; i < count; i++) {
    const theta = (Math.PI * 2 * i) / count + random(-0.05, 0.05);
    const phi = Math.acos(random(-1, 1));
    const speed = random(3, 7);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue: goldHue + random(-10, 10), hue2: goldHue + 30,
      colorMode: 'gradient',
      saturation: 100, lightness: random(65, 85),
      size: random(1.2, 2.5), life: random(6.0, 10.0),
      gravity: 0.1, friction: 0.992,
      trail: true, sparks: true, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 20, goldHue);
  return particles;
}

// ---- 冠 (Kamuro) - 3D 致密金色长拖尾 ----
function kamuroPattern(cx: number, cy: number, c: Colors): ParticleOptions[] {
  const particles: ParticleOptions[] = [];
  const count = 300;
  for (let i = 0; i < count; i++) {
    const theta = (Math.PI * 2 * i) / count + random(-0.08, 0.08);
    const phi = Math.acos(random(-1, 1));
    const speed = random(2, 9);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue: c.hue + random(-5, 5), hue2: c.hue2, hue3: c.hue3,
      colorMode: c.mode,
      saturation: 100, lightness: random(70, 90),
      size: random(1, 2), life: random(7.0, 11.0),
      gravity: 0.08, friction: 0.993,
      trail: true, sparks: Math.random() < 0.5, smoke: true,
    });
  }
  addFlashBurst(particles, cx, cy, 40, c.hue);
  return particles;
}

// ---- 辅助：中心闪光爆炸 (3D) ----
function addFlashBurst(particles: ParticleOptions[], cx: number, cy: number, count: number, hue: number): void {
  for (let i = 0; i < count; i++) {
    const theta = random(0, Math.PI * 2);
    const phi = Math.acos(random(-1, 1));
    const speed = random(1, 4);
    particles.push({
      x: cx, y: cy,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.sin(phi) * Math.sin(theta) * speed,
      vz: Math.cos(phi) * speed * Z_SPREAD,
      hue, saturation: 20, lightness: 95,
      colorMode: 'single',
      size: random(1, 3), life: random(0.1, 0.3),
      gravity: 0.01, friction: 0.95,
      flash: true,
    });
  }
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
