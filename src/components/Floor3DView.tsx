import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCcw, RotateCw, Eye, Maximize2, Tag } from 'lucide-react';
import { TableStatus } from '../types';
import { RoomTable, getTableZone, FLOOR_COLS, tableSlot } from './FloorPlanRoom';

/**
 * Real 3D "dollhouse" cut-away of one floor (three.js), light & premium palette:
 * travertine floor, light-oak furniture, linen cushions, glass windows, PBR lighting with soft shadows.
 * Floor 1 is the lobby floor: kitchen in the back-right corner with a compact reception counter in front of it.
 * Drag to orbit 360°, scroll to zoom, click a table to open it.
 */

const ROOM_W = 15;
const WALL_H = 1.35;      // cut-away height of the window walls
const LOW_H = 0.45;       // cut-away height of the near walls
const WALL_T = 0.2;
const SLOT_X = (i: number) => -ROOM_W / 2 + 1.35 + i * ((ROOM_W - 2.7) / (FLOOR_COLS - 1));

// Light, premium palette
const C = {
  plaster: 0xf4ede3,
  oakLight: 0xdcc09a,
  oak: 0xc9a47a,
  walnut: 0xa47a52,
  linen: 0xf3ece1,
  marble: 0xf7f4ef,
  brass: 0xc9a45c,
  steel: 0xd2d5da,
  leafA: 0x6fae7f,
  leafB: 0x4f9466,
  ceramic: 0xf5f2ec,
};

type StatusLook = { label: string; cushion: number; disc: number; chip: string; chipText: string };
const look = (simStatus: string, hasBooking: boolean): StatusLook => {
  if (simStatus === 'BOOKED' && hasBooking) return { label: 'Đặt trước', cushion: 0xc7b5f2, disc: 0x8b5cf6, chip: '#F1EAFE', chipText: '#5B33B5' };
  if (simStatus === 'LOCKED_PREP') return { label: 'Đã khoá', cushion: 0xf2bdb6, disc: 0xee3124, chip: '#FDE8E5', chipText: '#C0271E' };
  if (simStatus === TableStatus.CO_KHACH) return { label: 'Có khách', cushion: 0xe8665a, disc: 0xee3124, chip: '#EE3124', chipText: '#FFFFFF' };
  if (simStatus === TableStatus.DANG_DON) return { label: 'Đang dọn', cushion: 0xf5c99c, disc: 0xf97316, chip: '#FFEDD5', chipText: '#C2410C' };
  if (simStatus === TableStatus.CHUAN_BI) return { label: 'Chuẩn bị', cushion: 0xf2dc8f, disc: 0xeab308, chip: '#FEF9C3', chipText: '#854D0E' };
  return { label: 'Trống', cushion: C.linen, disc: 0x10b981, chip: '#ECFDF5', chipText: '#047857' };
};

// ---------- procedural textures ----------
function travertineTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const g = c.getContext('2d')!;
  const tile = 256;
  for (let y = 0; y < 1024; y += tile) {
    for (let x = 0; x < 1024; x += tile) {
      const l = 85 + Math.random() * 3;
      g.fillStyle = `hsl(36, 28%, ${l}%)`;
      g.fillRect(x, y, tile, tile);
      // soft veining
      g.strokeStyle = 'rgba(170,140,100,0.07)';
      g.lineWidth = 1.2;
      for (let k = 0; k < 7; k++) {
        g.beginPath();
        const yy = y + Math.random() * tile;
        g.moveTo(x, yy);
        g.bezierCurveTo(x + tile * 0.3, yy + 10 * Math.random(), x + tile * 0.7, yy - 10 * Math.random(), x + tile, yy + 4);
        g.stroke();
      }
      // pores
      g.fillStyle = 'rgba(160,130,90,0.06)';
      for (let k = 0; k < 40; k++) g.fillRect(x + Math.random() * tile, y + Math.random() * tile, 2 + Math.random() * 4, 1);
      // grout
      g.fillStyle = 'rgba(160,135,100,0.45)';
      g.fillRect(x, y, tile, 2);
      g.fillRect(x, y, 2, tile);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function oakTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#E6CBA4');
  grad.addColorStop(1, '#D3AF80');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = 'rgba(140,100,60,0.12)';
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    const y = Math.random() * 256;
    g.lineWidth = 0.6 + Math.random();
    g.moveTo(0, y);
    g.bezierCurveTo(160, y + 6, 340, y - 6, 512, y + 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- builders ----------
const shade = (m: THREE.Mesh) => { m.castShadow = true; m.receiveShadow = true; return m; };
const box = (w: number, h: number, d: number, mat: THREE.Material) => shade(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material) =>
  shade(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2 - 0.001, w / 2, d / 2)), mat));

function makeChair(frameMat: THREE.Material, cushionMat: THREE.MeshStandardMaterial) {
  const chair = new THREE.Group();
  const seat = rbox(0.46, 0.05, 0.44, 0.02, frameMat);
  seat.position.y = 0.44;
  const cushion = rbox(0.42, 0.07, 0.4, 0.03, cushionMat);
  cushion.position.y = 0.5;
  const back = rbox(0.46, 0.36, 0.05, 0.02, frameMat);
  back.position.set(0, 0.73, -0.2);
  back.rotation.x = -0.08;
  const backPad = rbox(0.38, 0.26, 0.04, 0.02, cushionMat);
  backPad.position.set(0, 0.74, -0.17);
  backPad.rotation.x = -0.08;
  chair.add(seat, cushion, back, backPad);
  [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(([x, z]) => {
    const leg = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.44, 8), frameMat));
    leg.position.set(x, 0.22, z);
    chair.add(leg);
  });
  return chair;
}

/** Small seeded RNG so every plant looks a bit different but stable between renders. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Areca palm: several thin canes rising from a wooden pot, each ending in an arching frond
 * with many narrow drooping leaflets on both sides — reads as a plant from every angle.
 */
function makePlant(scale = 1, seed = 7) {
  const rnd = rng(seed);
  const g = new THREE.Group();

  // wooden pot with a foot band and rolled rim
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9c6f52, roughness: 0.65 });
  const pot = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.34, 32), potMat));
  pot.position.y = 0.25;
  const foot = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.08, 32), potMat));
  foot.position.y = 0.04;
  const rim = shade(new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.02, 10, 36), potMat));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.42;
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.19, 24), new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.4;
  g.add(pot, foot, rim, soil);

  const up = new THREE.Vector3(0, 1, 0);
  const stemGeos: THREE.BufferGeometry[] = [];
  const pos: number[] = [];
  const col: number[] = [];
  const green = [new THREE.Color(0x2f6b3c), new THREE.Color(0x3f8a4c), new THREE.Color(0x4f9a58), new THREE.Color(0x5fae63)];

  const canes = 9;
  for (let s = 0; s < canes; s++) {
    const a = (s / canes) * Math.PI * 2 + rnd() * 0.6;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const H = 0.95 + rnd() * 0.75;
    const lean = 0.12 + rnd() * 0.3;
    const base = new THREE.Vector3(Math.cos(a) * 0.06 * rnd(), 0.4, Math.sin(a) * 0.06 * rnd());
    const pts = [
      base.clone(),
      base.clone().addScaledVector(up, H * 0.45).addScaledVector(dir, lean * 0.25 * H),
      base.clone().addScaledVector(up, H * 0.85).addScaledVector(dir, lean * 0.7 * H),
      base.clone().addScaledVector(up, H * 0.98).addScaledVector(dir, lean * H + 0.35),
      base.clone().addScaledVector(up, H * 0.8).addScaledVector(dir, lean * H + 0.7),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    stemGeos.push(new THREE.TubeGeometry(curve, 28, 0.009, 5, false));

    // leaflets along the frond part of the cane
    const n = 24;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const t = 0.4 + k * 0.58;
      const P = curve.getPointAt(t);
      const T = curve.getTangentAt(t).normalize();
      const S = new THREE.Vector3().crossVectors(T, up);
      if (S.lengthSq() < 1e-4) S.crossVectors(dir, up);
      S.normalize();
      const L = 0.3 * (1 - 0.6 * k) * (0.85 + rnd() * 0.3);
      for (const side of [-1, 1]) {
        const D = new THREE.Vector3()
          .addScaledVector(S, side)
          .addScaledVector(T, 0.5)
          .addScaledVector(up, -0.35 - 0.5 * k)
          .normalize();
        const tip = P.clone().addScaledVector(D, L);
        const mid = P.clone().addScaledVector(D, L * 0.38);
        const W = T.clone().multiplyScalar(0.018 + 0.006 * (1 - k));
        const m1 = mid.clone().add(W);
        const m2 = mid.clone().sub(W);
        pos.push(P.x, P.y, P.z, m1.x, m1.y, m1.z, tip.x, tip.y, tip.z);
        pos.push(P.x, P.y, P.z, tip.x, tip.y, tip.z, m2.x, m2.y, m2.z);
        const c = green[Math.floor(rnd() * green.length)];
        const cTip = c.clone().lerp(new THREE.Color(0x8cc46e), 0.25);
        for (const cc of [c, c, cTip, c, cTip, c]) col.push(cc.r, cc.g, cc.b);
      }
    }
  }

  const stems = shade(new THREE.Mesh(mergeGeometries(stemGeos), new THREE.MeshStandardMaterial({ color: 0xb59b6b, roughness: 0.7 })));
  stemGeos.forEach(x => x.dispose());
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leafGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  leafGeo.computeVertexNormals();
  const leaves = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));
  leaves.castShadow = true;
  g.add(stems, leaves);
  g.scale.setScalar(scale);
  return g;
}

type TableHandle = {
  id: string;
  group: THREE.Group;
  cushions: THREE.MeshStandardMaterial[];
  disc: THREE.MeshBasicMaterial;
  broth: THREE.MeshStandardMaterial;
  steam: THREE.Group;
  label: HTMLDivElement;
  topMat: THREE.MeshStandardMaterial;
};

const zoneSign = (text: string, cls = '') => {
  const el = document.createElement('div');
  el.className = `f3d-zone ${cls}`;
  el.textContent = text;
  return new CSS2DObject(el);
};

export default function Floor3DView({
  floor,
  items,
  onTableClick,
}: {
  floor: number;
  items: RoomTable[];
  onTableClick: (tableId: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const tablesRef = useRef<Map<string, TableHandle>>(new Map());
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const homeRef = useRef<THREE.Vector3>(new THREE.Vector3(6.5, 10.5, 10.5));
  const clickRef = useRef(onTableClick);
  clickRef.current = onTableClick;
  const [showLabels, setShowLabels] = useState(true);
  const [hovered, setHovered] = useState<string | null>(null);

  const layoutKey = `${floor}|${items.map(i => `${i.table.Ma_ban}:${i.table.Suc_chua}`).join(',')}`;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const isLobbyFloor = floor === 1;
    const ROOM_D = 8;
    const hw = ROOM_W / 2, hd = ROOM_D / 2;
    const ROW1_Z = -hd + 2.0;
    const ROW2_Z = ROW1_Z + 3.7;

    // ----- renderer / scene / camera -----
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    host.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.inset = '0';
    labelRenderer.domElement.style.pointerEvents = 'none';
    host.appendChild(labelRenderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.35;

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
    const home = new THREE.Vector3(6.8, 11.6, 11.2);
    homeRef.current = home;
    camera.position.copy(home);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, -0.3);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 32;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = 1.32;
    controls.screenSpacePanning = false;
    controlsRef.current = controls;

    // ----- lights: bright & soft -----
    scene.add(new THREE.HemisphereLight(0xfff8ee, 0xd8c6ad, 0.7));
    const sun = new THREE.DirectionalLight(0xfff1df, 1.9);
    sun.position.set(-5, 15, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
    sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    (sun.shadow as any).intensity = 0.55;   // soft, light shadows
    scene.add(sun);

    // ----- materials -----
    const floorTex = travertineTexture();
    floorTex.repeat.set(ROOM_W / 3.2, ROOM_D / 3.2);
    const oakTex = oakTexture();
    const plasterMat = new THREE.MeshStandardMaterial({ color: C.plaster, roughness: 0.92 });
    const capMat = new THREE.MeshStandardMaterial({ color: C.oakLight, roughness: 0.5 });
    const frameMat = new THREE.MeshStandardMaterial({ color: C.walnut, roughness: 0.55 });
    const oakMat = new THREE.MeshStandardMaterial({ color: C.oak, roughness: 0.5 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xe6f4fa, transparent: true, opacity: 0.26, roughness: 0.02, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.4 });
    const mullionMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    const brassMat = new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.3, metalness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: C.steel, roughness: 0.25, metalness: 0.9 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: C.marble, roughness: 0.18 });

    // things that sparkle: animated in the render loop
    const twinkles: { mat: THREE.MeshBasicMaterial; phase: number; speed: number }[] = [];
    const starMats: THREE.MeshStandardMaterial[] = [];
    const fairyMats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true }));
    twinkles.push(...fairyMats.map((m, i) => ({ mat: m, phase: i * 2.1, speed: 1.8 })));
    const fairyGeo = new THREE.SphereGeometry(0.03, 8, 6);

    // ----- base & floor -----
    const base = rbox(ROOM_W + 0.9, 0.32, ROOM_D + 0.9, 0.08, new THREE.MeshStandardMaterial({ color: 0xd9cbb6, roughness: 0.8 }));
    base.position.y = -0.17;
    scene.add(base);
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35 }));
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // aisle runner
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W - 3.4, 1.0), new THREE.MeshStandardMaterial({ color: 0xdccbb0, roughness: 1 }));
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(-0.7, 0.004, (ROW1_Z + ROW2_Z) / 2);
    runner.receiveShadow = true;
    scene.add(runner);
    const runnerEdge = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W - 3.3, 1.1), new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.6 }));
    runnerEdge.rotation.x = -Math.PI / 2;
    runnerEdge.position.set(-0.7, 0.003, (ROW1_Z + ROW2_Z) / 2);
    scene.add(runnerEdge);

    // ----- walls -----
    const addWall = (w: number, d: number, x: number, z: number, h = WALL_H) => {
      const wall = box(w, h, d, plasterMat);
      wall.position.set(x, h / 2, z);
      scene.add(wall);
      const cap = box(w + 0.02, 0.05, d + 0.02, capMat);
      cap.position.set(x, h + 0.025, z);
      scene.add(cap);
    };
    const addWindow = (len: number, x: number, z: number, alongX: boolean, lights = true) => {
      const sillH = 0.32;
      const h = WALL_H - sillH;
      // one continuous pane
      const glass = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.025, h, alongX ? 0.025 : len), glassMat);
      glass.position.set(x, sillH + h / 2, z);
      scene.add(glass);
      // slim brass rails top & bottom + end caps
      const rail = (y: number) => {
        const r = box(alongX ? len + 0.04 : 0.06, 0.035, alongX ? 0.06 : len + 0.04, brassMat);
        r.position.set(x, y, z);
        scene.add(r);
      };
      rail(sillH + 0.02);
      rail(WALL_H + 0.0);
      [-1, 1].forEach(sgn => {
        const cap = box(alongX ? 0.05 : WALL_T, h, alongX ? WALL_T : 0.05, brassMat);
        cap.position.set(alongX ? x + sgn * len / 2 : x, sillH + h / 2, alongX ? z : z + sgn * len / 2);
        scene.add(cap);
      });
      const low = box(alongX ? len : WALL_T, sillH, alongX ? WALL_T : len, plasterMat);
      low.position.set(x, sillH / 2, z);
      scene.add(low);
      // twinkling fairy lights hanging just under the top rail
      if (lights) {
        const n = Math.floor(len / 0.32);
        for (let i = 0; i <= n; i++) {
          const off = -len / 2 + (i * len) / n;
          const b = new THREE.Mesh(fairyGeo, fairyMats[i % 3]);
          const sag = Math.sin((i % 6) / 6 * Math.PI) * 0.07;
          b.position.set(alongX ? x + off : x + 0.06, WALL_H - 0.06 - sag, alongX ? z + 0.06 : z + off);
          scene.add(b);
        }
      }
    };

    const backZ = -hd - WALL_T / 2;
    addWall(ROOM_W + WALL_T * 2, WALL_T, 0, backZ);
    {
      const innerZ = backZ + WALL_T / 2 + 0.012;
      // fairy lights along the top of the back wall
      const n = Math.floor(ROOM_W / 0.32);
      for (let i = 0; i <= n; i++) {
        const b = new THREE.Mesh(fairyGeo, fairyMats[i % 3]);
        const sag = Math.sin((i % 6) / 6 * Math.PI) * 0.07;
        b.position.set(-ROOM_W / 2 + (i * ROOM_W) / n, WALL_H - 0.06 - sag, innerZ + 0.05);
        scene.add(b);
      }
    }
    const leftX = -hw - WALL_T / 2;
    addWall(WALL_T, 0.3, leftX, -hd + 0.15);
    addWindow(ROOM_D - 0.6, leftX, 0, false);
    addWall(WALL_T, 0.3, leftX, hd - 0.15);
    addWall(WALL_T, ROOM_D + WALL_T * 2, hw + WALL_T / 2, 0, LOW_H);
    const frontZ = hd + WALL_T / 2;
    const doorW = isLobbyFloor ? 2.2 : 2.4, doorX = isLobbyFloor ? 2.2 : 0.8;
    const leftLen = doorX - doorW / 2 + hw;
    const rightLen = hw - (doorX + doorW / 2);
    addWall(leftLen, WALL_T, -hw + leftLen / 2, frontZ, LOW_H);
    addWall(rightLen, WALL_T, hw - rightLen / 2, frontZ, LOW_H);
    if (isLobbyFloor) {
      // entrance mat
      const mat = rbox(doorW - 0.4, 0.015, 1.0, 0.005, new THREE.MeshStandardMaterial({ color: 0x8e2b22, roughness: 1 }));
      mat.position.set(doorX, 0.008, hd - 0.6);
      scene.add(mat);
      const s = zoneSign('Lối vào sảnh chính', 'f3d-zone-door');
      s.position.set(doorX, 0.2, hd + 0.95);
      scene.add(s);
    } else {
      addWindow(doorW, doorX, frontZ, true, false);
      const s = zoneSign('Cửa ra ban công', 'f3d-zone-leaf');
      s.position.set(doorX, 0.2, hd + 0.95);
      scene.add(s);
    }
    const ws = zoneSign('Cửa sổ hướng phố');
    ws.position.set(leftX - 0.2, WALL_H + 0.35, 0);
    scene.add(ws);

    // ----- floor 1: kitchen (back-right) + compact reception counter right in front of it -----
    if (isLobbyFloor) {
      const k = new THREE.Group();
      const kx0 = 1.0, kx1 = hw, kz0 = -hd, kz1 = -1.25;
      const kw = kx1 - kx0, kd = kz1 - kz0;
      const kcx = (kx0 + kx1) / 2, kcz = (kz0 + kz1) / 2;

      // kitchen tiles
      const tileC = document.createElement('canvas');
      tileC.width = tileC.height = 128;
      const tg = tileC.getContext('2d')!;
      tg.fillStyle = '#E9E8E4'; tg.fillRect(0, 0, 128, 128);
      tg.fillStyle = '#D3D1CB'; tg.fillRect(0, 0, 128, 2); tg.fillRect(0, 0, 2, 128);
      const tileTex = new THREE.CanvasTexture(tileC);
      tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
      tileTex.repeat.set(kw / 0.5, kd / 0.5);
      tileTex.colorSpace = THREE.SRGBColorSpace;
      const kFloor = new THREE.Mesh(new THREE.PlaneGeometry(kw, kd), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.4 }));
      kFloor.rotation.x = -Math.PI / 2;
      kFloor.position.set(kcx, 0.004, kcz);
      kFloor.receiveShadow = true;
      k.add(kFloor);

      // partition: low oak-panelled wall with glass above, open at the right end for staff
      const partLen = kw - 1.1;
      const part = rbox(partLen, 0.95, 0.12, 0.02, new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.55 }));
      part.position.set(kx0 + partLen / 2, 0.475, kz1);
      k.add(part);
      const partGlass = new THREE.Mesh(new THREE.BoxGeometry(partLen, 0.4, 0.02), glassMat);
      partGlass.position.set(kx0 + partLen / 2, 1.15, kz1);
      k.add(partGlass);
      const partCap = box(partLen, 0.03, 0.14, brassMat);
      partCap.position.set(kx0 + partLen / 2, 1.36, kz1);
      k.add(partCap);
      const sideWall = rbox(0.12, 0.95, kd, 0.02, new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.55 }));
      sideWall.position.set(kx0, 0.475, kcz);
      k.add(sideWall);

      // back counters (steel): stove · prep · sink
      const cabMat = new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.45, metalness: 0.2 });
      const counterLen = kw - 0.5;
      const cab = rbox(counterLen, 0.86, 0.62, 0.02, cabMat);
      cab.position.set(kx0 + 0.25 + counterLen / 2, 0.43, kz0 + 0.36);
      const ctop = box(counterLen + 0.04, 0.04, 0.66, steelMat);
      ctop.position.set(kx0 + 0.25 + counterLen / 2, 0.88, kz0 + 0.36);
      k.add(cab, ctop);
      // stove with pots
      const stoveX = kx0 + 1.1;
      const stove = box(1.0, 0.02, 0.5, new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.4 }));
      stove.position.set(stoveX, 0.91, kz0 + 0.36);
      k.add(stove);
      [[-0.24, 0], [0.24, 0]].forEach(([dx]) => {
        const kp = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.2, 24), steelMat));
        kp.position.set(stoveX + dx, 1.02, kz0 + 0.36);
        k.add(kp);
      });
      // sink
      const sink = box(0.5, 0.02, 0.38, new THREE.MeshStandardMaterial({ color: 0x9aa1a9, roughness: 0.2, metalness: 0.9 }));
      sink.position.set(kx1 - 0.9, 0.905, kz0 + 0.36);
      const tap = shade(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 8, 16, Math.PI), steelMat));
      tap.position.set(kx1 - 0.9, 1.0, kz0 + 0.18);
      k.add(sink, tap);
      // prep island
      const island = rbox(1.6, 0.86, 0.7, 0.02, cabMat);
      island.position.set(kcx + 0.3, 0.43, kcz + 0.45);
      const itop = box(1.64, 0.04, 0.74, steelMat);
      itop.position.set(kcx + 0.3, 0.88, kcz + 0.45);
      const board = box(0.42, 0.03, 0.28, oakMat);
      board.position.set(kcx + 0.05, 0.915, kcz + 0.45);
      const bowl = shade(new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, side: THREE.DoubleSide })));
      bowl.position.set(kcx + 0.65, 0.98, kcz + 0.45);
      k.add(island, itop, board, bowl);

      const kSign = zoneSign('Bếp', 'f3d-zone-desk');
      kSign.position.set(kcx, 1.75, kcz);
      k.add(kSign);

      // reception counter: compact, white marble on slatted oak, facing the dining room
      const desk = new THREE.Group();
      const deskLen = 2.3;
      const body = rbox(deskLen, 1.0, 0.56, 0.04, new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.55 }));
      body.position.y = 0.5;
      desk.add(body);
      for (let i = 0; i < 16; i++) {
        const slat = box(0.05, 0.86, 0.03, oakMat);
        slat.position.set(-deskLen / 2 + 0.12 + i * ((deskLen - 0.24) / 15), 0.5, 0.295);
        desk.add(slat);
      }
      const dTop = rbox(deskLen + 0.14, 0.06, 0.72, 0.02, marbleMat);
      dTop.position.set(0, 1.03, -0.03);
      desk.add(dTop);
      const kick = box(deskLen, 0.05, 0.02, brassMat);
      kick.position.set(0, 0.05, 0.31);
      desk.add(kick);
      const screen = rbox(0.46, 0.3, 0.03, 0.01, new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.3, metalness: 0.4 }));
      screen.position.set(0.45, 1.28, -0.16);
      const stand = box(0.04, 0.15, 0.04, steelMat);
      stand.position.set(0.45, 1.11, -0.14);
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), brassMat);
      bell.position.set(-0.35, 1.06, 0.12);
      const menu = rbox(0.24, 0.32, 0.02, 0.01, new THREE.MeshStandardMaterial({ color: 0x8e2b22, roughness: 0.6 }));
      menu.position.set(-0.8, 1.22, 0.08);
      menu.rotation.x = -0.25;
      const deskPlant = makePlant(0.3, 3);
      deskPlant.position.set(0.95, 1.06, 0.05);
      desk.add(screen, stand, bell, menu, deskPlant);
      desk.position.set(kx0 + 1.9, 0, kz1 + 0.75);
      k.add(desk);
      const dSign = zoneSign('Quầy lễ tân', 'f3d-zone-desk');
      dSign.position.set(kx0 + 1.9, 1.75, kz1 + 0.75);
      k.add(dSign);

      // small waiting bench by the entrance
      const bench = new THREE.Group();
      const bMat = new THREE.MeshStandardMaterial({ color: 0xe9e0d2, roughness: 0.95 });
      const seat = rbox(1.3, 0.12, 0.45, 0.05, bMat);
      seat.position.y = 0.42;
      const back = rbox(1.3, 0.38, 0.1, 0.05, bMat);
      back.position.set(0, 0.66, 0.2);
      bench.add(seat, back);
      [[-0.55, -0.15], [0.55, -0.15], [-0.55, 0.15], [0.55, 0.15]].forEach(([x, z]) => {
        const leg = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 8), brassMat));
        leg.position.set(x, 0.18, z);
        bench.add(leg);
      });
      bench.position.set(4.15, 0, hd - 0.45);
      bench.rotation.y = Math.PI;
      k.add(bench);

      scene.add(k);
    }

    // ----- floor 2: Christmas check-in corner (back-left, by the windows) -----
    if (floor === 2) {
      const xm = new THREE.Group();
      // local space: backdrop on z = 0 facing +z; the group is then placed in the back-left corner
      const cx = 0;
      const backFaceZ = 0;

      // round cream rug with a gold ring
      const ring = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), brassMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(cx, 0.005, 1.35);
      ring.scale.set(1.2, 0.85, 1);
      const rug = new THREE.Mesh(new THREE.CircleGeometry(1.43, 64), new THREE.MeshStandardMaterial({ color: 0xf4ede2, roughness: 1 }));
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(cx, 0.007, 1.35);
      rug.scale.set(1.2, 0.85, 1);
      rug.receiveShadow = true;
      xm.add(ring, rug);

      // backdrop: burgundy velvet panel, gold frame, "Merry Christmas" lettering
      const bdW = 3.6, bdH = 2.4;
      const bc = document.createElement('canvas');
      bc.width = 1200; bc.height = 800;
      const bg = bc.getContext('2d')!;
      const grad = bg.createRadialGradient(600, 360, 60, 600, 400, 760);
      grad.addColorStop(0, '#8E2620');
      grad.addColorStop(1, '#4A0F0C');
      bg.fillStyle = grad;
      bg.fillRect(0, 0, 1200, 800);
      // velvet sheen stripes
      for (let x = 0; x < 1200; x += 24) {
        bg.fillStyle = `rgba(255,255,255,${0.015 + (x % 48 ? 0 : 0.012)})`;
        bg.fillRect(x, 0, 12, 800);
      }
      // snowflake sparkle dots
      for (let i = 0; i < 140; i++) {
        bg.fillStyle = `rgba(255,236,190,${0.25 + Math.random() * 0.5})`;
        bg.beginPath();
        bg.arc(Math.random() * 1200, Math.random() * 800, Math.random() * 2.4 + 0.6, 0, Math.PI * 2);
        bg.fill();
      }
      bg.strokeStyle = '#D9B766';
      bg.lineWidth = 6;
      bg.strokeRect(40, 40, 1120, 720);
      bg.lineWidth = 2;
      bg.strokeRect(58, 58, 1084, 684);
      bg.textAlign = 'center';
      bg.fillStyle = '#F3D9A0';
      bg.shadowColor = 'rgba(255,215,130,0.7)';
      bg.shadowBlur = 18;
      bg.font = 'italic 600 124px "Playfair Display", Georgia, serif';
      bg.fillText('Merry Christmas', 600, 360);
      bg.shadowBlur = 0;
      bg.font = '500 40px "Poppins", sans-serif';
      bg.fillStyle = '#F6E7C8';
      bg.fillText('L Ẩ U   N Ấ M   G I A   K H Á N H', 600, 450);
      bg.font = 'italic 500 34px "Playfair Display", Georgia, serif';
      bg.fillStyle = '#D9B766';
      bg.fillText('— Mùa lễ hội 2026 —', 600, 520);
      const bdTex = new THREE.CanvasTexture(bc);
      bdTex.colorSpace = THREE.SRGBColorSpace;
      const backdrop = shade(new THREE.Mesh(new THREE.BoxGeometry(bdW, bdH, 0.08), [
        brassMat, brassMat, brassMat, brassMat,
        new THREE.MeshStandardMaterial({ map: bdTex, roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ map: bdTex, roughness: 0.85 }),   // printed on both sides: also greets guests coming up the stairs
      ]));
      backdrop.position.set(cx, bdH / 2 + 0.05, backFaceZ);
      xm.add(backdrop);
      // gold frame bars
      const fT = box(bdW + 0.12, 0.07, 0.12, brassMat); fT.position.set(cx, bdH + 0.07, backFaceZ);
      const fL = box(0.07, bdH + 0.1, 0.12, brassMat); fL.position.set(cx - bdW / 2 - 0.03, bdH / 2 + 0.05, backFaceZ);
      const fR = fL.clone(); fR.position.x = cx + bdW / 2 + 0.03;
      xm.add(fT, fL, fR);

      // fairy-light curtain across the backdrop (twinkling)
      const curtainGroups: THREE.MeshBasicMaterial[] = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: 0xffe7a6, transparent: true }));
      const bulbGeo = new THREE.SphereGeometry(0.022, 8, 6);
      for (let i = 0; i < 9; i++) {
        const lx = cx - bdW / 2 + 0.2 + i * ((bdW - 0.4) / 8);
        const drops = 6 + (i % 3);
        for (let j = 0; j < drops; j++) {
          const b = new THREE.Mesh(bulbGeo, curtainGroups[(i + j) % 3]);
          b.position.set(lx + Math.sin(j * 1.7) * 0.03, bdH - 0.05 - j * 0.24, backFaceZ + 0.07);
          xm.add(b);
        }
      }
      twinkles.push(...curtainGroups.map((m, i) => ({ mat: m, phase: i * 2.1, speed: 2.4 })));

      // Christmas tree
      const tree = new THREE.Group();
      const trunk = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.35, 12), new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.9 })));
      trunk.position.y = 0.42;
      const potT = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.3, 28), brassMat));
      potT.position.y = 0.15;
      tree.add(trunk, potT);
      const needle = new THREE.MeshStandardMaterial({ color: 0x1f5a35, roughness: 0.75 });
      const tiers = [
        { r: 0.85, h: 0.9, y: 0.95 },
        { r: 0.7, h: 0.8, y: 1.45 },
        { r: 0.52, h: 0.7, y: 1.9 },
        { r: 0.34, h: 0.55, y: 2.3 },
      ];
      tiers.forEach(t => {
        const cone = shade(new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 28, 1, false), needle));
        cone.position.y = t.y;
        tree.add(cone);
      });
      // ornaments on the cone surfaces
      const ornMats = [
        new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.25, metalness: 0.35 }),
        new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.2, metalness: 0.9 }),
        new THREE.MeshStandardMaterial({ color: 0xe8e8ec, roughness: 0.15, metalness: 0.9 }),
      ];
      const ornGeo = new THREE.SphereGeometry(0.055, 14, 10);
      let seedO = 5;
      const r01 = () => ((seedO = (seedO * 9301 + 49297) % 233280) / 233280);
      tiers.forEach(t => {
        const count = Math.round(t.r * 12);
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + r01() * 0.4;
          const f = 0.25 + r01() * 0.6;                 // how far down the cone
          const rr = t.r * f * 0.98;
          const y = t.y + t.h / 2 - t.h * f;
          const o = shade(new THREE.Mesh(ornGeo, ornMats[i % 3]));
          o.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
          tree.add(o);
        }
      });
      // spiral string of twinkling lights
      const lightMats: THREE.MeshBasicMaterial[] = [0, 1, 2].map(k => new THREE.MeshBasicMaterial({ color: k === 1 ? 0xfff1c4 : 0xffd27a, transparent: true }));
      const lGeo = new THREE.SphereGeometry(0.028, 8, 6);
      const turns = 5, nL = 90;
      for (let i = 0; i < nL; i++) {
        const k = i / nL;
        const y = 0.6 + k * 2.0;
        const rad = 0.86 * (1 - k) + 0.06;
        const a = k * turns * Math.PI * 2;
        const l = new THREE.Mesh(lGeo, lightMats[i % 3]);
        l.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
        tree.add(l);
      }
      twinkles.push(...lightMats.map((m, i) => ({ mat: m, phase: i * 1.7 + 0.5, speed: 3.2 })));
      // golden star
      const starShape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        const r = i % 2 ? 0.07 : 0.17;
        if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      starShape.closePath();
      const starMat = new THREE.MeshStandardMaterial({ color: 0xf3c969, emissive: 0xd99a1e, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.3 });
      const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }), starMat);
      star.position.set(0, 2.68, -0.02);
      tree.add(star);
      starMats.push(starMat);
      // gift boxes
      const gifts: [number, number, number, number, number, number][] = [
        [0.55, 0.35, 0.36, 0.3, 0xc8102e, 0xd4af37],
        [-0.5, 0.45, 0.3, 0.26, 0xf4ede2, 0xc8102e],
        [0.15, 0.7, 0.26, 0.2, 0xd4af37, 0x8e2620],
        [-0.65, -0.1, 0.28, 0.34, 0x1f5a35, 0xd4af37],
      ];
      gifts.forEach(([gx, gz, s, h, c, rib]) => {
        const gift = rbox(s, h, s, 0.015, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
        gift.position.set(gx, h / 2, gz);
        const rMat = new THREE.MeshStandardMaterial({ color: rib, roughness: 0.3, metalness: 0.6 });
        const r1 = box(s + 0.01, h + 0.01, 0.04, rMat); r1.position.copy(gift.position);
        const r2 = box(0.04, h + 0.01, s + 0.01, rMat); r2.position.copy(gift.position);
        const bow = shade(new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 8, 16), rMat));
        bow.position.set(gx, h + 0.03, gz);
        bow.rotation.x = Math.PI / 2.4;
        tree.add(gift, r1, r2, bow);
      });
      tree.position.set(cx - 1.0, 0, 1.05);
      xm.add(tree);

      // a lantern pair + small bench for photos
      const bench = rbox(1.1, 0.42, 0.42, 0.06, new THREE.MeshStandardMaterial({ color: 0xf4ede2, roughness: 0.95 }));
      bench.position.set(cx + 0.55, 0.21, 0.95);
      xm.add(bench);
      const throwPillow = rbox(0.32, 0.26, 0.09, 0.04, new THREE.MeshStandardMaterial({ color: 0x8e2620, roughness: 0.9 }));
      throwPillow.position.set(cx + 0.25, 0.55, 0.8);
      throwPillow.rotation.z = 0.12;
      xm.add(throwPillow);

      const sign = zoneSign('Góc check-in Giáng sinh', 'f3d-zone-xmas');
      sign.position.set(cx, bdH + 0.45, backFaceZ + 0.4);
      xm.add(sign);

      // back-left corner: backdrop against the back wall, facing the dining room
      xm.position.set((SLOT_X(0) + SLOT_X(1)) / 2 - 0.1, 0, -hd + 0.18);
      scene.add(xm);
    }

    // ----- stairs (light oak treads, white risers, glass balustrade) -----
    const stairs = new THREE.Group();
    const treadMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.5 });
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      const h = 0.16 * (i + 1);
      const riser = box(1.5, h - 0.04, 0.34, mullionMat);
      riser.position.set(0, (h - 0.04) / 2, 1.1 - i * 0.36);
      const tread = rbox(1.54, 0.05, 0.38, 0.015, treadMat);
      tread.position.set(0, h - 0.02, 1.1 - i * 0.36);
      stairs.add(riser, tread);
    }
    const balustrade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 2.6), glassMat);
    balustrade.position.set(-0.78, 1.05, -0.0);
    balustrade.rotation.x = Math.atan2(0.16 * steps, 0.36 * steps);
    stairs.add(balustrade);
    const rail = box(0.05, 0.05, 2.7, brassMat);
    rail.position.set(-0.78, 1.52, -0.0);
    rail.rotation.x = Math.atan2(0.16 * steps, 0.36 * steps);
    stairs.add(rail);
    stairs.position.set(SLOT_X(FLOOR_COLS - 1) + 0.25, 0, ROW2_Z - 0.35);
    scene.add(stairs);
    const ss = zoneSign(floor < 4 ? `Cầu thang · lên tầng ${floor + 1}` : 'Cầu thang · tầng thượng');
    ss.position.set(SLOT_X(FLOOR_COLS - 1) + 0.25, 1.75, ROW2_Z);
    scene.add(ss);

    // ----- plants -----
    const plantSpots: [number, number, number][] = isLobbyFloor
      ? [
          [-hw + 0.55, hd - 0.55, 1.05],
          [0.45, -hd + 0.6, 0.9],
        ]
      : [
          [hw - 0.55, -hd + 0.55, 1.1],
          [-hw + 0.55, hd - 0.55, 1.0],
        ];
    plantSpots.forEach(([x, z, sc], i) => {
      const p = makePlant(sc, 11 + i * 17 + floor * 5);
      p.position.set(x, 0, z);
      p.rotation.y = i * 1.3;
      scene.add(p);
    });

    // ----- tables -----
    const handles = new Map<string, TableHandle>();
    items.forEach((it, index) => {
      const [col, row] = tableSlot(index, floor);
      if (row > 1 || (!isLobbyFloor && row === 1 && col >= FLOOR_COLS - 1)) return; // that slot is the stairs
      const x = SLOT_X(col);
      const z = row === 0 ? ROW1_Z : ROW2_Z;
      const seats = Math.max(2, Math.min(it.table.Suc_chua || 4, 10));
      const ends = seats >= 8 ? 2 : 0;
      const perSide = Math.ceil((seats - ends) / 2);
      const bottom = seats - ends - perSide;
      const tw = Math.max(1.05, perSide * 0.56 + 0.28);
      const td = 0.9;

      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.userData.tableId = it.table.Ma_ban;

      const discMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0, depthWrite: false });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(Math.max(tw, td) * 0.95 + 0.4, 48), discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.006;
      disc.scale.set(1, 0.72, 1);
      g.add(disc);

      // table: rounded oak top, slim brass-capped legs
      const topMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.42, emissive: 0x000000 });
      const top = rbox(tw, 0.06, td, 0.025, topMat);
      top.position.y = 0.76;
      g.add(top);
      const apron = box(tw - 0.16, 0.06, td - 0.16, oakMat);
      apron.position.y = 0.7;
      g.add(apron);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const leg = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.7, 10), oakMat));
        leg.position.set(sx * (tw / 2 - 0.1), 0.35, sz * (td / 2 - 0.1));
        g.add(leg);
        const cap = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.04, 10), brassMat));
        cap.position.set(sx * (tw / 2 - 0.1), 0.02, sz * (td / 2 - 0.1));
        g.add(cap);
      });

      // hotpot: steel pot on a brass burner ring
      const burner = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.04, 28), brassMat));
      burner.position.y = 0.81;
      const pot = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.12, 32, 1, true), steelMat));
      pot.position.y = 0.89;
      const potBottom = new THREE.Mesh(new THREE.CircleGeometry(0.16, 28), steelMat);
      potBottom.rotation.x = -Math.PI / 2;
      potBottom.position.y = 0.835;
      const brothMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc2, roughness: 0.25, emissive: 0x000000 });
      const broth = new THREE.Mesh(new THREE.CircleGeometry(0.175, 32), brothMat);
      broth.rotation.x = -Math.PI / 2;
      broth.position.y = 0.93;
      g.add(burner, pot, potBottom, broth);
      // two small bowls
      [[-0.32, 0.22], [0.32, -0.22]].forEach(([bx, bz]) => {
        const bowl = shade(new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, side: THREE.DoubleSide })));
        bowl.position.set(bx, 0.86, bz);
        g.add(bowl);
      });

      const steam = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.07 + k * 0.02, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }));
        puff.position.set((k - 1) * 0.05, 1.05 + k * 0.12, 0);
        steam.add(puff);
      }
      steam.visible = false;
      g.add(steam);

      // chairs
      const cushions: THREE.MeshStandardMaterial[] = [];
      const addChair = (cx: number, cz: number, rotY: number) => {
        const cm = new THREE.MeshStandardMaterial({ color: C.linen, roughness: 0.95 });
        cushions.push(cm);
        const ch = makeChair(frameMat, cm);
        ch.position.set(cx, 0, cz);
        ch.rotation.y = rotY;
        g.add(ch);
      };
      const spread = (n: number) => Array.from({ length: n }, (_, i) => -tw / 2 + (tw / n) * (i + 0.5));
      spread(perSide).forEach(cx => addChair(cx, -td / 2 - 0.34, 0));
      spread(bottom).forEach(cx => addChair(cx, td / 2 + 0.34, Math.PI));
      if (ends) {
        addChair(-tw / 2 - 0.36, 0, Math.PI / 2);
        addChair(tw / 2 + 0.36, 0, -Math.PI / 2);
      }

      // label
      const zone = getTableZone(index, floor);
      const label = document.createElement('div');
      label.className = 'f3d-label';
      label.innerHTML = `<div class="f3d-label-row"><b>${it.table.Ma_ban}</b><span class="f3d-chip"></span></div><div class="f3d-sub">${it.table.Suc_chua} ghế · ${zone.label}</div>`;
      label.addEventListener('click', e => { e.stopPropagation(); clickRef.current(it.table.Ma_ban); });
      const labelObj = new CSS2DObject(label);
      labelObj.position.set(0, 1.45, 0);
      g.add(labelObj);

      scene.add(g);
      handles.set(it.table.Ma_ban, { id: it.table.Ma_ban, group: g, cushions, disc: discMat, broth: brothMat, steam, label, topMat });
    });
    tablesRef.current = handles;

    // ----- picking -----
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downAt: { x: number; y: number } | null = null;
    const pick = (ev: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...handles.values()].map(h => h.group), true);
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object;
        while (o && !o.userData.tableId) o = o.parent;
        if (o) return o.userData.tableId;
      }
      return null;
    };
    const onDown = (e: PointerEvent) => { downAt = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (!downAt) return;
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      downAt = null;
      if (moved > 5) return;
      const id = pick(e);
      if (id) clickRef.current(id);
    };
    let lastHover: string | null = null;
    const onMove = (e: PointerEvent) => {
      if (e.buttons) return;
      const id = pick(e);
      if (id !== lastHover) {
        if (lastHover) handles.get(lastHover)?.topMat.emissive.setHex(0x000000);
        if (id) handles.get(id)?.topMat.emissive.setHex(0x2a1606);
        lastHover = id;
        renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
        setHovered(id);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.style.cursor = 'grab';

    // ----- sizing -----
    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h);
      labelRenderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // ----- loop -----
    let raf = 0;
    const clock = new THREE.Clock();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = clock.getElapsedTime();
      twinkles.forEach(tw => { tw.mat.opacity = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * tw.speed + tw.phase)); });
      starMats.forEach(m => { m.emissiveIntensity = 0.75 + 0.45 * Math.sin(t * 2.2); });
      handles.forEach(h => {
        if (h.steam.visible) {
          h.steam.children.forEach((p, k) => {
            const phase = (t * 0.6 + k / 3) % 1;
            p.position.y = 1.0 + phase * 0.45;
            ((p as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.3 * (1 - phase);
          });
        }
      });
      controls.update();
      renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointermove', onMove);
      controls.dispose();
      scene.traverse(o => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach(x => x.dispose()); else mat?.dispose();
      });
      floorTex.dispose();
      oakTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      host.removeChild(labelRenderer.domElement);
      tablesRef.current = new Map();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);

  // Live status updates without rebuilding the scene
  useEffect(() => {
    items.forEach(it => {
      const h = tablesRef.current.get(it.table.Ma_ban);
      if (!h) return;
      const st = look(it.simStatus, !!it.booking);
      const busy = it.simStatus === TableStatus.CO_KHACH;
      const guests = it.session ? it.session.So_khach || 0 : 0;
      h.cushions.forEach((c, i) => c.color.setHex(busy ? (i < guests ? st.cushion : C.linen) : st.cushion));
      h.disc.color.setHex(st.disc);
      if (it.matched) { h.disc.color.setHex(0xd4a85a); h.disc.opacity = 0.4; }
      else h.disc.opacity = it.simStatus === TableStatus.TRONG ? 0 : 0.22;
      h.broth.color.setHex(busy ? 0xd9572f : 0xe9dcc2);
      h.broth.emissive.setHex(busy ? 0x5a1a06 : 0x000000);
      h.steam.visible = busy;
      h.label.classList.toggle('is-highlight', it.matched);
      h.label.style.display = showLabels ? '' : 'none';
      const chip = h.label.querySelector('.f3d-chip') as HTMLSpanElement | null;
      if (chip) {
        chip.textContent = it.simStatus === TableStatus.TRONG ? '' : (busy && guests ? `${st.label} · ${guests}` : st.label);
        chip.classList.toggle('f3d-dot', it.simStatus === TableStatus.TRONG);
        chip.style.background = st.chip;
        chip.style.color = st.chipText;
      }
    });
  }, [items, showLabels, layoutKey]);

  // ----- camera helpers -----
  const rotateBy = (deg: number) => {
    const cam = cameraRef.current, ctl = controlsRef.current;
    if (!cam || !ctl) return;
    const off = cam.position.clone().sub(ctl.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg));
    cam.position.copy(ctl.target).add(off);
  };
  const topView = () => {
    const cam = cameraRef.current, ctl = controlsRef.current;
    if (!cam || !ctl) return;
    cam.position.set(ctl.target.x + 0.01, 22, ctl.target.z + 0.6);
  };
  const resetView = () => {
    const cam = cameraRef.current, ctl = controlsRef.current;
    if (!cam || !ctl) return;
    ctl.target.set(0, 0, -0.3);
    cam.position.copy(homeRef.current);
  };

  const btn = 'w-9 h-9 rounded-full bg-white/90 border border-gray-200 text-gray-700 hover:text-[#EE3124] hover:border-red-200 shadow-sm flex items-center justify-center cursor-pointer';

  return (
    <div className="relative">
      <div
        ref={hostRef}
        className="relative w-full h-[560px] rounded-2xl overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#FFFFFF,#F1EBE1)]"
        aria-label={`Mô hình 3D tầng ${floor}`}
      />
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        <button className={btn} onClick={() => rotateBy(-45)} title="Xoay trái 45°"><RotateCcw size={16} /></button>
        <button className={btn} onClick={() => rotateBy(45)} title="Xoay phải 45°"><RotateCw size={16} /></button>
        <button className={btn} onClick={topView} title="Nhìn từ trên xuống"><Eye size={16} /></button>
        <button className={btn} onClick={resetView} title="Góc nhìn mặc định"><Maximize2 size={16} /></button>
        <button className={`${btn} ${showLabels ? '!text-[#EE3124]' : ''}`} onClick={() => setShowLabels(v => !v)} title="Bật / tắt nhãn bàn"><Tag size={16} /></button>
      </div>
      <div className="absolute bottom-3 left-3 text-[11px] text-gray-600 bg-white/85 rounded-full px-3 py-1.5 border border-gray-200 shadow-sm pointer-events-none">
        {hovered ? <>Bấm để mở <b>bàn {hovered}</b></> : 'Kéo chuột để xoay 360° · Lăn chuột để phóng to · Bấm vào bàn để chọn'}
      </div>
    </div>
  );
}
