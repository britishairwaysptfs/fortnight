// Tiny Web Audio synth: every sound is generated in code, so there are no audio downloads.
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuffer = null;
    this.vol = { master: 0.7, music: 0.3, sfx: 0.8 };
    this.musicOn = true;
    this.musicTimer = null;
    this.chordIndex = 0;
    this.lastPlay = {};
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.applyVolumes();
      if (this.musicOn) this.startMusic();
    } catch (err) {
      this.ctx = null;
    }
  }

  setVolumes({ master, music, sfx, musicEnabled }) {
    if (typeof master === 'number') this.vol.master = master;
    if (typeof music === 'number') this.vol.music = music;
    if (typeof sfx === 'number') this.vol.sfx = sfx;
    if (typeof musicEnabled === 'boolean') this.musicOn = musicEnabled;
    this.applyVolumes();
    if (this.ctx) {
      if (this.musicOn && !this.musicTimer) this.startMusic();
      if (!this.musicOn && this.musicTimer) this.stopMusic();
    }
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.03);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? this.vol.music : 0, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.02);
  }

  // ---------- Building blocks ----------
  tone(freq, dur, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const { type = 'sine', gain = 0.15, slideTo = null, delay = 0, bus = 'sfx' } = opts;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(bus === 'music' ? this.musicBus : this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  noise(dur, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const { freq = 1000, q = 0.8, gain = 0.25, type = 'bandpass', delay = 0, slideTo = null, bus = 'sfx' } = opts;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = dur > 0.95;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, gain), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(bus === 'music' ? this.musicBus : this.sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  // ---------- Music ----------
  startMusic() {
    if (!this.ctx || !this.musicOn || this.musicTimer) return;
    this.playChord();
    this.musicTimer = setInterval(() => this.playChord(), 3200);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  playChord() {
    if (!this.ctx || this.ctx.state !== 'running' || !this.musicOn) return;
    const chords = [
      [130.81, 196.0, 329.63, 392.0],
      [98.0, 146.83, 246.94, 293.66],
      [110.0, 164.81, 261.63, 329.63],
      [87.31, 130.81, 220.0, 261.63]
    ];
    const chord = chords[this.chordIndex % chords.length];
    this.chordIndex += 1;
    chord.forEach((f, i) => {
      this.tone(f, 3.6, { type: i === 0 ? 'triangle' : 'sine', gain: i === 0 ? 0.055 : 0.032, bus: 'music' });
      this.tone(f * 2, 2.4, { type: 'sine', gain: 0.012, delay: 0.3 + i * 0.12, bus: 'music' });
    });
  }

  // ---------- Sound effects ----------
  play(name, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    const gap = opts.minGap ?? 30;
    if (now - (this.lastPlay[name] || 0) < gap) return;
    this.lastPlay[name] = now;
    const v = (opts.volume ?? 1) * Math.max(0.05, this.vol.sfx || 0.5);
    const fn = this.sounds[name];
    if (fn) fn.call(this, v, opts);
  }
}

GameAudio.prototype.sounds = {
  click(v) { this.tone(620, 0.05, { type: 'triangle', gain: 0.11 * v, slideTo: 860 }); },
  select(v) { this.tone(520, 0.08, { type: 'triangle', gain: 0.13 * v }); this.tone(780, 0.12, { type: 'triangle', gain: 0.12 * v, delay: 0.07 }); },
  error(v) { this.tone(180, 0.12, { type: 'sawtooth', gain: 0.1 * v }); this.tone(140, 0.16, { type: 'sawtooth', gain: 0.09 * v, delay: 0.1 }); },
  shoot_ar(v) { this.noise(0.075, { freq: 1100, q: 0.7, gain: 0.28 * v }); this.tone(120, 0.08, { type: 'square', gain: 0.1 * v, slideTo: 55 }); },
  shoot_smg(v) { this.noise(0.05, { freq: 1700, q: 0.9, gain: 0.2 * v }); this.tone(160, 0.05, { type: 'square', gain: 0.06 * v, slideTo: 80 }); },
  shoot_pistol(v) { this.noise(0.065, { freq: 1500, q: 0.8, gain: 0.25 * v }); this.tone(150, 0.07, { type: 'triangle', gain: 0.1 * v, slideTo: 70 }); },
  shoot_shotgun(v) { this.noise(0.2, { freq: 520, q: 0.5, gain: 0.45 * v, type: 'lowpass' }); this.tone(78, 0.2, { type: 'sawtooth', gain: 0.2 * v, slideTo: 32 }); },
  shoot_sniper(v) { this.noise(0.28, { freq: 2100, q: 0.6, gain: 0.38 * v, slideTo: 420 }); this.tone(85, 0.26, { type: 'sawtooth', gain: 0.2 * v, slideTo: 30 }); },
  shoot_rocket(v) { this.noise(0.4, { freq: 280, q: 0.6, gain: 0.35 * v, slideTo: 1400, type: 'bandpass' }); this.tone(70, 0.3, { type: 'sawtooth', gain: 0.16 * v, slideTo: 140 }); },
  explosion(v) { this.noise(0.55, { freq: 240, q: 0.4, gain: 0.55 * v, type: 'lowpass', slideTo: 60 }); this.tone(62, 0.5, { type: 'sine', gain: 0.34 * v, slideTo: 24 }); },
  empty(v) { this.tone(300, 0.035, { type: 'square', gain: 0.07 * v }); this.tone(240, 0.04, { type: 'square', gain: 0.06 * v, delay: 0.04 }); },
  reload(v) { this.tone(360, 0.045, { type: 'square', gain: 0.07 * v }); this.tone(500, 0.05, { type: 'square', gain: 0.07 * v, delay: 0.12 }); },
  reload_done(v) { this.tone(520, 0.05, { type: 'square', gain: 0.08 * v }); this.tone(760, 0.08, { type: 'triangle', gain: 0.09 * v, delay: 0.05 }); },
  pickup(v) { this.tone(440, 0.08, { type: 'triangle', gain: 0.12 * v }); this.tone(660, 0.1, { type: 'triangle', gain: 0.11 * v, delay: 0.06 }); },
  chest(v) { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', gain: 0.13 * v, delay: i * 0.07 })); },
  build(v) { this.noise(0.07, { freq: 300, q: 0.8, gain: 0.3 * v, type: 'lowpass' }); this.tone(110, 0.08, { type: 'triangle', gain: 0.16 * v, slideTo: 75 }); },
  build_break(v) { this.noise(0.22, { freq: 700, q: 0.5, gain: 0.3 * v, slideTo: 180 }); this.tone(90, 0.18, { type: 'sawtooth', gain: 0.12 * v, slideTo: 40 }); },
  edit(v) { this.tone(520, 0.07, { type: 'triangle', gain: 0.1 * v, slideTo: 760 }); },
  upgrade(v) { [523, 659, 880].forEach((f, i) => this.tone(f, 0.12, { type: 'triangle', gain: 0.1 * v, delay: i * 0.06 })); },
  swing(v) { this.noise(0.12, { freq: 900, q: 0.7, gain: 0.16 * v, slideTo: 300 }); },
  harvest(v) { this.noise(0.08, { freq: 420, q: 0.8, gain: 0.2 * v, type: 'lowpass' }); this.tone(170, 0.07, { type: 'triangle', gain: 0.1 * v }); },
  hit(v) { this.tone(900, 0.04, { type: 'square', gain: 0.07 * v }); this.noise(0.04, { freq: 2200, q: 1, gain: 0.1 * v }); },
  hit_shield(v) { this.tone(1250, 0.06, { type: 'sine', gain: 0.09 * v, slideTo: 1700 }); },
  hurt(v) { this.tone(170, 0.14, { type: 'sawtooth', gain: 0.16 * v, slideTo: 80 }); this.noise(0.1, { freq: 450, q: 0.6, gain: 0.18 * v }); },
  elim(v) { this.tone(880, 0.1, { type: 'triangle', gain: 0.14 * v }); this.tone(1320, 0.16, { type: 'triangle', gain: 0.13 * v, delay: 0.08 }); },
  shield(v) { [523, 659, 784].forEach((f, i) => this.tone(f, 0.15, { type: 'sine', gain: 0.11 * v, delay: i * 0.08 })); },
  heal(v) { [440, 554, 659].forEach((f, i) => this.tone(f, 0.16, { type: 'sine', gain: 0.1 * v, delay: i * 0.08 })); },
  throw(v) { this.noise(0.14, { freq: 700, q: 0.7, gain: 0.16 * v, slideTo: 1400 }); },
  storm_warn(v) { this.tone(220, 0.28, { type: 'sawtooth', gain: 0.09 * v, slideTo: 160 }); },
  jump(v) { this.noise(0.25, { freq: 500, q: 0.7, gain: 0.2 * v, slideTo: 1500 }); },
  glider(v) { this.noise(0.3, { freq: 380, q: 0.5, gain: 0.16 * v, slideTo: 760 }); },
  land(v) { this.noise(0.12, { freq: 260, q: 0.6, gain: 0.22 * v, type: 'lowpass' }); },
  step(v) { this.noise(0.055, { freq: 320, q: 0.9, gain: 0.1 * v, type: 'lowpass' }); },
  slide(v) { this.noise(0.25, { freq: 600, q: 0.6, gain: 0.08 * v, slideTo: 240 }); },
  friend(v) { this.tone(659, 0.14, { type: 'triangle', gain: 0.12 * v }); this.tone(880, 0.2, { type: 'triangle', gain: 0.12 * v, delay: 0.11 }); },
  levelup(v) { [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', gain: 0.13 * v, delay: i * 0.09 })); },
  win(v) { [392, 494, 587, 784, 988, 1175].forEach((f, i) => this.tone(f, 0.42, { type: 'triangle', gain: 0.14 * v, delay: i * 0.11 })); },
  claim(v) { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', gain: 0.12 * v, delay: i * 0.06 })); }
};
