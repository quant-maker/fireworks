// ============================================================
// audio.ts - 完整音效链：点燃→上升→爆炸→噼里啪啦
// ============================================================

let audioCtx: AudioContext | null = null;
let audioEnabled = true;
let audioInitialized = false;

/** 主增益节点，用于全局音量控制 */
let masterGain: GainNode | null = null;

export function initAudio(): void {
  if (audioInitialized) return;
  try {
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 1.0;
    masterGain.connect(audioCtx.destination);
    audioInitialized = true;
  } catch (e) {
    console.warn('Web Audio API not supported:', e);
  }
}

function ensureRunning(): boolean {
  if (!audioCtx || !audioEnabled) return false;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return true;
}

function dest(): AudioNode {
  return masterGain ?? audioCtx!.destination;
}

export function setAudioEnabled(enabled: boolean): void {
  audioEnabled = enabled;
}

export function isAudioEnabled(): boolean {
  return audioEnabled;
}

/** 创建白噪声 buffer */
function createNoiseBuffer(duration: number): AudioBuffer {
  const ctx = audioCtx!;
  const size = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * 播放点燃嘶嘶声 - 短促的嘶嘶噼噼声
 */
export function playIgnite(): void {
  if (!ensureRunning() || !audioCtx) return;
  const ctx = audioCtx;
  const now = ctx.currentTime;
  const duration = 0.25;

  // 高频噪声模拟火花嘶嘶
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(duration);

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 5000;

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.value = 8000;
  bandpass.Q.value = 3;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.12, now + 0.015);
  gain.gain.setValueAtTime(0.12, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  noise.connect(highpass);
  highpass.connect(bandpass);
  bandpass.connect(gain);
  gain.connect(dest());

  noise.start(now);
  noise.stop(now + duration);
}

/**
 * 播放上升呼啸声 - 尖锐的一飞冲天感
 * 使用锯齿波+方波叠加，频率快速上升，带谐波使其更尖锐
 */
export function playLaunch(): void {
  if (!ensureRunning() || !audioCtx) return;
  const ctx = audioCtx;
  const now = ctx.currentTime;
  const duration = 0.7;

  // 1) 主音调 - 锯齿波，从低到极高，尖锐穿透
  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(200, now);
  osc1.frequency.exponentialRampToValueAtTime(2500, now + duration * 0.8);
  osc1.frequency.exponentialRampToValueAtTime(3500, now + duration * 0.95);

  const osc1Gain = ctx.createGain();
  osc1Gain.gain.setValueAtTime(0.01, now);
  osc1Gain.gain.linearRampToValueAtTime(0.18, now + duration * 0.3);
  osc1Gain.gain.setValueAtTime(0.18, now + duration * 0.7);
  osc1Gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc1.connect(osc1Gain);
  osc1Gain.connect(dest());

  // 2) 高次谐波 - 方波，更高音域，增加尖锐感
  const osc2 = ctx.createOscillator();
  osc2.type = 'square';
  osc2.frequency.setValueAtTime(400, now);
  osc2.frequency.exponentialRampToValueAtTime(4000, now + duration * 0.85);

  const osc2Gain = ctx.createGain();
  osc2Gain.gain.setValueAtTime(0.005, now);
  osc2Gain.gain.linearRampToValueAtTime(0.08, now + duration * 0.4);
  osc2Gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc2.connect(osc2Gain);
  osc2Gain.connect(dest());

  // 3) 风声/嗖声 - 更响亮的高频噪声
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(duration);

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(2000, now);
  highpass.frequency.exponentialRampToValueAtTime(12000, now + duration);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.02, now);
  noiseGain.gain.linearRampToValueAtTime(0.15, now + duration * 0.5);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  noise.connect(highpass);
  highpass.connect(noiseGain);
  noiseGain.connect(dest());

  // 4) 火花拖尾的嘶嘶声
  const sparkNoise = ctx.createBufferSource();
  sparkNoise.buffer = createNoiseBuffer(duration * 0.6);

  const sparkBP = ctx.createBiquadFilter();
  sparkBP.type = 'bandpass';
  sparkBP.frequency.value = 7000;
  sparkBP.Q.value = 2;

  const sparkGain = ctx.createGain();
  sparkGain.gain.setValueAtTime(0.06, now);
  sparkGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.5);

  sparkNoise.connect(sparkBP);
  sparkBP.connect(sparkGain);
  sparkGain.connect(dest());

  osc1.start(now);
  osc1.stop(now + duration);
  osc2.start(now);
  osc2.stop(now + duration);
  noise.start(now);
  noise.stop(now + duration);
  sparkNoise.start(now);
  sparkNoise.stop(now + duration * 0.6);
}

/**
 * 播放爆炸声 - 响亮的轰鸣，冲击力强
 */
export function playExplosion(type: 'small' | 'medium' | 'large' = 'medium'): void {
  if (!ensureRunning() || !audioCtx) return;
  const ctx = audioCtx;
  const now = ctx.currentTime;

  const config = {
    small:  { duration: 0.5,  gain: 0.35, freq: 400, q: 2, oscFreq: 200, impactGain: 0.5 },
    medium: { duration: 0.8,  gain: 0.50, freq: 250, q: 3, oscFreq: 100, impactGain: 0.7 },
    large:  { duration: 1.2,  gain: 0.65, freq: 130, q: 5, oscFreq: 55,  impactGain: 0.9 },
  }[type];

  // 1) 白噪声爆炸 - 大音量
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(config.duration);

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(config.freq * 4, now);
  lowpass.frequency.exponentialRampToValueAtTime(config.freq * 0.2, now + config.duration);
  lowpass.Q.value = config.q;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(config.gain, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + config.duration);

  noise.connect(lowpass);
  lowpass.connect(noiseGain);
  noiseGain.connect(dest());

  // 2) 低频重击轰鸣 - 更大音量
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(config.oscFreq, now);
  osc.frequency.exponentialRampToValueAtTime(18, now + config.duration * 0.7);

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(config.gain * 0.7, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + config.duration * 0.7);

  osc.connect(oscGain);
  oscGain.connect(dest());

  // 3) 冲击波感（短促的强力中频脉冲）
  const impact = ctx.createOscillator();
  impact.type = 'triangle';
  impact.frequency.setValueAtTime(config.freq * 1.5, now);
  impact.frequency.exponentialRampToValueAtTime(25, now + 0.12);

  const impactGain = ctx.createGain();
  impactGain.gain.setValueAtTime(config.impactGain, now);
  impactGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  impact.connect(impactGain);
  impactGain.connect(dest());

  // 4) 高频爆裂碎片声 - 爆炸的尖锐成分
  const crackNoise = ctx.createBufferSource();
  crackNoise.buffer = createNoiseBuffer(0.15);

  const crackHP = ctx.createBiquadFilter();
  crackHP.type = 'highpass';
  crackHP.frequency.value = 3000;

  const crackGain = ctx.createGain();
  crackGain.gain.setValueAtTime(config.gain * 0.4, now);
  crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  crackNoise.connect(crackHP);
  crackHP.connect(crackGain);
  crackGain.connect(dest());

  noise.start(now);
  noise.stop(now + config.duration);
  osc.start(now);
  osc.stop(now + config.duration * 0.7);
  impact.start(now);
  impact.stop(now + 0.12);
  crackNoise.start(now);
  crackNoise.stop(now + 0.15);
}

/**
 * 播放噼里啪啦余声 - 爆炸后持续的密集小爆炸声
 * 更多的噼啪、更大的声音、持续更长时间
 */
export function playCrackling(): void {
  if (!ensureRunning() || !audioCtx) return;
  const ctx = audioCtx;
  const now = ctx.currentTime;

  // 密集的噼里啪啦，分三波：密集→中等→稀疏
  const totalDuration = 2.5;

  // 第一波：密集噼啪 (0-0.8s)
  const wave1Count = 15 + Math.floor(Math.random() * 8);
  for (let i = 0; i < wave1Count; i++) {
    const delay = Math.random() * 0.8;
    scheduleCrack(ctx, now + delay, 0.10 + Math.random() * 0.10);
  }

  // 第二波：中等密度 (0.5-1.5s)
  const wave2Count = 10 + Math.floor(Math.random() * 6);
  for (let i = 0; i < wave2Count; i++) {
    const delay = 0.5 + Math.random() * 1.0;
    scheduleCrack(ctx, now + delay, 0.06 + Math.random() * 0.08);
  }

  // 第三波：稀疏余声 (1.2-2.5s)
  const wave3Count = 6 + Math.floor(Math.random() * 5);
  for (let i = 0; i < wave3Count; i++) {
    const delay = 1.2 + Math.random() * 1.3;
    scheduleCrack(ctx, now + delay, 0.03 + Math.random() * 0.06);
  }
}

/** 安排一个单独的噼啪声 */
function scheduleCrack(ctx: AudioContext, time: number, volume: number): void {
  const duration = 0.02 + Math.random() * 0.04;

  // 噪声脉冲
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(duration + 0.01);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 3000 + Math.random() * 8000;
  bp.Q.value = 5 + Math.random() * 15;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(volume, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

  noise.connect(bp);
  bp.connect(gain);
  gain.connect(dest());

  noise.start(time);
  noise.stop(time + duration + 0.01);

  // 50% 概率加一个短促的音调来增加"啪"的质感
  if (Math.random() > 0.5) {
    const pop = ctx.createOscillator();
    pop.type = 'square';
    pop.frequency.setValueAtTime(1500 + Math.random() * 3000, time);
    pop.frequency.exponentialRampToValueAtTime(200, time + duration);

    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime(volume * 0.5, time);
    popGain.gain.exponentialRampToValueAtTime(0.001, time + duration * 0.8);

    pop.connect(popGain);
    popGain.connect(dest());
    pop.start(time);
    pop.stop(time + duration);
  }
}

/**
 * 播放完整的烟花音效链
 */
export function playFullSequence(size: 'small' | 'medium' | 'large' = 'medium'): void {
  playIgnite();
  // 发射声在点燃后稍微延迟
  setTimeout(() => playLaunch(), 80);
}

/**
 * 播放爆炸+余声组合
 */
export function playExplosionWithCrackling(size: 'small' | 'medium' | 'large' = 'medium'): void {
  playExplosion(size);
  // 短延迟后开始噼啪
  setTimeout(() => playCrackling(), 50 + Math.random() * 100);
}

/**
 * 播放节拍提示音 - 清脆的"哒"声，帮助小朋友感知节奏
 */
export function playTick(): void {
  if (!ensureRunning() || !audioCtx) return;
  const ctx = audioCtx;
  const now = ctx.currentTime;

  // 短促的高频音调 - 像木鱼/节拍器
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1200, now);
  osc.frequency.exponentialRampToValueAtTime(800, now + 0.06);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.25, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

  osc.connect(gain);
  gain.connect(dest());

  osc.start(now);
  osc.stop(now + 0.08);

  // 叠加一个小的噪声"click"
  const click = ctx.createBufferSource();
  click.buffer = createNoiseBuffer(0.015);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 4000;
  bp.Q.value = 8;

  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.15, now);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);

  click.connect(bp);
  bp.connect(clickGain);
  clickGain.connect(dest());

  click.start(now);
  click.stop(now + 0.015);
}
