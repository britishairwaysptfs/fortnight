// Animated Chapter 3 lobby backdrop, drawn on a small 30 FPS canvas loop.
import { SKIN_MAP, PICKAXE_MAP, GLIDER_MAP, clamp } from './data.js';
import { drawCharacterPortrait, drawPickaxe, drawGlider, rarityOf, shadeColor } from './cosmetics.js';

export class LobbyScene {
  constructor(canvas, { getProfile, onFps }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.getProfile = getProfile;
    this.onFps = onFps || (() => {});
    this.running = false;
    this.raf = 0;
    this.lastFrame = 0;
    this.lastDraw = 0;
    this.t0 = performance.now();
    this.w = 0; this.h = 0; this.dpr = 1;
    this.fpsSmooth = 60;
    this.lastFpsPush = 0;
    this.resize = this.resize.bind(this);
    this.loop = this.loop.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    window.addEventListener('resize', this.resize);
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.4);
    const pixels = w * h * dpr * dpr;
    if (pixels > 2.7e6) dpr *= Math.sqrt(2.7e6 / pixels);
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.max(2, Math.round(w * dpr));
    this.canvas.height = Math.max(2, Math.round(h * dpr));
  }

  loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const elapsed = now - this.lastFrame;
    this.lastFrame = now;
    if (elapsed > 0 && elapsed < 500) this.fpsSmooth = this.fpsSmooth * 0.9 + (1000 / elapsed) * 0.1;
    if (now - this.lastDraw < 30) return; // 30 FPS is plenty for the menu
    this.lastDraw = now;
    if (now - this.lastFpsPush > 400) {
      this.lastFpsPush = now;
      this.onFps(Math.round(this.fpsSmooth));
    }
    this.draw((now - this.t0) / 1000);
  }

  draw(t) {
    const ctx = this.ctx, w = this.w, h = this.h;
    if (!w || !h) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const profile = this.getProfile();
    const skin = SKIN_MAP[profile.equipped.skin] || SKIN_MAP.spark;
    const pick = PICKAXE_MAP[profile.equipped.pickaxe] || PICKAXE_MAP.rusty;
    const glider = GLIDER_MAP[profile.equipped.glider] || GLIDER_MAP.canvas;
    const k = clamp(Math.min(w / 1440, h / 900), 0.62, 1.35);
    const compact = w < 1000;

    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2589e8'); sky.addColorStop(0.45, '#62c2ff'); sky.addColorStop(0.8, '#b8ecff'); sky.addColorStop(1, '#e7fbff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

    // Sun glow
    const sunX = w * 0.8, sunY = h * 0.16;
    const sun = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, w * 0.36);
    sun.addColorStop(0, 'rgba(255,250,210,0.95)'); sun.addColorStop(0.25, 'rgba(255,238,170,0.45)'); sun.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,252,225,0.92)'; ctx.beginPath(); ctx.arc(sunX, sunY, 44 * k, 0, Math.PI * 2); ctx.fill();

    // Soft clouds
    this.drawCloud(ctx, ((t * 14 + w * 0.1) % (w + 420)) - 210, h * 0.2, 1.25 * k, 0.75);
    this.drawCloud(ctx, ((t * 8 + w * 0.45) % (w + 520)) - 260, h * 0.12, 0.9 * k, 0.6);
    this.drawCloud(ctx, ((t * 11 + w * 0.78) % (w + 480)) - 240, h * 0.32, 1.05 * k, 0.55);
    this.drawCloud(ctx, ((t * 6 + w * 0.25) % (w + 600)) - 300, h * 0.5, 0.8 * k, 0.5);

    // Floating island
    const icx = compact ? w * 0.56 : w * 0.55;
    const icy = h * 0.43;
    this.drawFloatingIsland(ctx, icx, icy, 0.92 * k, t);

    // Drop ship blimp drifting
    this.drawBlimp(ctx, ((t * 16 + w * 0.22) % (w + 360)) - 180, h * 0.15 + Math.sin(t * 0.8) * 6, 0.8 * k);

    // Foreground clouds
    ctx.save(); ctx.globalAlpha = 0.83;
    this.drawCloud(ctx, w * 0.08, h * 0.75, 1.5 * k, 0.8);
    this.drawCloud(ctx, w * 0.9, h * 0.68, 1.35 * k, 0.8);
    ctx.restore();

    // Ground hill
    const feetY = h * 0.915;
    const hill = ctx.createLinearGradient(0, h * 0.82, 0, h);
    hill.addColorStop(0, '#4da85c'); hill.addColorStop(0.35, '#2f864a'); hill.addColorStop(1, '#16462e');
    ctx.fillStyle = hill;
    ctx.beginPath();
    ctx.moveTo(-20, h + 20);
    ctx.lineTo(-20, h * 0.88);
    ctx.quadraticCurveTo(w * 0.25, h * 0.82, w * 0.55, h * 0.86);
    ctx.quadraticCurveTo(w * 0.82, h * 0.9, w + 20, h * 0.83);
    ctx.lineTo(w + 20, h + 20); ctx.closePath(); ctx.fill();
    // Hill top highlight
    ctx.strokeStyle = 'rgba(160,235,150,0.5)'; ctx.lineWidth = 5 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w * 0.02, h * 0.885); ctx.quadraticCurveTo(w * 0.25, h * 0.826, w * 0.55, h * 0.866); ctx.quadraticCurveTo(w * 0.82, h * 0.906, w + 10, h * 0.836); ctx.stroke();
    // Ground rings / grass marks
    ctx.strokeStyle = 'rgba(190,255,175,0.24)'; ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const gx = ((i * 173 + 60) / 1440) * w, gy = h * 0.93 + ((i % 3) * 11) * k;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 5 * k, gy - 12 * k); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2 * k, gy - 15 * k); ctx.moveTo(gx, gy); ctx.lineTo(gx + 8 * k, gy - 10 * k); ctx.stroke();
    }

    // Character and cosmetics
    const charX = compact ? w * 0.63 : w * 0.565;
    const bob = Math.sin(t * 1.7) * 3.2 * k;
    const charH = clamp(h * 0.64, 360, 570);
    const rarity = rarityOf(skin.rarity);

    // Pedestal glow
    const glow = ctx.createRadialGradient(charX, feetY, 10, charX, feetY, charH * 0.52);
    glow.addColorStop(0, rarity.color + '66'); glow.addColorStop(0.5, rarity.color + '18'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(0, feetY); ctx.scale(1, 0.27); ctx.translate(0, -feetY); ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(charX, feetY, charH * 0.52, 0, Math.PI * 2); ctx.fill(); ctx.restore();

    // Glider on the right
    const glX = charX + charH * 0.46, glY = feetY - charH * 0.82 + Math.sin(t * 1.3 + 1) * 8 * k;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.ellipse(glX, glY + charH * 0.42, charH * 0.15, charH * 0.035, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    drawGlider(ctx, glider, glX, glY, charH * 0.00125, { rotation: Math.sin(t * 1.3) * 0.045, glowBlur: 14 * k });

    // Pickaxe on the left
    const pkX = charX - charH * 0.4, pkY = feetY - charH * 0.4 + Math.sin(t * 1.7 + 0.8) * 2 * k;
    drawPickaxe(ctx, pick, pkX, pkY, charH * 0.00135, Math.sin(t * 1.1) * 0.04 + 0.06, { glowBlur: 15 * k });
    // Floating sparkles around pickaxe
    ctx.fillStyle = 'rgba(255,246,190,0.85)';
    for (let i = 0; i < 4; i++) {
      const a = t * 0.7 + i * 1.7;
      ctx.beginPath(); ctx.arc(pkX + Math.cos(a) * charH * 0.22, pkY - charH * 0.15 + Math.sin(a * 1.3) * charH * 0.18, 3.2 * k, 0, Math.PI * 2); ctx.fill();
    }

    // Character
    if (skin.rarity === 'legendary') {
      ctx.save(); ctx.shadowColor = rarity.glow; ctx.shadowBlur = 20 * k;
      ctx.restore();
    }
    drawCharacterPortrait(ctx, skin, charX, feetY + bob, charH);

    // Foreground grass blades over the feet
    ctx.fillStyle = '#2e7d45';
    for (let i = 0; i < 5; i++) {
      const gx = charX - charH * 0.14 + i * charH * 0.07;
      ctx.beginPath(); ctx.moveTo(gx - 8 * k, feetY + 14 * k); ctx.quadraticCurveTo(gx - 4 * k, feetY - 6 * k, gx + 2 * k, feetY - 15 * k); ctx.quadraticCurveTo(gx + 3 * k, feetY - 2 * k, gx + 10 * k, feetY + 14 * k); ctx.closePath(); ctx.fill();
    }

    // UI readability vignettes
    const bottom = ctx.createLinearGradient(0, h - 200, 0, h);
    bottom.addColorStop(0, 'rgba(5,15,40,0)'); bottom.addColorStop(1, 'rgba(5,15,40,0.62)');
    ctx.fillStyle = bottom; ctx.fillRect(0, h - 200, w, 200);
    const top = ctx.createLinearGradient(0, 0, 0, 110);
    top.addColorStop(0, 'rgba(5,17,46,0.62)'); top.addColorStop(1, 'rgba(5,17,46,0)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, w, 110);

    // Floating light specks
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 12; i++) {
      const px = ((i * 211 + t * (14 + i * 2)) % (w + 40)) - 20;
      const py = (i * 137) % h - Math.sin(t * 0.8 + i) * 14;
      ctx.beginPath(); ctx.arc(px, py, 1.6 + (i % 3) * 0.7, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawCloud(ctx, x, y, scale, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    const puffs = [[-75, 12, 44], [-34, -10, 54], [24, -22, 62], [78, 0, 48], [116, 18, 34], [-112, 22, 30], [10, 20, 58], [58, 22, 42]];
    ctx.beginPath();
    for (const [px, py, r] of puffs) { ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, Math.PI * 2); }
    ctx.fill();
    ctx.fillStyle = 'rgba(180,224,250,0.35)';
    for (const [px, py, r] of [[-40, 28, 34], [20, 34, 42], [74, 28, 28]]) { ctx.beginPath(); ctx.arc(px, py + 8, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  drawBlimp(ctx, x, y, scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    // Balloon body
    const g = ctx.createLinearGradient(0, -42, 0, 28);
    g.addColorStop(0, '#8fdcff'); g.addColorStop(0.55, '#3b8fe6'); g.addColorStop(1, '#1f4fa6');
    ctx.fillStyle = g; ctx.strokeStyle = 'rgba(9,24,56,0.65)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, -8, 86, 36, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(0, -8, 86, 9, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#1f4fa6'; ctx.beginPath(); ctx.moveTo(-62, 6); ctx.lineTo(-92, -22); ctx.lineTo(-74, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-62, 8); ctx.lineTo(-94, 22); ctx.lineTo(-74, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Cabin
    ctx.fillStyle = '#f2f7ff'; ctx.beginPath(); ctx.roundRect(-26, 24, 52, 15, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#4ee6ff'; ctx.fillRect(-17, 28, 10, 6); ctx.fillRect(-2, 28, 10, 6); ctx.fillRect(13, 28, 7, 6);
    ctx.strokeStyle = 'rgba(12,24,52,0.6)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-26, 24); ctx.lineTo(-36, 14); ctx.moveTo(26, 24); ctx.lineTo(36, 14); ctx.stroke();
    ctx.restore();
  }

  drawFloatingIsland(ctx, cx, cy, s, t) {
    ctx.save(); ctx.translate(cx, cy + Math.sin(t * 0.55) * 5); ctx.scale(s, s);
    // Small floating rocks
    for (const [rx, ry, rs, ph] of [[-350, 80, 0.35, 0.4], [360, 110, 0.42, 1.9], [290, -130, 0.26, 3.1], [-270, -110, 0.22, 4.2]]) {
      ctx.save(); ctx.translate(rx, ry + Math.sin(t * 0.8 + ph) * 7); ctx.scale(rs, rs);
      ctx.fillStyle = '#6f5c55'; ctx.beginPath(); ctx.moveTo(-60, -30); ctx.lineTo(64, -24); ctx.lineTo(30, 42); ctx.lineTo(-30, 58); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5aa95d'; ctx.beginPath(); ctx.ellipse(0, -28, 62, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // Underside rock
    const rock = ctx.createLinearGradient(0, 0, 0, 300);
    rock.addColorStop(0, '#8b7259'); rock.addColorStop(0.45, '#65525a'); rock.addColorStop(1, '#3d3452');
    ctx.fillStyle = rock; ctx.strokeStyle = 'rgba(9,22,52,0.4)'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-380, 0); ctx.quadraticCurveTo(-340, 110, -220, 150); ctx.lineTo(-150, 250); ctx.lineTo(-70, 190); ctx.lineTo(10, 310); ctx.lineTo(95, 205); ctx.lineTo(180, 240); ctx.lineTo(250, 140); ctx.quadraticCurveTo(350, 100, 385, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Rock facets
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.moveTo(-260, 40); ctx.lineTo(-150, 40); ctx.lineTo(-190, 190); ctx.lineTo(-260, 130); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(80, 30); ctx.lineTo(240, 30); ctx.lineTo(160, 200); ctx.lineTo(60, 180); ctx.closePath(); ctx.fill();

    // Waterfall from the island
    const wf = ctx.createLinearGradient(0, 10, 0, 280);
    wf.addColorStop(0, 'rgba(225,250,255,0.95)'); wf.addColorStop(0.7, 'rgba(135,220,255,0.75)'); wf.addColorStop(1, 'rgba(135,220,255,0)');
    ctx.fillStyle = wf;
    ctx.beginPath(); ctx.moveTo(-118, 10); ctx.lineTo(-84, 10); ctx.quadraticCurveTo(-92, 160, -74, 282); ctx.lineTo(-128, 282); ctx.quadraticCurveTo(-104, 150, -118, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 4; i++) {
      const yy = 20 + ((t * 70 + i * 55) % 220);
      ctx.beginPath(); ctx.ellipse(-102 - i * 3, yy, 7, 18, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Plateau grass top
    const grass = ctx.createLinearGradient(0, -80, 0, 30);
    grass.addColorStop(0, '#86d36c'); grass.addColorStop(1, '#3e9a56');
    ctx.fillStyle = grass; ctx.strokeStyle = 'rgba(18,64,45,0.45)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, -8, 388, 78, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.ellipse(-80, -38, 240, 30, -0.04, 0, Math.PI * 2); ctx.fill();

    // Snow mountain (left)
    ctx.save(); ctx.translate(-165, -20);
    ctx.fillStyle = '#7d9dc2'; ctx.beginPath(); ctx.moveTo(-150, -26); ctx.lineTo(-40, -240); ctx.lineTo(110, -26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.moveTo(-40, -240); ctx.lineTo(-106, -126); ctx.lineTo(-64, -144); ctx.lineTo(-34, -108); ctx.lineTo(-2, -140); ctx.lineTo(42, -118); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(70,105,155,0.45)'; ctx.beginPath(); ctx.moveTo(-40, -240); ctx.lineTo(110, -26); ctx.lineTo(10, -26); ctx.lineTo(-14, -128); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8aa9cc'; ctx.beginPath(); ctx.moveTo(28, -20); ctx.lineTo(96, -150); ctx.lineTo(178, -20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5fbff'; ctx.beginPath(); ctx.moveTo(96, -150); ctx.lineTo(64, -80); ctx.lineTo(92, -94); ctx.lineTo(112, -68); ctx.lineTo(134, -86); ctx.closePath(); ctx.fill();
    ctx.restore();

    // City cluster (center-right)
    const towers = [[35, -112, 40, 112, '#6d8fc2', '#d9ecff'], [82, -144, 44, 144, '#5478b0', '#c7e2ff'], [134, -104, 36, 104, '#7aa0d2', '#e4f2ff'], [176, -70, 32, 70, '#4d6ba0', '#c7e2ff'], [-6, -76, 34, 76, '#88a9d4', '#d9ecff']];
    for (const [tx, ty, tw, th, col, win] of towers) {
      ctx.fillStyle = col; ctx.fillRect(tx, ty, tw, th);
      ctx.fillStyle = 'rgba(17,38,78,0.28)'; ctx.fillRect(tx + tw * 0.68, ty + 8, tw * 0.32, th - 8);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(tx, ty, tw * 0.22, th);
      for (let wy = ty + 16; wy < ty + th - 14; wy += 20) for (let wx = tx + 8; wx < tx + tw - 8; wx += 14) {
        if ((wx + wy) % 5 === 0) continue;
        ctx.fillStyle = win; ctx.fillRect(wx, wy, 7, 9);
      }
      ctx.fillStyle = '#e9f4ff'; ctx.fillRect(tx - 3, ty - 6, tw + 6, 8);
    }
    // Antenna on tallest tower
    ctx.strokeStyle = '#d9ecff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(104, -144); ctx.lineTo(104, -190); ctx.stroke();
    ctx.fillStyle = '#ff5a6e'; ctx.beginPath(); ctx.arc(104, -194, 5, 0, Math.PI * 2); ctx.fill();

    // Trees on plateau
    for (const [tx, ty, sc, snowy] of [[-300, -10, 0.9, true], [-268, -30, 1.1, true], [222, 6, 1, false], [252, -12, 0.85, false], [-210, 8, 0.7, false], [20, -38, 0.75, false]]) {
      ctx.save(); ctx.translate(tx, ty); ctx.scale(sc, sc);
      ctx.fillStyle = '#6b4529'; ctx.fillRect(-4, -8, 8, 18);
      ctx.fillStyle = snowy ? '#4f8f78' : '#2f8f50'; ctx.beginPath(); ctx.arc(0, -28, 22, 0, Math.PI * 2); ctx.arc(-15, -16, 16, 0, Math.PI * 2); ctx.arc(15, -16, 16, 0, Math.PI * 2); ctx.fill();
      if (snowy) { ctx.fillStyle = 'rgba(245,252,255,0.85)'; ctx.beginPath(); ctx.arc(-4, -36, 12, 0, Math.PI * 2); ctx.arc(10, -28, 8, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }

    // Cloud ring around the base
    ctx.save(); ctx.globalAlpha = 0.9;
    for (const [cx2, cy2, cr] of [[-330, 30, 54], [-250, 60, 64], [300, 55, 58], [220, 74, 48], [-120, 76, 46], [90, 88, 52]]) {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx2, cy2, cr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(180,224,250,0.4)'; ctx.beginPath(); ctx.arc(cx2 + 8, cy2 + 8, cr * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }
}
