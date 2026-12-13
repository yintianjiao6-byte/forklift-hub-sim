'use strict';

const cfg = require('./config');
const eng = require('./engine');

const {
  WORLD_W, WORLD_H, ZONE_META, COL_W, H_AISLES, V_AISLES,
  STAGING_ZONES, BAYS, DIFFICULTIES, CAM_MODES,
  clamp, lerp, dist, roundRectPath, drawHazardStripe
} = cfg;

let floorCanvas = null;

function buildFloorCache() {
  if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
    floorCanvas = wx.createCanvas();
  } else if (typeof document !== 'undefined') {
    floorCanvas = document.createElement('canvas');
  } else {
    return;
  }
  floorCanvas.width = WORLD_W;
  floorCanvas.height = WORLD_H;
  const g = floorCanvas.getContext('2d');

  g.fillStyle = '#252e3a';
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  g.strokeStyle = 'rgba(255,255,255,0.03)';
  g.lineWidth = 1;
  for (let x = 0; x <= WORLD_W; x += 58) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, WORLD_H); g.stroke();
  }
  for (let y = 0; y <= WORLD_H; y += 58) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(WORLD_W, y); g.stroke();
  }

  [0, 948].forEach(y => {
    g.fillStyle = '#facc15';
    g.fillRect(110, y, 2140, 52);
    g.strokeStyle = '#0f172a';
    g.lineWidth = 2.5;
    g.strokeRect(110, y + 1, 2140, 50);
    drawHazardStripe(g, 110, y === 0 ? 45 : 948, 2140, 6);

    g.fillStyle = '#0f172a';
    g.font = 'bold 22px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    [284, 732, 1180, 1628, 2076].forEach(lx => {
      g.fillText('月 台', lx, y === 0 ? 23 : 977);
    });
  });

  // Left: 办公室
  g.fillStyle = '#1e293b';
  g.fillRect(0, 0, 110, WORLD_H);
  g.strokeStyle = '#475569'; g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, 107, WORLD_H - 3);
  g.fillStyle = '#334155';
  for (let dy = 140; dy <= 820; dy += 160) {
    g.fillRect(18, dy, 42, 74);
    g.fillStyle = '#475569'; g.fillRect(66, dy + 16, 18, 42);
    g.fillStyle = '#334155';
  }
  g.fillStyle = '#f8fafc';
  g.font = 'bold 24px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('办', 55, 450);
  g.fillText('公', 55, 500);
  g.fillText('室', 55, 550);

  // Right: 充电区
  g.fillStyle = '#162825';
  g.fillRect(2250, 0, 110, WORLD_H);
  g.strokeStyle = '#10b981'; g.lineWidth = 3;
  g.strokeRect(2251.5, 1.5, 107, WORLD_H - 3);
  for (let cy = 120; cy <= 840; cy += 140) {
    g.fillStyle = '#064e3b'; g.fillRect(2272, cy, 66, 56);
    g.strokeStyle = '#34d399'; g.lineWidth = 1.8; g.strokeRect(2272, cy, 66, 56);
    g.fillStyle = '#6ee7b7'; g.font = 'bold 18px sans-serif';
    g.fillText('⚡', 2305, cy + 29);
  }
  g.fillStyle = '#a7f3d0';
  g.font = 'bold 24px sans-serif';
  g.fillText('充', 2305, 450);
  g.fillText('电', 2305, 500);
  g.fillText('区', 2305, 550);

  // Corridors
  g.save();
  g.fillStyle = 'rgba(15, 23, 42, 0.22)';
  V_AISLES.forEach(v => g.fillRect(v.x, 52, v.w, 896));
  g.strokeStyle = 'rgba(250, 204, 21, 0.36)';
  g.lineWidth = 2;
  g.setLineDash([16, 14]);
  V_AISLES.forEach(v => {
    g.beginPath(); g.moveTo(v.mid, 64); g.lineTo(v.mid, 936); g.stroke();
  });
  H_AISLES.forEach(h => {
    g.beginPath(); g.moveTo(120, h.mid); g.lineTo(2240, h.mid); g.stroke();
  });
  g.restore();

  g.save();
  g.fillStyle = 'rgba(255, 255, 255, 0.24)';
  g.font = 'bold 16px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  ZONE_META.forEach(z => {
    const cx = z.x + COL_W * 1.5;
    H_AISLES.forEach((h, hi) => {
      if (z.id === 'C' && hi === 1) {
        g.strokeStyle = 'rgba(255,255,255,0.12)';
        g.lineWidth = 1;
        g.strokeRect(z.x, h.y, COL_W, h.h);
        g.strokeRect(z.x + COL_W, h.y, COL_W, h.h);
        g.strokeRect(z.x + COL_W * 2, h.y, COL_W, h.h);
      } else {
        g.fillText('通   道', cx, h.mid);
      }
    });
  });
  g.restore();

  V_AISLES.forEach(v => {
    H_AISLES.forEach(h => {
      g.strokeStyle = 'rgba(250, 204, 21, 0.26)';
      g.lineWidth = 1.5;
      g.strokeRect(v.mid - 26, h.mid - 26, 52, 52);
    });
  });

  STAGING_ZONES.forEach(sz => {
    g.fillStyle = 'rgba(56, 189, 248, 0.16)';
    g.fillRect(sz.x, sz.y, sz.w, sz.h);
    g.strokeStyle = '#38bdf8';
    g.lineWidth = 3;
    g.strokeRect(sz.x + 1.5, sz.y + 1.5, sz.w - 3, sz.h - 3);

    g.strokeStyle = 'rgba(255,255,255,0.34)';
    g.lineWidth = 1.5;
    g.setLineDash([5, 4]);
    sz.slots.forEach(s => g.strokeRect(s.x - 20, s.y - 20, 40, 40));
    g.setLineDash([]);

    g.fillStyle = '#bae6fd';
    g.font = 'bold 22px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const ly = sz.side === 'top' ? sz.y + 132 : sz.y + 52;
    g.fillText('待 叉 区', sz.x + sz.w / 2, ly);
    g.fillStyle = 'rgba(186,230,253,0.72)';
    g.font = 'bold 11.5px sans-serif';
    g.fillText('(' + sz.sub + ' · 贴月台)', sz.x + sz.w / 2, ly + 22);
  });

  BAYS.forEach(b => {
    g.fillStyle = b.color + '1a';
    g.fillRect(b.x, b.y, b.w, b.h);
    g.strokeStyle = 'rgba(203, 213, 225, 0.42)';
    g.lineWidth = 1.5;
    g.strokeRect(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5);
  });
}

function drawAllBays(g) {
  const { state } = eng;
  const targetId = eng.getActiveTargetBayId();
  const pulse = 0.5 + 0.5 * Math.sin(state.beaconPhase * 1.6);

  for (let i = 0; i < BAYS.length; i++) {
    const b = BAYS[i];
    const isTarget = (b.id === targetId);
    const isOpen = isTarget || (b.id === state.recentlyClearedBayId);

    if (isOpen) {
      g.save();
      g.fillStyle = b.color;
      g.globalAlpha = isTarget ? (0.24 + pulse * 0.24) : 0.16;
      g.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
      g.globalAlpha = 1;

      if (isTarget) {
        g.strokeStyle = '#ffffff';
        g.lineWidth = 3.5;
        g.setLineDash([10, 6]);
        g.lineDashOffset = -state.elapsed * 38;
        g.strokeRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
        g.setLineDash([]);
      }

      g.fillStyle = '#ffffff';
      g.font = 'bold 24px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(b.id, b.x + b.w / 2, b.y + b.h / 2 - 8);
      if (isTarget) {
        g.fillStyle = '#fef08a';
        g.font = 'bold 12px sans-serif';
        g.fillText('▼ 驶入卸货 ▼', b.x + b.w / 2, b.y + b.h / 2 + 18);
      }
      g.restore();
    } else {
      const s = b.solid;
      g.fillStyle = 'rgba(0,0,0,0.34)';
      g.fillRect(s.x + 4, s.y + 5, s.w, s.h);
      g.fillStyle = '#1e293b';
      g.fillRect(s.x, s.y, s.w, s.h);
      g.fillStyle = b.color;
      g.fillRect(s.x, s.y, s.w, 6);

      const pad = 9;
      const bw = (s.w - pad * 3) / 2;
      const bh = (s.h - pad * 3 - 4) / 2;
      g.fillStyle = '#a87948'; g.fillRect(s.x + pad, s.y + 6 + pad, bw, bh);
      g.fillStyle = '#8b6138'; g.fillRect(s.x + pad * 2 + bw, s.y + 6 + pad, bw, bh);
      g.fillStyle = '#966c41'; g.fillRect(s.x + pad, s.y + 6 + pad * 2 + bh, bw, bh);
      g.fillStyle = '#b4824c'; g.fillRect(s.x + pad * 2 + bw, s.y + 6 + pad * 2 + bh, bw, bh);

      g.strokeStyle = 'rgba(250, 204, 21, 0.42)';
      g.lineWidth = 1.4;
      g.strokeRect(s.x + 0.7, s.y + 0.7, s.w - 1.4, s.h - 1.4);

      g.fillStyle = 'rgba(15, 23, 42, 0.88)';
      g.fillRect(b.x + b.w / 2 - 26, b.y + b.h / 2 - 12, 52, 24);
      g.strokeStyle = b.color;
      g.lineWidth = 1.5;
      g.strokeRect(b.x + b.w / 2 - 26, b.y + b.h / 2 - 12, 52, 24);
      g.fillStyle = '#f8fafc';
      g.font = 'bold 14px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(b.id, b.x + b.w / 2, b.y + b.h / 2 + 0.5);
    }
  }
}

function drawHeadlightBeam(g, f) {
  g.save();
  g.translate(f.x, f.y);
  g.rotate(f.angle);
  const grad = g.createLinearGradient(16, 0, 140, 0);
  grad.addColorStop(0, 'rgba(254, 249, 195, 0.34)');
  grad.addColorStop(0.6, 'rgba(254, 249, 195, 0.11)');
  grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(16, -11); g.lineTo(140, -48); g.lineTo(140, 48); g.lineTo(16, 11);
  g.closePath();
  g.fill();
  g.restore();
}

function drawBlueSpot(g, f, isPlayer) {
  const d = DIFFICULTIES[eng.state.difficulty];
  const nightBoost = (d && d.nightLighting) ? 1.25 : 1.0;
  const dir = f.speed < -5 ? -1 : 1;
  const distOff = dir > 0 ? 80 : 60;
  const sx = f.x + Math.cos(f.angle) * distOff * dir;
  const sy = f.y + Math.sin(f.angle) * distOff * dir;
  g.save();
  const rad = (isPlayer ? 20 : 25) * nightBoost;
  const grad = g.createRadialGradient(sx, sy, 2, sx, sy, rad);
  grad.addColorStop(0, isPlayer ? 'rgba(56,189,248,0.62)' : 'rgba(59,130,246,0.86)');
  grad.addColorStop(0.55, 'rgba(59,130,246,0.28)');
  grad.addColorStop(1, 'rgba(59,130,246,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(sx, sy, rad, 0, Math.PI * 2); g.fill();
  g.restore();
}

function drawPallet(g, x, y, angle, pal, highlight, scale) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const sc = scale || 1;
  g.scale(sc, sc);

  if (highlight) {
    g.strokeStyle = '#facc15';
    g.lineWidth = 3;
    g.strokeRect(-20, -20, 40, 40);
  }
  g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-13, -12, 29, 29);
  g.fillStyle = '#926239'; g.fillRect(-15, -15, 30, 30);

  const bot = pal.items[0];
  const hasTop = pal.items.length >= 2;
  const top = hasTop ? pal.items[1] : bot;

  g.fillStyle = bot.color; g.fillRect(-13, -13, 26, 26);
  g.strokeStyle = '#0f172a'; g.lineWidth = 1.2; g.strokeRect(-13, -13, 26, 26);

  if (!hasTop) {
    g.fillStyle = '#ffffff'; g.fillRect(-11, -7, 22, 14);
    g.fillStyle = bot.dark;
    g.font = 'bold 10.5px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(bot.id, 0, 0.5);
  } else {
    g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(-8, -8, 20, 20);
    g.fillStyle = top.color; g.fillRect(-11, -12, 22, 20);
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.4; g.strokeRect(-11, -12, 22, 20);

    g.fillStyle = '#ffffff'; g.fillRect(-9.5, -8, 19, 12);
    g.fillStyle = top.dark;
    g.font = 'bold 9.5px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(top.id, 0, -2);

    g.fillStyle = '#0f172a'; g.fillRect(-11, 8, 22, 5.5);
    g.fillStyle = '#fde047';
    g.font = 'bold 6.5px sans-serif';
    g.fillText('下:' + bot.id, 0, 10.8);

    g.fillStyle = '#facc15';
    g.beginPath(); g.arc(12, -12, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0f172a'; g.font = 'bold 8.5px sans-serif';
    g.fillText('2', 12, -11.5);
  }
  g.restore();
}

function drawSpeechBubble(g, x, y, text, isRant, small) {
  g.save();
  g.font = small ? 'bold 10px sans-serif' : 'bold 11.5px sans-serif';
  const w = Math.min(250, g.measureText(text).width + 18);
  const h = small ? 19 : 23;
  g.fillStyle = isRant ? 'rgba(127, 29, 29, 0.94)' : 'rgba(15, 23, 42, 0.92)';
  g.strokeStyle = isRant ? '#f87171' : '#facc15';
  g.lineWidth = 1.5;
  roundRectPath(g, x - w / 2, y - h, w, h, 8);
  g.fill(); g.stroke();
  g.fillStyle = isRant ? '#fecaca' : '#fef08a';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, x, y - h / 2, w - 10);
  g.restore();
}

function drawWorker(g, w) {
  g.save();
  g.translate(w.x, w.y);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath(); g.ellipse(2, 3, 9, 7, 0, 0, Math.PI * 2); g.fill();

  g.save();
  g.rotate(w.angle);
  const swing = Math.sin(w.walkPhase) * 3;
  g.fillStyle = '#334155';
  g.fillRect(-3 + swing, -8, 5, 4);
  g.fillRect(-3 - swing, 4, 5, 4);

  g.fillStyle = w.vest;
  g.beginPath(); g.ellipse(0, 0, w.isCaptain ? 7.2 : 6.5, w.isCaptain ? 9.8 : 9, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = w.isCaptain ? '#fef08a' : '#0f172a';
  g.lineWidth = w.isCaptain ? 1.5 : 1.2; g.stroke();
  g.fillStyle = w.isCaptain ? '#fef08a' : '#e2e8f0'; g.fillRect(-2, -7, 2.5, 14);

  g.fillStyle = w.isCaptain ? '#ffffff' : '#facc15';
  g.beginPath(); g.arc(1.5, 0, w.isCaptain ? 5.3 : 5, 0, Math.PI * 2); g.fill();
  g.strokeStyle = w.isCaptain ? '#dc2626' : '#713f12'; g.lineWidth = 1.2; g.stroke();
  g.restore();

  if (w.bubbleTimer > 0 && w.bubble) {
    drawSpeechBubble(g, 0, -25, w.bubble, Boolean(w.isCaptain), true);
  } else {
    const tagW = w.isCaptain ? 62 : 44;
    g.fillStyle = w.isCaptain ? 'rgba(153, 27, 27, 0.92)' : 'rgba(15,23,42,0.75)';
    g.fillRect(-tagW / 2, -23, tagW, 13);
    if (w.isCaptain) {
      g.strokeStyle = '#fca5a5'; g.lineWidth = 1;
      g.strokeRect(-tagW / 2, -23, tagW, 13);
    }
    g.fillStyle = w.isCaptain ? '#fef08a' : '#e2e8f0';
    g.font = 'bold 8.5px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(w.name, 0, -16.5);
  }
  g.restore();
}

function drawForklift(g, f, isPlayer) {
  const { state } = eng;
  const isInvuln = isPlayer && f.vehicleInvuln > 0;
  g.save();
  g.translate(f.x, f.y);
  g.rotate(f.angle);

  if (isInvuln) {
    const blink = 0.52 + 0.43 * Math.sin(state.beaconPhase * 3.4);
    g.save();
    g.strokeStyle = '#38bdf8';
    g.lineWidth = 2.6;
    g.globalAlpha = 0.75;
    g.setLineDash([6, 4]);
    g.beginPath();
    g.ellipse(4, 0, 34, 21, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    g.globalAlpha = blink;
  }

  if (isPlayer && f.boosting) {
    g.save();
    g.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(-26, -9); g.lineTo(-44 - Math.random() * 14, -9);
    g.moveTo(-26, 0);  g.lineTo(-50 - Math.random() * 16, 0);
    g.moveTo(-26, 9);  g.lineTo(-44 - Math.random() * 14, 9);
    g.stroke();
    g.restore();
  }

  if (isPlayer && f.hornTimer > 0) {
    const prog = 1 - f.hornTimer / 0.65;
    g.strokeStyle = 'rgba(250, 204, 21, ' + ((1 - prog) * 0.75) + ')';
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(10, 0, 20 + prog * 100, -0.9, 0.9); g.stroke();
  }

  g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(-21, -12, 42, 28);

  const ext = isPlayer ? f.forkLift * 3 : 0;
  g.fillStyle = '#cbd5e1';
  g.fillRect(16, -9.5, 22 + ext, 4.2);
  g.fillRect(16, 5.3, 22 + ext, 4.2);

  g.fillStyle = '#0f172a';
  g.fillRect(6, -15.5, 11.5, 4.8);
  g.fillRect(6, 10.7, 11.5, 4.8);

  const wAng = -f.steerAngle * 0.78;
  [-11.8, 11.8].forEach(wy => {
    g.save();
    g.translate(-14, wy);
    g.rotate(wAng);
    g.fillStyle = '#0f172a';
    g.fillRect(-4.8, -2.5, 9.6, 5);
    g.restore();
  });

  const ch = isPlayer ? eng.getCurrentChar() : null;
  g.fillStyle = isPlayer ? ch.forkliftColor : f.color;
  roundRectPath(g, -23, -13.5, 39, 27, [10, 4, 4, 10]);
  g.fill();
  g.strokeStyle = '#0f172a'; g.lineWidth = 1.6; g.stroke();

  g.fillStyle = '#1e293b'; g.fillRect(13, -12.5, 5, 25);
  g.fillStyle = '#1e293b'; g.fillRect(-10, -9.5, 20, 19);

  g.fillStyle = isPlayer ? ch.vestColor : '#38bdf8';
  g.beginPath(); g.ellipse(-3, 0, 5.2, 7.2, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = isPlayer ? ch.helmetColor : '#fff';
  g.beginPath(); g.arc(-2, 0, 4.4, 0, Math.PI * 2); g.fill();

  g.strokeStyle = 'rgba(15,23,42,0.85)'; g.lineWidth = 1.8;
  g.strokeRect(-11, -10.5, 22, 21);

  g.fillStyle = '#fef9c3';
  g.fillRect(15, -10.5, 2.5, 3.8); g.fillRect(15, 6.7, 2.5, 3.8);
  g.fillStyle = f.speed < -2 ? '#ffffff' : '#ef4444';
  g.fillRect(-23, -9.5, 2.4, 4.2); g.fillRect(-23, 5.3, 2.4, 4.2);

  const fl = 0.5 + 0.5 * Math.sin(state.beaconPhase + (isPlayer ? 0 : f.x * 0.04));
  g.fillStyle = 'rgba(249,115,22,' + (0.45 + fl * 0.55) + ')';
  g.beginPath(); g.arc(-9, 0, 3.4, 0, Math.PI * 2); g.fill();

  if (f.carrying) {
    drawPallet(g, 31, 0, 0, f.carrying, false, isPlayer ? (1 + f.forkLift * 0.07) : 1.02);
  }
  g.restore();

  if (!isPlayer) {
    g.save();
    g.fillStyle = 'rgba(15,23,42,0.8)';
    g.fillRect(f.x - 18, f.y - 29, 36, 13);
    g.fillStyle = f.yielding ? '#fde047' : '#e2e8f0';
    g.font = 'bold 9.5px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(f.yielding ? '让行' : f.id, f.x, f.y - 22.5);
    g.restore();
  }
}

function drawGuidancePointer(g, p) {
  const { state } = eng;
  let tx, ty, color, tag;
  if (p.carrying) {
    const b = p.carrying.items[p.carrying.items.length - 1];
    tx = b.x + b.w / 2; ty = b.y + b.h / 2;
    color = b.color; tag = b.id;
  } else if (state.pallets.length > 0) {
    let near = state.pallets[0], md = Infinity;
    for (let i = 0; i < state.pallets.length; i++) {
      const pal = state.pallets[i];
      const d = dist(p.x, p.y, pal.x, pal.y);
      if (d < md) { md = d; near = pal; }
    }
    tx = near.x; ty = near.y; color = '#38bdf8'; tag = '待叉';
  } else return;

  if (dist(p.x, p.y, tx, ty) < 82) return;
  const ang = Math.atan2(ty - p.y, tx - p.x);
  const rx = p.x + Math.cos(ang) * 48;
  const ry = p.y + Math.sin(ang) * 48;

  g.save();
  g.translate(rx, ry);
  g.rotate(ang);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(11, 0); g.lineTo(-5, -7); g.lineTo(-2, 0); g.lineTo(-5, 7);
  g.closePath(); g.fill();
  g.strokeStyle = '#0f172a'; g.lineWidth = 1.4; g.stroke();
  g.restore();

  g.save();
  g.font = 'bold 10px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const lx = p.x + Math.cos(ang) * 66;
  const ly = p.y + Math.sin(ang) * 66;
  g.fillStyle = 'rgba(15,23,42,0.88)';
  g.fillRect(lx - 16, ly - 8, 32, 16);
  g.strokeStyle = color; g.lineWidth = 1.2;
  g.strokeRect(lx - 16, ly - 8, 32, 16);
  g.fillStyle = '#fff';
  g.fillText(tag, lx, ly + 0.5);
  g.restore();
}

function drawMinimap(g, vw, my, mwOverride) {
  const { state } = eng;
  const mw = mwOverride || Math.min(126, Math.round(vw * 0.32));
  const mh = Math.round(mw * (WORLD_H / WORLD_W));
  const mx = vw - mw - 10;
  const sx = mw / WORLD_W, sy = mh / WORLD_H;

  g.save();
  g.fillStyle = 'rgba(15, 23, 42, 0.92)';
  g.strokeStyle = 'rgba(148, 163, 184, 0.38)';
  g.lineWidth = 1.2;
  roundRectPath(g, mx - 2, my - 2, mw + 4, mh + 4, 7);
  g.fill(); g.stroke();

  g.fillStyle = '#facc15';
  g.fillRect(mx + 110 * sx, my, 2140 * sx, Math.max(2.5, 52 * sy));
  g.fillRect(mx + 110 * sx, my + 948 * sy, 2140 * sx, Math.max(2.5, 52 * sy));

  const targetId = eng.getActiveTargetBayId();
  const blink = Math.sin(state.beaconPhase * 2.2) > 0;
  BAYS.forEach(b => {
    if (b.id === targetId) {
      g.fillStyle = blink ? '#ffffff' : b.color;
      g.globalAlpha = 1;
    } else {
      g.fillStyle = b.color;
      g.globalAlpha = 0.34;
    }
    g.fillRect(mx + b.x * sx, my + b.y * sy, b.w * sx - 0.5, b.h * sy - 0.5);
  });
  g.globalAlpha = 1;

  g.fillStyle = 'rgba(56, 189, 248, 0.72)';
  STAGING_ZONES.forEach(sz => {
    g.fillRect(mx + sz.x * sx, my + sz.y * sy, sz.w * sx, sz.h * sy);
  });

  state.ais.forEach(ai => {
    g.fillStyle = ai.color;
    g.beginPath(); g.arc(mx + ai.x * sx, my + ai.y * sy, 2.2, 0, Math.PI * 2); g.fill();
  });

  state.workers.forEach(w => {
    if (w.isCaptain) {
      g.fillStyle = '#ef4444';
      g.beginPath(); g.arc(mx + w.x * sx, my + w.y * sy, 2.1, 0, Math.PI * 2); g.fill();
    }
  });

  const p = state.player;
  if (p) {
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(mx + p.x * sx, my + p.y * sy, 3.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = eng.getCurrentChar().accent;
    g.beginPath(); g.arc(mx + p.x * sx, my + p.y * sy, 2.4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function updateCamera(dt, vw, vh, layout) {
  const { state } = eng;
  const p = state.player;
  if (!p) return;
  const mode = CAM_MODES[state.camModeIndex].id;
  const topObs = layout ? layout.worldViewTop : 0;
  const botObs = layout ? (vh - layout.worldViewBottom) : 0;
  const openH = Math.max(220, vh - topObs - botObs);
  const fitZoom = Math.min(vw / WORLD_W, openH / WORLD_H) * 0.96;

  // Offset world center so the unobstructed window [topObs .. vh-botObs] is the true viewport!
  const centerShiftPx = (topObs - botObs) * 0.5;

  if (mode === 'overview') {
    const targetY = WORLD_H / 2 - centerShiftPx / Math.max(0.1, fitZoom);
    state.cam.x = lerp(state.cam.x, WORLD_W / 2, Math.min(1, dt * 8));
    state.cam.y = lerp(state.cam.y, targetY, Math.min(1, dt * 8));
    state.cam.zoom = lerp(state.cam.zoom, fitZoom, Math.min(1, dt * 8));
  } else {
    let targetZoom = mode === 'close' ? 1.32 : 0.86;
    targetZoom = Math.max(targetZoom, fitZoom * 1.15);

    const ahead = (p.speed < -5 ? clamp(p.speed * 0.35, -36, 0) : (38 + clamp(p.speed * 0.25, 0, 42)));
    const lookX = p.x + Math.cos(p.angle) * ahead;
    const lookY = p.y + Math.sin(p.angle) * ahead - centerShiftPx / targetZoom;

    const hw = (vw / 2) / targetZoom;
    const hh = (vh / 2) / targetZoom;
    const topPadW = topObs / targetZoom;
    const botPadW = botObs / targetZoom;

    const cx = WORLD_W > hw * 2 ? clamp(lookX, hw - 16, WORLD_W - hw + 16) : WORLD_W / 2;
    const minCy = hh - topPadW - 6;
    const maxCy = WORLD_H - hh + botPadW + 6;
    const cy = minCy < maxCy ? clamp(lookY, minCy, maxCy) : (minCy + maxCy) / 2;

    state.cam.x = lerp(state.cam.x, cx, Math.min(1, dt * 7));
    state.cam.y = lerp(state.cam.y, cy, Math.min(1, dt * 7));
    state.cam.zoom = lerp(state.cam.zoom, targetZoom, Math.min(1, dt * 7));
  }
}

function renderWorld(ctx, vw, vh, layout) {
  const { state } = eng;
  ctx.fillStyle = '#0e131b';
  ctx.fillRect(0, 0, vw, vh);
  if (!state.player) return;

  const sx = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  const sy = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;

  ctx.save();
  ctx.translate(vw / 2 + sx, vh / 2 + sy);
  ctx.scale(state.cam.zoom, state.cam.zoom);
  ctx.translate(-state.cam.x, -state.cam.y);

  if (floorCanvas) ctx.drawImage(floorCanvas, 0, 0);
  drawAllBays(ctx);

  const d = DIFFICULTIES[state.difficulty];
  if (d && !d.nightLighting) {
    ctx.fillStyle = 'rgba(255, 252, 235, 0.06)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  } else {
    ctx.fillStyle = d && d.peakMode ? 'rgba(18, 12, 24, 0.28)' : 'rgba(8, 15, 28, 0.26)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    state.ais.forEach(ai => drawHeadlightBeam(ctx, ai));
    drawHeadlightBeam(ctx, state.player);
  }

  state.ais.forEach(ai => drawBlueSpot(ctx, ai, false));
  drawBlueSpot(ctx, state.player, true);

  const pick = eng.findPickablePallet();
  state.pallets.forEach(pal => {
    drawPallet(ctx, pal.x, pal.y, 0, pal, pick && pick.id === pal.id, 1 - pal.spawnAnim * 0.3);
  });

  state.workers.forEach(w => drawWorker(ctx, w));
  drawGuidancePointer(ctx, state.player);
  state.ais.forEach(ai => drawForklift(ctx, ai, false));
  drawForklift(ctx, state.player, true);

  if (state.speechBubble) {
    drawSpeechBubble(ctx, state.player.x, state.player.y - 44, state.speechBubble.text, state.speechBubble.isRant, false);
  }

  state.particles.forEach(pt => {
    ctx.save();
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });

  state.floatTexts.forEach(ft => {
    ctx.save();
    ctx.globalAlpha = clamp(ft.life * 1.3, 0, 1);
    ctx.font = 'bold 13.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  });

  ctx.restore();
}

module.exports = {
  buildFloorCache,
  updateCamera,
  renderWorld,
  drawMinimap
};
