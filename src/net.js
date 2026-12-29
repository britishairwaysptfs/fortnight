// Live friends, party and chat. Works from a static site (GitHub Pages): clients talk to each other
// through a public MQTT-over-WebSocket relay, so no server of our own is needed.
// Friend lists and pending requests are kept in localStorage on this device.
import { profileNetPayload } from './profile.js';

const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const TOPIC = 'fortnight/c3/social/v1';
const HEARTBEAT_MS = 7000;
const PRESENCE_TTL = 22000;
const STORE_KEY = 'fortnight.social.v1';

// ---------- Tiny MQTT 3.1.1 client (QoS 0, subscribe + publish only) ----------
const enc = new TextEncoder();
const dec = new TextDecoder();

function mqttString(s) {
  const b = enc.encode(String(s));
  return [b.length >> 8, b.length & 255, ...b];
}

function mqttPacket(type, flags, body) {
  const out = [(type << 4) | flags];
  let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0);
  for (let i = 0; i < body.length; i++) out.push(body[i]);
  return new Uint8Array(out);
}

function connectPacket(clientId) {
  return mqttPacket(1, 0, [...mqttString('MQTT'), 4, 2, 0, 60, ...mqttString(clientId)]);
}

function subscribePacket(topic, id) {
  return mqttPacket(8, 2, [id >> 8, id & 255, ...mqttString(topic), 0]);
}

function publishPacket(topic, text) {
  const payload = enc.encode(text);
  return mqttPacket(3, 0, [...mqttString(topic), ...payload]);
}

// Reads one PUBLISH packet. Returns null for any other packet type.
function readPublish(data) {
  const d = new Uint8Array(data);
  if ((d[0] & 0xf0) !== 0x30) return null;
  let i = 1, mult = 1, b;
  do { b = d[i++]; mult *= 128; } while (b & 128);
  const tl = (d[i] << 8) | d[i + 1];
  const topic = dec.decode(d.subarray(i + 2, i + 2 + tl));
  i += 2 + tl;
  return { topic, text: dec.decode(d.subarray(i)) };
}

export class SocialClient {
  constructor({ getProfile, onChange, onInvite, onToast, onNotice, onMatchStart }) {
    this.getProfile = getProfile;
    this.onChange = onChange || (() => {});
    this.onInvite = onInvite || (() => {});
    this.onToast = onToast || (() => {});
    this.onNotice = onNotice || (() => {});
    this.onMatchStart = onMatchStart || (() => {});
    this.startSent = false;
    this.status = 'connecting';
    this.store = this.loadStore();
    this.friends = this.store.friends.map((f) => ({ ...f, online: false, status: 'lobby', mode: 'Lobby' }));
    this.incoming = [];
    this.outgoing = this.store.outgoing;
    this.party = null;
    this.invites = {};
    this.presence = new Map();
    this.onlineCount = 0;
    this.you = null;
    this.ws = null;
    this.connected = false;
    this.closedByUser = false;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.reapTimer = null;
    this.pingTimer = null;
    this.reconnectDelay = 1200;
    this.brokerIdx = 0;
    this.desiredPresence = { status: 'lobby', mode: 'Lobby' };
    this.resetLocalParty();
  }

  // ---------- Local storage ----------
  loadStore() {
    try {
      const raw = globalThis.localStorage?.getItem(STORE_KEY);
      const s = raw ? JSON.parse(raw) : {};
      return {
        friends: Array.isArray(s.friends) ? s.friends.filter((f) => f && f.id) : [],
        outgoing: Array.isArray(s.outgoing) ? s.outgoing.filter((f) => f && f.id) : []
      };
    } catch {
      return { friends: [], outgoing: [] };
    }
  }

  saveStore() {
    try {
      const slim = this.friends.map((f) => ({ id: f.id, code: f.code, name: f.name, level: f.level, skin: f.skin }));
      globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify({ friends: slim, outgoing: this.outgoing }));
    } catch { /* storage can be blocked */ }
  }

  // ---------- Party ----------
  resetLocalParty() {
    this.startSent = false;
    const profile = this.getProfile();
    const me = profileNetPayload(profile);
    this.party = {
      id: `solo_${profile.id}`,
      leaderId: profile.id,
      members: [{ ...me, online: true, status: 'lobby', mode: 'Lobby', ready: false, leader: true }],
      chat: [],
      solo: true
    };
  }

  me(extra = {}) {
    const base = profileNetPayload(this.getProfile());
    const inRemoteParty = this.party && !this.party.solo;
    return {
      id: base.id, code: base.code, name: base.name, level: base.level, skin: base.skin,
      status: this.desiredPresence.status, mode: this.desiredPresence.mode,
      partyId: inRemoteParty ? this.party.id : null, ...extra
    };
  }

  // ---------- Connection ----------
  connect() {
    this.closedByUser = false;
    // A hidden tab gets its timers slowed down, which can make the relay drop us. Reconnect as soon as the tab is back.
    if (globalThis.document && !this._visBound) {
      this._visBound = true;
      globalThis.document.addEventListener('visibilitychange', () => {
        if (!globalThis.document.hidden && !this.connected && !this.closedByUser) this.reconnectNow();
      });
    }
    this.openSocket();
  }

  reconnectNow() {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    this.reconnectDelay = 1200;
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    this.openSocket();
  }

  openSocket() {
    if (this.closedByUser) return;
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    const url = BROKERS[this.brokerIdx % BROKERS.length];
    let ws;
    try { ws = new WebSocket(url, ['mqtt']); } catch { this.handleDrop(); return; }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.status = 'connecting';
    let ready = false;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      const profile = this.getProfile();
      const clientId = `fn_${String(profile.id).replace(/[^a-zA-Z0-9]/g, '').slice(-10)}${Math.floor(Math.random() * 1296).toString(36)}`;
      try { ws.send(connectPacket(clientId)); } catch { /* closes next */ }
    };
    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      let d;
      try { d = new Uint8Array(event.data); } catch { return; }
      if (d[0] === 0x20) {
        // CONNACK: subscribed, then announce ourselves.
        if ((d[3] || 0) !== 0) { try { ws.close(); } catch { /* ignore */ } return; }
        ready = true;
        this.status = 'online';
        this.connected = true;
        this.reconnectDelay = 1200;
        try { ws.send(subscribePacket(TOPIC, 1)); } catch { /* ignore */ }
        this.startTimers();
        this.hello();
        this.onChange();
        return;
      }
      if (d[0] === 0x30 && ready) {
        const msg = readPublish(event.data);
        if (!msg || msg.topic !== TOPIC) return;
        let data;
        try { data = JSON.parse(msg.text); } catch { return; }
        if (data && data.k === 'hi' && data.me) this.seePresence(data.me);
        try { this.handleMessage(data); } catch { /* ignore bad message */ }
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.handleDrop();
    };
    ws.onerror = () => { try { ws.close(); } catch { /* ignore */ } };
  }

  startTimers() {
    this.stopTimers();
    this.heartbeatTimer = setInterval(() => {
      if (this.connected) { this.hello(); if (this.isLeader() && this.party.members.length > 1) this.broadcastParty(); }
    }, HEARTBEAT_MS);
    this.reapTimer = setInterval(() => this.reapPresence(), 4000);
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === 1) { try { this.ws.send(new Uint8Array([0xc0, 0x00])); } catch { /* ignore */ } }
    }, 20000);
  }

  stopTimers() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.reapTimer) clearInterval(this.reapTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.heartbeatTimer = this.reapTimer = this.pingTimer = null;
  }

  handleDrop() {
    this.connected = false;
    this.status = 'offline';
    this.stopTimers();
    this.presence.clear();
    this.invites = {};
    for (const f of this.friends) { f.online = false; f.status = 'lobby'; f.mode = 'Lobby'; }
    this.onlineCount = 0;
    this.resetLocalParty();
    this.onChange();
    if (!this.closedByUser && !this.reconnectTimer) {
      const delay = this.reconnectDelay;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.brokerIdx += 1; // try the other broker on every retry
        this.reconnectDelay = Math.min(10000, Math.round(this.reconnectDelay * 1.6));
        this.openSocket();
      }, delay);
    }
  }

  disconnect() {
    this.closedByUser = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.stopTimers();
    const ws = this.ws;
    this.ws = null;
    this.connected = false;
    if (ws) { try { ws.close(); } catch { /* ignore */ } }
  }

  raw(payload) {
    if (this.ws && this.ws.readyState === 1 && this.connected) {
      try { this.ws.send(publishPacket(TOPIC, JSON.stringify(payload))); return true; } catch { return false; }
    }
    return false;
  }

  action(payload) {
    if (!this.raw(payload)) {
      this.onToast({ text: 'Friends network is offline. Reconnecting...', tone: 'error' });
      return false;
    }
    return true;
  }

  hello() {
    this.raw({ k: 'hi', me: this.me() });
  }

  // ---------- Presence ----------
  seePresence(me) {
    const myId = this.getProfile().id;
    if (!me || !me.id || me.id === myId) return;
    this.presence.set(me.id, { me, at: Date.now() });
    this.refreshFriends();
  }

  freshPresence(id) {
    const rec = this.presence.get(id);
    if (!rec) return null;
    if (Date.now() - rec.at > PRESENCE_TTL) { this.presence.delete(id); return null; }
    return rec.me;
  }

  refreshFriends() {
    let changed = false;
    for (const f of this.friends) {
      const p = this.freshPresence(f.id);
      const online = !!p;
      if (online) {
        if (f.name !== p.name || f.level !== p.level || f.skin !== p.skin || f.status !== p.status || f.mode !== p.mode || !f.online) changed = true;
        f.name = p.name; f.level = p.level; f.skin = p.skin; f.status = p.status; f.mode = p.mode; f.code = p.code || f.code;
      } else if (f.online) { changed = true; }
      f.online = online;
    }
    // Incoming requests show an online tag too.
    for (const r of this.incoming) r.online = !!this.freshPresence(r.id);
    const count = this.presence.size + 1;
    if (count !== this.onlineCount) changed = true;
    this.onlineCount = count;
    if (changed) this.onChange();
  }

  reapPresence() {
    const now = Date.now();
    let changed = false;
    for (const [id, rec] of this.presence) {
      if (now - rec.at > PRESENCE_TTL) { this.presence.delete(id); changed = true; }
    }
    if (changed) this.refreshFriends();
    else if (this.onlineCount !== this.presence.size + 1) this.refreshFriends();
  }

  updateProfile(profile) {
    this.hello();
    const me = this.party?.members.find((m) => m.id === profile.id);
    if (me) { me.name = profile.name; me.level = profileNetPayload(profile).level; me.skin = profile.equipped.skin; }
  }

  setPresence(status, mode = 'Lobby') {
    this.desiredPresence = { status, mode };
    this.hello();
  }

  // ---------- Friends ----------
  requestFriend(code) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return false;
    if (!this.connected) { this.onToast({ text: 'Friends network is offline. Reconnecting...', tone: 'error' }); return false; }
    const my = this.me();
    if (clean === my.code) { this.onToast({ text: 'That is your own friend code.', tone: 'error' }); return false; }
    let target = null;
    for (const rec of this.presence.values()) {
      if (rec.me?.code === clean && rec.me.id !== my.id) { target = rec.me; break; }
    }
    if (!target) { this.onToast({ text: 'No online player has that friend code right now.', tone: 'error' }); return false; }
    if (this.friends.some((f) => f.id === target.id)) { this.onToast({ text: `${target.name} is already your friend.`, tone: 'info' }); return false; }
    if (this.incoming.some((r) => r.id === target.id)) { this.acceptFriend(target.id); return true; }
    this.raw({ k: 'freq', to: target.id, me: my });
    if (!this.outgoing.some((o) => o.id === target.id)) this.outgoing.push({ id: target.id, code: target.code, name: target.name, level: target.level, skin: target.skin });
    this.saveStore();
    this.onToast({ text: 'Friend request sent.', tone: 'success' });
    this.onChange();
    return true;
  }

  addFriend(p) {
    if (!p || !p.id || p.id === this.getProfile().id) return;
    if (this.friends.some((f) => f.id === p.id)) return;
    const rec = { id: p.id, code: p.code, name: p.name, level: p.level || 1, skin: p.skin || 'spark', online: false, status: 'lobby', mode: 'Lobby' };
    this.friends.push(rec);
    this.refreshFriends();
    this.saveStore();
  }

  dropFriend(id) {
    const before = this.friends.length;
    this.friends = this.friends.filter((f) => f.id !== id);
    if (this.friends.length !== before) this.saveStore();
    // Remove from the party too, if needed.
    if (this.party && this.party.members.some((m) => m.id === id)) {
      if (this.isLeader()) { this.party.members = this.party.members.filter((m) => m.id !== id); this.broadcastParty(); this.onChange(); }
      else if (id === this.party.leaderId) { this.resetLocalParty(); this.onChange(); }
    }
  }

  acceptFriend(fromId) {
    const req = this.incoming.find((r) => r.id === fromId);
    if (!req) return false;
    this.raw({ k: 'facc', to: fromId, me: this.me() });
    this.addFriend(req);
    this.incoming = this.incoming.filter((r) => r.id !== fromId);
    this.onChange();
    return true;
  }

  declineFriend(fromId) {
    this.raw({ k: 'fdec', to: fromId, me: this.me() });
    this.incoming = this.incoming.filter((r) => r.id !== fromId);
    this.onChange();
    return true;
  }

  removeFriend(id) {
    this.raw({ k: 'fdel', to: id, me: this.me() });
    this.dropFriend(id);
    this.onChange();
    return true;
  }

  // ---------- Party ----------
  isLeader() {
    const profile = this.getProfile();
    return !!this.party && this.party.leaderId === profile.id;
  }

  isInPartyWith(id) {
    return !!this.party?.members.some((m) => m.id === id);
  }

  invite(toId) {
    if (!this.isLeader()) { this.onToast({ text: 'Only the party leader can invite.', tone: 'error' }); return false; }
    const p = this.freshPresence(toId);
    if (!p) { this.onToast({ text: 'That friend is offline.', tone: 'error' }); return false; }
    if (this.isInPartyWith(toId)) return false;
    if (this.party.members.length >= 4) { this.onToast({ text: 'The party is full.', tone: 'error' }); return false; }
    this.action({ k: 'inv', to: toId, partyId: this.party.id, me: this.me() });
    this.onToast({ text: `Invite sent to ${p.name}.`, tone: 'info' });
    return true;
  }

  acceptInvite(fromId) {
    const partyId = this.invites[fromId];
    if (!partyId) return false;
    const leader = this.freshPresence(fromId) || this.friends.find((f) => f.id === fromId) || { id: fromId, name: 'Leader', level: 1, skin: 'spark' };
    this.party = {
      id: partyId,
      leaderId: fromId,
      members: [
        { id: leader.id, name: leader.name, level: leader.level, skin: leader.skin, online: true, status: leader.status || 'lobby', mode: leader.mode || 'Lobby', ready: false, leader: true },
        { ...profileNetPayload(this.getProfile()), online: true, status: this.desiredPresence.status, mode: this.desiredPresence.mode, ready: false, leader: false }
      ],
      chat: [],
      solo: false
    };
    delete this.invites[fromId];
    this.raw({ k: 'join', to: fromId, partyId, me: this.me() });
    this.hello();
    this.onChange();
    return true;
  }

  declineInvite(fromId) {
    delete this.invites[fromId];
    this.raw({ k: 'idecl', to: fromId, partyId: this.invites[fromId] || null, me: this.me() });
    return true;
  }

  leaveParty() {
    if (!this.party || this.party.solo) return false;
    const partyId = this.party.id, leaderId = this.party.leaderId;
    if (this.isLeader()) {
      // The leader leaving closes the party for everyone in it.
      this.action({ k: 'pdis', partyId, me: this.me() });
    } else {
      this.action({ k: 'leave', to: leaderId, partyId, me: this.me() });
    }
    this.resetLocalParty();
    this.hello();
    this.onChange();
    return true;
  }

  setReady(ready) {
    if (!this.party || this.party.solo) { this.onToast({ text: 'Invite a friend first: a solo party cannot ready up.', tone: 'info' }); return false; }
    const mine = this.party.members.find((m) => m.id === this.getProfile().id);
    if (mine) mine.ready = !!ready;
    this.startSent = false;
    this.action({ k: 'ready', to: this.party.leaderId, partyId: this.party.id, ready: !!ready, me: this.me() });
    this.onChange();
    if (ready) this.tryStart();
    return true;
  }

  // Every member of a real party is marked ready.
  partyReady() {
    if (!this.party || this.party.solo) return false;
    if (this.party.members.length < 2) return false;
    return this.party.members.every((m) => !!m.ready);
  }

  clearReady() {
    if (!this.party) return;
    for (const m of this.party.members) m.ready = false;
    this.startSent = false;
  }

  // The leader starts the match as soon as all members are ready.
  tryStart() {
    if (!this.connected || !this.isLeader() || this.startSent) return false;
    if (!this.partyReady()) return false;
    this.startSent = true;
    this.action({ k: 'start', partyId: this.party.id, me: this.me() });
    this.clearReady();
    this.onChange();
    this.onMatchStart();
    return true;
  }

  sendChat(text) {
    const clean = String(text || '').trim().slice(0, 240);
    if (!clean) return false;
    const my = this.me();
    const at = Date.now();
    if (!this.party || this.party.solo) {
      this.pushChat({ fromId: my.id, fromName: my.name, text: clean, at });
      return true;
    }
    if (!this.action({ k: 'chat', partyId: this.party.id, me: my, text: clean, at })) return false;
    this.pushChat({ fromId: my.id, fromName: my.name, text: clean, at });
    return true;
  }

  pushChat(line) {
    if (!this.party) return;
    this.party.chat = this.party.chat || [];
    this.party.chat.push(line);
    if (this.party.chat.length > 60) this.party.chat.shift();
    this.onChange();
  }

  broadcastParty() {
    if (!this.isLeader() || !this.party || this.party.solo) return;
    this.raw({
      k: 'party', party: {
        id: this.party.id, leaderId: this.party.leaderId,
        members: this.party.members.map((m) => ({
          id: m.id, code: m.code, name: m.name, level: m.level, skin: m.skin,
          online: true, status: m.status || 'lobby', mode: m.mode || 'Lobby',
          ready: !!m.ready, leader: m.id === this.party.leaderId
        }))
      }
    });
  }

  // ---------- Messages from other players ----------
  handleMessage(msg) {
    if (!msg || !msg.k) return;
    const myId = this.getProfile().id;
    const from = msg.me || {};
    switch (msg.k) {
      case 'hi':
        // presence already recorded before this call
        if (msg.me?.partyId && this.party && this.party.id === msg.me.partyId) this.updateMember(msg.me);
        break;
      case 'freq':
        if (msg.to !== myId || !from.id || from.id === myId) break;
        if (!this.friends.some((f) => f.id === from.id) && !this.incoming.some((r) => r.id === from.id)) {
          this.incoming.push({ id: from.id, code: from.code, name: from.name, level: from.level, skin: from.skin, online: true });
          this.onChange();
        }
        break;
      case 'facc':
        if (msg.to !== myId) break;
        this.addFriend(from);
        this.outgoing = this.outgoing.filter((o) => o.id !== from.id);
        this.saveStore();
        this.onToast({ text: `${from.name || 'Player'} accepted your friend request.`, tone: 'success' });
        this.onChange();
        break;
      case 'fdec':
        if (msg.to !== myId) break;
        this.outgoing = this.outgoing.filter((o) => o.id !== from.id);
        this.saveStore();
        this.onToast({ text: `${from.name || 'Player'} declined your friend request.`, tone: 'info' });
        this.onChange();
        break;
      case 'fdel':
        if (msg.to !== myId) break;
        this.dropFriend(from.id);
        this.onChange();
        break;
      case 'inv':
        if (msg.to !== myId || !from.id || !msg.partyId) break;
        this.invites[from.id] = msg.partyId;
        this.onInvite({ from: from, partyId: msg.partyId });
        break;
      case 'idecl':
        break;
      case 'join': {
        if (msg.to !== myId || !this.party || msg.partyId !== this.party.id || !this.isLeader()) break;
        if (this.party.members.length >= 4) break;
        if (!this.party.members.some((m) => m.id === from.id)) {
          this.party.solo = false;
          this.startSent = false;
          this.party.members.push({
            id: from.id, code: from.code, name: from.name, level: from.level, skin: from.skin,
            online: true, status: from.status || 'lobby', mode: from.mode || 'Lobby', ready: false, leader: false
          });
        }
        this.broadcastParty();
        this.onToast({ text: `${from.name || 'Player'} joined your party.`, tone: 'success' });
        this.onChange();
        break;
      }
      case 'party': {
        const p = msg.party;
        if (!p || !this.party || p.id !== this.party.id) break;
        if (!Array.isArray(p.members)) break;
        if (!p.members.some((m) => m.id === myId)) {
          // Removed from the party by the leader.
          this.resetLocalParty();
          this.onToast({ text: 'You were removed from the party.', tone: 'info' });
          this.onChange();
          break;
        }
        this.party.leaderId = p.leaderId;
        this.party.members = p.members;
        this.party.solo = false;
        this.onChange();
        break;
      }
      case 'ready':
        if (msg.to !== myId || !this.party || msg.partyId !== this.party.id) break;
        this.updateMember({ ...from, ready: msg.ready });
        this.broadcastParty();
        this.onChange();
        if (msg.ready) this.tryStart();
        break;
      case 'start':
        // The leader says: all ready, load the match.
        if (!this.party || msg.partyId !== this.party.id) break;
        if (from.id && from.id !== this.party.leaderId) break;
        if (this.isLeader()) break;
        this.clearReady();
        this.onChange();
        this.onMatchStart();
        break;
      case 'leave':
        if (msg.to !== myId || !this.party || msg.partyId !== this.party.id) break;
        this.party.members = this.party.members.filter((m) => m.id !== from.id);
        if (this.party.members.length <= 1) this.party.solo = true;
        this.broadcastParty();
        this.onChange();
        break;
      case 'pdis':
        if (this.party && msg.partyId === this.party.id) {
          this.resetLocalParty();
          this.onToast({ text: 'The party was closed.', tone: 'info' });
          this.onChange();
        }
        break;
      case 'chat':
        if (this.party && msg.partyId === this.party.id && from.id !== myId && typeof msg.text === 'string') {
          this.pushChat({ fromId: from.id, fromName: from.name, text: msg.text.slice(0, 240), at: msg.at || Date.now() });
        }
        break;
      default:
        break;
    }
  }

  updateMember(from) {
    const m = this.party?.members.find((x) => x.id === from.id);
    if (!m) return;
    if (from.ready !== undefined) m.ready = !!from.ready;
    m.status = from.status || m.status;
    m.mode = from.mode || m.mode;
    m.name = from.name || m.name;
    m.level = from.level || m.level;
    m.skin = from.skin || m.skin;
  }

  onlineFriends() {
    return this.friends.filter((f) => f.online);
  }
}
