// ============================================================
// main.ts - 应用入口 V2：游戏系统 + 烟花秀 + 自由模式
// ============================================================

import { Firework } from './firework';
import { AutoLauncher } from './autoLauncher';
import { textToParticles } from './textFirework';
import {
  initAudio,
  playIgnite,
  playLaunch,
  playExplosionWithCrackling,
  playFullSequence,
  playTick,
  setAudioEnabled,
  isAudioEnabled,
} from './audio';
import { randomPick } from './utils';
import { randomPattern } from './patterns';
import type { PatternName } from './patterns';
import { GameEngine } from './game';
import type { GameState, HitGrade } from './game';
import { FREE_SHOW_NAME } from './game';

// ============================================================
// Canvas 初始化
// ============================================================

const canvas = document.getElementById('fireworks') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

let width = 0;
let height = 0;
let dpr = 1;

function resizeCanvas(): void {
  dpr = window.devicePixelRatio || 1;
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// ============================================================
// 状态
// ============================================================

const fireworks: Firework[] = [];
const autoLauncher = new AutoLauncher();
let audioInited = false;

/** 用于追踪节拍提示音，避免重复播放 */
let lastTickedBeat = -1;

// ============================================================
// 游戏引擎
// ============================================================

const game = new GameEngine();

// ============================================================
// UI 元素获取
// ============================================================

// 主菜单
const menuOverlay = document.getElementById('menu-overlay') as HTMLDivElement;
const btnChallenge = document.getElementById('btn-challenge') as HTMLDivElement;
const btnShows = document.getElementById('btn-shows') as HTMLDivElement;
const btnFreeplay = document.getElementById('btn-freeplay') as HTMLDivElement;

// 关卡选择
const levelsOverlay = document.getElementById('levels-overlay') as HTMLDivElement;
const levelsGrid = document.getElementById('levels-grid') as HTMLDivElement;
const levelsBack = document.getElementById('levels-back') as HTMLButtonElement;

// 倒计时
const countdownOverlay = document.getElementById('countdown-overlay') as HTMLDivElement;
const countdownNumber = document.getElementById('countdown-number') as HTMLDivElement;

// 游戏 HUD
const gameHud = document.getElementById('game-hud') as HTMLDivElement;
const hudScore = document.getElementById('hud-score') as HTMLDivElement;
const hudCombo = document.getElementById('hud-combo') as HTMLDivElement;
const hudProgress = document.getElementById('hud-progress') as HTMLDivElement;
const hudLevelName = document.getElementById('hud-level-name') as HTMLDivElement;

// 拍子环
const beatRing = document.getElementById('beat-ring') as HTMLDivElement;
const beatRingInner = document.getElementById('beat-ring-inner') as HTMLDivElement;
const beatHint = document.getElementById('beat-hint') as HTMLDivElement;

// 击打反馈
const hitFeedback = document.getElementById('hit-feedback') as HTMLDivElement;

// 结果
const resultOverlay = document.getElementById('result-overlay') as HTMLDivElement;
const resultTitle = document.getElementById('result-title') as HTMLDivElement;
const resultStars = document.getElementById('result-stars') as HTMLDivElement;
const resultScore = document.getElementById('result-score') as HTMLDivElement;
const resultDetails = document.getElementById('result-details') as HTMLDivElement;
const unlockedMsg = document.getElementById('unlocked-msg') as HTMLDivElement;
const resultBack = document.getElementById('result-back') as HTMLButtonElement;
const resultWatch = document.getElementById('result-watch') as HTMLButtonElement;
const resultRetry = document.getElementById('result-retry') as HTMLButtonElement;

// 烟花秀
const showsOverlay = document.getElementById('shows-overlay') as HTMLDivElement;
const showsList = document.getElementById('shows-list') as HTMLDivElement;
const showsBack = document.getElementById('shows-back') as HTMLButtonElement;
const showBanner = document.getElementById('show-banner') as HTMLDivElement;
const floatBack = document.getElementById('float-back') as HTMLDivElement;

// 自由模式控制
const freeControls = document.getElementById('free-controls') as HTMLDivElement;
const btnAuto = document.getElementById('btn-auto') as HTMLButtonElement;
const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
const textInput = document.getElementById('text-input') as HTMLInputElement;
const btnText = document.getElementById('btn-text') as HTMLButtonElement;
const btnMenu = document.getElementById('btn-menu') as HTMLButtonElement;

// Toast
const toast = document.getElementById('toast') as HTMLDivElement;

// 全屏按钮
const fullscreenBtn = document.getElementById('fullscreen-btn') as HTMLDivElement;
const fullscreenMenuBtn = document.getElementById('btn-fullscreen-menu') as HTMLDivElement;

// ============================================================
// 工具函数
// ============================================================

function ensureAudio(): void {
  if (!audioInited) {
    initAudio();
    audioInited = true;
  }
}

function showOverlay(el: HTMLDivElement): void {
  el.classList.remove('hidden');
  el.classList.add('active');
}

function hideOverlay(el: HTMLDivElement): void {
  el.classList.add('hidden');
  el.classList.remove('active');
}

/** 显示 Toast 提示 */
let toastTimer: ReturnType<typeof setTimeout> | null = null;
function showToast(msg: string, durationMs = 1500): void {
  toast.textContent = msg;
  toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    toastTimer = null;
  }, durationMs);
}

/** 隐藏所有 overlay */
function hideAllOverlays(): void {
  hideOverlay(menuOverlay);
  hideOverlay(levelsOverlay);
  hideOverlay(countdownOverlay);
  hideOverlay(resultOverlay);
  hideOverlay(showsOverlay);
  gameHud.classList.add('hidden');
  beatRing.classList.add('hidden');
  beatHint.classList.add('hidden');
  freeControls.classList.add('hidden');
  showBanner.classList.add('hidden');
  floatBack.classList.add('hidden');
}

// ============================================================
// 发射烟花
// ============================================================

function launchFirework(x: number, pattern?: PatternName, hue?: number): void {
  ensureAudio();
  playFullSequence();

  const fw = new Firework({
    startX: x,
    canvasWidth: width,
    canvasHeight: height,
    pattern: pattern ?? randomPattern(),
    hue,
  });

  // 在爆炸时播放爆炸+噼啪音效
  const origUpdate = fw.update.bind(fw);
  fw.update = (dt: number) => {
    const wasExploded = fw.exploded;
    origUpdate(dt);
    if (!wasExploded && fw.exploded) {
      const sizes: Array<'small' | 'medium' | 'large'> = ['small', 'medium', 'large'];
      playExplosionWithCrackling(randomPick(sizes));
    }
  };

  fireworks.push(fw);
}

function launchTextFirework(text: string): void {
  if (!text.trim()) return;
  ensureAudio();
  playFullSequence();

  const particles = textToParticles(text, width, height);
  const fw = new Firework({
    startX: width / 2,
    targetY: height * 0.3,
    canvasWidth: width,
    canvasHeight: height,
    customParticles: particles,
  });

  const origUpdate = fw.update.bind(fw);
  fw.update = (dt: number) => {
    const wasExploded = fw.exploded;
    origUpdate(dt);
    if (!wasExploded && fw.exploded) {
      playExplosionWithCrackling('large');
    }
  };

  fireworks.push(fw);
}

// 连接游戏引擎烟花发射回调
game.onFirework = (x: number, pattern: PatternName, hue?: number) => {
  launchFirework(x * width, pattern, hue);
};

// ============================================================
// UI 状态管理
// ============================================================

function switchToState(state: GameState): void {
  hideAllOverlays();

  switch (state) {
    case 'menu':
      showOverlay(menuOverlay);
      autoLauncher.setEnabled(true); // 菜单背景放烟花
      break;

    case 'countdown':
      showOverlay(countdownOverlay);
      autoLauncher.setEnabled(false);
      break;

    case 'playing':
      gameHud.classList.remove('hidden');
      beatRing.classList.remove('hidden');
      beatHint.classList.remove('hidden');
      floatBack.classList.remove('hidden');
      autoLauncher.setEnabled(false);
      lastTickedBeat = -1; // 重置节拍提示音追踪
      if (game.currentLevel) {
        hudLevelName.textContent = game.currentLevel.name;
        hudProgress.textContent = `0 / ${game.currentLevel.beatCount}`;
        hudScore.textContent = '0';
        hudCombo.textContent = '';
      }
      break;

    case 'result':
      showOverlay(resultOverlay);
      populateResult();
      autoLauncher.setEnabled(false);
      break;

    case 'show':
      showBanner.classList.remove('hidden');
      floatBack.classList.remove('hidden');
      if (game.currentShow) {
        showBanner.textContent = game.currentShow.name;
      }
      autoLauncher.setEnabled(false);
      break;

    case 'freeplay':
      freeControls.classList.remove('hidden');
      autoLauncher.setEnabled(true);
      btnAuto.classList.add('active');
      btnAuto.textContent = '自动: 开';
      break;
  }
}

game.onStateChange = (state: GameState) => {
  switchToState(state);
};

// ============================================================
// 关卡列表 UI
// ============================================================

function populateLevels(): void {
  levelsGrid.innerHTML = '';
  for (const level of game.levels) {
    const card = document.createElement('div');
    card.className = 'level-card' + (level.unlocked ? '' : ' locked');

    const starsHtml = [1, 2, 3]
      .map(i =>
        i <= level.stars
          ? '<span class="star-filled">\u2605</span>'
          : '<span class="star-empty">\u2605</span>'
      )
      .join('');

    const diffLabel: Record<string, string> = {
      easy: '\u7b80\u5355',
      normal: '\u666e\u901a',
      hard: '\u56f0\u96be',
      expert: '\u4e13\u5bb6',
      master: '\u5927\u5e08',
    };

    card.innerHTML = `
      <div class="level-name">${level.name}</div>
      <div class="level-diff">${diffLabel[level.difficulty] ?? level.difficulty}</div>
      <div class="level-stars">${starsHtml}</div>
    `;

    if (level.unlocked) {
      card.addEventListener('click', () => {
        ensureAudio();
        hideOverlay(levelsOverlay);
        game.startLevel(level.id);
      });
    } else {
      card.addEventListener('click', () => {
        card.classList.remove('shake');
        void card.offsetWidth; // reflow to re-trigger animation
        card.classList.add('shake');
        showToast(`通关第${level.id - 1}关解锁`);
      });
    }

    levelsGrid.appendChild(card);
  }
}

// ============================================================
// 烟花秀列表 UI
// ============================================================

function populateShows(): void {
  showsList.innerHTML = '';

  // 收集所有已解锁关卡的 showName
  const unlockedShows = new Set<string>();
  // 免费烟花秀始终解锁
  unlockedShows.add(FREE_SHOW_NAME);
  for (const level of game.levels) {
    if (level.stars >= 1) {
      unlockedShows.add(level.unlockShowName);
    }
  }

  // 免费秀 + 每个关卡的 showName
  const allShowNames: string[] = [FREE_SHOW_NAME];
  for (const level of game.levels) {
    if (!allShowNames.includes(level.unlockShowName)) {
      allShowNames.push(level.unlockShowName);
    }
  }

  for (const showName of allShowNames) {
    const isUnlocked = unlockedShows.has(showName);
    const item = document.createElement('div');
    item.className = 'show-item' + (isUnlocked ? '' : ' locked');
    item.innerHTML = `
      <div class="show-name">${showName}</div>
      ${isUnlocked ? '' : '<div class="show-lock">\ud83d\udd12 \u901a\u5173\u5bf9\u5e94\u5173\u5361\u89e3\u9501</div>'}
    `;

    if (isUnlocked) {
      item.addEventListener('click', () => {
        ensureAudio();
        hideOverlay(showsOverlay);
        game.playShow(showName);
      });
    } else {
      item.addEventListener('click', () => {
        item.classList.remove('shake');
        void item.offsetWidth;
        item.classList.add('shake');
        showToast('通关对应关卡解锁此烟花秀');
      });
    }

    showsList.appendChild(item);
  }
}

// ============================================================
// 结果界面
// ============================================================

function populateResult(): void {
  const result = game.getResult();
  if (!result || !game.currentLevel) return;

  resultTitle.textContent = game.currentLevel.name;

  const starsHtml = [1, 2, 3]
    .map(i =>
      i <= result.stars
        ? '<span class="star-filled">\u2605</span>'
        : '<span class="star-empty">\u2605</span>'
    )
    .join('');
  resultStars.innerHTML = starsHtml;

  resultScore.textContent = String(result.score);
  resultDetails.innerHTML = `
    Perfect: <span>${result.perfectCount}</span> &nbsp;
    Great: <span>${result.greatCount}</span> &nbsp;
    Good: <span>${result.goodCount}</span> &nbsp;
    Miss: <span>${result.missCount}</span><br>
    \u6700\u9ad8\u8fde\u51fb: <span>${result.maxCombo}</span>
  `;

  // 解锁消息
  if (result.passed) {
    const nextLevel = game.levels.find(l => l.id === game.currentLevel!.id + 1);
    if (nextLevel) {
      unlockedMsg.textContent = `\ud83c\udf89 \u89e3\u9501\u4e86\u300c${nextLevel.name}\u300d\u548c\u70df\u82b1\u79c0\u300c${game.currentLevel.unlockShowName}\u300d`;
      unlockedMsg.classList.remove('hidden');
    } else {
      unlockedMsg.textContent = `\ud83c\udf89 \u89e3\u9501\u4e86\u70df\u82b1\u79c0\u300c${game.currentLevel.unlockShowName}\u300d`;
      unlockedMsg.classList.remove('hidden');
    }
    resultWatch.style.display = '';
  } else {
    unlockedMsg.classList.add('hidden');
    resultWatch.style.display = 'none';
  }
}

// ============================================================
// 击打反馈动画
// ============================================================

let hitFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

function showHitFeedback(grade: HitGrade): void {
  if (hitFeedbackTimer) clearTimeout(hitFeedbackTimer);

  const labels: Record<HitGrade, string> = {
    perfect: 'PERFECT!',
    great: 'GREAT!',
    good: 'GOOD',
    miss: 'MISS',
  };

  hitFeedback.textContent = labels[grade];
  hitFeedback.className = `grade-${grade} show`;

  hitFeedbackTimer = setTimeout(() => {
    hitFeedback.className = '';
    hitFeedbackTimer = null;
  }, 600);
}

/** 太早点击反馈 */
let earlyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
function showEarlyFeedback(): void {
  if (earlyFeedbackTimer) clearTimeout(earlyFeedbackTimer);
  hitFeedback.textContent = '太早了!';
  hitFeedback.className = 'grade-miss show';
  earlyFeedbackTimer = setTimeout(() => {
    hitFeedback.className = '';
    earlyFeedbackTimer = null;
  }, 400);
}

// ============================================================
// 拍子环 可视化
// ============================================================

function updateBeatRing(now: number): void {
  if (game.state !== 'playing') return;

  const progress = game.getBeatProgress(now);
  // 缩放内环从大到小（节拍临近时缩小）
  const scale = 1 + (1 - progress) * 3;
  beatRingInner.style.transform = `scale(${scale})`;

  const opacity = 0.3 + progress * 0.7;
  beatRingInner.style.background = `rgba(255, ${Math.floor(150 + progress * 105)}, ${Math.floor(50 * (1 - progress))}, ${opacity})`;

  // 外环脉冲
  const pulse = game.beatPulse;
  if (pulse > 0.5) {
    beatRing.style.borderColor = `rgba(255, 200, 50, ${pulse})`;
    beatRing.style.boxShadow = `0 0 ${pulse * 20}px rgba(255, 150, 50, ${pulse * 0.5})`;
  } else {
    beatRing.style.borderColor = 'rgba(255,255,255,0.2)';
    beatRing.style.boxShadow = 'none';
  }
}

// ============================================================
// 菜单事件绑定
// ============================================================

btnChallenge.addEventListener('click', () => {
  ensureAudio();
  hideOverlay(menuOverlay);
  populateLevels();
  showOverlay(levelsOverlay);
});

btnShows.addEventListener('click', () => {
  ensureAudio();
  hideOverlay(menuOverlay);
  populateShows();
  showOverlay(showsOverlay);
});

btnFreeplay.addEventListener('click', () => {
  ensureAudio();
  game.enterFreeplay();
});

levelsBack.addEventListener('click', () => {
  hideOverlay(levelsOverlay);
  showOverlay(menuOverlay);
});

showsBack.addEventListener('click', () => {
  hideOverlay(showsOverlay);
  showOverlay(menuOverlay);
});

resultBack.addEventListener('click', () => {
  hideOverlay(resultOverlay);
  game.goToMenu();
});

resultRetry.addEventListener('click', () => {
  if (game.currentLevel) {
    hideOverlay(resultOverlay);
    game.startLevel(game.currentLevel.id);
  }
});

resultWatch.addEventListener('click', () => {
  if (game.currentLevel) {
    hideOverlay(resultOverlay);
    game.playShow(game.currentLevel.unlockShowName);
  }
});

btnMenu.addEventListener('click', (e) => {
  e.stopPropagation();
  autoLauncher.setEnabled(false);
  game.goToMenu();
});

floatBack.addEventListener('click', (e) => {
  e.stopPropagation();
  game.goToMenu();
});

floatBack.addEventListener('touchstart', (e) => {
  e.stopPropagation();
});

// ============================================================
// 自由模式控制
// ============================================================

btnAuto.addEventListener('click', (e) => {
  e.stopPropagation();
  ensureAudio();
  const enabled = autoLauncher.toggle();
  btnAuto.classList.toggle('active', enabled);
  btnAuto.textContent = enabled ? '自动: 开' : '自动';
});

btnSound.addEventListener('click', (e) => {
  e.stopPropagation();
  ensureAudio();
  const current = isAudioEnabled();
  setAudioEnabled(!current);
  btnSound.textContent = !current ? '音效: 开' : '音效: 关';
  btnSound.classList.toggle('active', !current);
});
btnSound.classList.add('active');

btnText.addEventListener('click', (e) => {
  e.stopPropagation();
  const text = textInput.value.trim();
  launchTextFirework(text || '新年快乐');
});

textInput.addEventListener('click', (e) => e.stopPropagation());
textInput.addEventListener('touchstart', (e) => e.stopPropagation());
textInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    btnText.click();
  }
});

// ============================================================
// 全屏模式
// ============================================================

function toggleFullscreen(): void {
  if (!document.fullscreenElement) {
    // 进入全屏 - 兼容各浏览器
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
      msRequestFullscreen?: () => void;
    };
    if (docEl.requestFullscreen) {
      docEl.requestFullscreen().catch(() => {});
    } else if (docEl.webkitRequestFullscreen) {
      docEl.webkitRequestFullscreen();
    } else if (docEl.msRequestFullscreen) {
      docEl.msRequestFullscreen();
    }
  } else {
    // 退出全屏
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void>;
      msExitFullscreen?: () => void;
    };
    if (doc.exitFullscreen) {
      doc.exitFullscreen().catch(() => {});
    } else if (doc.webkitExitFullscreen) {
      doc.webkitExitFullscreen();
    } else if (doc.msExitFullscreen) {
      doc.msExitFullscreen();
    }
  }
}

// 检查是否支持全屏 API，不支持则隐藏按钮
const fullscreenSupported = !!(
  document.documentElement.requestFullscreen ||
  (document.documentElement as any).webkitRequestFullscreen
);
if (!fullscreenSupported) {
  fullscreenBtn.classList.add('hidden');
  fullscreenMenuBtn.style.display = 'none';
}

fullscreenBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleFullscreen();
});
fullscreenBtn.addEventListener('touchstart', (e) => {
  e.stopPropagation();
});

fullscreenMenuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleFullscreen();
});

// 全屏变化时更新菜单按钮文字
document.addEventListener('fullscreenchange', updateFullscreenLabel);
document.addEventListener('webkitfullscreenchange', updateFullscreenLabel);

function updateFullscreenLabel(): void {
  if (document.fullscreenElement) {
    fullscreenMenuBtn.textContent = '退出全屏';
  } else {
    fullscreenMenuBtn.textContent = '全屏观看';
  }
}

// ============================================================
// 游戏点击/触摸（节奏挑战）
// ============================================================

function handleGameTap(clientX: number): void {
  if (game.state === 'playing') {
    const now = performance.now();
    const result = game.hit(now);
    if (result) {
      showHitFeedback(result.grade);

      // 更新 HUD
      hudScore.textContent = String(game.score);
      if (game.combo > 1) {
        hudCombo.textContent = `${game.combo} COMBO`;
      } else {
        hudCombo.textContent = '';
      }
      if (game.currentLevel) {
        hudProgress.textContent = `${game.currentBeatIndex} / ${game.currentLevel.beatCount}`;
      }

      // 每次点击都发射烟花，让小朋友开心
      launchFirework(clientX);
    } else {
      // 太早了 - 给予反馈，但也发射一个烟花
      showEarlyFeedback();
      launchFirework(clientX);
    }

    // 第一次点击后隐藏提示
    beatHint.classList.add('hidden');
  } else if (game.state === 'freeplay') {
    launchFirework(clientX);
  }
}

// 用 flag 区分触摸和鼠标，避免重复触发
let usingTouch = false;

canvas.addEventListener('click', (e) => {
  if (usingTouch) return; // 触摸设备上忽略 click
  handleGameTap(e.clientX);
});

canvas.addEventListener('touchstart', (e) => {
  usingTouch = true;
  e.preventDefault();
  for (let i = 0; i < e.touches.length; i++) {
    handleGameTap(e.touches[i].clientX);
  }
}, { passive: false });

// ============================================================
// 星空背景
// ============================================================

interface Star {
  x: number;
  y: number;
  size: number;
  brightness: number;
  twinkleSpeed: number;
}

const stars: Star[] = [];

function initStars(): void {
  stars.length = 0;
  const count = Math.floor((width * height) / 3000);
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height * 0.7,
      size: Math.random() * 1.5 + 0.5,
      brightness: Math.random() * 0.5 + 0.3,
      twinkleSpeed: Math.random() * 2 + 1,
    });
  }
}

initStars();
window.addEventListener('resize', initStars);

function drawStars(time: number): void {
  for (const star of stars) {
    const alpha = star.brightness + 0.2 * Math.sin(time * star.twinkleSpeed);
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fill();
  }
}

// ============================================================
// 城市天际线（预渲染）
// ============================================================

let skylineCanvas: HTMLCanvasElement | null = null;

function drawSkylineOnCtx(sCtx: CanvasRenderingContext2D): void {
  const baseY = height - 30;
  const buildingCount = Math.floor(width / 40);

  let seed = 42;
  function seededRandom(): number {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  for (let i = 0; i < buildingCount; i++) {
    const bx = i * 40 + (seededRandom() * 10 - 5);
    const bw = 20 + seededRandom() * 15;
    const bh = 30 + seededRandom() * 90;

    sCtx.fillStyle = 'rgba(15, 15, 30, 1)';
    sCtx.fillRect(bx, baseY - bh, bw, bh + 30);

    const windowRows = Math.floor(bh / 12);
    const windowCols = Math.floor(bw / 8);
    for (let row = 0; row < windowRows; row++) {
      for (let col = 0; col < windowCols; col++) {
        if (seededRandom() > 0.4) {
          const wx = bx + 3 + col * 8;
          const wy = baseY - bh + 4 + row * 12;
          const warmth = seededRandom();
          if (warmth > 0.5) {
            sCtx.fillStyle = `rgba(255, 220, 100, ${0.3 + seededRandom() * 0.3})`;
          } else {
            sCtx.fillStyle = `rgba(180, 220, 255, ${0.2 + seededRandom() * 0.2})`;
          }
          sCtx.fillRect(wx, wy, 4, 6);
        }
      }
    }
  }

  sCtx.fillStyle = 'rgba(10, 10, 20, 1)';
  sCtx.fillRect(0, baseY, width, height - baseY);
}

function renderSkylineOnce(): void {
  skylineCanvas = document.createElement('canvas');
  skylineCanvas.width = width * dpr;
  skylineCanvas.height = height * dpr;
  const sCtx = skylineCanvas.getContext('2d')!;
  sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSkylineOnCtx(sCtx);
}

renderSkylineOnce();
window.addEventListener('resize', renderSkylineOnce);

// ============================================================
// 主循环
// ============================================================

let lastTime = performance.now();

function animate(currentTime: number): void {
  requestAnimationFrame(animate);

  const dt = Math.min((currentTime - lastTime) / 1000, 0.05);
  lastTime = currentTime;
  const time = currentTime / 1000;

  // 更新游戏引擎
  game.update(currentTime);

  // 倒计时 UI
  if (game.state === 'countdown') {
    countdownNumber.textContent = String(Math.max(1, game.countdownValue));
  }

  // 拍子环
  if (game.state === 'playing') {
    updateBeatRing(currentTime);

    // 播放节拍提示音 - 在每个拍子时间点播放"哒"声
    if (game.currentBeatIndex < game.beats.length) {
      // 检查当前拍子及之前未播放的拍子
      for (let bi = lastTickedBeat + 1; bi <= game.currentBeatIndex && bi < game.beats.length; bi++) {
        if (currentTime >= game.beats[bi]) {
          playTick();
          lastTickedBeat = bi;
        }
      }
    }

    // 检测自动 miss 更新 HUD
    if (game.currentLevel) {
      hudScore.textContent = String(game.score);
      hudProgress.textContent = `${game.currentBeatIndex} / ${game.currentLevel.beatCount}`;
      if (game.combo > 1) {
        hudCombo.textContent = `${game.combo} COMBO`;
      } else if (game.combo === 0 && hudCombo.textContent !== '') {
        hudCombo.textContent = '';
      }
    }
  }

  // 半透明覆盖实现拖尾效果
  ctx.fillStyle = 'rgba(0, 0, 10, 0.2)';
  ctx.fillRect(0, 0, width, height);

  // 绘制星空
  drawStars(time);

  // 绘制天际线
  if (skylineCanvas) {
    ctx.drawImage(
      skylineCanvas,
      0, 0, skylineCanvas.width, skylineCanvas.height,
      0, 0, width, height,
    );
  }

  // 自动发射（菜单背景或自由模式）
  if (autoLauncher.update(dt)) {
    launchFirework(autoLauncher.getRandomX(width));
  }

  // 更新和绘制烟花
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const fw = fireworks[i];
    fw.update(dt);
    fw.draw(ctx);
    if (fw.done) {
      fireworks.splice(i, 1);
    }
  }
}

// ============================================================
// 启动
// ============================================================

// 初始状态：显示菜单，背景自动放烟花
autoLauncher.setEnabled(true);
requestAnimationFrame(animate);
