// ============================================================
// autoLauncher.ts - 自动发射控制器
// ============================================================

import { random, randomInt } from './utils';

export class AutoLauncher {
  enabled = false;
  /** 快速模式：无人机穿梭时更频繁发射 */
  fastMode = false;
  private timer = 0;
  private interval: number;
  private minInterval = 0.3;
  private maxInterval = 1.2;
  private fastMinInterval = 0.15;
  private fastMaxInterval = 0.5;

  constructor() {
    this.interval = this.randomInterval();
  }

  private randomInterval(): number {
    if (this.fastMode) {
      return random(this.fastMinInterval, this.fastMaxInterval);
    }
    return random(this.minInterval, this.maxInterval);
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.timer = 0;
      this.interval = this.randomInterval();
    }
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.timer = 0;
      this.interval = this.randomInterval();
    }
  }

  /**
   * 更新计时器，返回是否应该发射
   */
  update(dt: number): boolean {
    if (!this.enabled) return false;

    this.timer += dt;
    if (this.timer >= this.interval) {
      this.timer = 0;
      this.interval = this.randomInterval();
      return true;
    }
    return false;
  }

  /**
   * 获取随机发射位置 x
   */
  getRandomX(canvasWidth: number): number {
    return random(canvasWidth * 0.1, canvasWidth * 0.9);
  }
}
