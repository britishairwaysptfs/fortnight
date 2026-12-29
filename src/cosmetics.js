// Procedural art for characters, pickaxes, gliders and item icons. No external images are used.
import { RARITY, ITEMS, WEAPONS, CONSUMABLES } from './data.js';

export function shadeColor(hex, percent) {
  let h = String(hex || '#888888').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h, 16) || 0;
  let r = (num >> 16) & 255, g = (num >> 8) & 255, b = num & 255;
  const t = percent < 0 ? 0 : 255;
  const p = Math.abs(percent) / 100;
  r = Math.round((t - r) * p + r);
  g = Math.round((t - g) * p + g);
  b = Math.round((t - b) * p + b);
  return `rgb(${r},${g},${b})`;
}

export function rarityOf(key) { return RARITY[key] || RARITY.common; }

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry, fill, stroke = null, lw = 0.006) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function poly(ctx, pts, fill, stroke = null, lw = 0.007) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
}

function rr(ctx, x, y, w, h, r, fill, stroke = null, lw = 0.006) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

const INK = 'rgba(9,18,42,0.62)';

// ============================================================
// FRONT-FACING CHARACTER (lobby, locker, thumbnails)
// Local units: feet at (0, 0), top of head near y = -1. Height = 1.
// ============================================================
export function drawCharacterPortrait(ctx, skin, cx, feetY, H, opts = {}) {
  const P = skin.primary, S = skin.secondary, A = skin.accent;
  const darkS = shadeColor(S, -28), lightP = shadeColor(P, 24), skinDark = shadeColor(skin.skinTone, -18);
  ctx.save();
  ctx.translate(cx, feetY);
  ctx.scale(H, H);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Ground shadow
  ctx.fillStyle = 'rgba(5,14,35,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 0.012, 0.24, 0.042, 0, 0, Math.PI * 2); ctx.fill();

  // Back hair
  if (skin.hairStyle === 'long') {
    ctx.beginPath();
    ctx.moveTo(-0.085, -0.90);
    ctx.quadraticCurveTo(-0.16, -0.80, -0.14, -0.63);
    ctx.quadraticCurveTo(-0.09, -0.60, -0.065, -0.70);
    ctx.lineTo(0.065, -0.70);
    ctx.quadraticCurveTo(0.09, -0.60, 0.14, -0.63);
    ctx.quadraticCurveTo(0.16, -0.80, 0.085, -0.90);
    ctx.closePath();
    ctx.fillStyle = skin.hair; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.007; ctx.stroke();
  } else if (skin.hairStyle === 'bun') {
    ellipse(ctx, 0, -0.935, 0.052, 0.05, skin.hair, INK, 0.007);
  }

  // Cape
  if (skin.cape) {
    ctx.beginPath();
    ctx.moveTo(-0.135, -0.715);
    ctx.quadraticCurveTo(-0.23, -0.52, -0.225, -0.24);
    ctx.quadraticCurveTo(-0.11, -0.18, 0, -0.225);
    ctx.quadraticCurveTo(0.11, -0.18, 0.225, -0.24);
    ctx.quadraticCurveTo(0.23, -0.52, 0.135, -0.715);
    ctx.closePath();
    ctx.fillStyle = shadeColor(S, -18); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.008; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.19, -0.29); ctx.quadraticCurveTo(0, -0.235, 0.19, -0.29);
    ctx.strokeStyle = A; ctx.lineWidth = 0.016; ctx.stroke();
  }

  // Legs and boots
  for (const side of [-1, 1]) {
    const lx = side * 0.068;
    rr(ctx, lx - 0.054, -0.415, 0.108, 0.32, 0.04, shadeColor(S, -10), INK, 0.008);
    if (skin.style === 'armor' || skin.style === 'dragon' || skin.style === 'racer') {
      rr(ctx, lx - 0.05, -0.255, 0.10, 0.075, 0.028, skin.style === 'racer' ? A : lightP, INK, 0.006);
      ctx.fillStyle = A; ctx.fillRect(lx - 0.04, -0.235, 0.08, 0.012);
    } else {
      ctx.fillStyle = shadeColor(P, -8); ctx.fillRect(lx - 0.05, -0.405, 0.1, 0.035);
    }
    rr(ctx, lx - 0.062, -0.135, 0.124, 0.125, 0.045, shadeColor(darkS, -12), INK, 0.008);
    rr(ctx, lx - 0.06, -0.135, 0.12, 0.035, 0.02, side === -1 ? A : shadeColor(A, -8), INK, 0.005);
  }

  // Torso
  ctx.beginPath();
  ctx.moveTo(-0.165, -0.70);
  ctx.quadraticCurveTo(-0.12, -0.742, 0, -0.74);
  ctx.quadraticCurveTo(0.12, -0.742, 0.165, -0.70);
  ctx.lineTo(0.138, -0.405);
  ctx.quadraticCurveTo(0, -0.385, -0.138, -0.405);
  ctx.closePath();
  const torsoGrad = ctx.createLinearGradient(-0.16, -0.74, 0.16, -0.4);
  torsoGrad.addColorStop(0, lightP);
  torsoGrad.addColorStop(0.55, P);
  torsoGrad.addColorStop(1, shadeColor(P, -16));
  ctx.fillStyle = torsoGrad; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 0.009; ctx.stroke();

  // Outfit details
  drawOutfitDetails(ctx, skin, { P, S, A, darkS, lightP, skinDark });

  // Arms
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 0.148, -0.675);
    ctx.quadraticCurveTo(side * 0.215, -0.60, side * 0.205, -0.49);
    ctx.lineTo(side * 0.19, -0.425);
    ctx.strokeStyle = INK; ctx.lineWidth = 0.09; ctx.stroke();
    ctx.strokeStyle = P; ctx.lineWidth = 0.072; ctx.stroke();
    // Cuff
    ctx.beginPath();
    ctx.moveTo(side * 0.2, -0.475); ctx.lineTo(side * 0.191, -0.432);
    ctx.strokeStyle = A; ctx.lineWidth = 0.076; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.012; ctx.stroke();
    // Hand
    ellipse(ctx, side * 0.188, -0.397, 0.038, 0.042, skin.skinTone, INK, 0.008);
    if (skin.style === 'armor' || skin.style === 'dragon') {
      rr(ctx, side * 0.186 - 0.036, -0.432, 0.072, 0.035, 0.014, A, INK, 0.006);
    }
  }

  // Shoulder pads
  if (['armor', 'frost', 'dragon', 'captain', 'galaxy'].includes(skin.style)) {
    for (const side of [-1, 1]) {
      ellipse(ctx, side * 0.168, -0.69, 0.078, 0.058, skin.style === 'frost' ? lightP : skin.style === 'captain' ? S : P, INK, 0.009);
      ctx.beginPath();
      ctx.ellipse(side * 0.168, -0.697, 0.058, 0.036, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = A; ctx.lineWidth = 0.014; ctx.stroke();
    }
  }
  if (skin.style === 'dragon') {
    for (const side of [-1, 1]) {
      poly(ctx, [[side * 0.16, -0.73], [side * 0.225, -0.81], [side * 0.225, -0.715]], A, INK, 0.007);
    }
  }

  // Hood behind neck for hoodie
  if (skin.style === 'hoodie') {
    ellipse(ctx, 0, -0.722, 0.125, 0.075, shadeColor(S, -12), INK, 0.008);
    ellipse(ctx, 0, -0.73, 0.085, 0.045, shadeColor(P, -25), INK, 0.005);
  }

  // Neck
  rr(ctx, -0.036, -0.75, 0.072, 0.065, 0.022, skinDark, INK, 0.007);

  // Ears + head
  ellipse(ctx, -0.094, -0.808, 0.022, 0.03, skin.skinTone, INK, 0.007);
  ellipse(ctx, 0.094, -0.808, 0.022, 0.03, skin.skinTone, INK, 0.007);
  ellipse(ctx, 0, -0.805, 0.093, 0.104, skin.skinTone, INK, 0.009);
  // Cheek shade
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath(); ctx.ellipse(-0.035, -0.845, 0.032, 0.022, -0.4, 0, Math.PI * 2); ctx.fill();
  ellipse(ctx, -0.058, -0.775, 0.018, 0.011, 'rgba(255,110,120,0.16)');
  ellipse(ctx, 0.058, -0.775, 0.018, 0.011, 'rgba(255,110,120,0.16)');

  // Hair front
  drawHairFront(ctx, skin);

  // Face
  for (const side of [-1, 1]) {
    const ex = side * 0.039, ey = -0.81;
    ellipse(ctx, ex, ey, 0.022, 0.027, '#ffffff', 'rgba(9,18,42,0.4)', 0.004);
    ellipse(ctx, ex + side * 0.003, ey + 0.002, 0.0125, 0.017, '#2b55d8');
    ellipse(ctx, ex + side * 0.003, ey + 0.004, 0.0065, 0.01, '#0a1330');
    ellipse(ctx, ex - 0.004, ey - 0.006, 0.004, 0.005, '#ffffff');
    ctx.beginPath();
    ctx.moveTo(ex - side * 0.022, ey - 0.041);
    ctx.quadraticCurveTo(ex, ey - 0.05, ex + side * 0.021, ey - 0.043);
    ctx.strokeStyle = skin.hair === '#dff6ff' || skin.hair === '#e0e7ff' ? '#6b7da8' : skin.hair;
    ctx.lineWidth = 0.009; ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, -0.808); ctx.lineTo(-0.007, -0.782); ctx.lineTo(0.006, -0.779);
  ctx.strokeStyle = shadeColor(skin.skinTone, -34); ctx.lineWidth = 0.007; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.026, -0.758); ctx.quadraticCurveTo(0, -0.742, 0.028, -0.759);
  ctx.strokeStyle = '#7c3c3a'; ctx.lineWidth = 0.009; ctx.stroke();
  if (opts.smile === false) {
    ctx.fillStyle = skinDark;
  }

  // Hats and head gear
  drawHat(ctx, skin, { P, S, A, darkS, lightP });

  ctx.restore();
}

function drawHairFront(ctx, skin) {
  const h = skin.hair;
  const style = skin.hairStyle;
  if (style === 'none') return;
  if (style === 'spiky') {
    poly(ctx, [
      [-0.101, -0.828], [-0.118, -0.915], [-0.066, -0.902], [-0.056, -0.985],
      [-0.005, -0.922], [0.036, -0.982], [0.058, -0.905], [0.108, -0.93],
      [0.099, -0.828], [0.066, -0.862], [0.03, -0.842], [-0.005, -0.875],
      [-0.045, -0.848], [-0.072, -0.868]
    ], h, INK, 0.007);
    return;
  }
  if (style === 'mohawk') {
    poly(ctx, [
      [-0.032, -0.862], [-0.05, -0.955], [-0.02, -0.938], [-0.012, -1.005],
      [0.014, -0.94], [0.045, -0.985], [0.036, -0.862]
    ], h, INK, 0.007);
    return;
  }
  // Short, bun, long: hair cap with a swept fringe
  ctx.beginPath();
  ctx.moveTo(-0.098, -0.828);
  ctx.quadraticCurveTo(-0.108, -0.935, 0, -0.932);
  ctx.quadraticCurveTo(0.108, -0.935, 0.098, -0.828);
  ctx.quadraticCurveTo(0.078, -0.862, 0.045, -0.87);
  ctx.quadraticCurveTo(0.015, -0.838, -0.022, -0.878);
  ctx.quadraticCurveTo(-0.06, -0.858, -0.098, -0.828);
  ctx.closePath();
  ctx.fillStyle = h; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.007; ctx.stroke();
  if (style === 'long') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 0.088, -0.865);
      ctx.quadraticCurveTo(side * 0.135, -0.77, side * 0.112, -0.655);
      ctx.quadraticCurveTo(side * 0.085, -0.70, side * 0.078, -0.83);
      ctx.closePath();
      ctx.fillStyle = h; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.007; ctx.stroke();
    }
  }
}

function drawOutfitDetails(ctx, skin, C) {
  const { P, S, A, darkS, lightP } = C;
  const style = skin.style;
  // Chest emblem helpers
  const centerLine = () => {
    ctx.beginPath(); ctx.moveTo(0, -0.725); ctx.lineTo(0, -0.41);
    ctx.strokeStyle = shadeColor(P, -25); ctx.lineWidth = 0.012; ctx.stroke();
  };
  if (style === 'hero') {
    // Open jacket lapels
    poly(ctx, [[-0.082, -0.722], [-0.028, -0.70], [-0.058, -0.52], [-0.108, -0.66]], S, INK, 0.006);
    poly(ctx, [[0.082, -0.722], [0.028, -0.70], [0.058, -0.52], [0.108, -0.66]], S, INK, 0.006);
    rr(ctx, -0.14, -0.462, 0.28, 0.052, 0.012, S, INK, 0.006);
    rr(ctx, -0.034, -0.475, 0.068, 0.078, 0.014, A, INK, 0.006);
    // Lightning emblem
    poly(ctx, [[0.012, -0.66], [-0.038, -0.585], [-0.006, -0.585], [-0.025, -0.518], [0.036, -0.61], [0.003, -0.61]], A, INK, 0.005);
  } else if (style === 'hoodie') {
    ctx.beginPath(); ctx.moveTo(0, -0.705); ctx.lineTo(0, -0.40);
    ctx.strokeStyle = shadeColor(P, -24); ctx.lineWidth = 0.01; ctx.stroke();
    // Kangaroo pocket
    ctx.beginPath();
    ctx.moveTo(-0.095, -0.49); ctx.lineTo(-0.07, -0.43); ctx.lineTo(0.07, -0.43); ctx.lineTo(0.095, -0.49);
    ctx.strokeStyle = shadeColor(P, -30); ctx.lineWidth = 0.01; ctx.stroke();
    // Strings
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 0.034, -0.71); ctx.lineTo(side * 0.042, -0.62);
      ctx.strokeStyle = A; ctx.lineWidth = 0.013; ctx.stroke();
      ellipse(ctx, side * 0.042, -0.612, 0.012, 0.012, A, INK, 0.004);
    }
    // Belly patch
    rr(ctx, -0.062, -0.595, 0.124, 0.085, 0.02, lightP, INK, 0.006);
    ellipse(ctx, -0.026, -0.556, 0.012, 0.016, shadeColor(P, -26));
    ellipse(ctx, 0.026, -0.556, 0.012, 0.016, shadeColor(P, -26));
    ellipse(ctx, 0, -0.54, 0.014, 0.011, A);
  } else if (style === 'frost') {
    centerLine();
    // Ice crystal plates
    poly(ctx, [[-0.11, -0.70], [-0.03, -0.66], [-0.06, -0.56], [-0.125, -0.64]], A, INK, 0.006);
    poly(ctx, [[0.11, -0.70], [0.03, -0.66], [0.06, -0.56], [0.125, -0.64]], A, INK, 0.006);
    rr(ctx, -0.14, -0.49, 0.28, 0.045, 0.012, S, INK, 0.006);
    // Snowflake emblem
    ctx.save(); ctx.translate(0, -0.605); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.012;
    for (let i = 0; i < 3; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(-0.05, 0); ctx.lineTo(0.05, 0); ctx.stroke();
    }
    ctx.restore();
    ellipse(ctx, 0, -0.605, 0.016, 0.016, A);
  } else if (style === 'worker') {
    centerLine();
    // Safety vest stripes
    ctx.fillStyle = A;
    ctx.fillRect(-0.15, -0.605, 0.3, 0.03);
    ctx.fillRect(-0.145, -0.53, 0.29, 0.025);
    ctx.save();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.011;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 0.07, -0.715); ctx.lineTo(side * 0.042, -0.52); ctx.stroke();
    }
    ctx.restore();
    poly(ctx, [[-0.035, -0.69], [0.035, -0.69], [0.045, -0.64], [-0.045, -0.64]], S, INK, 0.006);
    rr(ctx, -0.052, -0.675, 0.104, 0.032, 0.01, A, INK, 0.005);
  } else if (style === 'reporter') {
    // Shirt and tie
    poly(ctx, [[-0.07, -0.728], [0.07, -0.728], [0.035, -0.56], [0, -0.52], [-0.035, -0.56]], '#f7fbff', INK, 0.006);
    poly(ctx, [[-0.018, -0.70], [0.018, -0.70], [0.026, -0.60], [0, -0.555], [-0.026, -0.60]], S, INK, 0.005);
    poly(ctx, [[-0.018, -0.70], [0.018, -0.70], [0.012, -0.66], [-0.012, -0.66]], A, INK, 0.004);
    // Jacket edges
    ctx.strokeStyle = S; ctx.lineWidth = 0.014;
    ctx.beginPath(); ctx.moveTo(-0.07, -0.728); ctx.lineTo(-0.035, -0.56); ctx.lineTo(-0.065, -0.41); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.07, -0.728); ctx.lineTo(0.035, -0.56); ctx.lineTo(0.065, -0.41); ctx.stroke();
    // Lanyard + press badge
    ctx.beginPath(); ctx.moveTo(-0.062, -0.70); ctx.quadraticCurveTo(0, -0.60, 0.062, -0.70);
    ctx.strokeStyle = A; ctx.lineWidth = 0.012; ctx.stroke();
    rr(ctx, 0.052, -0.6, 0.058, 0.075, 0.012, '#ffd23f', INK, 0.005);
    ctx.fillStyle = '#13224a'; ctx.fillRect(0.064, -0.584, 0.034, 0.016);
    ctx.fillStyle = '#f2f6ff'; ctx.fillRect(0.063, -0.562, 0.036, 0.024);
  } else if (style === 'captain') {
    // Long coat opening with gold trim
    poly(ctx, [[0, -0.72], [0.07, -0.62], [0.085, -0.40], [0.02, -0.40]], shadeColor(S, 10), INK, 0.006);
    poly(ctx, [[0, -0.72], [-0.07, -0.62], [-0.085, -0.40], [-0.02, -0.40]], S, INK, 0.006);
    ctx.strokeStyle = A; ctx.lineWidth = 0.012;
    ctx.beginPath(); ctx.moveTo(-0.07, -0.63); ctx.lineTo(-0.09, -0.40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.07, -0.63); ctx.lineTo(0.09, -0.40); ctx.stroke();
    for (const [bx, by] of [[-0.075, -0.59], [-0.082, -0.52], [0.075, -0.59], [0.082, -0.52]]) {
      ellipse(ctx, bx, by, 0.012, 0.012, A, INK, 0.004);
    }
    rr(ctx, -0.14, -0.465, 0.28, 0.045, 0.012, S, INK, 0.006);
    rr(ctx, -0.034, -0.475, 0.068, 0.062, 0.012, A, INK, 0.005);
    ellipse(ctx, 0, -0.444, 0.014, 0.014, S);
  } else if (style === 'racer') {
    centerLine();
    ctx.fillStyle = A;
    ctx.fillRect(-0.14, -0.62, 0.28, 0.034);
    poly(ctx, [[-0.07, -0.72], [0.07, -0.72], [0.04, -0.5], [-0.04, -0.5]], S, INK, 0.006);
    rr(ctx, -0.055, -0.675, 0.11, 0.06, 0.012, A, INK, 0.005);
    ctx.fillStyle = S; ctx.font = '900 0.07px Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('07', 0, -0.628);
    rr(ctx, -0.14, -0.47, 0.28, 0.052, 0.012, S, INK, 0.006);
    rr(ctx, -0.03, -0.48, 0.06, 0.07, 0.012, A, INK, 0.005);
  } else if (style === 'tech') {
    centerLine();
    // Lab coat lapels
    poly(ctx, [[-0.075, -0.728], [-0.02, -0.70], [-0.055, -0.5], [-0.115, -0.64]], S, INK, 0.006);
    poly(ctx, [[0.075, -0.728], [0.02, -0.70], [0.055, -0.5], [0.115, -0.64]], S, INK, 0.006);
    rr(ctx, -0.14, -0.465, 0.28, 0.05, 0.012, S, INK, 0.006);
    // Glowing core
    ellipse(ctx, 0, -0.61, 0.042, 0.042, '#102444', A, 0.012);
    ellipse(ctx, 0, -0.61, 0.022, 0.022, '#e9fdff');
    ctx.strokeStyle = A; ctx.lineWidth = 0.011;
    ctx.beginPath(); ctx.moveTo(-0.14, -0.55); ctx.lineTo(-0.07, -0.55); ctx.lineTo(-0.045, -0.57); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.14, -0.55); ctx.lineTo(0.07, -0.55); ctx.lineTo(0.045, -0.57); ctx.stroke();
    rr(ctx, 0.055, -0.68, 0.052, 0.05, 0.01, '#f5fbff', INK, 0.005);
    ellipse(ctx, 0.081, -0.655, 0.013, 0.013, A);
  } else if (style === 'armor') {
    centerLine();
    // Chest plate segments
    poly(ctx, [[-0.12, -0.70], [0, -0.64], [0.12, -0.70], [0.1, -0.56], [0, -0.52], [-0.1, -0.56]], lightP, INK, 0.007);
    ctx.strokeStyle = A; ctx.lineWidth = 0.014;
    ctx.beginPath(); ctx.moveTo(-0.095, -0.575); ctx.lineTo(0, -0.53); ctx.lineTo(0.095, -0.575); ctx.stroke();
    rr(ctx, -0.145, -0.475, 0.29, 0.062, 0.014, A, INK, 0.007);
    rr(ctx, -0.04, -0.485, 0.08, 0.082, 0.018, S, INK, 0.006);
    poly(ctx, [[0, -0.468], [-0.024, -0.435], [0, -0.41], [0.024, -0.435]], A, INK, 0.005);
    // Royal trim
    ctx.strokeStyle = A; ctx.lineWidth = 0.011;
    ctx.beginPath(); ctx.moveTo(-0.142, -0.62); ctx.lineTo(-0.128, -0.62); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.142, -0.62); ctx.lineTo(0.128, -0.62); ctx.stroke();
  } else if (style === 'dragon') {
    centerLine();
    // Scale plates
    for (let row = 0; row < 3; row++) {
      for (let col = -1; col <= 1; col++) {
        if (row === 1 && col === 0) continue;
        const sx = col * 0.062, sy = -0.665 + row * 0.055;
        ctx.beginPath();
        ctx.arc(sx, sy, 0.032, 0, Math.PI, false);
        ctx.strokeStyle = A; ctx.lineWidth = 0.012; ctx.stroke();
      }
    }
    // Glowing chest core
    ellipse(ctx, 0, -0.61, 0.045, 0.058, '#2a0f0a', A, 0.011);
    ellipse(ctx, 0, -0.61, 0.021, 0.034, '#fff0a8');
    // Scale belt
    rr(ctx, -0.145, -0.472, 0.29, 0.06, 0.016, S, INK, 0.007);
    for (let i = -2; i <= 2; i++) ellipse(ctx, i * 0.052, -0.442, 0.022, 0.022, A, INK, 0.004);
  } else if (style === 'galaxy') {
    // Cosmic gradient torso with stars
    const g = ctx.createLinearGradient(-0.14, -0.72, 0.15, -0.4);
    g.addColorStop(0, '#4b3fd0'); g.addColorStop(0.5, '#211b66'); g.addColorStop(1, '#0d1238');
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-0.158, -0.70); ctx.lineTo(0.158, -0.70); ctx.lineTo(0.132, -0.41); ctx.lineTo(-0.132, -0.41); ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.clip();
    for (const [sx, sy, r] of [[-0.09, -0.64, 0.012], [0.06, -0.68, 0.009], [0.095, -0.58, 0.013], [-0.04, -0.54, 0.008], [0.035, -0.5, 0.011], [-0.1, -0.47, 0.008], [0.0, -0.60, 0.006]]) {
      ellipse(ctx, sx, sy, r, r, A);
    }
    ctx.restore();
    ctx.strokeStyle = A; ctx.lineWidth = 0.015;
    ctx.beginPath(); ctx.moveTo(-0.118, -0.71); ctx.quadraticCurveTo(0, -0.66, 0.118, -0.71); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.132, -0.42); ctx.quadraticCurveTo(0, -0.45, 0.132, -0.42); ctx.stroke();
    // Planet emblem
    ellipse(ctx, 0, -0.59, 0.04, 0.04, '#66e8ff', INK, 0.006);
    ctx.save(); ctx.translate(0, -0.59); ctx.rotate(-0.45);
    ctx.beginPath(); ctx.ellipse(0, 0, 0.068, 0.02, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 0.012; ctx.stroke(); ctx.restore();
    rr(ctx, -0.14, -0.472, 0.28, 0.052, 0.014, '#1b1f56', INK, 0.006);
    ellipse(ctx, 0, -0.446, 0.022, 0.018, A, INK, 0.005);
  } else {
    centerLine();
  }
}

function drawHat(ctx, skin, C) {
  const { P, S, A, darkS } = C;
  const hat = skin.hat || 'none';
  if (hat === 'none') return;
  if (hat === 'beanie') {
    if (skin.ears) {
      for (const side of [-1, 1]) {
        ellipse(ctx, side * 0.108, -0.925, 0.056, 0.056, P, INK, 0.008);
        ellipse(ctx, side * 0.108, -0.925, 0.03, 0.03, A, null);
      }
    }
    ctx.beginPath();
    ctx.moveTo(-0.106, -0.86);
    ctx.quadraticCurveTo(-0.104, -0.962, 0, -0.962);
    ctx.quadraticCurveTo(0.104, -0.962, 0.106, -0.86);
    ctx.closePath();
    ctx.fillStyle = P; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.008; ctx.stroke();
    rr(ctx, -0.112, -0.888, 0.224, 0.052, 0.02, A, INK, 0.007);
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(i * 0.028, -0.884); ctx.lineTo(i * 0.028, -0.84);
      ctx.strokeStyle = 'rgba(9,18,42,0.18)'; ctx.lineWidth = 0.006; ctx.stroke();
    }
    ellipse(ctx, 0, -0.985, 0.036, 0.034, A, INK, 0.007);
    return;
  }
  if (hat === 'icecrown') {
    ctx.save();
    ctx.shadowColor = '#9beaff'; ctx.shadowBlur = 12;
    poly(ctx, [
      [-0.101, -0.875], [-0.118, -0.985], [-0.06, -0.925], [-0.034, -1.02], [0, -0.945],
      [0.036, -1.022], [0.064, -0.926], [0.118, -0.982], [0.101, -0.875]
    ], A, '#3da6e8', 0.009);
    ctx.restore();
    ctx.strokeStyle = '#3da6e8'; ctx.lineWidth = 0.009;
    ctx.beginPath(); ctx.moveTo(-0.101, -0.875); ctx.lineTo(0.101, -0.875); ctx.stroke();
    ellipse(ctx, 0, -0.935, 0.017, 0.026, '#ffffff', '#3da6e8', 0.006);
    ellipse(ctx, -0.07, -0.91, 0.012, 0.018, '#ffffff', '#3da6e8', 0.005);
    ellipse(ctx, 0.07, -0.91, 0.012, 0.018, '#ffffff', '#3da6e8', 0.005);
    return;
  }
  if (hat === 'hardhat') {
    ctx.beginPath();
    ctx.moveTo(-0.11, -0.862); ctx.quadraticCurveTo(-0.112, -0.972, 0, -0.975);
    ctx.quadraticCurveTo(0.112, -0.972, 0.11, -0.862); ctx.closePath();
    ctx.fillStyle = A; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.008; ctx.stroke();
    rr(ctx, -0.138, -0.876, 0.276, 0.03, 0.015, A, INK, 0.007);
    ctx.beginPath(); ctx.moveTo(0, -0.972); ctx.lineTo(0, -0.875);
    ctx.strokeStyle = shadeColor(A, -25); ctx.lineWidth = 0.013; ctx.stroke();
    ellipse(ctx, 0, -0.905, 0.026, 0.026, '#f6fbff', INK, 0.006);
    ellipse(ctx, 0, -0.905, 0.014, 0.014, '#ffe066');
    return;
  }
  if (hat === 'tricorn') {
    ctx.beginPath();
    ctx.moveTo(-0.185, -0.878);
    ctx.quadraticCurveTo(-0.08, -0.84, 0, -0.845);
    ctx.quadraticCurveTo(0.08, -0.84, 0.185, -0.878);
    ctx.quadraticCurveTo(0.16, -0.93, 0.07, -0.928);
    ctx.lineTo(0.04, -0.995); ctx.lineTo(0, -0.95); ctx.lineTo(-0.04, -0.995); ctx.lineTo(-0.07, -0.928);
    ctx.quadraticCurveTo(-0.16, -0.93, -0.185, -0.878);
    ctx.closePath();
    ctx.fillStyle = darkS; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.008; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.172, -0.884); ctx.quadraticCurveTo(0, -0.845, 0.172, -0.884);
    ctx.strokeStyle = A; ctx.lineWidth = 0.014; ctx.stroke();
    // Feather
    ctx.beginPath(); ctx.moveTo(0.06, -0.92); ctx.quadraticCurveTo(0.16, -1.03, 0.2, -0.93);
    ctx.quadraticCurveTo(0.14, -0.94, 0.075, -0.9);
    ctx.closePath(); ctx.fillStyle = A; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.006; ctx.stroke();
    ellipse(ctx, 0, -0.895, 0.026, 0.026, A, INK, 0.006);
    ellipse(ctx, 0, -0.895, 0.011, 0.011, P);
    return;
  }
  if (hat === 'helmet') {
    ctx.beginPath();
    ctx.moveTo(-0.112, -0.842);
    ctx.quadraticCurveTo(-0.12, -0.975, 0, -0.975);
    ctx.quadraticCurveTo(0.12, -0.975, 0.112, -0.842);
    ctx.lineTo(0.075, -0.842);
    ctx.quadraticCurveTo(0, -0.875, -0.075, -0.842);
    ctx.closePath();
    ctx.fillStyle = P; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.008; ctx.stroke();
    rr(ctx, -0.104, -0.882, 0.208, 0.038, 0.015, S, INK, 0.007);
    rr(ctx, -0.03, -0.965, 0.06, 0.08, 0.014, A, INK, 0.006);
    ctx.fillStyle = INK; ctx.fillRect(-0.098, -0.916, 0.05, 0.012);
    ctx.fillRect(0.048, -0.916, 0.05, 0.012);
    return;
  }
  if (hat === 'crown') {
    ctx.save();
    ctx.shadowColor = 'rgba(255,210,63,0.7)'; ctx.shadowBlur = 10;
    poly(ctx, [
      [-0.086, -0.87], [-0.098, -0.955], [-0.048, -0.92], [0, -0.995],
      [0.048, -0.92], [0.098, -0.955], [0.086, -0.87]
    ], A, INK, 0.008);
    ctx.restore();
    ctx.fillStyle = A; ctx.fillRect(-0.086, -0.875, 0.172, 0.018);
    ellipse(ctx, 0, -0.902, 0.016, 0.02, P, INK, 0.005);
    ellipse(ctx, -0.055, -0.895, 0.011, 0.014, S, INK, 0.004);
    ellipse(ctx, 0.055, -0.895, 0.011, 0.014, S, INK, 0.004);
    ellipse(ctx, -0.098, -0.958, 0.014, 0.014, A, INK, 0.005);
    ellipse(ctx, 0, -0.998, 0.016, 0.016, A, INK, 0.005);
    ellipse(ctx, 0.098, -0.958, 0.014, 0.014, A, INK, 0.005);
    return;
  }
  if (hat === 'halo') {
    ctx.save();
    ctx.shadowColor = A; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.ellipse(0, -0.992, 0.088, 0.026, 0, 0, Math.PI * 2);
    ctx.strokeStyle = A; ctx.lineWidth = 0.024; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -0.992, 0.088, 0.026, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.007; ctx.stroke();
    ctx.restore();
    return;
  }
  if (hat === 'horns') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 0.082, -0.875);
      ctx.quadraticCurveTo(side * 0.185, -0.91, side * 0.135, -1.01);
      ctx.quadraticCurveTo(side * 0.11, -0.94, side * 0.06, -0.915);
      ctx.closePath();
      ctx.fillStyle = A; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.008; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * 0.1, -0.916); ctx.quadraticCurveTo(side * 0.14, -0.945, side * 0.13, -0.982);
      ctx.strokeStyle = shadeColor(A, -30); ctx.lineWidth = 0.008; ctx.stroke();
    }
    return;
  }
  if (hat === 'visor') {
    ctx.save();
    ctx.shadowColor = A; ctx.shadowBlur = 12;
    rr(ctx, -0.082, -0.842, 0.164, 0.052, 0.022, 'rgba(9,22,52,0.72)', A, 0.012);
    ctx.restore();
    rr(ctx, -0.062, -0.835, 0.052, 0.022, 0.01, A, null);
    rr(ctx, -0.066, -0.83, 0.022, 0.008, 0.004, '#ffffff', null);
    ctx.beginPath(); ctx.moveTo(-0.082, -0.818); ctx.lineTo(-0.1, -0.808);
    ctx.moveTo(0.082, -0.818); ctx.lineTo(0.1, -0.808);
    ctx.strokeStyle = A; ctx.lineWidth = 0.012; ctx.stroke();
    return;
  }
  if (hat === 'cap') {
    ctx.beginPath();
    ctx.moveTo(-0.102, -0.86); ctx.quadraticCurveTo(-0.1, -0.955, 0, -0.955);
    ctx.quadraticCurveTo(0.1, -0.955, 0.102, -0.86); ctx.closePath();
    ctx.fillStyle = P; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.008; ctx.stroke();
    rr(ctx, -0.1, -0.866, 0.2, 0.032, 0.014, A, INK, 0.006);
    ctx.beginPath(); ctx.ellipse(0.1, -0.858, 0.07, 0.022, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = S; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.007; ctx.stroke();
    ellipse(ctx, 0, -0.94, 0.02, 0.02, A, INK, 0.005);
  }
}

function starPath(ctx, cx, cy, R, r, points = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? R : r;
    const a = rot + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// ============================================================
// PICKAXES: vertical handle, head at the top. Tip near y = -1.
// ============================================================
export function drawPickaxe(ctx, item, cx, cy, scale, angle = 0, opts = {}) {
  const P = item.primary, S = item.secondary, A = item.accent, G = item.glow;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (G && !opts.noGlow) { ctx.shadowColor = G; ctx.shadowBlur = opts.glowBlur ?? 18; }

  // Handle
  rr(ctx, -0.058, -0.42, 0.116, 0.97, 0.055, P, INK, 0.03);
  rr(ctx, -0.036, -0.39, 0.022, 0.84, 0.011, 'rgba(255,255,255,0.22)');
  if (item.shape === 'candy') {
    ctx.save();
    ctx.beginPath(); roundRectPath(ctx, -0.058, -0.42, 0.116, 0.97, 0.055); ctx.clip();
    for (let i = 0; i < 10; i++) {
      ctx.beginPath(); ctx.moveTo(-0.07, -0.4 + i * 0.11); ctx.lineTo(0.07, -0.46 + i * 0.11);
      ctx.strokeStyle = S; ctx.lineWidth = 0.05; ctx.stroke();
    }
    ctx.restore();
  } else {
    for (let i = 0; i < 5; i++) {
      rr(ctx, -0.064, 0.23 + i * 0.04, 0.128, 0.022, 0.01, i % 2 ? S : shadeColor(S, -28), INK, 0.012);
    }
  }
  ellipse(ctx, 0, 0.575, 0.078, 0.062, A, INK, 0.028);

  switch (item.shape) {
    case 'pick': {
      ctx.beginPath();
      ctx.moveTo(-0.62, -0.36); ctx.quadraticCurveTo(-0.34, -0.72, 0, -0.56);
      ctx.quadraticCurveTo(0.34, -0.72, 0.62, -0.36);
      ctx.quadraticCurveTo(0.32, -0.54, 0, -0.44);
      ctx.quadraticCurveTo(-0.32, -0.54, -0.62, -0.36); ctx.closePath();
      ctx.fillStyle = S; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.03; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.48, -0.45); ctx.quadraticCurveTo(-0.22, -0.6, 0, -0.5);
      ctx.quadraticCurveTo(0.22, -0.6, 0.48, -0.45); ctx.strokeStyle = A; ctx.lineWidth = 0.035; ctx.stroke();
      rr(ctx, -0.095, -0.58, 0.19, 0.2, 0.045, shadeColor(S, -18), INK, 0.028);
      ellipse(ctx, 0, -0.58, 0.045, 0.045, A, INK, 0.02);
      break;
    }
    case 'ice': {
      poly(ctx, [[0, -0.58], [-0.22, -0.68], [-0.7, -0.38], [-0.36, -0.42], [-0.2, -0.27], [-0.03, -0.42]], S, INK, 0.03);
      poly(ctx, [[0, -0.58], [0.22, -0.68], [0.7, -0.38], [0.36, -0.42], [0.2, -0.27], [0.03, -0.42]], A, INK, 0.03);
      poly(ctx, [[-0.34, -0.66], [-0.56, -0.78], [-0.44, -0.52]], S, INK, 0.025);
      poly(ctx, [[0.34, -0.66], [0.56, -0.78], [0.44, -0.52]], A, INK, 0.025);
      poly(ctx, [[-0.05, -0.6], [-0.28, -0.56], [-0.1, -0.44]], P, null);
      poly(ctx, [[0.05, -0.6], [0.28, -0.56], [0.1, -0.44]], P, null);
      rr(ctx, -0.09, -0.6, 0.18, 0.2, 0.045, P, INK, 0.028);
      ellipse(ctx, 0, -0.56, 0.042, 0.042, '#ffffff', null);
      break;
    }
    case 'axe':
    case 'coral': {
      ctx.beginPath();
      ctx.moveTo(0.02, -0.58); ctx.quadraticCurveTo(0.42, -0.82, 0.72, -0.56);
      ctx.quadraticCurveTo(0.6, -0.48, 0.7, -0.2); ctx.quadraticCurveTo(0.36, -0.34, 0.02, -0.35);
      ctx.closePath(); ctx.fillStyle = S; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.03; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.6, -0.5); ctx.quadraticCurveTo(0.5, -0.4, 0.58, -0.27);
      ctx.strokeStyle = A; ctx.lineWidth = 0.04; ctx.stroke();
      poly(ctx, [[-0.02, -0.56], [-0.28, -0.64], [-0.14, -0.4], [-0.02, -0.4]], S, INK, 0.028);
      if (item.shape === 'coral') {
        ctx.beginPath(); ctx.moveTo(0.25, -0.65); ctx.quadraticCurveTo(0.25, -0.82, 0.42, -0.86);
        ctx.strokeStyle = P; ctx.lineWidth = 0.075; ctx.stroke();
        ellipse(ctx, 0.42, -0.86, 0.05, 0.05, A, INK, 0.02);
        ellipse(ctx, 0.12, -0.73, 0.04, 0.04, A, INK, 0.02);
      }
      rr(ctx, -0.095, -0.6, 0.19, 0.24, 0.045, shadeColor(S, -16), INK, 0.028);
      ellipse(ctx, 0, -0.58, 0.045, 0.045, A, INK, 0.02);
      break;
    }
    case 'candy': {
      ctx.beginPath();
      ctx.moveTo(0, -0.36); ctx.lineTo(0, -0.56); ctx.quadraticCurveTo(0, -0.86, 0.26, -0.86);
      ctx.quadraticCurveTo(0.5, -0.86, 0.5, -0.58); ctx.quadraticCurveTo(0.5, -0.4, 0.36, -0.34);
      ctx.strokeStyle = INK; ctx.lineWidth = 0.2; ctx.stroke();
      ctx.strokeStyle = P; ctx.lineWidth = 0.155; ctx.stroke();
      ctx.save(); ctx.setLineDash([0.085, 0.095]);
      ctx.strokeStyle = S; ctx.lineWidth = 0.155; ctx.stroke(); ctx.restore();
      ctx.beginPath(); ctx.moveTo(-0.02, -0.62); ctx.lineTo(-0.02, -0.64);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.035; ctx.stroke();
      rr(ctx, -0.085, -0.62, 0.17, 0.2, 0.04, A, INK, 0.028);
      break;
    }
    case 'hammer': {
      rr(ctx, -0.36, -0.72, 0.72, 0.27, 0.055, S, INK, 0.03);
      rr(ctx, -0.4, -0.7, 0.12, 0.23, 0.04, A, INK, 0.028);
      rr(ctx, 0.28, -0.7, 0.12, 0.23, 0.04, A, INK, 0.028);
      rr(ctx, -0.1, -0.74, 0.2, 0.31, 0.05, P, INK, 0.028);
      ellipse(ctx, 0, -0.585, 0.048, 0.048, A, INK, 0.02);
      break;
    }
    case 'fork': {
      rr(ctx, -0.28, -0.54, 0.56, 0.1, 0.04, S, INK, 0.028);
      for (const fx of [-0.24, 0, 0.24]) {
        rr(ctx, fx - 0.045, -0.95, 0.09, 0.46, 0.045, fx === 0 ? A : P, INK, 0.028);
        rr(ctx, fx - 0.02, -0.9, 0.04, 0.28, 0.02, 'rgba(255,255,255,0.4)');
      }
      rr(ctx, -0.085, -0.54, 0.17, 0.12, 0.035, P, INK, 0.028);
      ellipse(ctx, 0, -0.46, 0.045, 0.045, A, INK, 0.02);
      break;
    }
    case 'blade': {
      poly(ctx, [[0.02, -0.52], [0.42, -0.74], [0.88, -0.52], [0.98, -0.18], [0.56, -0.42], [0.02, -0.4]], S, INK, 0.03);
      ctx.beginPath(); ctx.moveTo(0.14, -0.45); ctx.quadraticCurveTo(0.6, -0.56, 0.86, -0.42);
      ctx.strokeStyle = A; ctx.lineWidth = 0.05; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.34, -0.58); ctx.lineTo(0.5, -0.5); ctx.strokeStyle = P; ctx.lineWidth = 0.045; ctx.stroke();
      rr(ctx, -0.18, -0.57, 0.3, 0.17, 0.045, P, INK, 0.028);
      ellipse(ctx, 0, -0.48, 0.046, 0.046, A, INK, 0.02);
      break;
    }
    case 'star': {
      starPath(ctx, 0.26, -0.56, 0.38, 0.17); ctx.fillStyle = P; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.03; ctx.stroke();
      starPath(ctx, 0.26, -0.56, 0.2, 0.09); ctx.fillStyle = S; ctx.fill();
      ellipse(ctx, 0.26, -0.56, 0.06, 0.06, A, INK, 0.02);
      rr(ctx, -0.09, -0.6, 0.18, 0.2, 0.045, shadeColor(P, -15), INK, 0.028);
      break;
    }
    case 'crown': {
      poly(ctx, [[-0.24, -0.46], [-0.3, -0.74], [-0.13, -0.6], [0, -0.84], [0.13, -0.6], [0.3, -0.74], [0.24, -0.46]], S, INK, 0.03);
      rr(ctx, -0.24, -0.5, 0.48, 0.11, 0.035, P, INK, 0.028);
      ellipse(ctx, -0.3, -0.75, 0.045, 0.045, A, INK, 0.02);
      ellipse(ctx, 0, -0.85, 0.05, 0.05, A, INK, 0.02);
      ellipse(ctx, 0.3, -0.75, 0.045, 0.045, A, INK, 0.02);
      ellipse(ctx, -0.12, -0.445, 0.04, 0.04, A, INK, 0.018);
      ellipse(ctx, 0.12, -0.445, 0.04, 0.04, A, INK, 0.018);
      ellipse(ctx, 0, -0.445, 0.045, 0.045, S, INK, 0.018);
      break;
    }
    case 'scythe': {
      ctx.beginPath();
      ctx.moveTo(0.02, -0.46); ctx.quadraticCurveTo(0.46, -0.86, 0.92, -0.52);
      ctx.quadraticCurveTo(0.6, -0.64, 0.14, -0.32); ctx.closePath();
      ctx.fillStyle = P; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.03; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.26, -0.62); ctx.quadraticCurveTo(0.58, -0.68, 0.82, -0.55);
      ctx.strokeStyle = A; ctx.lineWidth = 0.045; ctx.stroke();
      poly(ctx, [[-0.02, -0.56], [-0.3, -0.68], [-0.16, -0.4], [-0.02, -0.42]], S, INK, 0.028);
      rr(ctx, -0.1, -0.62, 0.2, 0.22, 0.05, S, INK, 0.028);
      starPath(ctx, 0, -0.51, 0.065, 0.028, 4, 0); ctx.fillStyle = A; ctx.fill();
      break;
    }
    case 'orb': {
      ellipse(ctx, 0, -0.65, 0.28, 0.28, S, INK, 0.032);
      const og = ctx.createRadialGradient(-0.08, -0.74, 0.02, 0, -0.65, 0.27);
      og.addColorStop(0, '#ffffff'); og.addColorStop(0.3, P); og.addColorStop(1, S);
      ellipse(ctx, 0, -0.65, 0.23, 0.23, og, null);
      for (const [sx, sy, r] of [[-0.1, -0.68, 0.022], [0.06, -0.75, 0.016], [0.11, -0.6, 0.026], [-0.02, -0.56, 0.014], [0.0, -0.66, 0.01]]) ellipse(ctx, sx, sy, r, r, A);
      ctx.save(); ctx.translate(0, -0.65); ctx.rotate(-0.5);
      ctx.beginPath(); ctx.ellipse(0, 0, 0.36, 0.1, 0, 0, Math.PI * 2);
      ctx.strokeStyle = A; ctx.lineWidth = 0.045; ctx.stroke(); ctx.restore();
      rr(ctx, -0.11, -0.42, 0.22, 0.16, 0.05, P, INK, 0.028);
      ellipse(ctx, 0, -0.39, 0.055, 0.04, A, INK, 0.02);
      break;
    }
    default: {
      rr(ctx, -0.36, -0.66, 0.72, 0.2, 0.05, S, INK, 0.03);
    }
  }
  ctx.restore();
}

// ============================================================
// GLIDERS: canopy around y = -0.25, control bar near y = 0.66.
// ============================================================
export function drawGlider(ctx, item, cx, cy, scale, opts = {}) {
  const P = item.primary, S = item.secondary, A = item.accent, G = item.glow, shape = item.shape;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(opts.rotation || 0);
  if (opts.opacity !== undefined) ctx.globalAlpha = opts.opacity;
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (G && opts.glow !== false) { ctx.shadowColor = G; ctx.shadowBlur = opts.glowBlur ?? 16; }

  const bar = () => {
    rr(ctx, -0.19, 0.62, 0.38, 0.075, 0.037, A, INK, 0.03);
    ellipse(ctx, -0.17, 0.657, 0.05, 0.05, shadeColor(A, -20), INK, 0.025);
    ellipse(ctx, 0.17, 0.657, 0.05, 0.05, shadeColor(A, -20), INK, 0.025);
  };
  const ropes = (lx, ly, rx, ry) => {
    ctx.save(); ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(lx, ly); ctx.lineTo(-0.13, 0.65);
    ctx.moveTo(rx, ry); ctx.lineTo(0.13, 0.65);
    ctx.strokeStyle = 'rgba(12,24,52,0.8)'; ctx.lineWidth = 0.03; ctx.stroke();
    ctx.restore();
    bar();
  };

  if (shape === 'umbrella') {
    ropes(-0.7, -0.08, 0.7, -0.08);
    ctx.beginPath();
    ctx.moveTo(-1.02, -0.08); ctx.quadraticCurveTo(-1.0, -0.88, 0, -0.86);
    ctx.quadraticCurveTo(1.0, -0.88, 1.02, -0.08);
    ctx.quadraticCurveTo(0.85, 0.04, 0.68, -0.08); ctx.quadraticCurveTo(0.5, 0.04, 0.34, -0.08);
    ctx.quadraticCurveTo(0.17, 0.04, 0, -0.08); ctx.quadraticCurveTo(-0.17, 0.04, -0.34, -0.08);
    ctx.quadraticCurveTo(-0.5, 0.04, -0.68, -0.08); ctx.quadraticCurveTo(-0.85, 0.04, -1.02, -0.08);
    ctx.closePath(); ctx.fillStyle = P; ctx.fill();
    ctx.save(); ctx.clip();
    poly(ctx, [[0, -0.9], [-0.68, -0.1], [-0.34, -0.1]], S, null);
    poly(ctx, [[0, -0.9], [0.68, -0.1], [0.34, -0.1]], S, null);
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(-1.02, -0.08); ctx.quadraticCurveTo(-1.0, -0.88, 0, -0.86); ctx.quadraticCurveTo(1.0, -0.88, 1.02, -0.08); ctx.stroke();
    poly(ctx, [[0, -0.62], [-0.12, -0.44], [0, -0.27], [0.12, -0.44]], A, INK, 0.028);
    ellipse(ctx, 0, -0.89, 0.075, 0.05, A, INK, 0.028);
    return ctx.restore();
  }
  if (shape === 'kite' || shape === 'coralkite') {
    ropes(-0.64, -0.1, 0.64, -0.1);
    if (shape === 'coralkite') {
      ctx.beginPath(); ctx.moveTo(0, 0.22); ctx.quadraticCurveTo(-0.22, 0.48, -0.08, 0.72);
      ctx.strokeStyle = A; ctx.lineWidth = 0.06; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0.22); ctx.quadraticCurveTo(0.24, 0.46, 0.12, 0.7);
      ctx.strokeStyle = P; ctx.lineWidth = 0.06; ctx.stroke();
    }
    poly(ctx, [[0, -0.9], [-0.76, -0.1], [0, -0.06]], S, null);
    poly(ctx, [[0, -0.9], [0.76, -0.1], [0, -0.06]], P, null);
    poly(ctx, [[0, 0.28], [-0.76, -0.1], [0, -0.06]], P, null);
    poly(ctx, [[0, 0.28], [0.76, -0.1], [0, -0.06]], S, null);
    poly(ctx, [[0, -0.9], [0.76, -0.1], [0, 0.28], [-0.76, -0.1]], null, INK, 0.04);
    ctx.beginPath(); ctx.moveTo(0, -0.86); ctx.lineTo(0, 0.24); ctx.moveTo(-0.72, -0.1); ctx.lineTo(0.72, -0.1);
    ctx.strokeStyle = A; ctx.lineWidth = 0.035; ctx.stroke();
    if (shape === 'coralkite') {
      for (const [px, py] of [[-0.78, -0.1], [0.78, -0.1], [0, -0.92], [0, 0.3]]) ellipse(ctx, px, py, 0.055, 0.055, A, INK, 0.025);
    } else {
      ellipse(ctx, 0, -0.1, 0.09, 0.09, A, INK, 0.028);
    }
    return ctx.restore();
  }
  const drawWings = (withCrown) => {
    ropes(-0.3, 0.0, 0.3, 0.0);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -0.16);
      ctx.quadraticCurveTo(side * 0.45, -0.72, side * 1.08, -0.52);
      ctx.quadraticCurveTo(side * 1.0, -0.34, side * 0.86, -0.26);
      ctx.quadraticCurveTo(side * 0.8, -0.08, side * 0.64, -0.1);
      ctx.quadraticCurveTo(side * 0.55, 0.08, side * 0.38, -0.02);
      ctx.quadraticCurveTo(side * 0.24, 0.13, 0, 0.02);
      ctx.closePath();
      ctx.fillStyle = P; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * 0.1, -0.1); ctx.quadraticCurveTo(side * 0.45, -0.46, side * 0.86, -0.42);
      ctx.quadraticCurveTo(side * 0.54, -0.26, side * 0.3, -0.08); ctx.closePath();
      ctx.fillStyle = S; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(side * 0.3, -0.36); ctx.lineTo(side * 0.62, -0.32);
      ctx.moveTo(side * 0.22, -0.2); ctx.lineTo(side * 0.48, -0.16);
      ctx.strokeStyle = A; ctx.lineWidth = 0.032; ctx.stroke();
    }
    ellipse(ctx, 0, -0.08, 0.16, 0.24, withCrown ? S : A, INK, 0.035);
    ellipse(ctx, 0, -0.14, 0.075, 0.11, withCrown ? A : P, null);
    if (withCrown) {
      ctx.save(); ctx.shadowBlur = 0;
      poly(ctx, [[-0.22, -0.28], [-0.27, -0.58], [-0.1, -0.44], [0, -0.68], [0.1, -0.44], [0.27, -0.58], [0.22, -0.28]], P, INK, 0.032);
      ellipse(ctx, -0.11, -0.34, 0.035, 0.035, A, INK, 0.02);
      ellipse(ctx, 0.11, -0.34, 0.035, 0.035, A, INK, 0.02);
      ellipse(ctx, 0, -0.34, 0.04, 0.04, S, INK, 0.02);
      ctx.restore();
    }
  };
  if (shape === 'wing') { drawWings(false); return ctx.restore(); }
  if (shape === 'crownwing') { drawWings(true); return ctx.restore(); }
  if (shape === 'cloud') {
    ropes(-0.36, 0.08, 0.36, 0.08);
    ctx.save(); ctx.shadowBlur = 0;
    const puffs = [[-0.5, -0.28, 0.3], [-0.22, -0.5, 0.36], [0.2, -0.52, 0.38], [0.54, -0.3, 0.3], [0.26, -0.16, 0.34], [-0.24, -0.16, 0.34], [0, -0.34, 0.42]];
    for (const [x, y, r] of puffs) ellipse(ctx, x + 0.03, y + 0.07, r, r, shadeColor(P, -18));
    for (const [x, y, r] of puffs) ellipse(ctx, x, y, r, r, S, INK, 0.028);
    ellipse(ctx, -0.24, -0.3, 0.045, 0.06, '#2a2540');
    ellipse(ctx, 0.24, -0.3, 0.045, 0.06, '#2a2540');
    ellipse(ctx, -0.24, -0.31, 0.017, 0.024, '#ffffff');
    ellipse(ctx, 0.24, -0.31, 0.017, 0.024, '#ffffff');
    ellipse(ctx, -0.38, -0.18, 0.06, 0.035, A);
    ellipse(ctx, 0.38, -0.18, 0.06, 0.035, A);
    ctx.restore();
    return ctx.restore();
  }
  if (shape === 'board') {
    ctx.save(); ctx.shadowColor = G || P; ctx.shadowBlur = 22;
    ellipse(ctx, -0.48, 0.12, 0.26, 0.1, A, null);
    ellipse(ctx, 0.48, 0.12, 0.26, 0.1, A, null);
    ctx.restore();
    ctx.save(); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.moveTo(-0.38, -0.04); ctx.lineTo(-0.15, 0.65); ctx.moveTo(0.38, -0.04); ctx.lineTo(0.15, 0.65);
    ctx.strokeStyle = 'rgba(12,24,52,0.8)'; ctx.lineWidth = 0.03; ctx.stroke();
    bar();
    poly(ctx, [[-0.95, -0.16], [-1.16, -0.32], [-0.86, -0.38]], S, INK, 0.032);
    poly(ctx, [[0.95, -0.16], [1.16, -0.32], [0.86, -0.38]], S, INK, 0.032);
    rr(ctx, -0.95, -0.36, 1.9, 0.36, 0.18, P, INK, 0.035);
    rr(ctx, -0.74, -0.26, 1.48, 0.07, 0.035, S, INK, 0.02);
    poly(ctx, [[0.5, -0.37], [0.94, -0.3], [0.9, -0.05], [0.52, -0.12]], A, INK, 0.028);
    rr(ctx, -0.6, -0.03, 0.24, 0.08, 0.035, S, INK, 0.025);
    rr(ctx, 0.36, -0.03, 0.24, 0.08, 0.035, S, INK, 0.025);
    ellipse(ctx, 0, -0.18, 0.1, 0.065, A, INK, 0.022);
    ctx.restore();
    return ctx.restore();
  }
  if (shape === 'ray') {
    ropes(-0.26, 0.1, 0.26, 0.1);
    ctx.beginPath();
    ctx.moveTo(0, -0.86); ctx.quadraticCurveTo(0.34, -0.44, 1.1, -0.24);
    ctx.quadraticCurveTo(0.76, -0.02, 0.36, 0.06); ctx.quadraticCurveTo(0.14, 0.2, 0, 0.46);
    ctx.quadraticCurveTo(-0.14, 0.2, -0.36, 0.06); ctx.quadraticCurveTo(-0.76, -0.02, -1.1, -0.24);
    ctx.quadraticCurveTo(-0.34, -0.44, 0, -0.86); ctx.closePath();
    ctx.fillStyle = P; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.036; ctx.stroke();
    poly(ctx, [[0.2, -0.16], [0.86, -0.2], [0.34, 0.02]], S, null);
    poly(ctx, [[-0.2, -0.16], [-0.86, -0.2], [-0.34, 0.02]], S, null);
    ctx.beginPath(); ctx.moveTo(0, -0.76); ctx.lineTo(0, 0.36); ctx.strokeStyle = A; ctx.lineWidth = 0.036; ctx.stroke();
    ellipse(ctx, -0.16, -0.56, 0.045, 0.028, '#ffffff', INK, 0.02);
    ellipse(ctx, 0.16, -0.56, 0.045, 0.028, '#ffffff', INK, 0.02);
    ellipse(ctx, -0.16, -0.56, 0.018, 0.018, INK);
    ellipse(ctx, 0.16, -0.56, 0.018, 0.018, INK);
    return ctx.restore();
  }
  if (shape === 'gull') {
    ropes(-0.24, 0.08, 0.24, 0.08);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 0.08, -0.28); ctx.quadraticCurveTo(side * 0.46, -0.7, side * 1.1, -0.54);
      ctx.quadraticCurveTo(side * 1.02, -0.32, side * 0.82, -0.28);
      ctx.quadraticCurveTo(side * 0.76, -0.1, side * 0.58, -0.12);
      ctx.quadraticCurveTo(side * 0.48, 0.06, side * 0.3, -0.04);
      ctx.quadraticCurveTo(side * 0.16, 0.08, side * 0.04, -0.04);
      ctx.closePath(); ctx.fillStyle = S; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(side * 0.3, -0.46); ctx.quadraticCurveTo(side * 0.58, -0.52, side * 0.9, -0.5);
      ctx.strokeStyle = P; ctx.lineWidth = 0.065; ctx.stroke();
    }
    ellipse(ctx, 0, -0.1, 0.16, 0.32, P, INK, 0.035);
    ellipse(ctx, 0, -0.32, 0.13, 0.13, P, INK, 0.03);
    poly(ctx, [[-0.06, -0.44], [0, -0.62], [0.06, -0.44]], A, INK, 0.028);
    ellipse(ctx, -0.055, -0.35, 0.023, 0.026, INK);
    ellipse(ctx, 0.055, -0.35, 0.023, 0.026, INK);
    return ctx.restore();
  }
  if (shape === 'ship') {
    ropes(-0.2, 0.3, 0.2, 0.3);
    ctx.save(); ctx.shadowBlur = 0;
    poly(ctx, [[-0.28, 0.3], [-0.78, 0.05], [-0.64, -0.12], [-0.26, -0.02]], S, INK, 0.035);
    poly(ctx, [[0.28, 0.3], [0.78, 0.05], [0.64, -0.12], [0.26, -0.02]], S, INK, 0.035);
    ctx.beginPath();
    ctx.moveTo(0, -0.92); ctx.quadraticCurveTo(0.34, -0.54, 0.32, 0.0); ctx.lineTo(0.26, 0.36);
    ctx.lineTo(-0.26, 0.36); ctx.lineTo(-0.32, 0.0); ctx.quadraticCurveTo(-0.34, -0.54, 0, -0.92); ctx.closePath();
    ctx.fillStyle = P; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.stroke();
    ellipse(ctx, 0, -0.38, 0.15, 0.24, A, INK, 0.028);
    ellipse(ctx, -0.07, -0.46, 0.04, 0.08, 'rgba(255,255,255,0.5)');
    rr(ctx, -0.56, 0.1, 0.2, 0.26, 0.09, S, INK, 0.032);
    rr(ctx, 0.36, 0.1, 0.2, 0.26, 0.09, S, INK, 0.032);
    ctx.restore();
    ctx.save(); ctx.shadowColor = G; ctx.shadowBlur = 22;
    ellipse(ctx, -0.46, 0.4, 0.09, 0.16, A); ellipse(ctx, 0.46, 0.4, 0.09, 0.16, A);
    ctx.restore();
    return ctx.restore();
  }
  if (shape === 'crown') {
    ropes(-0.7, -0.08, 0.7, -0.08);
    ctx.beginPath();
    ctx.moveTo(-1.04, -0.06); ctx.quadraticCurveTo(-0.98, -0.8, 0, -0.84); ctx.quadraticCurveTo(0.98, -0.8, 1.04, -0.06);
    ctx.quadraticCurveTo(0.8, 0.05, 0.56, -0.06); ctx.quadraticCurveTo(0.3, 0.06, 0, -0.06);
    ctx.quadraticCurveTo(-0.3, 0.06, -0.56, -0.06); ctx.quadraticCurveTo(-0.8, 0.05, -1.04, -0.06);
    ctx.closePath(); ctx.fillStyle = S; ctx.fill();
    ctx.save(); ctx.clip();
    poly(ctx, [[0, -0.88], [-0.72, -0.04], [-0.24, -0.04]], P, null);
    poly(ctx, [[0, -0.88], [0.72, -0.04], [0.24, -0.04]], P, null);
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.036;
    ctx.beginPath(); ctx.moveTo(-1.04, -0.06); ctx.quadraticCurveTo(-0.98, -0.8, 0, -0.84); ctx.quadraticCurveTo(0.98, -0.8, 1.04, -0.06); ctx.stroke();
    ctx.save(); ctx.shadowBlur = 0;
    poly(ctx, [[-0.32, -0.84], [-0.38, -1.08], [-0.16, -0.95], [0, -1.16], [0.16, -0.95], [0.38, -1.08], [0.32, -0.84]], P, INK, 0.035);
    rr(ctx, -0.32, -0.86, 0.64, 0.09, 0.03, P, INK, 0.028);
    ellipse(ctx, 0, -0.82, 0.06, 0.06, A, INK, 0.024);
    ellipse(ctx, -0.2, -0.815, 0.04, 0.04, '#ff4f8a', INK, 0.02);
    ellipse(ctx, 0.2, -0.815, 0.04, 0.04, '#4ee6ff', INK, 0.02);
    ctx.restore();
    return ctx.restore();
  }
  if (shape === 'sail') {
    ropes(-0.3, 0.04, 0.3, 0.04);
    ctx.save(); ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(0, -0.94); ctx.quadraticCurveTo(0.92, -0.38, 0.52, 0.08);
    ctx.quadraticCurveTo(0.24, -0.04, 0, -0.12); ctx.quadraticCurveTo(-0.24, -0.04, -0.52, 0.08);
    ctx.quadraticCurveTo(-0.92, -0.38, 0, -0.94); ctx.closePath();
    const g = ctx.createLinearGradient(-0.6, -0.7, 0.6, 0.1);
    g.addColorStop(0, P); g.addColorStop(0.55, shadeColor(P, -24)); g.addColorStop(1, S);
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.036; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -0.88); ctx.lineTo(0, -0.14); ctx.strokeStyle = A; ctx.lineWidth = 0.035; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -0.74); ctx.quadraticCurveTo(0.48, -0.34, 0.42, -0.04);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.025; ctx.stroke();
    for (const [sx, sy, r] of [[-0.34, -0.34, 0.035], [0.3, -0.3, 0.042], [0.14, -0.56, 0.028], [-0.18, -0.16, 0.026], [0.44, -0.1, 0.022], [-0.42, -0.06, 0.03]]) {
      starPath(ctx, sx, sy, r, r * 0.35, 4, 0); ctx.fillStyle = A; ctx.fill();
    }
    ellipse(ctx, 0, -0.96, 0.06, 0.045, A, INK, 0.025);
    ctx.restore();
    return ctx.restore();
  }
  // Fallback canopy
  ropes(-0.6, -0.1, 0.6, -0.1);
  rr(ctx, -0.95, -0.62, 1.9, 0.56, 0.28, P, INK, 0.04);
  ctx.restore();
}

// ============================================================
// ITEM GLYPHS AND UI THUMBNAILS
// ============================================================
function gp(ctx, pts, fill, stroke = '#12213f', lw = 4) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function gr(ctx, x, y, w, h, r, fill, stroke = '#12213f', lw = 4) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function gc(ctx, x, y, r, fill, stroke = '#12213f', lw = 4) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawWeaponGlyph(ctx, type, cx, cy, scale, accent) {
  const steel = '#dbe5f3', mid = '#93a6c2', dark = '#243754', wood = '#8a5a33', deep = '#13213b';
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(-0.1); ctx.scale(scale, scale);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (type === 'rifle' || type === 'burst') {
    gp(ctx, [[-106, -4], [-72, -15], [-60, 8], [-84, 23], [-102, 14]], mid);
    gr(ctx, -66, -17, 72, 24, 4, steel);
    gr(ctx, 2, -10, 80, 7, 3, mid);
    gr(ctx, 78, -14, 14, 15, 3, dark);
    gr(ctx, 22, -15, 46, 12, 3, dark);
    gp(ctx, [[-24, 6], [-4, 6], [-10, 38], [-34, 44], [-28, 22]], mid);
    gp(ctx, [[-56, 6], [-38, 6], [-44, 32], [-62, 30]], deep);
    gr(ctx, -16, -25, 28, 8, 2, dark);
    gr(ctx, 68, -22, 6, 12, 2, dark);
    ctx.fillStyle = accent;
    ctx.fillRect(-58, -11, 22, 4);
    if (type === 'burst') {
      for (let i = 0; i < 3; i++) gp(ctx, [[-4 + i * 12, -8], [4 + i * 12, -4], [-4 + i * 12, 0]], null, accent, 3.5);
    }
  } else if (type === 'shotgun') {
    gp(ctx, [[-108, -2], [-72, -11], [-60, 10], [-84, 26], [-104, 16]], wood);
    gr(ctx, -66, -13, 52, 19, 4, steel);
    gr(ctx, -18, -12, 118, 8, 3, mid);
    gr(ctx, 92, -15, 14, 14, 3, dark);
    gr(ctx, 8, -5, 46, 12, 4, wood);
    gr(ctx, -22, -18, 12, 26, 3, dark);
    ctx.fillStyle = accent; ctx.fillRect(-54, -8, 24, 4);
  } else if (type === 'double') {
    gp(ctx, [[-108, -2], [-72, -12], [-60, 10], [-84, 27], [-104, 17]], wood);
    gr(ctx, -66, -19, 54, 31, 5, steel);
    gr(ctx, -16, -16, 112, 10, 3, mid);
    gr(ctx, -16, -2, 112, 10, 3, mid);
    gr(ctx, 88, -18, 14, 28, 4, dark);
    gr(ctx, -40, -27, 12, 12, 3, accent);
    gr(ctx, -22, -27, 12, 12, 3, accent);
    ctx.fillStyle = dark; ctx.fillRect(-62, -5, 12, 4);
  } else if (type === 'smg') {
    gr(ctx, -46, -18, 78, 25, 5, steel);
    gr(ctx, 28, -12, 46, 9, 3, mid);
    gr(ctx, 66, -17, 14, 19, 4, dark);
    gr(ctx, -20, 7, 19, 48, 4, dark);
    ctx.save(); ctx.translate(-10, 30); ctx.rotate(0.12); gr(ctx, -9, -20, 18, 48, 4, dark); ctx.restore();
    gp(ctx, [[-10, 6], [8, 6], [2, 34], [-16, 32]], deep);
    gr(ctx, 36, 2, 13, 26, 4, deep);
    gr(ctx, -86, -17, 10, 34, 3, mid);
    gr(ctx, -76, -9, 34, 5, 2, mid);
    gr(ctx, 2, -25, 24, 7, 2, dark);
    ctx.fillStyle = accent; ctx.fillRect(-36, -12, 22, 4);
  } else if (type === 'pistol' || type === 'revolver' || type === 'cannon') {
    const heavy = type === 'cannon';
    if (type === 'revolver') {
      gr(ctx, 6, -16, 90, 11, 3, mid);
      gr(ctx, 88, -19, 14, 17, 3, dark);
      gc(ctx, -4, -2, 19, steel); gc(ctx, -4, -2, 5, dark, null);
      gr(ctx, -26, -20, 30, 22, 5, steel);
      gp(ctx, [[-28, 0], [-12, 0], [-22, 38], [-42, 34]], wood);
      gp(ctx, [[-16, -24], [-4, -32], [2, -22]], mid);
      gr(ctx, 58, -22, 8, 8, 2, accent);
    } else if (heavy) {
      gr(ctx, 4, -24, 92, 21, 4, steel);
      gr(ctx, 88, -28, 16, 29, 4, dark);
      gc(ctx, -8, -2, 23, steel); gc(ctx, 8, -10, 5, dark, null);
      gr(ctx, -32, -22, 34, 26, 5, mid);
      gp(ctx, [[-32, 0], [-12, 0], [-22, 44], [-46, 38]], deep);
      gr(ctx, 26, -30, 36, 6, 2, accent);
      gr(ctx, 60, -32, 6, 10, 2, dark);
    } else {
      gr(ctx, -12, -24, 82, 20, 4, steel);
      gr(ctx, 66, -22, 13, 16, 3, dark);
      gr(ctx, -8, -6, 48, 11, 3, mid);
      gp(ctx, [[-6, -2], [10, 2], [-2, 42], [-24, 38]], deep);
      ctx.beginPath(); ctx.arc(4, 5, 11, -0.2, Math.PI * 0.9); ctx.strokeStyle = dark; ctx.lineWidth = 4; ctx.stroke();
      gr(ctx, 14, -29, 8, 6, 2, accent);
    }
  } else if (type === 'sniper') {
    gp(ctx, [[-110, 2], [-76, -10], [-62, 11], [-86, 28], [-104, 20]], mid);
    gr(ctx, -68, -14, 78, 19, 4, steel);
    gr(ctx, 8, -8, 112, 7, 3, mid);
    gr(ctx, 108, -12, 14, 14, 3, dark);
    gr(ctx, -36, -38, 66, 13, 6, dark);
    gc(ctx, -38, -32, 10, accent); gc(ctx, 32, -32, 10, accent);
    gr(ctx, -18, -25, 6, 12, 2, mid); gr(ctx, 16, -25, 6, 12, 2, mid);
    gr(ctx, -32, 6, 16, 26, 4, dark);
    ctx.strokeStyle = dark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(86, -3); ctx.lineTo(98, 30); ctx.moveTo(86, -3); ctx.lineTo(72, 30); ctx.stroke();
    ctx.fillStyle = accent; ctx.fillRect(34, -1, 30, 4);
  } else if (type === 'rocket' || type === 'launcher') {
    if (type === 'rocket') {
      gp(ctx, [[-76, -22], [-102, -34], [-102, 20], [-76, 12]], dark);
      gr(ctx, -78, -21, 152, 30, 6, steel);
      gr(ctx, 66, -27, 20, 42, 5, dark);
      gp(ctx, [[56, -12], [94, -12], [116, -7], [94, -2], [56, -2]], accent);
      gr(ctx, -42, -30, 28, 9, 3, mid);
      gp(ctx, [[-42, 9], [-24, 9], [-30, 34], [-48, 32]], deep);
      ctx.fillStyle = accent; ctx.fillRect(-66, -14, 8, 16); ctx.fillRect(-52, -14, 8, 16);
    } else {
      gr(ctx, 2, -22, 94, 25, 6, steel);
      gr(ctx, 86, -28, 18, 37, 5, dark);
      gc(ctx, -10, -3, 29, mid); gc(ctx, -10, -3, 8, deep, null); gc(ctx, 10, -16, 8, deep, null); gc(ctx, 8, 12, 8, deep, null);
      gr(ctx, -84, -18, 10, 38, 3, mid); gr(ctx, -76, -10, 24, 6, 2, mid);
      gp(ctx, [[-46, 8], [-26, 8], [-32, 38], [-52, 34]], deep);
      gr(ctx, -66, -27, 26, 8, 3, dark);
      ctx.fillStyle = accent; ctx.fillRect(2, -27, 26, 5);
    }
  } else {
    gr(ctx, -76, -16, 152, 26, 8, steel);
    gr(ctx, 66, -22, 18, 38, 5, dark);
  }
  ctx.restore();
}

function drawConsumableGlyph(ctx, type, cx, cy, scale, accent, rarity) {
  const ink = '#12213f';
  const glow = rarityOf(rarity).glow;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (type === 'grenade') {
    gc(ctx, 0, 8, 34, '#4d7d48', ink, 5);
    ctx.strokeStyle = '#264a2c'; ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 19, -20); ctx.lineTo(i * 19, 36); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-30, 8); ctx.lineTo(30, 8); ctx.stroke();
    gr(ctx, -11, -40, 22, 14, 3, '#9fb0c8', ink, 4);
    ctx.beginPath(); ctx.arc(4, -36, 15, -1.2, 1.4); ctx.strokeStyle = '#ffd447'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = accent; gc(ctx, 18, -50, 6, accent, ink, 3);
  } else if (type === 'firefly') {
    ctx.save(); ctx.shadowColor = '#ffb703'; ctx.shadowBlur = 18;
    gr(ctx, -26, -24, 52, 62, 12, 'rgba(255,190,60,0.35)', ink, 5);
    ctx.restore();
    gr(ctx, -30, -38, 60, 14, 5, '#6b4a2b', ink, 4);
    for (const [x, y, r] of [[-8, 10, 6], [12, 2, 5], [4, 26, 4], [-14, -8, 4]]) {
      gc(ctx, x, y, r, 'rgba(255,215,80,0.4)', null);
      gc(ctx, x, y, r * 0.55, '#fff3a0', null);
    }
    gr(ctx, -12, -48, 24, 10, 3, '#ffd23f', ink, 4);
  } else if (type === 'orb') {
    ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 22;
    gc(ctx, 0, 2, 32, '#6d5dfc', ink, 5);
    const g = ctx.createRadialGradient(-10, -8, 2, 0, 2, 30);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#8ff4ff'); g.addColorStop(1, '#5b3df5');
    gc(ctx, 0, 2, 25, g, null);
    ctx.restore();
    ctx.save(); ctx.rotate(-0.5);
    ctx.beginPath(); ctx.ellipse(0, 2, 46, 13, 0, 0, Math.PI * 2); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 5; ctx.stroke(); ctx.restore();
    gc(ctx, -12, -4, 5, '#ffffff', null);
  } else if (type === 'bandage') {
    gc(ctx, -8, 0, 30, '#f5f1e6', ink, 5);
    gc(ctx, -8, 0, 13, '#d8d0bd', ink, 3);
    gp(ctx, [[12, 12], [46, 28], [36, 48], [2, 32]], '#f5f1e6', ink, 5);
    gr(ctx, 18, 20, 20, 20, 5, '#e9a7a7', ink, 3);
    ctx.fillStyle = '#c85555'; ctx.fillRect(26, 22, 4, 16); ctx.fillRect(20, 28, 16, 4);
  } else if (type === 'mini' || type === 'potion') {
    const big = type === 'potion';
    if (big) {
      gr(ctx, -13, -48, 26, 18, 5, '#c8d6ea', ink, 4);
      gr(ctx, -21, -34, 42, 9, 3, '#8fa5c4', ink, 4);
    } else {
      gr(ctx, -10, -42, 20, 13, 4, '#a9c4e8', ink, 4);
      gr(ctx, -16, -31, 32, 7, 3, '#86a7d4', ink, 4);
    }
    ctx.save(); ctx.shadowColor = '#4ea8ff'; ctx.shadowBlur = big ? 18 : 12;
    gr(ctx, big ? -33 : -27, big ? -26 : -24, big ? 66 : 54, big ? 72 : 60, big ? 20 : 16, '#2f8cff', ink, 5);
    ctx.restore();
    gr(ctx, big ? -24 : -20, big ? 2 : 2, big ? 48 : 40, big ? 35 : 30, 12, 'rgba(120,225,255,0.75)', null);
    gr(ctx, big ? -22 : -18, big ? 4 : 6, big ? 10 : 8, big ? 28 : 22, 5, 'rgba(255,255,255,0.45)', null);
    poly(ctx, big ? [[2, -10], [-13, 14], [-1, 14], [-7, 34], [15, 6], [3, 6]] : [[2, -6], [-9, 10], [0, 10], [-4, 24], [11, 4], [2, 4]], glow, null);
    if (big) { gc(ctx, -18, -12, 5, 'rgba(160,220,255,0.7)', null); }
  } else if (type === 'medkit') {
    gr(ctx, -42, -28, 84, 62, 10, '#f4f8ff', ink, 5);
    gr(ctx, -42, -28, 84, 17, 8, '#d7e3f4', ink, 4);
    ctx.strokeStyle = ink; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, -28, 17, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#e63950';
    ctx.fillRect(-8, -8, 16, 38); ctx.fillRect(-19, 3, 38, 16);
    gr(ctx, -34, 26, 16, 4, 2, '#9fb0c8', null);
  } else {
    gc(ctx, 0, 0, 30, '#9fb0c8', ink, 5);
  }
  ctx.restore();
}

export function drawItemGlyph(ctx, item, cx, cy, scale = 1) {
  const rarity = rarityOf(item.rarity);
  if (item.kind === 'weapon') drawWeaponGlyph(ctx, item.icon, cx, cy, scale, rarity.color);
  else drawConsumableGlyph(ctx, item.icon, cx, cy, scale * 1.15, rarity.color, item.rarity);
}

const itemIconCache = new Map();
export function getItemIcon(item, w = 192, h = 108) {
  const key = `${item.id}_${w}x${h}`;
  if (itemIconCache.has(key)) return itemIconCache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const scale = item.kind === 'weapon' ? Math.min(w / 250, h / 122) : Math.min(w / 135, h / 135);
  drawItemGlyph(ctx, item, w / 2, h / 2, scale);
  itemIconCache.set(key, c);
  return c;
}

export function paintItemIcon(canvas, item) {
  canvas.width = 256; canvas.height = 144;
  const ctx = canvas.getContext('2d');
  const scale = item.kind === 'weapon' ? Math.min(256 / 252, 144 / 122) : 1.2;
  drawItemGlyph(ctx, item, 128, 74, scale);
  return canvas;
}

const pickIconCache = new Map();
export function getPickaxeIcon(pickaxe, w = 256, h = 160) {
  const key = `${pickaxe.id}_${w}x${h}`;
  if (pickIconCache.has(key)) return pickIconCache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  drawPickaxe(ctx, pickaxe, w * 0.5, h * 0.52, h / 190, -0.65, { glowBlur: 10 });
  pickIconCache.set(key, c);
  return c;
}

// Rich tinted card art for Locker and Battle Pass previews (300 x 200 internal resolution).
export function paintCosmeticThumb(canvas, category, item) {
  canvas.width = 300; canvas.height = 200;
  const ctx = canvas.getContext('2d');
  const rar = rarityOf(item.rarity);
  const g = ctx.createLinearGradient(0, 0, 300, 200);
  g.addColorStop(0, shadeColor(rar.color, -58));
  g.addColorStop(0.55, '#0c1c42');
  g.addColorStop(1, '#06102a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 300, 200);
  const rad = ctx.createRadialGradient(150, 100, 10, 150, 100, 150);
  rad.addColorStop(0, rar.color + '66'); rad.addColorStop(0.65, rar.color + '12'); rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad; ctx.fillRect(0, 0, 300, 200);
  // Light streaks
  ctx.save(); ctx.globalAlpha = 0.12; ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(90, 0); ctx.lineTo(20, 200); ctx.lineTo(-40, 200); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(240, 0); ctx.lineTo(260, 0); ctx.lineTo(190, 200); ctx.lineTo(170, 200); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Floor ring
  ctx.save(); ctx.globalAlpha = 0.3; ctx.strokeStyle = rar.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(150, 178, 100, 14, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.14; ctx.fillStyle = rar.color; ctx.fill();
  ctx.restore();
  if (category === 'skins') {
    drawCharacterPortrait(ctx, item, 150, 188, 166);
  } else if (category === 'pickaxes') {
    drawPickaxe(ctx, item, 150, 108, 68, -0.68, { glowBlur: 12 });
  } else {
    drawGlider(ctx, item, 150, 108, 66, { glowBlur: 12 });
  }
  // Bottom caption fade
  const fade = ctx.createLinearGradient(0, 150, 0, 200);
  fade.addColorStop(0, 'rgba(5,12,32,0)'); fade.addColorStop(1, 'rgba(5,12,32,0.8)');
  ctx.fillStyle = fade; ctx.fillRect(0, 150, 300, 50);
  // Rarity corner tag
  ctx.fillStyle = rar.color; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(54, 0); ctx.lineTo(0, 26); ctx.closePath(); ctx.fill();
}
