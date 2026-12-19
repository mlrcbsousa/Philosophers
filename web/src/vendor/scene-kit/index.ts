// Shared three.js setup for the 3D modes of the demos (ADR 0015).
// A 3D mode is always an extra view next to the 2D demo: it is loaded on demand,
// renders only when something changed, pauses in a hidden tab and frees the GPU on exit.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { budget, fitFov, type Budget } from "./budget";

export { budget, fitFov, lowEnd } from "./budget";
export type { Budget, Device } from "./budget";
export { loadScript } from "./load";
export const VERSION = "0.1.0";

export interface KitOptions {
  /** Element the canvas fills. */
  host: HTMLElement;
  fov?: number;
  background?: THREE.ColorRepresentation;
  maxPixelRatio?: number;
  /** Orbit with mouse and touch around `target`. */
  orbit?: { target: THREE.Vector3Like; minDistance?: number; maxDistance?: number; maxPolarAngle?: number };
}

export interface Kit {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  readonly budget: Budget;
  readonly controls?: OrbitControls;
  /** Draw on the next animation frame. */
  invalidate(): void;
  /** Draw every frame while `cb` returns true (animations). */
  animate(cb: (dt: number) => boolean): void;
  /** Draw one frame now (capture hooks call this before reading the canvas). */
  render(): void;
  /** Re-render at `width` x `height` into a new 2D canvas. */
  snapshot(width: number, height: number): HTMLCanvasElement;
  dispose(): void;
}

export function webglAvailable(): boolean {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

export function deviceBudget(maxPixelRatio?: number): Budget {
  const nav = navigator as Navigator & { deviceMemory?: number };

  return budget({
    dpr: window.devicePixelRatio,
    cores: nav.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
    coarse: matchMedia("(pointer: coarse)").matches,
  }, maxPixelRatio);
}

export function createKit(o: KitOptions): Kit {
  if (!webglAvailable()) throw new Error("WebGL 2 is not available in this browser");

  const b = deviceBudget(o.maxPixelRatio);
  const renderer = new THREE.WebGLRenderer({ antialias: b.antialias, powerPreference: "high-performance" });
  renderer.setPixelRatio(b.pixelRatio);
  renderer.shadowMap.enabled = b.shadows;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  canvas.dataset.mode3d = "";
  o.host.append(canvas);

  const scene = new THREE.Scene();

  if (o.background !== undefined) scene.background = new THREE.Color(o.background);

  const baseFov = o.fov ?? 50;
  const camera = new THREE.PerspectiveCamera(baseFov, 1, 0.05, 500);
  let controls: OrbitControls | undefined;
  let dirty = true, raf = 0, last = 0;
  let anim: ((dt: number) => boolean) | null = null;

  const frame = (t: number) => {
    raf = 0;

    if (document.hidden) return;

    const dt = last ? Math.min((t - last) / 1000, 0.1) : 0;
    last = t;

    if (anim && !anim(dt)) anim = null;
    if (controls?.enableDamping) controls.update();

    renderer.render(scene, camera);
    dirty = false;

    if (anim) raf = requestAnimationFrame(frame);
    else last = 0;
  };

  const invalidate = () => {
    dirty = true;

    if (!raf) raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    const w = Math.max(1, o.host.clientWidth), h = Math.max(1, o.host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = fitFov(baseFov, camera.aspect);
    camera.updateProjectionMatrix();
    invalidate();
  };

  if (o.orbit) {
    controls = new OrbitControls(camera, canvas);
    controls.target.copy(o.orbit.target);
    controls.enableDamping = false;
    controls.minDistance = o.orbit.minDistance ?? 0.5;
    controls.maxDistance = o.orbit.maxDistance ?? 50;
    controls.maxPolarAngle = o.orbit.maxPolarAngle ?? Math.PI * 0.49;
    controls.addEventListener("change", invalidate);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(o.host);
  const onVisible = () => !document.hidden && dirty && invalidate();
  document.addEventListener("visibilitychange", onVisible);
  resize();

  return {
    renderer, scene, camera, canvas, budget: b, controls,
    invalidate,
    animate(cb) {
      anim = cb;
      invalidate();
    },
    render() {
      renderer.render(scene, camera);
    },
    snapshot(width, height) {
      const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const out = Object.assign(document.createElement("canvas"), { width, height });
      out.getContext("2d")!.drawImage(canvas, 0, 0);
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      resize();

      return out;
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      controls?.dispose();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];

        for (const mat of mats) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
          mat.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
