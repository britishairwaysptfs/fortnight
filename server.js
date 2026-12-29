// FORTNIGHT social server: static files + live friends / party WebSocket network.
import { join, resolve, sep, extname } from 'node:path';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const ROOT = import.meta.dir;
const PUBLIC = join(ROOT, 'public');
const DATA_DIR = join(ROOT, 'data');
const DATA_FILE = join(DATA_DIR, 'social.json');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

// ---------- Persistent social state ----------
const state = { players: {}, friendships: [], requests: [] };
const clients = new Map(); // player id -> ws
const presences = new Map(); // player id -> { status, mode }
const parties = new Map(); // party id -> { id, leaderId, members:[{id, ready}], chat:[] }
const invites = new Map(); // `${toId}::${fromId}` -> { fromId, toId, partyId, at }

function loadState() {
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    if (existsSync(DATA_FILE)) {
      const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
      state.players = raw.players || {};
      state.friendships = Array.isArray(raw.friendships) ? raw.friendships : [];
      state.requests = Array.isArray(raw.requests) ? raw.requests : [];
    }
  } catch (err) {
    console.error('Could not read social data, starting fresh:', err.message);
  }
}

let saveTimer = null;
function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
      writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
    } catch (err) {
      console.error('Could not save social data:', err.message);
    }
  }, 80);
}

// ---------- Small helpers ----------
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function cleanText(value, max = 24) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}
function makeCode() {
  let code = '';
  do {
    code = 'FNT-';
    for (let i = 0; i < 4; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  } while (Object.values(state.players).some((p) => p.code === code));
  return code;
}
function send(ws, payload) {
  if (!ws) return;
  try { ws.send(JSON.stringify(payload)); } catch { /* socket is gone */ }
}
function sendTo(id, payload) {
  const ws = clients.get(id);
  if (ws) send(ws, payload);
}
function toast(id, text, tone = 'ok') {
  sendTo(id, { t: 'toast', text, tone });
}
function pairKey(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }
function areFriends(a, b) {
  return state.friendships.some((f) => pairKey(f.a, f.b) === pairKey(a, b));
}
function addFriendship(a, b) {
  if (a === b || areFriends(a, b)) return;
  state.friendships.push({ a, b, at: Date.now() });
}
function removeFriendship(a, b) {
  const key = pairKey(a, b);
  state.friendships = state.friendships.filter((f) => pairKey(f.a, f.b) !== key);
}
function playerInfo(id) {
  const p = state.players[id];
  if (!p) return null;
  const online = clients.has(id);
  const presence = presences.get(id);
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    level: p.level,
    skin: p.skin,
    online,
    status: online ? (presence?.status || 'lobby') : 'offline',
    mode: online ? (presence?.mode || 'Lobby') : ''
  };
}
function socialPayload(id) {
  const friendIds = state.friendships
    .filter((f) => f.a === id || f.b === id)
    .map((f) => (f.a === id ? f.b : f.a));
  const friends = friendIds
    .map((fid) => playerInfo(fid))
    .filter(Boolean)
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  const incoming = state.requests
    .filter((r) => r.to === id)
    .map((r) => ({ ...playerInfo(r.from), at: r.at }))
    .filter((r) => r.id);
  const outgoing = state.requests
    .filter((r) => r.from === id)
    .map((r) => ({ ...playerInfo(r.to), at: r.at }))
    .filter((r) => r.id);
  return { t: 'social', friends, incoming, outgoing, onlineCount: clients.size };
}
function sendSocial(id) {
  if (!clients.has(id)) return;
  sendTo(id, socialPayload(id));
}
function notifyFriends(id) {
  for (const f of state.friendships) {
    if (f.a === id) sendSocial(f.b);
    else if (f.b === id) sendSocial(f.a);
  }
  sendSocial(id);
}
function findPartyOf(id) {
  for (const party of parties.values()) {
    if (party.members.some((m) => m.id === id)) return party;
  }
  return null;
}
function buildParty(party) {
  return {
    id: party.id,
    leaderId: party.leaderId,
    members: party.members
      .map((m) => {
        const info = playerInfo(m.id);
        if (!info) return null;
        return { ...info, ready: !!m.ready, leader: party.leaderId === m.id };
      })
      .filter(Boolean),
    chat: party.chat || []
  };
}
function broadcastParty(party) {
  const payload = { t: 'party', party: buildParty(party) };
  for (const m of party.members) sendTo(m.id, payload);
}
function removeFromParty(party, id) {
  party.members = party.members.filter((m) => m.id !== id);
  if (party.members.length === 0) {
    parties.delete(party.id);
    return;
  }
  if (party.leaderId === id) party.leaderId = party.members[0].id;
  broadcastParty(party);
}
function createSoloParty(id) {
  const party = { id: `p_${id}`, leaderId: id, members: [{ id, ready: false }], chat: [] };
  parties.set(party.id, party);
  return party;
}
function leaveCurrentParty(id) {
  const party = findPartyOf(id);
  if (party) removeFromParty(party, id);
}
function cleanupInvites() {
  const now = Date.now();
  for (const [key, inv] of invites) {
    if (now - inv.at > 120000) invites.delete(key);
  }
}

// ---------- Message handlers ----------
function handleHello(ws, profile) {
  if (!profile || typeof profile !== 'object') return;
  const id = cleanText(profile.id, 64);
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) {
    send(ws, { t: 'toast', text: 'Invalid player profile.', tone: 'error' });
    return;
  }
  const prev = clients.get(id);
  if (prev && prev !== ws) {
    prev.data.id = null;
    try { prev.close(1000, 'Replaced'); } catch { /* already closed */ }
  }
  if (prev) leaveCurrentParty(id);

  const old = state.players[id];
  let wanted = cleanText(String(profile.code || '').toUpperCase(), 12);
  const taken = wanted && Object.values(state.players).some((p) => p.id !== id && p.code === wanted);
  if (!/^[A-Z0-9-]{4,12}$/.test(wanted) || taken) wanted = old?.code || makeCode();
  const name = cleanText(profile.name, 24) || old?.name || 'Player';
  const level = Math.max(1, Math.min(9999, Number(profile.level) || 1));
  const skin = cleanText(profile.skin, 24) || 'spark';
  state.players[id] = { id, code: wanted, name, level, skin, updatedAt: Date.now() };
  saveSoon();

  ws.data.id = id;
  clients.set(id, ws);
  presences.set(id, { status: 'lobby', mode: 'Lobby' });
  leaveCurrentParty(id);
  const solo = createSoloParty(id);
  send(ws, { t: 'welcome', you: state.players[id], onlineCount: clients.size });
  send(ws, { t: 'party', party: buildParty(solo) });
  notifyFriends(id);
}

function handleClose(ws) {
  const id = ws.data?.id;
  ws.data.id = null;
  if (!id || clients.get(id) !== ws) return;
  clients.delete(id);
  presences.delete(id);
  leaveCurrentParty(id);
  for (const [key, inv] of invites) {
    if (inv.fromId === id || inv.toId === id) invites.delete(key);
  }
  for (const f of state.friendships) {
    if (f.a === id) sendSocial(f.b);
    else if (f.b === id) sendSocial(f.a);
  }
}

function handleFriendRequest(id, codeRaw) {
  const code = cleanText(String(codeRaw || '').toUpperCase(), 12);
  if (!code) return toast(id, 'Enter a friend code first.', 'error');
  const target = Object.values(state.players).find((p) => p.code === code);
  if (!target) return toast(id, 'No player has that friend code yet. They must open the game once.', 'error');
  if (target.id === id) return toast(id, 'That is your own friend code.', 'error');
  if (areFriends(id, target.id)) return toast(id, 'You are already friends.', 'error');
  const reverse = state.requests.find((r) => r.from === target.id && r.to === id);
  if (reverse) {
    state.requests = state.requests.filter((r) => r !== reverse);
    addFriendship(id, target.id);
    saveSoon();
    sendSocial(id); sendSocial(target.id);
    toast(id, `You and ${target.name} are now friends!`);
    toast(target.id, `You and ${state.players[id].name} are now friends!`);
    return;
  }
  const existing = state.requests.find((r) => r.from === id && r.to === target.id);
  if (existing) return toast(id, 'Friend request already sent.', 'error');
  state.requests.push({ from: id, to: target.id, at: Date.now() });
  saveSoon();
  sendSocial(id); sendSocial(target.id);
  toast(id, `Friend request sent to ${target.name}.`);
  if (clients.has(target.id)) {
    toast(target.id, `${state.players[id].name} sent you a friend request.`);
    sendTo(target.id, { t: 'notice', kind: 'friend_request', fromName: state.players[id].name });
  }
}

function handleFriendAccept(id, fromId) {
  const request = state.requests.find((r) => r.from === fromId && r.to === id);
  if (!request) return toast(id, 'That request is no longer available.', 'error');
  state.requests = state.requests.filter((r) => r !== request);
  addFriendship(id, fromId);
  saveSoon();
  sendSocial(id); sendSocial(fromId);
  toast(id, `${state.players[fromId]?.name || 'Player'} is now your friend.`);
  toast(fromId, `${state.players[id].name} accepted your friend request!`);
}

function handleFriendDecline(id, fromId) {
  const before = state.requests.length;
  state.requests = state.requests.filter((r) => !(r.from === fromId && r.to === id));
  if (state.requests.length === before) return;
  saveSoon(); sendSocial(id); sendSocial(fromId);
  toast(fromId, `${state.players[id].name} declined your friend request.`, 'info');
}

function handleFriendRemove(id, otherId) {
  if (!areFriends(id, otherId)) return;
  removeFriendship(id, otherId);
  saveSoon(); sendSocial(id); sendSocial(otherId);
  toast(id, 'Friend removed.', 'info');
}

function handlePartyInvite(id, toId) {
  cleanupInvites();
  if (!areFriends(id, toId)) return toast(id, 'You can only invite friends.', 'error');
  if (!clients.has(toId)) return toast(id, 'That friend is offline.', 'error');
  const party = findPartyOf(id);
  if (!party) return toast(id, 'You are not in a party.', 'error');
  if (party.leaderId !== id) return toast(id, 'Only the party leader can invite.', 'error');
  if (party.members.some((m) => m.id === toId)) return toast(id, 'They are already in your party.', 'error');
  invites.set(`${toId}::${id}`, { fromId: id, toId, partyId: party.id, at: Date.now() });
  const me = state.players[id];
  sendTo(toId, {
    t: 'invite',
    invite: { from: { id, name: me.name, level: me.level, skin: me.skin }, partyId: party.id, at: Date.now() }
  });
  toast(id, `Party invite sent to ${state.players[toId]?.name || 'friend'}.`);
}

function handlePartyAccept(id, fromId) {
  cleanupInvites();
  const key = `${id}::${fromId}`;
  const inv = invites.get(key);
  if (!inv) return toast(id, 'That party invite has expired.', 'error');
  invites.delete(key);
  const target = parties.get(inv.partyId);
  if (!target) return toast(id, 'That party no longer exists.', 'error');
  if (target.members.some((m) => m.id === id)) return;
  leaveCurrentParty(id);
  target.members.push({ id, ready: false });
  broadcastParty(target);
  toast(fromId, `${state.players[id].name} joined your party!`);
  toast(id, `You joined ${state.players[fromId]?.name || 'the leader'}'s party.`);
}

function handlePartyDecline(id, fromId) {
  cleanupInvites();
  if (!invites.delete(`${id}::${fromId}`)) return;
  toast(fromId, `${state.players[id].name} declined your party invite.`, 'info');
}

function handleLeaveParty(id) {
  leaveCurrentParty(id);
  if (!clients.has(id)) return;
  const solo = createSoloParty(id);
  sendTo(id, { t: 'party', party: buildParty(solo) });
  toast(id, 'You left the party.', 'info');
}

function handleChat(id, textRaw) {
  const party = findPartyOf(id);
  if (!party) return;
  const text = cleanText(textRaw, 220);
  if (!text) return;
  const from = state.players[id];
  party.chat.push({ fromId: id, fromName: from.name, text, at: Date.now() });
  if (party.chat.length > 40) party.chat.splice(0, party.chat.length - 40);
  broadcastParty(party);
}

function handleMessage(ws, raw) {
  let msg;
  try { msg = JSON.parse(String(raw)); } catch { return; }
  if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
  if (msg.t === 'hello') return handleHello(ws, msg.profile);
  const id = ws.data?.id;
  if (!id || clients.get(id) !== ws) return;
  switch (msg.t) {
    case 'ping': return send(ws, { t: 'pong' });
    case 'profile': {
      const p = state.players[id];
      if (!p) return;
      p.name = cleanText(msg.name, 24) || p.name;
      p.level = Math.max(1, Math.min(9999, Number(msg.level) || p.level));
      p.skin = cleanText(msg.skin, 24) || p.skin;
      p.updatedAt = Date.now();
      saveSoon();
      const party = findPartyOf(id);
      if (party) broadcastParty(party);
      for (const f of state.friendships) {
        if (f.a === id) sendSocial(f.b);
        else if (f.b === id) sendSocial(f.a);
      }
      return;
    }
    case 'presence': {
      const status = msg.status === 'in_match' ? 'in_match' : 'lobby';
      presences.set(id, { status, mode: cleanText(msg.mode, 30) || 'Lobby' });
      const party = findPartyOf(id);
      if (party) broadcastParty(party);
      for (const f of state.friendships) {
        if (f.a === id) sendSocial(f.b);
        else if (f.b === id) sendSocial(f.a);
      }
      return;
    }
    case 'friend_request': return handleFriendRequest(id, msg.code);
    case 'friend_accept': return handleFriendAccept(id, msg.fromId);
    case 'friend_decline': return handleFriendDecline(id, msg.fromId);
    case 'friend_remove': return handleFriendRemove(id, msg.id);
    case 'party_invite': return handlePartyInvite(id, msg.toId);
    case 'party_accept': return handlePartyAccept(id, msg.fromId);
    case 'party_decline': return handlePartyDecline(id, msg.fromId);
    case 'party_leave': return handleLeaveParty(id);
    case 'party_ready': {
      const party = findPartyOf(id);
      if (!party) return;
      const member = party.members.find((m) => m.id === id);
      if (member) member.ready = !!msg.ready;
      broadcastParty(party);
      return;
    }
    case 'party_chat': return handleChat(id, msg.text);
    default: return;
  }
}

// ---------- HTTP + WebSocket server ----------
loadState();
const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  idleTimeout: 255,
  maxRequestBodySize: 1024 * 1024,
  fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, online: clients.size, players: Object.keys(state.players).length });
    }
    if (url.pathname === '/ws') {
      if (srv.upgrade(req, { data: { id: null } })) return undefined;
      return new Response('WebSocket upgrade failed.', { status: 400 });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed.', { status: 405 });
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch { return new Response('Bad path.', { status: 400 }); }
    if (pathname === '/') pathname = '/index.html';
    if (pathname.includes('\0')) return new Response('Bad path.', { status: 400 });
    const filePath = resolve(PUBLIC, `.${pathname}`);
    if (filePath !== PUBLIC && !filePath.startsWith(PUBLIC + sep)) return new Response('Not found.', { status: 404 });
    const file = Bun.file(filePath);
    return file.exists().then((ok) => {
      if (!ok) return new Response('Not found.', { status: 404 });
      const headers = { 'Cache-Control': 'no-cache', 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' };
      return new Response(file, { headers });
    });
  },
  websocket: {
    open() {},
    message(ws, message) { handleMessage(ws, message); },
    close(ws) { handleClose(ws); },
    maxPayloadLength: 64 * 1024,
    idleTimeout: 120
  }
});

console.log(`FORTNIGHT server running at http://${HOST}:${server.port}`);
process.on('SIGINT', () => { try { server.stop(true); } catch {} process.exit(0); });
