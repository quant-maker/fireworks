// ============================================================
// utils.ts - 工具函数
// ============================================================

/** 随机浮点数 [min, max) */
export function random(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

/** 随机整数 [min, max] */
export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** 从数组中随机取一个元素 */
export function randomPick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** HSL 转 CSS 字符串 */
export function hsl(h: number, s: number, l: number, a = 1): string {
  return `hsla(${h}, ${s}%, ${l}%, ${a})`;
}

/** 生成随机鲜艳颜色的色调 */
export function randomHue(): number {
  return random(0, 360);
}

/** 二维向量 */
export interface Vec2 {
  x: number;
  y: number;
}

/** 线性插值 */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 将值限制在 [min, max] 范围内 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 两点距离 */
export function dist(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}
