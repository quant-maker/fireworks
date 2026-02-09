// ============================================================
// game.ts - 游戏系统：节奏挑战 + 关卡解锁
// ============================================================

import type { PatternName } from './patterns';

/** 关卡难度 */
export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert' | 'master';

/** 关卡定义 */
export interface Level {
  id: number;
  name: string;
  difficulty: Difficulty;
  description: string;
  /** 需要点击的拍数 */
  beatCount: number;
  /** 每拍的间隔（毫秒） */
  beatInterval: number;
  /** 允许的误差窗口（毫秒），越小越难 */
  toleranceMs: number;
  /** 通关需要的最低完美率 (0-1) */
  requiredPerfectRate: number;
  /** 解锁的烟花样式 */
  unlockPatterns: PatternName[];
  /** 解锁的烟花秀（自动编排名称） */
  unlockShowName: string;
  /** 是否已解锁 */
  unlocked: boolean;
  /** 最高得分 */
  highScore: number;
  /** 最高星级 (0-3) */
  stars: number;
}

/** 单次击打评定 */
export type HitGrade = 'perfect' | 'great' | 'good' | 'miss';

/** 击打结果 */
export interface HitResult {
  grade: HitGrade;
  offsetMs: number;
  score: number;
}

/** 游戏状态 */
export type GameState = 'menu' | 'playing' | 'countdown' | 'result' | 'show' | 'freeplay';

/** 烟花秀编排中的一个烟花 */
export interface ShowFirework {
  time: number; // 相对秀开始的时间（秒）
  x: number;    // 0-1 相对屏幕宽度
  pattern: PatternName;
  hue?: number;
}

/** 预定义烟花秀 */
export interface FireworkShow {
  name: string;
  duration: number;
  fireworks: ShowFirework[];
}

// ============ 关卡定义 ============

/** 进度数据版本号 - 关卡参数变化时递增以清除旧存档 */
const PROGRESS_VERSION = 2;

export const LEVELS: Level[] = [
  {
    id: 1,
    name: '初见烟火',
    difficulty: 'easy',
    description: '跟着节拍点击屏幕，感受烟花的节奏',
    beatCount: 6,
    beatInterval: 1500,
    toleranceMs: 600,
    requiredPerfectRate: 0.2,
    unlockPatterns: ['circle', 'star'],
    unlockShowName: '星光点点',
    unlocked: true,
    highScore: 0,
    stars: 0,
  },
  {
    id: 2,
    name: '繁花似锦',
    difficulty: 'easy',
    description: '加快节奏，释放更多烟花',
    beatCount: 8,
    beatInterval: 1300,
    toleranceMs: 550,
    requiredPerfectRate: 0.25,
    unlockPatterns: ['heart', 'ring'],
    unlockShowName: '心花怒放',
    unlocked: false,
    highScore: 0,
    stars: 0,
  },
  {
    id: 3,
    name: '流光溢彩',
    difficulty: 'normal',
    description: '考验你的节奏感，精准度要求更高',
    beatCount: 10,
    beatInterval: 1100,
    toleranceMs: 500,
    requiredPerfectRate: 0.3,
    unlockPatterns: ['chrysanthemum', 'waterfall'],
    unlockShowName: '金色瀑布',
    unlocked: false,
    highScore: 0,
    stars: 0,
  },
  {
    id: 4,
    name: '火树银花',
    difficulty: 'normal',
    description: '变速节拍，小心跟上！',
    beatCount: 12,
    beatInterval: 1000,
    toleranceMs: 450,
    requiredPerfectRate: 0.3,
    unlockPatterns: ['spiral', 'double'],
    unlockShowName: '双龙戏珠',
    unlocked: false,
    highScore: 0,
    stars: 0,
  },
  {
    id: 5,
    name: '万紫千红',
    difficulty: 'hard',
    description: '快速连击，释放璀璨烟花雨',
    beatCount: 16,
    beatInterval: 900,
    toleranceMs: 400,
    requiredPerfectRate: 0.35,
    unlockPatterns: ['peony', 'crossette'],
    unlockShowName: '满天星斗',
    unlocked: false,
    highScore: 0,
    stars: 0,
  },
  {
    id: 6,
    name: '天女散花',
    difficulty: 'hard',
    description: '极限节奏，展现烟花艺术',
    beatCount: 20,
    beatInterval: 800,
    toleranceMs: 350,
    requiredPerfectRate: 0.35,
    unlockPatterns: ['willow', 'twinkle'],
    unlockShowName: '银柳垂烟',
    unlocked: false,
    highScore: 0,
    stars: 0,
  },
  {
    id: 7,
    name: '烟花大师',
    difficulty: 'expert',
    description: '只有真正的大师才能通过',
    beatCount: 24,
    beatInterval: 700,
    toleranceMs: 300,
    requiredPerfectRate: 0.4,
    unlockPatterns: ['kamuro'],
    unlockShowName: '冠冕之光',
    unlocked: false,
    highScore: 0,
    stars: 0,
  },
  {
    id: 8,
    name: '终极烟花秀',
    difficulty: 'master',
    description: '集大成者！通关解锁终极烟花秀',
    beatCount: 30,
    beatInterval: 600,
    toleranceMs: 280,
    requiredPerfectRate: 0.45,
    unlockPatterns: [],
    unlockShowName: '终极烟花秀',
    unlocked: false,
    highScore: 0,
    stars: 0,
  },
];

// ============ 烟花秀编排 ============

/** 免费的欢迎烟花秀名称，始终解锁 */
export const FREE_SHOW_NAME = '欢迎烟花';

export function generateShow(showName: string, duration: number): FireworkShow {
  const shows: Record<string, () => FireworkShow> = {
    '欢迎烟花': () => makeShow('欢迎烟花', 12, ['circle', 'star', 'heart', 'chrysanthemum'], 10),
    '星光点点': () => makeShow('星光点点', 10, ['circle', 'star'], 6),
    '心花怒放': () => makeShow('心花怒放', 12, ['heart', 'ring', 'circle'], 8),
    '金色瀑布': () => makeShow('金色瀑布', 15, ['waterfall', 'chrysanthemum', 'circle'], 10),
    '双龙戏珠': () => makeShow('双龙戏珠', 15, ['double', 'spiral', 'star'], 12),
    '满天星斗': () => makeShow('满天星斗', 18, ['peony', 'crossette', 'star', 'circle'], 15),
    '银柳垂烟': () => makeShow('银柳垂烟', 18, ['willow', 'twinkle', 'chrysanthemum'], 14),
    '冠冕之光': () => makeShow('冠冕之光', 20, ['kamuro', 'peony', 'chrysanthemum', 'double'], 18),
    '终极烟花秀': () => makeFinalShow(),
  };

  const gen = shows[showName];
  return gen ? gen() : makeShow(showName, duration, ['circle', 'star'], 5);
}

function makeShow(name: string, duration: number, patterns: PatternName[], count: number): FireworkShow {
  const fireworks: ShowFirework[] = [];
  for (let i = 0; i < count; i++) {
    fireworks.push({
      time: (i / count) * duration * 0.85 + Math.random() * 0.5,
      x: 0.15 + Math.random() * 0.7,
      pattern: patterns[i % patterns.length],
      hue: Math.random() * 360,
    });
  }
  // 尾声大量齐射
  const finaleCount = Math.floor(count * 0.6);
  for (let i = 0; i < finaleCount; i++) {
    fireworks.push({
      time: duration * 0.85 + Math.random() * duration * 0.15,
      x: 0.1 + Math.random() * 0.8,
      pattern: patterns[Math.floor(Math.random() * patterns.length)],
      hue: Math.random() * 360,
    });
  }
  fireworks.sort((a, b) => a.time - b.time);
  return { name, duration, fireworks };
}

function makeFinalShow(): FireworkShow {
  const allPatterns: PatternName[] = [
    'circle', 'star', 'heart', 'waterfall', 'double', 'twinkle',
    'spiral', 'chrysanthemum', 'ring', 'crossette', 'peony', 'willow', 'kamuro',
  ];
  const duration = 30;
  const fireworks: ShowFirework[] = [];

  // 开场：缓慢单发
  for (let i = 0; i < 5; i++) {
    fireworks.push({
      time: i * 1.5, x: 0.3 + Math.random() * 0.4,
      pattern: allPatterns[i % allPatterns.length],
      hue: i * 60,
    });
  }
  // 中段：双发、三发
  for (let i = 0; i < 15; i++) {
    fireworks.push({
      time: 8 + i * 0.8 + Math.random() * 0.3,
      x: 0.15 + Math.random() * 0.7,
      pattern: allPatterns[Math.floor(Math.random() * allPatterns.length)],
      hue: Math.random() * 360,
    });
  }
  // 高潮：快速齐射
  for (let i = 0; i < 25; i++) {
    fireworks.push({
      time: 20 + i * 0.25 + Math.random() * 0.15,
      x: 0.1 + Math.random() * 0.8,
      pattern: allPatterns[Math.floor(Math.random() * allPatterns.length)],
      hue: Math.random() * 360,
    });
  }
  // 尾声：心形收尾
  for (let i = 0; i < 5; i++) {
    fireworks.push({
      time: 27 + i * 0.5,
      x: 0.3 + i * 0.1,
      pattern: 'heart',
      hue: 350,
    });
  }

  fireworks.sort((a, b) => a.time - b.time);
  return { name: '终极烟花秀', duration, fireworks };
}

// ============ GameEngine ============

export class GameEngine {
  state: GameState = 'menu';
  currentLevel: Level | null = null;
  levels = LEVELS;

  // 游戏进行中状态
  beats: number[] = []; // 每个拍子的预定时间
  currentBeatIndex = 0;
  hits: HitResult[] = [];
  score = 0;
  combo = 0;
  maxCombo = 0;
  gameStartTime = 0;

  // 倒计时
  countdownValue = 3;
  countdownStart = 0;

  // 节拍可视化
  beatPulse = 0; // 0-1, 拍子闪烁强度

  // 烟花秀
  currentShow: FireworkShow | null = null;
  showStartTime = 0;
  showFireworkIndex = 0;

  // 回调
  onFirework?: (x: number, pattern: PatternName, hue?: number) => void;
  onStateChange?: (state: GameState) => void;

  constructor() {
    this.loadProgress();
  }

  /** 保存进度到 localStorage */
  saveProgress(): void {
    const data = {
      version: PROGRESS_VERSION,
      levels: this.levels.map(l => ({
        id: l.id,
        unlocked: l.unlocked,
        highScore: l.highScore,
        stars: l.stars,
      })),
    };
    try {
      localStorage.setItem('fireworks-game-progress', JSON.stringify(data));
    } catch (e) {
      // ignore
    }
  }

  /** 从 localStorage 恢复进度 */
  loadProgress(): void {
    try {
      const raw = localStorage.getItem('fireworks-game-progress');
      if (!raw) return;
      const parsed = JSON.parse(raw);

      // 版本检查 - 旧版本或无版本号的数据直接清除
      if (!parsed.version || parsed.version < PROGRESS_VERSION) {
        localStorage.removeItem('fireworks-game-progress');
        return;
      }

      const data = parsed.levels as Array<{ id: number; unlocked: boolean; highScore: number; stars: number }>;
      for (const saved of data) {
        const level = this.levels.find(l => l.id === saved.id);
        if (level) {
          level.unlocked = saved.unlocked;
          level.highScore = saved.highScore;
          level.stars = saved.stars;
        }
      }
    } catch (e) {
      // ignore
    }
  }

  /** 开始某个关卡 */
  startLevel(levelId: number): void {
    const level = this.levels.find(l => l.id === levelId);
    if (!level || !level.unlocked) return;

    this.currentLevel = level;
    this.state = 'countdown';
    this.countdownValue = 3;
    this.countdownStart = performance.now();
    this.onStateChange?.('countdown');
  }

  /** 倒计时结束，开始游戏 */
  private beginPlay(): void {
    if (!this.currentLevel) return;
    this.state = 'playing';
    this.gameStartTime = performance.now();
    this.currentBeatIndex = 0;
    this.hits = [];
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;

    // 生成拍子时间线
    this.beats = [];
    for (let i = 0; i < this.currentLevel.beatCount; i++) {
      this.beats.push(this.gameStartTime + (i + 1) * this.currentLevel.beatInterval);
    }

    this.onStateChange?.('playing');
  }

  /** 玩家点击（击打） */
  hit(now: number): HitResult | null {
    if (this.state !== 'playing' || !this.currentLevel) return null;
    if (this.currentBeatIndex >= this.beats.length) return null;

    const beatTime = this.beats[this.currentBeatIndex];
    const offset = now - beatTime;
    const absOffset = Math.abs(offset);
    const tolerance = this.currentLevel.toleranceMs;

    let grade: HitGrade;
    let pts: number;

    if (absOffset <= tolerance * 0.3) {
      grade = 'perfect';
      pts = 100;
    } else if (absOffset <= tolerance * 0.6) {
      grade = 'great';
      pts = 70;
    } else if (absOffset <= tolerance) {
      grade = 'good';
      pts = 40;
    } else if (offset > tolerance) {
      // 太晚了，miss 这个拍子
      grade = 'miss';
      pts = 0;
    } else {
      // 太早了，不消耗拍子
      return null;
    }

    const result: HitResult = { grade, offsetMs: offset, score: pts };
    this.hits.push(result);
    this.currentBeatIndex++;

    if (grade === 'miss') {
      this.combo = 0;
    } else {
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      // combo 加分
      pts += Math.floor(this.combo * 5);
    }
    this.score += pts;
    result.score = pts;

    // 检查是否全部完成
    if (this.currentBeatIndex >= this.beats.length) {
      setTimeout(() => this.finishLevel(), 500);
    }

    return result;
  }

  /** 更新（每帧调用） */
  update(now: number): void {
    if (this.state === 'countdown') {
      const elapsed = now - this.countdownStart;
      this.countdownValue = 3 - Math.floor(elapsed / 1000);
      if (this.countdownValue <= 0) {
        this.beginPlay();
      }
      return;
    }

    if (this.state === 'playing' && this.currentLevel) {
      // 检查是否有 miss（拍子过了 tolerance 还没被击中）
      if (this.currentBeatIndex < this.beats.length) {
        const beatTime = this.beats[this.currentBeatIndex];
        if (now - beatTime > this.currentLevel.toleranceMs) {
          this.hits.push({ grade: 'miss', offsetMs: now - beatTime, score: 0 });
          this.combo = 0;
          this.currentBeatIndex++;
          if (this.currentBeatIndex >= this.beats.length) {
            setTimeout(() => this.finishLevel(), 500);
          }
        }
      }

      // 节拍脉冲动画
      if (this.currentBeatIndex < this.beats.length) {
        const nextBeat = this.beats[this.currentBeatIndex];
        const timeToBeat = nextBeat - now;
        if (timeToBeat > 0 && timeToBeat < 500) {
          this.beatPulse = 1 - timeToBeat / 500;
        } else {
          this.beatPulse = 0;
        }
      }
    }

    if (this.state === 'show' && this.currentShow) {
      const elapsed = (now - this.showStartTime) / 1000;
      // 触发烟花
      while (this.showFireworkIndex < this.currentShow.fireworks.length) {
        const fw = this.currentShow.fireworks[this.showFireworkIndex];
        if (fw.time <= elapsed) {
          this.onFirework?.(fw.x, fw.pattern, fw.hue);
          this.showFireworkIndex++;
        } else {
          break;
        }
      }
      // 秀结束
      if (elapsed >= this.currentShow.duration + 3) {
        this.state = 'menu';
        this.currentShow = null;
        this.onStateChange?.('menu');
      }
    }
  }

  /** 完成关卡，计算评定 */
  private finishLevel(): void {
    if (!this.currentLevel) return;

    const perfectCount = this.hits.filter(h => h.grade === 'perfect').length;
    const greatCount = this.hits.filter(h => h.grade === 'great').length;
    const goodCount = this.hits.filter(h => h.grade === 'good').length;
    const missCount = this.hits.filter(h => h.grade === 'miss').length;
    const total = this.hits.length;

    // 加权质量分 (perfect=1.0, great=0.8, good=0.5, miss=0)
    const qualityScore = total > 0
      ? (perfectCount * 1.0 + greatCount * 0.8 + goodCount * 0.5) / total
      : 0;

    // 计算星级 - 基于加权质量分
    const req = this.currentLevel.requiredPerfectRate;
    let stars = 0;
    if (qualityScore >= req) stars = 1;
    if (qualityScore >= req + 0.15) stars = 2;
    if (qualityScore >= req + 0.25) stars = 3;

    // 更新记录
    if (this.score > this.currentLevel.highScore) {
      this.currentLevel.highScore = this.score;
    }
    if (stars > this.currentLevel.stars) {
      this.currentLevel.stars = stars;
    }

    // 解锁下一关
    if (stars >= 1) {
      const nextLevel = this.levels.find(l => l.id === this.currentLevel!.id + 1);
      if (nextLevel) {
        nextLevel.unlocked = true;
      }
    }

    this.saveProgress();
    this.state = 'result';
    this.onStateChange?.('result');
  }

  /** 获取当前关卡结果 */
  getResult(): {
    score: number;
    stars: number;
    perfectCount: number;
    greatCount: number;
    goodCount: number;
    missCount: number;
    maxCombo: number;
    passed: boolean;
  } | null {
    if (!this.currentLevel) return null;
    const perfectCount = this.hits.filter(h => h.grade === 'perfect').length;
    const greatCount = this.hits.filter(h => h.grade === 'great').length;
    const goodCount = this.hits.filter(h => h.grade === 'good').length;
    const missCount = this.hits.filter(h => h.grade === 'miss').length;
    const passed = this.currentLevel.stars >= 1;

    return {
      score: this.score,
      stars: this.currentLevel.stars,
      perfectCount, greatCount, goodCount, missCount,
      maxCombo: this.maxCombo,
      passed,
    };
  }

  /** 播放烟花秀 */
  playShow(showName: string): void {
    this.currentShow = generateShow(showName, 15);
    this.showStartTime = performance.now();
    this.showFireworkIndex = 0;
    this.state = 'show';
    this.onStateChange?.('show');
  }

  /** 进入自由模式 */
  enterFreeplay(): void {
    this.state = 'freeplay';
    this.onStateChange?.('freeplay');
  }

  /** 返回菜单 */
  goToMenu(): void {
    this.state = 'menu';
    this.currentLevel = null;
    this.currentShow = null;
    this.onStateChange?.('menu');
  }

  /** 获取下一拍的进度 (0-1), 1 表示正好在拍子上 */
  getBeatProgress(now: number): number {
    if (this.state !== 'playing' || this.currentBeatIndex >= this.beats.length) return 0;
    const nextBeat = this.beats[this.currentBeatIndex];
    const interval = this.currentLevel?.beatInterval ?? 1000;
    const prevBeat = nextBeat - interval;
    const progress = (now - prevBeat) / interval;
    return Math.max(0, Math.min(1, progress));
  }
}
