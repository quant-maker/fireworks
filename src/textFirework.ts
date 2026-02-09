// ============================================================
// textFirework.ts - 文字烟花
// ============================================================

import type { ParticleOptions } from './particle';
import { random, randomHue } from './utils';

/**
 * 将文字转换为粒子目标坐标
 * 使用离屏 Canvas 渲染文字，采样像素点
 * 自动计算字号让文字充满屏幕宽度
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
  const usableWidth = canvasWidth * 0.85;  // 留 15% 边距
  const isPortrait = canvasHeight > canvasWidth; // 竖屏检测

  // 根据文字长度和屏幕动态计算字号，让文字尽量填满屏幕
  // 竖屏时如果文字较长，拆分为多行
  const chars = [...text]; // 正确处理 Unicode 字符
  let lines: string[];
  let fontSize: number;

  if (isPortrait && chars.length > 3) {
    // 竖屏 + 长文字：拆成多行，每行 2-3 个字
    const charsPerLine = chars.length <= 4 ? 2 : 3;
    lines = [];
    for (let i = 0; i < chars.length; i += charsPerLine) {
      lines.push(chars.slice(i, i + charsPerLine).join(''));
    }
    // 每行最多 charsPerLine 个字，字号 = 可用宽度 / 每行字数
    const maxCharsInLine = Math.max(...lines.map(l => [...l].length));
    fontSize = Math.floor(usableWidth / maxCharsInLine);
    // 同时确保多行不超出可用高度
    const usableHeight = canvasHeight * 0.4;
    const lineHeight = fontSize * 1.3;
    const totalTextHeight = lines.length * lineHeight;
    if (totalTextHeight > usableHeight) {
      fontSize = Math.floor(usableHeight / (lines.length * 1.3));
    }
  } else {
    // 横屏 或 短文字：单行显示，字号让文字充满宽度
    lines = [text];
    // 先用一个大字号测量，再按比例缩放
    const testSize = 100;
    octx.font = `bold ${testSize}px ${fontFamily}`;
    const measuredWidth = octx.measureText(text).width;
    fontSize = Math.floor((usableWidth / measuredWidth) * testSize);
    // 限制最大高度不超过屏幕 30%
    const maxHeight = canvasHeight * 0.3;
    if (fontSize > maxHeight) {
      fontSize = Math.floor(maxHeight);
    }
  }

  // 最小字号保底
  fontSize = Math.max(fontSize, 40);

  // 绘制文字（可能多行）
  octx.font = `bold ${fontSize}px ${fontFamily}`;
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.fillStyle = '#fff';

  const lineHeight = fontSize * 1.3;
  const totalHeight = lines.length * lineHeight;
  const startY = canvasHeight * 0.3 - totalHeight / 2 + lineHeight / 2;

  for (let i = 0; i < lines.length; i++) {
    octx.fillText(lines[i], canvasWidth / 2, startY + i * lineHeight);
  }

  // 采样像素
  const imageData = octx.getImageData(0, 0, offscreen.width, offscreen.height);
  const pixels = imageData.data;
  const points: { x: number; y: number }[] = [];

  // 每隔 step 像素采样一个点 - 大字号需要更密集的采样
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
