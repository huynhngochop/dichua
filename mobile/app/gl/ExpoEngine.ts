import * as THREE from 'three';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import type { EngineHost, Quality, View } from '../../../src/three/engine';
import type { Updater } from '../../../src/three/ctx';
import { OrbitRig } from './rig';

/**
 * Engine cho React Native: vẽ three.js lên context của expo-gl.
 * Cùng giao diện EngineHost với Engine của web ⇒ createTempleScene() dùng lại nguyên vẹn.
 */
export class ExpoEngine implements EngineHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitRig;
  readonly quality: Quality;
  private updaters: Updater[] = [];
  private clock = new THREE.Clock();
  private raf = 0;
  private running = false;
  private fly: { from: View; to: View; t: number; dur: number; done: () => void } | null = null;

  constructor(private gl: ExpoWebGLRenderingContext, quality: Quality) {
    this.quality = quality;
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    // three.js cần một "canvas"; expo-gl không có DOM nên đưa vào một vỏ tối thiểu.
    const canvas = {
      width: w,
      height: h,
      style: {},
      clientWidth: w,
      clientHeight: h,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
      getContext: () => gl,
    } as unknown as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 1200);
    this.controls = new OrbitRig(this.camera);

    // Không dựng bản đồ phản chiếu (PMREM) trên điện thoại: nhiều GPU cho ra bản đồ đen mà không báo lỗi
    // ⇒ tượng vàng thành đen; bỏ đi còn mở chùa nhanh hơn, đỡ bộ nhớ. Kit tự dùng vật liệu vàng không cần phản chiếu.
    this.scene.environment = null;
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

  flyTo(v: View, dur = 1.8): Promise<void> {
    return new Promise((done) => {
      this.fly = { from: { pos: this.camera.position.clone(), target: this.controls.target.clone() }, to: { pos: v.pos.clone(), target: v.target.clone() }, t: 0, dur, done };
    });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.clock.getDelta();
    const loop = () => {
      if (!this.running) return;
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  pause(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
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
    this.gl.endFrameEXP();
    // Đo khung hình: mỗi 10 s ghi FPS trung bình + khung chậm nhất (xem trong log khi kiểm thử máy thật / máy ảo)
    this.frames++;
    this.worst = Math.max(this.worst, dt);
    if (t - this.fpsFrom >= 10) {
      const fps = this.frames / (t - this.fpsFrom);
      this.lastFps = fps;
      console.warn(`[dichua] fps ${fps.toFixed(1)} · khung chậm nhất ${Math.round(this.worst * 1000)} ms · ${this.renderer.info.render.calls} draw · ${Math.round(this.renderer.info.render.triangles / 1000)}k tam giác`);
      this.frames = 0;
      this.worst = 0;
      this.fpsFrom = t;
    }
  }
  private frames = 0;
  private worst = 0;
  private fpsFrom = 0;
  /** FPS trung bình 10 s gần nhất (0 = chưa đo). */
  lastFps = 0;

  dispose(): void {
    this.pause();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}

/** Mức đồ hoạ cho điện thoại: mặc định nhẹ; máy mạnh bật bóng đổ. */
export function mobileQuality(strong: boolean): Quality {
  return strong ? { tier: 'high', dpr: 1, shadows: true, antialias: false } : { tier: 'low', dpr: 1, shadows: false, antialias: false };
}
