// Live friends, party and chat client. Falls back to an offline solo party when the server is away.
import { profileNetPayload } from './profile.js';

export class SocialClient {
  constructor({ getProfile, onChange, onInvite, onToast, onNotice }) {
    this.getProfile = getProfile;
    this.onChange = onChange || (() => {});
    this.onInvite = onInvite || (() => {});
    this.onToast = onToast || (() => {});
    this.onNotice = onNotice || (() => {});
    this.status = 'connecting';
    this.friends = [];
    this.incoming = [];
    this.outgoing = [];
    this.party = null;
    this.onlineCount = 0;
    this.you = null;
    this.ws = null;
    this.closedByUser = false;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.reconnectDelay = 1200;
    this.desiredPresence = { status: 'lobby', mode: 'Lobby' };
    this.resetLocalParty();
  }

  resetLocalParty() {
    const profile = this.getProfile();
    const me = profileNetPayload(profile);
    this.party = {
      id: `local_${profile.id}`,
      leaderId: profile.id,
      members: [{ ...me, online: true, status: 'lobby', mode: 'Lobby', ready: false, leader: true }],
      chat: []
    };
  }

  connect() {
    this.closedByUser = false;
    this.openSocket();
  }

  openSocket() {
    if (this.closedByUser) return;
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    const proto = globalThis.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${globalThis.location.host}/ws`;
    let ws;
    try { ws = new WebSocket(url); } catch (err) {
      this.handleDrop();
      return;
    }
    this.ws = ws;
    this.status = 'connecting';
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.status = 'online';
      this.reconnectDelay = 1200;
      this.raw({ t: 'hello', profile: profileNetPayload(this.getProfile()) });
      if (this.desiredPresence.status !== 'lobby') {
        this.raw({ t: 'presence', ...this.desiredPresence });
      }
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => { if (this.status === 'online') this.raw({ t: 'ping' }); }, 20000);
      this.onChange();
    };
    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      this.handleMessage(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.handleDrop();
    };
    ws.onerror = () => { try { ws.close(); } catch { /* ignore */ } };
  }

  handleDrop() {
    this.status = 'offline';
    this.friends = [];
    this.incoming = [];
    this.outgoing = [];
    this.onlineCount = 0;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.resetLocalParty();
    this.onChange();
    if (!this.closedByUser && !this.reconnectTimer) {
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.reconnectDelay = Math.min(10000, Math.round(this.reconnectDelay * 1.6));
        this.openSocket();
      }, this.reconnectDelay);
    }
  }

  disconnect() {
    this.closedByUser = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.reconnectTimer = null;
    this.pingTimer = null;
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try { ws.close(); } catch { /* ignore */ }
    }
  }

  handleMessage(msg) {
    switch (msg.t) {
      case 'welcome':
        this.you = msg.you;
        this.onlineCount = msg.onlineCount || 0;
        this.onChange();
        break;
      case 'social':
        this.friends = Array.isArray(msg.friends) ? msg.friends : [];
        this.incoming = Array.isArray(msg.incoming) ? msg.incoming : [];
        this.outgoing = Array.isArray(msg.outgoing) ? msg.outgoing : [];
        this.onlineCount = msg.onlineCount || 0;
        this.onChange();
        break;
      case 'party':
        if (msg.party) {
          this.party = msg.party;
          this.onChange();
        }
        break;
      case 'invite':
        if (msg.invite) this.onInvite(msg.invite);
        break;
      case 'toast':
        this.onToast({ text: msg.text || '', tone: msg.tone || 'info' });
        break;
      case 'notice':
        this.onNotice(msg);
        break;
      default:
        break;
    }
  }

  raw(payload) {
    if (this.ws && this.ws.readyState === 1) {
      try { this.ws.send(JSON.stringify(payload)); return true; } catch { return false; }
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

  updateProfile(profile) {
    this.raw({ t: 'profile', ...profileNetPayload(profile) });
    if (this.party) {
      const me = this.party.members.find((m) => m.id === profile.id);
      if (me) {
        me.name = profile.name;
        me.level = profileNetPayload(profile).level;
        me.skin = profile.equipped.skin;
      }
    }
  }

  setPresence(status, mode = 'Lobby') {
    this.desiredPresence = { status, mode };
    this.raw({ t: 'presence', status, mode });
  }

  requestFriend(code) { return this.action({ t: 'friend_request', code }); }
  acceptFriend(fromId) { return this.action({ t: 'friend_accept', fromId }); }
  declineFriend(fromId) { return this.action({ t: 'friend_decline', fromId }); }
  removeFriend(id) { return this.action({ t: 'friend_remove', id }); }
  invite(toId) { return this.action({ t: 'party_invite', toId }); }
  acceptInvite(fromId) { return this.action({ t: 'party_accept', fromId }); }
  declineInvite(fromId) { return this.action({ t: 'party_decline', fromId }); }
  leaveParty() { return this.action({ t: 'party_leave' }); }
  setReady(ready) { return this.action({ t: 'party_ready', ready }); }
  sendChat(text) { return this.action({ t: 'party_chat', text }); }

  isLeader() {
    const profile = this.getProfile();
    return !!this.party && this.party.leaderId === profile.id;
  }

  isInPartyWith(id) {
    return !!this.party?.members.some((m) => m.id === id);
  }

  onlineFriends() {
    return this.friends.filter((f) => f.online);
  }
}
