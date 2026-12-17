import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Updater } from './ctx';

export interface Quality {
  tier: 'low' | 'high';
  dpr: number;
  shadows: boolean;
  antialias: boolean;
}

/** Đoán sức máy: điện thoại / máy ít nhân ⇒ bản nhẹ (không bóng, DPR 1). */
export function detectQuality(): Quality {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const saved = localStorage.getItem('dichua:quality');
  const low = saved ? saved === 'low' : coarse || cores <= 4 || mem <= 4;
  return low
    ? { tier: 'low', dpr: Math.min(devicePixelRatio, 1.25), shadows: false, antialias: false }
    : { tier: 'high', dpr: Math.min(devicePixelRatio, 2), shadows: true, antialias: true };
}

export interface View {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

/** Phần điều khiển camera mà cảnh chùa dùng tới (OrbitControls trên web, rig tự viết trên app). */
export interface CameraRig {
  target: THREE.Vector3;
  minDistance: number;
  maxDistance: number;
  /** Góc nghiêng tối đa (rad, 0 = nhìn thẳng từ trên xuống). */
  maxPolarAngle: number;
  enablePan: boolean;
  /** Tắt xoay (chánh điện dùng góc nhìn đặt sẵn). */
  enableRotate: boolean;
  update(): unknown;
  dispose(): void;
}

/** Những gì cảnh chùa cần từ engine — web (Engine) và app di động (ExpoEngine) cùng đáp ứng. */
export interface EngineHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: CameraRig;
  readonly quality: Quality;
  setUpdaters(list: Updater[]): void;
  addUpdater(u: Updater): void;
  setView(v: View): void;
  flyTo(v: View, dur?: number): Promise<void>;
  start(): void;
  pause(): void;
  dispose(): void;
}

export class Engine implements EngineHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly quality: Quality;
  private updaters: Updater[] = [];
  private clock = new THREE.Clock();
  private ro: ResizeObserver;
  private running = false;
  private fly: { from: View; to: View; t: number; dur: number; done: () => void } | null = null;
  private onVis = () => (document.hidden ? this.pause() : this.start());

  constructor(private container: HTMLElement, quality = detectQuality()) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(quality.dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.classList.add('gl');

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1200);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.screenSpacePanning = false;

    // Ánh sáng môi trường (IBL) cho vàng/đồng ánh kim — tính 1 lần
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.55;

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    document.addEventListener('visibilitychange', this.onVis);
  }

  setUpdaters(list: Updater[]): void {
    this.updaters = list;
  }

  addUpdater(u: Updater): void {
    this.updaters.push(u);
  }

  setView(v: View): void {
    this.camera.position.copy(v.pos);
    this.controls.target.copy(v.target);
    this.controls.update();
  }

  /** Bay camera mượt tới góc nhìn mới. */
  flyTo(v: View, dur = 1.8): Promise<void> {
    return new Promise((done) => {
      this.fly = {
        from: { pos: this.camera.position.clone(), target: this.controls.target.clone() },
        to: { pos: v.pos.clone(), target: v.target.clone() },
        t: 0,
        dur,
        done,
      };
    });
  }

  start(): void {
    if (this.running || document.hidden) return;
    this.running = true;
    this.clock.getDelta();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  pause(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    const t = this.clock.elapsedTime;
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.camera.position.lerpVectors(f.from.pos, f.to.pos, e);
      this.controls.target.lerpVectors(f.from.target, f.to.target, e);
      if (f.t >= 1) {
        this.fly = null;
        f.done();
      }
    }
    for (const u of this.updaters) u(t, dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  /** Giải phóng toàn bộ GPU resource. */
  dispose(): void {
    this.pause();
    document.removeEventListener('visibilitychange', this.onVis);
    this.ro.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

// ───────────────────────── Bầu trời + ánh sáng ─────────────────────────

export function addSky(scene: THREE.Scene, top: number, bottom: number, sunDir: THREE.Vector3, fog: number, density: number): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(top) },
      bottom: { value: new THREE.Color(bottom) },
      sun: { value: sunDir.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 bottom; uniform vec3 sun;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 1.6 + 0.15, 0.0, 1.0);
        vec3 col = mix(bottom, top, pow(h, 0.8));
        float s = max(dot(vDir, sun), 0.0);
        col += vec3(1.0, 0.85, 0.6) * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), mat);
  sky.userData.dynamic = true;
  sky.frustumCulled = false;
  scene.add(sky);
  scene.fog = new THREE.FogExp2(fog, density);
  return sky;
}

export function addLights(
  scene: THREE.Scene,
  q: Quality,
  o: { skyColor: number; groundColor: number; sunColor: number; intensity: number; elev: number; azim: number; radius: number },
): THREE.Vector3 {
  const hemi = new THREE.HemisphereLight(o.skyColor, o.groundColor, 1.25);
  scene.add(hemi);
  const el = THREE.MathUtils.degToRad(o.elev);
  const az = THREE.MathUtils.degToRad(o.azim);
  const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  const sun = new THREE.DirectionalLight(o.sunColor, o.intensity);
  sun.position.copy(dir).multiplyScalar(o.radius * 1.5);
  if (q.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -o.radius;
    c.right = c.top = o.radius;
    c.near = 1;
    c.far = o.radius * 4;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
  }
  scene.add(sun, sun.target);
  return dir;
}
