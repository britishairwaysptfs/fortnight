// FORTNIGHT Chapter 3 - 3D models built from simple shapes (characters, gliders, Battle Bus).
import * as THREE from '../vendor/three.module.min.js';

export const UBOX = new THREE.BoxGeometry(1, 1, 1);
export const UCYL = new THREE.CylinderGeometry(1, 1, 1, 10);
export const USPH = new THREE.SphereGeometry(1, 12, 8);
export const UCONE4 = (() => { const g = new THREE.ConeGeometry(1, 1, 4); g.rotateY(Math.PI / 4); return g; })();
export const DOME = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);

const matCache = new Map();
// Physically based material with a soft, toy-like finish. Used by every 3D model and prop.
export function lam(hex, transparent = false, opacity = 1, rough = 0.62, metal = 0.04) {
  const key = hex + '|' + (transparent ? opacity : '') + '|' + rough + '|' + metal;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: transparent ? 0.12 : rough, metalness: transparent ? 0.15 : metal });
    if (transparent) { m.transparent = true; m.opacity = opacity; m.depthWrite = false; }
    matCache.set(key, m);
  }
  return m;
}
export function lamGlow(hex, intensity = 1.5) {
  const key = 'glow|' + hex + '|' + intensity;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: intensity, roughness: 0.4, metalness: 0.05 });
    matCache.set(key, m);
  }
  return m;
}
export function lamMetal(hex) { return lam(hex, false, 1, 0.3, 0.75); }
export function allLamMaterials() { return Array.from(matCache.values()); }

function part(parent, mat, x, y, z, sx, sy, sz, geo = UBOX) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? lam(mat) : mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

// Builds a cute stylized hero (model faces local -Z). Returns animation handles.
export function buildCharacter(skin, { pickaxe = null } = {}) {
  const root = new THREE.Group();
  const s = skin;
  const dark = '#1f2940';
  const cloth = lam(s.primary, false, 1, 0.66, 0.02);
  const cloth2 = lam(s.secondary, false, 1, 0.74, 0.02);
  const accent = lam(s.accent, false, 1, 0.42, 0.12);
  const skinMat = lam(s.skinTone, false, 1, 0.52, 0.0);
  const hairMat = lam(s.hair, false, 1, 0.62, 0.04);

  // Legs (pivot at the hip): thigh, knee pad, shin, sneaker with light sole
  const mkLeg = (sx) => {
    const g = new THREE.Group();
    g.position.set(sx * 0.17, 0.78, 0);
    part(g, cloth2, 0, -0.2, 0, 0.25, 0.42, 0.28);
    part(g, accent, 0, -0.42, -0.145, 0.19, 0.11, 0.06);
    part(g, cloth2, 0, -0.55, 0, 0.22, 0.32, 0.25);
    part(g, accent, 0, -0.69, -0.045, 0.27, 0.19, 0.42);
    part(g, '#f4efe2', 0, -0.775, -0.045, 0.28, 0.05, 0.43);
    root.add(g); return g;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  // Torso: jacket, belt, emblem, collar, backpack with straps
  part(root, cloth, 0, 1.08, 0, 0.52, 0.58, 0.34);
  part(root, '#2b3350', 0, 0.85, 0, 0.58, 0.1, 0.38);
  part(root, '#ffd23f', 0, 0.85, -0.195, 0.13, 0.11, 0.04);
  part(root, accent, 0, 1.19, -0.18, 0.3, 0.24, 0.03);
  part(root, '#fff6dd', 0, 1.19, -0.197, 0.11, 0.11, 0.025);
  part(root, accent, -0.16, 1.21, -0.185, 0.055, 0.5, 0.03);
  part(root, accent, 0.16, 1.21, -0.185, 0.055, 0.5, 0.03);
  part(root, cloth2, 0, 1.41, 0.02, 0.44, 0.12, 0.3);
  part(root, cloth2, 0, 1.1, 0.27, 0.36, 0.42, 0.16);
  part(root, cloth2, 0, 1.3, 0.3, 0.19, 0.055, 0.095, USPH);
  part(root, accent, 0, 1.28, 0.395, 0.26, 0.06, 0.03);
  part(root, accent, 0, 1.0, 0.36, 0.15, 0.11, 0.04);
  part(root, accent, -0.175, 1.08, 0.3, 0.05, 0.2, 0.12);
  part(root, accent, 0.175, 1.08, 0.3, 0.05, 0.2, 0.12);
  part(root, cloth, -0.35, 1.35, 0, 0.115, 0.1, 0.13, USPH);
  part(root, cloth, 0.35, 1.35, 0, 0.115, 0.1, 0.13, USPH);
  if (s.cape) part(root, cloth2, 0, 1.12, 0.31, 0.6, 0.76, 0.05);

  // Rounded head with hair, eyes, brows and mouth
  const head = new THREE.Group(); root.add(head);
  part(head, skinMat, 0, 1.66, 0, 0.29, 0.28, 0.275, USPH);
  part(head, hairMat, 0, 1.8, 0.04, 0.3, 0.18, 0.29, USPH);
  part(head, hairMat, 0, 1.68, 0.17, 0.29, 0.22, 0.125, USPH);
  part(head, hairMat, 0, 1.86, -0.08, 0.28, 0.1, 0.2, USPH);
  for (const sx of [-1, 1]) {
    part(head, '#ffffff', sx * 0.105, 1.675, -0.252, 0.075, 0.09, 0.035, USPH);
    part(head, dark, sx * 0.098, 1.67, -0.28, 0.045, 0.058, 0.025, USPH);
    part(head, '#ffffff', sx * 0.082, 1.69, -0.302, 0.016, 0.018, 0.01, USPH);
    part(head, hairMat, sx * 0.105, 1.762, -0.248, 0.2, 0.05, 0.06);
  }
  part(head, '#8a4636', 0, 1.56, -0.258, 0.13, 0.04, 0.04);

  // Hats / accessories
  switch (s.hat) {
    case 'beanie':
      part(head, accent, 0, 1.9, 0.01, 0.32, 0.15, 0.3, USPH);
      part(head, cloth2, 0, 1.89, 0.01, 0.335, 0.15, 0.315, UCYL);
      part(head, accent, 0, 2.03, 0, 0.1, 0.09, 0.1, USPH);
      break;
    case 'hardhat':
      part(head, accent, 0, 1.91, 0, 0.33, 0.15, 0.31, USPH);
      part(head, accent, 0, 1.87, -0.05, 0.6, 0.07, 0.62);
      break;
    case 'icecrown': case 'crown':
      part(head, accent, 0, 1.94, 0, 0.25, 0.1, 0.24, UCYL);
      for (const sx of [-0.17, 0, 0.17]) part(head, '#ffe27a', sx, 2.05, 0, 0.08, 0.18, 0.08);
      break;
    case 'tricorn':
      part(head, cloth2, 0, 1.94, 0, 0.46, 0.1, 0.35, UCYL);
      part(head, accent, 0, 1.95, -0.2, 0.4, 0.08, 0.16);
      break;
    case 'helmet':
      part(head, cloth, 0, 1.83, 0.02, 0.31, 0.2, 0.32, USPH);
      part(head, accent, 0, 1.7, -0.265, 0.5, 0.11, 0.05);
      break;
    case 'visor':
      part(head, accent, 0, 1.69, -0.265, 0.52, 0.13, 0.07);
      break;
    case 'horns':
      part(head, '#ffe0b0', -0.21, 1.96, 0, 0.07, 0.2, 0.07).rotation.z = 0.35;
      part(head, '#ffe0b0', 0.21, 1.96, 0, 0.07, 0.2, 0.07).rotation.z = -0.35;
      break;
    case 'halo':
      part(head, accent, 0, 2.12, 0, 0.22, 0.04, 0.22, UCYL);
      break;
    default: break;
  }
  if (s.ears) { part(head, hairMat, -0.27, 1.88, -0.02, 0.07, 0.11, 0.045, USPH); part(head, hairMat, 0.27, 1.88, -0.02, 0.07, 0.11, 0.045, USPH); }

  // Arms (pivot at shoulder): sleeve, cuff, forearm, glove
  const mkArm = (sx) => {
    const g = new THREE.Group();
    g.position.set(sx * 0.4, 1.36, 0);
    part(g, cloth, 0, -0.19, 0, 0.18, 0.36, 0.21);
    part(g, accent, 0, -0.39, 0, 0.195, 0.08, 0.22);
    part(g, cloth2, 0, -0.5, 0, 0.15, 0.16, 0.17);
    part(g, accent, 0, -0.6, 0, 0.065, 0.06, 0.07, USPH);
    root.add(g); return g;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  armR.rotation.z = -0.1; armL.rotation.z = 0.1;

  // Gun (attached to root, held in front)
  const gun = new THREE.Group();
  gun.position.set(0.3, 1.22, -0.42);
  part(gun, '#2e3d59', 0, 0, -0.1, 0.11, 0.16, 0.56);
  part(gun, '#1c2740', 0, 0.02, -0.46, 0.035, 0.4, 0.035, UCYL).rotation.x = Math.PI / 2;
  part(gun, '#4a5c7d', 0, -0.05, 0.27, 0.09, 0.2, 0.26);
  part(gun, '#1c2740', 0, -0.15, 0.0, 0.07, 0.2, 0.12);
  part(gun, '#ffd23f', 0, 0.03, -0.68, 0.06, 0.06, 0.06);
  root.add(gun);

  // Pickaxe (attached to right arm so it swings)
  const pick = new THREE.Group();
  pick.position.set(0, -0.55, 0);
  if (pickaxe) {
    part(pick, pickaxe.primary, 0, -0.28, 0, 0.045, 0.78, 0.045, UCYL);
    part(pick, pickaxe.secondary, 0, -0.66, 0, 0.5, 0.11, 0.12);
    part(pick, pickaxe.accent, -0.27, -0.66, 0, 0.08, 0.18, 0.15);
    part(pick, pickaxe.accent, 0.27, -0.66, 0, 0.08, 0.18, 0.15);
  }
  pick.visible = false;
  armR.add(pick);

  return { group: root, armL, armR, legL, legR, head: null, gun, pick, pickaxe };
}

export function buildGliderMesh(item) {
  const g = new THREE.Group();
  const cp = lam(item.primary), cs = lam(item.secondary), ca = lam(item.accent);
  if (item.shape === 'board' || item.shape === 'ship') {
    part(g, cp, 0, 0.2, 0, 2.4, 0.16, 1.15);
    part(g, ca, 0, 0.3, 0, 2.42, 0.06, 0.32);
    part(g, cs, 0, 0.36, 0.25, 0.3, 0.28, 1.5);
    part(g, ca, 0, 0.32, -0.45, 1.6, 0.07, 0.1);
  } else {
    const canopy = part(g, cp, 0, 0.25, 0, 2.05, 0.78, 1.6, DOME);
    canopy.receiveShadow = false;
    part(g, cs, 0, 0.27, 0, 2.12, 0.09, 1.66, UCYL);
    part(g, ca, 0, 0.82, 0, 0.44, 0.1, 3.0);
    part(g, ca, 0, 0.33, 0, 4.0, 0.06, 0.42, UBOX).rotation.y = Math.PI / 4;
  }
  for (const sx of [-0.42, 0.42]) part(g, cs, sx, -0.62, 0, 0.04, 1.5, 0.04, UCYL);
  part(g, cs, 0, -1.36, 0, 0.06, 1.0, 0.06, UCYL).rotation.z = Math.PI / 2;
  return g;
}

export function buildBusMesh() {
  const g = new THREE.Group();
  // Balloon body with stripes
  part(g, lam('#2f7de0'), 0, 2.4, 0, 4.7, 4.2, 9.0, USPH);
  part(g, lam('#ffd23f'), 0, 2.4, 0, 4.82, 1.25, 9.05, USPH);
  part(g, lam('#ff5d8f'), 0, 4.4, 0, 4.6, 0.6, 8.9, USPH);
  // Gondola / cabin
  part(g, '#f4f7fb', 0, -2.7, 0, 2.2, 2.2, 4.8);
  part(g, '#1c4a9a', 0, -1.45, 0, 2.45, 0.4, 5.0);
  part(g, '#ffd23f', 0, -3.86, 0, 2.0, 0.22, 4.4);
  for (const sx of [-1.12, 1.12]) for (let i = 0; i < 3; i++) part(g, '#8fe6ff', sx, -2.55, -1.4 + i * 1.4, 0.07, 0.72, 0.9);
  part(g, '#8fe6ff', 0, -2.45, -2.42, 1.35, 0.72, 0.08);
  part(g, '#8fe6ff', 0, -2.45, 2.42, 1.35, 0.62, 0.08);
  // Ropes
  for (const sx of [-1.2, 1.2]) for (const sz of [-1.8, 1.8]) part(g, '#26344f', sx, -1.0, sz, 0.05, 1.4, 0.05, UCYL);
  // Propeller pods
  const props = [];
  for (const sx of [-3.0, 3.0]) {
    part(g, '#c9d6ea', sx, -1.2, 0.6, 0.5, 1.4, 0.5, UCYL).rotation.x = Math.PI / 2;
    const prop = new THREE.Group(); prop.position.set(sx, -1.2, 1.55);
    part(prop, '#1c2a44', 0, 0, 0, 0.16, 2.2, 0.08);
    part(prop, '#1c2a44', 0, 0, 0, 2.2, 0.16, 0.08);
    g.add(prop); props.push(prop);
  }
  // Tail fin
  part(g, '#ff5d8f', 0, 4.3, 7.3, 0.22, 2.6, 2.2);
  part(g, '#ffd23f', 0, 2.9, 7.8, 2.4, 0.3, 1.2);
  // Front emblem
  part(g, '#ffffff', 0, 2.4, -9.02, 1.6, 1.6, 0.1, USPH);
  g.userData.props = props;
  return g;
}
