// FORTNIGHT Chapter 3 - app bootstrap, menu views, settings, locker, battle pass, friends and match flow.
import {
  SKINS, SKIN_MAP, PICKAXE_MAP, GLIDER_MAP, COSMETIC_LISTS, COSMETIC_MAPS, COSMETIC_LABELS,
  PASS_REWARDS, PASS_TIERS, BIND_ACTIONS, GRAPHICS_PRESETS, FPS_OPTIONS,
  keyLabel, formatTime
} from './data.js';
import {
  loadProfile, saveProfile, levelInfo, addXp, tierStatus, claimTier, claimAllTiers, equipCosmetic,
  applyGraphicsPreset, setBind, resetBinds, computeMatchXp, recordMatchStats
} from './profile.js';
import { GameAudio } from './audio.js';
import { LobbyScene } from './lobby.js';
import { SocialClient } from './net.js';
import { paintCosmeticThumb, drawCharacterPortrait, rarityOf } from './cosmetics.js';
import { Game } from './game3d.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let profile = null;
let audio = null;
let lobbyScene = null;
let net = null;
let game = null;
let activeMatch = false;
let currentView = 'play';
let resultOpen = false;
let pendingInvite = null;
let captureBind = null;
let settingsTab = 'graphics';
let lockerTab = 'skins';
let lockerSelected = { skins: null, pickaxes: null, gliders: null };
let lastEquipKey = '';

const TOGGLE_MAP = {
  'set-show-fps': 'showFps', 'set-shadows': 'shadows', 'set-damage-numbers': 'damageNumbers',
  'set-storm-effects': 'stormEffects', 'set-screen-shake': 'screenShake', 'set-damage-vignette': 'damageVignette',
  'set-music-enabled': 'musicEnabled', 'set-turbo-build': 'turboBuild', 'set-auto-material': 'autoMaterial'
};

// ============================================================
// SMALL UI HELPERS
// ============================================================
function toast(text, tone = 'info') {
  const host = $('#toasts');
  if (!host || !text) return;
  const el = document.createElement('div');
  el.className = `toast ${tone || 'info'}`;
  el.textContent = text;
  host.appendChild(el);
  while (host.children.length > 4) host.firstElementChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 280); }, 3800);
}

function refreshNavDot() {
  const d = $('#nav-friend-dot');
  if (d) d.classList.toggle('hidden', !(net && net.incoming.length > 0));
}

function refreshTopbar() {
  const li = levelInfo(profile);
  const level = $('#top-level'); if (level) level.textContent = `LVL ${li.level}`;
  const name = $('#top-name'); if (name) name.textContent = profile.name;
  const fill = $('#top-xp-fill'); if (fill) fill.style.width = `${(li.progress * 100).toFixed(1)}%`;
  const text = $('#top-xp-text'); if (text) text.textContent = `${li.xpInLevel} / ${li.xpNeeded} XP`;
  const card = $('#card-level'); if (card) card.textContent = `LVL ${li.level}`;
  const fps = $('#menu-fps'); if (fps) fps.classList.toggle('hidden', !profile.settings.showFps);
}

// ============================================================
// PLAY VIEW
// ============================================================
function renderPlaySide() {
  if (!net) return;
  const s = profile.stats;
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  setText('stat-matches', s.matches || 0);
  setText('stat-wins', s.wins || 0);
  setText('stat-kills', s.kills || 0);
  setText('stat-best', s.bestPlacement ? `#${s.bestPlacement}` : '—');
  const inp = $('#profile-name-input');
  if (inp && document.activeElement !== inp) inp.value = profile.name;

  const party = net.party;
  const others = party ? Math.max(0, party.members.length - 1) : 0;
  const onlineFriends = net.onlineFriends().length;
  const info = $('#play-party-info');
  if (info) {
    info.innerHTML = `<div class="mini-label">YOUR PARTY</div><div class="party-line"><span class="party-badge">${others > 0 ? `${party.members.length} IN PARTY` : 'SOLO'}</span><span class="muted">${onlineFriends} friend${onlineFriends === 1 ? '' : 's'} online · ${net.onlineCount} on the network</span></div>`;
  }
  const dot = $('#play-net-dot');
  if (dot) {
    dot.classList.toggle('online', net.status === 'online');
    dot.classList.toggle('offline', net.status !== 'online');
    dot.title = net.status === 'online' ? 'Friends network online' : 'Friends network offline';
  }

  const eqKey = `${profile.equipped.skin}|${profile.equipped.pickaxe}|${profile.equipped.glider}`;
  if (eqKey !== lastEquipKey) {
    lastEquipKey = eqKey;
    const sk = SKIN_MAP[profile.equipped.skin] || SKINS[0];
    const pk = PICKAXE_MAP[profile.equipped.pickaxe] || COSMETIC_LISTS.pickaxes[0];
    const gl = GLIDER_MAP[profile.equipped.glider] || COSMETIC_LISTS.gliders[0];
    paintCosmeticThumb($('#equip-mini-skin'), 'skins', sk);
    paintCosmeticThumb($('#equip-mini-pick'), 'pickaxes', pk);
    paintCosmeticThumb($('#equip-mini-glider'), 'gliders', gl);
    setText('equip-mini-skin-name', sk.name);
    setText('equip-mini-pick-name', pk.name);
    setText('equip-mini-glider-name', gl.name);
  }
}

function saveName() {
  const inp = $('#profile-name-input');
  if (!inp) return;
  const name = String(inp.value || '').trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 20 || !/^[A-Za-z0-9 _.-]+$/.test(name)) {
    audio.play('error', { volume: 0.5 });
    toast('Name needs 3–20 letters, numbers, spaces or _ . -', 'error');
    inp.value = profile.name;
    return;
  }
  if (name === profile.name) { toast('That is already your name.', 'info'); return; }
  profile.name = name;
  saveProfile(profile);
  net.updateProfile(profile);
  refreshTopbar();
  renderPlaySide();
  setupDevPanel();
  audio.play('select');
  toast('Display name saved.', 'success');
}

// ============================================================
// DEV PANEL (shown only for the profile named Vasco)
// ============================================================
const DEV_NAME = 'vasco';

function isDevUser() {
  return String(profile?.name || '').trim().toLowerCase() === DEV_NAME;
}

function syncDevPanel() {
  const sel = $('#dev-skin');
  if (sel && profile) sel.value = profile.equipped.skin;
  const st = $('#dev-status');
  if (st) st.textContent = game && activeMatch ? 'Match running.' : 'Start a match for the in-game tools.';
}

function setupDevPanel() {
  const fab = $('#dev-fab');
  if (!isDevUser()) {
    fab?.classList.add('hidden');
    $('#dev-panel')?.classList.add('hidden');
    return;
  }
  if (fab) { fab.classList.remove('hidden'); return; }
  const wrap = document.createElement('div');
  wrap.className = 'dev-wrap';
  wrap.innerHTML = `
    <button id="dev-fab" class="dev-fab" type="button" title="Dev tools">DEV</button>
    <div id="dev-panel" class="dev-panel hidden">
      <div class="dev-head"><span>DEV PANEL</span><button id="dev-close" class="dev-close" type="button" aria-label="Close dev panel">✕</button></div>
      <div class="dev-status" id="dev-status">Start a match for the in-game tools.</div>
      <div class="dev-btns">
        <button type="button" data-dev="tp">Teleport to enemy</button>
        <button type="button" data-dev="bring">Bring enemies here</button>
        <button type="button" data-dev="kill">Kill all enemies</button>
        <button type="button" data-dev="loot">Best loot</button>
        <button type="button" data-dev="heal">Full heal + shield</button>
        <button type="button" data-dev="mats">999 materials</button>
      </div>
      <label class="dev-label" for="dev-skin">SKIN</label>
      <select id="dev-skin">${SKINS.map((s) => `<option value="${esc(s.id)}"${s.id === profile.equipped.skin ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
    </div>`;
  document.body.appendChild(wrap);

  const panel = wrap.querySelector('#dev-panel');
  const status = wrap.querySelector('#dev-status');
  wrap.querySelector('#dev-fab').addEventListener('click', () => {
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) syncDevPanel();
  });
  wrap.querySelector('#dev-close').addEventListener('click', () => panel.classList.add('hidden'));
  const actions = { tp: 'devTeleportToEnemy', bring: 'devBringEnemies', kill: 'devKillAll', loot: 'devBestLoot', heal: 'devHeal', mats: 'devMats' };
  wrap.querySelectorAll('[data-dev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fn = actions[btn.dataset.dev];
      if (!game || !activeMatch || !fn) { status.textContent = 'Start a match to use that.'; return; }
      let text;
      try { text = game[fn](); } catch { text = 'That did not work.'; }
      status.textContent = text || '';
      toast(text || 'Done.', 'info');
    });
  });
  wrap.querySelector('#dev-skin').addEventListener('change', (e) => {
    const id = e.target.value;
    if (!SKIN_MAP[id]) return;
    profile.equipped.skin = id;
    if (Array.isArray(profile.owned?.skins) && !profile.owned.skins.includes(id)) profile.owned.skins.push(id);
    saveProfile(profile);
    if (game && activeMatch) game.devSetSkin(id);
    lastEquipKey = '';
    renderPlaySide(); renderLocker();
    toast(`Skin: ${SKIN_MAP[id].name}`, 'info');
  });
  syncDevPanel();
}

// ============================================================
// LOCKER
// ============================================================
const lockerKey = (cat) => (cat === 'skins' ? 'skin' : cat === 'pickaxes' ? 'pickaxe' : 'glider');

function renderLocker() {
  const grid = $('#locker-grid');
  if (!grid) return;
  const cat = lockerTab, key = lockerKey(cat), list = COSMETIC_LISTS[cat];
  $$('#locker-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.lockerTab === cat));
  const equippedId = profile.equipped[key];
  const selId = lockerSelected[cat] && list.some((i) => i.id === lockerSelected[cat]) ? lockerSelected[cat] : equippedId;
  lockerSelected[cat] = selId;
  const ownedTotal = ['skins', 'pickaxes', 'gliders'].reduce((n, c) => n + profile.owned[c].length, 0);
  const totalAll = COSMETIC_LISTS.skins.length + COSMETIC_LISTS.pickaxes.length + COSMETIC_LISTS.gliders.length;
  const chip = $('#locker-owned-chip');
  if (chip) chip.textContent = `${ownedTotal} / ${totalAll} OWNED`;

  grid.innerHTML = '';
  for (const item of list) {
    const owned = profile.owned[cat].includes(item.id);
    const equipped = equippedId === item.id;
    const rar = rarityOf(item.rarity);
    const card = document.createElement('button');
    card.type = 'button';
    card.dataset.id = item.id;
    card.className = `cos-card${equipped ? ' equipped' : ''}${owned ? '' : ' locked'}${item.id === selId ? ' selected' : ''}`;
    card.style.setProperty('--rarity', rar.color);
    const cv = document.createElement('canvas');
    cv.className = 'cos-thumb'; cv.width = 300; cv.height = 200;
    paintCosmeticThumb(cv, cat, item);
    card.appendChild(cv);
    const info = document.createElement('div');
    info.className = 'cos-info';
    info.innerHTML = `<div class="cos-name">${esc(item.name)}</div><div class="cos-sub"><span class="rarity-tag" style="color:${rar.color}">${esc(rar.name)}</span><span class="cos-state">${equipped ? 'EQUIPPED' : owned ? 'OWNED' : `PASS TIER ${item.tier}`}</span></div>`;
    card.appendChild(info);
    card.addEventListener('click', () => {
      lockerSelected[cat] = item.id;
      for (const c of grid.children) c.classList.toggle('selected', c.dataset.id === item.id);
      renderLockerPreview();
      audio.play('click', { volume: 0.45, minGap: 30 });
    });
    card.addEventListener('dblclick', () => tryEquip(cat, item.id));
    grid.appendChild(card);
  }
  renderLockerPreview();
}

function renderLockerPreview() {
  const cat = lockerTab, key = lockerKey(cat);
  const id = lockerSelected[cat] || profile.equipped[key];
  const item = COSMETIC_MAPS[cat][id];
  if (!item) return;
  paintCosmeticThumb($('#locker-preview-canvas'), cat, item);
  const rar = rarityOf(item.rarity);
  const rarEl = $('#locker-preview-rarity');
  if (rarEl) { rarEl.textContent = rar.name; rarEl.style.color = rar.color; }
  const nameEl = $('#locker-preview-name'); if (nameEl) nameEl.textContent = item.name;
  const descEl = $('#locker-preview-desc'); if (descEl) descEl.textContent = item.desc || '';
  const owned = profile.owned[cat].includes(item.id);
  const equipped = profile.equipped[key] === item.id;
  const btn = $('#locker-preview-btn');
  if (btn) {
    btn.dataset.cat = cat; btn.dataset.id = item.id;
    if (equipped) { btn.textContent = 'EQUIPPED'; btn.disabled = true; }
    else if (owned) { btn.textContent = 'EQUIP'; btn.disabled = false; }
    else { btn.textContent = `UNLOCKS AT PASS TIER ${item.tier}`; btn.disabled = true; }
  }
}

function tryEquip(cat, id) {
  const item = COSMETIC_MAPS[cat]?.[id];
  if (!item) return;
  if (!profile.owned[cat].includes(id)) {
    audio.play('error', { volume: 0.5 });
    toast(`${item.name} unlocks at Battle Pass tier ${item.tier}.`, 'info');
    return;
  }
  if (profile.equipped[lockerKey(cat)] === id) return;
  if (!equipCosmetic(profile, cat, id)) return;
  saveProfile(profile);
  net.updateProfile(profile);
  audio.play('select');
  toast(`${item.name} equipped.`, 'success');
  renderLocker();
  renderPlaySide();
}

// ============================================================
// BATTLE PASS
// ============================================================
function renderPass() {
  const track = $('#pass-track');
  if (!track) return;
  const li = levelInfo(profile);
  const lvl = $('#pass-level'); if (lvl) lvl.textContent = `LEVEL ${li.level}`;
  const fill = $('#pass-xp-fill'); if (fill) fill.style.width = `${(li.progress * 100).toFixed(1)}%`;
  const xpText = $('#pass-xp-text'); if (xpText) xpText.textContent = `${li.xpInLevel} / ${li.xpNeeded} XP to Level ${li.level + 1}`;
  const claimableCount = PASS_REWARDS.filter((r) => tierStatus(profile, r.tier) === 'claimable').length;
  const note = $('#pass-note');
  if (note) note.textContent = claimableCount > 0
    ? `${claimableCount} reward${claimableCount === 1 ? ' is' : 's are'} ready to claim!`
    : `Tier ${PASS_TIERS} unlocks at level ${PASS_TIERS}. Earn XP in every match.`;
  const claimAll = $('#btn-claim-all');
  if (claimAll) { claimAll.disabled = claimableCount === 0; claimAll.textContent = claimableCount ? `CLAIM ALL (${claimableCount})` : 'NOTHING TO CLAIM'; }

  track.innerHTML = '';
  for (const r of PASS_REWARDS) {
    const item = COSMETIC_MAPS[r.type][r.id];
    const status = tierStatus(profile, r.tier);
    const rar = rarityOf(item.rarity);
    const card = document.createElement('div');
    card.className = `pass-card ${status}`;
    card.style.setProperty('--rarity', rar.color);
    const cv = document.createElement('canvas');
    cv.className = 'pass-thumb'; cv.width = 300; cv.height = 200;
    paintCosmeticThumb(cv, r.type, item);
    card.appendChild(cv);
    const body = document.createElement('div');
    body.className = 'pass-body';
    const typeLabel = r.type === 'skins' ? 'SKIN' : r.type === 'pickaxes' ? 'PICKAXE' : 'GLIDER';
    let action;
    if (status === 'claimed') action = '<span class="pass-status done">✓ CLAIMED</span>';
    else if (status === 'claimable') action = `<button class="btn primary claim-btn" type="button" data-claim-tier="${r.tier}">CLAIM</button>`;
    else action = `<span class="pass-status locked">UNLOCKS AT LEVEL ${r.tier}</span>`;
    body.innerHTML = `<div class="pass-tier-row"><span class="pass-tier">TIER ${String(r.tier).padStart(2, '0')}</span><span class="pass-type">${typeLabel}</span></div><div class="pass-name">${esc(item.name)}</div><div class="pass-sub"><span class="rarity-tag" style="color:${rar.color}">${esc(rar.name)}</span></div>${action}`;
    card.appendChild(body);
    track.appendChild(card);
  }
}

function afterPassClaim(rewards) {
  if (!rewards.length) return;
  saveProfile(profile);
  net.updateProfile(profile);
  audio.play('claim');
  const names = rewards.map((r) => r.item.name);
  toast(rewards.length === 1
    ? `Claimed ${names[0]}! Find it in your Locker.`
    : `Claimed ${rewards.length} rewards: ${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}`, 'success');
  refreshTopbar();
  renderPass();
  renderLocker();
  renderPlaySide();
}

// ============================================================
// FRIENDS & PARTY
// ============================================================
function paintAvatar(cv, skinId) {
  const ctx = cv.getContext('2d');
  const w = cv.width, h = cv.height;
  ctx.clearRect(0, 0, w, h);
  const skin = SKIN_MAP[skinId] || SKINS[0];
  const rar = rarityOf(skin.rarity);
  ctx.fillStyle = '#0a1a40';
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2); ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `${rar.color}88`); g.addColorStop(1, 'rgba(6,18,46,0.92)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  drawCharacterPortrait(ctx, skin, w / 2, h - 2, h - 7);
  ctx.restore();
  ctx.strokeStyle = rar.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 1.5, 0, Math.PI * 2); ctx.stroke();
}

function hydrateAvatars(root) {
  root.querySelectorAll('canvas[data-avatar-skin]').forEach((cv) => paintAvatar(cv, cv.dataset.avatarSkin));
}

const avatarHtml = (skinId) => `<span class="avatar"><canvas width="48" height="48" data-avatar-skin="${esc(skinId || 'spark')}"></canvas></span>`;

function statusText(p) {
  if (!p.online) return 'Offline';
  return p.status === 'in_match' ? `In match${p.mode ? ` · ${p.mode}` : ''}` : 'In lobby';
}

function renderSocial() {
  if (!net) return;
  const online = net.status === 'online';
  const st = $('#net-status');
  if (st) {
    st.textContent = online
      ? `ONLINE · ${net.onlineCount} PLAYER${net.onlineCount === 1 ? '' : 'S'} ON THE NETWORK`
      : net.status === 'connecting' ? 'CONNECTING TO FRIENDS NETWORK…' : 'OFFLINE · SOLO MODE (RECONNECTING)';
    st.classList.toggle('offline', !online);
  }
  const code = $('#my-code'); if (code) code.textContent = profile.code;

  // Incoming requests
  const inc = $('#incoming-list');
  if (inc) {
    if (net.incoming.length === 0) inc.innerHTML = '<div class="empty-note">No incoming requests.</div>';
    else inc.innerHTML = net.incoming.map((p) => `<div class="social-row">${avatarHtml(p.skin)}<div class="social-info"><div class="social-name">${esc(p.name)} <span class="online-tag ${p.online ? '' : 'off'}">${p.online ? 'ONLINE' : 'OFFLINE'}</span></div><div class="social-sub">Level ${p.level} · wants to be friends</div></div><div class="social-actions"><button class="btn tiny primary" type="button" data-friend-action="accept" data-id="${esc(p.id)}">ACCEPT</button><button class="btn tiny" type="button" data-friend-action="decline" data-id="${esc(p.id)}">DECLINE</button></div></div>`).join('');
    hydrateAvatars(inc);
  }
  const ic = $('#incoming-count'); if (ic) ic.textContent = String(net.incoming.length);

  // Sent requests
  const out = $('#outgoing-list');
  if (out) {
    if (net.outgoing.length === 0) out.innerHTML = '<div class="empty-note">No sent requests.</div>';
    else out.innerHTML = net.outgoing.map((p) => `<div class="social-row">${avatarHtml(p.skin)}<div class="social-info"><div class="social-name">${esc(p.name)}</div><div class="social-sub">Level ${p.level} · waiting for a reply</div></div><div class="social-actions"><span class="online-tag off">PENDING</span></div></div>`).join('');
    hydrateAvatars(out);
  }

  // Friends
  const fl = $('#friends-list');
  if (fl) {
    if (net.friends.length === 0) fl.innerHTML = '<div class="empty-note">No friends yet. Share your friend code above!</div>';
    else {
      const leader = net.isLeader();
      fl.innerHTML = net.friends.map((f) => {
        const inParty = net.isInPartyWith(f.id);
        let actions = '';
        if (f.online && !inParty && leader) actions += `<button class="btn tiny primary" type="button" data-friend-action="invite" data-id="${esc(f.id)}">INVITE</button>`;
        else if (inParty) actions += '<span class="online-tag tag-you">IN PARTY</span>';
        actions += `<button class="btn tiny" type="button" data-friend-action="remove" data-id="${esc(f.id)}">REMOVE</button>`;
        const ingame = f.online && f.status === 'in_match';
        return `<div class="social-row">${avatarHtml(f.skin)}<div class="social-info"><div class="social-name">${esc(f.name)} <span class="online-tag ${f.online ? '' : 'off'}">${f.online ? 'ONLINE' : 'OFFLINE'}</span>${ingame ? `<span class="online-tag tag-ingame">${esc(f.mode || 'In match')}</span>` : ''}</div><div class="social-sub">Level ${f.level} · ${esc(statusText(f))}</div></div><div class="social-actions">${actions}</div></div>`;
      }).join('');
      hydrateAvatars(fl);
    }
  }
  const fc = $('#friends-count'); if (fc) fc.textContent = String(net.friends.length);

  // Party
  const party = net.party;
  if (party) {
    const me = party.members.find((m) => m.id === profile.id);
    const isLocal = !!party.solo;
    const title = $('#party-title');
    if (title) title.textContent = isLocal ? 'SOLO PARTY' : 'PARTY';
    const pc = $('#party-count'); if (pc) pc.textContent = `${party.members.length} / 4`;
    const pm = $('#party-members');
    if (pm) {
      pm.innerHTML = party.members.map((m) => {
        const tags = [];
        if (m.id === profile.id) tags.push('<span class="online-tag tag-you">YOU</span>');
        if (m.leader) tags.push('<span class="online-tag tag-leader">LEADER</span>');
        if (m.ready) tags.push('<span class="online-tag tag-ready">READY</span>');
        if (m.online && m.status === 'in_match') tags.push(`<span class="online-tag tag-ingame">${esc(m.mode || 'In match')}</span>`);
        return `<div class="social-row">${avatarHtml(m.skin)}<div class="social-info"><div class="social-name">${esc(m.name)} ${tags.join(' ')}</div><div class="social-sub">Level ${m.level} · ${esc(m.online ? statusText(m) : 'Offline')}</div></div></div>`;
      }).join('');
      hydrateAvatars(pm);
    }
    const readyBtn = $('#btn-party-ready');
    if (readyBtn) {
      const ready = !!(me && me.ready);
      const total = party.members.length;
      const count = party.members.filter((m) => m.ready).length;
      const tag = isLocal ? '' : ` · ${count}/${total} READY`;
      readyBtn.textContent = (ready ? 'CANCEL READY' : 'READY UP') + tag;
      readyBtn.classList.toggle('primary', !ready);
      readyBtn.disabled = !online || isLocal;
      readyBtn.title = isLocal
        ? 'Invite a friend to use ready up'
        : online ? 'When every party member is ready, the match starts' : 'Friends network is offline';
    }
    const leaveBtn = $('#btn-party-leave');
    if (leaveBtn) {
      const solo = isLocal && party.members.length <= 1;
      leaveBtn.disabled = !online || solo;
      leaveBtn.textContent = solo ? 'SOLO PARTY' : 'LEAVE PARTY';
    }
    const invBtn = $('#btn-invite-online');
    if (invBtn) {
      const count = net.onlineFriends().filter((f) => !net.isInPartyWith(f.id)).length;
      invBtn.textContent = count ? `INVITE ONLINE FRIENDS (${count})` : 'INVITE ONLINE FRIENDS';
      invBtn.disabled = !online || count === 0 || !net.isLeader();
      invBtn.title = net.isLeader() ? 'Invite every online friend who is not in the party' : 'Only the party leader can invite';
    }
    const log = $('#party-chat');
    if (log) {
      const chat = party.chat || [];
      if (chat.length === 0) log.innerHTML = '<div class="chat-system">Party chat is quiet. Say hi!</div>';
      else {
        log.innerHTML = chat.map((c) => {
          const mine = c.fromId === profile.id;
          const d = new Date(c.at || Date.now());
          const hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          return `<div class="chat-line${mine ? ' mine' : ''}"><span class="chat-time">${hh}</span><span class="chat-author">${esc(c.fromName || 'Player')}</span>${esc(c.text || '')}</div>`;
        }).join('');
        log.scrollTop = log.scrollHeight;
      }
    }
    const chatInput = $('#party-chat-input'), chatSend = $('#btn-chat-send'), hint = $('#chat-hint');
    if (chatInput) {
      chatInput.disabled = !online;
      chatInput.placeholder = online ? (isLocal ? 'Solo party chat. Invite a friend to talk!' : 'Message your party…') : 'Chat needs the friends network…';
    }
    if (chatSend) chatSend.disabled = !online;
    if (hint) hint.textContent = online ? (isLocal ? 'SOLO' : 'LIVE') : 'OFFLINE';
  }
  refreshNavDot();
  renderPlaySide();
}

function showInvite(invite) {
  pendingInvite = invite;
  const from = invite.from || {};
  const txt = $('#invite-text');
  if (txt) txt.textContent = `${from.name || 'A friend'}${from.level ? ` (Level ${from.level})` : ''} invited you to join their party.`;
  const modal = $('#invite-modal');
  if (modal) modal.classList.remove('hidden');
  audio.play('friend');
}

function acceptInvite() {
  if (!pendingInvite) return;
  net.acceptInvite(pendingInvite.from?.id);
  pendingInvite = null;
  $('#invite-modal')?.classList.add('hidden');
  audio.play('click');
  if (currentView === 'friends') renderSocial();
}

function declineInvite() {
  if (pendingInvite) net.declineInvite(pendingInvite.from?.id);
  pendingInvite = null;
  $('#invite-modal')?.classList.add('hidden');
  audio.play('click');
}

async function copyCode() {
  audio.play('click');
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(profile.code);
      toast('Friend code copied.', 'success');
      return;
    }
  } catch { /* clipboard can be blocked */ }
  toast(`Your friend code is ${profile.code}`, 'info');
}

// ============================================================
// SETTINGS
// ============================================================
function renderBindsList() {
  const host = $('#binds-list');
  if (!host) return;
  host.innerHTML = BIND_ACTIONS.map((a) => `<div class="bind-row"><span class="bind-label">${esc(a.label)}</span><button class="bind-key" type="button" data-bind-action="${a.id}">${esc(keyLabel(profile.binds[a.id]))}</button></div>`).join('');
}

function cancelBindCapture() {
  if (!captureBind) return;
  captureBind = null;
  renderBindsList();
}

function beginBindCapture(actionId) {
  captureBind = null;
  renderBindsList();
  const btn = $(`#binds-list [data-bind-action="${actionId}"]`);
  if (!btn) return;
  captureBind = { actionId, btn };
  btn.classList.add('capturing');
  btn.textContent = 'PRESS KEY / MOUSE…';
  audio.play('click');
}

function syncSettingsUI() {
  const s = profile.settings;
  $$('#preset-cards .preset-card').forEach((c) => {
    const key = c.dataset.preset, g = GRAPHICS_PRESETS[key];
    if (!g) return;
    c.classList.toggle('active', s.preset === key);
    const tag = c.querySelector('.preset-tag'); if (tag) tag.textContent = g.tagline;
    const desc = c.querySelector('.preset-desc'); if (desc) desc.textContent = g.desc;
  });
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setVal('set-maxfps', s.maxFps);
  setVal('set-render-scale', s.renderScale);
  setText('set-render-scale-val', `${Math.round(s.renderScale * 100)}%`);
  setVal('set-world-detail', s.worldDetail);
  setText('set-world-detail-val', `${Math.round(s.worldDetail * 100)}%`);
  setVal('set-particles', s.particles);
  for (const [id, key] of Object.entries(TOGGLE_MAP)) {
    const el = document.getElementById(id);
    if (el) el.checked = !!s[key];
  }
  setVal('set-master', s.master); setText('set-master-val', `${Math.round(s.master * 100)}%`);
  setVal('set-music', s.music); setText('set-music-val', `${Math.round(s.music * 100)}%`);
  setVal('set-sfx', s.sfx); setText('set-sfx-val', `${Math.round(s.sfx * 100)}%`);
  renderBindsList();
  const fps = $('#menu-fps'); if (fps) fps.classList.toggle('hidden', !s.showFps);
}

function applySettingsNow() {
  saveProfile(profile);
  audio.setVolumes({
    master: profile.settings.master, music: profile.settings.music, sfx: profile.settings.sfx,
    musicEnabled: profile.settings.musicEnabled
  });
  const fps = $('#menu-fps');
  if (fps) fps.classList.toggle('hidden', !profile.settings.showFps);
  if (game) {
    game.applySettings(profile.settings, profile.binds);
    game.renderFps();
  }
}

function switchSettingsTab(tab) {
  settingsTab = tab;
  $$('#settings-tabs .settings-tab').forEach((b) => b.classList.toggle('active', b.dataset.settingsTab === tab));
  $$('#settings-modal .settings-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `settings-panel-${tab}`));
  if (tab === 'controls') renderBindsList();
}

function openSettings(tab) {
  if (activeMatch && game && !game.externalPause) game.setExternalPause(true);
  cancelBindCapture();
  syncSettingsUI();
  switchSettingsTab(tab || settingsTab);
  $('#settings-modal')?.classList.remove('hidden');
  audio.play('click');
}

function closeSettings() {
  cancelBindCapture();
  $('#settings-modal')?.classList.add('hidden');
  if (game && game.externalPause && !game.ended) game.setExternalPause(false);
  audio.play('click', { volume: 0.5 });
}

// ============================================================
// VIEWS AND LOBBY CANVAS
// ============================================================
function updateLobbyScene() {
  if (!lobbyScene) return;
  if (!activeMatch && currentView === 'play') lobbyScene.start();
  else lobbyScene.stop();
}

function switchView(view) {
  if (activeMatch) return;
  if (!['play', 'locker', 'battlepass', 'friends'].includes(view)) view = 'play';
  currentView = view;
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
  if (view === 'play') {
    renderPlaySide();
    const fps = $('#menu-fps'); if (fps) fps.classList.toggle('hidden', !profile.settings.showFps);
  } else if (view === 'locker') renderLocker();
  else if (view === 'battlepass') renderPass();
  else if (view === 'friends') renderSocial();
  updateLobbyScene();
  const viewsEl = $('.views'); if (viewsEl) viewsEl.scrollTop = 0;
}

// ============================================================
// MATCH FLOW
// ============================================================
function hideResult() {
  const root = $('#result-root');
  if (root) { root.classList.add('hidden'); root.innerHTML = ''; }
  resultOpen = false;
}

function showResult(result, xp, beforeLevel, afterLevel) {
  const root = $('#result-root');
  if (!root) return;
  const won = result.outcome === 'win', left = result.outcome === 'left';
  const li = levelInfo(profile);
  const claimable = PASS_REWARDS.filter((r) => tierStatus(profile, r.tier) === 'claimable').length;
  const title = won ? 'VICTORY ROYALE!' : left ? 'MATCH LEFT' : 'ELIMINATED';
  let sub;
  if (won) sub = '<b>#1 OF 33</b> · LAST ONE STANDING · GG!';
  else if (left) sub = `<b>#${result.placement} OF 33</b> · YOU LEFT EARLY · NO PLACEMENT XP`;
  else {
    let how = '';
    if (result.killedBy) {
      how = result.killAction && result.killAction !== result.killedBy
        ? `ELIMINATED BY <b>${esc(result.killedBy)}</b> WITH ${esc(result.killAction).toUpperCase()}`
        : `ELIMINATED BY <b>${esc(result.killedBy).toUpperCase()}</b>`;
    }
    sub = `<b>#${result.placement} OF 33</b>${how ? ` · ${how}` : ''}`;
  }
  const rows = [];
  rows.push(['Time survived', formatTime(result.seconds), xp.timeXp]);
  rows.push([`Eliminations × ${result.kills}`, String(result.kills), xp.killXp]);
  rows.push(['Damage dealt', String(result.damage), xp.damageXp]);
  rows.push([`Chests opened × ${result.chests}`, String(result.chests), xp.chestXp]);
  if (!left) rows.push(['Placement bonus', `#${result.placement}`, xp.placementXp]);
  if (xp.winXp) rows.push(['Victory bonus', '#1', xp.winXp]);
  const rowsHtml = rows.map(([k, v, val]) => `<div class="xp-row${val === 0 ? ' dim' : ''}"><span>${esc(k)} <span class="muted">(${esc(v)})</span></span><span>+${val} XP</span></div>`).join('');
  const levelLine = beforeLevel === afterLevel ? `LEVEL ${afterLevel}` : `LEVEL ${beforeLevel} → ${afterLevel}`;
  const levelup = afterLevel > beforeLevel ? `<div class="levelup-banner">LEVEL UP! YOU REACHED LEVEL ${afterLevel}</div>` : '';
  const passNote = claimable > 0 ? `<div class="result-pass-note">★ ${claimable} Battle Pass reward${claimable === 1 ? ' is' : 's are'} ready to claim!</div>` : '';
  root.innerHTML = `
    <div class="result-card ${won ? 'win' : left ? 'left' : 'lose'}">
      <div class="result-eyebrow">${won ? 'CHAPTER 3 · VICTORY' : left ? 'CHAPTER 3 · MATCH LEFT' : 'CHAPTER 3 · BATTLE ROYALE'}</div>
      <div class="result-banner">${title}</div>
      <div class="result-sub">${sub}</div>
      <div class="result-stats">
        <div class="rstat"><span class="rstat-v">#${result.placement}</span><span class="rstat-k">PLACEMENT</span></div>
        <div class="rstat"><span class="rstat-v">${result.kills}</span><span class="rstat-k">ELIMS</span></div>
        <div class="rstat"><span class="rstat-v">${result.damage}</span><span class="rstat-k">DAMAGE</span></div>
        <div class="rstat"><span class="rstat-v">${result.chests}</span><span class="rstat-k">CHESTS</span></div>
        <div class="rstat"><span class="rstat-v">${formatTime(result.seconds)}</span><span class="rstat-k">TIME</span></div>
      </div>
      <div class="result-xp">
        <div class="xp-row" style="border-bottom:1px solid rgba(140,190,255,.2);margin-bottom:5px;padding-bottom:6px"><span><strong style="color:#fff;letter-spacing:.6px">MATCH XP</strong></span><span>+${xp.total} XP</span></div>
        ${rowsHtml}
        <div class="xp-total"><span>TOTAL XP EARNED</span><span>+${xp.total}</span></div>
        <div class="result-level">
          <div class="result-level-top"><span>${levelLine}</span><span>${li.xpInLevel} / ${li.xpNeeded} XP to Level ${li.level + 1}</span></div>
          <div class="xp-bar big"><div class="xp-fill" style="width:${(li.progress * 100).toFixed(1)}%"></div></div>
          ${levelup}
          ${passNote}
        </div>
      </div>
      <div class="result-actions">
        <button class="btn primary" id="btn-result-again" type="button">PLAY AGAIN</button>
        <button class="btn" id="btn-result-pass" type="button">BATTLE PASS</button>
        <button class="btn" id="btn-result-lobby" type="button">LOBBY</button>
      </div>
    </div>`;
  root.classList.remove('hidden');
  resultOpen = true;
  const focusBtn = root.querySelector('#btn-result-again');
  if (focusBtn) setTimeout(() => { try { focusBtn.focus({ preventScroll: true }); } catch { /* older browsers */ } }, 60);
}

function handleMatchEnd(result) {
  if (!game) return;
  const xp = computeMatchXp(result);
  recordMatchStats(profile, result);
  const gain = addXp(profile, xp.total);
  saveProfile(profile);

  const oldGame = game;
  game = null;
  oldGame.destroy();
  activeMatch = false;
  if (oldGame.el['game-root']) oldGame.el['game-root'].classList.add('hidden');

  net.updateProfile(profile);
  net.setPresence('lobby', 'Lobby');

  currentView = 'play';
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === 'play'));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-play'));
  updateLobbyScene();
  refreshTopbar();
  renderPass();
  renderLocker();
  renderSocial();
  renderPlaySide();

  if (gain.leveledUp) setTimeout(() => { try { audio.play('levelup'); } catch { /* audio not ready */ } }, 550);
  showResult(result, xp, gain.before, gain.after);
}

function startMatch() {
  if (activeMatch) return;
  hideResult();
  audio.unlock();
  audio.play('click');
  $('#settings-modal')?.classList.add('hidden');
  $('#invite-modal')?.classList.add('hidden');
  pendingInvite = null;
  activeMatch = true;
  if (lobbyScene) lobbyScene.stop();
  const root = $('#game-root');
  root.classList.remove('hidden');
  const canvas = $('#game-canvas');
  game = new Game({
    canvas, profile, audio,
    callbacks: {
      onEnd: (result) => handleMatchEnd(result),
      onOpenSettings: () => openSettings('graphics'),
      onMessage: (text, tone) => toast(text, tone || 'info')
    }
  });
  game.applySettings(profile.settings, profile.binds);
  game.start();
  net.setPresence('in_match', 'Battle Royale');
  if (profile.settings.showFps) game.renderFps();
  else $('#hud-fps')?.classList.add('hidden');
}

// The party leader tells the whole party to go when every member is ready.
function startPartyMatch() {
  if (activeMatch) return;
  toast('Your party is ready. Loading the match…', 'success');
  audio.play('select');
  switchView('play');
  setTimeout(() => startMatch(), 350);
}

// ============================================================
// EVENT WIRING
// ============================================================
function bindUI() {
  // Audio unlock on first gesture
  const unlock = () => {
    audio.unlock();
    audio.setVolumes({
      master: profile.settings.master, music: profile.settings.music, sfx: profile.settings.sfx,
      musicEnabled: profile.settings.musicEnabled
    });
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  // Top navigation
  $$('.nav-btn').forEach((b) => b.addEventListener('click', () => {
    if (activeMatch) return;
    audio.play('click');
    switchView(b.dataset.view);
  }));

  // Generic data-goto buttons
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (!g || activeMatch) return;
    e.preventDefault();
    audio.play('click');
    const v = g.dataset.goto;
    if (v === 'settings') openSettings('graphics');
    else switchView(v);
  });

  // Play
  $('#btn-play')?.addEventListener('click', () => startMatch());
  $('#btn-settings')?.addEventListener('click', () => openSettings('graphics'));
  $('#btn-save-name')?.addEventListener('click', () => saveName());
  $('#profile-name-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); saveName(); }
  });

  // Locker
  $('#locker-tabs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-locker-tab]');
    if (!b) return;
    lockerTab = b.dataset.lockerTab;
    lockerSelected[lockerTab] = null;
    audio.play('click');
    renderLocker();
  });
  $('#locker-preview-btn')?.addEventListener('click', (e) => {
    const b = e.currentTarget;
    audio.play('click');
    tryEquip(b.dataset.cat, b.dataset.id);
  });

  // Battle pass
  $('#pass-track')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-claim-tier]');
    if (!b) return;
    const reward = claimTier(profile, Number(b.dataset.claimTier));
    if (reward) afterPassClaim([reward]);
  });
  $('#btn-claim-all')?.addEventListener('click', () => {
    const claimed = claimAllTiers(profile);
    if (claimed.length) afterPassClaim(claimed);
  });

  // Friends & party
  $('#view-friends')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-friend-action]');
    if (!btn || !net) return;
    const act = btn.dataset.friendAction, id = btn.dataset.id;
    audio.play('click', { volume: 0.5, minGap: 40 });
    if (act === 'accept') net.acceptFriend(id);
    else if (act === 'decline') net.declineFriend(id);
    else if (act === 'invite') net.invite(id);
    else if (act === 'remove') { if (window.confirm('Remove this friend?')) net.removeFriend(id); }
  });
  $('#friend-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#friend-code-input');
    if (!inp) return;
    const code = inp.value.trim().toUpperCase();
    if (!code) { toast('Enter a friend code first.', 'error'); inp.focus(); return; }
    audio.play('click');
    if (net.requestFriend(code)) inp.value = '';
  });
  $('#btn-copy-code')?.addEventListener('click', () => copyCode());
  $('#btn-party-ready')?.addEventListener('click', () => {
    if (!net || !net.party) return;
    const me = net.party.members.find((m) => m.id === profile.id);
    audio.play('click');
    net.setReady(!(me && me.ready));
  });
  $('#btn-party-leave')?.addEventListener('click', () => {
    if (!net) return;
    audio.play('click');
    net.leaveParty();
  });
  $('#btn-invite-online')?.addEventListener('click', () => {
    if (!net || !net.isLeader()) return;
    const targets = net.onlineFriends().filter((f) => !net.isInPartyWith(f.id));
    if (!targets.length) return;
    audio.play('click');
    for (const f of targets) net.invite(f.id);
  });
  $('#party-chat-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#party-chat-input');
    if (!inp || !net) return;
    const text = inp.value.trim();
    if (!text) return;
    if (net.sendChat(text)) inp.value = '';
  });

  // Result screen buttons
  $('#result-root')?.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'btn-result-again') { audio.play('click'); hideResult(); startMatch(); }
    else if (b.id === 'btn-result-pass') { audio.play('click'); hideResult(); switchView('battlepass'); }
    else if (b.id === 'btn-result-lobby') { audio.play('click'); hideResult(); switchView('play'); }
  });

  // Invite modal
  $('#invite-accept')?.addEventListener('click', () => acceptInvite());
  $('#invite-decline')?.addEventListener('click', () => declineInvite());
  $('#btn-close-invite')?.addEventListener('click', () => declineInvite());
  $('#invite-modal')?.addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) declineInvite(); });

  // Settings modal open/close and tabs
  $('#btn-close-settings')?.addEventListener('click', () => closeSettings());
  $('#btn-close-settings-footer')?.addEventListener('click', () => closeSettings());
  $('#settings-modal')?.addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) closeSettings(); });
  $('#settings-tabs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-settings-tab]');
    if (!b) return;
    audio.play('click', { volume: 0.5 });
    cancelBindCapture();
    switchSettingsTab(b.dataset.settingsTab);
  });

  // Settings: presets and graphics controls
  $('#preset-cards')?.addEventListener('click', (e) => {
    const c = e.target.closest('.preset-card');
    if (!c) return;
    const p = c.dataset.preset;
    if (!applyGraphicsPreset(profile, p)) return;
    audio.play('select');
    applySettingsNow();
    syncSettingsUI();
    if (game?.rebuildMap) game.rebuildMap();
    toast(`${GRAPHICS_PRESETS[p].label} preset applied.`, 'info');
  });
  $('#set-maxfps')?.addEventListener('change', (e) => {
    profile.settings.maxFps = Number(e.target.value);
    audio.play('click');
    applySettingsNow();
  });
  const rs = $('#set-render-scale');
  rs?.addEventListener('input', () => {
    profile.settings.renderScale = Number(rs.value);
    const lbl = $('#set-render-scale-val'); if (lbl) lbl.textContent = `${Math.round(profile.settings.renderScale * 100)}%`;
    applySettingsNow();
  });
  const wd = $('#set-world-detail');
  wd?.addEventListener('input', () => {
    profile.settings.worldDetail = Number(wd.value);
    const lbl = $('#set-world-detail-val'); if (lbl) lbl.textContent = `${Math.round(profile.settings.worldDetail * 100)}%`;
    saveProfile(profile);
  });
  wd?.addEventListener('change', () => {
    audio.play('select', { volume: 0.5 });
    applySettingsNow();
    if (game?.rebuildMap) game.rebuildMap();
  });
  $('#set-particles')?.addEventListener('change', (e) => {
    profile.settings.particles = e.target.value;
    audio.play('click');
    applySettingsNow();
  });
  for (const [id, key] of Object.entries(TOGGLE_MAP)) {
    const el = document.getElementById(id);
    el?.addEventListener('change', () => {
      profile.settings[key] = el.checked;
      audio.play('click', { volume: 0.45, minGap: 30 });
      applySettingsNow();
    });
  }
  const setRange = (id, key, valId) => {
    const el = document.getElementById(id);
    el?.addEventListener('input', () => {
      profile.settings[key] = Number(el.value);
      const lbl = document.getElementById(valId); if (lbl) lbl.textContent = `${Math.round(profile.settings[key] * 100)}%`;
      applySettingsNow();
    });
    el?.addEventListener('change', () => audio.play('click', { volume: 0.45, minGap: 30 }));
  };
  setRange('set-master', 'master', 'set-master-val');
  setRange('set-music', 'music', 'set-music-val');
  setRange('set-sfx', 'sfx', 'set-sfx-val');

  // Settings: binds
  $('#binds-list')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-bind-action]');
    if (!b) return;
    beginBindCapture(b.dataset.bindAction);
  });
  $('#btn-reset-binds')?.addEventListener('click', () => {
    cancelBindCapture();
    resetBinds(profile);
    saveProfile(profile);
    renderBindsList();
    if (game) { game.applySettings(profile.settings, profile.binds); game.updateHud(true); }
    audio.play('select');
    toast('Key binds reset to defaults.', 'info');
  });
  $('#btn-reset-settings')?.addEventListener('click', () => {
    applyGraphicsPreset(profile, profile.settings.preset);
    applySettingsNow();
    syncSettingsUI();
    if (game?.rebuildMap) game.rebuildMap();
    audio.play('select');
    toast('Graphics reset to the selected preset.', 'info');
  });

  // Writes a captured key or mouse button to the bind that waits for it.
  const applyCapturedBind = (code) => {
    const actionId = captureBind.actionId;
    captureBind = null;
    const res = setBind(profile, actionId, code);
    renderBindsList();
    if (res.ok) {
      saveProfile(profile);
      if (game) { game.applySettings(profile.settings, profile.binds); game.updateHud(true); }
      audio.play('select');
      const act = BIND_ACTIONS.find((a) => a.id === actionId);
      toast(`${act?.label || 'Action'} set to ${keyLabel(code)}.`, 'success');
    } else {
      audio.play('error');
      toast(res.error || 'That key cannot be used.', 'error');
    }
  };

  // Key capture for binds (runs before the game's own key handlers)
  window.addEventListener('keydown', (e) => {
    if (!captureBind) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (e.code === 'Escape') {
      cancelBindCapture();
      audio.play('click', { volume: 0.5 });
      return;
    }
    applyCapturedBind(e.code);
  }, true);

  // Mouse capture for binds: side buttons are 3 (back) and 4 (forward).
  window.addEventListener('mousedown', (e) => {
    if (!captureBind || e.button < 3) return;
    e.preventDefault();
    e.stopPropagation();
    applyCapturedBind(`Mouse${e.button}`);
  }, true);

  // Escape closes settings / invite modals when not capturing a key
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || captureBind) return;
    const sm = $('#settings-modal');
    if (sm && !sm.classList.contains('hidden')) { e.preventDefault(); closeSettings(); return; }
    const im = $('#invite-modal');
    if (im && !im.classList.contains('hidden')) { e.preventDefault(); declineInvite(); }
  });
}

// ============================================================
// INIT
// ============================================================
function init() {
  profile = loadProfile();
  saveProfile(profile);

  audio = new GameAudio();
  audio.setVolumes({
    master: profile.settings.master, music: profile.settings.music, sfx: profile.settings.sfx,
    musicEnabled: profile.settings.musicEnabled
  });

  // FPS limit options
  const fpsSel = $('#set-maxfps');
  if (fpsSel) {
    fpsSel.innerHTML = FPS_OPTIONS.map((f) => `<option value="${f}">${f === 0 ? 'Unlimited' : `${f} FPS`}</option>`).join('');
  }

  lobbyScene = new LobbyScene($('#lobby-canvas'), {
    getProfile: () => profile,
    onFps: (fps) => {
      const el = $('#menu-fps');
      if (!el) return;
      const show = !!profile.settings.showFps && !activeMatch;
      el.classList.toggle('hidden', !show);
      if (show) el.textContent = `${fps} FPS`;
    }
  });

  net = new SocialClient({
    getProfile: () => profile,
    onChange: () => { renderSocial(); },
    onInvite: (invite) => showInvite(invite),
    onToast: ({ text, tone }) => toast(text, tone || 'info'),
    onMatchStart: () => startPartyMatch(),
    onNotice: (msg) => {
      if (msg?.kind === 'friend_request') audio.play('friend', { volume: 0.6, minGap: 400 });
      else if (msg?.text) toast(msg.text, msg.tone || 'info');
    }
  });

  bindUI();
  syncSettingsUI();
  refreshTopbar();
  refreshNavDot();
  renderPlaySide();
  renderLocker();
  renderPass();
  renderSocial();
  setupDevPanel();
  switchView('play');
  net.connect();

  // Small read-only handle for debugging in the browser console.
  window.__fortnight = {
    get game() { return game; }, get profile() { return profile; }, get net() { return net; },
    get view() { return currentView; }, get activeMatch() { return activeMatch; }
  };
}

init();
