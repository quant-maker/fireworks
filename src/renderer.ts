// ============================================================
// renderer.ts - Three.js WebGL 渲染器
// ============================================================

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// ============================================================
// 坐标系约定：
// 屏幕坐标 (0,0) 左上角 -> (width, height) 右下角
// 用正交相机, x 和 y 直接映射到屏幕坐标
// z 轴用于深度: 0 = 中心, 负值 = 远离观察者, 正值 = 靠近
// ============================================================

/** 最大粒子实例数 */
const MAX_INSTANCES = 30000;

/** 星空最大数量 */
const MAX_STARS = 2000;

export class Renderer {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  webglRenderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;

  width = 0;
  height = 0;

  // --- 粒子系统：用 InstancedMesh ---
  particleMesh: THREE.InstancedMesh;
  private particleCount = 0;
  private dummyMatrix = new THREE.Matrix4();
  private instanceColors: Float32Array;
  private instanceMatrices: Float32Array;

  // --- 火星/烟雾系统 (轻量粒子) ---
  sparkMesh: THREE.InstancedMesh;
  private sparkCount = 0;
  private sparkColors: Float32Array;
  private sparkMatrices: Float32Array;

  // --- 火箭系统 ---
  rocketMesh: THREE.InstancedMesh;
  private rocketCount = 0;
  private rocketColors: Float32Array;
  private rocketMatrices: Float32Array;

  // --- 星空 ---
  starPoints: THREE.Points;
  private starPositions: Float32Array;
  private starAlphas: Float32Array;
  private starData: { x: number; y: number; size: number; brightness: number; twinkleSpeed: number }[] = [];

  // --- 城市天际线 ---
  skylineGroup: THREE.Group;

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x00000a);

    // 正交相机，后续 resize 时设置参数
    this.camera = new THREE.OrthographicCamera(0, 1, 0, 1, 0.1, 1000);
    this.camera.position.set(0, 0, 500);
    this.camera.lookAt(0, 0, 0);

    // WebGL 渲染器
    this.webglRenderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.webglRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.webglRenderer.autoClear = false;

    // --- 生成柔和圆形光晕纹理 ---
    const glowTexture = this.createGlowTexture(128);

    // --- 粒子 InstancedMesh (圆形 billboard) ---
    const particleGeo = new THREE.PlaneGeometry(1, 1);
    const particleMat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, MAX_INSTANCES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.instanceColors = new Float32Array(MAX_INSTANCES * 3);
    this.instanceMatrices = new Float32Array(MAX_INSTANCES * 16);
    this.particleMesh.count = 0;
    // 自定义颜色属性
    this.particleMesh.instanceColor = new THREE.InstancedBufferAttribute(this.instanceColors, 3);
    (this.particleMesh.instanceColor as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.particleMesh);

    // --- 火星 InstancedMesh ---
    const sparkGeo = new THREE.PlaneGeometry(1, 1);
    const sparkMat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_INSTANCES);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    this.sparkColors = new Float32Array(MAX_INSTANCES * 3);
    this.sparkMatrices = new Float32Array(MAX_INSTANCES * 16);
    this.sparkMesh.count = 0;
    this.sparkMesh.instanceColor = new THREE.InstancedBufferAttribute(this.sparkColors, 3);
    (this.sparkMesh.instanceColor as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.sparkMesh);

    // --- 火箭 InstancedMesh ---
    const rocketGeo = new THREE.PlaneGeometry(1, 1);
    const rocketMat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.rocketMesh = new THREE.InstancedMesh(rocketGeo, rocketMat, 500);
    this.rocketMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rocketMesh.frustumCulled = false;
    this.rocketColors = new Float32Array(500 * 3);
    this.rocketMatrices = new Float32Array(500 * 16);
    this.rocketMesh.count = 0;
    this.rocketMesh.instanceColor = new THREE.InstancedBufferAttribute(this.rocketColors, 3);
    (this.rocketMesh.instanceColor as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.rocketMesh);

    // --- 星空 Points ---
    const starGeo = new THREE.BufferGeometry();
    this.starPositions = new Float32Array(MAX_STARS * 3);
    this.starAlphas = new Float32Array(MAX_STARS);
    starGeo.setAttribute('position', new THREE.BufferAttribute(this.starPositions, 3));
    starGeo.setAttribute('alpha', new THREE.BufferAttribute(this.starAlphas, 1));
    const starMat = new THREE.ShaderMaterial({
      uniforms: {
        pointSize: { value: 2.0 },
      },
      vertexShader: `
        attribute float alpha;
        varying float vAlpha;
        uniform float pointSize;
        void main() {
          vAlpha = alpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = pointSize;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          // 圆形点
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float a = vAlpha * smoothstep(0.5, 0.2, d);
          gl_FragColor = vec4(1.0, 1.0, 1.0, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.starPoints.frustumCulled = false;
    this.starPoints.renderOrder = -2;
    this.scene.add(this.starPoints);

    // --- 城市天际线 ---
    this.skylineGroup = new THREE.Group();
    this.skylineGroup.renderOrder = -1;
    this.scene.add(this.skylineGroup);

    // 淡出平面不再需要，3D 粒子通过 history 数组渲染拖尾

    // --- 后处理 ---
    this.composer = new EffectComposer(this.webglRenderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1, 1), // 后续 resize 更新
      0.8,   // strength
      0.3,   // radius
      0.2,   // threshold
    );
    this.composer.addPass(this.bloomPass);
  }

  // ============================================================
  // 生成柔和圆形光晕纹理
  // ============================================================

  /**
   * 创建一个圆形渐变纹理：中心白色亮 -> 边缘完全透明
   * 用 offscreen canvas 绘制径向渐变，生成 DataTexture
   */
  private createGlowTexture(size: number): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    // Bright white core -> soft falloff -> transparent edge
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.15, 'rgba(255,255,255,0.8)');
    gradient.addColorStop(0.4, 'rgba(255,255,255,0.3)');
    gradient.addColorStop(0.7, 'rgba(255,255,255,0.08)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  /** 挂载到 DOM */
  mount(container: HTMLElement): void {
    // 替换原来的 canvas
    const oldCanvas = document.getElementById('fireworks');
    if (oldCanvas) {
      oldCanvas.style.display = 'none';
    }
    this.webglRenderer.domElement.id = 'fireworks-webgl';
    this.webglRenderer.domElement.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:0;';
    container.insertBefore(this.webglRenderer.domElement, container.firstChild);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** 调整大小 */
  resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio, 2);

    this.webglRenderer.setSize(this.width, this.height);
    this.webglRenderer.setPixelRatio(dpr);

    // 正交相机：左上 (0,0), 右下 (width, height)
    // Three.js 正交相机: left, right, top, bottom
    // 注意 y 轴翻转：屏幕 y 向下，Three.js y 向上
    // 我们把 top=0, bottom=height (翻转 y)
    this.camera.left = 0;
    this.camera.right = this.width;
    this.camera.top = 0;
    this.camera.bottom = this.height;
    this.camera.near = 0.1;
    this.camera.far = 1000;
    this.camera.updateProjectionMatrix();

    // 后处理尺寸
    this.composer.setSize(this.width, this.height);
    this.bloomPass.resolution.set(this.width, this.height);

    // 重建星空和天际线
    this.initStars();
    this.buildSkyline();
  }

  /** 获取 WebGL canvas 供事件绑定 */
  get domElement(): HTMLCanvasElement {
    return this.webglRenderer.domElement;
  }

  // ============================================================
  // 星空
  // ============================================================

  initStars(): void {
    this.starData.length = 0;
    const count = Math.min(MAX_STARS, Math.floor((this.width * this.height) / 3000));
    for (let i = 0; i < count; i++) {
      this.starData.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height * 0.7,
        size: Math.random() * 1.5 + 0.5,
        brightness: Math.random() * 0.5 + 0.3,
        twinkleSpeed: Math.random() * 2 + 1,
      });
    }

    // 更新 buffer
    const geo = this.starPoints.geometry;
    for (let i = 0; i < count; i++) {
      const s = this.starData[i];
      this.starPositions[i * 3] = s.x;
      this.starPositions[i * 3 + 1] = s.y;
      this.starPositions[i * 3 + 2] = -5; // behind everything
      this.starAlphas[i] = s.brightness;
    }
    // 清空剩余
    for (let i = count; i < MAX_STARS; i++) {
      this.starAlphas[i] = 0;
    }
    geo.getAttribute('position').needsUpdate = true;
    geo.getAttribute('alpha').needsUpdate = true;
    (geo as THREE.BufferGeometry).setDrawRange(0, count);
  }

  updateStars(time: number): void {
    for (let i = 0; i < this.starData.length; i++) {
      const s = this.starData[i];
      this.starAlphas[i] = s.brightness + 0.2 * Math.sin(time * s.twinkleSpeed);
    }
    this.starPoints.geometry.getAttribute('alpha').needsUpdate = true;
  }

  // ============================================================
  // 城市天际线 (渲染到 offscreen canvas，单个纹理平面)
  // ============================================================

  private skylineMesh: THREE.Mesh | null = null;
  private skylineTexture: THREE.CanvasTexture | null = null;

  buildSkyline(): void {
    // 清除旧的
    if (this.skylineMesh) {
      this.skylineGroup.remove(this.skylineMesh);
      this.skylineMesh.geometry.dispose();
      (this.skylineMesh.material as THREE.Material).dispose();
      this.skylineMesh = null;
    }
    if (this.skylineTexture) {
      this.skylineTexture.dispose();
      this.skylineTexture = null;
    }

    const w = this.width;
    const h = this.height;
    // 天际线只占底部 ~160px
    const skylineH = 160;
    const baseY = skylineH - 30; // 从 canvas 底部往上量

    // Offscreen canvas
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = skylineH;
    const ctx = canvas.getContext('2d')!;

    // 透明底色（让上方的夜空/星空透过）
    ctx.clearRect(0, 0, w, skylineH);

    // 地面
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(0, baseY, w, skylineH - baseY);

    const buildingCount = Math.floor(w / 40);

    let seed = 42;
    function seededRandom(): number {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    for (let i = 0; i < buildingCount; i++) {
      const bx = i * 40 + (seededRandom() * 10 - 5);
      const bw = 20 + seededRandom() * 15;
      const bh = 30 + seededRandom() * 90;

      // 建筑体
      ctx.fillStyle = '#0f0f1e';
      ctx.fillRect(bx, baseY - bh, bw, bh + 30);

      // 窗户
      const windowRows = Math.floor(bh / 12);
      const windowCols = Math.floor(bw / 8);
      for (let row = 0; row < windowRows; row++) {
        for (let col = 0; col < windowCols; col++) {
          if (seededRandom() > 0.4) {
            const wx = bx + 3 + col * 8;
            const wy = baseY - bh + 4 + row * 12;
            const warmth = seededRandom();
            let r: number, g: number, b: number, a: number;
            if (warmth > 0.5) {
              r = 255; g = 219; b = 100;
              a = 0.3 + seededRandom() * 0.3;
            } else {
              r = 181; g = 219; b = 255;
              a = 0.2 + seededRandom() * 0.2;
            }
            ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
            ctx.fillRect(wx, wy, 4, 6);
          }
        }
      }
    }

    // 创建纹理
    this.skylineTexture = new THREE.CanvasTexture(canvas);
    this.skylineTexture.needsUpdate = true;

    // 创建单个平面覆盖底部
    const geo = new THREE.PlaneGeometry(w, skylineH);
    const mat = new THREE.MeshBasicMaterial({
      map: this.skylineTexture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    this.skylineMesh = new THREE.Mesh(geo, mat);
    // 定位到屏幕底部, z=-1 放在粒子后面
    this.skylineMesh.position.set(w / 2, h - skylineH / 2, -1);
    this.skylineGroup.add(this.skylineMesh);
  }

  // ============================================================
  // 粒子批量渲染接口
  // ============================================================

  /** 开始新一帧的粒子提交 */
  beginParticles(): void {
    this.particleCount = 0;
  }

  /** 提交一个粒子实例 */
  addParticle(
    x: number, y: number, z: number,
    size: number, alpha: number,
    r: number, g: number, b: number
  ): void {
    if (this.particleCount >= MAX_INSTANCES) return;
    const i = this.particleCount++;

    // 矩阵：平移 + 缩放（alpha 通过缩放 z 或颜色亮度编码）
    // 由于 additive blending，用颜色 * alpha 实现透明度
    const s = size * 2; // plane 尺寸
    this.dummyMatrix.makeScale(s, s, 1);
    this.dummyMatrix.setPosition(x, y, z);
    this.particleMesh.setMatrixAt(i, this.dummyMatrix);

    // 颜色 (premultiplied by alpha for additive blending)
    this.instanceColors[i * 3] = r * alpha;
    this.instanceColors[i * 3 + 1] = g * alpha;
    this.instanceColors[i * 3 + 2] = b * alpha;
  }

  /** 提交一个光晕（更大但更暗的粒子） */
  addGlow(
    x: number, y: number, z: number,
    size: number, alpha: number,
    r: number, g: number, b: number
  ): void {
    this.addParticle(x, y, z - 0.1, size, alpha, r, g, b);
  }

  /** 结束粒子提交，更新 GPU buffer */
  endParticles(): void {
    this.particleMesh.count = this.particleCount;
    if (this.particleCount > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      (this.particleMesh.instanceColor as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }

  // ============================================================
  // 火星/烟雾 批量渲染
  // ============================================================

  beginSparks(): void {
    this.sparkCount = 0;
  }

  addSpark(
    x: number, y: number, z: number,
    size: number, alpha: number,
    r: number, g: number, b: number
  ): void {
    if (this.sparkCount >= MAX_INSTANCES) return;
    const i = this.sparkCount++;
    const s = size * 2;
    this.dummyMatrix.makeScale(s, s, 1);
    this.dummyMatrix.setPosition(x, y, z);
    this.sparkMesh.setMatrixAt(i, this.dummyMatrix);
    this.sparkColors[i * 3] = r * alpha;
    this.sparkColors[i * 3 + 1] = g * alpha;
    this.sparkColors[i * 3 + 2] = b * alpha;
  }

  endSparks(): void {
    this.sparkMesh.count = this.sparkCount;
    if (this.sparkCount > 0) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      (this.sparkMesh.instanceColor as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }

  // ============================================================
  // 火箭 批量渲染
  // ============================================================

  beginRockets(): void {
    this.rocketCount = 0;
  }

  addRocket(
    x: number, y: number, z: number,
    size: number, alpha: number,
    r: number, g: number, b: number
  ): void {
    if (this.rocketCount >= 500) return;
    const i = this.rocketCount++;
    const s = size * 2;
    this.dummyMatrix.makeScale(s, s, 1);
    this.dummyMatrix.setPosition(x, y, z);
    this.rocketMesh.setMatrixAt(i, this.dummyMatrix);
    this.rocketColors[i * 3] = r * alpha;
    this.rocketColors[i * 3 + 1] = g * alpha;
    this.rocketColors[i * 3 + 2] = b * alpha;
  }

  endRockets(): void {
    this.rocketMesh.count = this.rocketCount;
    if (this.rocketCount > 0) {
      this.rocketMesh.instanceMatrix.needsUpdate = true;
      (this.rocketMesh.instanceColor as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }

  // ============================================================
  // 渲染
  // ============================================================

  render(time: number): void {
    this.updateStars(time);

    // 不使用 autoClear，手动控制
    // 由于我们用 additive blending + bloom，不需要 fadePlane 的 canvas 式拖尾
    // bloom pass 自然产生发光效果
    this.webglRenderer.clear();
    this.composer.render();
  }

  dispose(): void {
    this.webglRenderer.dispose();
    this.composer.dispose();
  }
}

// ============================================================
// HSL 转 RGB 工具（用于提交到 Three.js）
// ============================================================

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  s = s / 100;
  l = l / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [r + m, g + m, b + m];
}
