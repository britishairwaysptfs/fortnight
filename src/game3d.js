// FORTNIGHT Chapter 3 - 3D third-person battle royale engine (Three.js, low-poly stylized look).
// One WebGL render pass, instanced island scenery, 32 bots, building, storm, loot, vehicles and gliders.
import * as THREE from '../vendor/three.module.min.js';
import {
  PLAYER_COUNT, BOT_NAMES, STORM, WEAPONS, WEAPON_DEFS, CONSUMABLES, CONSUMABLE_DEFS, ITEMS, AMMO,
  SKINS, SKIN_MAP, PICKAXE_MAP, GLIDER_MAP, DEFAULT_BINDS, PARTICLE_LIMITS,
  clamp, lerp, angleDiff, formatTime, keyLabel
} from './data.js';
import { ISLAND_RADIUS, PLAY_RADIUS, MAP_RADIUS, POIS3, coastRadiusAt, createWorld3D, buildMapCanvas } from './world3d.js';
import { getItemIcon, getPickaxeIcon, rarityOf } from './cosmetics.js';
import { levelInfo } from './profile.js';
import { UBOX, UCYL, USPH, UCONE4, lam, buildCharacter, buildGliderMesh, buildBusMesh } from './models3d.js';
import { EffectComposer } from '../vendor/post/EffectComposer.js';
import { RenderPass } from '../vendor/post/RenderPass.js';
import { UnrealBloomPass } from '../vendor/post/UnrealBloomPass.js';
import { OutputPass } from '../vendor/post/OutputPass.js';
import { ShaderPass } from '../vendor/post/ShaderPass.js';
import { FXAAShader } from '../vendor/shaders/FXAAShader.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const CELL = 3.7, WALL_H = 3.5, BUILD_COST = 10, PICK_STRUCT_DMG = 45;
// Fortnite-style build physics: one tile is one level high, ramps climb a full level, builds need ground support.
const H = WALL_H, STEP_UP = 0.55, GRAVITY = 19, JUMP_V = 6.9, MAX_BUILD_LEVEL = 6, BUILD_REACH = 13;
const CONE_H = 2.9;
// Fortnite-style body physics: momentum, crouch, slide, mantle, fall damage.
const FALL_SAFE = 4.2, FALL_DMG = 11, CROUCH_SPEED = 2.8, MANTLE_MAX = 2.45, MANTLE_TIME = 0.36;
// Walking feel: stick to slopes and low steps, coyote time after a ledge, buffered jump before landing.
const STEP_DOWN = 0.55, COYOTE_TIME = 0.12, JUMP_BUFFER = 0.12;
const RAMP_ANGLE = Math.atan2(WALL_H, CELL), RAMP_LEN = CELL * 1.04 / Math.cos(RAMP_ANGLE);
const MATERIAL_ORDER = ['wood', 'brick', 'metal'];
const MATERIALS = {
  wood: { name: 'Wood', hp: 130, color: '#b98552', dark: '#7a5230', light: '#e3b780' },
  brick: { name: 'Brick', hp: 200, color: '#b45f4b', dark: '#783c31', light: '#e6937d' },
  metal: { name: 'Metal', hp: 300, color: '#8fa3bd', dark: '#50637e', light: '#d3e3f5' }
};
const MAT_COLORS_3D = { wood: '#b57a45', brick: '#a85143', metal: '#7f95b3' };
const STORM_RADII = [820, 540, 340, 200, 110, 50];
const STORM_INITIAL = 1500;
const BOT_DAMAGE_FACTOR = 0.55;
const BOT_POOLS = {
  low: ['sidekick', 'rapid_smg', 'pump_scatter', 'trail_revolver', 'ranger_ar'],
  medium: ['ranger_ar', 'pump_scatter', 'rapid_smg', 'compact_smg', 'trail_revolver', 'patrol_burst', 'marksman', 'auto_scatter', 'sidekick'],
  hot: ['patrol_burst', 'hammer_ar', 'stinger_smg', 'auto_scatter', 'double_barrel', 'hand_cannon', 'bolt_sniper', 'marksman', 'semi_sniper', 'compact_smg'],
  explosive: ['rocket_launcher', 'grenade_launcher']
};
const CHEST_POOLS = {
  hot: ['patrol_burst', 'hammer_ar', 'stinger_smg', 'hand_cannon', 'bolt_sniper', 'marksman', 'semi_sniper', 'compact_smg', 'auto_scatter', 'double_barrel', 'rocket_launcher', 'grenade_launcher'],
  medium: ['ranger_ar', 'pump_scatter', 'rapid_smg', 'compact_smg', 'trail_revolver', 'patrol_burst', 'marksman', 'auto_scatter', 'sidekick', 'hand_cannon'],
  low: ['sidekick', 'rapid_smg', 'pump_scatter', 'trail_revolver', 'ranger_ar', 'compact_smg']
};

function esc(v) { return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const wallKey = (orient, gx, gz, lvl = 0) => `wall:${orient}:${gx}:${gz}:${lvl}`;
const cellKey = (kind, gx, gz, lvl = 0) => `${kind}:${gx}:${gz}:${lvl}`;
const rampDirs = (dir) => { const a = dir * Math.PI / 2; return { fx: -Math.sin(a), fz: -Math.cos(a) }; };
function shuffle(a) { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
function pointSegDist2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  const qx = ax + dx * t, qz = az + dz * t;
  return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}
function segAabb2D(x1, z1, x2, z2, minx, minz, maxx, maxz) {
  const dx = x2 - x1, dz = z2 - z1;
  let tmin = 0, tmax = 1;
  if (Math.abs(dx) < 1e-9) { if (x1 < minx || x1 > maxx) return null; }
  else { let a = (minx - x1) / dx, b = (maxx - x1) / dx; if (a > b) { const t = a; a = b; b = t; } tmin = Math.max(tmin, a); tmax = Math.min(tmax, b); if (tmin > tmax) return null; }
  if (Math.abs(dz) < 1e-9) { if (z1 < minz || z1 > maxz) return null; }
  else { let a = (minz - z1) / dz, b = (maxz - z1) / dz; if (a > b) { const t = a; a = b; b = t; } tmin = Math.max(tmin, a); tmax = Math.min(tmax, b); if (tmin > tmax) return null; }
  return tmin >= 0 && tmin <= 1 ? tmin : null;
}
function segSeg2D(ax, az, bx, bz, cx, cz, dx, dz) {
  const r1x = bx - ax, r1z = bz - az, r2x = dx - cx, r2z = dz - cz;
  const den = r1x * r2z - r1z * r2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * r2z - (cz - az) * r2x) / den;
  const u = ((cx - ax) * r1z - (cz - az) * r1x) / den;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { t, u };
  return null;
}
function wallSeg(t) {
  return t.orient === 'v'
    ? [t.gx * CELL, t.gz * CELL, t.gx * CELL, (t.gz + 1) * CELL]
    : [t.gx * CELL, t.gz * CELL, (t.gx + 1) * CELL, t.gz * CELL];
}

export class Game {
  constructor({ canvas, profile, audio, callbacks = {} }) {
    // Each match gets a fresh canvas so the previous WebGL context can be freed safely.
    const freshCanvas = canvas.cloneNode(false);
    if (canvas.parentNode) canvas.parentNode.replaceChild(freshCanvas, canvas);
    this.canvas = freshCanvas;
    this.profile = profile;
    this.settings = profile.settings;
    this.binds = profile.binds;
    this.audio = audio;
    this.callbacks = callbacks;
    this.w = 0; this.h = 0; this.pixelScale = 1;
    this.destroyed = false; this.raf = 0;
    this.lastRender = 0; this.fpsSmooth = 60; this.fpsAccum = 0;
    this.lastHud = 0; this.hudTimer = 0; this.hotbarDirty = true; this.feedDirty = true; this.aggroTick = 0;
    this.keys = new Set();
    this.mouse = { left: false, right: false, leftPressed: false };
    this.paused = false; this.externalPause = false; this.mapOpen = false; this.ended = false;
    this.pointerLocked = false; this.lastUnlockAt = -9999; this.dragging = false;
    this.yaw = 0; this.pitch = -0.18;
    this.time = 0; this.shake = 0; this.hurtPulse = 0; this.stormPulse = 0; this.hitMarker = 0;
    this.aliveCount = PLAYER_COUNT;
    this.nodeEnv = 'browser';
    this.structures = new Map(); this.collapsing = []; this.ragdolls = []; this.popAnims = [];
    this.pickups = []; this.projectiles = []; this.thrown = []; this.fireZones = []; this.rings = [];
    this.particles = []; this.floaters = []; this.feed = [];
    this.matchPhase = 'bus';
    this.killerName = '';
    this.el = {};
    const ids = [
      'hud-fps', 'kill-feed', 'storm-phase', 'storm-timer', 'storm-bar-fill', 'storm-label',
      'minimap', 'alive-count', 'kills-count', 'mat-wood', 'mat-brick', 'mat-metal', 'mats-panel',
      'drop-prompt', 'drop-title', 'drop-sub', 'drop-bar-fill', 'cast-bar', 'cast-label', 'cast-fill',
      'interact-prompt', 'interact-key', 'interact-text', 'build-hud', 'build-mat-label', 'build-hint',
      'weapon-label', 'hotbar', 'vital-level', 'shield-fill', 'shield-text', 'health-fill', 'health-text',
      'storm-vignette', 'hurt-vignette', 'map-overlay', 'fullmap', 'pause-overlay', 'btn-resume',
      'btn-pause-settings', 'btn-leave-match', 'game-root', 'hud',
      'xhair', 'hitmarker', 'scope-overlay', 'world-ui', 'lock-hint', 'sprint-ind'
    ];
    for (const id of ids) this.el[id] = document.getElementById(id);
    this.el.buildPieces = Array.from(document.querySelectorAll('.build-piece'));
    this.el.matRows = Array.from(document.querySelectorAll('#mats-panel .mat'));
    this.el.hudKeyWall = document.getElementById('hud-key-wall');
    this.el.hudKeyFloor = document.getElementById('hud-key-floor');
    this.el.hudKeyRamp = document.getElementById('hud-key-ramp');
    this.el.hudKeyCone = document.getElementById('hud-key-cone');
    this.abort = new AbortController();

    this.skinId = profile.equipped.skin || 'spark';
    this.skin = SKIN_MAP[this.skinId] || SKIN_MAP.spark;
    this.pickaxeItem = PICKAXE_MAP[profile.equipped.pickaxe] || PICKAXE_MAP.rusty;
    this.gliderItem = GLIDER_MAP[profile.equipped.glider] || GLIDER_MAP.canvas;

    // Renderer + scene
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.usePost = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.1, 4200);
    this.camera.rotation.order = 'YXZ';
    this.scene.fog = new THREE.Fog('#b3d9f7', 260, 1100);
    this.forward = new THREE.Vector3(0, 0, -1);
    this.glassMat = lam('#9fe8ff', true, 0.38);
    this.tmpV = new THREE.Vector3();

    this.world = createWorld3D(this.scene);
    this.setupEnvironment();
    this.setupComposer();
    this.mapCanvas = buildMapCanvas(this.world, 1024);
    this.iconUrls = new Map();
    this.iconTex = new Map();
    this.iconMats = new Map();
    this.padMats = new Map();

    this.setupMatch();
    this.bindEvents();
    this.resizeCanvas();
    this.applySettings(profile.settings, profile.binds);
    this.updateHud(true);
    this.updateCombatUI(true);
  }

  // Sky-based image reflection for all PBR materials (metal, glass, water, roofs).
  setupEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const geo = new THREE.SphereGeometry(50, 24, 16);
      const pos = geo.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      const cTop = new THREE.Color('#2a7fe8'), cHor = new THREE.Color('#e2f4ff'), cBot = new THREE.Color('#6f9f58'), tmp = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) / 50;
        if (y >= 0) tmp.copy(cHor).lerp(cTop, Math.pow(y, 0.6));
        else tmp.copy(cHor).lerp(cBot, Math.min(1, -y * 2.2));
        cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      envScene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      const sunBall = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 13, 9) }));
      sunBall.position.set(17, 24, -14); envScene.add(sunBall);
      const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: '#86b566' }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -6; envScene.add(ground);
      const rt = pmrem.fromScene(envScene, 0.035);
      this.scene.environment = rt.texture;
      this.envRT = rt;
      pmrem.dispose();
      geo.dispose();
    } catch (e) { this.scene.environment = null; }
  }

  // Post-processing chain: HDR render -> bloom glow -> FXAA smooth edges -> tone map / sRGB output.
  setupComposer() {
    try {
      this.composer = new EffectComposer(this.renderer);
      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.42, 0.5, 1.0);
      this.composer.addPass(this.bloomPass);
      this.fxaaPass = new ShaderPass(FXAAShader);
      this.composer.addPass(this.fxaaPass);
      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);
      // Final stylised colour grade: saturation, contrast, cool-shadow / warm-light split and soft vignette.
      this.gradePass = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, uSat: { value: 1.14 }, uCon: { value: 1.08 }, uVig: { value: 0.36 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: [
          'uniform sampler2D tDiffuse; uniform float uSat; uniform float uCon; uniform float uVig; varying vec2 vUv;',
          'void main() {',
          '  vec3 c = texture2D(tDiffuse, vUv).rgb;',
          '  float l = dot(c, vec3(0.299, 0.587, 0.114));',
          '  c = mix(vec3(l), c, uSat);',
          '  c = clamp((c - 0.5) * uCon + 0.5, 0.0, 1.0);',
          '  c += mix(vec3(-0.035, -0.005, 0.055), vec3(0.045, 0.02, -0.04), smoothstep(0.05, 0.85, l)) * 0.22;',
          '  float d = distance(vUv, vec2(0.5));',
          '  c *= 1.0 - smoothstep(0.42, 0.88, d) * uVig;',
          '  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);',
          '}'
        ].join('\n')
      });
      this.composer.addPass(this.gradePass);
    } catch (e) { this.composer = null; this.bloomPass = null; this.usePost = false; }
  }

  resizeComposer() {
    if (!this.composer) return;
    const w = Math.max(2, this.w), h = Math.max(2, this.h), ps = this.pixelScale || 1;
    try {
      if (this.composer.setPixelRatio) this.composer.setPixelRatio(ps);
      this.composer.setSize(w, h);
      if (this.fxaaPass) {
        const u = this.fxaaPass.material.uniforms['resolution'];
        if (u) u.value.set(1 / (w * ps), 1 / (h * ps));
      }
    } catch (e) { /* ignore */ }
  }

  setShadowCasters(obj, flag) {
    if (!obj) return;
    obj.traverse((o) => { if (o.isMesh) o.castShadow = flag; });
  }

  makeStormMaterial(tintA, tintB, boost, speed, baseOpacity) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: {
        uTime: { value: 0 }, uTintA: { value: new THREE.Color(tintA) }, uTintB: { value: new THREE.Color(tintB) },
        uBoost: { value: boost }, uSpeed: { value: speed }, uOpacity: { value: baseOpacity }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform float uTime; uniform vec3 uTintA; uniform vec3 uTintB; uniform float uBoost; uniform float uSpeed; uniform float uOpacity; varying vec2 vUv;',
        'float wv(float x, float t){ return sin(x + t) * 0.5 + 0.5; }',
        'void main(){',
        '  float t = uTime * uSpeed;',
        '  float u = vUv.x;',
        '  float s1 = wv(u * 62.0 + sin(vUv.y * 9.0 - t * 2.1) * 2.4, t * 1.3);',
        '  float s2 = wv(u * 144.0 + vUv.y * 24.0, -t * 2.6);',
        '  float s3 = wv(u * 26.0 - vUv.y * 15.0, t * 0.9 + 1.7);',
        '  float n = s1 * 0.5 + s2 * 0.28 + s3 * 0.22;',
        '  float streak = pow(s2, 7.0) * 1.2 + pow(s1, 12.0) * 0.7;',
        '  vec3 col = mix(uTintA, uTintB, n) * uBoost;',
        '  col += vec3(0.5, 0.82, 1.0) * streak * 0.45 * uBoost;',
        '  float fade = smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.66, vUv.y);',
        '  float alpha = (uOpacity + n * 0.28 + streak * 0.3) * fade;',
        '  gl_FragColor = vec4(col + vec3(streak * 0.15), alpha);',
        '}'
      ].join('\n')
    });
  }

  // ============================================================
  // MATCH SETUP
  // ============================================================
  setupMatch() {
    const scene = this.scene;
    // ---- Storm circles ----
    const circles = [];
    let cx = (Math.random() - 0.5) * 220, cz = (Math.random() - 0.5) * 220;
    for (let i = 0; i < STORM.phases.length; i++) {
      const ph = STORM.phases[i], r = STORM_RADII[i];
      if (i > 0) {
        const prev = circles[i - 1];
        const maxOff = Math.max(0, (prev.r - r) * 0.7);
        const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * maxOff;
        cx = prev.x + Math.cos(a) * d; cz = prev.z + Math.sin(a) * d;
      }
      const limit = Math.max(0, PLAY_RADIUS - 30 - r);
      const dl = Math.hypot(cx, cz);
      if (dl > limit) { cx *= limit / dl; cz *= limit / dl; }
      circles.push({ x: cx, z: cz, r, damage: ph.damage });
    }
    this.stormCircles = circles;
    this.storm = {
      x: 0, z: 0, r: STORM_INITIAL, phaseIndex: 0, stage: 'wait',
      timer: STORM.phases[0].wait, phaseMax: STORM.phases[0].wait,
      prevX: 0, prevZ: 0, prevR: STORM_INITIAL, target: circles[0], damage: STORM.phases[0].damage
    };

    // ---- Storm visuals ----
    this.stormWallMat = this.makeStormMaterial('#3410a8', '#8e3cff', 0.95, 1.0, 0.48);
    const stormGeo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
    this.stormWall = new THREE.Mesh(stormGeo, this.stormWallMat);
    this.stormWall.renderOrder = 5; this.stormWall.frustumCulled = false;
    scene.add(this.stormWall);
    this.stormCoreMat = this.makeStormMaterial('#7a2cf0', '#4fd4ff', 0.9, 1.7, 0.2);
    this.stormCore = new THREE.Mesh(stormGeo, this.stormCoreMat);
    this.stormCore.renderOrder = 6; this.stormCore.frustumCulled = false;
    scene.add(this.stormCore);
    const ringGeo = new THREE.RingGeometry(0.992, 1, 96); ringGeo.rotateX(-Math.PI / 2);
    this.nextRingMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    this.nextRing = new THREE.Mesh(ringGeo, this.nextRingMat);
    this.nextRing.position.y = 0.22; this.nextRing.frustumCulled = false;
    scene.add(this.nextRing);

    // ---- Battle bus ----
    {
      const a = Math.random() * TAU;
      const dx = Math.cos(a), dz = Math.sin(a), px = -Math.sin(a), pz = Math.cos(a);
      const off = (Math.random() - 0.5) * 360;
      const ax = -dx * 1500 + px * off, az = -dz * 1500 + pz * off;
      const len = 3000, duration = 27;
      this.bus = { ax, az, bx: ax + dx * len, bz: az + dz * len, dx, dz, len, duration, delay: 1.2, t: 0, x: ax, z: az, y: 56, active: true, yaw: Math.atan2(-dx, -dz) };
      this.busGroup = buildBusMesh();
      this.busGroup.visible = false;
      scene.add(this.busGroup);
    }
    this.yaw = this.bus.yaw; this.pitch = -0.16;

    // ---- Chests ----
    this.chestGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.75, 0.45), transparent: true, opacity: 0.3, depthWrite: false });
    const goldMat = lam('#ffd23f'), chestWood = lam('#96552c'), chestLid = lam('#b06534');
    this.chests = this.world.chestSpots.map((spot) => {
      const g = new THREE.Group();
      g.position.set(spot.x, 0, spot.z);
      const base = new THREE.Mesh(UBOX, chestWood); base.position.y = 0.36; base.scale.set(0.98, 0.56, 0.7); g.add(base);
      const band = new THREE.Mesh(UBOX, goldMat); band.position.y = 0.42; band.scale.set(1.02, 0.14, 0.74); g.add(band);
      const lock = new THREE.Mesh(UBOX, goldMat); lock.position.set(0, 0.5, -0.37); lock.scale.set(0.2, 0.24, 0.06); g.add(lock);
      const lid = new THREE.Group(); lid.position.set(0, 0.64, 0);
      const lidMesh = new THREE.Mesh(UBOX, chestLid); lidMesh.position.y = 0.1; lidMesh.scale.set(1.02, 0.22, 0.74); lid.add(lidMesh);
      const lidBand = new THREE.Mesh(UBOX, goldMat); lidBand.position.y = 0.17; lidBand.scale.set(1.04, 0.08, 0.76); lid.add(lidBand);
      g.add(lid);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.03, 18), this.chestGlowMat); glow.position.y = 0.06; g.add(glow);
      scene.add(g);
      return { x: spot.x, z: spot.z, poi: spot.poi || null, opened: false, group: g, lid, glow };
    });

    // ---- Player ----
    this.player = this.makeEntity({
      id: 'you', name: this.profile.name || 'Player', isPlayer: true, skinId: this.skinId,
      x: this.bus.x, z: this.bus.z
    });
    const p = this.player;
    p.landed = false; p.y = 0; p.altitude = 0;
    p.inventory = [null, null, null, null, null];
    p.selected = 0;
    p.ammo = { light: 0, medium: 0, heavy: 0, shells: 0, rockets: 0 };
    p.mats = { wood: 80, brick: 40, metal: 30 };
    p.kills = 0; p.chests = 0; p.damageDealt = 0;
    p.buildMode = false; p.buildPiece = 'wall'; p.buildMat = 'wood';
    p.buildCd = 0; p.buildTargetInfo = null; p.throwCd = 0; p.swingT = 0; p.swingHit = true;
    p.autoReload = false; p.burstWeaponId = null; p.sprinting = false;
    p.vx = 0; p.vz = 0; p.crouch = 0; p.mantle = null; p.fallPeak = 0; p.landing = 0;
    p.coyote = 0; p.jumpBuf = 0; p.blockedX = false; p.blockedZ = false; p.groundSpeed = 0;
    this.ids = new Map(); this.ids.set('you', p);
    this.playerChar = buildCharacter(this.skin, { pickaxe: this.pickaxeItem });
    this.playerMesh = this.playerChar.group;
    p.char = this.playerChar;
    this.playerMesh.position.set(p.x, 0, p.z);
    this.setShadowCasters(this.playerMesh, true);
    scene.add(this.playerMesh);
    this.gliderMesh = buildGliderMesh(this.gliderItem);
    this.gliderMesh.visible = false;
    scene.add(this.gliderMesh);

    // ---- Floor loot ----
    for (const spot of this.world.floorSpots) {
      if (Math.random() > 0.84) continue;
      const roll = Math.random();
      if (roll < 0.5) {
        const id = WEAPON_DEFS[Math.floor(Math.random() * WEAPON_DEFS.length)].id;
        const w = WEAPONS[id];
        this.spawnPickup({ kind: 'weapon', itemId: id, mag: w.mag, x: spot.x, z: spot.z });
        if (Math.random() < 0.5) this.spawnPickup({ kind: 'ammo', ammoType: w.ammo, count: AMMO[w.ammo].pickup, x: spot.x + 0.7, z: spot.z + 0.5 });
      } else if (roll < 0.8) {
        const id = CONSUMABLE_DEFS[Math.floor(Math.random() * CONSUMABLE_DEFS.length)].id;
        const def = ITEMS[id];
        this.spawnPickup({ kind: def.kind, itemId: id, count: def.kind === 'heal' ? (Math.random() < 0.4 ? 2 : 1) : 1, x: spot.x, z: spot.z });
      } else if (roll < 0.92) {
        const types = Object.keys(AMMO), t = types[Math.floor(Math.random() * types.length)];
        this.spawnPickup({ kind: 'ammo', ammoType: t, count: AMMO[t].pickup, x: spot.x, z: spot.z });
      } else {
        const mt = MATERIAL_ORDER[Math.floor(Math.random() * 3)];
        this.spawnPickup({ kind: 'mats', matType: mt, count: 30, x: spot.x, z: spot.z });
      }
    }

    // ---- Bots ----
    this.bots = [];
    const names = shuffle(BOT_NAMES).slice(0, PLAYER_COUNT - 1);
    const weighted = [];
    for (const poi of POIS3) { const wt = poi.tier === 'hot' ? 3 : poi.tier === 'medium' ? 2 : 1; for (let i = 0; i < wt; i++) weighted.push(poi); }
    const skinIds = SKINS.map((s) => s.id);
    this.el['world-ui'].innerHTML = '';
    for (let i = 0; i < PLAYER_COUNT - 1; i++) {
      const poi = weighted[Math.floor(Math.random() * weighted.length)];
      const a = Math.random() * TAU, rad = Math.random() * poi.radius * 0.9;
      let sx = poi.x + Math.cos(a) * rad, sz = poi.z + Math.sin(a) * rad;
      for (let t = 0; t < 8; t++) {
        const tx = poi.x + Math.cos(a + t * 0.85) * rad * (1 - t * 0.07);
        const tz = poi.z + Math.sin(a + t * 0.85) * rad * (1 - t * 0.07);
        if (!this.collidesAt(tx, tz, 0.9)) { sx = tx; sz = tz; break; }
      }
      const poolKey = poi.tier === 'hot' ? 'hot' : poi.tier === 'medium' ? 'medium' : 'low';
      let weaponId = BOT_POOLS[poolKey][Math.floor(Math.random() * BOT_POOLS[poolKey].length)];
      if (poi.tier === 'hot' && Math.random() < 0.09) weaponId = BOT_POOLS.explosive[Math.floor(Math.random() * BOT_POOLS.explosive.length)];
      const w = WEAPONS[weaponId];
      const rng = this.weaponRange(w);
      const ideal = w.class === 'Shotgun' ? [3.2, 8.5] : w.class === 'Sniper Rifle' ? [Math.min(18, rng * 0.4), Math.min(rng * 0.65, 46)] : w.class === 'SMG' ? [6, 20] : w.class === 'Pistol' ? [7, 24] : w.projectile ? [11, 28] : [9, 30];
      const bot = this.makeEntity({
        id: `bot${i}`, name: names[i], isPlayer: false, skinId: skinIds[Math.floor(Math.random() * skinIds.length)],
        x: sx, z: sz
      });
      bot.landed = false; bot.y = 0;
      bot.landAt = 2.6 + i * 0.16 + Math.random() * 0.5;
      bot.spawnStart = bot.landAt - 1.8;
      bot.dropTarget = { x: sx, z: sz };
      bot.weaponId = weaponId; bot.mag = w.mag;
      bot.shield = poi.tier === 'hot' ? 50 : poi.tier === 'medium' ? (Math.random() < 0.6 ? 25 : 0) : 0;
      bot.mats = 60; bot.kills = 0;
      bot.baseSpeed = 4.5 + Math.random() * 0.9;
      bot.accuracy = 0.46 + Math.random() * 0.24;
      bot.detect = 40 + Math.random() * 14;
      bot.idealMin = ideal[0]; bot.idealMax = ideal[1];
      bot.aggroId = null; bot.aggroT = 0; bot.targetId = null; bot.los = false;
      bot.moveTarget = null; bot.combat = false; bot.urgentStorm = false;
      bot.strafeDir = 1; bot.strafeTimer = 0; bot.stuck = 0; bot.stuckCount = 0;
      bot.fireCd = 0; bot.think = Math.random() * 0.15; bot.reloading = false; bot.reload = null;
      bot.lastBuildWall = -9; bot.buildCd = 0; bot.yaw = Math.random() * TAU; bot.moving = 0;
      bot.showBar = 0; bot.poi = poi.id; bot.walkPhase = Math.random() * 6;
      bot.char = buildCharacter(SKIN_MAP[bot.skinId]);
      bot.group = bot.char.group;
      bot.group.visible = false;
      bot.group.position.set(sx, 46, sz);
      this.setShadowCasters(bot.group, true);
      scene.add(bot.group);
      bot.maxHp = 100;
      // DOM nameplate
      const tag = document.createElement('div');
      tag.className = 'bot-tag hidden';
      tag.innerHTML = `<span class="bot-name">${esc(bot.name)}</span><span class="bot-bar"><i class="bot-shield"></i><i class="bot-hp"></i></span>`;
      this.el['world-ui'].appendChild(tag);
      bot.tagEl = tag; bot.tagHp = tag.querySelector('.bot-hp'); bot.tagSh = tag.querySelector('.bot-shield');
      this.bots.push(bot); this.ids.set(bot.id, bot);
    }

    // ---- Effects pools ----
    const pCap = 400;
    this.particleMesh = new THREE.InstancedMesh(UBOX, new THREE.MeshBasicMaterial({ color: 0xffffff }), pCap);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false; this.particleMesh.count = 0;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < pCap; i++) { this.particleMesh.setMatrixAt(i, zero); this.particleMesh.setColorAt(i, new THREE.Color('#fff')); }
    scene.add(this.particleMesh);
    this.particlesActive = false;
    this.tracers = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(UBOX, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.3, 1.6), transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false; m.frustumCulled = false; scene.add(m);
      this.tracers.push({ mesh: m, life: 0, max: 0.08 });
    }
    this.tracerIdx = 0;

    // Pickup texture cache containers already created in constructor.
    this.hotbarDirty = true; this.feedDirty = true;
  }

  makeEntity(def) {
    return {
      ...def, r: 0.6, alive: true, landed: true, hp: 100, maxHp: 100, shield: 0, maxShield: 100, y: 0,
      kx: 0, kz: 0, hitFlash: 0, lastDamageTime: -99, stormAcc: 0, walkPhase: 0, moving: 0,
      slide: 0, slideT: 0, slideDx: 0, slideDz: 0, slideCd: 0, cooldown: 0, ads: false, dustT: 0,
      burstLeft: 0, burstTimer: 0, reloading: false, reload: null, use: null, killStreak: 0, vy: 0, onGround: true,
      vx: 0, vz: 0, crouch: 0, mantle: null, fallPeak: 0, landing: 0, aimPitch: 0,
      coyote: 0, jumpBuf: 0, blockedX: false, blockedZ: false, groundSpeed: 0
    };
  }
  // ============================================================
  // EVENTS AND LIFECYCLE
  // ============================================================
  bindEvents() {
    const sig = this.abort.signal;
    window.addEventListener('keydown', (e) => this.onKeyDown(e), { signal: sig });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); }, { signal: sig });
    window.addEventListener('blur', () => this.clearInput(), { signal: sig });
    window.addEventListener('resize', () => this.resizeCanvas(), { signal: sig });
    window.addEventListener('mousemove', (e) => {
      if (this.paused || this.externalPause || this.ended || this.mapOpen) return;
      if (this.matchPhase !== 'play' && this.matchPhase !== 'skydive' && this.matchPhase !== 'glide') return;
      const locked = document.pointerLockElement === this.canvas;
      if (locked) {
        this.yaw -= (e.movementX || 0) * 0.0022;
        this.pitch = clamp(this.pitch - (e.movementY || 0) * 0.0022, -1.15, 1.05);
      } else if (this.dragging && (e.buttons & 3)) {
        this.yaw -= (e.movementX || 0) * 0.0032;
        this.pitch = clamp(this.pitch - (e.movementY || 0) * 0.0032, -1.15, 1.05);
      }
    }, { signal: sig });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) { this.mouse.left = false; this.dragging = false; }
      if (e.button === 2) this.mouse.right = false;
      if (e.button >= 3) this.keys.delete(`Mouse${e.button}`);
    }, { signal: sig });
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.paused || this.externalPause || this.ended || this.mapOpen) return;
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; this.dragging = true; }
      else if (e.button === 2) this.mouse.right = true;
      else if (e.button >= 3) {
        // Mouse side buttons act like any bound key.
        const code = `Mouse${e.button}`;
        if (e.repeat) return;
        this.keys.add(code);
        e.preventDefault();
        this.runBind(code);
        return;
      }
      if (this.matchPhase === 'play' || this.matchPhase === 'skydive' || this.matchPhase === 'glide') this.requestLock();
      e.preventDefault();
    }, { signal: sig });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: sig });
    this.canvas.addEventListener('auxclick', (e) => { if (e.button >= 3) e.preventDefault(); }, { signal: sig });
    window.addEventListener('wheel', (e) => {
      if (this.paused || this.externalPause || this.ended || this.mapOpen || this.matchPhase !== 'play') return;
      const slots = [0];
      for (let i = 0; i < 5; i++) if (this.player.inventory[i]) slots.push(i + 1);
      if (slots.length < 2) return;
      const cur = slots.indexOf(this.player.selected);
      const step = e.deltaY > 0 ? 1 : -1;
      this.selectSlot(slots[(cur + step + slots.length) % slots.length]);
    }, { passive: true, signal: sig });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      const was = this.pointerLocked;
      this.pointerLocked = locked;
      if (!locked && was && this.matchPhase === 'play' && !this.paused && !this.externalPause && !this.ended && !this.mapOpen) {
        this.lastUnlockAt = performance.now();
        this.togglePause(true);
      }
      this.updateCombatUI(true);
    }, { signal: sig });
    this.el['btn-resume']?.addEventListener('click', () => { this.audio.play('click'); this.togglePause(false); }, { signal: sig });
    this.el['btn-pause-settings']?.addEventListener('click', () => { this.audio.play('click'); this.callbacks.onOpenSettings?.(); }, { signal: sig });
    this.el['btn-leave-match']?.addEventListener('click', () => { this.audio.play('click'); this.leaveMatch(); }, { signal: sig });
  }

  start() {
    this.resizeCanvas();
    const now = performance.now();
    this.lastRender = now;
    this.raf = requestAnimationFrame((t) => this.frame(t));
    this.updateHud(true); this.updateCombatUI(true);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.abort.abort();
    this.releaseLock();
    this.el['pause-overlay']?.classList.add('hidden');
    this.el['map-overlay']?.classList.add('hidden');
    this.el['drop-prompt']?.classList.add('hidden');
    this.el['xhair']?.classList.add('hidden');
    this.el['scope-overlay']?.classList.add('hidden');
    this.el['lock-hint']?.classList.add('hidden');
    if (this.el['world-ui']) this.el['world-ui'].innerHTML = '';
    this.floaters = [];
    try { this.composer?.dispose?.(); } catch { /* ignore */ }
    try { this.envRT?.dispose?.(); } catch { /* ignore */ }
    try { this.renderer.dispose(); this.renderer.forceContextLoss?.(); } catch { /* ignore */ }
  }

  resizeCanvas() {
    const w = Math.max(2, window.innerWidth), h = Math.max(2, window.innerHeight);
    const ps = Math.min(window.devicePixelRatio || 1, this.settings.dprCap || 1) * clamp(this.settings.renderScale || 0.85, 0.4, 1.1);
    this.w = w; this.h = h; this.pixelScale = ps;
    if (this.renderer) { this.renderer.setPixelRatio(ps); this.renderer.setSize(w, h, false); }
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.resizeComposer();
  }

  applySettings(settings, binds) {
    this.settings = settings;
    if (binds) this.binds = binds;
    this.particleLimit = PARTICLE_LIMITS[settings.particles] ?? 60;
    if (this.particleLimit === 0) this.particles.length = 0;
    const shadows = !!settings.shadows;
    if (this.renderer && this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      this.scene.traverse((o) => {
        const m = o.material;
        if (!m) return;
        (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; });
      });
    }
    const sun = this.world.sun;
    sun.castShadow = shadows;
    const sh = sun.shadow;
    const size = settings.preset === 'high' ? 2048 : 1024;
    if (sh.mapSize.x !== size) sh.mapSize.set(size, size);
    sh.camera.left = -58; sh.camera.right = 58; sh.camera.top = 58; sh.camera.bottom = -58; sh.camera.near = 10; sh.camera.far = 280;
    sh.bias = -0.0005; sh.normalBias = 0.035;
    sh.camera.updateProjectionMatrix();
    this.world.terrain.receiveShadow = shadows;
    const inst = this.world.inst;
    for (const k of ['boxes', 'cones', 'cyls', 'trunk', 'pine', 'round', 'rock', 'barrel']) {
      if (inst[k]) inst[k].castShadow = shadows;
    }
    if (inst.boxes) inst.boxes.receiveShadow = shadows;
    this.setShadowCasters(this.playerMesh, shadows);
    for (const bot of this.bots || []) this.setShadowCasters(bot.group, shadows);
    for (const s of this.structures.values()) this.setShadowCasters(s.group, shadows);
    // Bloom post-processing: on for Medium / High, off for Potato / Low.
    const bloomOn = settings.bloom !== false && !!this.composer;
    this.usePost = bloomOn;
    if (this.bloomPass) this.bloomPass.strength = bloomOn ? (settings.preset === 'medium' ? 0.34 : 0.42) : 0;
    if (this.renderer) this.renderer.toneMappingExposure = 1.08;
    this.resizeCanvas();
    this.updateHud(true); this.updateCombatUI(true);
  }

  rebuildMap() { this.updateHud(true); }

  setExternalPause(flag) {
    this.externalPause = flag;
    if (flag) { this.clearInput(); this.releaseLock(); }
    else if (this.matchPhase === 'play' && !this.paused && !this.mapOpen && !this.ended) this.requestLock();
    this.updateCombatUI(true);
  }

  clearInput() {
    this.keys.clear();
    this.mouse.left = false; this.mouse.right = false; this.mouse.leftPressed = false; this.dragging = false;
  }

  requestLock() {
    if (this.destroyed || document.pointerLockElement === this.canvas) return;
    try { const r = this.canvas.requestPointerLock?.(); if (r && r.catch) r.catch(() => {}); } catch { /* not allowed yet */ }
  }

  releaseLock() {
    if (document.pointerLockElement === this.canvas) { try { document.exitPointerLock?.(); } catch { /* ignore */ } }
  }

  frame(now) {
    if (this.destroyed || !this.renderer) return;
    this.raf = requestAnimationFrame((t) => this.frame(t));
    const maxFps = this.settings.maxFps || 0;
    const minDelta = maxFps > 0 ? 1000 / maxFps - 0.55 : 0;
    const elapsed = now - this.lastRender;
    if (elapsed < minDelta) return;
    this.lastRender = now;
    const dt = clamp(elapsed / 1000, 0.001, 0.05);
    if (elapsed > 0 && elapsed < 800) this.fpsSmooth = this.fpsSmooth * 0.88 + (1000 / elapsed) * 0.12;
    this.fpsAccum += elapsed;
    if (this.fpsAccum > 250) { this.fpsAccum = 0; this.renderFps(); }
    const frozen = this.paused || this.externalPause || this.ended;
    if (!frozen) {
      this.time += dt;
      this.update(dt);
      if (!this.destroyed) {
        if (this.usePost && this.composer) this.composer.render();
        else this.renderer.render(this.scene, this.camera);
      }
    }
  }

  renderFps() {
    const el = this.el['hud-fps'];
    if (!el) return;
    const show = !!this.settings.showFps;
    el.classList.toggle('hidden', !show);
    if (show) el.textContent = `${Math.round(this.fpsSmooth)} FPS`;
  }

  onKeyDown(e) {
    if (this.externalPause) return;
    if (e.code === 'Escape' && this.mapOpen) { e.preventDefault(); this.toggleMap(false); return; }
    if (e.code === 'Tab') e.preventDefault();
    if (e.code === this.binds.pause) {
      e.preventDefault();
      if (performance.now() - this.lastUnlockAt < 220) return;
      if (!e.repeat && this.matchPhase !== 'ended') this.togglePause();
      return;
    }
    if (this.paused || this.ended) return;
    if (e.code === this.binds.map || e.code === 'KeyM') {
      e.preventDefault();
      if (!e.repeat) this.toggleMap();
      return;
    }
    if (this.mapOpen) return;
    if (e.repeat) return;
    this.keys.add(e.code);
    if (this.runBind(e.code)) { if (e.code === this.binds.jump) e.preventDefault(); return; }
    if (this.matchPhase !== 'play') return;
    if (/^Digit[1-6]$/.test(e.code)) { this.selectSlot(Number(e.code.slice(5)) - 1); return; }
  }

  // Runs the one-shot action of a key or mouse button. Held actions read this.keys instead.
  runBind(code) {
    if (!code) return false;
    if (code === this.binds.jump) { this.handleJumpKey(); return true; }
    if (this.matchPhase !== 'play') return false;
    if (code === this.binds.build) { this.toggleBuild(); return true; }
    if (code === this.binds.wall) { this.enterBuild('wall'); return true; }
    if (code === this.binds.floor) { this.enterBuild('floor'); return true; }
    if (code === this.binds.ramp) { this.enterBuild('ramp'); return true; }
    if (code === this.binds.cone) { this.enterBuild('cone'); return true; }
    if (code === this.binds.edit) { if (this.player.buildMode) this.editBuild(); return true; }
    if (code === this.binds.upgrade) { if (this.player.buildMode) this.upgradeBuild(); return true; }
    if (code === this.binds.material) { if (this.player.buildMode) this.cycleMaterial(); return true; }
    if (code === this.binds.reload) { if (!this.player.buildMode) this.startReload(); return true; }
    if (code === this.binds.interact) { this.interact(); return true; }
    if (code === this.binds.drop) { this.dropSelected(); return true; }
    if (code === this.binds.slide) { this.trySlide(); return true; }
    return false;
  }

  togglePause(force) {
    if (this.ended) return;
    const next = force === undefined ? !this.paused : force;
    if (next === this.paused) return;
    this.paused = next;
    this.el['pause-overlay']?.classList.toggle('hidden', !next);
    this.clearInput();
    if (next) this.releaseLock();
    else if (this.matchPhase === 'play' && !this.externalPause && !this.mapOpen) this.requestLock();
    this.audio.play('click');
    this.updateCombatUI(true);
  }

  toggleMap(force) {
    if (this.ended) return;
    const next = force === undefined ? !this.mapOpen : force;
    if (next && this.paused) return;
    this.mapOpen = next;
    this.el['map-overlay']?.classList.toggle('hidden', !next);
    this.clearInput();
    if (next) { this.releaseLock(); this.drawFullMap(); }
    else if (this.matchPhase === 'play' && !this.paused && !this.externalPause) this.requestLock();
    this.updateCombatUI(true);
  }

  leaveMatch() { if (!this.ended) this.endMatch('left', {}); }

  // ---- Dev tools. The panel that calls these shows only for the dev profile. ----
  devEnemies() { return this.bots.filter((b) => b.alive); }

  devTeleportToEnemy() {
    const p = this.player;
    const list = this.devEnemies();
    if (!list.length) return 'No enemy left.';
    let best = null, bestD = Infinity;
    for (const b of list) { const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < bestD) { bestD = d; best = b; } }
    const dl = Math.hypot(best.x - p.x, best.z - p.z) || 1;
    p.x = best.x + ((p.x - best.x) / dl) * 3.6;
    p.z = best.z + ((p.z - best.z) / dl) * 3.6;
    p.y = this.surfaceAt(p.x, p.z, 60); p.vy = 0; p.vx = 0; p.vz = 0; p.onGround = true; p.fallPeak = p.y;
    this.yaw = Math.atan2(-(best.x - p.x), -(best.z - p.z));
    p.bodyYaw = this.yaw;
    this.dust(p.x, p.y + 0.2, p.z, '#9fe8ff', 6);
    return `Teleported to ${best.name}.`;
  }

  devBringEnemies() {
    const p = this.player;
    let n = 0;
    for (const b of this.devEnemies()) {
      const a = Math.random() * TAU, r = 5 + Math.random() * 9;
      b.x = p.x + Math.cos(a) * r; b.z = p.z + Math.sin(a) * r;
      b.y = this.surfaceAt(b.x, b.z, 60);
      b.vx = 0; b.vz = 0; b.kx = 0; b.kz = 0; b.moveTarget = null;
      n++;
    }
    return `${n} enemies moved next to you.`;
  }

  devKillAll() {
    let n = 0;
    for (const b of this.devEnemies()) {
      if (this.ended) break;
      this.eliminateEntity(b, this.player, { cause: 'weapon', weaponName: 'Dev Panel' });
      n++;
    }
    return `${n} enemies eliminated.`;
  }

  devBestLoot() {
    const p = this.player;
    const ids = ['hammer_ar', 'double_barrel', 'stinger_smg', 'hand_cannon', 'bolt_sniper'];
    p.inventory = ids.map((id) => ({ kind: 'weapon', weaponId: id, mag: WEAPONS[id].mag }));
    p.selected = 1; p.reloading = false; p.reload = null; p.burstLeft = 0;
    for (const t of Object.keys(p.ammo)) p.ammo[t] = 999;
    p.mats = { wood: 999, brick: 999, metal: 999 };
    p.hp = p.maxHp; p.shield = p.maxShield;
    p.mantle = null; p.use = null;
    this.hotbarDirty = true; this.updateHud(true); this.updateCombatUI(true);
    return 'Legendary loot, ammo and materials given.';
  }

  devHeal() {
    const p = this.player;
    p.hp = p.maxHp; p.shield = p.maxShield; p.use = null;
    this.updateHud(true);
    return 'Health and shield full.';
  }

  devMats() {
    this.player.mats = { wood: 999, brick: 999, metal: 999 };
    this.updateHud(true);
    return '999 of each material.';
  }

  // Swap the player model in place, so a skin change shows right away in a match.
  devSetSkin(skinId) {
    const skin = SKIN_MAP[skinId];
    if (!skin || !this.playerChar) return false;
    this.skinId = skinId; this.skin = skin;
    const oldMesh = this.playerMesh;
    if (oldMesh) this.scene.remove(oldMesh);
    this.playerChar = buildCharacter(skin, { pickaxe: this.pickaxeItem });
    this.playerMesh = this.playerChar.group;
    this.player.char = this.playerChar;
    this.playerMesh.position.set(this.player.x, this.player.y, this.player.z);
    this.playerMesh.rotation.y = this.player.bodyYaw ?? this.yaw;
    this.playerMesh.visible = this.matchPhase !== 'bus' && !this.ended;
    this.setShadowCasters(this.playerMesh, !!(this.renderer && this.renderer.shadowMap.enabled));
    this.scene.add(this.playerMesh);
    return true;
  }

  handleJumpKey() {
    if (this.matchPhase === 'bus') this.jumpFromBus();
    else if (this.matchPhase === 'skydive') this.openGlider();
    else if (this.matchPhase === 'play') {
      const p = this.player;
      if (!p.alive || p.mantle) return;
      if (!p.onGround) {
        // Short coyote time: a jump just after walking off a ledge still works. Otherwise buffer the press.
        if (p.coyote > 0 && p.vy <= 0.5 && p.slide <= 0) { this.startPlayerJump(); return; }
        p.jumpBuf = JUMP_BUFFER; return;
      }
      if (p.slide > 0) {
        // Jumping out of a slide keeps the slide speed (slide hop).
        p.slide = 0; p.slideCd = 0.45;
      } else if (this.tryMantle(true)) return;
      this.startPlayerJump();
    }
  }

  startPlayerJump() {
    const p = this.player;
    p.vy = JUMP_V; p.onGround = false; p.fallPeak = p.y; p.landing = 0; p.crouch = 0; p.coyote = 0; p.jumpBuf = 0;
    this.dust(p.x, p.y + 0.12, p.z, '#efe7d2', 3);
    this.audio.play('jump', { volume: 0.4, minGap: 80 });
  }

  jumpFromBus() {
    if (this.matchPhase !== 'bus') return;
    this.matchPhase = 'skydive';
    const p = this.player;
    p.x = this.bus.x; p.z = this.bus.z; p.y = this.bus.y; p.landed = false; p.gliderOpen = false;
    this.yaw = this.bus.yaw; this.pitch = -0.34;
    this.clearInput();
    this.audio.play('jump');
    this.el['drop-prompt']?.classList.remove('hidden');
    this.requestLock();
  }

  openGlider() {
    if (this.matchPhase !== 'skydive') return;
    this.matchPhase = 'glide';
    this.player.gliderOpen = true;
    this.gliderMesh.visible = true;
    this.audio.play('glider');
  }

  landPlayer() {
    const p = this.player;
    const lim = PLAY_RADIUS - 30;
    let lx = p.x, lz = p.z;
    const dl = Math.hypot(lx, lz);
    if (dl > lim) { lx *= lim / dl; lz *= lim / dl; }
    let spot = null;
    if (!this.collidesAt(lx, lz, 0.85)) spot = { x: lx, z: lz };
    for (let t = 1; t < 60 && !spot; t++) {
      const a = Math.random() * TAU, r = 2 + t * 0.6;
      const tx = clamp(lx + Math.cos(a) * r, -lim, lim), tz = clamp(lz + Math.sin(a) * r, -lim, lim);
      if (Math.hypot(tx, tz) < lim && !this.collidesAt(tx, tz, 0.85)) spot = { x: tx, z: tz };
    }
    if (!spot) spot = { x: lx * 0.9, z: lz * 0.9 };
    p.x = spot.x; p.z = spot.z; p.y = 0; p.vy = 0; p.onGround = true; p.landed = true; p.gliderOpen = false; p.stormAcc = 0;
    p.vx = 0; p.vz = 0; p.crouch = 0; p.mantle = null; p.fallPeak = 0; p.landing = 0;
    p.coyote = 0; p.jumpBuf = 0; p.blockedX = false; p.blockedZ = false; p.groundSpeed = 0;
    this.matchPhase = 'play'; this.pitch = -0.12;
    this.audio.play('land');
    this.dust(p.x, 0.2, p.z, '#e8dcc0', 8);
    let nearest = 'the Wilds', bestD = Infinity;
    for (const poi of POIS3) { const d = Math.hypot(poi.x - p.x, poi.z - p.z) - poi.radius; if (d < bestD) { bestD = d; nearest = poi.name; } }
    this.callbacks.onMessage?.(`Landed near ${nearest}. Loot chests with ${keyLabel(this.binds.interact)}. Build with ${keyLabel(this.binds.build)}.`, 'info');
    this.el['drop-prompt']?.classList.add('hidden');
    this.gliderMesh.visible = false;
    this.hudTimer = 0;
  }

  // ============================================================
  // BUS, DROP, STORM AND CAMERA
  // ============================================================
  updateBus(dt) {
    const b = this.bus;
    if (!b.active) return;
    b.t += dt;
    if (b.t < b.delay) return;
    const prog = clamp((b.t - b.delay) / b.duration, 0, 1);
    b.x = b.ax + b.dx * b.len * prog;
    b.z = b.az + b.dz * b.len * prog;
    if (prog >= 1) b.active = false;
  }

  updateDrop(dt) {
    const p = this.player;
    let ix = 0, iz = 0;
    if (this.keys.has(this.binds.forward)) iz += 1;
    if (this.keys.has(this.binds.back)) iz -= 1;
    if (this.keys.has(this.binds.right)) ix += 1;
    if (this.keys.has(this.binds.left)) ix -= 1;
    const gliding = this.matchPhase === 'glide';
    // Skydive: look down to dive fast and far, look ahead to fall slower.
    const diveK = gliding ? 1 : clamp(0.6 + (-this.pitch) * 0.85 + (iz > 0 ? 0.22 : 0), 0.55, 1.55);
    if (ix || iz) {
      const len = Math.hypot(ix, iz);
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const sp = gliding ? 12.5 : 22 * diveK;
      p.x += ((fx * iz + rx * ix) / len) * sp * dt;
      p.z += ((fz * iz + rz * ix) / len) * sp * dt;
      const d = Math.hypot(p.x, p.z), maxR = coastRadiusAt(p.x, p.z) + 40;
      if (d > maxR) { p.x *= maxR / d; p.z *= maxR / d; }
    }
    p.moving = (ix || iz) ? 1 : 0;
    p.y -= (gliding ? 6.0 : 17 * diveK) * dt;
    if (!gliding && p.y <= 22) this.openGlider();
    if (p.y <= 0) this.landPlayer();
  }

  updateStorm(dt) {
    const s = this.storm, phases = STORM.phases;
    if (s.stage === 'wait') {
      s.timer -= dt;
      if (s.timer <= 0) {
        s.stage = 'shrink'; s.timer = phases[s.phaseIndex].shrink; s.phaseMax = s.timer;
        s.prevX = s.x; s.prevZ = s.z; s.prevR = s.r;
        this.audio.play('storm_warn', { volume: 0.6, minGap: 1000 });
      }
    } else if (s.stage === 'shrink') {
      s.timer -= dt;
      const total = phases[s.phaseIndex].shrink;
      const t = clamp(1 - s.timer / total, 0, 1);
      s.x = lerp(s.prevX, s.target.x, t); s.z = lerp(s.prevZ, s.target.z, t); s.r = lerp(s.prevR, s.target.r, t);
      if (s.timer <= 0) {
        s.x = s.target.x; s.z = s.target.z; s.r = s.target.r;
        if (s.phaseIndex + 1 < phases.length) {
          s.phaseIndex += 1; s.stage = 'wait'; s.timer = phases[s.phaseIndex].wait; s.phaseMax = s.timer;
          s.prevX = s.x; s.prevZ = s.z; s.prevR = s.r; s.target = this.stormCircles[s.phaseIndex]; s.damage = phases[s.phaseIndex].damage;
          this.callbacks.onMessage?.(`Zone ${s.phaseIndex + 1} is marked on your map.`, 'info');
        } else {
          s.stage = 'final'; s.timer = 0; s.phaseMax = 1; s.damage = phases[phases.length - 1].damage;
          this.callbacks.onMessage?.('Final zone! Fight for the Victory Royale.', 'warn');
        }
      }
    }
    for (const e of this.ids.values()) {
      if (!e.alive || !e.landed) continue;
      const outside = Math.hypot(e.x - s.x, e.z - s.z) > s.r;
      if (!outside) { e.stormAcc = 0; continue; }
      if (e.isPlayer) this.stormPulse = 1;
      e.stormAcc += dt;
      if (e.stormAcc >= 1) {
        const ticks = Math.floor(e.stormAcc); e.stormAcc -= ticks;
        this.applyDamage(e, s.damage * ticks, null, { cause: 'storm', showNumber: e.isPlayer });
        if (this.ended) return;
      }
    }
    if (this.matchPhase === 'play') this.stormPulse = Math.max(0, this.stormPulse - dt * 0.6);
  }

  updateStormVisuals() {
    const s = this.storm;
    this.stormWall.position.set(s.x, 56, s.z); this.stormWall.scale.set(s.r, 112, s.r);
    this.stormCore.position.set(s.x, 56, s.z); this.stormCore.scale.set(s.r * 0.985, 112, s.r * 0.985);
    this.stormWallMat.uniforms.uTime.value = this.time;
    this.stormWallMat.uniforms.uOpacity.value = 0.48 + 0.05 * Math.sin(this.time * 2.2);
    this.stormCoreMat.uniforms.uTime.value = this.time;
    this.stormCoreMat.uniforms.uOpacity.value = 0.2 + 0.04 * Math.sin(this.time * 3.1 + 1);
    this.stormWall.rotation.y = this.time * 0.03;
    const showNext = s.stage !== 'final' && s.target;
    this.nextRing.visible = showNext;
    if (showNext) {
      this.nextRing.position.set(s.target.x, 0.22, s.target.z);
      this.nextRing.scale.set(s.target.r, 1, s.target.r);
      this.nextRingMat.opacity = 0.65 + 0.25 * Math.sin(this.time * 4);
    }
  }

  updateCamera(dt) {
    const cam = this.camera, p = this.player;
    if (this.matchPhase === 'bus') {
      const b = this.bus;
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
      cam.position.set(b.x - fx * 27, b.y + 9.5, b.z - fz * 27);
      cam.lookAt(b.x + fx * 5, b.y + 1.0, b.z + fz * 5);
      this.forward.set(fx, -0.1, fz).normalize();
      if (Math.abs(cam.fov - 66) > 0.05) { cam.fov = lerp(cam.fov, 66, clamp(dt * 6, 0, 1)); cam.updateProjectionMatrix(); }
      this.updateFog();
      return;
    }
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.forward.set(0, 0, -1).applyEuler(euler);
    let dist = 4.7, shoulder = 0.42, fov = 72;
    const wdef = this.playerWeaponDef();
    const scoped = p.ads && wdef && wdef.scope;
    if (this.matchPhase === 'play') {
      if (p.ads) {
        if (scoped) { dist = 2.2; shoulder = 0.5; fov = 72 / clamp(wdef.scopeZoom + 0.16, 1.05, 1.45); }
        else { dist = 3.4; shoulder = 0.5; fov = 59; }
      }
      if (p.buildMode) dist = 5.3;
      if (p.sprinting) { fov = 79; dist = 5.0; }
      if (p.slide > 0) { dist = 5.3; fov = 80; }
      else if (p.crouch > 0.5 && !p.sprinting && !p.ads) { dist = 4.5; fov = 69; }
    } else { dist = 6.6; shoulder = 0; fov = 74; }
    // The camera drops with the body when crouching or sliding.
    const pivotY = p.y + (this.matchPhase === 'play' ? 1.58 - (p.crouch || 0) * 0.58 : 1.35);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let cx = p.x - this.forward.x * dist + rx * shoulder;
    let cy = pivotY - this.forward.y * dist;
    let cz = p.z - this.forward.z * dist + rz * shoulder;
    if (cy < 0.45) cy = 0.45;
    // Small head bob so walking has weight.
    if (this.matchPhase === 'play' && p.onGround && p.moving && !p.buildMode) cy += Math.sin((p.walkPhase || 0) * 2) * 0.035;
    const sh = this.settings.screenShake ? this.shake : 0;
    if (sh > 0.05) { cx += (Math.random() - 0.5) * 0.07 * sh; cy += (Math.random() - 0.5) * 0.07 * sh; }
    cam.position.set(cx, cy, cz);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = lerp(cam.fov, fov, clamp(dt * 12, 0, 1)); cam.updateProjectionMatrix(); }
    this.updateFog();
    // keep sun shadow box around the player
    if (this.settings.shadows) {
      const sun = this.world.sun;
      sun.position.set(p.x + 46, 82, p.z - 34);
      sun.target.position.set(p.x, 0, p.z);
      sun.target.updateMatrixWorld();
    }
  }

  updateFog() {
    const detail = this.settings.worldDetail ?? 0.62;
    const aerial = this.matchPhase === 'bus' || this.matchPhase === 'skydive' || this.matchPhase === 'glide';
    const baseFar = 950 + detail * 2500;
    const far = aerial ? Math.max(4200, baseFar * 1.8) : baseFar;
    this.scene.fog.near = far * (detail >= 0.9 ? 0.42 : 0.58); this.scene.fog.far = far;
  }

  update(dt) {
    if (this.shake > 0.05) this.shake *= Math.exp(-7 * dt); else this.shake = 0;
    this.hurtPulse = Math.max(0, this.hurtPulse - dt * 1.5);
    this.hitMarker = Math.max(0, this.hitMarker - dt);
    this.updateBus(dt);
    this.updateStorm(dt);
    if (this.ended) return;
    const p = this.player;
    if (this.matchPhase === 'bus') {
      p.x = this.bus.x; p.z = this.bus.z;
      if (!this.bus.active) this.jumpFromBus();
    } else if (this.matchPhase === 'skydive' || this.matchPhase === 'glide') {
      this.updateDrop(dt);
    }
    if (this.matchPhase === 'play' && !this.ended) this.updatePlayer(dt);
    if (!this.ended) this.updateBots(dt);
    if (this.ended) return;
    this.updateProjectiles(dt); if (this.ended) return;
    this.updateThrown(dt); if (this.ended) return;
    this.updateFireZones(dt); if (this.ended) return;
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.updateStormVisuals();
    this.updateWorldMeshes(dt);
    this.updateCombatUI();
    this.updateWorldUI(dt);
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) { this.hudTimer = 0.08; this.updateHud(); }
    if (this.mapOpen && (this.aggroTick -= dt) <= 0) { this.aggroTick = 0.3; this.drawFullMap(); }
    this.mouse.leftPressed = false;
  }

  updateWorldMeshes(dt) {
    const p = this.player;
    if (this.world.update) this.world.update(this.time, dt);
    // Bus
    const b = this.bus;
    const showBus = b.active || this.matchPhase === 'bus';
    this.busGroup.visible = showBus;
    if (showBus) {
      this.busGroup.position.set(b.x, b.y + Math.sin(this.time * 2) * 0.4, b.z);
      this.busGroup.rotation.y = b.yaw;
      const props = this.busGroup.userData.props || [];
      for (const pr of props) pr.rotation.z = this.time * 28;
    }
    // Player model
    const inBus = this.matchPhase === 'bus';
    this.playerMesh.visible = !inBus && !this.ended;
    if (!inBus) {
      this.playerMesh.position.set(p.x, p.y, p.z);
      // The body swings toward the aim direction instead of snapping with the camera.
      p.bodyYaw = p.bodyYaw === undefined ? this.yaw : p.bodyYaw + angleDiff(this.yaw, p.bodyYaw) * clamp(dt * 11, 0, 1);
      this.playerMesh.rotation.y = p.bodyYaw;
      const sky = this.matchPhase === 'skydive' || this.matchPhase === 'glide';
      this.poseCharacter(p, dt, {
        falling: sky, airborne: this.matchPhase === 'play' && !p.mantle && !p.onGround,
        crouch: p.crouch || 0, sliding: p.slide > 0, mantle: !!p.mantle, landing: p.landing || 0, pitch: this.pitch
      });
    }
    const gliding = this.matchPhase === 'glide';
    this.gliderMesh.visible = gliding;
    if (gliding) {
      this.gliderMesh.position.set(p.x, p.y + 2.62, p.z);
      this.gliderMesh.rotation.y = this.yaw;
      this.gliderMesh.rotation.z = Math.sin(this.time * 2.4) * 0.06;
    }
    // Chests & pickups visibility / glow
    this.chestGlowMat.opacity = 0.22 + 0.12 * Math.sin(this.time * 4);
    const fogFar = this.scene.fog.far;
    const chestRange = Math.min(fogFar, 165);
    for (const c of this.chests) {
      if (!c.group.visible && !c._vis) { /* keep */ }
      c.group.visible = Math.hypot(c.x - this.camera.position.x, c.z - this.camera.position.z) < chestRange;
    }
    const pickupRange = inBus ? 40 : Math.min(70, fogFar);
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      const visible = Math.hypot(pk.x - this.camera.position.x, pk.z - this.camera.position.z) < pickupRange;
      pk.group.visible = visible;
      if (visible) pk.group.position.y = pk.baseY + Math.sin(this.time * 2.4 + pk.phase) * 0.08;
    }
  }

  // ============================================================
  // HELPERS: COLLISION, RANGE AND DROPS
  // ============================================================
  weaponRange(w) { return w.range * 0.062; }
  playerWeaponDef() { const it = this.currentItem(); return it && it.kind === 'weapon' ? WEAPONS[it.weaponId] : null; }
  currentItem() { const p = this.player; return p.selected > 0 ? p.inventory[p.selected - 1] : null; }
  soundForWeapon(w) {
    if (w.projectile) return 'shoot_rocket';
    if (w.class === 'Shotgun') return 'shoot_shotgun';
    if (w.class === 'SMG') return 'shoot_smg';
    if (w.class === 'Pistol') return 'shoot_pistol';
    if (w.class === 'Sniper Rifle') return 'shoot_sniper';
    return 'shoot_ar';
  }
  dirFromAngles(yaw, pitch) { const cp = Math.cos(pitch); return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp }; }

  collidesAt(x, z, r, feetY = 0) {
    if (Math.hypot(x, z) > coastRadiusAt(x, z) - 14 - r) return true;
    for (const b of this.world.buildings) {
      if (Math.abs(x - b.x) < b.hx + r && Math.abs(z - b.z) < b.hz + r) return true;
    }
    for (const h of this.world.harvestables) {
      if (!h.alive) continue;
      const dx = x - h.x, dz = z - h.z, rr = h.r + r;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    for (const s of this.structures.values()) {
      if (s.kind === 'wall') {
        if (s.edit === 'door') continue;
        // A wall only blocks bodies that overlap its height range.
        if (s.y + H <= feetY + 0.35 || s.y >= feetY + 1.85) continue;
        if (s.orient === 'v') { if (Math.abs(x - s.gx * CELL) < r + 0.2 && z > s.gz * CELL - r && z < (s.gz + 1) * CELL + r) return true; }
        else { if (Math.abs(z - s.gz * CELL) < r + 0.2 && x > s.gx * CELL - r && x < (s.gx + 1) * CELL + r) return true; }
      } else if (s.kind === 'cone') {
        if (s.y + CONE_H <= feetY + 0.35 || s.y >= feetY + 1.85) continue;
        const cx = (s.gx + 0.5) * CELL, cz = (s.gz + 0.5) * CELL;
        if (Math.abs(x - cx) < CELL * 0.5 + r && Math.abs(z - cz) < CELL * 0.5 + r) return true;
      }
    }
    return false;
  }

  moveEntity(e, dx, dz) {
    const feet = e.y || 0;
    if (e.isPlayer) { e.blockedX = false; e.blockedZ = false; }
    if (dx) {
      const nx = e.x + dx;
      if (!this.collidesAt(nx, e.z, e.r, feet) && !this.walkBlockedByBuild(nx, e.z, e.r, feet)) e.x = nx;
      else if (e.isPlayer) { e.vx = 0; e.blockedX = true; }
    }
    if (dz) {
      const nz = e.z + dz;
      if (!this.collidesAt(e.x, nz, e.r, feet) && !this.walkBlockedByBuild(e.x, nz, e.r, feet)) e.z = nz;
      else if (e.isPlayer) { e.vz = 0; e.blockedZ = true; }
    }
    const d = Math.hypot(e.x, e.z), maxR = coastRadiusAt(e.x, e.z) - 20;
    if (d > maxR) { e.x *= maxR / d; e.z *= maxR / d; }
  }

  // Highest floor or ramp surface under (x, z) that is not above maxY.
  surfaceAt(x, z, maxY, r = 0.28) {
    let best = 0;
    for (const s of this.structures.values()) {
      if (s.kind === 'floor') {
        const top = s.y + 0.12;
        if (top > maxY + 1e-4 || top <= best) continue;
        const x0 = s.gx * CELL, z0 = s.gz * CELL;
        if (x > x0 - r * 0.5 && x < x0 + CELL + r * 0.5 && z > z0 - r * 0.5 && z < z0 + CELL + r * 0.5) best = top;
      } else if (s.kind === 'ramp') {
        const x0 = s.gx * CELL, z0 = s.gz * CELL;
        if (x < x0 - r * 0.3 || x > x0 + CELL + r * 0.3 || z < z0 - r * 0.3 || z > z0 + CELL + r * 0.3) continue;
        const cx = x0 + CELL / 2, cz = z0 + CELL / 2, d = rampDirs(s.dir);
        const u = clamp(((x - cx) * d.fx + (z - cz) * d.fz) / CELL + 0.5, 0, 1);
        const top = s.y + u * H;
        if (top > maxY + 1e-4 || top <= best) continue;
        best = top;
      }
    }
    return best;
  }

  // Ramps that are too high to step onto and floors at chest height stop walking (you can still walk under high floors).
  walkBlockedByBuild(x, z, r, feetY) {
    for (const s of this.structures.values()) {
      if (s.kind !== 'ramp' && s.kind !== 'floor') continue;
      const x0 = s.gx * CELL, z0 = s.gz * CELL;
      if (x < x0 + r * 0.25 || x > x0 + CELL - r * 0.25 || z < z0 + r * 0.25 || z > z0 + CELL - r * 0.25) continue;
      if (s.kind === 'ramp') {
        const cx = x0 + CELL / 2, cz = z0 + CELL / 2, d = rampDirs(s.dir);
        const u = clamp(((x - cx) * d.fx + (z - cz) * d.fz) / CELL + 0.5, 0, 1);
        if (s.y + u * H > feetY + STEP_UP) return true;
      } else {
        const top = s.y + 0.12, bottom = s.y - 0.06;
        if (top > feetY + STEP_UP && bottom < feetY + 1.8) return true;
      }
    }
    return false;
  }

  updatePlayerVertical(dt) {
    const p = this.player;
    if (!p.alive || p.mantle) return;
    p.coyote = Math.max(0, (p.coyote || 0) - dt);
    p.jumpBuf = Math.max(0, (p.jumpBuf || 0) - dt);
    if (p.onGround) {
      const surf = this.surfaceAt(p.x, p.z, p.y + STEP_UP);
      if (surf > p.y) p.y = Math.min(surf, p.y + 11 * dt); // smoothly climb ramps and low steps
      if (surf >= p.y - STEP_DOWN) { p.y = surf; p.vy = 0; p.fallPeak = surf; } // stick to ramps and low steps when walking down
      else { p.onGround = false; p.vy = 0; p.fallPeak = p.y; p.coyote = COYOTE_TIME; } // walked off a real edge
    } else {
      p.vy -= GRAVITY * dt;
      const prevY = p.y;
      p.y += p.vy * dt;
      if (p.y > (p.fallPeak || 0)) p.fallPeak = p.y;
      if (p.vy <= 0) {
        const surf = this.surfaceAt(p.x, p.z, prevY + 0.06);
        if (p.y <= surf) {
          const impact = -p.vy, drop = Math.max(0, (p.fallPeak || 0) - surf);
          p.y = surf; p.vy = 0; p.onGround = true; p.fallPeak = surf; p.coyote = 0;
          const hard = impact > 7;
          if (surf > 0.1 || hard) this.dust(p.x, surf + 0.05, p.z, '#e8dcc0', hard ? 7 : 3);
          if (hard || drop > 0.6) {
            p.landing = clamp(impact / 15, 0, 1);
            this.audio.play('land', { volume: clamp(0.2 + impact * 0.03, 0.15, 0.45), minGap: 130 });
          }
          // Fortnite-style fall damage: short drops are safe, long drops hurt.
          if (drop > FALL_SAFE) {
            const dmg = Math.round((drop - FALL_SAFE) * FALL_DMG);
            if (dmg > 0) { this.applyDamage(p, dmg, null, { cause: 'fall' }); if (this.ended || !p.alive) return; }
          }
          // A jump pressed just before landing happens right away (jump buffer).
          if (p.jumpBuf > 0) { this.startPlayerJump(); return; }
        }
      }
      if (p.y < 0) {
        const drop = Math.max(0, p.fallPeak || 0);
        p.y = 0; p.vy = 0; p.onGround = true; p.fallPeak = 0; p.coyote = 0;
        if (drop > FALL_SAFE) {
          const dmg = Math.round((drop - FALL_SAFE) * FALL_DMG);
          if (dmg > 0) { this.applyDamage(p, dmg, null, { cause: 'fall' }); if (this.ended || !p.alive) return; }
        }
        if (p.jumpBuf > 0) { this.startPlayerJump(); return; }
      }
    }
    // Auto-mantle: while in the air next to a ledge, hold forward to climb onto it.
    if (!p.onGround && this.matchPhase === 'play' && this.keys.has(this.binds.forward) && this.tryMantle(false)) return;
  }

  findDropSpot(x, z, idx = 0) {
    const lim = PLAY_RADIUS - 12;
    for (let t = 0; t < 14; t++) {
      const a = (idx * 1.7 + t * 2.1) % TAU, r = t === 0 ? 0 : 0.8 + t * 0.35;
      const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
      if (Math.hypot(tx, tz) < lim && !this.collidesAt(tx, tz, 0.32)) return { x: tx, z: tz };
    }
    const dl = Math.hypot(x, z);
    if (dl > lim) { x *= lim / dl; z *= lim / dl; }
    return { x, z };
  }

  // ============================================================
  // PICKUPS, CHESTS AND INVENTORY
  // ============================================================
  iconTexture(itemId) {
    let tex = this.iconTex.get(itemId);
    if (!tex) {
      const def = ITEMS[itemId];
      const canvas = getItemIcon(def, 192, 108);
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.iconTex.set(itemId, tex);
    }
    return tex;
  }
  iconMaterial(itemId) {
    let mat = this.iconMats.get(itemId);
    if (!mat) { mat = new THREE.SpriteMaterial({ map: this.iconTexture(itemId), transparent: true, depthWrite: false }); this.iconMats.set(itemId, mat); }
    return mat;
  }
  padMaterial(color) {
    let mat = this.padMats.get(color);
    if (!mat) {
      // HDR-bright pad so rare loot beams glow softly through the bloom pass.
      mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.8), transparent: true, opacity: 0.82, depthWrite: false });
      this.padMats.set(color, mat);
    }
    return mat;
  }

  spawnPickup({ kind, itemId = null, ammoType = null, matType = null, count = 1, mag = null, x, z, idx = 0 }) {
    const spot = this.findDropSpot(x, z, idx);
    const g = new THREE.Group();
    const baseY = 1.02;
    g.position.set(spot.x, baseY, spot.z);
    let color = '#ffffff';
    if (kind === 'weapon' || kind === 'heal' || kind === 'throwable') {
      color = rarityOf(ITEMS[itemId].rarity).color;
      const sprite = new THREE.Sprite(this.iconMaterial(itemId));
      sprite.scale.set(1.6, 0.9, 1);
      g.add(sprite);
    } else if (kind === 'ammo') {
      color = AMMO[ammoType].color;
      const box = new THREE.Mesh(UBOX, lam('#3a4a63')); box.scale.set(0.46, 0.3, 0.32); box.position.y = -0.32; g.add(box);
      const band = new THREE.Mesh(UBOX, lam(color)); band.scale.set(0.48, 0.1, 0.34); band.position.y = -0.26; g.add(band);
    } else {
      color = MAT_COLORS_3D[matType];
      const box = new THREE.Mesh(UBOX, lam(color)); box.scale.set(0.5, 0.34, 0.42); box.position.y = -0.32; g.add(box);
      const band = new THREE.Mesh(UBOX, lam('#fff3d6', true, 0.6)); band.scale.set(0.52, 0.08, 0.44); band.position.y = -0.26; g.add(band);
    }
    const pad = new THREE.Mesh(UCYL, this.padMaterial(color));
    pad.scale.set(0.5, 0.025, 0.5); pad.position.y = -baseY + 0.07; g.add(pad);
    this.scene.add(g);
    const pk = { kind, itemId, ammoType, matType, count, mag, x: spot.x, z: spot.z, baseY, group: g, phase: Math.random() * TAU, taken: false };
    this.pickups.push(pk);
    return pk;
  }

  autoPickup() {
    const p = this.player;
    for (const pk of this.pickups) {
      if (pk.taken || (pk.kind !== 'ammo' && pk.kind !== 'mats')) continue;
      const dx = pk.x - p.x, dz = pk.z - p.z;
      if (dx * dx + dz * dz < 1.8 * 1.8) this.pickupItem(pk, true);
    }
  }

  nearestInteractable() {
    const p = this.player;
    if (this.matchPhase !== 'play' || !p.alive || !p.landed) return null;
    let best = null, bestD = 2.9;
    for (const c of this.chests) {
      if (c.opened) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bestD) { bestD = d; best = { kind: 'chest', obj: c }; }
    }
    for (const pk of this.pickups) {
      if (pk.taken || pk.kind === 'ammo' || pk.kind === 'mats') continue;
      const d = Math.hypot(pk.x - p.x, pk.z - p.z);
      if (d < Math.min(bestD, 2.6)) { bestD = d; best = { kind: 'pickup', obj: pk }; }
    }
    return best;
  }

  interact() {
    const p = this.player;
    if (this.matchPhase !== 'play' || !p.alive || !p.landed || p.buildMode) return;
    const near = this.nearestInteractable();
    if (!near) return;
    if (near.kind === 'chest') this.openChest(near.obj);
    else this.pickupItem(near.obj);
  }

  openChest(chest) {
    if (chest.opened) return;
    chest.opened = true; chest.openedAt = this.time;
    chest.lid.rotation.x = -1.05; chest.lid.position.z = 0.24; chest.lid.position.y = 0.82;
    chest.glow.visible = false;
    const p = this.player;
    p.chests += 1;
    this.audio.play('chest', { volume: 0.8, minGap: 150 });
    this.dust(chest.x, 0.8, chest.z, '#ffd23f', 10);
    let tier = 'medium';
    if (chest.poi) { const poi = POIS3.find((q) => q.id === chest.poi); if (poi) tier = poi.tier; }
    else {
      let bestD = Infinity;
      for (const poi of POIS3) { const d = Math.hypot(poi.x - chest.x, poi.z - chest.z); if (d < bestD) { bestD = d; tier = poi.tier; } }
    }
    const pool = CHEST_POOLS[tier] || CHEST_POOLS.medium;
    const wid = pool[Math.floor(Math.random() * pool.length)];
    const w = WEAPONS[wid];
    const aid = CONSUMABLE_DEFS[Math.floor(Math.random() * CONSUMABLE_DEFS.length)].id;
    const adef = ITEMS[aid];
    const mt = MATERIAL_ORDER[Math.floor(Math.random() * 3)];
    const items = [
      { kind: 'weapon', itemId: wid, mag: w.mag },
      { kind: 'ammo', ammoType: w.ammo, count: AMMO[w.ammo].pickup },
      { kind: adef.kind, itemId: aid, count: 1 },
      { kind: 'mats', matType: mt, count: 30 }
    ];
    for (let i = 0; i < items.length; i++) {
      const a = (i / items.length) * TAU + Math.random() * 0.6;
      this.spawnPickup({ ...items[i], x: chest.x + Math.cos(a) * 1.25, z: chest.z + Math.sin(a) * 1.25, idx: i + 1 });
    }
  }

  pickupItem(pk, quiet = false) {
    if (pk.taken) return false;
    const p = this.player;
    const ok = (msg) => { pk.taken = true; pk.group.visible = false; if (!quiet) this.audio.play('pickup', { volume: 0.75, minGap: 50 }); this.hotbarDirty = true; return true; };
    if (pk.kind === 'ammo') {
      const cur = p.ammo[pk.ammoType] || 0;
      if (cur >= 999) return false;
      p.ammo[pk.ammoType] = Math.min(999, cur + pk.count);
      return ok();
    }
    if (pk.kind === 'mats') {
      const cur = p.mats[pk.matType] || 0;
      if (cur >= 999) return false;
      p.mats[pk.matType] = Math.min(999, cur + pk.count);
      return ok();
    }
    if (pk.kind === 'weapon') {
      const w = WEAPONS[pk.itemId];
      let slot = p.inventory.findIndex((it) => !it);
      if (slot < 0) {
        if (p.selected > 0) { slot = p.selected - 1; const old = p.inventory[slot]; this.spawnPickup({ kind: old.kind, itemId: old.weaponId || old.itemId, mag: old.mag, x: p.x - Math.sin(this.yaw) * 0.9, z: p.z + Math.cos(this.yaw) * 0.9, idx: 5 }); }
        else { this.addFloater(p.x, 2.15, p.z, 'INVENTORY FULL', '#ff9b8f', 0.7, 'text'); return false; }
      }
      p.inventory[slot] = { kind: 'weapon', weaponId: pk.itemId, mag: pk.mag ?? w.mag };
      p.ammo[w.ammo] = Math.min(999, (p.ammo[w.ammo] || 0) + w.pickupAmmo);
      ok();
      this.selectSlot(slot + 1, true);
      return true;
    }
    // heal / throwable stacks
    const def = ITEMS[pk.itemId];
    const stack = def.stack || 1;
    let slot = p.inventory.findIndex((it) => it && it.kind === def.kind && it.itemId === pk.itemId && it.count < stack);
    if (slot < 0) {
      slot = p.inventory.findIndex((it) => !it);
      if (slot < 0) { this.addFloater(p.x, 2.15, p.z, 'INVENTORY FULL', '#ff9b8f', 0.7, 'text'); return false; }
      p.inventory[slot] = { kind: def.kind, itemId: pk.itemId, count: Math.min(stack, pk.count || 1) };
    } else {
      p.inventory[slot].count = Math.min(stack, p.inventory[slot].count + (pk.count || 1));
    }
    return ok();
  }

  selectSlot(slot, silent = false) {
    const p = this.player;
    if (slot < 0 || slot > 5) return;
    if (slot > 0 && !p.inventory[slot - 1]) return;
    if (p.selected === slot) return;
    p.selected = slot;
    p.use = null; p.reloading = false; p.reload = null; p.burstLeft = 0; p.autoReload = false;
    if (!silent) this.audio.play('select', { volume: 0.6, minGap: 40 });
    this.hotbarDirty = true;
    this.updateHud(true);
  }

  dropInventorySlot(idx, x, z) {
    const p = this.player;
    const item = p.inventory[idx];
    if (!item) return;
    p.inventory[idx] = null;
    this.spawnPickup({ kind: item.kind, itemId: item.weaponId || item.itemId, mag: item.mag, count: item.count || 1, x, z, idx: 3 });
    if (p.selected === idx + 1) { p.selected = 0; p.use = null; p.reloading = false; p.reload = null; p.burstLeft = 0; }
    this.hotbarDirty = true; this.updateHud(true);
  }

  dropSelected() {
    const p = this.player;
    if (this.matchPhase !== 'play' || !p.alive || p.buildMode) return;
    if (p.selected === 0) { this.callbacks.onMessage?.('Select an item to drop.', 'error'); return; }
    const idx = p.selected - 1;
    this.dropInventorySlot(idx, p.x + Math.sin(this.yaw) * 1.1, p.z + Math.cos(this.yaw) * 1.1);
    this.audio.play('click', { volume: 0.5 });
  }

  // ============================================================
  // PLAYER UPDATE
  // ============================================================
  updatePlayer(dt) {
    const p = this.player, b = this.binds;
    p.cooldown = Math.max(0, p.cooldown - dt); p.buildCd = Math.max(0, p.buildCd - dt); p.slideCd = Math.max(0, p.slideCd - dt); p.throwCd = Math.max(0, p.throwCd - dt); p.supportMsgT = Math.max(0, (p.supportMsgT || 0) - dt);
    p.landing = Math.max(0, p.landing - dt * 3.6);
    // Climbing a ledge: the body follows a short scripted arc.
    if (p.mantle) { this.updateMantle(dt); return; }
    if (Math.abs(p.kx) + Math.abs(p.kz) > 0.08) {
      this.moveEntity(p, p.kx * dt, p.kz * dt);
      const decay = Math.exp(-6.5 * dt); p.kx *= decay; p.kz *= decay;
    } else { p.kx = 0; p.kz = 0; }
    let ix = 0, iz = 0;
    if (this.keys.has(b.forward)) iz += 1;
    if (this.keys.has(b.back)) iz -= 1;
    if (this.keys.has(b.right)) ix += 1;
    if (this.keys.has(b.left)) ix -= 1;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix;
    const ml = Math.hypot(mx, mz);
    const hasInput = ml > 0.01;
    if (hasInput) { mx /= ml; mz /= ml; }
    const crouchHeld = this.keys.has(b.slide);
    if (p.slide > 0) { p.slide -= dt; p.crouch = 1; if (!p.onGround) p.slide = 0; }
    const sliding = p.slide > 0;
    const moving = hasInput && !sliding;
    const sprinting = moving && this.keys.has(b.sprint) && !crouchHeld && !p.use && !p.ads && !p.buildMode;
    p.sprinting = sprinting;
    // Crouch pose: held crouch key on the ground, or an active slide.
    const wantCrouch = sliding ? 1 : (crouchHeld && p.onGround && !sprinting && !p.use && !p.buildMode ? 1 : 0);
    p.crouch += clamp(wantCrouch - p.crouch, -dt * 8, dt * 8);
    let speed = 5.9;
    if (sprinting) speed = 8.0; else if (crouchHeld && p.onGround) speed = CROUCH_SPEED; else if (p.buildMode) speed = 5.3; else if (p.ads) speed *= 0.62; else if (p.use) speed *= 0.5;
    if (p.reloading) speed *= 0.9;
    if (Math.hypot(p.x, p.z) > coastRadiusAt(p.x, p.z) - 70) speed *= 0.7;
    // Momentum: the body speeds up and slows down instead of snapping to a new speed.
    if (sliding) {
      const decay = Math.exp(-0.8 * dt); p.vx *= decay; p.vz *= decay;
    } else if (p.onGround) {
      const tx = moving ? mx * speed : 0, tz = moving ? mz * speed : 0;
      const k = 1 - Math.exp(-(moving ? 24 : 22) * dt);
      p.vx += (tx - p.vx) * k; p.vz += (tz - p.vz) * k;
    } else if (hasInput) {
      // Limited air control: a jump keeps its momentum and steers a little.
      const k = 1 - Math.exp(-3.0 * dt);
      p.vx += (mx * speed - p.vx) * k; p.vz += (mz * speed - p.vz) * k;
    }
    if (Math.abs(p.vx) + Math.abs(p.vz) > 0.02) {
      // Sub-step the move so the body stops tight against walls at any frame rate.
      const mdx = p.vx * dt, mdz = p.vz * dt;
      const steps = Math.min(10, Math.max(1, Math.ceil(Math.hypot(mdx, mdz) / 0.08)));
      for (let i = 0; i < steps; i++) {
        this.moveEntity(p, mdx / steps, mdz / steps);
        if (p.blockedX && p.blockedZ) break;
      }
    }
    // Wall slide: when a wall blocks one axis, keep full speed on the free axis.
    if (p.onGround && moving && !sliding) {
      if (p.blockedZ && Math.abs(mx) > 0.15) { p.vz = 0; p.vx += (Math.sign(mx) * speed - p.vx) * 0.5; }
      else if (p.blockedX && Math.abs(mz) > 0.15) { p.vx = 0; p.vz += (Math.sign(mz) * speed - p.vz) * 0.5; }
    }
    p.groundSpeed = p.onGround ? Math.hypot(p.vx, p.vz) : 0;
    p.moving = (moving || sliding) ? 1 : 0;
    // Footsteps follow the walk cycle.
    if (p.onGround && p.moving) {
      p.stepT = (p.stepT || 0) - dt * clamp(p.groundSpeed / 5.9, 0.45, 1.7);
      if (p.stepT <= 0) { p.stepT = 0.34; this.audio.play('step', { volume: 0.26, minGap: 110 }); }
    }
    if (sliding) {
      p.dustT -= dt;
      if (p.dustT <= 0) { p.dustT = 0.055; this.dust(p.x - (p.vx / 10) * 0.5, p.y + 0.1, p.z - (p.vz / 10) * 0.5, '#efe7d2', 2); }
    } else if (sprinting) {
      p.dustT -= dt;
      if (p.dustT <= 0) { p.dustT = 0.14; this.dust(p.x - mx * 0.5, p.y + 0.12, p.z - mz * 0.5, '#f2ecd9', 2); }
    } else p.dustT = 0;
    this.updatePlayerVertical(dt);
    if (p.use && this.keys.has(b.sprint)) this.cancelUse();
    this.autoPickup();
    this.updateReload(dt);
    if (p.use) this.updateUse(dt);
    if (this.mouse.right && p.use) { this.cancelUse(); this.mouse.right = false; }
    const item = this.currentItem();
    const wdef = this.playerWeaponDef();
    p.ads = !!wdef && this.mouse.right && !p.buildMode && !p.use && !sprinting;
    // Burst fire follow-up shots
    if (p.burstLeft > 0 && !p.reloading) {
      p.burstTimer -= dt;
      let guard = 0;
      while (p.burstLeft > 0 && p.burstTimer <= 0 && guard++ < 3 && !this.ended) {
        const it = p.inventory[p.selected - 1];
        if (!it || it.kind !== 'weapon' || it.mag <= 0) { p.burstLeft = 0; break; }
        const w = WEAPONS[p.burstWeaponId || it.weaponId] || WEAPONS[it.weaponId];
        it.mag -= 1; p.burstLeft -= 1; p.burstTimer += w.burstGap;
        const sp = (p.ads ? w.adsSpread : w.spread) + 0.7;
        for (let i = 0; i < w.pellets && !this.ended; i++) {
          this.fireHitscan(p, w, this.yaw + (Math.random() - 0.5) * 2 * sp * DEG, clamp(this.pitch + (Math.random() - 0.5) * sp * 0.7 * DEG, -1.2, 1.1));
        }
        this.audio.play(this.soundForWeapon(w), { volume: 0.65, minGap: 40 });
        this.pitch = clamp(this.pitch + 0.01, -1.2, 1.1); this.shake = Math.max(this.shake, 0.8);
        this.hotbarDirty = true;
      }
      if (this.ended) return;
      if (p.burstLeft <= 0 && p.autoReload) {
        const it = p.inventory[p.selected - 1];
        if (it && it.kind === 'weapon' && (p.ammo[WEAPONS[it.weaponId].ammo] || 0) > 0) this.startReload();
        p.autoReload = false;
      }
    }
    // Pickaxe swing
    if (p.swingT > 0) {
      p.swingT -= dt;
      if (!p.swingHit && p.swingT <= 0.19) { p.swingHit = true; this.doPickSwing(); if (this.ended) return; }
    }
    if (p.buildMode) this.computeBuildTarget();
    if (this.mouse.leftPressed || this.mouse.left) {
      if (p.buildMode) {
        if (this.mouse.leftPressed || this.settings.turboBuild !== false) this.tryPlaceBuild();
      } else if (p.selected === 0) {
        if (this.mouse.leftPressed && p.swingT <= 0) this.startSwing();
      } else if (item && item.kind === 'weapon') {
        if (this.mouse.leftPressed || (wdef && wdef.auto && this.mouse.left)) this.tryFirePlayer();
      } else if (item && item.kind === 'heal') {
        if (this.mouse.leftPressed) this.startUse();
      } else if (item && item.kind === 'throwable') {
        if (this.mouse.leftPressed && p.throwCd <= 0) this.throwCurrent();
      }
    }
    if (this.ended) return;
  }

  poseCharacter(ent, dt, opts = {}) {
    const c = ent.char;
    if (!c) return;
    const p = ent.isPlayer;
    const falling = !!opts.falling, mantle = !!opts.mantle, sliding = !!opts.sliding, airborne = !!opts.airborne;
    const crouch = opts.crouch || 0;
    const moving = !!ent.moving && !falling && !sliding && !mantle;
    // Foot speed follows the real ground speed so the feet do not slide when walking slowly.
    if (moving) {
      const rate = p ? clamp((ent.groundSpeed || 6) * 1.6, 4.5, 15) : (ent.sprinting ? 12.5 : 9.5) * 0.95;
      ent.walkPhase += dt * rate;
    }
    const sw = moving ? Math.sin(ent.walkPhase) * (p ? clamp(0.35 + (ent.groundSpeed || 6) * 0.055, 0.4, 0.78) : 0.72) : 0;
    const k = clamp(dt * 14, 0, 1);
    // Legs: walk cycle, jump tuck, mantle tuck, slide legs-first, squat when crouched.
    let lL = sw, lR = -sw;
    if (falling) { lL = -0.35; lR = -0.35; }
    else if (mantle) { lL = -0.95; lR = -0.5; }
    else if (sliding) { lL = -1.2; lR = -0.72; }
    else if (airborne) { lL = -0.55; lR = 0.3; }
    else if (crouch > 0.05) { lL = -0.75 * crouch; lR = 0.55 * crouch; }
    c.legL.rotation.x = lerp(c.legL.rotation.x, lL, k);
    c.legR.rotation.x = lerp(c.legR.rotation.x, lR, k);
    let aR = 0.12 + sw * 0.25, aL = 0.12 - sw * 0.25;
    let showGun = false, showPick = false, aim = 0;
    const selItem = p && ent.selected > 0 ? ent.inventory[ent.selected - 1] : null;
    if (falling) { aR = 2.8; aL = 2.8; }
    else if (mantle) { aR = 2.55; aL = 2.2; }
    else if (p) {
      if (ent.use) { aR = 1.05; aL = 1.0; }
      else if (ent.buildMode) { aR = 1.15 + Math.sin(this.time * 6) * 0.05; aL = 0.95; }
      else if (ent.selected === 0) {
        showPick = true;
        aR = 1.05 + (ent.swingT > 0 ? Math.sin(clamp(1 - ent.swingT / 0.38, 0, 1) * Math.PI) * 1.75 : 0);
      } else if (selItem && selItem.kind === 'weapon') {
        showGun = true;
        aR = 1.3 + (ent.reloading ? -0.5 : 0); aL = 1.12 + (ent.reloading ? -0.35 : 0);
        aim = opts.pitch || 0;
      } else if (selItem) { aR = 1.0; aL = 0.95; }
      if (sliding) { aR = Math.max(0.5, aR - 0.45); aL = Math.max(0.45, aL - 0.45); }
      else if (crouch > 0.05) { aR -= 0.15 * crouch; aL -= 0.15 * crouch; }
    } else {
      showGun = true;
      aim = opts.pitch || 0;
      if (ent.reloading) { aR = 0.85; aL = 0.8; }
      else if (ent.combat) { aR = 1.32; aL = 1.12; }
      else { aR = 0.95 + sw * 0.28; aL = 0.95 - sw * 0.28; }
    }
    // Arms and gun follow the aim angle up and down.
    aR -= aim * 0.3; aL -= aim * 0.25;
    c.armR.rotation.x = lerp(c.armR.rotation.x, aR, k);
    c.armL.rotation.x = lerp(c.armL.rotation.x, aL, k);
    c.gun.rotation.x = lerp(c.gun.rotation.x, -aim * 0.7, k);
    c.gun.visible = showGun;
    c.pick.visible = showPick;
    // Whole body: lean back in a slide, squat when crouched, tuck in a jump, squash on landing.
    let tilt = 0, squash = 1;
    if (falling) tilt = -0.22;
    else if (mantle) tilt = -0.18;
    else if (sliding) { tilt = 0.5; squash = 0.62; }
    else if (airborne) tilt = -0.08;
    else if (crouch > 0.02) { squash = 1 - 0.3 * crouch; tilt = -0.12 * crouch; }
    else if (p && moving) tilt = -clamp((ent.groundSpeed || 0) / 8.7, 0, 1) * 0.07; // lean into the run
    const land = opts.landing || 0;
    if (land > 0.02) {
      squash -= 0.14 * land;
      if (!sliding && crouch < 0.05) {
        c.legL.rotation.x = lerp(c.legL.rotation.x, -0.5 * land, k);
        c.legR.rotation.x = lerp(c.legR.rotation.x, -0.5 * land, k);
      }
    }
    c.group.rotation.x = lerp(c.group.rotation.x, tilt, k);
    c.group.scale.y = lerp(c.group.scale.y, squash, k);
  }

  startSwing() {
    const p = this.player;
    p.swingT = 0.38; p.swingHit = false;
    this.audio.play('swing', { volume: 0.55, minGap: 140 });
  }

  doPickSwing() {
    const p = this.player;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let bestB = null, bestBD = 2.8;
    for (const bot of this.bots) {
      if (!bot.alive || !bot.landed) continue;
      if (Math.abs((bot.y || 0) - p.y) > 2.2) continue;
      const dx = bot.x - p.x, dz = bot.z - p.z, d = Math.hypot(dx, dz);
      if (d < bestBD && (dx * fx + dz * fz) / (d || 1) > 0.2) { bestBD = d; bestB = bot; }
    }
    let bestH = null, bestD = 3.3;
    for (const h of this.world.harvestables) {
      if (!h.alive) continue;
      const dx = h.x - p.x, dz = h.z - p.z, raw = Math.hypot(dx, dz), d = raw - h.r;
      if (d > bestD) continue;
      if (raw > 1.0 && (dx * fx + dz * fz) / raw < 0.05) continue;
      bestD = d; bestH = h;
    }
    const s = this.pickStructureInFront(2.5, 1.8);
    if (bestB) {
      this.applyDamage(bestB, 20, p, { cause: 'pickaxe', weaponName: 'Harvesting Tool' });
      if (this.ended) return;
      this.hitMarker = 0.2; this.shake = Math.max(this.shake, 0.8);
      this.audio.play('hit', { volume: 0.7, minGap: 80 });
      this.addParticles(bestB.x, 1.25, bestB.z, '#ffe27a', 4, 2.4, 0.11, 7);
      return;
    }
    if (bestH) {
      bestH.hitsLeft -= 1;
      const give = Math.ceil(bestH.amount / 3);
      p.mats[bestH.matType] = Math.min(999, (p.mats[bestH.matType] || 0) + give);
      const col = bestH.matType === 'wood' ? (bestH.kind === 'tree' ? '#7fbf4a' : '#c98f5b') : bestH.matType === 'brick' ? '#b8b2a8' : '#c9d6e6';
      this.addParticles(bestH.x, 1.0, bestH.z, col, 5, 2.8, 0.13, 8);
      this.addFloater(bestH.x, 2.0, bestH.z, `+${give} ${MATERIALS[bestH.matType].name}`, '#dff3ff', 0.66, 'text', 0.75);
      this.audio.play('harvest', { volume: 0.75, minGap: 90 });
      if (bestH.hitsLeft <= 0) {
        this.world.depleteHarvestable(bestH);
        this.addParticles(bestH.x, 1.25, bestH.z, col, 9, 4.2, 0.17, 9);
        this.audio.play('build_break', { volume: 0.35, minGap: 150 });
      }
      this.hitMarker = 0.14; this.shake = Math.max(this.shake, 0.55);
      this.hotbarDirty = true;
      return;
    }
    if (s) {
      this.damageStructure(s, PICK_STRUCT_DMG, p, { pick: true });
      this.hitMarker = 0.14; this.shake = Math.max(this.shake, 0.55);
    }
  }

  trySlide() {
    const p = this.player;
    if (this.matchPhase !== 'play' || !p.alive || p.mantle || p.slide > 0 || p.slideCd > 0 || p.use || p.buildMode) return;
    // Fortnite slide: crouch while sprinting. A tap of the crouch key slides when you move fast.
    if (!p.onGround) return;
    const sp = Math.hypot(p.vx || 0, p.vz || 0);
    if (sp < 7.2) return;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const slideSpeed = Math.min(12.8, Math.max(sp + 3.0, 10.4));
    p.vx = fx * slideSpeed; p.vz = fz * slideSpeed;
    p.slide = 0.9; p.slideCd = 1.25; p.crouch = 1; p.ads = false; p.sprinting = false;
    this.dust(p.x, p.y + 0.1, p.z, '#e8dcc0', 4);
    this.audio.play('slide', { volume: 0.6, minGap: 120 });
  }

  rampTopAt(s, x, z) {
    const x0 = s.gx * CELL, z0 = s.gz * CELL;
    if (x < x0 || x > x0 + CELL || z < z0 || z > z0 + CELL) return -1;
    const cx = x0 + CELL / 2, cz = z0 + CELL / 2, d = rampDirs(s.dir);
    const u = clamp(((x - cx) * d.fx + (z - cz) * d.fz) / CELL + 0.5, 0, 1);
    return s.y + u * H;
  }

  // Fortnite-style mantle: climb onto a ledge that is in reach (up to ~2.4 m above the feet).
  tryMantle(fromJump) {
    const p = this.player;
    if (!p.alive || p.mantle) return false;
    const base = p.y, maxH = base + MANTLE_MAX;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    // Landing point must sit on the surface and be clear of walls and cones.
    const mkTarget = (tx, tz, top) => {
      const lx = tx + fx * 0.42, lz = tz + fz * 0.42;
      const ltop = this.surfaceAt(lx, lz, maxH + 0.5, 0.2);
      if (ltop < top - 0.15 || ltop > maxH + 0.55) return null;
      if (this.collidesAt(lx, lz, 0.42, ltop) || this.walkBlockedByBuild(lx, lz, 0.42, ltop)) return null;
      return { x: lx, z: lz, y: ltop };
    };
    // Case 1: a fast jump carried the body under the lip of a ledge. Grab the lip behind and pull up.
    const overhead = this.surfaceAt(p.x, p.z, maxH, 0.05);
    if (overhead > base + 0.6) {
      if (overhead > maxH) return false;
      let edgeE = -1;
      for (let e = 0.05; e <= 1.15; e += 0.1) {
        if (this.surfaceAt(p.x - fx * e, p.z - fz * e, maxH, 0.05) < overhead - 0.25) { edgeE = e; break; }
      }
      if (edgeE < 0) return false;
      const lipX = p.x + fx * edgeE, lipZ = p.z + fz * edgeE;
      const tgt = mkTarget(lipX, lipZ, overhead);
      if (!tgt) return false;
      p.mantle = { t: 0, dur: 0.42, grab: true, sx: p.x, sy: base, sz: p.z, gx: lipX - fx * 0.08, gz: lipZ - fz * 0.08, tx: tgt.x, ty: tgt.y, tz: tgt.z };
      p.vx = 0; p.vz = 0; p.vy = 0; p.slide = 0; p.crouch = 0; p.onGround = false; p.fallPeak = tgt.y;
      this.audio.play('jump', { volume: 0.4, minGap: 90 });
      this.dust(lipX, base + 0.1, lipZ, '#efe7d2', 2);
      return true;
    }
    // Case 2: a ledge ahead is within reach.
    let best = null;
    for (const d of [0.75, 1.05, 1.35, 0.5]) {
      for (const side of [0, -0.35, 0.35]) {
        const tx = p.x + fx * d + rx * side, tz = p.z + fz * d + rz * side;
        const top = this.surfaceAt(tx, tz, maxH, 0.2);
        if (top < base + STEP_UP + 0.15 || top > maxH) continue;
        // Skip surfaces that are just a ramp slope you can walk up.
        let slope = false;
        for (const s of this.structures.values()) {
          if (s.kind !== 'ramp') continue;
          const h0 = this.rampTopAt(s, tx, tz);
          if (h0 < 0 || Math.abs(h0 - top) > 0.06) continue;
          if (this.rampTopAt(s, tx - fx * 0.55, tz - fz * 0.55) >= top - 0.9) { slope = true; break; }
        }
        if (slope) continue;
        const tgt = mkTarget(tx, tz, top);
        if (!tgt) continue;
        const score = d + Math.abs(side) * 0.8;
        if (!best || score < best.score) best = { score, x: tgt.x, z: tgt.z, y: tgt.y };
      }
    }
    if (!best) return false;
    p.mantle = { t: 0, dur: fromJump ? MANTLE_TIME : MANTLE_TIME + 0.04, grab: false, sx: p.x, sy: base, sz: p.z, tx: best.x, ty: best.y, tz: best.z };
    p.vx = 0; p.vz = 0; p.vy = 0; p.slide = 0; p.crouch = 0; p.onGround = false; p.fallPeak = best.y;
    this.audio.play('jump', { volume: 0.4, minGap: 90 });
    this.dust(p.x, base + 0.1, p.z, '#efe7d2', 2);
    return true;
  }

  updateMantle(dt) {
    const p = this.player, m = p.mantle;
    m.t += dt;
    const k = clamp(m.t / m.dur, 0, 1);
    if (m.grab) {
      // Snap to the lip, pull up, then step onto the ledge.
      const toLip = 1 - Math.pow(1 - clamp(k / 0.3, 0, 1), 2);
      const up = 1 - Math.pow(1 - clamp((k - 0.16) / 0.56, 0, 1), 3);
      const fwd = 1 - Math.pow(1 - clamp((k - 0.62) / 0.38, 0, 1), 2);
      p.x = lerp(lerp(m.sx, m.gx, toLip), m.tx, fwd);
      p.z = lerp(lerp(m.sz, m.gz, toLip), m.tz, fwd);
      p.y = lerp(m.sy, m.ty, up);
    } else {
      // Pull up first, then step forward onto the ledge.
      const up = 1 - Math.pow(1 - clamp(k / 0.62, 0, 1), 3);
      const fwd = 1 - Math.pow(1 - clamp((k - 0.4) / 0.6, 0, 1), 2);
      p.y = lerp(m.sy, m.ty + 0.05, up) + Math.sin(k * Math.PI) * 0.1;
      p.x = lerp(m.sx, m.tx, fwd); p.z = lerp(m.sz, m.tz, fwd);
    }
    p.moving = 1;
    if (k >= 1) {
      p.x = m.tx; p.z = m.tz; p.y = m.ty; p.mantle = null;
      p.onGround = true; p.vy = 0; p.fallPeak = m.ty; p.vx = 0; p.vz = 0; p.landing = 0.3;
    }
  }

  // ============================================================
  // WEAPONS, RELOAD AND HEALING
  // ============================================================
  startReload() {
    const p = this.player;
    if (p.buildMode || p.burstLeft > 0) return;
    const item = this.currentItem();
    if (!item || item.kind !== 'weapon' || p.reloading) return;
    const w = WEAPONS[item.weaponId];
    if (item.mag >= w.mag) return;
    if ((p.ammo[w.ammo] || 0) <= 0) { this.audio.play('empty', { volume: 0.6, minGap: 240 }); return; }
    p.reloading = true; p.reload = { total: w.reload, timer: w.reload }; p.use = null;
    this.audio.play('reload', { volume: 0.75, minGap: 100 });
  }

  updateReload(dt) {
    const p = this.player;
    if (!p.reloading || !p.reload) return;
    p.reload.timer -= dt;
    if (p.reload.timer > 0) return;
    p.reloading = false; p.reload = null;
    const item = this.currentItem();
    if (!item || item.kind !== 'weapon') return;
    const w = WEAPONS[item.weaponId];
    const need = w.mag - item.mag, take = Math.min(need, p.ammo[w.ammo] || 0);
    item.mag += take; p.ammo[w.ammo] -= take;
    this.audio.play('reload_done', { volume: 0.7, minGap: 100 });
    this.hotbarDirty = true;
  }

  startUse() {
    const p = this.player;
    const item = this.currentItem();
    if (!item || item.kind !== 'heal' || p.use || p.reloading) return;
    const def = CONSUMABLES[item.itemId];
    if (!def) return;
    if (def.heal && p.hp >= (def.healthCap || 100)) { this.addFloater(p.x, 2.2, p.z, 'HEALTH FULL', '#dff3ff', 0.7, 'text'); return; }
    if (def.shield && p.shield >= (def.shieldCap || 100)) { this.addFloater(p.x, 2.2, p.z, 'SHIELD FULL', '#8fe7ff', 0.7, 'text'); return; }
    p.use = { slot: p.selected - 1, itemId: item.itemId, timer: def.useTime, total: def.useTime };
    p.burstLeft = 0; this.audio.play('click', { volume: 0.5, minGap: 80 });
  }

  cancelUse() { const p = this.player; if (p.use) { p.use = null; this.audio.play('click', { volume: 0.4, minGap: 80 }); } }

  updateUse(dt) {
    const p = this.player, u = p.use;
    if (!u) return;
    u.timer -= dt;
    if (u.timer > 0) return;
    const def = CONSUMABLES[u.itemId];
    const item = p.inventory[u.slot];
    p.use = null;
    if (!def || !item || item.itemId !== u.itemId) return;
    if (def.heal) { p.hp = Math.min(def.healthCap || 100, p.hp + def.heal); this.addFloater(p.x, 2.2, p.z, `+${def.heal} HEALTH`, '#7dff9b', 0.85, 'text'); this.audio.play('heal', { volume: 0.8 }); }
    if (def.shield) { p.shield = Math.min(def.shieldCap || 100, p.shield + def.shield); this.addFloater(p.x, 2.2, p.z, `+${def.shield} SHIELD`, '#7fd8ff', 0.85, 'text'); this.audio.play('shield', { volume: 0.8 }); }
    item.count -= 1;
    if (item.count <= 0) {
      p.inventory[u.slot] = null;
      if (p.selected === u.slot + 1) { p.selected = 0; p.reloading = false; p.reload = null; }
    }
    this.hotbarDirty = true; this.updateHud(true);
  }

  throwCurrent() {
    const p = this.player;
    const item = this.currentItem();
    if (!item || item.kind !== 'throwable' || p.throwCd > 0) return;
    const def = CONSUMABLES[item.itemId];
    if (!def) return;
    const yaw = this.yaw, pitch = clamp(this.pitch + 0.2, -0.2, 0.95);
    const dir = this.dirFromAngles(yaw, pitch);
    const sp = def.throwSpeed * 0.032;
    const obj = {
      def, owner: p, itemId: item.itemId, x: p.x + dir.x * 0.7, y: 1.55 + Math.max(0, dir.y) * 0.4, z: p.z + dir.z * 0.7,
      vx: dir.x * sp, vy: dir.y * sp + 2.6, vz: dir.z * sp, fuse: def.fuse, spin: 0
    };
    const color = item.itemId === 'grenade' ? '#4f6b4a' : item.itemId === 'firefly' ? '#ff9a3c' : '#7fd8ff';
    if (!this._thrownGeo) this._thrownGeo = new THREE.SphereGeometry(0.17, 8, 6);
    obj.mesh = new THREE.Mesh(this._thrownGeo, lam(color));
    obj.mesh.position.set(obj.x, obj.y, obj.z);
    this.scene.add(obj.mesh);
    this.thrown.push(obj);
    item.count -= 1;
    if (item.count <= 0) { p.inventory[p.selected - 1] = null; p.selected = 0; }
    p.throwCd = 0.55; p.burstLeft = 0;
    this.audio.play('throw', { volume: 0.75, minGap: 80 });
    this.hotbarDirty = true; this.updateHud(true);
  }

  tryFirePlayer() {
    const p = this.player;
    if (this.ended || p.buildMode || p.burstLeft > 0 || p.cooldown > 0 || p.reloading) return;
    const item = this.currentItem();
    if (!item || item.kind !== 'weapon') return;
    const w = WEAPONS[item.weaponId];
    if (item.mag <= 0) {
      if ((p.ammo[w.ammo] || 0) > 0) this.startReload();
      else { this.audio.play('empty', { volume: 0.6, minGap: 240 }); this.addFloater(p.x, 2.2, p.z, 'NO AMMO', '#ff9b8f', 0.75, 'text'); }
      return;
    }
    item.mag -= 1;
    p.cooldown = 1 / w.fireRate;
    const spread = (p.ads ? w.adsSpread : w.spread) + (p.moving ? (p.ads ? 0.4 : 1.1) : 0);
    if (w.projectile) {
      const yaw = this.yaw + (Math.random() - 0.5) * spread * DEG;
      const pitch = clamp(this.pitch + (Math.random() - 0.5) * spread * 0.4 * DEG, -1.1, 1.0);
      this.spawnProjectile(p, w, yaw, pitch);
    } else {
      for (let i = 0; i < w.pellets; i++) {
        const yaw = this.yaw + (Math.random() - 0.5) * 2 * spread * DEG;
        const pitch = clamp(this.pitch + (Math.random() - 0.5) * 2 * spread * 0.35 * DEG, -1.2, 1.1);
        this.fireHitscan(p, w, yaw, pitch);
        if (this.ended) return;
      }
    }
    this.audio.play(this.soundForWeapon(w), { volume: 0.8, minGap: 45 });
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    this.addParticles(p.x + fx * 0.95, 1.3, p.z + fz * 0.95, '#ffe08a', w.pellets > 1 ? 3 : 2, 1.8, 0.09, 1);
    const kick = (w.class === 'Shotgun' ? 0.028 : w.class === 'Sniper Rifle' ? 0.03 : 0.006 + w.spread * 0.0012) * (p.ads ? 0.7 : 1);
    this.pitch = clamp(this.pitch + kick, -1.2, 1.1);
    this.yaw += (Math.random() - 0.5) * kick * 0.5;
    this.shake = Math.max(this.shake, w.class === 'Shotgun' ? 2.2 : w.class === 'Sniper Rifle' ? 2.4 : 0.8);
    if (w.burst > 1) { p.burstLeft = w.burst - 1; p.burstTimer = w.burstGap; p.burstWeaponId = w.id; p.autoReload = item.mag <= 0; }
    else if (item.mag <= 0 && (p.ammo[w.ammo] || 0) > 0) this.startReload();
    this.hotbarDirty = true;
  }

  fireHitscan(shooter, w, yaw, pitch) {
    if (this.ended) return;
    const dir = this.dirFromAngles(yaw, pitch);
    const hl = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / hl, dz = dir.z / hl;
    const range = this.weaponRange(w);
    const slope = dir.y / hl;
    const ox = shooter.x + dx * 0.55, oz = shooter.z + dz * 0.55;
    const oy = (shooter.y || 0) + 1.3;
    const hit = this.traceShot(ox, oz, dx, dz, range, shooter, oy, slope);
    const hx = ox + dx * hit.t, hz = oz + dz * hit.t;
    const hy = clamp(oy + slope * hit.t, 0.06, 60);
    if (hit.kind === 'entity') {
      const e = hit.entity;
      const hadShield = e.shield > 0;
      this.applyDamage(e, w.damage, shooter, { cause: 'weapon', weaponName: w.name, knock: w.pellets > 1 ? 1.6 : w.class === 'Sniper Rifle' ? 8.5 : w.class === 'Shotgun' ? 6.5 : 2.8 });
      if (this.ended) return;
      if (shooter.isPlayer) {
        this.hitMarker = 0.22;
        this.audio.play(hadShield ? 'hit_shield' : 'hit', { volume: 0.6, minGap: 35 });
      }
      this.addParticles(hx, clamp(hy, (e.y || 0) + 0.3, (e.y || 0) + 1.9), hz, '#ffffff', 2, 2.2, 0.09, 5);
    } else if (hit.kind === 'wall') {
      const s = hit.structure;
      this.damageStructure(s, w.damage * 0.65, shooter, { silent: true });
      this.addParticles(hx, clamp(hy, s.y + 0.15, s.y + WALL_H - 0.15), hz, MATERIALS[s.material].light, 3, 2.4, 0.11, 7);
    } else if (hit.kind === 'building') {
      this.addParticles(hx, clamp(hy, 0.2, hit.h || 4), hz, '#dfe7f2', 3, 2.2, 0.1, 7);
    }
    if (w.pellets === 1 || Math.random() < 0.45) {
      const mx = shooter.x + dx * 0.85, mz = shooter.z + dz * 0.85;
      this.spawnTracer(mx, oy - 0.02, mz, hx, Math.max(0.1, hy), hz, shooter.isPlayer ? '#ffe9a8' : '#ff9f8a', shooter.isPlayer);
    }
  }

  traceShot(ox, oz, dx, dz, range, shooter, oy = 1.3, slope = 0) {
    let bestT = range, res = { kind: 'none', t: range };
    const ex = ox + dx * range, ez = oz + dz * range;
    for (const b of this.world.buildings) {
      const t = segAabb2D(ox, oz, ex, ez, b.x - b.hx, b.z - b.hz, b.x + b.hx, b.z + b.hz);
      if (t !== null) { const d = t * range, yAt = oy + slope * d; if (d < bestT && yAt >= -0.1 && yAt <= b.h + 0.25) { bestT = d; res = { kind: 'building', t: d, h: b.h }; } }
    }
    for (const s of this.structures.values()) {
      if (s.kind !== 'wall' || s.edit !== 'solid') continue;
      const seg = wallSeg(s);
      const r = segSeg2D(ox, oz, ex, ez, seg[0], seg[1], seg[2], seg[3]);
      if (r) {
        const d = r.t * range, yAt = oy + slope * d;
        if (d < bestT && yAt >= s.y - 0.06 && yAt <= s.y + H + 0.06) { bestT = d; res = { kind: 'wall', t: d, structure: s }; }
      }
    }
    for (const e of this.ids.values()) {
      if (!e.alive || !e.landed || e === shooter) continue;
      if (shooter.isPlayer && e.isPlayer) continue;
      const rx = e.x - ox, rz = e.z - oz;
      const proj = rx * dx + rz * dz;
      if (proj < 0.2 || proj - 0.75 > bestT) continue;
      const perp2 = rx * rx + rz * rz - proj * proj;
      const rr = e.isPlayer ? 0.68 : 0.74;
      if (perp2 <= rr * rr) {
        const d = Math.max(0.2, proj - Math.sqrt(Math.max(0, rr * rr - perp2)));
        const yAt = oy + slope * d;
        if (d < bestT && yAt >= (e.y || 0) - 0.35 && yAt <= (e.y || 0) + 2.05) { bestT = d; res = { kind: 'entity', t: d, entity: e }; }
      }
    }
    return res;
  }

  losClear(x1, z1, x2, z2, y1 = 0, y2 = 0) {
    for (const b of this.world.buildings) {
      if (segAabb2D(x1, z1, x2, z2, b.x - b.hx, b.z - b.hz, b.x + b.hx, b.z + b.hz) !== null) return false;
    }
    const ha = y1 + 1.25, hb = y2 + 1.05;
    for (const s of this.structures.values()) {
      if (s.kind !== 'wall' || s.edit !== 'solid') continue;
      const g = wallSeg(s);
      const r = segSeg2D(x1, z1, x2, z2, g[0], g[1], g[2], g[3]);
      if (!r) continue;
      const yAt = ha + (hb - ha) * clamp(r.t, 0, 1);
      if (yAt >= s.y - 0.1 && yAt <= s.y + H + 0.1) return false;
    }
    return true;
  }

  addFloater(x, y, z, text, color, size = 1, kind = 'text', life = 0.85) {
    if (kind === 'damage' && this.settings.damageNumbers === false) return;
    const el = document.createElement('span');
    el.className = 'dmg-num' + (kind === 'damage' ? ' dmg-hit' : '');
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `${Math.round(20 * size)}px`;
    this.el['world-ui']?.appendChild(el);
    this.floaters.push({ x, y, z, text, color, size, kind, life, maxLife: life, rise: 0, el });
    if (this.floaters.length > 40) { const old = this.floaters.shift(); old.el?.remove(); }
  }

  // ============================================================
  // DAMAGE, ELIMINATIONS AND FEED
  // ============================================================
  applyDamage(target, amount, owner, opts = {}) {
    if (!target || !target.alive || this.ended) return 0;
    let dmg = Math.max(1, Math.round(amount));
    if (owner && !owner.isPlayer && !target.isPlayer) dmg = Math.max(1, Math.round(dmg * BOT_DAMAGE_FACTOR));
    const hpBefore = target.hp;
    let remaining = dmg, absorbed = 0;
    if (target.shield > 0) { absorbed = Math.min(target.shield, remaining); target.shield -= absorbed; remaining -= absorbed; }
    if (remaining > 0) target.hp = Math.max(0, target.hp - remaining);
    const hpLost = hpBefore - target.hp, dealt = absorbed + hpLost;
    if (dealt <= 0) return 0;
    target.lastDamageTime = this.time; target.hitFlash = 0.2;
    // Bullet hits push the body a little along the shot line.
    if (opts.knock && owner && owner !== target) {
      const kdx = target.x - owner.x, kdz = target.z - owner.z, kdl = Math.hypot(kdx, kdz) || 1;
      const kk = opts.knock * (target.isPlayer ? 0.55 : 1);
      target.kx = (target.kx || 0) + (kdx / kdl) * kk; target.kz = (target.kz || 0) + (kdz / kdl) * kk;
    }
    if (owner && owner.isPlayer && owner !== target) owner.damageDealt = (owner.damageDealt || 0) + dealt;
    if (!target.isPlayer) {
      target.showBar = 4.5;
      if (owner && owner.alive && owner !== target) { target.aggroId = owner.id; target.aggroT = 6; }
    }
    if (opts.showNumber !== false) {
      const shieldOnly = absorbed > 0 && hpLost === 0;
      const color = target.isPlayer ? (shieldOnly ? '#8fe7ff' : '#ff9b8f') : owner && owner.isPlayer ? (shieldOnly ? '#8fe7ff' : '#ffe27a') : '#ffffff';
      this.addFloater(target.x + (Math.random() - 0.5) * 0.4, 2.05 + Math.random() * 0.25, target.z, String(dealt), color, opts.aoe ? 1.22 : 1, 'damage');
    }
    if (target.isPlayer) {
      this.hurtPulse = Math.max(this.hurtPulse, Math.min(1, 0.32 + dealt / 65));
      this.shake = Math.max(this.shake, clamp(dealt * 0.1, 1.2, 6));
      if (opts.cause === 'storm') this.audio.play('storm_warn', { volume: 0.45, minGap: 800 });
      else this.audio.play('hurt', { volume: 0.6, minGap: 95 });
    }
    if (target.hp <= 0) { this.eliminateEntity(target, owner, opts); return dealt; }
    if (!target.isPlayer && owner && owner.alive && owner !== target && opts.cause !== 'storm' && opts.cause !== 'fire') {
      if (target.lastBuildWall === undefined) target.lastBuildWall = -9;
      if (this.time - target.lastBuildWall > 2.6 && target.mats >= BUILD_COST && Math.random() < 0.55) {
        target.lastBuildWall = this.time;
        this.botBuildWall(target, owner);
      }
    }
    return dealt;
  }

  eliminateEntity(target, owner, opts = {}) {
    if (!target.alive || this.ended) return;
    target.alive = false; target.hp = 0; target.shield = 0; target.eliminatedAt = this.time;
    this.aliveCount = Math.max(0, this.aliveCount - 1);
    const credit = owner && owner !== target && opts.cause !== 'storm' ? owner : null;
    let action;
    if (opts.cause === 'storm') action = 'Storm';
    else if (opts.cause === 'fall') action = 'Fall';
    else if (opts.weaponName) action = opts.weaponName;
    else if (opts.cause === 'fire') action = 'Firefly Jar';
    else if (opts.cause === 'pickaxe') action = 'Harvesting Tool';
    else if (credit && !credit.isPlayer && credit.weaponId) action = WEAPONS[credit.weaponId].name;
    else action = 'Eliminated';
    if (credit) { credit.kills = (credit.kills || 0) + 1; credit.killStreak = (credit.killStreak || 0) + 1; }
    this.addFeed(credit ? credit.name : null, action, target.name);
    if (target.isPlayer) {
      this.killerName = credit ? credit.name : action;
      this.playerMesh.visible = false;
      this.endMatch('eliminated', { killerName: this.killerName, action });
      return;
    }
    this.startRagdoll(target, owner, opts);
    if (target.tagEl) target.tagEl.classList.add('hidden');
    this.addParticles(target.x, 1.1, target.z, '#ffffff', 8, 3.4, 0.15, 6);
    this.dropBotLoot(target);
    if (credit && credit.isPlayer) {
      this.addFloater(target.x, 2.5, target.z, 'ELIMINATED', '#ffd23f', 1.35, 'text', 1.1);
      this.audio.play('elim', { volume: 0.8 });
      this.shake = Math.max(this.shake, 3.5);
      this.hitMarker = 0.28;
    }
    this.checkWin();
  }

  // Eliminated bots tumble through the air before they drop out of sight.
  startRagdoll(bot, owner, opts = {}) {
    if (!bot.group) return;
    const c = bot.char;
    if (c) {
      c.armR.rotation.x = 2.5; c.armL.rotation.x = 2.1; c.legL.rotation.x = -0.7; c.legR.rotation.x = 0.45;
      c.group.scale.y = 1; c.group.rotation.x = 0; c.gun.visible = false; c.pick.visible = false;
    }
    let dx = 0, dz = 0;
    if (owner && owner !== bot) { const ax = bot.x - owner.x, az = bot.z - owner.z, dl = Math.hypot(ax, az) || 1; dx = ax / dl; dz = az / dl; }
    else { const a = Math.random() * TAU; dx = Math.cos(a); dz = Math.sin(a); }
    const power = opts.cause === 'explosive' ? 6.2 : opts.weaponName && /Sniper|Shotgun|Scatter|Hand Cannon/i.test(opts.weaponName) ? 4.6 : 3.2;
    this.ragdolls.push({
      bot, group: bot.group, floor: bot.y || 0, t: 0, bounces: 0,
      vx: dx * power + (bot.kx || 0) * 0.3, vz: dz * power + (bot.kz || 0) * 0.3,
      vy: opts.cause === 'explosive' ? 5.6 : 3.4,
      rx: (Math.random() - 0.5) * 7 - 2.2, rz: (Math.random() - 0.5) * 6
    });
  }

  dropBotLoot(bot) {
    const w = WEAPONS[bot.weaponId];
    this.spawnPickup({ kind: 'weapon', itemId: bot.weaponId, mag: w.mag, x: bot.x, z: bot.z, idx: 0 });
    this.spawnPickup({ kind: 'ammo', ammoType: w.ammo, count: AMMO[w.ammo].pickup, x: bot.x + 0.5, z: bot.z + 0.3, idx: 1 });
    const utilId = CONSUMABLE_DEFS[Math.floor(Math.random() * CONSUMABLE_DEFS.length)].id;
    const def = ITEMS[utilId];
    this.spawnPickup({ kind: def.kind, itemId: utilId, count: 1, x: bot.x - 0.5, z: bot.z + 0.4, idx: 2 });
    const mt = MATERIAL_ORDER[Math.floor(Math.random() * MATERIAL_ORDER.length)];
    this.spawnPickup({ kind: 'mats', matType: mt, count: 20, x: bot.x, z: bot.z + 0.7, idx: 3 });
  }

  addFeed(killerName, action, victimName) {
    this.feed.unshift({ killerName: killerName || '', action, victimName, t: this.time });
    if (this.feed.length > 5) this.feed.length = 5;
    this.feedDirty = true;
  }

  checkWin() {
    if (!this.ended && this.matchPhase === 'play' && this.player.alive && this.aliveCount <= 1) this.endMatch('win', {});
  }

  // ============================================================
  // 3D BUILDING
  // ============================================================
  toggleBuild() {
    const p = this.player;
    if (this.matchPhase !== 'play' || !p.alive) return;
    p.buildMode = !p.buildMode;
    p.use = null; p.reloading = false; p.reload = null; p.burstLeft = 0; p.ads = false;
    if (p.buildMode) this.computeBuildTarget();
    if (this.ghostGroup) this.ghostGroup.visible = p.buildMode;
    this.audio.play('click', { volume: 0.6 });
    this.updateHud(true);
  }

  enterBuild(piece) {
    const p = this.player;
    if (this.matchPhase !== 'play' || !p.alive) return;
    p.buildMode = true; p.buildPiece = piece;
    p.use = null; p.reloading = false; p.reload = null; p.burstLeft = 0;
    this.computeBuildTarget();
    if (this.ghostGroup) this.ghostGroup.visible = true;
    this.audio.play('select', { volume: 0.5, minGap: 50 });
    this.updateHud(true);
  }

  cycleMaterial() {
    const p = this.player;
    p.buildMat = MATERIAL_ORDER[(MATERIAL_ORDER.indexOf(p.buildMat) + 1) % MATERIAL_ORDER.length];
    this.audio.play('click', { volume: 0.5 });
    this.updateHud(true);
  }

  computeWallTarget(px, pz, fx, fz, reach = 2.9) {
    const pcx = Math.floor(px / CELL), pcz = Math.floor(pz / CELL);
    const tx = px + fx * reach, tz = pz + fz * reach;
    const acx = Math.floor(tx / CELL), acz = Math.floor(tz / CELL);
    let orient, gx, gz;
    if (acx === pcx && acz === pcz) {
      if (Math.abs(fx) >= Math.abs(fz)) { orient = 'v'; gx = fx > 0 ? pcx + 1 : pcx; gz = pcz; }
      else { orient = 'h'; gx = pcx; gz = fz > 0 ? pcz + 1 : pcz; }
    } else {
      const dx = acx - pcx, dz = acz - pcz;
      if (Math.abs(dx) >= Math.abs(dz)) { orient = 'v'; gx = dx > 0 ? pcx + 1 : pcx; gz = pcz; }
      else { orient = 'h'; gx = pcx; gz = dz > 0 ? pcz + 1 : pcz; }
    }
    return {
      kind: 'wall', orient, gx, gz, level: 0, y: 0, key: wallKey(orient, gx, gz),
      x: orient === 'v' ? gx * CELL : (gx + 0.5) * CELL,
      z: orient === 'v' ? (gz + 0.5) * CELL : gz * CELL
    };
  }

  validateBuild(t, piece, mat, matsLeft) {
    if (this.structures.has(t.key)) return { valid: false, reason: 'occupied' };
    if (matsLeft < BUILD_COST) return { valid: false, reason: 'materials' };
    const lvl = t.level || 0;
    if (lvl > MAX_BUILD_LEVEL) return { valid: false, reason: 'height' };
    if (Math.hypot(t.x, t.z) > PLAY_RADIUS - 6) return { valid: false, reason: 'zone' };
    const y0 = lvl * H, y1 = y0 + H;
    const entInBand = (e) => (e.y || 0) < y1 - 0.15 && (e.y || 0) + 1.8 > y0 + 0.15;
    if (piece === 'wall') {
      const seg = wallSeg(t);
      if (lvl === 0) {
        for (const b of this.world.buildings) {
          if (segAabb2D(seg[0], seg[1], seg[2], seg[3], b.x - b.hx - 0.12, b.z - b.hz - 0.12, b.x + b.hx + 0.12, b.z + b.hz + 0.12) !== null) return { valid: false, reason: 'blocked' };
        }
        for (const h of this.world.harvestables) {
          if (h.alive && pointSegDist2(h.x, h.z, seg[0], seg[1], seg[2], seg[3]) < (h.r + 0.22) * (h.r + 0.22)) return { valid: false, reason: 'blocked' };
        }
      }
      for (const e of this.ids.values()) {
        if (e.alive && e.landed && entInBand(e) && pointSegDist2(e.x, e.z, seg[0], seg[1], seg[2], seg[3]) < 0.85 * 0.85) return { valid: false, reason: 'blocked' };
      }
    } else if (piece === 'cone') {
      const x0 = t.gx * CELL, z0 = t.gz * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
      if (lvl === 0) {
        for (const b of this.world.buildings) {
          if (b.x + b.hx + 0.15 > x0 && b.x - b.hx - 0.15 < x1 && b.z + b.hz + 0.15 > z0 && b.z - b.hz - 0.15 < z1) return { valid: false, reason: 'blocked' };
        }
        for (const h of this.world.harvestables) {
          if (h.alive && h.x > x0 - h.r - 0.15 && h.x < x1 + h.r + 0.15 && h.z > z0 - h.r - 0.15 && h.z < z1 + h.r + 0.15) return { valid: false, reason: 'blocked' };
        }
      }
      for (const e of this.ids.values()) {
        if (e.alive && e.landed && entInBand(e) && e.x > x0 - 0.8 && e.x < x1 + 0.8 && e.z > z0 - 0.8 && e.z < z1 + 0.8) return { valid: false, reason: 'blocked' };
      }
    }
    // Fortnite rule: a new piece must touch the ground or an existing supported piece, or it falls.
    if (!this.hasSupportFor(t, piece)) return { valid: false, reason: 'support' };
    return { valid: true, reason: '' };
  }

  // Aim from the camera at the world and return the first surface hit (ground, town buildings or builds).
  rayTarget(ox, oy, oz, dx, dy, dz, maxT) {
    let best = null;
    const consider = (t, kind, structure) => {
      if (t === null || t <= 0.05 || t >= maxT) return;
      if (!best || t < best.t) best = { t, kind, structure, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t };
    };
    if (dy < -1e-4) {
      const t = -oy / dy;
      if (t > 0.05 && t < maxT) {
        const px = ox + dx * t, pz = oz + dz * t;
        if (Math.hypot(px, pz) < coastRadiusAt(px, pz) - 10) consider(t, 'ground', null);
      }
    }
    for (const b of this.world.buildings) {
      consider(this.rayBox({ x0: b.x - b.hx, x1: b.x + b.hx, z0: b.z - b.hz, z1: b.z + b.hz, y0: 0, y1: b.h }, ox, oy, oz, dx, dy, dz, maxT), 'building', null);
    }
    for (const s of this.structures.values()) {
      if (s.kind === 'wall') {
        if (s.orient === 'v') {
          const c = s.gx * CELL;
          if (Math.abs(dx) < 1e-6) continue;
          const t = (c - ox) / dx; if (t <= 0.05 || t >= maxT) continue;
          const py = oy + dy * t, pz = oz + dz * t;
          if (py >= s.y - 0.05 && py <= s.y + H + 0.05 && pz >= s.gz * CELL - 0.05 && pz <= (s.gz + 1) * CELL + 0.05) consider(t, 'structure', s);
        } else {
          const c = s.gz * CELL;
          if (Math.abs(dz) < 1e-6) continue;
          const t = (c - oz) / dz; if (t <= 0.05 || t >= maxT) continue;
          const py = oy + dy * t, px = ox + dx * t;
          if (py >= s.y - 0.05 && py <= s.y + H + 0.05 && px >= s.gx * CELL - 0.05 && px <= (s.gx + 1) * CELL + 0.05) consider(t, 'structure', s);
        }
      } else if (s.kind === 'floor') {
        if (Math.abs(dy) < 1e-6) continue;
        const t = (s.y + 0.12 - oy) / dy; if (t <= 0.05 || t >= maxT) continue;
        const px = ox + dx * t, pz = oz + dz * t;
        if (px >= s.gx * CELL - 0.02 && px <= (s.gx + 1) * CELL + 0.02 && pz >= s.gz * CELL - 0.02 && pz <= (s.gz + 1) * CELL + 0.02) consider(t, 'structure', s);
      } else if (s.kind === 'ramp') {
        const cx = (s.gx + 0.5) * CELL, cz = (s.gz + 0.5) * CELL, d = rampDirs(s.dir), k = H / CELL;
        const nx = -k * d.fx, ny = 1, nz = -k * d.fz;
        const den = dx * nx + dy * ny + dz * nz;
        if (den > -1e-5) continue;
        const t = ((cx - ox) * nx + (s.y + H * 0.5 - oy) * ny + (cz - oz) * nz) / den;
        if (t <= 0.05 || t >= maxT) continue;
        const px = ox + dx * t, pz = oz + dz * t;
        if (px >= s.gx * CELL - 0.05 && px <= (s.gx + 1) * CELL + 0.05 && pz >= s.gz * CELL - 0.05 && pz <= (s.gz + 1) * CELL + 0.05) consider(t, 'structure', s);
      } else if (s.kind === 'cone') {
        const b = { x0: s.gx * CELL, x1: (s.gx + 1) * CELL, z0: s.gz * CELL, z1: (s.gz + 1) * CELL, y0: s.y, y1: s.y + 2.35 };
        consider(this.rayBox(b, ox, oy, oz, dx, dy, dz, maxT), 'structure', s);
      }
    }
    return best || { kind: 'none', t: maxT, x: ox + dx * maxT, y: oy + dy * maxT, z: oz + dz * maxT };
  }

  rayBox(b, ox, oy, oz, dx, dy, dz, maxT) {
    let tmin = 0, tmax = maxT;
    const axes = [[ox, dx, b.x0, b.x1], [oy, dy, b.y0, b.y1], [oz, dz, b.z0, b.z1]];
    for (const [o, d, lo, hi] of axes) {
      if (Math.abs(d) < 1e-8) { if (o < lo || o > hi) return null; }
      else {
        let t1 = (lo - o) / d, t2 = (hi - o) / d;
        if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    return tmin;
  }

  computeBuildTarget() {
    const p = this.player;
    if (!p.buildMode) { if (this.ghostGroup) this.ghostGroup.visible = false; return; }
    const piece = p.buildPiece;
    const dir = this.dirFromAngles(this.yaw, this.pitch);
    const cam = this.camera.position;
    const hit = this.rayTarget(cam.x, cam.y, cam.z, dir.x, dir.y, dir.z, BUILD_REACH);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const hs = hit.kind === 'structure' ? hit.structure : null;
    let lvl = clamp(Math.round((hit.y - 0.12) / H), 0, MAX_BUILD_LEVEL);
    let ax = hit.x, az = hit.z;
    if (hit.kind === 'none' || hit.kind === 'building') {
      lvl = clamp(Math.round(p.y / H), 0, MAX_BUILD_LEVEL);
      ax = p.x + fx * 3.0; az = p.z + fz * 3.0;
    } else if (hs && hs.kind === 'wall') {
      // Pick the cell on the player's side of the wall face that was hit.
      if (hs.orient === 'v') ax = hit.x - Math.sign(hit.x - p.x || 1) * 0.24;
      else az = hit.z - Math.sign(hit.z - p.z || 1) * 0.24;
    }
    let t;
    if (piece === 'wall') {
      const reach = clamp(Math.hypot(ax - p.x, az - p.z), 0.7, CELL * 1.05);
      t = this.computeWallTarget(p.x, p.z, fx, fz, reach);
      t.level = lvl; t.y = lvl * H; t.key = wallKey(t.orient, t.gx, t.gz, lvl);
    } else {
      let gx = Math.floor(ax / CELL), gz = Math.floor(az / CELL);
      // Aiming at a piece of the same kind moves the new piece one tile forward, as in Fortnite.
      if (hs && hs.kind === piece && hs.level === lvl) {
        if (Math.abs(fx) >= Math.abs(fz)) gx += Math.sign(fx) || 1; else gz += Math.sign(fz) || 1;
      } else if (hs && hs.kind === 'ramp' && lvl === hs.level + 1) {
        // Aiming at the top of a ramp puts the next piece beyond the high edge.
        const rd = rampDirs(hs.dir);
        gx += Math.round(rd.fx); gz += Math.round(rd.fz);
      }
      t = {
        kind: piece, gx, gz, level: lvl, y: lvl * H, key: cellKey(piece, gx, gz, lvl),
        x: (gx + 0.5) * CELL, z: (gz + 0.5) * CELL, dir: Math.round(this.yaw / (Math.PI / 2))
      };
    }
    const v = this.validateBuild(t, piece, p.buildMat, p.mats[p.buildMat] || 0);
    p.buildTargetInfo = { target: t, piece, valid: v.valid, reason: v.reason };
    if (!this.ghostGroup) this.createGhost();
    this.updateGhost(p.buildTargetInfo);
  }

  createGhost() {
    const mat = new THREE.MeshBasicMaterial({ color: '#5dff8a', transparent: true, opacity: 0.42, depthWrite: false });
    const g = new THREE.Group();
    const box = new THREE.Mesh(UBOX, mat), cone = new THREE.Mesh(UCONE4, mat);
    g.add(box); g.add(cone);
    this.ghostGroup = g; this.ghostBox = box; this.ghostCone = cone; this.ghostMat = mat;
    this.scene.add(g);
  }

  updateGhost(info) {
    const g = this.ghostGroup;
    if (!g) return;
    g.visible = true;
    const t = info.target, box = this.ghostBox, cone = this.ghostCone;
    const soft = info.reason === 'materials' || info.reason === 'support';
    this.ghostMat.color.set(info.valid ? '#5dff8a' : soft ? '#ffb347' : '#ff6b6b');
    g.position.set(t.x, (t.level || 0) * H, t.z);
    box.rotation.set(0, 0, 0); box.visible = true; cone.visible = false;
    if (t.kind === 'wall') {
      if (t.orient === 'v') box.scale.set(0.26, WALL_H, CELL); else box.scale.set(CELL, WALL_H, 0.26);
      box.position.set(0, WALL_H / 2, 0);
      g.rotation.y = 0;
    } else if (t.kind === 'floor') {
      box.scale.set(CELL, 0.2, CELL); box.position.set(0, 0.03, 0);
      g.rotation.y = 0;
    } else if (t.kind === 'ramp') {
      g.rotation.y = (t.dir || 0) * Math.PI / 2;
      box.scale.set(CELL * 0.92, 0.16, RAMP_LEN); box.position.set(0, H / 2 + 0.06, 0);
      box.rotation.x = RAMP_ANGLE;
    } else {
      box.visible = false; cone.visible = true;
      cone.scale.set(CELL * 0.78, 2.35, CELL * 0.78); cone.position.set(0, 1.18, 0);
      g.rotation.y = 0;
    }
  }

  tryPlaceBuild() {
    const p = this.player, info = p.buildTargetInfo;
    if (!info || !info.target || p.buildCd > 0) return;
    if (!info.valid) {
      if (info.reason === 'support' && (p.supportMsgT || 0) <= 0) {
        p.supportMsgT = 1.2;
        this.addFloater(p.x, p.y + 2.3, p.z, 'NEEDS SUPPORT', '#ffb347', 0.72, 'text', 0.8);
        this.audio.play('error', { volume: 0.35, minGap: 250 });
      }
      return;
    }
    const piece = info.piece, t = info.target;
    if (!this.hasSupportFor(t, piece)) return;
    p.mats[p.buildMat] = (p.mats[p.buildMat] || 0) - BUILD_COST;
    const s = this.createStructure(piece, t, p.buildMat, p);
    if (!s) return;
    p.buildCd = 0.16;
    this.audio.play('build', { volume: 0.8, minGap: 55 });
    this.addParticles(t.x, (t.level || 0) * H + 1.0, t.z, MATERIALS[p.buildMat].light, 5, 2.6, 0.13, 8);
    this.updateHud(true);
  }

  // ---------- Procedural build textures & materials (wood planks, brick courses, steel panels) ----------
  structureTexture(matType) {
    this.texCache = this.texCache || {};
    if (this.texCache[matType]) return this.texCache[matType];
    const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
    const x = c.getContext('2d');
    const B = 16; // frame beam width painted around every face
    if (matType === 'wood') {
      x.fillStyle = '#c98a4b'; x.fillRect(0, 0, S, S);
      const n = 5, w = (S - B * 2) / n;
      for (let i = 0; i < n; i++) {
        const px = B + i * w, shade = ['#d99a58', '#cf8e4d', '#e0a463', '#c88645'][i % 4];
        x.fillStyle = shade; x.fillRect(px, B, w - 2, S - B * 2);
        x.fillStyle = 'rgba(90,50,20,0.55)'; x.fillRect(px + w - 2, B, 2, S - B * 2);
        x.strokeStyle = 'rgba(120,72,30,0.35)'; x.lineWidth = 1.2;
        for (let k = 0; k < 5; k++) {
          const gx = px + 6 + ((k * 37 + i * 11) % Math.max(1, w - 14));
          x.beginPath(); x.moveTo(gx, B + 6 + (k * 23) % 40); x.bezierCurveTo(gx + 4, S * 0.35, gx - 4, S * 0.62, gx + 2, S - B - 6 - (k * 17) % 30); x.stroke();
        }
      }
      x.fillStyle = '#a96a31'; x.fillRect(0, 0, S, B); x.fillRect(0, S - B, S, B); x.fillRect(0, 0, B, S); x.fillRect(S - B, 0, B, S);
      x.strokeStyle = 'rgba(70,40,15,0.55)'; x.lineWidth = 3; x.strokeRect(B - 1.5, B - 1.5, S - B * 2 + 3, S - B * 2 + 3);
      x.strokeStyle = 'rgba(255,220,170,0.35)'; x.lineWidth = 2; x.strokeRect(B + 2, B + 2, S - B * 2 - 4, S - B * 2 - 4);
      x.fillStyle = '#4b3a2a';
      for (const [nx, ny] of [[B / 2, B / 2], [S - B / 2, B / 2], [B / 2, S - B / 2], [S - B / 2, S - B / 2], [S / 2, B / 2], [S / 2, S - B / 2]]) { x.beginPath(); x.arc(nx, ny, 3, 0, Math.PI * 2); x.fill(); }
    } else if (matType === 'brick') {
      x.fillStyle = '#d8c9b0'; x.fillRect(0, 0, S, S);
      const rows = 7, rh = (S - B * 2) / rows, bw = 54;
      for (let r = 0; r < rows; r++) {
        const y0 = B + r * rh, off = (r % 2) * (bw / 2);
        for (let bx = B - off; bx < S - B; bx += bw) {
          const x0 = Math.max(bx, B), w = Math.min(bx + bw - 2, S - B - 1) - x0;
          if (w <= 2) continue;
          x.fillStyle = ['#b5573f', '#a94f38', '#c06046', '#9f4a36', '#b85a40'][(r * 3 + Math.floor((bx + 400) / bw)) % 5]; x.fillRect(x0, y0 + 1, w, rh - 3);
          x.fillStyle = 'rgba(255,200,170,0.18)'; x.fillRect(x0, y0 + 1, w, 3);
          x.fillStyle = 'rgba(60,25,18,0.25)'; x.fillRect(x0, y0 + rh - 5, w, 3);
        }
      }
      x.fillStyle = '#9d958a'; x.fillRect(0, 0, S, B); x.fillRect(0, S - B, S, B); x.fillRect(0, 0, B, S); x.fillRect(S - B, 0, B, S);
      x.strokeStyle = 'rgba(50,45,40,0.5)'; x.lineWidth = 3; x.strokeRect(B - 1.5, B - 1.5, S - B * 2 + 3, S - B * 2 + 3);
      x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 2; x.strokeRect(3, 3, S - 6, S - 6);
    } else {
      const g = x.createLinearGradient(0, 0, S, 0);
      g.addColorStop(0, '#6c84a6'); g.addColorStop(0.5, '#8ea5c6'); g.addColorStop(1, '#6c84a6');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
      const sw = (S - B * 2) / 32;
      for (let i = 0; i < 32; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(30,50,80,0.13)'; x.fillRect(B + i * sw, B, sw, S - B * 2); }
      x.strokeStyle = 'rgba(30,45,70,0.55)'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(B, S / 2); x.lineTo(S - B, S / 2); x.moveTo(S / 2, B); x.lineTo(S / 2, S - B); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.28)'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(B, S / 2 + 3); x.lineTo(S - B, S / 2 + 3); x.moveTo(S / 2 + 3, B); x.lineTo(S / 2 + 3, S - B); x.stroke();
      for (const ry of [B + 12, S / 2 - 12, S / 2 + 12, S - B - 12]) for (const rx of [B + 12, S / 2 - 12, S / 2 + 12, S - B - 12]) {
        x.fillStyle = '#5f7390'; x.beginPath(); x.arc(rx, ry, 3.2, 0, Math.PI * 2); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.45)'; x.beginPath(); x.arc(rx - 1, ry - 1, 1.1, 0, Math.PI * 2); x.fill();
      }
      x.fillStyle = '#485b78'; x.fillRect(0, 0, S, B); x.fillRect(0, S - B, S, B); x.fillRect(0, 0, B, S); x.fillRect(S - B, 0, B, S);
      x.strokeStyle = 'rgba(20,30,50,0.6)'; x.lineWidth = 3; x.strokeRect(B - 1.5, B - 1.5, S - B * 2 + 3, S - B * 2 + 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this.texCache[matType] = tex; return tex;
  }

  structureMat(kind, matType) {
    this.sMatCache = this.sMatCache || {};
    const key = kind + '|' + matType;
    if (this.sMatCache[key]) return this.sMatCache[key];
    const metal = matType === 'metal', brick = matType === 'brick';
    const m = new THREE.MeshStandardMaterial({
      map: this.structureTexture(matType), color: 0xffffff,
      roughness: metal ? 0.48 : brick ? 0.82 : 0.72, metalness: metal ? 0.36 : brick ? 0.02 : 0.03, envMapIntensity: metal ? 0.7 : 0.9
    });
    this.sMatCache[key] = m; return m;
  }

  structureTrim(matType) {
    this.sTrimCache = this.sTrimCache || {};
    if (this.sTrimCache[matType]) return this.sTrimCache[matType];
    const metal = matType === 'metal';
    const m = new THREE.MeshStandardMaterial({
      map: this.structureTexture(matType), color: 0xb4b4b4,
      roughness: metal ? 0.52 : 0.86, metalness: metal ? 0.3 : 0.03, envMapIntensity: 0.75
    });
    this.sTrimCache[matType] = m; return m;
  }

  createStructure(kind, t, material, owner) {
    const level = t.level || 0;
    const baseY = level * H;
    const key = t.key || (kind === 'wall' ? wallKey(t.orient, t.gx, t.gz, level) : cellKey(kind, t.gx, t.gz, level));
    if (this.structures.has(key)) return null;
    const proto = MATERIALS[material];
    const s = {
      key, kind, gx: t.gx, gz: t.gz, orient: t.orient, dir: t.dir || 0, level, y: baseY, material,
      hp: proto.hp, maxHp: proto.hp, edit: 'solid', center: { x: t.x, z: t.z }, owner: owner || null, matColor: MAT_COLORS_3D[material]
    };
    const g = new THREE.Group();
    g.position.set(t.x, baseY, t.z);
    const m = this.structureMat(kind, material), trim = this.structureTrim(material);
    if (kind === 'wall') {
      const mk = (mat) => { const mesh = new THREE.Mesh(UBOX, mat); g.add(mesh); return mesh; };
      const cap = mk(trim);
      if (t.orient === 'v') cap.scale.set(0.44, 0.2, CELL + 0.08); else cap.scale.set(CELL + 0.08, 0.2, 0.44);
      cap.position.set(0, WALL_H - 0.1, 0);
      // Dark frame plate behind the panel: the panel sits proud, so every face reads as a framed slab.
      const back = mk(trim);
      if (t.orient === 'v') back.scale.set(0.34, WALL_H, CELL); else back.scale.set(CELL, WALL_H, 0.34);
      back.position.set(0, WALL_H / 2, 0);
      s.parts = { main: mk(m), glass: mk(this.glassMat), postA: mk(m), postB: mk(m), lintel: mk(m), cap, back, extra: [cap] };
      this.applyWallEdit(s);
    } else if (kind === 'floor') {
      const slab = new THREE.Mesh(UBOX, trim); slab.scale.set(CELL, 0.2, CELL); slab.position.y = 0.02; g.add(slab);
      const mesh = new THREE.Mesh(UBOX, m); mesh.scale.set(CELL - 0.34, 0.24, CELL - 0.34); mesh.position.y = 0.05; g.add(mesh);
      const beams = [];
      for (const sx of [-1, 1]) { const b = new THREE.Mesh(UBOX, trim); b.scale.set(0.2, 0.14, CELL + 0.06); b.position.set(sx * CELL * 0.36, -0.1, 0); g.add(b); beams.push(b); }
      for (const sz of [-1, 1]) { const b = new THREE.Mesh(UBOX, trim); b.scale.set(CELL + 0.06, 0.14, 0.2); b.position.set(0, -0.1, sz * CELL * 0.36); g.add(b); beams.push(b); }
      s.parts = { main: mesh, extra: beams };
    } else if (kind === 'ramp') {
      g.rotation.y = (t.dir || 0) * Math.PI / 2;
      const rg = new THREE.Group(); rg.position.set(0, H / 2 + 0.06, 0); rg.rotation.x = RAMP_ANGLE; g.add(rg);
      const sub = new THREE.Mesh(UBOX, trim); sub.scale.set(CELL * 0.94, 0.2, RAMP_LEN); rg.add(sub);
      const mesh = new THREE.Mesh(UBOX, m); mesh.scale.set(CELL * 0.78, 0.2, RAMP_LEN * 0.96); mesh.position.y = 0.06; rg.add(mesh);
      const extra = [];
      for (const sx of [-1, 1]) { const rail = new THREE.Mesh(UBOX, trim); rail.scale.set(0.15, 0.28, RAMP_LEN); rail.position.set(sx * CELL * 0.42, 0.13, 0); rg.add(rail); extra.push(rail); }
      for (let i = 0; i < 4; i++) { const strip = new THREE.Mesh(UBOX, trim); strip.scale.set(CELL * 0.9, 0.05, 0.14); strip.position.set(0, 0.1, -RAMP_LEN * 0.36 + i * RAMP_LEN * 0.24); rg.add(strip); extra.push(strip); }
      s.parts = { main: mesh, extra };
    } else {
      const mesh = new THREE.Mesh(UCONE4, m); mesh.scale.set(CELL * 0.72, CONE_H, CELL * 0.72); mesh.position.y = CONE_H * 0.5; g.add(mesh);
      const skirt = new THREE.Mesh(UBOX, trim); skirt.scale.set(CELL * 0.8, 0.24, CELL * 0.8); skirt.position.y = 0.12; g.add(skirt);
      const ring2 = new THREE.Mesh(UBOX, trim); ring2.scale.set(CELL * 0.5, 0.16, CELL * 0.5); ring2.position.y = CONE_H * 0.42; ring2.rotation.y = Math.PI / 4; g.add(ring2);
      const pole = new THREE.Mesh(UCYL, trim); pole.scale.set(0.055, 0.8, 0.055); pole.position.y = CONE_H + 0.35; g.add(pole);
      const flag = new THREE.Mesh(UBOX, lam(MATERIALS[material].light)); flag.scale.set(0.55, 0.34, 0.05); flag.position.set(0.3, CONE_H + 0.6, 0); g.add(flag);
      s.parts = { main: mesh, extra: [skirt, ring2, pole], flag };
    }
    const shadow = !!(this.renderer && this.renderer.shadowMap.enabled);
    g.traverse((o) => { if (o.isMesh) o.castShadow = shadow; });
    s.group = g;
    this.scene.add(g);
    this.structures.set(key, s);
    this.popAnims.push({ group: g, t: 0 });
    return s;
  }

  // Bounding box used for structural support: pieces that touch each other hold each other up.
  structureBox(s) {
    const y0 = s.y || 0, y1 = y0 + H;
    if (s.kind === 'wall') {
      if (s.orient === 'v') return { x0: s.gx * CELL - 0.22, x1: s.gx * CELL + 0.22, z0: s.gz * CELL, z1: (s.gz + 1) * CELL, y0, y1 };
      return { x0: s.gx * CELL, x1: (s.gx + 1) * CELL, z0: s.gz * CELL - 0.22, z1: s.gz * CELL + 0.22, y0, y1 };
    }
    const x0 = s.gx * CELL, z0 = s.gz * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
    if (s.kind === 'floor') return { x0, x1, z0, z1, y0: y0 - 0.06, y1: y0 + 0.12 };
    if (s.kind === 'cone') return { x0: x0 + 0.1, x1: x1 - 0.1, z0: z0 + 0.1, z1: z1 - 0.1, y0, y1: y0 + CONE_H };
    return { x0, x1, z0, z1, y0, y1 }; // ramp
  }

  boxesTouch(a, b, eps = 0.08) {
    return a.x0 <= b.x1 + eps && a.x1 >= b.x0 - eps && a.y0 <= b.y1 + eps && a.y1 >= b.y0 - eps && a.z0 <= b.z1 + eps && a.z1 >= b.z0 - eps;
  }

  hasSupportFor(t, piece) {
    const probe = { kind: piece, gx: t.gx, gz: t.gz, orient: t.orient, dir: t.dir || 0, y: (t.level || 0) * H };
    const b = this.structureBox(probe);
    if (b.y0 <= 0.14) return true;
    for (const o of this.structures.values()) {
      if (this.boxesTouch(b, this.structureBox(o))) return true;
    }
    return false;
  }

  // Pieces not connected to the ground collapse, lowest first.
  checkSupportCollapse() {
    const list = [...this.structures.values()];
    if (!list.length) return 0;
    const boxes = new Map();
    for (const s of list) boxes.set(s.key, this.structureBox(s));
    const ok = new Set(), queue = [];
    for (const s of list) {
      if (boxes.get(s.key).y0 <= 0.14) { ok.add(s.key); queue.push(s); }
    }
    while (queue.length) {
      const a = queue.pop(), ba = boxes.get(a.key);
      for (const b of list) {
        if (ok.has(b.key)) continue;
        if (this.boxesTouch(ba, boxes.get(b.key))) { ok.add(b.key); queue.push(b); }
      }
    }
    const lost = list.filter((s) => !ok.has(s.key));
    lost.sort((a, b) => a.y - b.y);
    for (const s of lost) this.collapseStructure(s, 0.04 + s.y * 0.04 + Math.random() * 0.07);
    return lost.length;
  }

  collapseStructure(s, delay = 0) {
    if (!this.structures.has(s.key)) return;
    this.structures.delete(s.key);
    const d = Math.hypot(s.center.x - this.player.x, s.center.z - this.player.z);
    if (d < 46) this.audio.play('build_break', { volume: clamp(0.65 * (1 - d / 48), 0.05, 0.65), minGap: 55 });
    this.collapsing.push({
      group: s.group, s, delay, t: 0, vy: 0.4,
      vx: (Math.random() - 0.5) * 0.9, vz: (Math.random() - 0.5) * 0.9,
      sx: (Math.random() - 0.5) * 2.2, sz: (Math.random() - 0.5) * 2.2, debris: false
    });
  }

  applyWallEdit(s) {
    const p = s.parts;
    if (!p) return;
    const o = s.orient === 'v' ? 'z' : 'x';
    const th = 0.32, len = CELL, H = WALL_H;
    const setS = (mesh, along, thick, h) => { if (o === 'z') mesh.scale.set(thick, h, along); else mesh.scale.set(along, h, thick); };
    const ed = s.edit || 'solid';
    const mat = this.structureMat('wall', s.material);
    const trim = this.structureTrim(s.material);
    p.main.material = mat; p.postA.material = mat; p.postB.material = mat; p.lintel.material = mat;
    if (p.back) { p.back.material = trim; p.back.visible = true; }
    if (ed === 'solid') {
      p.main.visible = true; setS(p.main, len - 0.34, th, H - 0.28); p.main.position.set(0, H / 2, 0);
      p.glass.visible = false; p.postA.visible = false; p.postB.visible = false; p.lintel.visible = false;
    } else if (ed === 'window') {
      p.main.visible = true; setS(p.main, len - 0.34, th, H * 0.42); p.main.position.set(0, H * 0.21, 0);
      p.glass.visible = true; setS(p.glass, len * 0.68, th * 0.5, H * 0.32); p.glass.position.set(0, H * 0.71, 0);
      p.postA.visible = false; p.postB.visible = false; p.lintel.visible = false;
    } else {
      p.main.visible = false; p.glass.visible = false;
      const postLen = len * 0.18;
      p.postA.visible = true; p.postB.visible = true; setS(p.postA, postLen, th, H); setS(p.postB, postLen, th, H);
      if (o === 'z') {
        p.postA.position.set(0, H / 2, -(len / 2 - postLen / 2)); p.postB.position.set(0, H / 2, len / 2 - postLen / 2);
        p.lintel.scale.set(th, 0.34, len);
      } else {
        p.postA.position.set(-(len / 2 - postLen / 2), H / 2, 0); p.postB.position.set(len / 2 - postLen / 2, H / 2, 0);
        p.lintel.scale.set(len, 0.34, th);
      }
      p.lintel.visible = true; p.lintel.position.set(0, H - 0.17, 0);
    }
  }

  pickStructureInFront(ahead = 2.5, tol = 1.8) {
    const p = this.player;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const px = p.x + fx * ahead, pz = p.z + fz * ahead;
    let best = null, bestD = tol;
    for (const s of this.structures.values()) {
      const dx = s.center.x - p.x, dz = s.center.z - p.z;
      if (dx * fx + dz * fz < -0.4) continue;
      if (s.y > p.y + 2.2 || s.y + H < p.y - 0.3) continue;
      if (s.kind === 'wall') {
        const seg = wallSeg(s);
        const d = Math.sqrt(pointSegDist2(px, pz, seg[0], seg[1], seg[2], seg[3]));
        if (d < bestD) { bestD = d; best = s; }
      } else {
        const d = Math.hypot(s.center.x - px, s.center.z - pz);
        if (d < bestD) { bestD = d; best = s; }
      }
    }
    return best;
  }

  editBuild() {
    const p = this.player;
    const s = this.pickStructureInFront(2.5, 1.9);
    if (!s) return;
    if (s.kind === 'wall') {
      s.edit = s.edit === 'solid' ? 'window' : s.edit === 'window' ? 'door' : 'solid';
      this.applyWallEdit(s);
      this.audio.play('edit', { volume: 0.8 });
      this.addParticles(s.center.x, s.y + 1.3, s.center.z, '#9fe8ff', 5, 2.2, 0.11, 5);
      this.addFloater(s.center.x, s.y + 2.4, s.center.z, s.edit.toUpperCase(), '#9fe8ff', 0.7, 'text', 0.7);
    } else if (s.kind === 'ramp') {
      s.dir = (s.dir + 1) % 4;
      s.group.rotation.y = s.dir * Math.PI / 2;
      this.audio.play('edit', { volume: 0.8 });
    }
  }

  upgradeBuild() {
    const p = this.player;
    const s = this.pickStructureInFront(2.5, 1.9);
    if (!s || s.material === 'metal') { this.audio.play('error', { volume: 0.5, minGap: 150 }); return; }
    const next = s.material === 'wood' ? 'brick' : 'metal';
    const cost = next === 'brick' ? 15 : 20;
    if ((p.mats[next] || 0) < cost) {
      this.addFloater(s.center.x, 2.4, s.center.z, `NEED ${cost} ${MATERIALS[next].name.toUpperCase()}`, '#ffb347', 0.7, 'text', 0.8);
      this.audio.play('error', { volume: 0.5, minGap: 150 });
      return;
    }
    p.mats[next] -= cost;
    s.material = next; s.maxHp = MATERIALS[next].hp; s.hp = s.maxHp; s.matColor = MAT_COLORS_3D[next];
    const mat = this.structureMat(s.kind, next), trim = this.structureTrim(next);
    if (s.parts) {
      for (const key of ['main', 'postA', 'postB', 'lintel']) if (s.parts[key]) s.parts[key].material = mat;
      if (s.parts.extra) for (const mesh of s.parts.extra) mesh.material = trim;
      if (s.parts.flag) s.parts.flag.material = lam(MATERIALS[next].light);
    }
    this.audio.play('upgrade', { volume: 0.85 });
    this.addParticles(s.center.x, s.y + 1.3, s.center.z, MATERIALS[next].light, 6, 2.6, 0.12, 5);
    this.addFloater(s.center.x, s.y + 2.4, s.center.z, MATERIALS[next].name.toUpperCase(), '#ffe27a', 0.72, 'text', 0.8);
    this.updateHud(true);
  }

  damageStructure(s, amount, owner, opts = {}) {
    if (!s || !this.structures.has(s.key)) return;
    s.hp -= amount;
    if (s.hp <= 0) { this.removeStructure(s); return; }
    if (opts.pick) {
      this.addParticles(s.center.x, s.y + 1.4, s.center.z, MATERIALS[s.material].light, 4, 2.4, 0.11, 7);
      this.audio.play('harvest', { volume: 0.45, minGap: 90 });
    }
  }

  removeStructure(s) {
    if (!this.structures.has(s.key)) return;
    this.structures.delete(s.key);
    this.scene.remove(s.group);
    this.addParticles(s.center.x, s.y + 1.2, s.center.z, MATERIALS[s.material].light, 10, 4.0, 0.16, 9);
    const d = Math.hypot(s.center.x - this.player.x, s.center.z - this.player.z);
    if (d < 34) this.audio.play('build_break', { volume: clamp(0.7 * (1 - d / 36), 0.05, 0.7), minGap: 60 });
    // Losing a piece can bring down everything that hung on it.
    this.checkSupportCollapse();
  }

  botBuildWall(bot, threat) {
    if (bot.mats < BUILD_COST) return;
    const dx = threat.x - bot.x, dz = threat.z - bot.z, dl = Math.hypot(dx, dz) || 1;
    const t = this.computeWallTarget(bot.x, bot.z, dx / dl, dz / dl);
    if (this.validateBuild(t, 'wall', 'wood', bot.mats).valid) {
      const s = this.createStructure('wall', t, 'wood', bot);
      if (s) {
        bot.mats -= BUILD_COST;
        const d = Math.hypot(t.x - this.player.x, t.z - this.player.z);
        if (d < 28) this.audio.play('build', { volume: clamp(0.5 * (1 - d / 30), 0.04, 0.5), minGap: 90 });
        this.addParticles(t.x, 1.1, t.z, '#e3b780', 4, 2.2, 0.11, 7);
      }
    }
  }

  // ============================================================
  // BOTS
  // ============================================================
  updateBots(dt) {
    const s = this.storm;
    const fogFar = this.scene.fog.far;
    // Bot drops start when the player lands, so the sky is full for the first seconds of the match.
    if (this.matchPhase === 'play' && !this.botDropScheduled) {
      this.botDropScheduled = true;
      this.bots.forEach((b, i) => { b.spawnStart = this.time + 0.5 + i * 0.16; b.landAt = b.spawnStart + 1.7; b.landed = false; });
    }
    const camX = this.camera.position.x, camZ = this.camera.position.z;
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (!bot.landed) {
        if (this.time < bot.spawnStart || this.matchPhase === 'bus') { bot.group.visible = false; continue; }
        if (this.time >= bot.landAt) {
          bot.landed = true; bot.x = bot.dropTarget.x; bot.z = bot.dropTarget.z; bot.y = 0;
          bot.group.position.set(bot.x, 0, bot.z); bot.group.rotation.x = 0; bot.group.visible = true;
          this.dust(bot.x, 0.2, bot.z, '#e8dcc0', 5);
          continue;
        }
        const t = clamp((this.time - bot.spawnStart) / Math.max(0.25, bot.landAt - bot.spawnStart), 0, 1);
        bot.group.visible = true;
        bot.group.position.set(bot.dropTarget.x, lerp(46, 0, t * t), bot.dropTarget.z);
        bot.group.rotation.y = bot.yaw;
        bot.moving = 0;
        this.poseCharacter(bot, dt, { falling: true });
        continue;
      }
      // Landed bot
      bot.fireCd = Math.max(0, bot.fireCd - dt); bot.buildCd = Math.max(0, bot.buildCd - dt); bot.showBar = Math.max(0, bot.showBar - dt);
      if (bot.aggroT > 0) { bot.aggroT -= dt; if (bot.aggroT <= 0) bot.aggroId = null; }
      if (bot.reloading && bot.reload) {
        bot.reload.timer -= dt;
        if (bot.reload.timer <= 0) { bot.mag = WEAPONS[bot.weaponId].mag; bot.reloading = false; bot.reload = null; }
      }
      if (Math.abs(bot.kx) + Math.abs(bot.kz) > 0.08) {
        this.moveEntity(bot, bot.kx * dt, bot.kz * dt);
        const decay = Math.exp(-6.5 * dt); bot.kx *= decay; bot.kz *= decay;
      } else { bot.kx = 0; bot.kz = 0; }
      const ds = Math.hypot(bot.x - s.x, bot.z - s.z);
      bot.urgentStorm = ds > s.r - 10;
      bot.think -= dt;
      if (bot.think <= 0) { bot.think = 0.16 + Math.random() * 0.1; this.botThink(bot); }
      let target = bot.targetId ? this.ids.get(bot.targetId) : null;
      if (target && (!target.alive || !target.landed || (target.isPlayer && this.matchPhase !== 'play'))) { target = null; bot.targetId = null; }
      const w = WEAPONS[bot.weaponId];
      const range = this.weaponRange(w);
      let wantMove = null, wantSpeed = 0, combat = false;
      if (bot.urgentStorm) {
        const dxs = bot.x - s.x, dzs = bot.z - s.z, dl = Math.hypot(dxs, dzs) || 1;
        wantMove = { x: s.x + (dxs / dl) * s.r * 0.42, z: s.z + (dzs / dl) * s.r * 0.42 };
        wantSpeed = 5.5;
        bot.targetId = null; target = null;
      } else if (target) {
        const dx = target.x - bot.x, dz = target.z - bot.z, d = Math.hypot(dx, dz) || 1;
        const los = this.losClear(bot.x, bot.z, target.x, target.z, bot.y, target.y);
        bot.los = los;
        const aggro = bot.aggroId === target.id;
        if (!los && !aggro && d > 10) { bot.targetId = null; bot.think = 0; }
        else {
          combat = true;
          if (!los || d > bot.idealMax) { wantMove = { x: target.x, z: target.z }; wantSpeed = 4.8; }
          else if (d < bot.idealMin) { wantMove = { x: bot.x - (dx / d) * 4, z: bot.z - (dz / d) * 4 }; wantSpeed = 3.7; }
          else {
            bot.strafeTimer -= dt;
            if (bot.strafeTimer <= 0) { bot.strafeTimer = 1.0 + Math.random() * 1.3; bot.strafeDir = Math.random() < 0.5 ? 1 : -1; }
            wantMove = { x: bot.x - (dz / d) * bot.strafeDir * 4, z: bot.z + (dx / d) * bot.strafeDir * 4 };
            wantSpeed = 3.1;
          }
          const aimYaw = Math.atan2(-dx, -dz);
          bot.yaw += angleDiff(aimYaw, bot.yaw) * clamp(dt * 8, 0, 1);
          const aimed = Math.abs(angleDiff(aimYaw, bot.yaw)) < 0.16;
          if (bot.mag <= 0 && !bot.reloading && (bot.fireCd <= 0 || los)) { bot.reloading = true; bot.reload = { timer: w.reload, total: w.reload }; }
          else if (los && aimed && bot.fireCd <= 0 && !bot.reloading && d < range) this.botShoot(bot, w, target);
        }
      }
      if (!target) {
        if (bot.moveTarget && Math.hypot(bot.moveTarget.x - bot.x, bot.moveTarget.z - bot.z) < 2.4) bot.moveTarget = null;
        if (!bot.moveTarget) {
          // Short roaming legs near the bot, leaning toward the edge of the safe zone so bots meet each other.
          const ringR = Math.max(12, s.r - 45);
          let best = null, bestScore = Infinity;
          for (let tries = 0; tries < 10; tries++) {
            const a = Math.random() * TAU, r = 14 + Math.random() * 34;
            const tx = bot.x + Math.cos(a) * r, tz = bot.z + Math.sin(a) * r;
            if (this.collidesAt(tx, tz, 0.9)) continue;
            const score = Math.abs(Math.hypot(tx - s.x, tz - s.z) - ringR) + r * 0.35;
            if (score < bestScore) { bestScore = score; best = { x: tx, z: tz }; }
          }
          bot.moveTarget = best || { x: bot.x, z: bot.z };
        }
        wantMove = bot.moveTarget; wantSpeed = 3.7;
        const dx = wantMove.x - bot.x, dz = wantMove.z - bot.z;
        if (Math.hypot(dx, dz) > 0.5) { const my = Math.atan2(-dx, -dz); bot.yaw += angleDiff(my, bot.yaw) * clamp(dt * 6, 0, 1); }
      }
      // Hurt bots throw up a wall to break the line of fire.
      if (combat && target && bot.buildCd <= 0 && bot.hp < 72 && bot.mats >= BUILD_COST && Math.random() < dt * 0.7) {
        this.botBuildWall(bot, target); bot.buildCd = 3.2;
      }
      let moved = 0;
      if (wantMove) {
        let dx = wantMove.x - bot.x, dz = wantMove.z - bot.z;
        const dl = Math.hypot(dx, dz);
        if (dl > 0.05) {
          dx /= dl; dz /= dl;
          const sp = wantSpeed * (bot.urgentStorm ? 1.13 : 1);
          const ox = bot.x, oz = bot.z;
          this.moveEntity(bot, dx * sp * dt, dz * sp * dt);
          moved = Math.hypot(bot.x - ox, bot.z - oz);
          if (moved < sp * dt * 0.35) bot.stuck += dt; else bot.stuck = Math.max(0, bot.stuck - dt * 0.5);
        }
      }
      bot.moving = moved > 0.01 ? 1 : 0;
      bot.combat = combat;
      if (!combat) bot.aimPitch = lerp(bot.aimPitch || 0, 0, clamp(dt * 5, 0, 1));
      if (bot.stuck > 0.5) {
        bot.stuck = 0; bot.stuckCount++;
        if (!this.botBreakWall(bot)) { bot.moveTarget = null; bot.think = 0; }
        if (bot.stuckCount > 4) { bot.moveTarget = null; bot.stuckCount = 0; }
      }
      // Follow floors and ramps under the bot's feet
      bot.y = this.surfaceAt(bot.x, bot.z, (bot.y || 0) + STEP_UP);
      // Mesh visibility (fog range) and pose
      const dcx = bot.x - camX, dcz = bot.z - camZ;
      bot.group.visible = dcx * dcx + dcz * dcz < (fogFar * 0.95) * (fogFar * 0.95);
      bot.group.position.set(bot.x, bot.y, bot.z);
      bot.group.rotation.y = bot.yaw;
      if (bot.group.visible) this.poseCharacter(bot, dt, { pitch: bot.aimPitch || 0 });
    }
  }

  botThink(bot) {
    let best = null, bestScore = Infinity;
    for (const e of this.ids.values()) {
      if (!e.alive || !e.landed || e === bot) continue;
      if (e.isPlayer && this.matchPhase !== 'play') continue;
      const d = Math.hypot(e.x - bot.x, e.z - bot.z);
      const aggro = bot.aggroId === e.id && bot.aggroT > 0;
      if (d > bot.detect + (aggro ? 24 : 0)) continue;
      const los = d < 4 || this.losClear(bot.x, bot.z, e.x, e.z, bot.y || 0, e.y || 0);
      if (!los && !aggro) continue;
      let score = d * (aggro ? 0.55 : 1) * (los ? 0.8 : 1.35);
      if (e.shield > 0) score *= 0.95;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    if (best) bot.targetId = best.id;
    else if (bot.aggroT <= 0) bot.targetId = null;
  }

  botShoot(bot, w, target) {
    bot.mag -= 1;
    bot.fireCd = 1 / w.fireRate + 0.24 + Math.random() * 0.34;
    const extra = (1 - bot.accuracy) * 5.6 + (bot.moving ? 0.8 : 0);
    const baseYaw = Math.atan2(-(target.x - bot.x), -(target.z - bot.z));
    const basePitch = Math.atan2(((target.y || 0) + 1.05) - ((bot.y || 0) + 1.3), Math.hypot(target.x - bot.x, target.z - bot.z) || 1);
    bot.aimPitch = basePitch;
    for (let i = 0; i < w.pellets; i++) {
      const sp = extra + w.spread * 0.35;
      const yaw = baseYaw + (Math.random() - 0.5) * 2 * sp * DEG;
      const pitch = basePitch + (Math.random() - 0.5) * (0.03 + sp * 0.3 * DEG);
      if (w.projectile) this.spawnProjectile(bot, w, yaw, pitch);
      else this.fireHitscan(bot, w, yaw, pitch);
      if (this.ended) return;
    }
    const d = Math.hypot(bot.x - this.player.x, bot.z - this.player.z);
    if (d < 52) {
      const vol = clamp(0.5 * (1 - d / 54), 0.04, 0.5);
      this.audio.play(this.soundForWeapon(w), { volume: vol, minGap: 75 });
      this.addParticles(bot.x - Math.sin(baseYaw) * 0.95, (bot.y || 0) + 1.3, bot.z - Math.cos(baseYaw) * 0.95, '#ffd27a', 2, 1.6, 0.09, 1);
    }
  }

  botBreakWall(bot) {
    const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
    let best = null, bestD = 2.6;
    for (const s of this.structures.values()) {
      if (s.y > (bot.y || 0) + 2.2 || s.y + H < (bot.y || 0) - 0.3) continue;
      let d;
      if (s.kind === 'wall') {
        const seg = wallSeg(s);
        d = Math.sqrt(pointSegDist2(bot.x + fx * 1.2, bot.z + fz * 1.2, seg[0], seg[1], seg[2], seg[3]));
      } else if (s.kind === 'cone') {
        d = Math.hypot(s.center.x - (bot.x + fx * 1.2), s.center.z - (bot.z + fz * 1.2));
      } else continue;
      if (d < bestD) { bestD = d; best = s; }
    }
    if (!best) return false;
    const d = Math.hypot(best.center.x - this.player.x, best.center.z - this.player.z);
    if (d < 26) this.audio.play('harvest', { volume: clamp(0.4 * (1 - d / 28), 0.03, 0.4), minGap: 110 });
    this.addParticles(best.center.x, best.y + 1.3, best.center.z, MATERIALS[best.material].light, 3, 2.2, 0.11, 7);
    this.damageStructure(best, 42, bot, {});
    return true;
  }

  // ============================================================
  // EFFECTS, PROJECTILES, THROWABLES AND FIRE
  // ============================================================
  spawnTracer(x1, y1, z1, x2, y2, z2, color, isPlayer) {
    const tr = this.tracers[this.tracerIdx];
    this.tracerIdx = (this.tracerIdx + 1) % this.tracers.length;
    const m = tr.mesh;
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
    const len = Math.max(0.4, Math.hypot(dx, dy, dz));
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    this.tmpV.set(dx / len, dy / len, dz / len);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.tmpV);
    const th = isPlayer ? 0.075 : 0.055;
    m.scale.set(th, th, len);
    m.material.color.set(color).multiplyScalar(isPlayer ? 2.6 : 2.0);
    m.material.opacity = 0.9;
    m.visible = true;
    tr.life = tr.max;
  }

  addParticles(x, y, z, color, count, speed = 2.6, size = 0.12, gravity = 7) {
    if (!this.particleLimit) return;
    const n = Math.min(count, this.particleLimit);
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x, y, z,
        vx: (Math.random() - 0.5) * speed * 2, vy: Math.random() * speed * 1.1 + 0.6, vz: (Math.random() - 0.5) * speed * 2,
        life: 0.3 + Math.random() * 0.3, maxLife: 0.6, size: size * (0.7 + Math.random() * 0.6), color, gravity
      });
    }
    while (this.particles.length > this.particleLimit) this.particles.shift();
  }

  dust(x, y, z, color, count) {
    if (Math.hypot(x - this.player.x, z - this.player.z) > 60) return;
    this.addParticles(x, y, z, color, count, 2.2, 0.13, 6);
  }

  spawnRing(x, y, z, r, color, dur = 0.4, opacity = 0.5) {
    if (!this._ringGeo) this._ringGeo = new THREE.SphereGeometry(1, 12, 8);
    const mesh = new THREE.Mesh(this._ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.1), transparent: true, opacity, depthWrite: false }));
    mesh.position.set(x, y, z);
    const s = Math.max(0.2, r * 0.35); mesh.scale.set(s, s, s);
    this.scene.add(mesh);
    this.rings.push({ mesh, t: 0, dur, r });
  }

  spawnProjectile(owner, w, yaw, pitch) {
    const dir = this.dirFromAngles(yaw, pitch);
    const speed = w.projectile === 'rocket' ? 46 : 34;
    const gravity = w.projectile === 'rocket' ? 0.6 : 5.5;
    const ox = owner.x + dir.x * 0.8, oy = (owner.y || 0) + 1.38 + dir.y * 0.5, oz = owner.z + dir.z * 0.8;
    const life = Math.max(0.8, this.weaponRange(w) / speed + 0.5);
    if (!this._projGeo) this._projGeo = new THREE.SphereGeometry(0.14, 8, 6);
    const mesh = new THREE.Mesh(this._projGeo, w.projectile === 'rocket' ? new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.3, 0.4) }) : lam('#5f7f52'));
    mesh.position.set(ox, oy, oz); mesh.scale.setScalar(w.projectile === 'rocket' ? 1.25 : 1);
    this.scene.add(mesh);
    this.projectiles.push({ w, kind: w.projectile, owner, x: ox, y: oy, z: oz, vx: dir.x * speed, vy: dir.y * speed, vz: dir.z * speed, gravity, life, mesh, trail: 0 });
  }

  removeProjectile(i) {
    const pr = this.projectiles[i];
    if (pr) { this.scene.remove(pr.mesh); this.projectiles.splice(i, 1); }
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
      pr.vy -= pr.gravity * dt; pr.life -= dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      pr.mesh.rotation.x += dt * 9; pr.mesh.rotation.y += dt * 7;
      pr.trail += dt;
      if (pr.trail > 0.04 && Math.hypot(pr.x - this.player.x, pr.z - this.player.z) < 50) {
        pr.trail = 0;
        this.addParticles(pr.x, pr.y, pr.z, pr.kind === 'rocket' ? '#ffb15c' : '#c8d0da', 1, 0.5, 0.1, -0.4);
      }
      let boom = false;
      if (pr.y <= 0.16 || pr.life <= 0) boom = true;
      if (!boom) {
        for (const b of this.world.buildings) {
          if (Math.abs(pr.x - b.x) < b.hx + 0.22 && Math.abs(pr.z - b.z) < b.hz + 0.22 && pr.y < b.h + 0.3) { boom = true; break; }
        }
      }
      if (!boom) {
        for (const s of this.structures.values()) {
          if (s.kind !== 'wall' || s.edit === 'door') continue;
          if (pr.y < s.y - 0.25 || pr.y > s.y + WALL_H + 0.3) continue;
          const seg = wallSeg(s);
          if (pointSegDist2(pr.x, pr.z, seg[0], seg[1], seg[2], seg[3]) < 0.34 * 0.34) { boom = true; break; }
        }
      }
      if (!boom) {
        for (const e of this.ids.values()) {
          if (!e.alive || !e.landed || e === pr.owner) continue;
          const dx = e.x - pr.x, dz = e.z - pr.z;
          if (dx * dx + dz * dz < 0.95 * 0.95 && pr.y < 2.4) { boom = true; break; }
        }
      }
      if (boom) {
        const px = pr.x, py = Math.max(0.3, pr.y), pz = pr.z;
        const w = pr.w, owner = pr.owner;
        this.removeProjectile(i);
        this.explodeAt(px, py, pz, {
          radius: (w.aoe || 95) * 0.07, damage: w.damage, owner, weaponName: w.name,
          selfDamage: w.selfDamage ?? 0.25, color: pr.kind === 'rocket' ? '#ff9a3d' : '#ffd05a'
        });
        if (this.ended) return;
      }
    }
  }

  explodeAt(x, y, z, opts) {
    const radius = opts.radius || 6;
    this.spawnRing(x, Math.max(0.6, y), z, radius, opts.color || '#ffb347', 0.42, 0.55);
    this.addParticles(x, Math.max(0.4, y), z, '#ffb347', 10, radius * 0.85, 0.2, 5);
    this.addParticles(x, Math.max(0.4, y), z, '#ffffff', 5, radius * 0.5, 0.16, 4);
    this.addParticles(x, Math.max(0.4, y), z, '#5a6472', 5, radius * 0.5, 0.24, 2);
    const dp = Math.hypot(x - this.player.x, z - this.player.z);
    if (dp < 75) this.audio.play('explosion', { volume: clamp(0.9 * (1 - dp / 80), 0.05, 0.9), minGap: 60 });
    if (dp < radius + 5) this.shake = Math.max(this.shake, 4);
    const owner = opts.owner || null;
    for (const e of Array.from(this.ids.values())) {
      if (!e.alive || !e.landed) continue;
      const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz);
      if (d > radius + 0.3) continue;
      if (Math.abs((e.y || 0) + 0.9 - y) > radius * 0.7 + 1.6) continue;
      const falloff = clamp(1 - d / (radius * 1.12), 0.2, 1);
      let dmg = (opts.damage || 0) * falloff;
      if (e === owner) { if (!opts.selfDamage) continue; dmg *= opts.selfDamage; }
      if (dmg <= 0) continue;
      this.applyDamage(e, dmg, owner, { cause: 'explosive', weaponName: opts.weaponName || 'Explosion', aoe: true });
      if (this.ended) return;
      if (opts.knockback && e.alive) {
        const dl = d || 1, k = opts.knockback * (0.45 + falloff * 0.75);
        e.kx += (dx / dl) * k; e.kz += (dz / dl) * k;
      }
    }
    for (const s of Array.from(this.structures.values())) {
      let d;
      if (s.kind === 'wall') { const seg = wallSeg(s); d = Math.sqrt(pointSegDist2(x, z, seg[0], seg[1], seg[2], seg[3])); }
      else d = Math.hypot(s.center.x - x, s.center.z - z);
      if (d < radius + 1.3 && s.y <= y + 1.7 + radius * 0.35) this.damageStructure(s, (opts.damage || 0) * 0.85, owner, { silent: true });
    }
    if (opts.fire) this.spawnFireZone(x, z, opts);
  }

  spawnFireZone(x, z, opts) {
    const radius = opts.fireRadius || 5.5;
    const g = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a1f').multiplyScalar(2.0), transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
    const innerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd23f').multiplyScalar(2.2), transparent: true, opacity: 0.4, depthWrite: false });
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1, 1.3, 18, 1, true), outerMat); outer.position.y = 0.65; g.add(outer);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 1.1, 14), innerMat); inner.position.y = 0.55; g.add(inner);
    g.position.set(x, 0, z); g.scale.set(radius, 1, radius);
    this.scene.add(g);
    this.fireZones.push({ x, z, r: radius, dps: opts.fireDps || 20, dur: opts.fireDuration || 3.5, timer: opts.fireDuration || 3.5, tick: 0, owner: opts.owner || null, weaponName: opts.weaponName || 'Firefly Jar', group: g, outer, inner, outerMat, innerMat });
    this.addParticles(x, 0.6, z, '#ffb347', 8, 2.6, 0.18, -1.5);
  }

  updateFireZones(dt) {
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const fz = this.fireZones[i];
      fz.timer -= dt; fz.tick -= dt;
      fz.outer.rotation.y += dt * 1.6; fz.inner.rotation.y -= dt * 2.2;
      const pulse = 0.85 + 0.18 * Math.sin(this.time * 11 + i);
      fz.outerMat.opacity = 0.34 * clamp(fz.timer / 0.6, 0, 1) * pulse + 0.06;
      if (fz.tick <= 0) {
        fz.tick = 0.5;
        for (const e of Array.from(this.ids.values())) {
          if (!e.alive || !e.landed) continue;
          if (Math.hypot(e.x - fz.x, e.z - fz.z) < fz.r + 0.2) {
            this.applyDamage(e, fz.dps * 0.5, fz.owner, { cause: 'fire', weaponName: fz.weaponName, showNumber: e.isPlayer });
            if (this.ended) return;
          }
        }
      }
      if (fz.timer <= 0) {
        this.scene.remove(fz.group);
        fz.outerMat.dispose(); fz.innerMat.dispose();
        this.fireZones.splice(i, 1);
      }
    }
  }

  updateThrown(dt) {
    for (let i = this.thrown.length - 1; i >= 0; i--) {
      const t = this.thrown[i];
      t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
      t.vy -= 15 * dt; t.fuse -= dt; t.spin += dt * 9;
      if (t.y <= 0.2) {
        t.y = 0.2; t.vy = -t.vy * 0.35; t.vx *= 0.62; t.vz *= 0.62;
        if (Math.abs(t.vy) < 0.9) t.vy = 0;
      }
      if (t.y < 1.5 && this.collidesAt(t.x, t.z, 0.22)) {
        t.x -= t.vx * dt; t.z -= t.vz * dt;
        t.vx *= -0.35; t.vz *= -0.35;
      }
      t.mesh.position.set(t.x, t.y, t.z);
      t.mesh.rotation.set(t.spin, t.spin * 0.7, 0);
      // Blink just before it explodes
      if (t.fuse < 0.45) t.mesh.visible = Math.sin(this.time * 34) > -0.3;
      if (t.fuse <= 0) {
        const def = t.def;
        this.scene.remove(t.mesh);
        this.thrown.splice(i, 1);
        this.explodeAt(t.x, Math.max(0.5, t.y), t.z, {
          radius: def.aoe * 0.07, damage: def.damage, owner: t.owner, weaponName: def.name,
          selfDamage: def.selfDamage ?? 0.2, knockback: (def.knockback || 0) * 0.012,
          fire: !!def.fireDps, fireDps: def.fireDps, fireDuration: def.fireDuration, fireRadius: (def.fireRadius || 80) * 0.07,
          color: t.itemId === 'shock_orb' ? '#7fd8ff' : t.itemId === 'firefly' ? '#ff8a3d' : '#ffb347'
        });
        if (this.ended) return;
      }
    }
  }

  updateEffects(dt) {
    // Particles
    if (this.particleMesh) {
      const mesh = this.particleMesh;
      const m = new THREE.Matrix4();
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) { this.particles.splice(i, 1); continue; }
        pt.vy -= pt.gravity * dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        if (pt.y < 0.05) { pt.y = 0.05; pt.vy *= -0.3; pt.vx *= 0.6; pt.vz *= 0.6; }
      }
      const n = Math.min(this.particles.length, 400);
      for (let i = 0; i < n; i++) {
        const pt = this.particles[i];
        const fade = clamp(pt.life / pt.maxLife, 0, 1);
        const s = pt.size * (0.4 + 0.6 * fade);
        m.makeScale(s, s, s); m.setPosition(pt.x, pt.y, pt.z);
        mesh.setMatrixAt(i, m);
        this.tmpColor = this.tmpColor || new THREE.Color();
        this.tmpColor.set(pt.color);
        mesh.setColorAt(i, this.tmpColor);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    // Tracers
    for (const tr of this.tracers) {
      if (tr.life > 0) {
        tr.life -= dt;
        tr.mesh.material.opacity = Math.max(0, 0.85 * (tr.life / tr.max));
        if (tr.life <= 0) tr.mesh.visible = false;
      }
    }
    // Rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const k = clamp(r.t / r.dur, 0, 1);
      const s = r.r * lerp(0.35, 1.18, k);
      r.mesh.scale.set(s, s, s);
      r.mesh.material.opacity = 0.5 * (1 - k);
      if (k >= 1) { this.scene.remove(r.mesh); r.mesh.material.dispose(); this.rings.splice(i, 1); }
    }
    // Collapsing pieces fall and spin before they disappear
    for (let i = (this.popAnims || []).length - 1; i >= 0; i--) {
      const a = this.popAnims[i]; a.t += dt;
      const k = clamp(a.t / 0.18, 0, 1);
      if (k >= 1) { a.group.scale.setScalar(1); this.popAnims.splice(i, 1); }
      else a.group.scale.setScalar(0.74 + 0.26 * (1 - Math.pow(1 - k, 3)) + Math.sin(k * Math.PI) * 0.05);
    }
    for (let i = this.collapsing.length - 1; i >= 0; i--) {
      const c = this.collapsing[i];
      if (c.delay > 0) { c.delay -= dt; continue; }
      if (!c.debris) {
        c.debris = true;
        this.addParticles(c.s.center.x, c.s.y + 0.8, c.s.center.z, MATERIALS[c.s.material].light, 7, 3.2, 0.15, 8);
      }
      c.t += dt; c.vy -= 15 * dt;
      c.group.position.y += c.vy * dt;
      c.group.position.x += c.vx * dt; c.group.position.z += c.vz * dt;
      c.group.rotation.x += c.sx * dt; c.group.rotation.z += c.sz * dt;
      if (c.t > 0.85 || c.group.position.y < -4) { this.scene.remove(c.group); this.collapsing.splice(i, 1); }
    }
    // Eliminated bodies tumble, bounce and then vanish
    for (let i = this.ragdolls.length - 1; i >= 0; i--) {
      const r = this.ragdolls[i];
      r.t += dt;
      r.vy -= 16 * dt;
      r.group.position.x += r.vx * dt; r.group.position.z += r.vz * dt;
      r.group.position.y += r.vy * dt;
      r.group.rotation.x += r.rx * dt; r.group.rotation.z += r.rz * dt;
      if (r.bounces === 0) { const f = this.surfaceAt(r.group.position.x, r.group.position.z, r.floor + 0.4); if (f > r.floor - 0.2) r.floor = f; }
      if (r.group.position.y <= r.floor) {
        r.group.position.y = r.floor;
        if (r.bounces < 1 && r.vy < -2) { r.vy = -r.vy * 0.32; r.vx *= 0.5; r.vz *= 0.5; r.rx *= 0.4; r.rz *= 0.4; r.bounces++; }
        else { r.vy = 0; r.vx *= Math.exp(-9 * dt); r.vz *= Math.exp(-9 * dt); r.rx *= Math.exp(-7 * dt); r.rz *= Math.exp(-7 * dt); }
      }
      if (r.t > 1.9) { r.group.visible = false; this.ragdolls.splice(i, 1); }
    }
    // Floaters
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt; f.rise += dt * 1.5;
      if (f.life <= 0) { f.el?.remove(); this.floaters.splice(i, 1); }
    }
  }

  updateCombatUI(force = false) {
    const p = this.player;
    const frozen = this.paused || this.externalPause || this.ended;
    const inPlay = this.matchPhase === 'play' && !frozen && !this.mapOpen;
    const wdef = this.playerWeaponDef();
    const scoped = inPlay && p.ads && wdef && wdef.scope && !p.buildMode && !p.use;
    this.el['scope-overlay']?.classList.toggle('hidden', !scoped);
    const xh = this.el['xhair'];
    if (xh) { xh.classList.toggle('hidden', !inPlay || scoped); xh.classList.toggle('build', !!p.buildMode); }
    if (this.el['hitmarker']) this.el['hitmarker'].style.opacity = String(clamp(this.hitMarker / 0.22, 0, 1));
    this.el['sprint-ind']?.classList.toggle('hidden', !(inPlay && p.sprinting));
    const hint = this.el['lock-hint'];
    if (hint) {
      const active = (this.matchPhase === 'play' || this.matchPhase === 'skydive' || this.matchPhase === 'glide') && !frozen && !this.mapOpen;
      hint.classList.toggle('hidden', !(active && !this.pointerLocked));
    }
  }

  updateWorldUI(dt) {
    this.camera.updateMatrixWorld();
    const w = this.w, h = this.h, v = this.tmpV;
    for (const bot of this.bots) {
      const tag = bot.tagEl;
      if (!tag) continue;
      let show = false;
      if (bot.alive && bot.landed && bot.group.visible && !this.ended && this.matchPhase !== 'bus') {
        const dx = bot.x - this.player.x, dz = bot.z - this.player.z, d = Math.hypot(dx, dz);
        if (d < 48 && (bot.showBar > 0 || d < 26)) {
          v.set(bot.x, (bot.y || 0) + 2.5, bot.z).project(this.camera);
          if (v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05) {
            show = true;
            const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
            tag.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-100%)`;
            bot.tagHp.style.width = `${clamp(bot.hp, 0, 100)}%`;
            bot.tagSh.style.width = `${clamp(bot.shield, 0, 100)}%`;
          }
        }
      }
      tag.classList.toggle('hidden', !show);
    }
    for (const f of this.floaters) {
      if (!f.el) continue;
      v.set(f.x, f.y + f.rise, f.z).project(this.camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.4 || Math.abs(v.y) > 1.4) { f.el.style.opacity = '0'; continue; }
      const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
      f.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%)`;
      f.el.style.opacity = String(clamp(f.life / f.maxLife * 1.6, 0, 1));
    }
  }

  // ============================================================
  // HUD
  // ============================================================
  iconUrl(canvas) {
    let url = this.iconUrls.get(canvas);
    if (!url) { url = canvas.toDataURL('image/png'); this.iconUrls.set(canvas, url); }
    return url;
  }

  updateHud(force = false) {
    const p = this.player, s = this.storm, el = this.el;
    if (el['storm-phase']) {
      el['storm-phase'].textContent = s.stage === 'final' ? 'FINAL ZONE' : `ZONE ${s.phaseIndex + 1}`;
      el['storm-phase'].classList.toggle('danger', s.stage === 'shrink');
    }
    if (el['storm-timer']) el['storm-timer'].textContent = s.stage === 'final' ? '--:--' : formatTime(Math.max(0, Math.ceil(s.timer)));
    if (el['storm-bar-fill']) el['storm-bar-fill'].style.width = `${(clamp(s.stage === 'final' ? 1 : 1 - s.timer / (s.phaseMax || 1), 0, 1) * 100).toFixed(1)}%`;
    if (el['storm-label']) el['storm-label'].textContent = s.stage === 'wait' ? 'Storm shrinks in' : s.stage === 'shrink' ? 'Storm is moving!' : 'Final zone';
    if (el['alive-count']) el['alive-count'].textContent = String(this.aliveCount);
    if (el['kills-count']) el['kills-count'].textContent = String(p.kills || 0);
    for (const mt of MATERIAL_ORDER) {
      const node = el['mat-' + mt];
      if (node) node.textContent = String(p.mats[mt] || 0);
    }
    for (const row of el.matRows) {
      const mt = row.dataset.mat;
      row.classList.toggle('active', !!p.buildMode && p.buildMat === mt);
      row.classList.toggle('empty', (p.mats[mt] || 0) < BUILD_COST);
    }
    if (el['build-hud']) el['build-hud'].classList.toggle('hidden', !p.buildMode);
    if (p.buildMode) {
      const mat = MATERIALS[p.buildMat];
      if (el['build-mat-label']) el['build-mat-label'].textContent = `${mat.name} · ${p.mats[p.buildMat] || 0}`;
      if (el['build-hint']) el['build-hint'].textContent = `LMB place · ${keyLabel(this.binds.edit)} edit/rotate · ${keyLabel(this.binds.upgrade)} upgrade · ${keyLabel(this.binds.material)} material · ${keyLabel(this.binds.build)} exit · aim at builds to stack up`;
      for (const pieceEl of el.buildPieces) pieceEl.classList.toggle('active', pieceEl.dataset.piece === p.buildPiece);
    }
    if (force) {
      if (el.hudKeyWall) el.hudKeyWall.textContent = keyLabel(this.binds.wall);
      if (el.hudKeyFloor) el.hudKeyFloor.textContent = keyLabel(this.binds.floor);
      if (el.hudKeyRamp) el.hudKeyRamp.textContent = keyLabel(this.binds.ramp);
      if (el.hudKeyCone) el.hudKeyCone.textContent = keyLabel(this.binds.cone);
    }
    if (el['weapon-label']) {
      if (p.buildMode) {
        el['weapon-label'].innerHTML = `<span class="wl-name" style="color:#8fffb0">BUILD MODE · ${esc(p.buildPiece.toUpperCase())}</span><span class="wl-ammo">LMB place</span>`;
      } else {
        const item = this.currentItem();
        if (!item) {
          el['weapon-label'].innerHTML = `<span class="wl-name" style="color:#e6edf8">HARVESTING TOOL</span><span class="wl-ammo">${esc(this.pickaxeItem.name)}</span>`;
        } else {
          const def = item.kind === 'weapon' ? WEAPONS[item.weaponId] : ITEMS[item.itemId];
          let ammoText = '';
          if (item.kind === 'weapon') { const w = WEAPONS[item.weaponId]; ammoText = `${item.mag} / ${p.ammo[w.ammo] || 0} ${AMMO[w.ammo].short}`; }
          else ammoText = `x${item.count || 1}`;
          el['weapon-label'].innerHTML = `<span class="wl-name" style="color:${rarityOf(def.rarity).color}">${esc(def.name.toUpperCase())}</span><span class="wl-ammo">${esc(ammoText)}</span>`;
        }
      }
    }
    const li = levelInfo(this.profile);
    if (el['vital-level']) el['vital-level'].textContent = `LVL ${li.level}`;
    if (el['shield-text']) el['shield-text'].textContent = String(Math.ceil(p.shield));
    if (el['shield-fill']) el['shield-fill'].style.width = `${clamp(p.shield, 0, 100)}%`;
    if (el['health-text']) el['health-text'].textContent = String(Math.ceil(p.hp));
    if (el['health-fill']) el['health-fill'].style.width = `${clamp(p.hp, 0, 100)}%`;
    if (el['storm-vignette']) el['storm-vignette'].style.opacity = String(clamp(this.stormPulse * 0.9, 0, 1));
    if (el['hurt-vignette']) el['hurt-vignette'].style.opacity = String(clamp(this.hurtPulse, 0, 1));
    if (el['drop-prompt']) {
      const dropping = this.matchPhase === 'skydive' || this.matchPhase === 'glide';
      el['drop-prompt'].classList.toggle('hidden', !dropping);
      if (dropping) {
        const gliding = this.matchPhase === 'glide';
        const alt = Math.max(0, Math.round(p.y));
        if (el['drop-title']) el['drop-title'].textContent = gliding ? `GLIDING · ${alt} m` : `SKYDIVING · ${alt} m`;
        if (el['drop-sub']) el['drop-sub'].textContent = gliding
          ? `${keyLabel(this.binds.forward)} ${keyLabel(this.binds.left)} ${keyLabel(this.binds.back)} ${keyLabel(this.binds.right)} steer · land on a named place`
          : `Steer with ${keyLabel(this.binds.forward)} ${keyLabel(this.binds.left)} ${keyLabel(this.binds.back)} ${keyLabel(this.binds.right)} · press ${keyLabel(this.binds.jump)} to open your glider`;
        if (el['drop-bar-fill']) el['drop-bar-fill'].style.width = `${clamp(p.y / 58, 0, 1) * 100}%`;
      }
    }
    if (el['cast-bar']) {
      if (p.use) {
        const def = CONSUMABLES[p.use.itemId];
        el['cast-bar'].classList.remove('hidden');
        if (el['cast-label']) el['cast-label'].textContent = `Using ${def?.name || 'item'}… (RMB to cancel)`;
        if (el['cast-fill']) el['cast-fill'].style.width = `${clamp(1 - p.use.timer / p.use.total, 0, 1) * 100}%`;
      } else el['cast-bar'].classList.add('hidden');
    }
    if (el['interact-prompt']) {
      let show = false, text = '', key = keyLabel(this.binds.interact);
      const near = this.matchPhase === 'play' && p.alive ? this.nearestInteractable() : null;
      if (this.matchPhase === 'bus') { show = true; key = keyLabel(this.binds.jump); text = 'Jump from the Battle Bus'; }
      else if (this.matchPhase === 'play' && p.alive && !p.buildMode && near) {
        show = true;
        if (near.kind === 'chest') text = 'Open Chest';
        else { const ob = near.obj; const def = ITEMS[ob.itemId]; text = `Pick up ${def?.name || 'item'}`; }
      }
      el['interact-prompt'].classList.toggle('hidden', !show);
      if (show) {
        if (el['interact-key']) el['interact-key'].textContent = key;
        if (el['interact-text']) el['interact-text'].textContent = text;
      }
    }
    this.drawMinimap();
    if (this.feedDirty || force) this.renderFeed();
    if (this.hotbarDirty || force) this.renderHotbar();
  }

  renderFeed() {
    const el = this.el['kill-feed'];
    if (!el) return;
    this.feedDirty = false;
    const rows = this.feed.slice(0, 5).map((f) => {
      const parts = [];
      if (f.killerName) parts.push(`<span class="feed-killer">${esc(f.killerName)}</span>`);
      parts.push(`<span class="feed-gun">${esc(f.action)}</span>`);
      parts.push(`<span class="feed-victim">${esc(f.victimName)}</span>`);
      return `<div class="feed-row">${parts.join('')}</div>`;
    });
    el.innerHTML = rows.join('');
  }

  renderHotbar() {
    const el = this.el['hotbar'];
    if (!el) return;
    this.hotbarDirty = false;
    const p = this.player;
    const slots = [];
    for (let slot = 0; slot <= 5; slot++) {
      const active = p.selected === slot && !p.buildMode;
      if (slot === 0) {
        const col = rarityOf(this.pickaxeItem.rarity).color;
        const icon = this.iconUrl(getPickaxeIcon(this.pickaxeItem, 192, 120));
        slots.push(`<div class="hot-slot${active ? ' active' : ''}" style="--rarity:${col}"><span class="hot-key">1</span><span class="hot-icon"><img alt="" src="${icon}"></span><span class="hot-name">Pickaxe</span></div>`);
        continue;
      }
      const it = p.inventory[slot - 1];
      if (!it) { slots.push(`<div class="hot-slot empty"><span class="hot-key">${slot + 1}</span></div>`); continue; }
      const def = it.kind === 'weapon' ? WEAPONS[it.weaponId] : ITEMS[it.itemId];
      const col = rarityOf(def.rarity).color;
      const icon = this.iconUrl(getItemIcon(def, 192, 108));
      let ammo = '', sub = '';
      if (it.kind === 'weapon') { const w = WEAPONS[it.weaponId]; ammo = String(it.mag); sub = String(p.ammo[w.ammo] || 0); }
      else ammo = String(it.count || 1);
      slots.push(`<div class="hot-slot${active ? ' active' : ''}" style="--rarity:${col}"><span class="hot-key">${slot + 1}</span><span class="hot-icon"><img alt="" src="${icon}"></span><span class="hot-ammo">${esc(ammo)}</span><span class="hot-ammo-sub">${esc(sub)}</span></div>`);
    }
    el.innerHTML = slots.join('');
  }

  mapPoint(x, z, W, H) { const k = W / (2 * MAP_RADIUS); return [W / 2 + x * k, H / 2 + z * k, k]; }

  drawMinimap() {
    const cv = this.el['minimap'];
    if (!cv || !cv.width) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = '#14589a'; ctx.fillRect(0, 0, W, H);
    if (this.mapCanvas) ctx.drawImage(this.mapCanvas, 0, 0, W, H);
    const k = W / (2 * MAP_RADIUS);
    const [sx, sy] = this.mapPoint(this.storm.x, this.storm.z, W, H), sr = Math.max(1, this.storm.r * k);
    ctx.fillStyle = 'rgba(96,40,190,0.36)';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(sx, sy, sr, 0, TAU, true); ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(214,158,255,0.95)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.stroke();
    const s = this.storm;
    if (s.stage !== 'final' && s.target) {
      const [tx, ty] = this.mapPoint(s.target.x, s.target.z, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(tx, ty, Math.max(1, s.target.r * k), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    if (this.bus.active) {
      const [ax, ay] = this.mapPoint(this.bus.ax, this.bus.az, W, H), [bx, by] = this.mapPoint(this.bus.bx, this.bus.bz, W, H), [bxp, byp] = this.mapPoint(this.bus.x, this.bus.z, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#4fb8ff'; ctx.strokeStyle = '#0c1b35'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(bxp, byp, 4.5, 0, TAU); ctx.fill(); ctx.stroke();
    }
    // Player arrow
    const p = this.player;
    const [px, py] = this.mapPoint(clamp(p.x, -MAP_RADIUS, MAP_RADIUS), clamp(p.z, -MAP_RADIUS, MAP_RADIUS), W, H);
    ctx.save(); ctx.translate(clamp(px, 6, W - 6), clamp(py, 6, H - 6)); ctx.rotate(-this.yaw);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0b1b36'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, W - 2, H - 2);
  }

  drawFullMap() {
    const cv = this.el['fullmap'];
    if (!cv || !cv.width) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height, k = W / (2 * MAP_RADIUS), s = this.storm;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = '#14589a'; ctx.fillRect(0, 0, W, H);
    if (this.mapCanvas) ctx.drawImage(this.mapCanvas, 0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(W * i / 8, 0); ctx.lineTo(W * i / 8, H); ctx.moveTo(0, H * i / 8); ctx.lineTo(W, H * i / 8); ctx.stroke(); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const fs = Math.max(11, W * 0.0155);
    for (const poi of POIS3) {
      const [x, y] = this.mapPoint(poi.x, poi.z, W, H);
      ctx.font = `italic 800 ${fs}px "Trebuchet MS", sans-serif`;
      ctx.lineWidth = Math.max(3, W * 0.005); ctx.strokeStyle = 'rgba(5,14,34,0.9)';
      ctx.strokeText(poi.name.toUpperCase(), x, y - 13);
      ctx.fillStyle = poi.tier === 'hot' ? '#ffd9a0' : '#ffffff';
      ctx.fillText(poi.name.toUpperCase(), x, y - 13);
    }
    const [sx, sy] = this.mapPoint(s.x, s.z, W, H), sr = Math.max(1, s.r * k);
    ctx.fillStyle = 'rgba(96,40,190,0.36)';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(sx, sy, sr, 0, TAU, true); ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(214,158,255,0.95)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.stroke();
    if (s.stage !== 'final' && s.target) {
      const [tx, ty] = this.mapPoint(s.target.x, s.target.z, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.2; ctx.setLineDash([9, 7]);
      ctx.beginPath(); ctx.arc(tx, ty, Math.max(1, s.target.r * k), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    if (this.bus.active) {
      const [ax, ay] = this.mapPoint(this.bus.ax, this.bus.az, W, H), [bx, by] = this.mapPoint(this.bus.bx, this.bus.bz, W, H), [bxp, byp] = this.mapPoint(this.bus.x, this.bus.z, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.5; ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#4fb8ff'; ctx.strokeStyle = '#0c1b35'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bxp, byp, 8, 0, TAU); ctx.fill(); ctx.stroke();
    }
    // Other alive bots show as red dots when close (optional visual aid, only enemies within 55 m)
    for (const bot of this.bots) {
      if (!bot.alive || !bot.landed) continue;
      const d = Math.hypot(bot.x - this.player.x, bot.z - this.player.z);
      if (d > 60) continue;
      const [bx, by] = this.mapPoint(bot.x, bot.z, W, H);
      ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(bx, by, 3, 0, TAU); ctx.fill();
    }
    const p = this.player;
    const [px, py] = this.mapPoint(clamp(p.x, -MAP_RADIUS, MAP_RADIUS), clamp(p.z, -MAP_RADIUS, MAP_RADIUS), W, H);
    ctx.save(); ctx.translate(px, py); ctx.rotate(-this.yaw);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0b1b36'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 10); ctx.lineTo(0, 5); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  endMatch(outcome, detail = {}) {
    if (this.ended) return;
    this.ended = true;
    let placement;
    if (outcome === 'win') placement = 1;
    else if (outcome === 'left') placement = Math.max(1, this.aliveCount);
    else placement = Math.max(2, this.aliveCount + 1);
    this.matchPhase = 'ended';
    const p = this.player;
    const result = {
      outcome, placement, kills: p.kills || 0, damage: Math.floor(p.damageDealt || 0), chests: p.chests || 0,
      seconds: Math.floor(this.time), killedBy: detail.killerName || '', killAction: detail.action || ''
    };
    this.endResult = result;
    this.clearInput();
    this.releaseLock();
    this.el['pause-overlay']?.classList.add('hidden');
    this.el['map-overlay']?.classList.add('hidden');
    this.el['drop-prompt']?.classList.add('hidden');
    this.updateCombatUI(true);
    if (outcome === 'win') this.audio.play('win', { volume: 0.9, minGap: 0 });
    this.callbacks.onEnd?.(result);
  }
}
