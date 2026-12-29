// FORTNIGHT Chapter 3 - 3D island world: stylized low-poly terrain, towns, roads, trees and sky.
// All geometry is built from simple shapes and batched with InstancedMesh so old PCs stay fast.
import * as THREE from '../vendor/three.module.min.js';
import { POIS, clamp, lerp } from './data.js';

export const ISLAND_RADIUS = 1300;
export const PLAY_RADIUS = 1160;
// Wavy coastline radius. The island is a disc with bays and points, not a circle.
export function coastAtAngle(a) {
  return ISLAND_RADIUS * (1
    + 0.042 * Math.sin(a * 3 + 1.1) + 0.026 * Math.sin(a * 6 - 0.7)
    + 0.015 * Math.sin(a * 11 + 2.4) + 0.009 * Math.sin(a * 17 + 0.3));
}
export function coastRadiusAt(x, z) { return coastAtAngle(Math.atan2(z, x)); }
export const MAP_RADIUS = 1370;
const S3 = 0.6;
const TAU = Math.PI * 2;

export function to3(x, y) { return { x: (x - 1920) * S3, z: (y - 1920) * S3 }; }
export const POIS3 = POIS.map((p) => { const c = to3(p.x, p.y); return { ...p, x: c.x, z: c.z, radius: p.radius * S3 }; });

// ---------- Small helpers ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}
function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
function shade(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + amt, g + amt, b + amt);
}
function mat4(x, y, z, sx, sy, sz, ry = 0) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}
const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0, 0);
const _col = new THREE.Color();

// ---------- Biome helpers ----------
export function biomeAt(x, z) {
  let best = 'grass', bestScore = Infinity;
  for (const p of POIS3) {
    const d = Math.hypot(x - p.x, z - p.z);
    const score = d - p.radius * 0.9;
    if (score < bestScore) { bestScore = score; best = p.biome; }
  }
  return best;
}

const BIOME_COLOR = { grass: '#55bd48', snow: '#e4f0fc', desert: '#e8ca86' };
const LOOK = {
  peak: { walls: ['#f3ede2', '#e4edf7', '#d8e4f2'], roofs: ['#3f7fe0', '#2f5fb8', '#5aa0f0'], accent: '#2f6cc0', plaza: '#e8eef5' },
  shore: { walls: ['#ffe1a6', '#ffd0dc', '#c8ecff', '#f8f1d8'], roofs: ['#ff6a8a', '#2fb5b0', '#3f8ee8', '#f2a63b'], accent: '#ff8a5c', plaza: '#e8dfc8' },
  city: { walls: ['#b4c2da', '#93a9cc', '#ddbe98', '#7d9bc8'], roofs: ['#3f4f6e', '#2f3f5e', '#55688a'], accent: '#ffd23f', plaza: '#aab4c2' },
  lumber: { walls: ['#e8d2a8', '#d4b88a', '#f2e2c2'], roofs: ['#b84a3a', '#8a5a3a', '#2f7d5a'], accent: '#c9473b', plaza: '#d8c8a8' },
  creek: { walls: ['#e6dcc8', '#f0e6d0', '#d8e8d8'], roofs: ['#4a9b6a', '#b85a3a', '#3a7a9b'], accent: '#f2a63b', plaza: '#dcd4bc' },
  grid: { walls: ['#d8e2f0', '#f0e6d0', '#f2d0c8'], roofs: ['#e8544a', '#2f7de0', '#f2a63b'], accent: '#e8544a', plaza: '#c8c2b4' },
  scoop: { walls: ['#e2e8f0', '#cfd8e6', '#f0ece0'], roofs: ['#2f4f8e', '#3a6bc4'], accent: '#ff8a3d', plaza: '#cfd6e0' },
  signal: { walls: ['#e8dcc0', '#d4c8a8', '#f0e8d4'], roofs: ['#7a8a9b', '#5a6a7e'], accent: '#4ee6ff', plaza: '#d8c9a8' },
  raceway: { walls: ['#fff2e0', '#ffe0d0', '#f4f4f4'], roofs: ['#e8544a', '#f2a63b', '#2f7de0'], accent: '#e8544a', plaza: '#c4c8cc' },
  shafts: { walls: ['#c8a884', '#b89878', '#e0c8a8'], roofs: ['#6a5a4a', '#8a6a4a'], accent: '#ffd23f', plaza: '#d8bc94' },
  cove: { walls: ['#c8d4d8', '#b8c8c0', '#d8e0d8'], roofs: ['#1f8a8a', '#2fb5b0', '#3a6b8a'], accent: '#ffd23f', plaza: '#b8c4c8' },
  springs: { walls: ['#f0e0d0', '#ffe8d0', '#e8ecd8'], roofs: ['#4a9b6a', '#e8945a'], accent: '#2fb5b0', plaza: '#e0d4b8' }
};
const ROAD_LINKS = [
  ['frostfall', 'log_landing'], ['log_landing', 'sleepy_shore'], ['sleepy_shore', 'tilted_heights'],
  ['tilted_heights', 'daily_scoop'], ['daily_scoop', 'signal_station'], ['signal_station', 'chonker_raceway'],
  ['chonker_raceway', 'shifty_shafts'], ['shifty_shafts', 'tilted_heights'], ['tilted_heights', 'greasy_grid'],
  ['greasy_grid', 'cuddle_creek'], ['cuddle_creek', 'frostfall'], ['greasy_grid', 'command_cove'],
  ['command_cove', 'sunny_springs'], ['sunny_springs', 'shifty_shafts']
];

function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// ---------- Instanced batch builder ----------
function buildInstanced(scene, items, geometry, material, dynamic = false) {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  for (let i = 0; i < items.length; i++) {
    mesh.setMatrixAt(i, items[i].m);
    const c = items[i].c;
    if (c !== undefined) { _col.set(c); mesh.setColorAt(i, _col); }
  }
  mesh.instanceMatrix.setUsage(dynamic ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage);
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  if (!dynamic) mesh.matrixAutoUpdate = false;
  scene.add(mesh);
  return mesh;
}

// ---------- Procedural textures for richer surfaces ----------
function makeCanvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
function makeGrassDetail() {
  const rng = mulberry32(777);
  return makeCanvasTexture(256, (ctx, S) => {
    ctx.fillStyle = '#f2f2f2'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const x = rng() * S, y = rng() * S, r = 10 + rng() * 30;
      ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.32)' : 'rgba(105,105,105,0.24)';
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, rng() * 3, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 3600; i++) {
      const x = rng() * S, y = rng() * S, len = 3 + rng() * 7;
      ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(92,108,80,0.42)';
      ctx.lineWidth = 0.8 + rng() * 0.9;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 4, y - len); ctx.stroke();
    }
  });
}
function makeWaterTexture() {
  const rng = mulberry32(4242);
  return makeCanvasTexture(256, (ctx, S) => {
    ctx.fillStyle = '#2482d6'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) {
      const x = rng() * S, y = rng() * S, w = 20 + rng() * 70;
      ctx.fillStyle = rng() < 0.5 ? 'rgba(22,102,182,0.5)' : 'rgba(50,140,226,0.55)';
      ctx.beginPath(); ctx.ellipse(x, y, w, 4 + rng() * 8, 0, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 70; i++) {
      const x = rng() * S, y = rng() * S, w = 12 + rng() * 36;
      ctx.strokeStyle = rng() < 0.45 ? 'rgba(140,212,250,0.36)' : 'rgba(92,176,238,0.34)';
      ctx.lineWidth = 1 + rng() * 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w * 0.5, y - 4 - rng() * 4, x + w, y); ctx.stroke();
    }
  });
}

function shiftGrassTone(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 20), g = Math.min(255, ((n >> 8) & 255) + 24), b = Math.min(255, (n & 255) + 12);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export function createWorld3D(scene) {
  const rng = mulberry32(20261229);
  const root = new THREE.Group();
  root.name = 'island';
  scene.add(root);

  // ---------- Sky dome, sun and lights ----------
  scene.background = new THREE.Color('#4fa8f0');
  const sunDir = new THREE.Vector3(0.5, 0.66, -0.4).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      topColor: { value: new THREE.Color('#0f52c8') },
      midColor: { value: new THREE.Color('#3b95f2') },
      horizonColor: { value: new THREE.Color('#a6d6ff') },
      sunDir: { value: sunDir },
      sunColor: { value: new THREE.Color('#fff3c8') }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; uniform vec3 sunDir; uniform vec3 sunColor; varying vec3 vDir;',
      'void main(){',
      '  vec3 d = normalize(vDir);',
      '  float h = d.y;',
      '  vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));',
      '  col = mix(col, topColor, smoothstep(0.2, 0.9, h));',
      '  float sd = max(dot(d, normalize(sunDir)), 0.0);',
      '  col += sunColor * pow(sd, 18.0) * 0.32;',
      '  col += sunColor * pow(sd, 180.0) * 1.5;',
      '  col += sunColor * pow(sd, 1200.0) * 9.0;',
      '  col = mix(col, vec3(0.86, 0.94, 1.0), smoothstep(0.03, -0.1, h));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3300, 24, 16), skyMat);
  sky.renderOrder = -10;
  scene.add(sky);
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(70, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.2, 3.6), fog: false }));
  sunMesh.position.copy(sunDir).multiplyScalar(2900);
  scene.add(sunMesh);

  const hemi = new THREE.HemisphereLight(0xe4f3ff, 0x7c9b62, 0.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3d9, 2.45);
  sun.position.set(420, 640, -300);
  sun.target.position.set(0, 0, 0);
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x9fd2ff, 0.32);
  fill.position.set(-320, 220, 380);
  scene.add(fill);

  // ---------- Water & terrain ----------
  const waterTex = makeWaterTexture();
  waterTex.wrapS = THREE.RepeatWrapping; waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(84, 84);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: waterTex, roughness: 0.3, metalness: 0.06 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), waterMat);
  water.rotation.x = -Math.PI / 2; water.position.y = -0.42;
  scene.add(water);
  const shallowsMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.18, transparent: true, opacity: 0.78 });
  const foamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false });
  // Coastline: an irregular silhouette of bays and points, so the island is not a perfect disc.
  const coastR = (a) => coastAtAngle(a);

  // A radial mesh that follows the coastline from t0 to t1 of its radius.
  function radialShell(t0, t1, rings, segs, y, colorFn) {
    const pos = [], col = [], idx = [], uv = [];
    const tmp = new THREE.Color();
    const U = ISLAND_RADIUS * 2;
    for (let ri = 0; ri <= rings; ri++) {
      const t = t0 + (t1 - t0) * (ri / rings);
      for (let si = 0; si < segs; si++) {
        const a = (si / segs) * TAU;
        const R = coastR(a) * t;
        const x = Math.cos(a) * R, z = Math.sin(a) * R;
        pos.push(x, y, z);
        uv.push(x / U + 0.5, z / U + 0.5);
        const c = colorFn(x, z, t, a);
        tmp.set(c); col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let ri = 0; ri < rings; ri++) for (let si = 0; si < segs; si++) {
      const a0 = ri * segs + si, a1 = ri * segs + (si + 1) % segs;
      const b0 = a0 + segs, b1 = a1 + segs;
      idx.push(a0, b1, b0, a0, a1, b1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  const landColor = (x, z, t) => {
    const noise = (Math.sin(x * 0.013 + 1.3) * Math.cos(z * 0.017 - 0.4) + 1) * 0.5;
    let col = mixHex('#3a9b3c', '#62c454', noise * 0.85);
    let best = null, bestD = Infinity;
    for (const p of POIS3) {
      const d = Math.hypot(x - p.x, z - p.z);
      const score = d - p.radius * 0.9;
      if (score < bestD) { bestD = score; best = p; }
    }
    if (best) {
      const d = Math.hypot(x - best.x, z - best.z);
      const tt = clamp(1 - (d - best.radius * 0.85) / (best.radius * 0.75), 0, 1) * 0.82;
      if (tt > 0) col = mixHex(col, BIOME_COLOR[best.biome] || BIOME_COLOR.grass, tt);
    }
    // Wet sand at the water line, dry sand above it.
    const beach = clamp((t - 0.93) / 0.07, 0, 1);
    if (beach > 0) col = mixHex(col, t > 0.985 ? '#c2a978' : '#f2dfa8', Math.min(1, beach * 1.15));
    return col;
  };

  const terrainGeo = radialShell(0.012, 1, 34, 152, 0, landColor);
  const grassDetail = makeGrassDetail();
  grassDetail.wrapS = THREE.RepeatWrapping; grassDetail.wrapT = THREE.RepeatWrapping; grassDetail.repeat.set(420, 420);
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grassDetail, roughness: 0.9, metalness: 0.0 });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.position.y = 0;
  terrain.receiveShadow = true;
  root.add(terrain);

  // Shallows: a wide shelf that follows the same coastline and darkens as it gets deeper.
  const shallowGeo = radialShell(0.995, 1.14, 6, 152, -0.36, (x, z, t) => (
    mixHex('#9ef1ff', '#2fa8d8', clamp((t - 0.995) / 0.14, 0, 1))
  ));
  const shallows = new THREE.Mesh(shallowGeo, shallowsMat);
  scene.add(shallows);
  const foamGeo = radialShell(0.982, 1.006, 2, 152, -0.29, (x, z, t) => (t < 0.99 ? '#ffffff' : '#cdf4ff'));
  const foam = new THREE.Mesh(foamGeo, foamMat);
  scene.add(foam);

  // ---------- Batch item stores ----------
  const boxItems = [], coneItems = [], cylItems = [], cloudItems = [];
  const trunkItems = [], pineItems = [], roundItems = [], rockItems = [], barrelItems = [];
  const grassItems = [], flowerItems = [], glowItems = [], plazaItems = [];
  const buildings = [];
  const chestSpots = [], floorSpots = [];
  const roadSegments = [];
  const trees = [];
  const harvestables = [];

  const addBox = (x, y, z, sx, sy, sz, color, ry = 0) => boxItems.push({ m: mat4(x, y, z, sx, sy, sz, ry), c: color });
  const addCone = (x, y, z, sx, sy, sz, color, ry = Math.PI / 4) => coneItems.push({ m: mat4(x, y, z, sx, sy, sz, ry), c: color });
  const addCyl = (x, y, z, sx, sy, sz, color) => cylItems.push({ m: mat4(x, y, z, sx, sy, sz), c: color });

  function aabbHitsBuilding(x, z, pad) {
    for (const b of buildings) {
      if (Math.abs(x - b.x) < b.hx + pad && Math.abs(z - b.z) < b.hz + pad) return true;
    }
    return false;
  }
  function nearRoad(x, z, pad) {
    for (const r of roadSegments) if (distToSeg(x, z, r.ax, r.az, r.bx, r.bz) < pad) return true;
    return false;
  }
  function offerSpot(list, x, z, gap = 3.2) {
    if (Math.hypot(x, z) > PLAY_RADIUS - 40) return false;
    if (aabbHitsBuilding(x, z, 1.8)) return false;
    for (const p of list) if (Math.hypot(p.x - x, p.z - z) < gap) return false;
    return true;
  }

  // ---------- Roads (trimmed to town plazas) ----------
  const poiMap = Object.fromEntries(POIS3.map((p) => [p.id, p]));
  for (const [aId, bId] of ROAD_LINKS) {
    const A = poiMap[aId], B = poiMap[bId];
    if (!A || !B) continue;
    const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const trimA = A.radius * 0.4, trimB = B.radius * 0.4;
    const ax = A.x + ux * trimA, az = A.z + uz * trimA;
    const bx = B.x - ux * trimB, bz = B.z - uz * trimB;
    const segLen = Math.hypot(bx - ax, bz - az);
    if (segLen < 4) continue;
    roadSegments.push({ ax, az, bx, bz });
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const ry = Math.atan2(bx - ax, bz - az);
    addBox(mx, 0.035, mz, 3.6, 0.05, segLen, '#7d8794', ry);
    addBox(mx, 0.045, mz, 0.4, 0.04, segLen, '#5f6874', ry);
    addBox(mx + uz * 2.15, 0.07, mz - ux * 2.15, 0.62, 0.11, segLen, '#d6dde6', ry);
    addBox(mx - uz * 2.15, 0.07, mz + ux * 2.15, 0.62, 0.11, segLen, '#d6dde6', ry);
    const dashes = Math.floor(segLen / 9);
    for (let i = 0; i < dashes; i++) {
      const t = (i + 0.5) / dashes;
      addBox(lerp(ax, bx, t), 0.065, lerp(az, bz, t), 0.3, 0.03, 2.4, '#ffe08a', ry);
    }
  }

  // ---------- Town plazas & buildings ----------
  const SLOTS = [[-0.54, -0.4], [0.54, -0.4], [-0.54, 0.4], [0.54, 0.4], [0.0, -0.66], [0.0, 0.66], [-0.72, 0.0], [0.72, 0.0]];
  for (const poi of POIS3) {
    const look = LOOK[poi.layout] || LOOK.creek;
    // plaza (paved with a tile texture)
    plazaItems.push({ m: mat4(poi.x, 0.045, poi.z, poi.radius * 0.42, 0.07, poi.radius * 0.42), c: look.plaza });
    plazaItems.push({ m: mat4(poi.x, 0.09, poi.z, poi.radius * 0.24, 0.05, poi.radius * 0.24), c: shade(look.plaza, -22) });
    // small landmark in the middle
    const landH = poi.layout === 'city' ? 5.5 : poi.layout === 'scoop' ? 7.5 : 3.0;
    addBox(poi.x, landH / 2 + 0.1, poi.z, 1.5, landH, 1.5, look.accent);
    addBox(poi.x, landH + 0.35, poi.z, 2.1, 0.4, 2.1, shade(look.accent, -35));
    if (poi.layout === 'scoop') addBox(poi.x, 11.5, poi.z, 0.18, 4.0, 0.18, '#dfe7f2');
    if (poi.layout === 'signal') addCyl(poi.x, 5.2, poi.z, 0.16, 5.0, 0.16, '#dfe7f2');
    glowItems.push({ m: mat4(poi.x, landH + 0.75, poi.z, 0.42, 0.42, 0.42), c: look.accent });
    // street lamps around the plaza (glowing bulbs feed the bloom pass)
    for (let li = 0; li < 8; li++) {
      const la = (li / 8) * TAU + 0.35, lr = poi.radius * 0.45;
      const lx = poi.x + Math.cos(la) * lr, lz = poi.z + Math.sin(la) * lr;
      addCyl(lx, 2.3, lz, 0.09, 4.6, 0.09, '#2c3850');
      addBox(lx - Math.cos(la) * 0.3, 4.62, lz - Math.sin(la) * 0.3, 0.68, 0.1, 0.2, '#2c3850', -la);
      glowItems.push({ m: mat4(lx - Math.cos(la) * 0.56, 4.42, lz - Math.sin(la) * 0.56, 0.3, 0.26, 0.3), c: '#ffe2a0' });
    }
    // planters and benches around the plaza
    for (let pi = 0; pi < 6; pi++) {
      const pa = (pi / 6) * TAU + 0.9, pr2 = poi.radius * 0.31;
      const px2 = poi.x + Math.cos(pa) * pr2, pz2 = poi.z + Math.sin(pa) * pr2;
      addCyl(px2, 0.38, pz2, 0.55, 0.62, 0.55, '#b9b2a4');
      roundItems.push({ m: mat4(px2, 0.98, pz2, 0.62, 0.5, 0.62, rng() * 3), c: poi.biome === 'desert' ? '#8fae4a' : (rng() < 0.3 ? '#ff8ab5' : '#4fbf55') });
    }
    for (let bi = 0; bi < 4; bi++) {
      const ba = (bi / 4) * TAU + 0.25, br = poi.radius * 0.37;
      const bx2 = poi.x + Math.cos(ba) * br, bz2 = poi.z + Math.sin(ba) * br;
      addBox(bx2, 0.32, bz2, 0.5, 0.14, 1.7, '#c98f5b', -ba);
      addBox(bx2, 0.62, bz2, 0.5, 0.55, 0.14, '#c98f5b', -ba);
    }
    // market umbrellas and tables in the seaside towns
    if (poi.layout === 'shore' || poi.layout === 'springs' || poi.layout === 'cove') {
      const umbCols = ['#ff6a8a', '#ffd23f', '#3fd8ff', '#ff9838', '#7be07a'];
      for (let ui = 0; ui < 5; ui++) {
        const ua = (ui / 5) * TAU + 0.6 + rng() * 0.3, ur = poi.radius * (0.33 + rng() * 0.08);
        const ux = poi.x + Math.cos(ua) * ur, uz = poi.z + Math.sin(ua) * ur;
        addCyl(ux, 1.25, uz, 0.055, 2.5, 0.055, '#efe8d8');
        addCone(ux, 2.55, uz, 1.65, 0.72, 1.65, umbCols[(ui + Math.floor(rng() * 2)) % umbCols.length]);
        addCyl(ux, 0.82, uz, 0.46, 0.1, 0.46, '#f4efe2');
      }
    }

    const count = poi.tier === 'hot' ? 7 : poi.tier === 'medium' ? 6 : 5;
    const order = SLOTS.map((s, i) => ({ s, i, k: rng() })).sort((a, b) => a.k - b.k).slice(0, count);
    for (const { s } of order) {
      const bx = poi.x + s[0] * poi.radius + (rng() - 0.5) * 5;
      const bz = poi.z + s[1] * poi.radius + (rng() - 0.5) * 5;
      let w = 6 + rng() * 4, d = 5 + rng() * 2.6;
      if (rng() < 0.5) { const t = w; w = d; d = t; }
      if (poi.layout === 'city') { w = 6 + rng() * 2.4; d = 6 + rng() * 2.4; }
      if (Math.hypot(bx, bz) > PLAY_RADIUS - 30) continue;
      // no overlap with other buildings
      let ok = true;
      for (const b of buildings) if (Math.abs(bx - b.x) < (w / 2 + b.hx + 1.2) && Math.abs(bz - b.z) < (d / 2 + b.hz + 1.2)) { ok = false; break; }
      if (!ok) continue;
      let h;
      if (poi.layout === 'city') h = 9 + rng() * 8;
      else if (poi.layout === 'scoop') h = 5 + rng() * 2.5;
      else h = 4.2 + rng() * 2.8;
      const wall = look.walls[Math.floor(rng() * look.walls.length)];
      const roof = look.roofs[Math.floor(rng() * look.roofs.length)];
      const accent = look.accent;
      // body + base trim
      addBox(bx, h / 2, bz, w, h, d, wall);
      addBox(bx, 0.26, bz, w + 0.36, 0.52, d + 0.36, shade(wall, -34));
      // roof
      const flat = poi.layout === 'city' || h > 8.4;
      if (flat) {
        addBox(bx, h + 0.22, bz, w + 0.8, 0.44, d + 0.8, roof);
        addBox(bx + w * 0.12, h + 0.95, bz - d * 0.1, w * 0.34, 1.1, d * 0.34, shade(roof, 26));
        if (rng() < 0.5) addBox(bx - w * 0.22, h + 2.0, bz + d * 0.18, 0.14, 2.6, 0.14, '#dfe7f2');
        addBox(bx, h - 1.0, bz, w + 0.16, 0.34, d + 0.16, accent);
      } else {
        const roofH = 2.2 + rng() * 0.8;
        const sx = (w / 2 + 0.62) / 0.7071, sz = (d / 2 + 0.62) / 0.7071;
        addCone(bx, h + roofH / 2, bz, sx, roofH, sz, roof);
        if (poi.biome === 'snow') {
          const capH = roofH * 0.45;
          addCone(bx, h + roofH - capH / 2 + 0.05, bz, sx * 0.58, capH, sz * 0.58, '#f6fbff');
        }
        if (rng() < 0.45) addBox(bx + w * 0.24, h + roofH * 0.72, bz + d * 0.2, 0.6, 1.5, 0.6, shade(wall, -40));
      }
      // front direction toward plaza center
      let fx = poi.x - bx, fz = poi.z - bz;
      const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
      if (Math.abs(fx) >= Math.abs(fz)) {
        const sx = Math.sign(fx) || 1;
        const wallX = bx + sx * (w / 2 + 0.04);
        addBox(wallX, 1.12, bz, 0.14, 2.24, 1.1, '#4a3226');
        addBox(wallX + sx * 0.25, 2.5, bz, 0.6, 0.2, 1.9, accent);
        for (const s of [-1, 1]) addBox(wallX, 2.0, bz + s * Math.min(d * 0.3, 1.9), 0.1, 0.8, 0.85, '#a6ecff');
        // side windows
        for (const s of [-1, 1]) addBox(bx + s * w * 0.22, 2.1, bz - Math.sign(fz) * (d / 2 + 0.04), 0.85, 0.8, 0.1, '#a6ecff');
      } else {
        const sz = Math.sign(fz) || 1;
        const wallZ = bz + sz * (d / 2 + 0.04);
        addBox(bx, 1.12, wallZ, 1.1, 2.24, 0.14, '#4a3226');
        addBox(bx, 2.5, wallZ + sz * 0.25, 1.9, 0.2, 0.6, accent);
        for (const s of [-1, 1]) addBox(bx + s * Math.min(w * 0.3, 1.9), 2.0, wallZ, 0.85, 0.8, 0.1, '#a6ecff');
        for (const s of [-1, 1]) addBox(bx - Math.sign(fx) * (w / 2 + 0.04), 2.1, bz + s * d * 0.22, 0.1, 0.8, 0.85, '#a6ecff');
      }
      // upper floor windows on the front and back faces
      if (h > 6.8) {
        const floors = h > 11 ? 3 : 2;
        for (let f = 0; f < floors; f++) {
          const wy = 4.35 + f * 2.7;
          if (wy > h - 1.0) break;
          if (Math.abs(fx) >= Math.abs(fz)) {
            const sx = Math.sign(fx) || 1;
            for (const s of [-1, 1]) {
              const wz = Math.min(0.95, d * 0.26), wzPos = s * Math.min(d * 0.28, 1.8);
              addBox(bx + sx * (w / 2 + 0.04), wy, bz + wzPos, 0.1, 0.85, wz, '#a6ecff');
              addBox(bx - sx * (w / 2 + 0.04), wy, bz + wzPos, 0.1, 0.85, wz, '#a6ecff');
            }
          } else {
            const sz = Math.sign(fz) || 1;
            for (const s of [-1, 1]) {
              const wx = Math.min(0.95, w * 0.26), wxPos = s * Math.min(w * 0.28, 1.8);
              addBox(bx + wxPos, wy, bz + sz * (d / 2 + 0.04), wx, 0.85, 0.1, '#a6ecff');
              addBox(bx + wxPos, wy, bz - sz * (d / 2 + 0.04), wx, 0.85, 0.1, '#a6ecff');
            }
          }
        }
      }
      // balconies for tall city buildings
      if (poi.layout === 'city' && h > 9) {
        for (const s of [-1, 1]) {
          addBox(bx, 4.75, bz + s * (d / 2 + 0.55), w * 0.62, 0.2, 1.1, shade(wall, -18));
          addBox(bx, 5.5, bz + s * (d / 2 + 1.05), w * 0.62, 0.12, 0.1, accent);
          for (const cs of [-1, 1]) addBox(bx + cs * w * 0.3, 5.15, bz + s * (d / 2 + 1.05), 0.1, 0.75, 0.1, accent);
        }
      }
      // crates by the wall
      for (let c = 0; c < 2; c++) {
        if (rng() < 0.55) {
          const a = rng() * TAU, rad = Math.max(w, d) * 0.5 + 1.1 + rng() * 1.2;
          addBox(bx + Math.cos(a) * rad, 0.45, bz + Math.sin(a) * rad, 0.9, 0.9, 0.9, rng() < 0.5 ? '#c98f5b' : '#b07a4a', rng() * 0.6);
        }
      }
      buildings.push({ x: bx, z: bz, hx: w / 2, hz: d / 2, h, wall, roof, poi: poi.id });
    }
  }

  // ---------- Chest & floor loot spots ----------
  for (const poi of POIS3) {
    let placed = 0, tries = 0;
    while (placed < 4 && tries++ < 40) {
      const a = rng() * TAU, rad = poi.radius * (0.3 + rng() * 0.58);
      const x = poi.x + Math.cos(a) * rad, z = poi.z + Math.sin(a) * rad;
      if (offerSpot(chestSpots, x, z, 4.5)) { chestSpots.push({ x, z, poi: poi.id }); placed++; }
    }
    placed = 0; tries = 0;
    while (placed < 4 && tries++ < 40) {
      const a = rng() * TAU, rad = poi.radius * (0.35 + rng() * 0.62);
      const x = poi.x + Math.cos(a) * rad, z = poi.z + Math.sin(a) * rad;
      if (offerSpot(floorSpots, x, z, 4) && !chestSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 2.6)) { floorSpots.push({ x, z, poi: poi.id }); placed++; }
    }
  }
  let wildTries = 0;
  while (chestSpots.length < 58 && wildTries++ < 400) {
    const a = rng() * TAU, rad = 120 + rng() * (PLAY_RADIUS - 240);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (offerSpot(chestSpots, x, z, 5) && !nearRoad(x, z, 4)) chestSpots.push({ x, z, poi: null });
  }
  wildTries = 0;
  while (floorSpots.length < 58 && wildTries++ < 400) {
    const a = rng() * TAU, rad = 120 + rng() * (PLAY_RADIUS - 240);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (offerSpot(floorSpots, x, z, 4) && !nearRoad(x, z, 4) && !chestSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 3)) floorSpots.push({ x, z, poi: null });
  }

  // ---------- Trees (harvestable wood) & scenery bushes ----------
  const scatter = [];
  function scatterFree(x, z, pad) {
    for (const s of scatter) if (Math.hypot(s.x - x, s.z - z) < pad + s.pad) return false;
    return true;
  }
  let treeTries = 0;
  while (trees.length < 280 && treeTries++ < 6500) {
    const a = rng() * TAU, rad = Math.sqrt(rng()) * (coastAtAngle(a) - 55);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (aabbHitsBuilding(x, z, 2.6) || nearRoad(x, z, 4.2)) continue;
    if (chestSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 3.4) || floorSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 3.2)) continue;
    let inPlaza = false;
    for (const p of POIS3) if (Math.hypot(x - p.x, z - p.z) < p.radius * 0.48 + 2) { inPlaza = true; break; }
    if (inPlaza || !scatterFree(x, z, 2.2)) continue;

    const biome = biomeAt(x, z);
    const roll = rng();
    if (biome === 'desert' && roll < 0.42) {
      // cactus: only the trunk mesh, tall and green
      const hgt = 2.0 + rng() * 1.1;
      const color = rng() < 0.5 ? '#3f9c58' : '#4fae66';
      const idx = trunkItems.length;
      trunkItems.push({ m: mat4(x, hgt / 2, z, 0.42, hgt, 0.42), c: color });
      const h = { kind: 'tree', matType: 'wood', name: 'Cactus', x, z, r: 0.5, hitsLeft: 3, amount: 10, alive: true, parts: [{ mesh: 'trunk', idx }] };
      harvestables.push(h); trees.push({ x, z, kind: 'cactus', h });
      scatter.push({ x, z, pad: 1.8 });
      continue;
    }
    const pine = biome === 'snow' ? roll < 0.82 : roll < 0.42;
    const trunkH = 1.4 + rng() * 0.8;
    const trunkCol = rng() < 0.5 ? '#8a5a3a' : '#7a4f30';
    const parts = [];
    let ti = trunkItems.length;
    trunkItems.push({ m: mat4(x, trunkH / 2, z, 0.25, trunkH, 0.25), c: trunkCol });
    parts.push({ mesh: 'trunk', idx: ti });
    if (pine) {
      const rad = 1.1 + rng() * 0.45, ch = 2.7 + rng() * 1.1;
      const col = biome === 'snow' ? (rng() < 0.5 ? '#3d8f7c' : '#4a9c8a') : ['#2f8f4a', '#3fa34d', '#2f7f56'][Math.floor(rng() * 3)];
      const pi = pineItems.length;
      pineItems.push({ m: mat4(x, trunkH + ch / 2 - 0.25, z, rad, ch, rad), c: col });
      parts.push({ mesh: 'pine', idx: pi });
    } else {
      const rad = 1.15 + rng() * 0.5;
      const cols = biome === 'desert' ? ['#8fae4a', '#a8b85a', '#6f9c4a'] : ['#3fa34d', '#4fb85a', '#5fae4a', '#2f8f4a', '#e29a3b'];
      const col = cols[Math.floor(rng() * cols.length)];
      const ri = roundItems.length;
      roundItems.push({ m: mat4(x, trunkH + rad * 0.52, z, rad, rad * 0.86, rad), c: col });
      parts.push({ mesh: 'round', idx: ri });
    }
    // extra canopy puff for bigger trees
    if (!pine && rng() < 0.5) {
      const rad = 0.8 + rng() * 0.3, ri = roundItems.length;
      roundItems.push({ m: mat4(x + (rng() - 0.5) * 1.2, trunkH + 1.5 + rng() * 0.5, z + (rng() - 0.5) * 1.2, rad, rad * 0.85, rad), c: '#4fb85a' });
      parts.push({ mesh: 'round', idx: ri });
    }
    const h = { kind: 'tree', matType: 'wood', name: 'Tree', x, z, r: 0.55, hitsLeft: 3, amount: 11, alive: true, parts };
    harvestables.push(h); trees.push({ x, z, kind: pine ? 'pine' : 'round', h });
    scatter.push({ x, z, pad: 2.0 });
  }

  // bushes (small round puffs, not harvestable)
  let bushPlaced = 0, bushTries = 0;
  while (bushPlaced < 260 && bushTries++ < 3000) {
    const a = rng() * TAU, rad = Math.sqrt(rng()) * (coastAtAngle(a) - 70);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (aabbHitsBuilding(x, z, 1.4) || nearRoad(x, z, 3.2) || !scatterFree(x, z, 1.4)) continue;
    if (chestSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 2) || floorSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 2)) continue;
    const s = 0.4 + rng() * 0.35;
    const col = rng() < 0.14 ? (rng() < 0.5 ? '#ff8ab5' : '#ffd23f') : (biomeAt(x, z) === 'desert' ? '#8fae4a' : '#4fbf55');
    roundItems.push({ m: mat4(x, s * 0.55, z, s, s * 0.7, s, rng() * 3), c: col });
    scatter.push({ x, z, pad: 1.1 });
    bushPlaced++;
  }

  // ---------- Rocks (harvestable brick) ----------
  let rockCount = 0, rockTries = 0;
  while (rockCount < 76 && rockTries++ < 2400) {
    const a = rng() * TAU, rad = 80 + Math.sqrt(rng()) * (coastAtAngle(a) - 170);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (aabbHitsBuilding(x, z, 2.2) || nearRoad(x, z, 3.6) || !scatterFree(x, z, 1.6)) continue;
    if (chestSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 2.6) || floorSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 2.6)) continue;
    const s = 0.65 + rng() * 0.65;
    const col = ['#9aa3ad', '#7f8a96', '#b0b7bf', '#8b949f'][Math.floor(rng() * 4)];
    const idx = rockItems.length;
    rockItems.push({ m: mat4(x, s * 0.38, z, s * 1.25, s * 0.8, s * 1.05, rng() * 3), c: col });
    const h = { kind: 'rock', matType: 'brick', name: 'Rock', x, z, r: s * 0.95, hitsLeft: 3, amount: 9, alive: true, parts: [{ mesh: 'rock', idx }] };
    harvestables.push(h); scatter.push({ x, z, pad: s * 1.1 });
    rockCount++;
  }

  // ---------- Metal barrels (harvestable metal) ----------
  let barrelCount = 0, barrelTries = 0;
  while (barrelCount < 40 && barrelTries++ < 900) {
    const poi = POIS3[Math.floor(rng() * POIS3.length)];
    const a = rng() * TAU, rad = poi.radius * (0.3 + rng() * 0.32);
    const x = poi.x + Math.cos(a) * rad, z = poi.z + Math.sin(a) * rad;
    if (aabbHitsBuilding(x, z, 1.2) || !scatterFree(x, z, 1.1)) continue;
    if (chestSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 2) || floorSpots.some((c) => Math.hypot(c.x - x, c.z - z) < 2)) continue;
    const col = ['#d24a3a', '#3a7bd2', '#e8a33a', '#6a7a8a'][Math.floor(rng() * 4)];
    const idx = barrelItems.length;
    barrelItems.push({ m: mat4(x, 0.48, z, 0.38, 0.96, 0.38), c: col });
    const h = { kind: 'barrel', matType: 'metal', name: 'Barrel', x, z, r: 0.55, hitsLeft: 3, amount: 8, alive: true, parts: [{ mesh: 'barrel', idx }] };
    harvestables.push(h); scatter.push({ x, z, pad: 1.2 });
    barrelCount++;
  }

  // ---------- Extra ground cover: grass tufts, flowers, boats ----------
  // Grass grows in patches (several tufts around each patch centre) so the ground reads lush up close.
  for (let i = 0; i < 6200; i++) {
    const a = rng() * TAU, cR = coastAtAngle(a), rad = Math.sqrt(rng()) * (cR - 40);
    const cxg = Math.cos(a) * rad, czg = Math.sin(a) * rad;
    if (rad > cR - 58) continue;
    if (aabbHitsBuilding(cxg, czg, 0.4) || nearRoad(cxg, czg, 2.3)) continue;
    let inPlaza = false;
    for (const p of POIS3) if (Math.hypot(cxg - p.x, czg - p.z) < p.radius * 0.44 + 1.5) { inPlaza = true; break; }
    if (inPlaza) continue;
    const biome = biomeAt(cxg, czg);
    const clusterCol = biome === 'desert' ? (rng() < 0.5 ? '#c9b66a' : '#9db356') : biome === 'snow' ? '#d7ecf7' : ['#3aa84c', '#52c25c', '#6fd266', '#2b9747'][Math.floor(rng() * 4)];
    const n = 3 + Math.floor(rng() * 4);
    for (let k = 0; k < n; k++) {
      const x = cxg + (rng() - 0.5) * 2.6, z = czg + (rng() - 0.5) * 2.6;
      if (Math.hypot(x, z) > coastAtAngle(a) - 56) continue;
      if (aabbHitsBuilding(x, z, 0.3)) continue;
      const h = biome === 'desert' ? 0.34 + rng() * 0.4 : 0.44 + rng() * 0.62;
      const w = 0.14 + rng() * 0.16;
      grassItems.push({ m: mat4(x, h / 2, z, w, h, w, rng() * TAU), c: rng() < 0.25 ? shiftGrassTone(clusterCol) : clusterCol });
      if (k === 0 && biome !== 'desert' && biome !== 'snow' && rng() < 0.3) {
        const fcol = ['#ff7eb6', '#ffd23f', '#ffffff', '#c58bff', '#ff9a5c'][Math.floor(rng() * 5)];
        const fs = 0.12 + rng() * 0.08;
        flowerItems.push({ m: mat4(x + (rng() - 0.5) * 0.3, 0.3 + rng() * 0.2, z + (rng() - 0.5) * 0.3, fs, fs, fs), c: fcol });
      }
    }
  }
  // Coastal boulders on the water line, so the shore has a hard edge.
  for (let b = 0; b < 120; b++) {
    const a = rng() * TAU, R = coastAtAngle(a) * (0.946 + rng() * 0.045);
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    const s = 1.2 + rng() * 2.8;
    addBox(x, s * 0.26, z, s * 1.4, s * 0.72, s, rng() * 3, ['#9aa3ad', '#7f8a96', '#b0b7bf', '#8b949f'][Math.floor(rng() * 4)]);
  }
  // A few rocky islets in the water for the horizon line.
  for (let i = 0; i < 6; i++) {
    const a = rng() * TAU, R = coastAtAngle(a) + 170 + rng() * 320;
    const x = Math.cos(a) * R, z = Math.sin(a) * R, s = 14 + rng() * 26;
    addCone(x, s * 0.32, z, s, s * 0.7, s, i % 2 ? '#6f8a6a' : '#8b949f', rng() * 3);
  }

  // boats floating in the shallows
  const boatCols = ['#f2f5f8', '#e2513f', '#2f7bd8', '#f4b733'];
  for (let b = 0; b < 12; b++) {
    const a = (b / 12) * TAU + rng() * 0.35, rad = coastAtAngle(a) + 58 + rng() * 95;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad, ry = a + Math.PI / 2 + (rng() - 0.5) * 0.5;
    addBox(x, 0.12, z, 1.5, 0.5, 3.4, boatCols[b % boatCols.length], ry);
    addBox(x, 0.42, z, 1.1, 0.16, 2.6, '#d9b382', ry);
    addBox(x, 1.35, z, 0.5, 1.7, 0.42, '#f6f3ea', ry);
    addBox(x, 2.3, z, 0.08, 0.5, 0.08, '#a06a3c', ry);
  }

  // ---------- Clouds & hot air balloons ----------
  for (let c = 0; c < 32; c++) {
    const a = rng() * TAU, rad = 240 + rng() * 1150, y = 72 + rng() * 56;
    const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad;
    const puffs = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < puffs; i++) {
      const s = 7 + rng() * 8;
      cloudItems.push({ m: mat4(cx + (rng() - 0.5) * 26, y + (rng() - 0.5) * 5, cz + (rng() - 0.5) * 14, s * 1.25, s * 0.8, s), c: '#ffffff' });
    }
  }
  const balloonCols = ['#ff5f7e', '#ffd23f', '#39c8ff', '#ff8a3a'];
  for (let b = 0; b < 4; b++) {
    const a = rng() * TAU, rad = 260 + rng() * 560, bx = Math.cos(a) * rad, bz = Math.sin(a) * rad, by = 150 + rng() * 45;
    const col = balloonCols[b % balloonCols.length];
    cloudItems.push({ m: mat4(bx, by, bz, 6.5, 7.6, 6.5), c: col });
    cloudItems.push({ m: mat4(bx, by - 8.2, bz, 1.5, 1.3, 1.5), c: '#7a4a2c' });
    cloudItems.push({ m: mat4(bx, by - 3.7, bz, 4.4, 1.3, 4.4), c: shade(col, 34) });
  }
  const cloudGroup = new THREE.Group();
  const cloudMesh = buildInstanced(cloudGroup, cloudItems, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, fog: false, transparent: true, opacity: 0.94, emissive: '#dbe6f5', emissiveIntensity: 0.42 }));
  if (cloudMesh) cloudMesh.castShadow = false;
  scene.add(cloudGroup);

  // ---------- Distant mountain peaks ----------
  const peaks = [
    { x: -1120, z: -1090, r: 270, h: 190, snow: 0.46 }, { x: 1190, z: -980, r: 230, h: 150, snow: 0.36 },
    { x: 1130, z: 1080, r: 250, h: 165, snow: 0.16 }, { x: -1190, z: 840, r: 200, h: 118, snow: 0 }
  ];
  for (const pk of peaks) {
    const baseY = -8;
    const body = new THREE.Mesh(new THREE.ConeGeometry(pk.r, pk.h, 12), new THREE.MeshStandardMaterial({ color: '#6f8fb0', roughness: 0.95, metalness: 0 }));
    body.position.set(pk.x, baseY + pk.h / 2, pk.z);
    scene.add(body);
    if (pk.snow > 0) {
      const capH = pk.h * pk.snow, capR = pk.r * pk.snow;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(capR, capH, 12), new THREE.MeshStandardMaterial({ color: '#f4faff', roughness: 0.55, metalness: 0 }));
      cap.position.set(pk.x, baseY + pk.h - capH / 2 + 0.1, pk.z);
      scene.add(cap);
    }
  }

  // ---------- Build instanced static batches (PBR materials) ----------
  const pavingTex = makeCanvasTexture(128, (ctx, S) => {
    ctx.fillStyle = '#f4f1e8'; ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(140,130,112,0.42)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { const p = i * 32 + 1; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(140,130,112,0.24)'; ctx.lineWidth = 1.2;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const off = (r % 2) * 16; ctx.beginPath(); ctx.moveTo((c * 32 + off + 16) % S, r * 32); ctx.lineTo((c * 32 + off + 16) % S, r * 32 + 32); ctx.stroke(); }
    const rng2 = mulberry32(99);
    for (let i = 0; i < 300; i++) { ctx.fillStyle = rng2() < 0.5 ? 'rgba(255,255,255,0.4)' : 'rgba(110,102,90,0.25)'; ctx.fillRect(rng2() * S, rng2() * S, 1 + rng2() * 2, 1 + rng2() * 2); }
  });
  pavingTex.wrapS = THREE.RepeatWrapping; pavingTex.wrapT = THREE.RepeatWrapping; pavingTex.repeat.set(13, 13);
  const plazaMesh = buildInstanced(root, plazaItems, new THREE.CylinderGeometry(0.5, 0.5, 1, 48), new THREE.MeshStandardMaterial({ color: 0xffffff, map: pavingTex, roughness: 0.82, metalness: 0.02 }));
  if (plazaMesh) { plazaMesh.castShadow = false; plazaMesh.receiveShadow = true; }
  const matStatic = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.05 });
  const boxes = buildInstanced(root, boxItems, new THREE.BoxGeometry(1, 1, 1), matStatic());
  const cones = buildInstanced(root, coneItems, (() => { const g = new THREE.ConeGeometry(1, 1, 4); g.rotateY(Math.PI / 4); return g; })(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.06 }));
  const cyls = buildInstanced(root, cylItems, new THREE.CylinderGeometry(0.5, 0.5, 1, 20), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.1 }));
  if (boxes) { boxes.castShadow = true; boxes.receiveShadow = true; }
  if (cones) cones.castShadow = true;
  if (cyls) { cyls.castShadow = true; cyls.receiveShadow = true; }
  const grassMesh = buildInstanced(root, grassItems, new THREE.ConeGeometry(1, 1, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }));
  const flowerMesh = buildInstanced(root, flowerItems, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0, emissive: 0x333333, emissiveIntensity: 0.5 }));
  const glowMesh = buildInstanced(root, glowItems, new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffd27a', emissiveIntensity: 2.6, roughness: 0.4, metalness: 0 }));
  for (const m of [grassMesh, flowerMesh, glowMesh]) if (m) m.castShadow = false;

  // ---------- Build dynamic harvestable batches ----------
  const dynMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.03 });
  const inst = {
    boxes, cones, cyls, plazas: plazaMesh,
    trunk: buildInstanced(root, trunkItems, new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }), true),
    pine: buildInstanced(root, pineItems, new THREE.ConeGeometry(1, 1, 9), dynMat(), true),
    round: buildInstanced(root, roundItems, new THREE.IcosahedronGeometry(1, 1), dynMat(), true),
    rock: buildInstanced(root, rockItems, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 }), true),
    barrel: buildInstanced(root, barrelItems, new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.45 }), true),
    grass: grassMesh, flowers: flowerMesh, glow: glowMesh,
    clouds: cloudMesh
  };
  for (const k of ['trunk', 'pine', 'round', 'rock', 'barrel']) if (inst[k]) inst[k].castShadow = true;

  // ---------- World API ----------
  function depleteHarvestable(h) {
    if (!h.alive) return;
    h.alive = false;
    const dirty = new Set();
    for (const part of h.parts) {
      const mesh = inst[part.mesh];
      if (!mesh) continue;
      mesh.setMatrixAt(part.idx, ZERO_MATRIX);
      dirty.add(mesh);
    }
    for (const m of dirty) m.instanceMatrix.needsUpdate = true;
    if (h.kind === 'tree') { const t = trees.find((t) => t.h === h); if (t) t.hidden = true; }
  }

  function update(time, dt) {
    cloudGroup.rotation.y = time * 0.005;
    waterTex.offset.x = time * 0.006;
    waterTex.offset.y = -time * 0.011;
    foamMat.opacity = 0.44 + Math.sin(time * 0.9) * 0.14;
    foam.scale.setScalar(1 + Math.sin(time * 0.7) * 0.007);
    shallowsMat.opacity = 0.66 + Math.sin(time * 0.6 + 1.2) * 0.08;
  }

  return {
    root, buildings, harvestables, trees, inst, chestSpots, floorSpots, roadSegments,
    clouds: cloudGroup, terrain, water, sky, hemi, sun, fill, update, depleteHarvestable,
    peaks, glowMesh
  };
}

// Top-down stylized island map drawn on a 2D canvas (used for minimap and full map).
export function buildMapCanvas(world, size = 1024) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const k = size / (2 * MAP_RADIUS), ox = size / 2, oy = size / 2;
  const P = (x, z) => [ox + x * k, oy + z * k];
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#1c6fb8'); g.addColorStop(1, '#14589a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  // Island silhouette follows the real coastline.
  const coastPath = (scale) => {
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * TAU, R = coastAtAngle(a) * scale * k;
      const x = ox + Math.cos(a) * R, y = oy + Math.sin(a) * R;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  ctx.fillStyle = '#3aa7de'; coastPath(1.06); ctx.fill();
  ctx.fillStyle = '#f0dca4'; coastPath(1.0); ctx.fill();
  ctx.fillStyle = '#58bd4c'; coastPath(0.962); ctx.fill();
  // Biome blobs
  for (const p of POIS3) {
    ctx.save();
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = p.biome === 'snow' ? '#e6f2ff' : p.biome === 'desert' ? '#eccf8d' : '#68cc58';
    const [x, y] = P(p.x, p.z);
    ctx.beginPath(); ctx.arc(x, y, p.radius * 1.4 * k, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // Roads
  ctx.lineCap = 'round';
  const roadPx = (4.2 * k * 1.0) / 2 + 0.6;
  for (const r of world.roadSegments) {
    const a = P(r.ax, r.az), b = P(r.bx, r.bz);
    ctx.strokeStyle = '#68727f'; ctx.lineWidth = Math.max(5, roadPx * 2);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = Math.max(1.4, roadPx * 0.35); ctx.setLineDash([size / 64, size / 64]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
  }
  // Plazas
  for (const p of POIS3) {
    const [x, y] = P(p.x, p.z);
    ctx.fillStyle = 'rgba(215,210,190,0.85)'; ctx.beginPath(); ctx.arc(x, y, p.radius * 0.44 * k, 0, TAU); ctx.fill();
  }
  // Buildings
  for (const b of world.buildings) {
    const [x, y] = P(b.x - b.hx, b.z - b.hz);
    ctx.fillStyle = '#3d4a63'; ctx.fillRect(x, y, b.hx * 2 * k, b.hz * 2 * k);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = Math.max(1, size / 700); ctx.strokeRect(x, y, b.hx * 2 * k, b.hz * 2 * k);
  }
  // Trees
  for (const t of world.trees) {
    if (t.hidden) continue;
    const [x, y] = P(t.x, t.z);
    ctx.fillStyle = t.kind === 'cactus' ? '#2f8a55' : t.kind === 'pine' ? '#256f43' : '#2f8f43';
    ctx.beginPath(); ctx.arc(x, y, Math.max(1.6, size / 480), 0, TAU); ctx.fill();
  }
  // Town markers
  for (const p of POIS3) {
    const [x, y] = P(p.x, p.z);
    ctx.fillStyle = p.tier === 'hot' ? '#ff8a4a' : p.tier === 'medium' ? '#ffd23f' : '#cfeaff';
    ctx.beginPath(); ctx.arc(x, y, Math.max(3.4, size / 190), 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(8,20,44,0.85)'; ctx.lineWidth = Math.max(1.4, size / 560); ctx.stroke();
  }
  // Vignette edge
  ctx.strokeStyle = 'rgba(5,20,48,0.55)'; ctx.lineWidth = Math.max(4, size / 160); ctx.strokeRect(0, 0, size, size);
  return c;
}
