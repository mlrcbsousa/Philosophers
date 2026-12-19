// The 3D table: an extra view of the same run, loaded only when asked for.
// People sit around a round table, each with a plate of spaghetti; a real fork
// lies between every two plates. Eating: both forks in hand, fork to mouth.
// Sleeping: head down, eyes shut. Thinking: hand on chin. Waiting: hands out.
// Dead: head down, grey. Built from three.js geometry only (no files, no network).
import * as THREE from "three";
import { createKit, webglAvailable, type Kit } from "./vendor/scene-kit/index";

export type View = { n: number; states: string[]; holders: (number | null)[]; now: number };

const SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0xd8a47f];
const HAIR = [0x2b1b12, 0x6b4423, 0xb8b8b8, 0x111111, 0xd9b26b, 0x8a3b12];
const STATE: Record<string, number> = { eating: 0xf2b84b, sleeping: 0x8fb3ff, thinking: 0xd9d9d2, waiting: 0xf3c6c1, start: 0xe2e2dc, done: 0x9ad3a8, dead: 0x777777 };
const MAX = 60;

type Person = {
  root: THREE.Group; head: THREE.Group; eyes: THREE.Mesh[]; lids: THREE.Mesh[];
  armL: THREE.Group; armR: THREE.Group; robe: THREE.MeshStandardMaterial; skin: THREE.MeshStandardMaterial;
  state: string; t: number;
};

function forkGeometry(): THREE.BufferGeometry {
  // handle, neck and four tines, flat on the table, pointing along +x
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x: number, z = 0) => { g.translate(x, 0, z); parts.push(g); };
  add(new THREE.BoxGeometry(0.62, 0.025, 0.07), -0.31);
  add(new THREE.BoxGeometry(0.12, 0.025, 0.05), 0.05);
  add(new THREE.BoxGeometry(0.06, 0.025, 0.2), 0.13);
  for (const z of [-0.085, -0.03, 0.03, 0.085]) add(new THREE.BoxGeometry(0.26, 0.02, 0.022), 0.29, z);
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

function mergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  let off = 0;
  for (const g of parts) {
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), ix = g.getIndex();
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off);
    off += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

function spaghetti(mat: THREE.Material, seed: number): THREE.Group {
  const g = new THREE.Group();
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 7; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.12 + rnd() * 0.08, 0.018, 6, 24), mat);
    t.rotation.set(Math.PI / 2 + (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9, rnd() * Math.PI);
    t.position.set((rnd() - 0.5) * 0.12, 0.04 + i * 0.012, (rnd() - 0.5) * 0.12);
    g.add(t);
  }
  const sauce = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.6 }));
  sauce.position.y = 0.12; sauce.scale.y = 0.5;
  g.add(sauce);
  return g;
}

function person(i: number): Person {
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: SKIN[i % SKIN.length], roughness: 0.7 });
  const robe = new THREE.MeshStandardMaterial({ color: STATE.start, roughness: 0.8 });
  const hair = new THREE.MeshStandardMaterial({ color: HAIR[(i * 5) % HAIR.length], roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });
  // chair
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), wood); seat.position.set(0, 0.55, 0); root.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.08), wood); back.position.set(0, 1.0, 0.33); root.add(back);
  // body: robe (a cone-ish cylinder), shoulders, neck
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.75, 16), robe); torso.position.y = 0.98; root.add(torso);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 10), robe); shoulders.scale.set(1.25, 0.55, 0.9); shoulders.position.y = 1.33; root.add(shoulders);
  // head with face
  const head = new THREE.Group(); head.position.y = 1.62; root.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), skin); head.add(skull);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 8), skin); nose.rotation.x = -Math.PI / 2; nose.position.set(0, -0.01, -0.2); head.add(nose);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), hair); hairCap.rotation.x = 0.35; head.add(hairCap);
  if (i % 3 === 0) { const beard = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), hair); beard.scale.set(1, 1.1, 0.7); beard.position.set(0, -0.14, -0.1); head.add(beard); }
  const eyes: THREE.Mesh[] = [], lids: THREE.Mesh[] = [];
  for (const x of [-0.07, 0.07]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), dark); e.position.set(x, 0.04, -0.18); head.add(e); eyes.push(e);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.01), dark); l.position.set(x, 0.035, -0.195); l.visible = false; head.add(l); lids.push(l);
  }
  // arms: pivot at the shoulder, hand at the end
  const arm = (side: number) => {
    const a = new THREE.Group(); a.position.set(side * 0.3, 1.33, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.45, 4, 8), robe); upper.position.y = -0.28; a.add(upper);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skin); hand.position.y = -0.56; a.add(hand);
    root.add(a);
    return a;
  };
  const armL = arm(-1), armR = arm(1);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
  return { root, head, eyes, lids, armL, armR, robe, skin, state: "", t: 0 };
}

function pose(p: Person, state: string, t: number, phase: number) {
  const lerp = (a: number, b: number) => a + (b - a) * 0.2;
  // arm rotation.x > 0 swings the hand forward (towards the table), z moves it sideways
  let headX = 0, headZ = 0, lx = 0.15, rx = 0.15, lz = 0, rz = 0, closed = false;
  if (state === "eating") { const bob = Math.sin(t * 6 + phase) * 0.35; lx = 1.15 + bob; rx = 1.15 - bob; lz = 0.3; rz = -0.3; headX = 0.2 + bob * 0.15; }
  else if (state === "sleeping") { headX = 0.6; closed = true; lx = 1.25; rx = 1.25; lz = 0.45; rz = -0.45; headZ = Math.sin(t * 1.5 + phase) * 0.04; }
  else if (state === "thinking") { rx = 2.0; rz = -0.55; headZ = 0.15; headX = -0.15; lx = 0.9; lz = 0.6; }
  else if (state === "waiting") { const r = Math.sin(t * 4 + phase) * 0.12; lx = 0.8 + r; rx = 0.8 - r; lz = 0.35; rz = -0.35; headX = 0.05; }
  else if (state === "dead") { headX = 0.95; closed = true; lx = 0; rx = 0; }
  else if (state === "done") { lx = 0.2; rx = 0.2; headX = -0.15; }
  p.head.rotation.x = lerp(p.head.rotation.x, headX);
  p.head.rotation.z = lerp(p.head.rotation.z, headZ);
  p.armL.rotation.x = lerp(p.armL.rotation.x, lx); p.armR.rotation.x = lerp(p.armR.rotation.x, rx);
  p.armL.rotation.z = lerp(p.armL.rotation.z, lz); p.armR.rotation.z = lerp(p.armR.rotation.z, rz);
  p.eyes.forEach((e) => (e.visible = !closed)); p.lids.forEach((l) => (l.visible = closed));
  p.skin.color.setHex(state === "dead" ? 0x9a9a9a : p.skin.userData.base ?? (p.skin.userData.base = p.skin.color.getHex()));
}

// Put the camera on `dir` from `centre`, far enough to see a sphere of `radius`.
function aim(kit: Kit, centre: THREE.Vector3, radius: number, dir: THREE.Vector3) {
  const c = kit.camera, v = (c.fov * Math.PI) / 360, h = Math.atan(Math.tan(v) * c.aspect);
  const dist = (radius * 1.1) / Math.sin(Math.min(v, h));
  c.position.copy(centre).add(dir.clone().normalize().multiplyScalar(dist));
  c.lookAt(centre);
  kit.controls?.target.copy(centre);
  kit.controls?.update();
}

export function mount(host: HTMLElement) {
  if (!webglAvailable()) return null;
  const stage: Kit = createKit({ host, background: 0x14120f, fov: 45, orbit: { target: new THREE.Vector3(0, 1.1, 0), minDistance: 2, maxDistance: 40 } });
  const { scene } = stage;
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x2a2018, 1.1));
  const lamp = new THREE.SpotLight(0xffe2b0, 60, 0, Math.PI / 4, 0.5, 1.6);
  lamp.position.set(0, 7, 0); lamp.castShadow = stage.budget.shadows; lamp.shadow.mapSize.set(1024, 1024);
  scene.add(lamp, lamp.target);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x2a221b, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  let built = -1;
  let world = new THREE.Group();
  scene.add(world);
  let people: Person[] = [];
  let forks: THREE.Mesh[] = [];
  let seatAngle: number[] = [];
  let R = 2;
  let view: View | null = null;

  const forkMat = new THREE.MeshStandardMaterial({ color: 0xe4e7ec, metalness: 0.55, roughness: 0.3 });
  const forkHeld = new THREE.MeshStandardMaterial({ color: 0xffd27a, metalness: 0.5, roughness: 0.25, emissive: 0x4a3000 });
  const forkGeo = forkGeometry();

  function build(n: number) {
    scene.remove(world);
    world.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry !== forkGeo) m.geometry.dispose(); });
    world = new THREE.Group(); scene.add(world);
    people = []; forks = []; seatAngle = [];
    built = n;
    const shown = Math.min(n, MAX);
    R = Math.max(1.6, (shown * 0.95) / (2 * Math.PI));
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4b2a, roughness: 0.55 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.1, 64), wood); top.position.y = 1.05; top.receiveShadow = true; top.castShadow = true; world.add(top);
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.005, 48), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.9 }));
    cloth.position.y = 1.105; world.add(cloth);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 1.0, 16), wood); leg.position.y = 0.5; world.add(leg);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.22, 0.18, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, side: THREE.DoubleSide }));
    bowl.position.y = 1.2; world.add(bowl);
    const pasta = new THREE.MeshStandardMaterial({ color: 0xf3d27a, roughness: 0.6 });
    const big = spaghetti(pasta, 99); big.scale.setScalar(1.6); big.position.y = 1.16; world.add(big);
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
    for (let i = 0; i < shown; i++) {
      const a = (i / shown) * Math.PI * 2;
      seatAngle.push(a);
      const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.03, 24), plateMat);
      plate.position.copy(dir.clone().multiplyScalar(R - 0.42)).setY(1.12); world.add(plate);
      const sp = spaghetti(pasta, i + 1); sp.position.copy(plate.position).setY(1.12); world.add(sp);
      const p = person(i);
      p.root.position.copy(dir.clone().multiplyScalar(R + 0.45));
      p.root.lookAt(0, 0, 0); p.root.rotateY(Math.PI); // face the table (local -z points inwards)
      world.add(p.root); people.push(p);
      const fa = a - Math.PI / shown; // fork k lies between philosopher k-1 and k, as in the 2D table
      const f = new THREE.Mesh(forkGeo, forkMat);
      f.castShadow = true;
      f.userData.rest = { pos: new THREE.Vector3(Math.sin(fa) * (R - 0.38), 1.125, Math.cos(fa) * (R - 0.38)), rot: -fa + Math.PI / 2 };
      f.position.copy(f.userData.rest.pos); f.rotation.y = f.userData.rest.rot;
      world.add(f); forks.push(f);
    }
    aim(stage, new THREE.Vector3(0, 1.1, 0), R + 1.2, new THREE.Vector3(0, 1.1, 1));
  }

  const tmp = new THREE.Vector3();
  let t = 0;
  stage.animate((dt) => {
    t += dt;
    if (!view) return true;
    const shown = Math.min(view.n, MAX);
    people.forEach((p, i) => pose(p, view!.states[i] ?? "start", t, i * 1.7));
    people.forEach((p, i) => p.robe.color.lerp(new THREE.Color(STATE[view!.states[i]] ?? STATE.start), 0.15));
    forks.forEach((f, k) => {
      const h = view!.holders[k];
      if (h == null || h > shown) {
        f.position.lerp(f.userData.rest.pos, 0.2);
        f.rotation.y += (f.userData.rest.rot - f.rotation.y) * 0.2; f.rotation.z += (0 - f.rotation.z) * 0.2;
        f.material = forkMat;
        return;
      }
      // in the holder's hand nearer to where the fork lay
      const p = people[h - 1];
      const hand = (arm: THREE.Group) => { arm.updateWorldMatrix(true, false); return new THREE.Vector3(0, -0.58, 0).applyMatrix4(arm.matrixWorld); };
      const l = hand(p.armL), r = hand(p.armR);
      tmp.copy(l.distanceTo(f.userData.rest.pos) < r.distanceTo(f.userData.rest.pos) ? l : r);
      f.position.lerp(tmp, 0.35);
      f.rotation.z += (Math.PI / 2.5 - f.rotation.z) * 0.2;
      f.material = forkHeld;
    });
    return true; // people breathe and eat: keep drawing while the view is open
  });

  return {
    update(v: View) { if (v.n !== built) build(v.n); view = v; },
    renderNow: () => stage.render(),
    dispose: () => stage.dispose(),
    get limited() { return built > MAX; },
  };
}

Object.assign(globalThis, { philo3d: { mount } });
