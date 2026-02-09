// ============================================================
// textFirework.ts - 文字烟花 (3D 版)
// ============================================================

import type { ParticleOptions } from './particle';
import { random, randomHue } from './utils';

/**
 * 将文字转换为粒子目标坐标
 * 使用离屏 Canvas 渲染文字，采样像素点
 * 单行显示，自动缩放字号铺满屏幕宽度
 * 粒子带有 z 轴随机速度，产生 3D 扩散效果后收回
 */
export function textToParticles(
  text: string,
  canvasWidth: number,
  canvasHeight: number
): ParticleOptions[] {
  // 创建离屏 Canvas
  const offscreen = document.createElement('canvas');
  offscreen.width = canvasWidth;
  offscreen.height = canvasHeight;

  const octx = offscreen.getContext('2d')!;
  octx.clearRect(0, 0, offscreen.width, offscreen.height);

  const fontFamily = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
  const usableWidth = canvasWidth * 0.9; // 留 10% 边距

  // 先用基准字号测量文字实际宽度，再按比例缩放铺满屏幕
  const testSize = 100;
  octx.font = `bold ${testSize}px ${fontFamily}`;
  const measuredWidth = octx.measureText(text).width;
  let fontSize = Math.floor((usableWidth / measuredWidth) * testSize);

  // 保底最小 40px
  fontSize = Math.max(fontSize, 40);

  // 绘制文字
  octx.font = `bold ${fontSize}px ${fontFamily}`;
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.fillStyle = '#fff';
  octx.fillText(text, canvasWidth / 2, canvasHeight * 0.3);

  // 采样像素
  const imageData = octx.getImageData(0, 0, offscreen.width, offscreen.height);
  const pixels = imageData.data;
  const points: { x: number; y: number }[] = [];

  // 每隔 step 像素采样一个点
  const step = Math.max(3, Math.floor(fontSize / 20));

  for (let y = 0; y < offscreen.height; y += step) {
    for (let x = 0; x < offscreen.width; x += step) {
      const idx = (y * offscreen.width + x) * 4;
      if (pixels[idx + 3] > 128) {
        points.push({ x, y });
      }
    }
  }

  // 如果采样点太多，随机抽取
  const maxPoints = 600;
  let selectedPoints = points;
  if (points.length > maxPoints) {
    selectedPoints = [];
    const shuffled = [...points].sort(() => Math.random() - 0.5);
    selectedPoints = shuffled.slice(0, maxPoints);
  }

  // 生成粒子参数，初始位置集中，目标位置为文字像素点
  const hue = randomHue();
  const particles: ParticleOptions[] = [];

  for (const pt of selectedPoints) {
    const angle = random(0, Math.PI * 2);
    const speed = random(2, 8);
    particles.push({
      x: 0, // 会被 Firework.explode 覆盖
      y: 0,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      vz: random(-3, 3), // 3D 深度扩散
      hue: hue + random(-30, 30),
      saturation: 100,
      lightness: random(60, 80),
      size: random(2, 3.5),
      life: random(3.5, 5.0),
      gravity: 0.03,
      friction: 0.98,
      targetX: pt.x,
      targetY: pt.y,
    });
  }

  return particles;
}
