// Local player profile: XP, levels, Battle Pass, loadout, settings and key bindings.
import {
  XP_PER_LEVEL, PASS_TIERS, PASS_REWARD_BY_TIER, COSMETIC_LISTS, COSMETIC_MAPS, GRAPHICS_PRESETS,
  DEFAULT_BINDS, BIND_ACTIONS, PLAYER_COUNT, keyLabel
} from './data.js';

const STORE_KEY = 'fortnight.profile.v3';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomChars(n) {
  const bytes = new Uint8Array(n);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < n; i++) bytes[i] = Math.floor(Math.random() * 256);
  let out = '';
  for (let i = 0; i < n; i++) out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  return out;
}

export function detectPreset() {
  // Best visuals are the default. Players can still pick a lighter preset in Settings.
  return 'high';
}

export function defaultSettings(preset = detectPreset()) {
  const g = GRAPHICS_PRESETS[preset] || GRAPHICS_PRESETS.low;
  return {
    preset: GRAPHICS_PRESETS[preset] ? preset : 'low',
    dprCap: g.dprCap, renderScale: g.renderScale, maxFps: g.maxFps,
    shadows: g.shadows, bloom: g.bloom !== false, particles: g.particles, worldDetail: g.worldDetail,
    stormEffects: g.stormEffects, damageVignette: g.damageVignette,
    showFps: true, damageNumbers: true, screenShake: true,
    master: 0.7, music: 0.3, sfx: 0.8, musicEnabled: true,
    turboBuild: true, autoMaterial: true
  };
}

export function defaultProfile() {
  const nameNum = 100 + Math.floor(Math.random() * 900);
  return {
    version: 3,
    id: `p_${randomChars(16)}`,
    code: `FNT-${randomChars(4)}`,
    name: `Player${nameNum}`,
    createdAt: Date.now(),
    xp: 0,
    passClaimed: [],
    owned: {
      skins: ['spark', 'moss'],
      pickaxes: ['rusty', 'lumber'],
      gliders: ['canvas', 'sunset']
    },
    equipped: { skin: 'spark', pickaxe: 'rusty', glider: 'canvas' },
    stats: { matches: 0, wins: 0, kills: 0, top10: 0, bestPlacement: 0, damage: 0, chests: 0, timePlayed: 0 },
    settings: defaultSettings(),
    binds: { ...DEFAULT_BINDS }
  };
}

function mergeProfile(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  const s = saved.settings && typeof saved.settings === 'object' ? saved.settings : {};
  const merged = {
    ...base, ...saved,
    owned: { ...base.owned, ...(saved.owned || {}) },
    equipped: { ...base.equipped, ...(saved.equipped || {}) },
    stats: { ...base.stats, ...(saved.stats || {}) },
    settings: { ...base.settings, ...s },
    binds: { ...base.binds, ...(saved.binds || {}) }
  };
  if (!COSMETIC_MAPS.skins[merged.equipped.skin]) merged.equipped.skin = 'spark';
  if (!COSMETIC_MAPS.pickaxes[merged.equipped.pickaxe]) merged.equipped.pickaxe = 'rusty';
  if (!COSMETIC_MAPS.gliders[merged.equipped.glider]) merged.equipped.glider = 'canvas';
  for (const cat of ['skins', 'pickaxes', 'gliders']) {
    const valid = new Set(COSMETIC_LISTS[cat].map((c) => c.id));
    merged.owned[cat] = [...new Set((merged.owned[cat] || []).filter((id) => valid.has(id)))];
    for (const starter of COSMETIC_LISTS[cat].filter((c) => c.starter)) {
      if (!merged.owned[cat].includes(starter.id)) merged.owned[cat].push(starter.id);
    }
  }
  merged.passClaimed = [...new Set((merged.passClaimed || []).filter((t) => Number.isInteger(t) && t >= 1 && t <= PASS_TIERS))].sort((a, b) => a - b);
  merged.xp = Math.max(0, Number(merged.xp) || 0);
  if (!GRAPHICS_PRESETS[merged.settings.preset]) merged.settings.preset = 'low';
  if (!/^[A-Z0-9-]{4,12}$/.test(merged.code || '')) merged.code = `FNT-${randomChars(4)}`;
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(merged.id || '')) merged.id = `p_${randomChars(16)}`;
  return merged;
}

export function loadProfile() {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY);
    if (raw) return mergeProfile(defaultProfile(), JSON.parse(raw));
  } catch (err) {
    console.warn('Profile load failed, using a new profile.', err);
  }
  return defaultProfile();
}

export function saveProfile(profile) {
  try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(profile)); } catch (err) { /* storage can be blocked */ }
}

// ---------- Level and Battle Pass ----------
export function levelInfo(profile) {
  const totalXp = Math.max(0, profile.xp || 0);
  const level = 1 + Math.floor(totalXp / XP_PER_LEVEL);
  return { level, totalXp, xpInLevel: totalXp % XP_PER_LEVEL, xpNeeded: XP_PER_LEVEL, progress: (totalXp % XP_PER_LEVEL) / XP_PER_LEVEL };
}

export function addXp(profile, amount) {
  const before = levelInfo(profile).level;
  profile.xp = Math.max(0, (profile.xp || 0) + Math.max(0, Math.floor(amount)));
  const after = levelInfo(profile).level;
  return { before, after, gained: Math.floor(amount), leveledUp: after > before };
}

export function tierStatus(profile, tier) {
  if (profile.passClaimed.includes(tier)) return 'claimed';
  return levelInfo(profile).level >= tier ? 'claimable' : 'locked';
}

export function claimTier(profile, tier) {
  const reward = PASS_REWARD_BY_TIER[tier];
  if (!reward || tierStatus(profile, tier) !== 'claimable') return null;
  const item = COSMETIC_MAPS[reward.type][reward.id];
  if (!item) return null;
  profile.passClaimed.push(tier);
  profile.passClaimed.sort((a, b) => a - b);
  if (!profile.owned[reward.type].includes(reward.id)) profile.owned[reward.type].push(reward.id);
  return { ...reward, item };
}

export function claimAllTiers(profile) {
  const claimed = [];
  for (let tier = 1; tier <= PASS_TIERS; tier++) {
    const reward = claimTier(profile, tier);
    if (reward) claimed.push(reward);
  }
  return claimed;
}

export function equipCosmetic(profile, category, id) {
  const item = COSMETIC_MAPS[category]?.[id];
  if (!item || !profile.owned[category]?.includes(id)) return false;
  const key = category === 'skins' ? 'skin' : category === 'pickaxes' ? 'pickaxe' : 'glider';
  profile.equipped[key] = id;
  return true;
}

export function applyGraphicsPreset(profile, presetName) {
  const g = GRAPHICS_PRESETS[presetName];
  if (!g) return false;
  Object.assign(profile.settings, {
    preset: presetName, dprCap: g.dprCap, renderScale: g.renderScale, maxFps: g.maxFps,
    shadows: g.shadows, bloom: g.bloom !== false, particles: g.particles, worldDetail: g.worldDetail,
    stormEffects: g.stormEffects, damageVignette: g.damageVignette
  });
  return true;
}

// ---------- Key bindings ----------
export function setBind(profile, actionId, code) {
  if (!BIND_ACTIONS.some((a) => a.id === actionId)) return { ok: false, error: 'Unknown action.' };
  if (!code) return { ok: false, error: 'No key was pressed.' };
  if (code === 'Escape' && actionId !== 'pause') return { ok: false, error: 'Esc is kept for the pause menu.' };
  if (/^Digit[1-6]$/.test(code)) return { ok: false, error: `${keyLabel(code)} is kept for the hotbar.` };
  if (code === 'KeyM') return { ok: false, error: 'M is kept for Map on the HUD.' };
  const conflict = BIND_ACTIONS.find((a) => a.id !== actionId && profile.binds[a.id] === code);
  if (conflict) return { ok: false, error: `${keyLabel(code)} is already used by ${conflict.label}.` };
  profile.binds[actionId] = code;
  return { ok: true };
}

export function resetBinds(profile) {
  profile.binds = { ...DEFAULT_BINDS };
}

// ---------- Match rewards ----------
export function computeMatchXp(result) {
  const left = result.outcome === 'left';
  const won = result.outcome === 'win';
  const seconds = Math.max(0, Math.floor(result.seconds || 0));
  const kills = Math.max(0, result.kills || 0);
  const damage = Math.max(0, Math.floor(result.damage || 0));
  const chests = Math.max(0, result.chests || 0);
  const placement = Math.max(1, Math.min(PLAYER_COUNT, result.placement || PLAYER_COUNT));
  const timeXp = Math.min(1500, seconds * 2);
  const killXp = kills * 250;
  const damageXp = Math.floor(damage / 4);
  const chestXp = chests * 50;
  const placementXp = left ? 0 : (PLAYER_COUNT - placement) * 40;
  const winXp = won ? 1200 : 0;
  const total = timeXp + killXp + damageXp + chestXp + placementXp + winXp;
  return { timeXp, killXp, damageXp, chestXp, placementXp, winXp, total };
}

export function recordMatchStats(profile, result) {
  const s = profile.stats;
  const placement = Math.max(1, Math.min(PLAYER_COUNT, result.placement || PLAYER_COUNT));
  s.matches += 1;
  if (result.outcome === 'win') s.wins += 1;
  s.kills += Math.max(0, result.kills || 0);
  s.damage += Math.max(0, Math.floor(result.damage || 0));
  s.chests += Math.max(0, result.chests || 0);
  s.timePlayed += Math.max(0, Math.floor(result.seconds || 0));
  if (result.outcome !== 'left') {
    if (placement <= 10) s.top10 += 1;
    if (!s.bestPlacement || placement < s.bestPlacement) s.bestPlacement = placement;
  }
  return s;
}

export function profileNetPayload(profile) {
  return { id: profile.id, code: profile.code, name: profile.name, level: levelInfo(profile).level, skin: profile.equipped.skin };
}
