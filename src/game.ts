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

export function generateShow(showName: string, _duration: number): FireworkShow {
  const shows: Record<string, () => FireworkShow> = {
    '欢迎烟花': makeWelcomeShow,
    '星光点点': makeStarlightShow,
    '心花怒放': makeHeartBloomShow,
    '金色瀑布': makeGoldenWaterfallShow,
    '双龙戏珠': makeDragonShow,
    '满天星斗': makeStarfieldShow,
    '银柳垂烟': makeWillowShow,
    '冠冕之光': makeCrownShow,
    '终极烟花秀': makeFinalShow,
  };

  const gen = shows[showName];
  return gen ? gen() : makeWelcomeShow();
}

/** 辅助：生成一发烟花 */
function fw(time: number, x: number, pattern: PatternName, hue?: number): ShowFirework {
  return { time, x, pattern, hue };
}

/** 辅助：左右对称发射 */
function pair(time: number, offset: number, pattern: PatternName, hue?: number): ShowFirework[] {
  return [
    fw(time, 0.5 - offset, pattern, hue),
    fw(time, 0.5 + offset, pattern, hue),
  ];
}

// ---- 欢迎烟花：轻松愉快的开场，各种样式轮番展示 ----
function makeWelcomeShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];
  // 逐个展示：每隔 1.2 秒一发，左右交替
  const showcase: PatternName[] = ['circle', 'star', 'heart', 'chrysanthemum', 'peony', 'ring'];
  for (let i = 0; i < showcase.length; i++) {
    fireworks.push(fw(i * 1.2, i % 2 === 0 ? 0.35 : 0.65, showcase[i], i * 55));
  }
  // 中段：对称双发
  fireworks.push(...pair(8, 0.25, 'double', 30));
  fireworks.push(...pair(9.5, 0.2, 'star', 200));
  fireworks.push(...pair(11, 0.3, 'heart', 340));
  // 结尾齐射
  for (let i = 0; i < 6; i++) {
    fireworks.push(fw(13 + i * 0.3, 0.15 + i * 0.14, showcase[i], i * 60));
  }
  fireworks.sort((a, b) => a.time - b.time);
  return { name: '欢迎烟花', duration: 16, fireworks };
}

// ---- 星光点点：小而密集的闪烁，像夜空中的星星 ----
function makeStarlightShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];
  // 第一波：零星闪烁，随机位置
  for (let i = 0; i < 8; i++) {
    fireworks.push(fw(i * 0.8, 0.15 + Math.random() * 0.7, 'twinkle', 40 + Math.random() * 40));
  }
  // 第二波：加密，circle + twinkle 交替
  for (let i = 0; i < 10; i++) {
    const t = 7 + i * 0.5;
    fireworks.push(fw(t, 0.1 + Math.random() * 0.8, i % 2 === 0 ? 'twinkle' : 'circle', 50 + Math.random() * 30));
  }
  // 高潮：满天星爆，短时间大量 twinkle
  for (let i = 0; i < 12; i++) {
    fireworks.push(fw(13 + i * 0.2, 0.1 + Math.random() * 0.8, 'twinkle', 30 + Math.random() * 60));
  }
  fireworks.sort((a, b) => a.time - b.time);
  return { name: '星光点点', duration: 17, fireworks };
}

// ---- 心花怒放：以心形为主题，浪漫的粉红色调 ----
function makeHeartBloomShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];
  // 开场：中央一颗大心
  fireworks.push(fw(0.5, 0.5, 'heart', 340));
  // 双心对称
  fireworks.push(...pair(2.5, 0.2, 'heart', 350));
  // 三连心，从左到右
  fireworks.push(fw(4.5, 0.25, 'heart', 330));
  fireworks.push(fw(5.0, 0.50, 'heart', 340));
  fireworks.push(fw(5.5, 0.75, 'heart', 350));
  // 环绕装饰
  fireworks.push(...pair(7, 0.3, 'ring', 300));
  fireworks.push(fw(8.5, 0.5, 'heart', 345));
  // 心形雨：密集下落
  for (let i = 0; i < 8; i++) {
    fireworks.push(fw(10 + i * 0.35, 0.15 + i * 0.1, 'heart', 330 + Math.random() * 30));
  }
  // 终章：对称心形 + 中央大心
  fireworks.push(...pair(13.5, 0.25, 'heart', 350));
  fireworks.push(...pair(13.5, 0.1, 'ring', 310));
  fireworks.push(fw(14.5, 0.5, 'heart', 340));
  fireworks.sort((a, b) => a.time - b.time);
  return { name: '心花怒放', duration: 17, fireworks };
}

// ---- 金色瀑布：瀑布 + 菊花为主，暖金色调，从上往下层叠 ----
function makeGoldenWaterfallShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];
  const gold = () => 35 + Math.random() * 15; // 金色色相范围
  // 开场：三道瀑布并排
  fireworks.push(fw(0.5, 0.25, 'waterfall', gold()));
  fireworks.push(fw(1.0, 0.50, 'waterfall', gold()));
  fireworks.push(fw(1.5, 0.75, 'waterfall', gold()));
  // 瀑布间点缀菊花
  fireworks.push(fw(3, 0.35, 'chrysanthemum', gold()));
  fireworks.push(fw(3.8, 0.65, 'chrysanthemum', gold()));
  // 五道瀑布齐下
  for (let i = 0; i < 5; i++) {
    fireworks.push(fw(5.5 + i * 0.3, 0.15 + i * 0.175, 'waterfall', gold()));
  }
  // 菊花对称
  fireworks.push(...pair(8, 0.25, 'chrysanthemum', gold()));
  fireworks.push(fw(9, 0.5, 'kamuro', gold()));
  // 终章：瀑布墙
  for (let i = 0; i < 7; i++) {
    fireworks.push(fw(11 + i * 0.2, 0.1 + i * 0.13, 'waterfall', gold()));
  }
  // 最后一发大菊花
  fireworks.push(fw(13.5, 0.5, 'chrysanthemum', gold()));
  fireworks.sort((a, b) => a.time - b.time);
  return { name: '金色瀑布', duration: 16, fireworks };
}

// ---- 双龙戏珠：左右对称编排，螺旋 + 双发为主，像两条龙交替 ----
function makeDragonShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];
  // 左龙：从左向中
  fireworks.push(fw(0.5, 0.15, 'spiral', 120));
  fireworks.push(fw(1.3, 0.25, 'spiral', 130));
  fireworks.push(fw(2.1, 0.35, 'double', 140));
  // 右龙：从右向中
  fireworks.push(fw(0.5, 0.85, 'spiral', 200));
  fireworks.push(fw(1.3, 0.75, 'spiral', 210));
  fireworks.push(fw(2.1, 0.65, 'double', 220));
  // 会合：中央珠
  fireworks.push(fw(3.5, 0.5, 'star', 50));
  // 交叉飞舞
  fireworks.push(fw(5, 0.2, 'double', 130));
  fireworks.push(fw(5, 0.8, 'double', 210));
  fireworks.push(fw(6, 0.3, 'spiral', 140));
  fireworks.push(fw(6, 0.7, 'spiral', 200));
  fireworks.push(fw(7, 0.4, 'double', 150));
  fireworks.push(fw(7, 0.6, 'double', 190));
  // 快速交替
  for (let i = 0; i < 6; i++) {
    const t = 8.5 + i * 0.5;
    fireworks.push(fw(t, i % 2 === 0 ? 0.25 : 0.75, 'spiral', i % 2 === 0 ? 130 : 210));
  }
  // 终章：对称齐射 + 中央大星
  fireworks.push(...pair(12, 0.3, 'double', 150));
  fireworks.push(...pair(12, 0.15, 'spiral', 180));
  fireworks.push(fw(13, 0.5, 'star', 50));
  fireworks.push(...pair(13.5, 0.2, 'double', 160));
  fireworks.push(...pair(13.5, 0.35, 'spiral', 200));
  fireworks.sort((a, b) => a.time - b.time);
  return { name: '双龙戏珠', duration: 17, fireworks };
}

// ---- 满天星斗：crossette + peony 为主，彩虹色，满屏密集 ----
function makeStarfieldShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];
  // 开场：彩虹七色依次升起
  const rainbowHues = [0, 30, 60, 120, 200, 260, 310];
  for (let i = 0; i < 7; i++) {
    fireworks.push(fw(i * 0.7, 0.12 + i * 0.12, 'crossette', rainbowHues[i]));
  }
  // 中段：对称 peony 双发
  fireworks.push(...pair(6, 0.2, 'peony', 0));
  fireworks.push(...pair(7, 0.3, 'peony', 120));
  fireworks.push(...pair(8, 0.15, 'crossette', 240));
  // 密集交错
  for (let i = 0; i < 8; i++) {
    const t = 9.5 + i * 0.4;
    const patterns: PatternName[] = ['crossette', 'peony', 'star', 'circle'];
    fireworks.push(fw(t, 0.1 + Math.random() * 0.8, patterns[i % 4], (i * 45) % 360));
  }
  // 高潮：全屏齐射彩虹
  for (let i = 0; i < 10; i++) {
    fireworks.push(fw(13 + i * 0.15, 0.08 + i * 0.09, 'crossette', (i * 36) % 360));
  }
  fireworks.push(fw(15, 0.5, 'peony', 50));
  fireworks.sort((a, b) => a.time - b.time);
  return { name: '满天星斗', duration: 18, fireworks };
}

// ---- 银柳垂烟：willow 为主，优雅缓慢，银白+淡蓝色调 ----
function makeWillowShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];
  const silver = () => 200 + Math.random() * 20; // 银蓝色相
  // 缓慢开场：单发 willow，间隔长
  fireworks.push(fw(1, 0.5, 'willow', silver()));
  fireworks.push(fw(3, 0.3, 'willow', silver()));
  fireworks.push(fw(5, 0.7, 'willow', silver()));
  // 搭配 twinkle 做星光装饰
  fireworks.push(fw(4, 0.5, 'twinkle', silver()));
  fireworks.push(fw(6, 0.4, 'twinkle', silver()));
  // 对称双柳
  fireworks.push(...pair(7.5, 0.2, 'willow', silver()));
  fireworks.push(fw(9, 0.5, 'chrysanthemum', silver()));
  // 三柳并排
  fireworks.push(fw(10.5, 0.25, 'willow', silver()));
  fireworks.push(fw(10.8, 0.50, 'willow', silver()));
  fireworks.push(fw(11.1, 0.75, 'willow', silver()));
  // 点缀 twinkle
  fireworks.push(fw(12, 0.35, 'twinkle', silver()));
  fireworks.push(fw(12.3, 0.65, 'twinkle', silver()));
  // 终章：五柳齐垂
  for (let i = 0; i < 5; i++) {
    fireworks.push(fw(14 + i * 0.25, 0.15 + i * 0.175, 'willow', silver()));
  }
  fireworks.push(fw(16, 0.5, 'willow', silver()));
  fireworks.sort((a, b) => a.time - b.time);
  return { name: '银柳垂烟', duration: 19, fireworks };
}

// ---- 冠冕之光：kamuro 为主，华丽庄重，金+紫色调 ----
function makeCrownShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];
  // 开场：中央 kamuro 大花冠
  fireworks.push(fw(1, 0.5, 'kamuro', 45));
  // 两侧 peony 护卫
  fireworks.push(...pair(3, 0.25, 'peony', 280));
  // 中央再来
  fireworks.push(fw(5, 0.5, 'kamuro', 50));
  // 对称 chrysanthemum 铺垫
  fireworks.push(...pair(6.5, 0.2, 'chrysanthemum', 40));
  fireworks.push(...pair(6.5, 0.35, 'double', 290));
  // 三连 kamuro
  fireworks.push(fw(8.5, 0.3, 'kamuro', 45));
  fireworks.push(fw(9.0, 0.5, 'kamuro', 50));
  fireworks.push(fw(9.5, 0.7, 'kamuro', 55));
  // 华丽交错
  fireworks.push(...pair(11, 0.15, 'peony', 285));
  fireworks.push(...pair(11.5, 0.3, 'kamuro', 48));
  fireworks.push(fw(12.5, 0.5, 'double', 280));
  // 终章：全屏 kamuro 齐放
  for (let i = 0; i < 5; i++) {
    fireworks.push(fw(14 + i * 0.3, 0.15 + i * 0.175, 'kamuro', 40 + i * 5));
  }
  fireworks.push(...pair(15.5, 0.2, 'peony', 290));
  fireworks.push(fw(16, 0.5, 'kamuro', 50));
  fireworks.sort((a, b) => a.time - b.time);
  return { name: '冠冕之光', duration: 19, fireworks };
}

// ---- 终极烟花秀：集大成，所有样式，四段式高潮叙事 ----
function makeFinalShow(): FireworkShow {
  const fireworks: ShowFirework[] = [];

  // === 第一章：序幕 (0-8s) - 缓慢单发，逐个展示 ===
  const intro: PatternName[] = ['circle', 'star', 'heart', 'chrysanthemum'];
  for (let i = 0; i < intro.length; i++) {
    fireworks.push(fw(i * 2, 0.3 + (i % 2) * 0.4, intro[i], i * 80));
  }

  // === 第二章：发展 (8-16s) - 对称双发，节奏加快 ===
  fireworks.push(...pair(8, 0.2, 'peony', 0));
  fireworks.push(...pair(9.2, 0.25, 'crossette', 60));
  fireworks.push(...pair(10.4, 0.3, 'double', 120));
  fireworks.push(...pair(11.6, 0.2, 'spiral', 180));
  fireworks.push(...pair(12.8, 0.25, 'ring', 240));
  fireworks.push(...pair(14, 0.3, 'kamuro', 300));
  // 中间穿插单发装饰
  fireworks.push(fw(9.8, 0.5, 'twinkle', 50));
  fireworks.push(fw(12.2, 0.5, 'twinkle', 200));

  // === 第三章：高潮 (16-24s) - 密集齐射，快速交替 ===
  const allP: PatternName[] = [
    'circle', 'star', 'heart', 'waterfall', 'double',
    'spiral', 'chrysanthemum', 'crossette', 'peony', 'willow', 'kamuro',
  ];
  for (let i = 0; i < 20; i++) {
    const t = 16 + i * 0.35;
    fireworks.push(fw(t, 0.1 + Math.random() * 0.8, allP[i % allP.length], (i * 33) % 360));
  }
  // 两轮三连齐射
  fireworks.push(fw(23, 0.25, 'waterfall', 40));
  fireworks.push(fw(23, 0.50, 'waterfall', 45));
  fireworks.push(fw(23, 0.75, 'waterfall', 50));
  fireworks.push(fw(24, 0.2, 'kamuro', 40));
  fireworks.push(fw(24, 0.5, 'kamuro', 45));
  fireworks.push(fw(24, 0.8, 'kamuro', 50));

  // === 第四章：尾声 (25-30s) - 心形收尾，温馨结束 ===
  // 对称心形从外向内
  fireworks.push(...pair(25.5, 0.35, 'heart', 340));
  fireworks.push(...pair(26.5, 0.2, 'heart', 345));
  fireworks.push(fw(27.5, 0.5, 'heart', 350));
  // 最后的满屏齐射
  for (let i = 0; i < 8; i++) {
    fireworks.push(fw(28.5 + i * 0.12, 0.1 + i * 0.11, allP[i % allP.length], (i * 45) % 360));
  }
  // 最终一发
  fireworks.push(fw(30, 0.5, 'heart', 350));

  fireworks.sort((a, b) => a.time - b.time);
  return { name: '终极烟花秀', duration: 33, fireworks };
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
