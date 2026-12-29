// FORTNIGHT Chapter 3 - game data. All weapons and items are original designs.
export const GAME_TITLE = 'FORTNIGHT';
export const CHAPTER_LABEL = 'CHAPTER 3';
export const WORLD = 3840;
export const TILE = 64;
export const GRID = WORLD / TILE;
export const XP_PER_LEVEL = 750;
export const PASS_TIERS = 30;
export const PLAYER_COUNT = 33; // 1 player + 32 bots
export const ISLAND_MARGIN = 150;

export const RARITY = {
  common: { name: 'Common', color: '#c7ccd8', dark: '#6f7687', glow: '#e6e9f0', rank: 0 },
  uncommon: { name: 'Uncommon', color: '#5bd45a', dark: '#21813d', glow: '#a4ff9f', rank: 1 },
  rare: { name: 'Rare', color: '#3f9bff', dark: '#1852b5', glow: '#8fc7ff', rank: 2 },
  epic: { name: 'Epic', color: '#c05cff', dark: '#6d24b8', glow: '#e2a8ff', rank: 3 },
  legendary: { name: 'Legendary', color: '#ffb339', dark: '#b86608', glow: '#ffe08a', rank: 4 }
};

export const AMMO = {
  light: { name: 'Light Ammo', short: 'LIGHT', color: '#8ee6ff', pickup: 36, max: 999 },
  medium: { name: 'Medium Ammo', short: 'MED', color: '#a6e46b', pickup: 30, max: 999 },
  heavy: { name: 'Heavy Ammo', short: 'HEAVY', color: '#ffb15c', pickup: 8, max: 999 },
  shells: { name: 'Shells', short: 'SHELLS', color: '#ff7373', pickup: 10, max: 999 },
  rockets: { name: 'Rockets', short: 'ROCKETS', color: '#ffd447', pickup: 2, max: 99 }
};

export const WEAPON_CLASSES = [
  'Assault Rifle', 'Shotgun', 'SMG', 'Pistol', 'Sniper Rifle', 'Explosive', 'Throwable', 'Healing'
];

// ---------- Weapons: 3 ARs, 3 shotguns, 3 SMGs, 3 pistols, 3 snipers, 2 explosives ----------
const W = (id, def) => ({
  id, kind: 'weapon', pellets: 1, burst: 1, burstGap: 0, auto: false,
  aoe: 0, scope: false, scopeZoom: 1.2, icon: 'rifle', ...def
});

export const WEAPON_DEFS = [
  // Assault rifles
  W('ranger_ar', {
    name: 'Ranger Assault Rifle', class: 'Assault Rifle', rarity: 'uncommon', ammo: 'medium',
    damage: 25, fireRate: 4.0, mag: 30, reload: 2.1, spread: 3.4, adsSpread: 1.2,
    range: 1050, speed: 1500, auto: true, pickupAmmo: 36, icon: 'rifle',
    desc: 'Reliable all-round rifle. Steady recoil and good range.'
  }),
  W('patrol_burst', {
    name: 'Patrol Burst Rifle', class: 'Assault Rifle', rarity: 'rare', ammo: 'medium',
    damage: 28, fireRate: 1.9, burst: 3, burstGap: 0.065, mag: 30, reload: 2.35, spread: 2.5, adsSpread: 0.9,
    range: 1150, speed: 1600, auto: false, pickupAmmo: 30, icon: 'burst',
    desc: 'Fires a tight 3-round burst. Strong at mid range.'
  }),
  W('hammer_ar', {
    name: 'Hammer Assault Rifle', class: 'Assault Rifle', rarity: 'epic', ammo: 'medium',
    damage: 35, fireRate: 2.9, mag: 25, reload: 2.4, spread: 3.0, adsSpread: 1.0,
    range: 1100, speed: 1700, auto: true, pickupAmmo: 30, icon: 'rifle',
    desc: 'Slow-firing heavy hitter with high damage per shot.'
  }),
  // Shotguns
  W('pump_scatter', {
    name: 'Pump Scattergun', class: 'Shotgun', rarity: 'uncommon', ammo: 'shells',
    damage: 10, pellets: 9, fireRate: 0.72, mag: 5, reload: 2.9, spread: 8.0, adsSpread: 6.4,
    range: 340, speed: 1200, auto: false, pickupAmmo: 8, icon: 'shotgun',
    desc: 'Hard-hitting close range scattergun. Aim carefully.'
  }),
  W('auto_scatter', {
    name: 'Auto Scattergun', class: 'Shotgun', rarity: 'rare', ammo: 'shells',
    damage: 8, pellets: 9, fireRate: 1.45, mag: 8, reload: 2.6, spread: 9.0, adsSpread: 7.0,
    range: 330, speed: 1200, auto: true, pickupAmmo: 12, icon: 'shotgun',
    desc: 'Fast-firing shotgun that shreds shields up close.'
  }),
  W('double_barrel', {
    name: 'Twin Barrel Boomstick', class: 'Shotgun', rarity: 'epic', ammo: 'shells',
    damage: 12, pellets: 12, burst: 2, burstGap: 0.11, fireRate: 0.95, mag: 2, reload: 2.2,
    spread: 7.5, adsSpread: 5.5, range: 380, speed: 1250, auto: false, pickupAmmo: 8, icon: 'double',
    desc: 'Two brutal shots in quick succession. Reload often.'
  }),
  // SMGs
  W('rapid_smg', {
    name: 'Rapid SMG', class: 'SMG', rarity: 'uncommon', ammo: 'light',
    damage: 12, fireRate: 8.0, mag: 32, reload: 2.0, spread: 4.6, adsSpread: 2.6,
    range: 720, speed: 1400, auto: true, pickupAmmo: 48, icon: 'smg',
    desc: 'High fire rate for close and mid range fights.'
  }),
  W('compact_smg', {
    name: 'Compact SMG', class: 'SMG', rarity: 'rare', ammo: 'light',
    damage: 15, fireRate: 6.5, mag: 30, reload: 2.2, spread: 4.0, adsSpread: 2.2,
    range: 760, speed: 1400, auto: true, pickupAmmo: 42, icon: 'smg',
    desc: 'Balanced SMG with controlled spread.'
  }),
  W('stinger_smg', {
    name: 'Stinger SMG', class: 'SMG', rarity: 'epic', ammo: 'light',
    damage: 17, fireRate: 8.5, mag: 36, reload: 2.45, spread: 4.4, adsSpread: 2.4,
    range: 780, speed: 1450, auto: true, pickupAmmo: 45, icon: 'smg',
    desc: 'Epic SMG with a huge burst of accurate fire.'
  }),
  // Pistols
  W('sidekick', {
    name: 'Sidekick Pistol', class: 'Pistol', rarity: 'common', ammo: 'light',
    damage: 25, fireRate: 3.5, mag: 12, reload: 1.4, spread: 2.8, adsSpread: 1.3,
    range: 800, speed: 1500, auto: false, pickupAmmo: 24, icon: 'pistol',
    desc: 'Trusty starter pistol. Accurate and quick to reload.'
  }),
  W('trail_revolver', {
    name: 'Trail Revolver', class: 'Pistol', rarity: 'rare', ammo: 'medium',
    damage: 44, fireRate: 1.9, mag: 6, reload: 2.0, spread: 2.6, adsSpread: 1.0,
    range: 900, speed: 1600, auto: false, pickupAmmo: 12, icon: 'revolver',
    desc: 'Six heavy shots with excellent accuracy.'
  }),
  W('hand_cannon', {
    name: 'Hand Cannon', class: 'Pistol', rarity: 'epic', ammo: 'heavy',
    damage: 72, fireRate: 1.1, mag: 6, reload: 2.2, spread: 3.0, adsSpread: 0.9,
    range: 1050, speed: 1800, auto: false, pickupAmmo: 8, icon: 'cannon',
    desc: 'A pocket sniper. Huge damage, slow fire rate.'
  }),
  // Snipers
  W('bolt_sniper', {
    name: 'Bolt Sniper', class: 'Sniper Rifle', rarity: 'epic', ammo: 'heavy',
    damage: 110, fireRate: 0.52, mag: 3, reload: 3.0, spread: 5.0, adsSpread: 0.12,
    range: 1900, speed: 2600, auto: false, scope: true, scopeZoom: 1.3, pickupAmmo: 4, icon: 'sniper',
    desc: 'One shot, one elimination. Scope in with right click.'
  }),
  W('marksman', {
    name: 'Marksman Rifle', class: 'Sniper Rifle', rarity: 'rare', ammo: 'heavy',
    damage: 46, fireRate: 1.9, mag: 8, reload: 2.6, spread: 3.4, adsSpread: 0.35,
    range: 1550, speed: 2300, auto: false, scope: true, scopeZoom: 1.16, pickupAmmo: 10, icon: 'sniper',
    desc: 'Semi-auto rifle for steady long range pressure.'
  }),
  W('semi_sniper', {
    name: 'Semi-Auto Sniper', class: 'Sniper Rifle', rarity: 'legendary', ammo: 'heavy',
    damage: 82, fireRate: 0.85, mag: 6, reload: 2.9, spread: 4.2, adsSpread: 0.18,
    range: 1750, speed: 2600, auto: false, scope: true, scopeZoom: 1.25, pickupAmmo: 8, icon: 'sniper',
    desc: 'Legendary sniper with faster follow-up shots.'
  }),
  // Explosives
  W('rocket_launcher', {
    name: 'Rocket Launcher', class: 'Explosive', rarity: 'legendary', ammo: 'rockets',
    damage: 105, fireRate: 0.5, mag: 1, reload: 2.5, spread: 1.2, adsSpread: 0.5,
    range: 1500, speed: 760, auto: false, aoe: 120, selfDamage: 0.35, projectile: 'rocket',
    pickupAmmo: 2, icon: 'rocket',
    desc: 'Splash damage weapon. Breaks builds and groups of enemies.'
  }),
  W('grenade_launcher', {
    name: 'Grenade Launcher', class: 'Explosive', rarity: 'epic', ammo: 'rockets',
    damage: 74, fireRate: 1.15, mag: 6, reload: 2.8, spread: 2.2, adsSpread: 1.2,
    range: 1150, speed: 640, auto: false, aoe: 95, selfDamage: 0.25, projectile: 'grenade',
    pickupAmmo: 4, icon: 'launcher',
    desc: 'Lobs explosive rounds. Great for cracking forts.'
  })
];

export const WEAPONS = Object.fromEntries(WEAPON_DEFS.map((w) => [w.id, w]));

// ---------- Throwables and healing (3 throwables, 4 healing items) ----------
export const CONSUMABLE_DEFS = [
  {
    id: 'grenade', kind: 'throwable', name: 'Grenade', rarity: 'uncommon', stack: 5, icon: 'grenade',
    damage: 88, aoe: 100, fuse: 1.6, throwSpeed: 640, selfDamage: 0.2,
    desc: 'Bounces a little, then explodes. Damages builds too.'
  },
  {
    id: 'firefly', kind: 'throwable', name: 'Firefly Jar', rarity: 'rare', stack: 3, icon: 'firefly',
    damage: 45, aoe: 80, fuse: 1.2, throwSpeed: 600, selfDamage: 0.15,
    fireDps: 20, fireDuration: 3.5, fireRadius: 82,
    desc: 'Shatters into a burning patch that keeps damaging enemies.'
  },
  {
    id: 'shock_orb', kind: 'throwable', name: 'Shockwave Orb', rarity: 'epic', stack: 2, icon: 'orb',
    damage: 12, aoe: 120, fuse: 0.8, throwSpeed: 700, knockback: 560, selfDamage: 0,
    desc: 'Blasts everyone away, including you. Great for escaping the storm.'
  },
  {
    id: 'bandage', kind: 'heal', name: 'Bandages', rarity: 'uncommon', stack: 10, icon: 'bandage',
    useTime: 0.9, heal: 15, healthCap: 75, desc: 'Heals 15 health. Works up to 75 health.'
  },
  {
    id: 'mini_shield', kind: 'heal', name: 'Mini Shield', rarity: 'uncommon', stack: 6, icon: 'mini',
    useTime: 1.0, shield: 25, shieldCap: 50, desc: 'Grants 25 shield. Works up to 50 shield.'
  },
  {
    id: 'shield_potion', kind: 'heal', name: 'Shield Potion', rarity: 'rare', stack: 3, icon: 'potion',
    useTime: 2.0, shield: 50, shieldCap: 100, desc: 'Grants 50 shield. Works up to 100 shield.'
  },
  {
    id: 'medkit', kind: 'heal', name: 'Medkit', rarity: 'rare', stack: 3, icon: 'medkit',
    useTime: 2.6, heal: 100, healthCap: 100, desc: 'Restores health to full.'
  }
];

export const CONSUMABLES = Object.fromEntries(CONSUMABLE_DEFS.map((c) => [c.id, c]));
export const ITEMS = { ...WEAPONS, ...CONSUMABLES };
export const CHEST_WEAPON_POOL = WEAPON_DEFS.map((w) => w.id);
export const CHEST_UTILITY_POOL = CONSUMABLE_DEFS.map((c) => c.id);

// ---------- Cosmetics: 12 skins, 12 pickaxes, 12 gliders (2 starters + 10 pass each) ----------
export const SKINS = [
  {
    id: 'spark', name: 'Spark Striker', rarity: 'rare', starter: true, tier: 0, style: 'hero', hat: 'none',
    hairStyle: 'spiky', skinTone: '#e8b58c', hair: '#2b2f4a', primary: '#1f7bff', secondary: '#19315e', accent: '#ffd23f',
    desc: 'A fearless island hero with a lightning streak.'
  },
  {
    id: 'moss', name: 'Mossy Scout', rarity: 'uncommon', starter: true, tier: 0, style: 'hoodie', hat: 'beanie',
    hairStyle: 'bun', skinTone: '#c98d63', hair: '#4b2e22', primary: '#3f9c58', secondary: '#5b4630', accent: '#f4d35e',
    desc: 'A calm explorer who knows every path through the woods.'
  },
  {
    id: 'frost', name: 'Frostbite', rarity: 'epic', tier: 1, style: 'frost', hat: 'icecrown',
    hairStyle: 'long', skinTone: '#f1d8cf', hair: '#dff6ff', primary: '#5ac8ff', secondary: '#1c4a8a', accent: '#e8fbff',
    desc: 'Ruler of the frozen peaks. Cool under pressure.'
  },
  {
    id: 'cuddle', name: 'Cuddle Cub', rarity: 'rare', tier: 4, style: 'hoodie', hat: 'beanie', ears: true,
    hairStyle: 'bun', skinTone: '#f0c29b', hair: '#ff7eb6', primary: '#ff7eb6', secondary: '#7a3b8f', accent: '#ffe0f0',
    desc: 'Soft on the outside. Fierce in a build fight.'
  },
  {
    id: 'miner', name: 'Shifty Miner', rarity: 'rare', tier: 7, style: 'worker', hat: 'hardhat',
    hairStyle: 'short', skinTone: '#d59a6f', hair: '#3a2a1f', primary: '#ff9f1c', secondary: '#383d4f', accent: '#ffe066',
    desc: 'Never stops digging for materials.'
  },
  {
    id: 'reporter', name: 'Daily Scoop', rarity: 'epic', tier: 10, style: 'reporter', hat: 'none',
    hairStyle: 'short', skinTone: '#8a5a3c', hair: '#1f1a1a', primary: '#f0f4f8', secondary: '#b91c2e', accent: '#222831',
    desc: 'Always first on the scene of a Victory Royale.'
  },
  {
    id: 'captain', name: 'Cove Captain', rarity: 'epic', tier: 13, style: 'captain', hat: 'tricorn',
    hairStyle: 'long', skinTone: '#b97a52', hair: '#201614', primary: '#0f766e', secondary: '#1e293b', accent: '#ffd166',
    desc: 'Commands the lagoon with a golden compass.'
  },
  {
    id: 'racer', name: 'Turbo Racer', rarity: 'rare', tier: 16, style: 'racer', hat: 'helmet',
    hairStyle: 'mohawk', skinTone: '#f0c29b', hair: '#ff5d2e', primary: '#ff3d3d', secondary: '#1b1b2f', accent: '#ffd23f',
    desc: 'Lives for the finish line. Slides into every fight.'
  },
  {
    id: 'tech', name: 'Signal Tech', rarity: 'epic', tier: 19, style: 'tech', hat: 'visor',
    hairStyle: 'short', skinTone: '#7c4a32', hair: '#141414', primary: '#e2e8f0', secondary: '#5b21b6', accent: '#22d3ee',
    desc: 'Tracks the storm from Signal Station. Always online.'
  },
  {
    id: 'royal', name: 'Royal Guard', rarity: 'legendary', tier: 22, style: 'armor', hat: 'crown', cape: true,
    hairStyle: 'short', skinTone: '#d9a37c', hair: '#5c3b1e', primary: '#6d28d9', secondary: '#1e1b4b', accent: '#ffd23f',
    desc: 'Sworn defender of the island crown.'
  },
  {
    id: 'ember', name: 'Ember Dragon', rarity: 'legendary', tier: 25, style: 'dragon', hat: 'horns', cape: true,
    hairStyle: 'spiky', skinTone: '#e2a07a', hair: '#1a1110', primary: '#b91c1c', secondary: '#3f1d1d', accent: '#ffb703',
    desc: 'Breathes fire on enemy forts.'
  },
  {
    id: 'cosmic', name: 'Cosmic Drifter', rarity: 'legendary', tier: 28, style: 'galaxy', hat: 'halo',
    hairStyle: 'long', skinTone: '#a58bd0', hair: '#e0e7ff', primary: '#312e81', secondary: '#0f172a', accent: '#4ee6ff',
    desc: 'Floats above the island. Finished the whole pass.'
  }
];

export const PICKAXES = [
  { id: 'rusty', name: 'Rusty Ranger', rarity: 'common', starter: true, tier: 0, shape: 'pick', primary: '#a46a3f', secondary: '#8b95a3', accent: '#d7a86e', glow: '', desc: 'A classic pickaxe. Solid and dependable.' },
  { id: 'lumber', name: 'Lumber Legend', rarity: 'uncommon', starter: true, tier: 0, shape: 'axe', primary: '#c9473b', secondary: '#c8d0da', accent: '#ffe0a3', glow: '', desc: 'Chops trees fast and looks good doing it.' },
  { id: 'icebreaker', name: 'Ice Breaker', rarity: 'rare', starter: false, tier: 2, shape: 'ice', primary: '#6fdcff', secondary: '#ffffff', accent: '#bff4ff', glow: '#6fdcff', desc: 'Carved from the coldest peak on the island.' },
  { id: 'candy', name: 'Candy Cane', rarity: 'rare', starter: false, tier: 5, shape: 'candy', primary: '#ff4d6d', secondary: '#ffffff', accent: '#ffd6e0', glow: '', desc: 'Sweet on the swing. Sharp on the hit.' },
  { id: 'boltbash', name: 'Bolt Basher', rarity: 'rare', starter: false, tier: 8, shape: 'hammer', primary: '#8b98ab', secondary: '#36455f', accent: '#4ee6ff', glow: '#4ee6ff', desc: 'Built from spare parts at Signal Station.' },
  { id: 'goldfork', name: 'Golden Fork', rarity: 'epic', starter: false, tier: 11, shape: 'fork', primary: '#ffd23f', secondary: '#fff3b0', accent: '#ffb300', glow: '#ffd23f', desc: 'For the hungriest loot goblins.' },
  { id: 'neonedge', name: 'Neon Edge', rarity: 'epic', starter: false, tier: 14, shape: 'blade', primary: '#4ee6ff', secondary: '#ff4fd8', accent: '#ffffff', glow: '#4ee6ff', desc: 'Glows bright enough to light up Tilted Heights.' },
  { id: 'coral', name: 'Coral Crusher', rarity: 'rare', starter: false, tier: 17, shape: 'coral', primary: '#ff7a8a', secondary: '#2ec4b6', accent: '#ffe0d6', glow: '', desc: 'Pulled straight from Cove lagoon.' },
  { id: 'starslicer', name: 'Star Slicer', rarity: 'epic', starter: false, tier: 20, shape: 'star', primary: '#8b5cf6', secondary: '#ffd23f', accent: '#ffffff', glow: '#c4b5fd', desc: 'Cuts through forts like a shooting star.' },
  { id: 'crowncleaver', name: 'Crown Cleaver', rarity: 'legendary', starter: false, tier: 23, shape: 'crown', primary: '#ffcc33', secondary: '#7c3aed', accent: '#fff7cc', glow: '#ffcc33', desc: 'Royalty only. Heavy, shiny, unstoppable.' },
  { id: 'dragontooth', name: 'Dragon Tooth', rarity: 'legendary', starter: false, tier: 26, shape: 'scythe', primary: '#ff5a3c', secondary: '#2b1414', accent: '#ffd23f', glow: '#ff7a45', desc: 'Forged from an Ember Dragon scale.' },
  { id: 'galaxygrip', name: 'Galaxy Grip', rarity: 'legendary', starter: false, tier: 29, shape: 'orb', primary: '#6d5dfc', secondary: '#141433', accent: '#4ee6ff', glow: '#8b7dff', desc: 'Holds a tiny galaxy in every swing.' }
];

export const GLIDERS = [
  { id: 'canvas', name: 'Canvas Cruiser', rarity: 'common', starter: true, tier: 0, shape: 'umbrella', primary: '#2f8cff', secondary: '#173a72', accent: '#ffd23f', glow: '', desc: 'The classic drop umbrella. Free for everyone.' },
  { id: 'sunset', name: 'Sunset Sail', rarity: 'uncommon', starter: true, tier: 0, shape: 'kite', primary: '#ff8a3d', secondary: '#ff4f8a', accent: '#ffe066', glow: '', desc: 'Catch the evening wind over Sleepy Shore.' },
  { id: 'frostwing', name: 'Frost Wing', rarity: 'rare', starter: false, tier: 3, shape: 'wing', primary: '#7fe3ff', secondary: '#e9fbff', accent: '#2f8cff', glow: '#9beaff', desc: 'Glides on frozen air.' },
  { id: 'cuddlecloud', name: 'Cuddle Cloud', rarity: 'rare', starter: false, tier: 6, shape: 'cloud', primary: '#ff9ecb', secondary: '#ffffff', accent: '#ff5fa2', glow: '', desc: 'A soft cloud that somehow holds your weight.' },
  { id: 'board', name: 'Turbo Board', rarity: 'rare', starter: false, tier: 9, shape: 'board', primary: '#ff3d3d', secondary: '#1b1b2f', accent: '#ffd23f', glow: '#ff6b4a', desc: 'A hoverboard tuned at Chonker Raceway.' },
  { id: 'neonray', name: 'Neon Ray', rarity: 'epic', starter: false, tier: 12, shape: 'ray', primary: '#3fe6ff', secondary: '#ff4fd8', accent: '#ffffff', glow: '#3fe6ff', desc: 'A glowing manta that lights the night sky.' },
  { id: 'gull', name: 'Golden Gull', rarity: 'epic', starter: false, tier: 15, shape: 'gull', primary: '#ffffff', secondary: '#ffcc33', accent: '#ffb300', glow: '#ffd23f', desc: 'Cuts through the clouds with golden wings.' },
  { id: 'coralkite', name: 'Coral Kite', rarity: 'rare', starter: false, tier: 18, shape: 'coralkite', primary: '#ff7a8a', secondary: '#2ec4b6', accent: '#ffe0d6', glow: '', desc: 'Bright, breezy and built for Command Cove.' },
  { id: 'shuttle', name: 'Star Shuttle', rarity: 'epic', starter: false, tier: 21, shape: 'ship', primary: '#6d5dfc', secondary: '#1f1b4d', accent: '#ffd23f', glow: '#7c6cff', desc: 'A tiny starship with big thrusters.' },
  { id: 'boltwing', name: 'Bolt Wing', rarity: 'epic', starter: false, tier: 24, shape: 'crownwing', primary: '#ffd23f', secondary: '#2f8cff', accent: '#ffffff', glow: '#ffe066', desc: 'Rides the storm like a bolt of lightning.' },
  { id: 'crownglider', name: 'Crown Glider', rarity: 'legendary', starter: false, tier: 27, shape: 'crown', primary: '#ffcc33', secondary: '#6d28d9', accent: '#fff3b0', glow: '#ffd23f', desc: 'A royal canopy for island champions.' },
  { id: 'cosmicsail', name: 'Cosmic Sail', rarity: 'legendary', starter: false, tier: 30, shape: 'sail', primary: '#4c3fd6', secondary: '#12123a', accent: '#4ee6ff', glow: '#7f7bff', desc: 'The final reward of the Chapter 3 pass.' }
];

export const SKIN_MAP = Object.fromEntries(SKINS.map((s) => [s.id, s]));
export const PICKAXE_MAP = Object.fromEntries(PICKAXES.map((p) => [p.id, p]));
export const GLIDER_MAP = Object.fromEntries(GLIDERS.map((g) => [g.id, g]));
export const COSMETIC_LISTS = { skins: SKINS, pickaxes: PICKAXES, gliders: GLIDERS };
export const COSMETIC_MAPS = { skins: SKIN_MAP, pickaxes: PICKAXE_MAP, gliders: GLIDER_MAP };
export const COSMETIC_LABELS = { skins: 'Skins', pickaxes: 'Pickaxes', gliders: 'Gliders' };

// Reward type cycles every 3 tiers: skin, pickaxe, glider.
export const PASS_REWARDS = Array.from({ length: PASS_TIERS }, (_, i) => {
  const tier = i + 1;
  const mod = tier % 3;
  if (mod === 1) return { tier, type: 'skins', id: SKINS.filter((s) => !s.starter)[Math.floor((tier - 1) / 3)].id };
  if (mod === 2) return { tier, type: 'pickaxes', id: PICKAXES.filter((p) => !p.starter)[Math.floor((tier - 2) / 3)].id };
  return { tier, type: 'gliders', id: GLIDERS.filter((g) => !g.starter)[Math.floor((tier - 3) / 3)].id };
});
export const PASS_REWARD_BY_TIER = Object.fromEntries(PASS_REWARDS.map((r) => [r.tier, r]));

// ---------- Chapter 3 island ----------
export const POIS = [
  { id: 'frostfall', name: 'Frostfall Peak', x: 610, y: 580, radius: 260, biome: 'snow', tier: 'hot', layout: 'peak', blurb: 'Snowy lodge and frozen lake.' },
  { id: 'log_landing', name: 'Log Landing', x: 1210, y: 740, radius: 220, biome: 'snow', tier: 'medium', layout: 'lumber', blurb: 'Lumber yard full of wood.' },
  { id: 'cuddle_creek', name: 'Cuddle Creek', x: 720, y: 1270, radius: 230, biome: 'snow', tier: 'medium', layout: 'creek', blurb: 'Cozy cabins in the pines.' },
  { id: 'sleepy_shore', name: 'Sleepy Shore', x: 1680, y: 470, radius: 235, biome: 'grass', tier: 'hot', layout: 'shore', blurb: 'Quiet coastal town.' },
  { id: 'tilted_heights', name: 'Tilted Heights', x: 1930, y: 1660, radius: 285, biome: 'grass', tier: 'hot', layout: 'city', blurb: 'Tall towers and tight streets.' },
  { id: 'greasy_grid', name: 'Greasy Grid', x: 1250, y: 2080, radius: 230, biome: 'grass', tier: 'medium', layout: 'grid', blurb: 'Diner, gas stop and homes.' },
  { id: 'daily_scoop', name: 'Daily Scoop', x: 2810, y: 700, radius: 245, biome: 'grass', tier: 'medium', layout: 'scoop', blurb: 'News HQ with a tall antenna.' },
  { id: 'signal_station', name: 'Signal Station', x: 3130, y: 1520, radius: 205, biome: 'desert', tier: 'low', layout: 'signal', blurb: 'Remote research outpost.' },
  { id: 'chonker_raceway', name: 'Chonker Raceway', x: 2900, y: 2470, radius: 285, biome: 'desert', tier: 'hot', layout: 'raceway', blurb: 'Desert speedway and grandstand.' },
  { id: 'shifty_shafts', name: 'Shifty Shafts', x: 1700, y: 2980, radius: 230, biome: 'desert', tier: 'medium', layout: 'shafts', blurb: 'Mine sheds and rock piles.' },
  { id: 'command_cove', name: 'Command Cove', x: 730, y: 2920, radius: 250, biome: 'grass', tier: 'hot', layout: 'cove', blurb: 'Lagoon fortress with big loot.' },
  { id: 'sunny_springs', name: 'Sunny Springs', x: 2270, y: 3160, radius: 210, biome: 'grass', tier: 'low', layout: 'springs', blurb: 'Small homes and a warm pool.' }
];
export const POI_MAP = Object.fromEntries(POIS.map((p) => [p.id, p]));

export const STORM = {
  initialRadius: 2900,
  phases: [
    { wait: 45, shrink: 25, radius: 1550, damage: 1 },
    { wait: 22, shrink: 22, radius: 950, damage: 2 },
    { wait: 18, shrink: 18, radius: 560, damage: 4 },
    { wait: 14, shrink: 14, radius: 320, damage: 7 },
    { wait: 11, shrink: 11, radius: 170, damage: 10 },
    { wait: 9, shrink: 14, radius: 55, damage: 15 }
  ]
};

export const BOT_NAMES = [
  'PixelPine', 'NovaFox', 'TurboTaco', 'MossyMango', 'KiloBreeze', 'LunaLoot', 'BoltBunny', 'EchoOtter',
  'FableFrost', 'GizmoGale', 'HexHarbor', 'IvyInferno', 'JoltJaguar', 'KiwiKnight', 'LoopLynx', 'MangoMite',
  'NimbusNed', 'OrbitOwl', 'PlumPilot', 'QuillQuartz', 'RiffRaven', 'SableSprint', 'TangoTitan', 'UmbraUnit',
  'VibeViper', 'WispWolf', 'XenoXpress', 'YuzuYeti', 'ZestZephyr', 'AcornAce', 'BrambleBolt', 'CinderCub',
  'DriftDingo', 'FizzFalcon', 'GlowGopher', 'HoneyHawk'
];

// ---------- Bindings ----------
export const DEFAULT_BINDS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  sprint: 'ShiftLeft', slide: 'ControlLeft', jump: 'Space',
  interact: 'KeyE', reload: 'KeyR', build: 'KeyQ',
  wall: 'KeyZ', floor: 'KeyX', ramp: 'KeyC', cone: 'KeyV',
  edit: 'KeyF', material: 'KeyB', upgrade: 'KeyT', drop: 'KeyG',
  map: 'Tab', pause: 'Escape'
};
export const BIND_ACTIONS = [
  { id: 'forward', label: 'Move Forward' }, { id: 'back', label: 'Move Back' },
  { id: 'left', label: 'Move Left' }, { id: 'right', label: 'Move Right' },
  { id: 'sprint', label: 'Sprint' }, { id: 'slide', label: 'Crouch / Slide' }, { id: 'jump', label: 'Jump / Mantle' },
  { id: 'interact', label: 'Interact / Pick Up' }, { id: 'reload', label: 'Reload' },
  { id: 'build', label: 'Toggle Build Mode' }, { id: 'wall', label: 'Build Wall' },
  { id: 'floor', label: 'Build Floor' }, { id: 'ramp', label: 'Build Ramp' }, { id: 'cone', label: 'Build Cone' },
  { id: 'edit', label: 'Edit Build' }, { id: 'material', label: 'Next Material' }, { id: 'upgrade', label: 'Upgrade Build' },
  { id: 'drop', label: 'Drop Item' }, { id: 'map', label: 'Open Map' }, { id: 'pause', label: 'Pause Menu' }
];
const KEY_LABELS = {
  ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl',
  AltLeft: 'L-Alt', AltRight: 'R-Alt', Space: 'Space', Tab: 'Tab', Escape: 'Esc', Enter: 'Enter',
  Backspace: 'Backspace', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  Mouse3: 'Mouse Side 1', Mouse4: 'Mouse Side 2'
};
export function keyLabel(code) {
  if (!code) return '?';
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
}

// ---------- Graphics, sound and gameplay settings ----------
export const GRAPHICS_PRESETS = {
  potato: {
    label: 'Potato', tagline: 'Very old PCs', icon: 'P', dprCap: 1, renderScale: 0.7, maxFps: 30,
    shadows: false, bloom: false, particles: 'off', worldDetail: 0.33, stormEffects: false, damageVignette: false,
    desc: '30 FPS cap, 70% resolution, no shadows, no glow, no particles.'
  },
  low: {
    label: 'Low', tagline: 'Light', icon: 'L', dprCap: 1, renderScale: 0.85, maxFps: 60,
    shadows: false, bloom: false, particles: 'low', worldDetail: 0.5, stormEffects: true, damageVignette: true,
    desc: '60 FPS, clean look, light effects.'
  },
  medium: {
    label: 'Medium', tagline: 'Balanced', icon: 'M', dprCap: 1.5, renderScale: 1.0, maxFps: 120,
    shadows: true, bloom: true, particles: 'medium', worldDetail: 0.75, stormEffects: true, damageVignette: true,
    desc: 'Soft shadows, bloom glow and more particles.'
  },
  high: {
    label: 'High', tagline: 'Best visuals', icon: 'H', dprCap: 2, renderScale: 1.0, maxFps: 144,
    shadows: true, bloom: true, particles: 'high', worldDetail: 0.95, stormEffects: true, damageVignette: true,
    desc: 'Best 3D look: soft shadows, bloom glow, high resolution, full effects.'
  }
};
export const PARTICLE_LIMITS = { off: 0, low: 60, medium: 160, high: 360 };
export const FPS_OPTIONS = [30, 60, 90, 120, 144, 0];

// ---------- Small helpers ----------
export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
