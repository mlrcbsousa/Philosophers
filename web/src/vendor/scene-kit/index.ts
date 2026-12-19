// scene-kit: the three.js boot code every 3D demo repeats.
// Peer dependency: three (pinned by the demo). No network loads, no eval: assets are bundled.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { fitDistance, pixelRatioFor, qualityFor } from "./math";

export { fitDistance, pixelRatioFor, qualityFor };

export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export interface StageOptions {
  canvas: HTMLCanvasElement;
  background?: number;
  fov?: number;
  /** Orbit with mouse and touch (one finger rotate, two pinch). Default true. */
  orbit?: boolean;
  /** Render only when something changed (call `invalidate`). Default false: animation loop. */
  onDemand?: boolean;
}

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls?: OrbitControls;
  quality: "low" | "high";
  /** Per-frame callback; dt in seconds. Return nothing. */
  onFrame(fn: (dt: number, t: number) => void): void;
  invalidate(): void;
  /** Point the camera at `center` from `dir`, far enough to fit `radius` on any aspect. */
  frame(center: THREE.Vector3, radius: number, dir?: THREE.Vector3): void;
  /** For canvas-capture-share: draw one frame at the canvas's current backing size. */
  renderNow(): void;
  dispose(): void;
}

export function createStage(o: StageOptions): Stage {
  const coarse = matchMedia("(pointer: coarse)").matches;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const quality = qualityFor({ dpr: devicePixelRatio, cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory, coarse });
  const renderer = new THREE.WebGLRenderer({
    canvas: o.canvas,
    antialias: quality === "high",
    powerPreference: "default",
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = quality === "high";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(o.background ?? 0x0b0b14);
  const camera = new THREE.PerspectiveCamera(o.fov ?? 45, 1, 0.05, 500);
  let controls: OrbitControls | undefined;
  if (o.orbit !== false) {
    controls = new OrbitControls(camera, o.canvas);
    controls.enableDamping = true;
    controls.addEventListener("change", () => invalidate());
  }
  const frames: Array<(dt: number, t: number) => void> = [];
  let dirty = true;
  let running = true;
  let raf = 0;
  let last = performance.now();
  let lastFit = { c: new THREE.Vector3(), r: 1, d: new THREE.Vector3(0, 0.6, 1) };

  function resize() {
    const w = o.canvas.clientWidth || 1;
    const h = o.canvas.clientHeight || 1;
    renderer.setPixelRatio(pixelRatioFor(devicePixelRatio, w, h, quality === "low" ? 1_200_000 : 2_400_000));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    frame(lastFit.c, lastFit.r, lastFit.d, true);
    dirty = true;
  }
  function invalidate() { dirty = true; }
  function frame(center: THREE.Vector3, radius: number, dir = new THREE.Vector3(0, 0.6, 1), keepUser = false) {
    lastFit = { c: center.clone(), r: radius, d: dir.clone() };
    if (keepUser && controls) return;
    const dist = fitDistance(radius, camera.fov, camera.aspect);
    camera.position.copy(center).add(dir.clone().normalize().multiplyScalar(dist));
    camera.lookAt(center);
    controls?.target.copy(center);
    controls?.update();
    dirty = true;
  }
  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!running) return;
    if (controls?.enabled) controls.update(); // disabled controls leave the camera to the demo
    for (const f of frames) f(dt, now / 1000);
    if (o.onDemand && !dirty) return;
    dirty = false;
    renderer.render(scene, camera);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(o.canvas);
  const onVis = () => { running = document.visibilityState === "visible"; last = performance.now(); };
  document.addEventListener("visibilitychange", onVis);
  const io = new IntersectionObserver(([e]) => { running = e.isIntersecting && document.visibilityState === "visible"; });
  io.observe(o.canvas);
  resize();
  raf = requestAnimationFrame(tick);

  return {
    renderer, scene, camera, controls, quality,
    onFrame: (fn) => { frames.push(fn); },
    invalidate,
    frame: (c, r, d) => frame(c, r, d),
    renderNow() {
      const s = renderer.getSize(new THREE.Vector2());
      const w = o.canvas.width, h = o.canvas.height;
      if (w !== Math.round(s.x * renderer.getPixelRatio()) || h !== Math.round(s.y * renderer.getPixelRatio())) {
        renderer.setPixelRatio(1);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      renderer.render(scene, camera);
      requestAnimationFrame(resize);
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      controls?.dispose();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mat of mats) mat.dispose();
      });
      renderer.dispose();
    },
  };
}
