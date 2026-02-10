// ============================================================
// textFirework.ts - 文字烟花 (3D 世界坐标版)
// ============================================================

import type { ParticleOptions } from './particle';
import { random, randomHue } from './utils';

/**
 * 将文字转换为粒子目标坐标（世界空间）
 * 使用离屏 Canvas 渲染文字，采样像素点
 * 然后映射到世界坐标空间
 */
export function textToParticles(
  text: string,
): ParticleOptions[] {
  // 使用固定尺寸的离屏 Canvas 来采样文字
  const sampleW = 400;
  const sampleH = 200;
  const offscreen = document.createElement('canvas');
  offscreen.width = sampleW;
  offscreen.height = sampleH;

  const octx = offscreen.getContext('2d')!;
  octx.clearRect(0, 0, sampleW, sampleH);

  const fontFamily = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';

  // 先用基准字号测量文字实际宽度，再按比例缩放铺满
  const testSize = 100;
  octx.font = `bold ${testSize}px ${fontFamily}`;
  const measuredWidth = octx.measureText(text).width;
  const usableWidth = sampleW * 0.9;
  let fontSize = Math.floor((usableWidth / measuredWidth) * testSize);
  fontSize = Math.max(fontSize, 40);

  // 绘制文字
  octx.font = `bold ${fontSize}px ${fontFamily}`;
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.fillStyle = '#fff';
  octx.fillText(text, sampleW / 2, sampleH / 2);

  // 采样像素
  const imageData = octx.getImageData(0, 0, sampleW, sampleH);
  const pixels = imageData.data;
  const points: { x: number; y: number }[] = [];

  const step = Math.max(3, Math.floor(fontSize / 20));

  for (let y = 0; y < sampleH; y += step) {
    for (let x = 0; x < sampleW; x += step) {
      const idx = (y * sampleW + x) * 4;
      if (pixels[idx + 3] > 128) {
        points.push({ x, y });
      }
    }
  }

  // 如果采样点太多，随机抽取
  const maxPoints = 600;
  let selectedPoints = points;
  if (points.length > maxPoints) {
    const shuffled = [...points].sort(() => Math.random() - 0.5);
    selectedPoints = shuffled.slice(0, maxPoints);
  }

  // 将像素坐标映射到世界坐标
  // 文字在世界空间中居中显示，宽度约60单位，高度约30单位
  // 中心位于 (0, 60) 左右（空中）
  const worldW = 60;
  const worldH = 30;
  const worldCenterY = 60; // 文字显示在天空中部

  const hue = randomHue();
  const particles: ParticleOptions[] = [];

  for (const pt of selectedPoints) {
    // 将采样像素 (0~sampleW, 0~sampleH) 映射到世界坐标
    const targetX = ((pt.x / sampleW) - 0.5) * worldW; // 居中
    const targetY = worldCenterY + ((0.5 - pt.y / sampleH)) * worldH; // Y轴翻转并偏移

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
      size: random(1, 2),
      life: random(3.5, 5.0),
      gravity: 0.03,
      friction: 0.98,
      targetX: targetX,
      targetY: targetY,
    });
  }

  return particles;
}
