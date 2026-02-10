// ============================================================
// renderer.ts - Three.js WebGL 渲染器 V4：3D 草原 + 萌宠 + 无人机视角
// ============================================================

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// ============================================================
// 世界坐标系约定：
// 右手坐标系，Y 轴朝上
// 地面在 Y=0 平面
// 烟花从地面发射向上 (+Y)
// X 轴为左右，Z 轴为前后
// 世界范围：X ∈ [-100, 100], Y ∈ [0, 120], Z ∈ [-100, 100]
// ============================================================

/** 最大粒子实例数 */
const MAX_INSTANCES = 30000;
/** 最大火箭实例数 */
const MAX_ROCKETS = 500;
/** 星空最大数量 */
const MAX_STARS = 3000;

// 世界尺度常数
const WORLD_HALF_W = 100;   // 世界半宽
const FIREWORK_MAX_Y = 100; // 烟花最高高度
const GROUND_SIZE = 400;    // 地面平面大小

/** 相机模式 */
export type CameraMode = 'static' | 'drone';

export class Renderer {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  webglRenderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;

  width = 0;
  height = 0;

  // --- 相机控制 ---
  cameraMode: CameraMode = 'static';
  private staticCamPos = new THREE.Vector3(0, 4, 90);
  private staticCamTarget = new THREE.Vector3(0, 35, 0);

  // 无人机飞行路径
  private droneTime = 0;
  private droneSpeed = 0.10;
  private dronePath: THREE.Vector3[] = [];
  private droneLookPath: THREE.Vector3[] = [];
  private dronePathLength = 0;

  // --- 粒子系统 ---
  particleMesh: THREE.InstancedMesh;
  private particleCount = 0;
  private dummyMatrix = new THREE.Matrix4();
  private dummyQuat = new THREE.Quaternion();
  private instanceColors: Float32Array;

  sparkMesh: THREE.InstancedMesh;
  private sparkCount = 0;
  private sparkColors: Float32Array;

  rocketMesh: THREE.InstancedMesh;
  private rocketCount = 0;
  private rocketColors: Float32Array;

  // --- 星空 ---
  starPoints: THREE.Points;
  private starAlphas: Float32Array;
  private starData: { brightness: number; twinkleSpeed: number }[] = [];
  private starCount = 0;

  // --- 场景元素 ---
  private groundGroup: THREE.Group;
  private ponyGroup: THREE.Group;
  private moonMesh: THREE.Mesh | null = null;

  // --- 小马动画状态 ---
  private ponyAnimTime = 0;
  private ponyLightingUp = false;
  private ponyLightTimer = 0;
  private sparkleGroup: THREE.Group; // 点火火花

  // Billboard 需要的相机方向
  private camRight = new THREE.Vector3();
  private camUp = new THREE.Vector3();

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020010);
    // 添加雾效增加深度感（较轻的雾，保留远景可见性）
    this.scene.fog = new THREE.FogExp2(0x020010, 0.0018);

    // 透视相机
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.5, 800);
    this.camera.position.copy(this.staticCamPos);
    this.camera.lookAt(this.staticCamTarget);

    // WebGL 渲染器
    this.webglRenderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.webglRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.webglRenderer.autoClear = false;

    // --- 圆形光晕纹理 ---
    const glowTexture = this.createGlowTexture(128);

    // --- 使用自定义 billboard shader 的粒子 ---
    const billboardMat = this.createBillboardMaterial(glowTexture);
    const particleGeo = new THREE.PlaneGeometry(1, 1);

    this.particleMesh = new THREE.InstancedMesh(particleGeo, billboardMat.clone(), MAX_INSTANCES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.instanceColors = new Float32Array(MAX_INSTANCES * 3);
    this.particleMesh.count = 0;
    this.particleMesh.instanceColor = new THREE.InstancedBufferAttribute(this.instanceColors, 3);
    (this.particleMesh.instanceColor as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.particleMesh);

    this.sparkMesh = new THREE.InstancedMesh(particleGeo, billboardMat.clone(), MAX_INSTANCES);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    this.sparkColors = new Float32Array(MAX_INSTANCES * 3);
    this.sparkMesh.count = 0;
    this.sparkMesh.instanceColor = new THREE.InstancedBufferAttribute(this.sparkColors, 3);
    (this.sparkMesh.instanceColor as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.sparkMesh);

    this.rocketMesh = new THREE.InstancedMesh(particleGeo, billboardMat.clone(), MAX_ROCKETS);
    this.rocketMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rocketMesh.frustumCulled = false;
    this.rocketColors = new Float32Array(MAX_ROCKETS * 3);
    this.rocketMesh.count = 0;
    this.rocketMesh.instanceColor = new THREE.InstancedBufferAttribute(this.rocketColors, 3);
    (this.rocketMesh.instanceColor as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.rocketMesh);

    // --- 星空 ---
    const starGeo = new THREE.BufferGeometry();
    const starPositions = new Float32Array(MAX_STARS * 3);
    this.starAlphas = new Float32Array(MAX_STARS);
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('alpha', new THREE.BufferAttribute(this.starAlphas, 1));
    const starMat = new THREE.ShaderMaterial({
      uniforms: { pointSize: { value: 3.0 } },
      vertexShader: `
        attribute float alpha;
        varying float vAlpha;
        uniform float pointSize;
        void main() {
          vAlpha = alpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;
          // 根据距离调整大小
          gl_PointSize = pointSize * (200.0 / -mvPos.z);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float a = vAlpha * smoothstep(0.5, 0.1, d);
          gl_FragColor = vec4(1.0, 1.0, 0.95, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.starPoints.frustumCulled = false;
    this.starPoints.renderOrder = -2;
    this.scene.add(this.starPoints);

    // --- 场景元素 ---
    this.groundGroup = new THREE.Group();
    this.scene.add(this.groundGroup);

    // 添加微弱环境光（帮助整体可见性）
    const ambientLight = new THREE.AmbientLight(0x1a2a3a, 0.3);
    this.scene.add(ambientLight);

    this.ponyGroup = new THREE.Group();
    this.scene.add(this.ponyGroup);

    this.sparkleGroup = new THREE.Group();
    this.scene.add(this.sparkleGroup);

    // --- 后处理 ---
    this.composer = new EffectComposer(this.webglRenderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      1.0,   // strength - 增强一点
      0.4,   // radius
      0.15,  // threshold - 降低让更多东西发光
    );
    this.composer.addPass(this.bloomPass);

    // 初始化静态场景
    this.initStarDome();
    this.buildGrassland();
    this.buildMoon();
    this.buildPony();
    this.generateDronePath();
  }

  // ============================================================
  // Billboard 材质 (让粒子始终面向相机)
  // ============================================================

  private createBillboardMaterial(glowTexture: THREE.Texture): THREE.MeshBasicMaterial {
    // 使用 MeshBasicMaterial + onBeforeCompile 注入 billboard 逻辑
    const mat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        // Billboard: 使实例始终面向相机
        vec3 transformed = vec3(position.x, position.y, 0.0);
        // 从实例矩阵提取缩放
        float sx = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
        float sy = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));
        // 提取位置
        vec3 instancePos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        // 在view space中做billboard
        vec4 viewPos = viewMatrix * vec4(instancePos, 1.0);
        viewPos.xy += transformed.xy * vec2(sx, sy);
        `
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        gl_Position = projectionMatrix * viewPos;
        `
      );
    };

    return mat;
  }

  // ============================================================
  // 圆形光晕纹理
  // ============================================================

  private createGlowTexture(size: number): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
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

  // ============================================================
  // 挂载和尺寸
  // ============================================================

  mount(container: HTMLElement): void {
    const oldCanvas = document.getElementById('fireworks');
    if (oldCanvas) oldCanvas.style.display = 'none';
    this.webglRenderer.domElement.id = 'fireworks-webgl';
    this.webglRenderer.domElement.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:0;';
    container.insertBefore(this.webglRenderer.domElement, container.firstChild);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio, 2);

    this.webglRenderer.setSize(this.width, this.height);
    this.webglRenderer.setPixelRatio(dpr);

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.composer.setSize(this.width, this.height);
    this.bloomPass.resolution.set(this.width, this.height);
  }

  get domElement(): HTMLCanvasElement {
    return this.webglRenderer.domElement;
  }

  // ============================================================
  // 星空穹顶
  // ============================================================

  private initStarDome(): void {
    this.starData.length = 0;
    this.starCount = Math.min(MAX_STARS, 2000);
    const geo = this.starPoints.geometry;
    const positions = geo.getAttribute('position') as THREE.BufferAttribute;

    for (let i = 0; i < this.starCount; i++) {
      // 半球分布 (只在上方)
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.48; // 略低于水平面
      const radius = 250 + Math.random() * 100;

      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.cos(phi) + 20; // 确保在地面以上
      const z = radius * Math.sin(phi) * Math.sin(theta);

      positions.setXYZ(i, x, y, z);

      const brightness = Math.random() * 0.6 + 0.2;
      this.starAlphas[i] = brightness;
      this.starData.push({
        brightness,
        twinkleSpeed: Math.random() * 2 + 0.5,
      });
    }

    for (let i = this.starCount; i < MAX_STARS; i++) {
      this.starAlphas[i] = 0;
    }

    positions.needsUpdate = true;
    geo.getAttribute('alpha').needsUpdate = true;
    geo.setDrawRange(0, this.starCount);
  }

  private updateStars(time: number): void {
    for (let i = 0; i < this.starCount; i++) {
      const s = this.starData[i];
      this.starAlphas[i] = Math.max(0, s.brightness + 0.15 * Math.sin(time * s.twinkleSpeed + i));
    }
    this.starPoints.geometry.getAttribute('alpha').needsUpdate = true;
  }

  // ============================================================
  // 草原场景
  // ============================================================

  private buildGrassland(): void {
    // 清除旧的
    while (this.groundGroup.children.length > 0) {
      const c = this.groundGroup.children[0];
      this.groundGroup.remove(c);
    }

    // --- 地面 ---
    const groundGeo = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE, 64, 64);
    // 给地面加一些起伏
    const posAttr = groundGeo.getAttribute('position');
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i); // 这是平面的 y (水平)
      // 柔和的丘陵起伏
      let h = 0;
      h += Math.sin(x * 0.03) * Math.cos(y * 0.02) * 2;
      h += Math.sin(x * 0.07 + 1) * Math.cos(y * 0.05 + 2) * 1;
      h += Math.sin(x * 0.15 + 3) * Math.cos(y * 0.12 + 1) * 0.5;
      // 远处的山丘更高
      const dist = Math.sqrt(x * x + y * y);
      if (dist > 100) {
        h += (dist - 100) * 0.05 * Math.sin(x * 0.02 + y * 0.015);
      }
      posAttr.setZ(i, h);
    }
    groundGeo.computeVertexNormals();

    // 草原绿色渐变材质 (用 canvas 纹理)
    const grassTexture = this.createGrassTexture();
    const groundMat = new THREE.MeshBasicMaterial({
      map: grassTexture,
      side: THREE.DoubleSide,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2; // 平放
    ground.position.y = 0;
    ground.renderOrder = -1;
    this.groundGroup.add(ground);

    // --- 远处的山丘剪影 ---
    this.buildHillSilhouettes();

    // --- 草丛细节 ---
    this.buildGrassTufts();
  }

  private createGrassTexture(): THREE.Texture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // 深绿色基底（夜间草原，但要可见）
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, '#1a3520');   // 近处明显的绿
    gradient.addColorStop(0.5, '#122a18'); // 中间
    gradient.addColorStop(1, '#0a1f10');   // 远处稍暗
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    // 加一些随机的草地纹理
    for (let i = 0; i < 3000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const brightness = Math.random() * 30 + 12;
      ctx.fillStyle = `rgba(${brightness}, ${brightness + 25}, ${brightness}, 0.4)`;
      ctx.fillRect(x, y, 2, 2);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(8, 8);
    return texture;
  }

  private buildHillSilhouettes(): void {
    // 用多个半透明暗色平面创建远山效果
    // 山丘在 Z 负方向（远离相机），相机在 z=90 面向 z=0
    const layers = [
      { z: -60, height: 30, color: 0x0c0c28, segments: 30 },
      { z: -30, height: 22, color: 0x0a0a20, segments: 25 },
      { z: 0, height: 15, color: 0x080818, segments: 20 },
    ];

    for (const layer of layers) {
      const shape = new THREE.Shape();
      shape.moveTo(-200, 0);
      // 生成起伏的山脊线
      let seed = layer.z * 7;
      const seededRand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      const points = layer.segments;
      for (let i = 0; i <= points; i++) {
        const x = -200 + (400 * i) / points;
        const h = layer.height * (0.3 + 0.7 * seededRand()) +
                  Math.sin(x * 0.03) * layer.height * 0.3;
        shape.lineTo(x, h);
      }
      shape.lineTo(200, 0);
      shape.lineTo(-200, 0);

      const geo = new THREE.ShapeGeometry(shape);
      const mat = new THREE.MeshBasicMaterial({
        color: layer.color,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 0, layer.z);
      mesh.renderOrder = -1;
      this.groundGroup.add(mesh);
    }
  }

  private buildGrassTufts(): void {
    // 近景草丛 - 用小三角形模拟
    const grassGeo = new THREE.BufferGeometry();
    const grassCount = 800;
    const vertices: number[] = [];
    const colors: number[] = [];

    for (let i = 0; i < grassCount; i++) {
      const x = (Math.random() - 0.5) * 120;
      const z = Math.random() * 40 + 55; // 在相机前方 (相机在 z=90)
      const h = Math.random() * 1.5 + 0.5;
      const w = Math.random() * 0.3 + 0.1;

      // 一个草叶 = 三角形
      vertices.push(x - w, 0, z);
      vertices.push(x + w, 0, z);
      vertices.push(x + (Math.random() - 0.5) * 0.3, h, z);

      const g = 0.05 + Math.random() * 0.07;
      for (let j = 0; j < 3; j++) {
        colors.push(g * 0.7, g, g * 0.5);
      }
    }

    grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    grassGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const grassMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
    });
    const grassMesh = new THREE.Mesh(grassGeo, grassMat);
    grassMesh.renderOrder = 0;
    this.groundGroup.add(grassMesh);
  }

  // ============================================================
  // 月亮
  // ============================================================

  private buildMoon(): void {
    const moonGeo = new THREE.SphereGeometry(8, 32, 32);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xffffdd,
      transparent: true,
      opacity: 0.9,
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.moonMesh.position.set(-80, 120, -150);
    this.scene.add(this.moonMesh);

    // 月亮光晕
    const glowGeo = new THREE.SphereGeometry(15, 32, 32);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffffaa,
      transparent: true,
      opacity: 0.15,
      blending: THREE.AdditiveBlending,
    });
    const moonGlow = new THREE.Mesh(glowGeo, glowMat);
    moonGlow.position.copy(this.moonMesh.position);
    this.scene.add(moonGlow);
  }

  // ============================================================
  // 可爱小马 (Pony) - 程序化生成
  // ============================================================

  private buildPony(): void {
    while (this.ponyGroup.children.length > 0) {
      this.ponyGroup.remove(this.ponyGroup.children[0]);
    }

    // 小马位置：草地上，稍微偏右前方（相机在 z=90 看向 z=0）
    const px = 8, py = 0, pz = 70;
    this.ponyGroup.position.set(px, py, pz);

    // ---- 身体 (椭球) ----
    const bodyGeo = new THREE.SphereGeometry(1.8, 16, 12);
    bodyGeo.scale(1, 0.75, 1.3);
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0xd4a056 }); // 棕黄色
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 2.2, 0);
    this.ponyGroup.add(body);

    // ---- 头 ----
    const headGeo = new THREE.SphereGeometry(1.0, 16, 12);
    headGeo.scale(0.85, 1, 0.9);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xdab06a });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 3.5, 1.8);
    this.ponyGroup.add(head);

    // ---- 鼻子/嘴 ----
    const muzzleGeo = new THREE.SphereGeometry(0.5, 12, 8);
    muzzleGeo.scale(0.8, 0.6, 1);
    const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xe8c88a });
    const muzzle = new THREE.Mesh(muzzleGeo, muzzleMat);
    muzzle.position.set(0, 3.1, 2.5);
    this.ponyGroup.add(muzzle);

    // ---- 眼睛 ----
    const eyeGeo = new THREE.SphereGeometry(0.22, 12, 8);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyeShineGeo = new THREE.SphereGeometry(0.08, 8, 6);
    const eyeShineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // 左眼
    const eyeWhiteL = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), eyeWhiteMat);
    eyeWhiteL.position.set(-0.45, 3.7, 2.35);
    this.ponyGroup.add(eyeWhiteL);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.45, 3.7, 2.5);
    this.ponyGroup.add(eyeL);
    const shineL = new THREE.Mesh(eyeShineGeo, eyeShineMat);
    shineL.position.set(-0.38, 3.78, 2.55);
    this.ponyGroup.add(shineL);

    // 右眼
    const eyeWhiteR = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), eyeWhiteMat);
    eyeWhiteR.position.set(0.45, 3.7, 2.35);
    this.ponyGroup.add(eyeWhiteR);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.45, 3.7, 2.5);
    this.ponyGroup.add(eyeR);
    const shineR = new THREE.Mesh(eyeShineGeo, eyeShineMat);
    shineR.position.set(0.52, 3.78, 2.55);
    this.ponyGroup.add(shineR);

    // ---- 耳朵 ----
    const earGeo = new THREE.ConeGeometry(0.3, 0.8, 8);
    const earMat = new THREE.MeshBasicMaterial({ color: 0xd4a056 });
    const earL = new THREE.Mesh(earGeo, earMat);
    earL.position.set(-0.5, 4.4, 1.6);
    earL.rotation.z = 0.3;
    earL.rotation.x = -0.2;
    this.ponyGroup.add(earL);
    const earR = new THREE.Mesh(earGeo.clone(), earMat);
    earR.position.set(0.5, 4.4, 1.6);
    earR.rotation.z = -0.3;
    earR.rotation.x = -0.2;
    this.ponyGroup.add(earR);

    // 耳朵内侧（粉色）
    const earInnerGeo = new THREE.ConeGeometry(0.15, 0.5, 8);
    const earInnerMat = new THREE.MeshBasicMaterial({ color: 0xffaaaa });
    const earInL = new THREE.Mesh(earInnerGeo, earInnerMat);
    earInL.position.set(-0.45, 4.35, 1.65);
    earInL.rotation.z = 0.3;
    earInL.rotation.x = -0.2;
    this.ponyGroup.add(earInL);
    const earInR = new THREE.Mesh(earInnerGeo.clone(), earInnerMat);
    earInR.position.set(0.45, 4.35, 1.65);
    earInR.rotation.z = -0.3;
    earInR.rotation.x = -0.2;
    this.ponyGroup.add(earInR);

    // ---- 鬃毛 (几个弯曲的椭球) ----
    const maneMat = new THREE.MeshBasicMaterial({ color: 0x8b4513 });
    for (let i = 0; i < 5; i++) {
      const maneGeo = new THREE.SphereGeometry(0.4 - i * 0.03, 10, 8);
      maneGeo.scale(0.6, 1, 0.8);
      const mane = new THREE.Mesh(maneGeo, maneMat);
      mane.position.set(0, 4.0 - i * 0.4, 1.2 - i * 0.15);
      this.ponyGroup.add(mane);
    }

    // ---- 四条腿 ----
    const legGeo = new THREE.CylinderGeometry(0.25, 0.2, 1.8, 8);
    const legMat = new THREE.MeshBasicMaterial({ color: 0xc4903e });
    const hoofMat = new THREE.MeshBasicMaterial({ color: 0x3a2a1a });
    const legPositions = [
      [-0.7, 0.9, -0.8],  // 左后
      [0.7, 0.9, -0.8],   // 右后
      [-0.6, 0.9, 0.9],   // 左前
      [0.6, 0.9, 0.9],    // 右前
    ];
    for (const [lx, ly, lz] of legPositions) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, ly, lz);
      this.ponyGroup.add(leg);
      // 蹄子
      const hoofGeo = new THREE.CylinderGeometry(0.22, 0.25, 0.2, 8);
      const hoof = new THREE.Mesh(hoofGeo, hoofMat);
      hoof.position.set(lx, 0.1, lz);
      this.ponyGroup.add(hoof);
    }

    // ---- 尾巴 ----
    const tailMat = new THREE.MeshBasicMaterial({ color: 0x8b4513 });
    for (let i = 0; i < 4; i++) {
      const tailGeo = new THREE.SphereGeometry(0.3 + i * 0.05, 8, 6);
      tailGeo.scale(0.5, 0.8, 0.6);
      const tail = new THREE.Mesh(tailGeo, tailMat);
      tail.position.set(0, 2.0 - i * 0.4, -1.5 - i * 0.3);
      this.ponyGroup.add(tail);
    }

    // 初始朝向：面向烟花发射区域 (大致朝前)
    this.ponyGroup.rotation.y = -0.3;
  }

  private updatePony(time: number, dt: number): void {
    this.ponyAnimTime += dt;

    // 呼吸动画 - 身体微微上下
    const breathe = Math.sin(time * 1.5) * 0.05;
    this.ponyGroup.position.y = breathe;

    // 头部轻微摆动（看烟花）
    const headLook = Math.sin(time * 0.5) * 0.15;
    // ponyGroup 的第二个子元素是头部
    if (this.ponyGroup.children.length > 1) {
      const head = this.ponyGroup.children[1];
      head.rotation.y = headLook;
      head.rotation.x = Math.sin(time * 0.3) * 0.05 - 0.1; // 微微仰头看烟花
    }

    // 尾巴摆动
    const tailStart = this.ponyGroup.children.length - 4;
    for (let i = 0; i < 4; i++) {
      const tail = this.ponyGroup.children[tailStart + i];
      if (tail) {
        tail.rotation.x = Math.sin(time * 2 + i * 0.5) * 0.15;
        tail.rotation.z = Math.sin(time * 1.5 + i * 0.3) * 0.1;
      }
    }

    // 点火动画
    if (this.ponyLightingUp) {
      this.ponyLightTimer -= dt;
      this.updateSparkle(time);
      if (this.ponyLightTimer <= 0) {
        this.ponyLightingUp = false;
        this.clearSparkle();
      }
    }
  }

  /** 触发点火动画 */
  triggerPonyLight(): void {
    this.ponyLightingUp = true;
    this.ponyLightTimer = 0.5; // 半秒火花
  }

  private updateSparkle(time: number): void {
    // 在小马前蹄位置创建小火花效果
    this.clearSparkle();
    const sparkCount = 6;
    const basePos = new THREE.Vector3(
      this.ponyGroup.position.x + 0.6,
      this.ponyGroup.position.y + 1.5,
      this.ponyGroup.position.z + 1.5
    );

    for (let i = 0; i < sparkCount; i++) {
      const sparkGeo = new THREE.SphereGeometry(0.08 + Math.random() * 0.08, 6, 4);
      const sparkMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setHSL(0.1 + Math.random() * 0.1, 1, 0.7 + Math.random() * 0.3),
        transparent: true,
        opacity: 0.7 + Math.random() * 0.3,
        blending: THREE.AdditiveBlending,
      });
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.position.set(
        basePos.x + (Math.random() - 0.5) * 0.8,
        basePos.y + Math.random() * 0.6,
        basePos.z + (Math.random() - 0.5) * 0.4
      );
      this.sparkleGroup.add(spark);
    }
  }

  private clearSparkle(): void {
    while (this.sparkleGroup.children.length > 0) {
      const c = this.sparkleGroup.children[0];
      this.sparkleGroup.remove(c);
      if ((c as THREE.Mesh).geometry) (c as THREE.Mesh).geometry.dispose();
      if ((c as THREE.Mesh).material) ((c as THREE.Mesh).material as THREE.Material).dispose();
    }
  }

  // ============================================================
  // 无人机路径生成
  // ============================================================

  private generateDronePath(): void {
    // 无人机穿梭路径：在烟花爆炸区域 (Y=40-90, X=-60~60, Z=-25~25) 内
    // 像 FPV 无人机一样穿梭在粒子云中
    this.dronePath = [];
    this.droneLookPath = [];
    const segments = 300;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * Math.PI * 4; // 两圈

      // 在烟花区域内的紧密穿梭路径
      // X: 大幅左右摆动穿过烟花区
      const x = Math.sin(angle) * 40 + Math.sin(angle * 2.7) * 15;
      // Y: 在爆炸高度区域 (40-85) 上下穿梭
      const y = 62 + Math.sin(angle * 1.3) * 18 + Math.cos(angle * 3.1) * 8;
      // Z: 前后穿梭（烟花 z 分布在 -30~30）
      const z = Math.sin(angle * 1.7) * 20 + Math.cos(angle * 2.3) * 8;

      this.dronePath.push(new THREE.Vector3(x, y, z));

      // 看向前进方向的前方（下一段路径的方向）
      // 加上轻微向前和向爆炸中心的偏移
      const lookAheadT = ((i + 15) / segments) % 1.0;
      const lookAngle = lookAheadT * Math.PI * 4;
      const lookX = Math.sin(lookAngle) * 40 + Math.sin(lookAngle * 2.7) * 15;
      const lookY = 62 + Math.sin(lookAngle * 1.3) * 18 + Math.cos(lookAngle * 3.1) * 8;
      const lookZ = Math.sin(lookAngle * 1.7) * 20 + Math.cos(lookAngle * 2.3) * 8;
      this.droneLookPath.push(new THREE.Vector3(lookX, lookY, lookZ));
    }

    this.dronePathLength = segments;
  }

  private updateDroneCamera(dt: number): void {
    this.droneTime += dt * this.droneSpeed;
    if (this.droneTime >= this.dronePathLength) {
      this.droneTime -= this.dronePathLength;
    }

    const idx = this.droneTime;
    const i0 = Math.floor(idx) % this.dronePath.length;
    const i1 = (i0 + 1) % this.dronePath.length;
    const frac = idx - Math.floor(idx);

    // 插值位置
    const pos = new THREE.Vector3().lerpVectors(this.dronePath[i0], this.dronePath[i1], frac);
    const look = new THREE.Vector3().lerpVectors(this.droneLookPath[i0], this.droneLookPath[i1], frac);

    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  /** 切换相机模式 */
  setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode === 'static') {
      this.camera.position.copy(this.staticCamPos);
      this.camera.lookAt(this.staticCamTarget);
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
      // 恢复雾效
      this.scene.fog = new THREE.FogExp2(0x020010, 0.0018);
    } else {
      this.droneTime = 0;
      // 无人机模式用更宽的 FOV 获得沉浸感
      this.camera.fov = 90;
      this.camera.updateProjectionMatrix();
      // 无人机模式减少雾效（近距离看粒子）
      this.scene.fog = new THREE.FogExp2(0x020010, 0.0008);
    }
  }

  // ============================================================
  // 粒子提交接口 (世界坐标)
  // ============================================================

  beginParticles(): void { this.particleCount = 0; }

  addParticle(
    x: number, y: number, z: number,
    size: number, alpha: number,
    r: number, g: number, b: number
  ): void {
    if (this.particleCount >= MAX_INSTANCES) return;
    const i = this.particleCount++;

    const s = size * 0.5; // 世界空间缩放 (比屏幕空间小)
    this.dummyMatrix.makeScale(s, s, 1);
    this.dummyMatrix.setPosition(x, y, z);
    this.particleMesh.setMatrixAt(i, this.dummyMatrix);

    this.instanceColors[i * 3] = r * alpha;
    this.instanceColors[i * 3 + 1] = g * alpha;
    this.instanceColors[i * 3 + 2] = b * alpha;
  }

  addGlow(
    x: number, y: number, z: number,
    size: number, alpha: number,
    r: number, g: number, b: number
  ): void {
    this.addParticle(x, y, z, size, alpha, r, g, b);
  }

  endParticles(): void {
    this.particleMesh.count = this.particleCount;
    if (this.particleCount > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      (this.particleMesh.instanceColor as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }

  // --- Sparks ---
  beginSparks(): void { this.sparkCount = 0; }

  addSpark(
    x: number, y: number, z: number,
    size: number, alpha: number,
    r: number, g: number, b: number
  ): void {
    if (this.sparkCount >= MAX_INSTANCES) return;
    const i = this.sparkCount++;
    const s = size * 0.5;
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

  // --- Rockets ---
  beginRockets(): void { this.rocketCount = 0; }

  addRocket(
    x: number, y: number, z: number,
    size: number, alpha: number,
    r: number, g: number, b: number
  ): void {
    if (this.rocketCount >= MAX_ROCKETS) return;
    const i = this.rocketCount++;
    const s = size * 0.5;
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

  render(time: number, dt: number): void {
    this.updateStars(time);
    this.updatePony(time, dt);

    // 更新相机
    if (this.cameraMode === 'drone') {
      this.updateDroneCamera(dt);
    }

    this.webglRenderer.clear();
    this.composer.render();
  }

  dispose(): void {
    this.webglRenderer.dispose();
    this.composer.dispose();
  }
}

// ============================================================
// 世界坐标转换工具
// ============================================================

/**
 * 将屏幕 X (0 ~ screenWidth) 转换为世界 X (-WORLD_HALF_W ~ +WORLD_HALF_W)
 */
export function screenXToWorld(screenX: number, screenWidth: number): number {
  return ((screenX / screenWidth) - 0.5) * WORLD_HALF_W * 2;
}

/**
 * 世界空间参数
 */
export const WORLD = {
  HALF_W: WORLD_HALF_W,
  MAX_Y: FIREWORK_MAX_Y,
  GROUND_Y: 0,
} as const;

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
