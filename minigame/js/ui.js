'use strict';

const cfg = require('./config');
const eng = require('./engine');
const sfx = require('./audio');
const world = require('./render_world');
const { drawCharacterAvatar } = require('./avatar');

const {
  CHARACTERS, DIFFICULTIES, DURATIONS, CAM_MODES, TEMPTATION_EVENTS,
  clamp, formatTime, getRankTitle, roundRectPath, wrapTextLines
} = cfg;

// Hit regions rebuilt each frame for crisp tap routing
let hitButtons = [];
let controlRects = {
  steer: null,
  throttle: null,
  joy: null,
  fork: null,
  horn: null,
  joyRev: null,
  boost: null
};

// Multi-touch tracking IDs
let steerTouchId = null;
let throttleTouchId = null;
let joyTouchId = null;
let revTouchId = null;
let boostTouchId = null;

function inRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function addBtn(x, y, w, h, onTap) {
  hitButtons.push({ x, y, w, h, onTap });
}

function computeLayout(W, H, metrics) {
  const mBot = metrics.menuBottom || 56;
  const statusBar = metrics.statusBar || 24;
  const bottomSafe = metrics.bottomSafe || 0;

  // Keep ENTIRE top HUD strictly BELOW WeChat capsule & floating settings bar!
  const safeTop = Math.max(mBot + 6, statusBar + 44);
  const row1Y = safeTop;
  const row1H = 26;
  const row1MaxW = W - 20;

  const row2Y = row1Y + row1H + 4;
  const row2H = 24;
  const row3Y = row2Y + row2H + 5;
  const minimapW = Math.min(126, Math.round(W * 0.32));
  const minimapH = Math.round(minimapW * (1000 / 2360));
  const row3H = Math.max(54, minimapH + 4);

  const worldViewTop = row3Y + row3H + 6;
  const contentTopY = row3Y;
  const bottomY = H - bottomSafe - 12;
  const worldViewBottom = bottomY - 178;

  return {
    safeTop, row1Y, row1H, row1MaxW, row2Y, row2H,
    row3Y, row3H, minimapW, minimapH,
    contentTopY, worldViewTop, worldViewBottom, bottomY, bottomSafe
  };
}

// =========================================================================
// TOP HUD & PLAYING CONTROLS
// =========================================================================
function drawTopHUD(g, W, layout) {
  const { state } = eng;

  // Clean dark translucent header band so HUD never visually clashes with the warehouse below
  g.fillStyle = 'rgba(9, 13, 22, 0.92)';
  g.fillRect(0, 0, W, layout.worldViewTop);
  g.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, layout.worldViewTop - 0.5);
  g.lineTo(W, layout.worldViewTop - 0.5);
  g.stroke();

  // Row 1: 3 compact stat chips
  const gap = 5;
  const chipW = Math.floor((layout.row1MaxW - gap * 2) / 3);
  const chipY = layout.row1Y;
  const chipH = layout.row1H;
  const urgent = state.timeLeft <= 30 && state.phase === 'playing';
  const flash = state.timerFlash > 0;
  const violDanger = state.violations >= 8;
  const violWarn = state.violations >= 5 && state.violations < 8;

  const chips = [
    {
      k: '倒计时',
      v: formatTime(state.timeLeft),
      bg: flash ? 'rgba(245,158,11,0.42)' : (urgent ? 'rgba(127,29,29,0.75)' : 'rgba(20,30,48,0.92)'),
      bd: flash ? '#facc15' : (urgent ? '#ef4444' : 'rgba(148,163,184,0.3)'),
      vc: flash ? '#fde047' : (urgent ? '#fca5a5' : '#f8fafc')
    },
    {
      k: '工资',
      v: '¥' + state.money,
      bg: 'rgba(20,30,48,0.92)',
      bd: 'rgba(250,204,21,0.4)',
      vc: '#facc15'
    },
    {
      k: '违规',
      v: state.violations + '/10',
      bg: violDanger ? 'rgba(127,29,29,0.72)' : 'rgba(20,30,48,0.92)',
      bd: violDanger ? '#ef4444' : 'rgba(148,163,184,0.3)',
      vc: violDanger ? '#fca5a5' : (violWarn ? '#fbbf24' : '#4ade80')
    }
  ];

  chips.forEach((c, idx) => {
    const cx = 10 + idx * (chipW + gap);
    g.fillStyle = c.bg;
    g.strokeStyle = c.bd;
    g.lineWidth = 1.1;
    roundRectPath(g, cx, chipY, chipW, chipH, 7);
    g.fill(); g.stroke();

    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#94a3b8';
    g.font = 'bold 9.5px sans-serif';
    g.fillText(c.k, cx + 8, chipY + chipH / 2 + 0.5);
    g.textAlign = 'right';
    g.fillStyle = c.vc;
    g.font = 'bold 12.5px sans-serif';
    g.fillText(c.v, cx + chipW - 8, chipY + chipH / 2 + 0.5);
  });

  // Row 2: 4 compact tool buttons
  const btns = [
    { label: CAM_MODES[state.camModeIndex].label, active: CAM_MODES[state.camModeIndex].id !== 'overview', onTap: eng.cycleCamera },
    { label: state.touchMode === 'lever' ? '🚦推杆' : '🎮摇杆', active: true, onTap: eng.cycleTouchMode },
    { label: sfx.enabled ? '🔊音效' : '🔇静音', active: sfx.enabled, onTap: eng.toggleSound },
    { label: '📋菜单', active: false, onTap: eng.showMenu }
  ];
  const bGap = 6;
  const bw = Math.floor((W - 20 - bGap * 3) / 4);
  btns.forEach((b, idx) => {
    const bx = 10 + idx * (bw + bGap);
    const by = layout.row2Y;
    const bh = layout.row2H;
    g.fillStyle = b.active ? 'rgba(250,204,21,0.18)' : 'rgba(20,30,48,0.9)';
    g.strokeStyle = b.active ? 'rgba(250,204,21,0.72)' : 'rgba(148,163,184,0.3)';
    g.lineWidth = 1.1;
    roundRectPath(g, bx, by, bw, bh, 7);
    g.fill(); g.stroke();
    g.fillStyle = b.active ? '#fef08a' : '#e2e8f0';
    g.font = 'bold 10.5px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(b.label, bx + bw / 2, by + bh / 2 + 0.5);
    if (state.phase === 'playing') {
      addBtn(bx, by, bw, bh, b.onTap);
    }
  });
}

function drawCargoCard(g, W, layout) {
  const { state } = eng;
  const p = state.player;
  const x = 10, y = layout.row3Y;
  const showMini = CAM_MODES[state.camModeIndex].id !== 'overview';
  const w = showMini ? (W - layout.minimapW - 28) : (W - 20);
  const h = layout.row3H;
  const items = (p && p.carrying) ? p.carrying.items : [];

  g.fillStyle = 'rgba(20,30,48,0.92)';
  g.strokeStyle = items.length > 0 ? 'rgba(250,204,21,0.48)' : 'rgba(148,163,184,0.3)';
  g.lineWidth = 1.1;
  roundRectPath(g, x, y, w, h, 9);
  g.fill(); g.stroke();

  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#94a3b8';
  g.font = 'bold 10px sans-serif';
  g.fillText('📦 货叉托盘', x + 8, y + 13);

  const pillText = items.length === 0 ? '空载' : (items.length === 2 ? '2层先上后下' : '1层直达');
  const pillW = items.length === 2 ? 64 : 44;
  g.fillStyle = items.length > 0 ? 'rgba(250,204,21,0.22)' : 'rgba(148,163,184,0.2)';
  roundRectPath(g, x + w - pillW - 6, y + 5, pillW, 15, 7.5);
  g.fill();
  g.fillStyle = items.length > 0 ? '#fde047' : '#cbd5e1';
  g.font = 'bold 8.5px sans-serif';
  g.textAlign = 'center';
  g.fillText(pillText, x + w - pillW / 2 - 6, y + 13);

  if (items.length === 0) {
    g.textAlign = 'left';
    g.fillStyle = '#bae6fd';
    g.font = 'bold 10.5px sans-serif';
    g.fillText('开进下方蓝色「待叉区」点叉货', x + 8, y + 36, w - 16);
  } else if (items.length === 1) {
    const bay = items[0];
    g.fillStyle = bay.color;
    roundRectPath(g, x + 8, y + 26, 40, 21, 5);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = 'bold 11px sans-serif';
    g.textAlign = 'center';
    g.fillText(bay.id, x + 28, y + 37);

    g.textAlign = 'left';
    g.fillStyle = '#fef08a';
    g.font = 'bold 11px sans-serif';
    g.fillText('送达闪烁【' + bay.id + '】+¥10', x + 54, y + 37, w - 62);
  } else {
    // Compact side-by-side 2-layer readout (fits in 54px!)
    const top = items[1], bot = items[0];
    g.fillStyle = top.color;
    roundRectPath(g, x + 8, y + 26, 38, 21, 5);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = 'bold 10.5px sans-serif';
    g.textAlign = 'center';
    g.fillText(top.id, x + 27, y + 37);

    g.textAlign = 'left';
    g.fillStyle = '#fef08a';
    g.font = 'bold 10px sans-serif';
    g.fillText('先卸上层', x + 50, y + 37);

    const bx2 = x + 98;
    g.fillStyle = 'rgba(51,65,85,0.9)';
    g.strokeStyle = bot.color;
    g.lineWidth = 1;
    roundRectPath(g, bx2, y + 26, Math.max(54, w - 106), 21, 5);
    g.fill(); g.stroke();
    g.fillStyle = '#cbd5e1';
    g.font = 'bold 9.5px sans-serif';
    g.textAlign = 'center';
    g.fillText('🔒下:' + bot.id, bx2 + Math.max(54, w - 106) / 2, y + 37);
  }

  // Minimap sits cleanly inside Row 3 right side!
  if (showMini) {
    world.drawMinimap(g, W, layout.row3Y + 2, layout.minimapW);
  }
}

function drawTelemetryAndBadges(g, W, layout) {
  const { state } = eng;
  const p = state.player;

  // Compact speed pill cleanly anchored at bottom-left above horn (never blocks top staging zone!)
  const py = layout.bottomY - 196;
  const pw = 86, ph = 24;
  const px = W - pw - 12;
  g.fillStyle = 'rgba(15,23,42,0.82)';
  g.strokeStyle = (p && p.boosting) ? '#38bdf8' : 'rgba(148,163,184,0.3)';
  g.lineWidth = 1.1;
  roundRectPath(g, px, py, pw, ph, 12);
  g.fill(); g.stroke();

  const spd = p ? p.speed : 0;
  const boosting = Boolean(p && p.boosting);
  const gear = boosting ? '⚡' : (spd > 3 ? 'D' : (spd < -3 ? 'R' : 'N'));
  const gearCol = boosting ? '#38bdf8' : (gear === 'D' ? '#22c55e' : (gear === 'R' ? '#f97316' : '#64748b'));
  g.fillStyle = gearCol;
  roundRectPath(g, px + 4, py + 3, 19, 18, 9);
  g.fill();
  g.fillStyle = '#0f172a';
  g.font = 'bold 10.5px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(gear, px + 13.5, py + 12.5);

  const kmh = Math.round(Math.abs(spd) * 0.11);
  g.fillStyle = boosting ? '#38bdf8' : '#f8fafc';
  g.font = 'bold 11.5px sans-serif';
  g.textAlign = 'right';
  g.fillText(kmh + ' km/h', px + pw - 8, py + 12.5);

  // Double-11 Peak Banner
  const d = DIFFICULTIES[state.difficulty];
  if (d && d.peakMode && state.phase === 'playing') {
    const bx = 12, by = layout.bottomY - 196;
    const pulse = 0.72 + 0.28 * Math.sin(state.beaconPhase * 1.4);
    g.save();
    g.globalAlpha = pulse;
    g.fillStyle = 'rgba(185,28,28,0.88)';
    g.strokeStyle = '#facc15';
    g.lineWidth = 1.2;
    roundRectPath(g, bx, by, 108, 22, 11);
    g.fill(); g.stroke();
    g.fillStyle = '#fef08a';
    g.font = 'bold 10px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('🔥 双十一爆仓中', bx + 54, by + 11.5);
    g.restore();
  }
}

function drawTutorialBanner(g, W, layout) {
  const { state } = eng;
  if (state.phase !== 'playing' || state.tutorialStep <= 0) return 0;

  let text = '';
  let bd = '#38bdf8';
  let bg = 'rgba(12, 45, 72, 0.94)';
  if (state.tutorialStep === 1) {
    text = '👆 新手第1步：开到蓝色【待叉区】托盘前，点右下【📦叉货】';
    bd = '#38bdf8';
  } else if (state.tutorialStep === 2) {
    const tid = eng.getActiveTargetBayId() || '亮灯库位';
    text = '🎯 新手第2步：沿箭头开进闪烁【' + tid + '】，点【📥卸货】+¥10';
    bd = '#facc15';
    bg = 'rgba(42, 30, 10, 0.94)';
  } else {
    text = '🎉 上手成功！躲开其他车和红马甲，通道畅通按【⚡加速】冲刺！';
    bd = '#4ade80';
    bg = 'rgba(6, 60, 42, 0.94)';
  }

  const bw = W - 20;
  const bx = 10;
  const by = layout.worldViewTop + 6;
  const bh = 28;
  g.save();
  g.fillStyle = bg;
  g.strokeStyle = bd;
  g.lineWidth = 1.6;
  roundRectPath(g, bx, by, bw, bh, 11);
  g.fill(); g.stroke();

  const skipW = 38;
  g.fillStyle = '#ffffff';
  g.font = 'bold 11px sans-serif';
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(text, bx + 10, by + bh / 2 + 0.5, bw - skipW - 22);

  // Skip button
  const sx = bx + bw - skipW - 6;
  const sy = by + 6;
  const sh = bh - 12;
  g.fillStyle = 'rgba(148,163,184,0.22)';
  roundRectPath(g, sx, sy, skipW, sh, 7);
  g.fill();
  g.fillStyle = '#cbd5e1';
  g.font = 'bold 9.5px sans-serif';
  g.textAlign = 'center';
  g.fillText('跳过', sx + skipW / 2, sy + sh / 2 + 0.5);
  addBtn(sx - 4, by, skipW + 10, bh, eng.skipTutorial);
  g.restore();
  return bh + 8;
}

function drawToastsAndPrompt(g, W, layout) {
  const { state } = eng;
  const tutOffset = drawTutorialBanner(g, W, layout);
  // Show only the newest toast cleanly right below top HUD (never stacks over forklift!)
  let ty = layout.worldViewTop + 6 + tutOffset;
  const latest = state.toasts.length > 0 ? [state.toasts[state.toasts.length - 1]] : [];
  latest.forEach(t => {
    g.save();
    g.globalAlpha = clamp(t.life * 1.5, 0, 1);
    g.font = 'bold 11px sans-serif';
    const maxW = W - 28;
    const tw = Math.min(maxW, g.measureText(t.text).width + 20);
    const tx = (W - tw) / 2;
    const bg = t.kind === 'good' ? 'rgba(6,78,59,0.92)'
      : (t.kind === 'bad' || t.kind === 'rant' ? 'rgba(127,29,29,0.92)' : 'rgba(15,23,42,0.92)');
    const bd = t.kind === 'good' ? '#4ade80'
      : (t.kind === 'bad' || t.kind === 'rant' ? '#f87171' : '#facc15');
    g.fillStyle = bg;
    g.strokeStyle = bd;
    g.lineWidth = 1.3;
    roundRectPath(g, tx, ty, tw, 24, 12);
    g.fill(); g.stroke();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t.text, W / 2, ty + 12.5, tw - 12);
    g.restore();
    ty += 29;
  });

  // Action Prompt above controls
  if (state.actionPrompt && state.phase === 'playing') {
    const ap = state.actionPrompt;
    g.save();
    g.font = 'bold 11.5px sans-serif';
    const tw = Math.min(W - 24, g.measureText(ap.text).width + 24);
    const tx = (W - tw) / 2;
    const ay = layout.bottomY - 172;
    g.fillStyle = 'rgba(15,23,42,0.9)';
    g.strokeStyle = ap.color;
    g.lineWidth = 1.5;
    roundRectPath(g, tx, ay, tw, 26, 13);
    g.fill(); g.stroke();
    g.fillStyle = ap.color;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ap.text, W / 2, ay + 13.5, tw - 12);
    g.restore();
  }
}

function drawTouchControls(g, W, layout) {
  const { state, touchInput } = eng;
  const bottomY = layout.bottomY;
  controlRects = { steer: null, throttle: null, joy: null, fork: null, horn: null, joyRev: null, boost: null };
  if (state.phase !== 'playing') return;

  const p = state.player;
  const canPick = p && !p.carrying && Boolean(eng.findPickablePallet());
  const canDrop = state.actionPrompt && state.actionPrompt.color === '#4ade80';
  const clear = Boolean(state.corridorClear);
  const boosting = Boolean(p && p.boosting);

  if (state.touchMode === 'lever') {
    // Left: Steering horizontal track + Horn button above
    const sw = Math.min(168, Math.round(W * 0.44));
    const sh = 60;
    const sx = 12, sy = bottomY - sh;
    controlRects.steer = { x: sx, y: sy, w: sw, h: sh };

    g.fillStyle = 'rgba(15,23,42,0.72)';
    g.strokeStyle = steerTouchId !== null ? '#38bdf8' : 'rgba(148,163,184,0.42)';
    g.lineWidth = 2;
    roundRectPath(g, sx, sy, sw, sh, 30);
    g.fill(); g.stroke();

    g.fillStyle = 'rgba(148,163,184,0.55)';
    g.font = 'bold 14px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('◀', sx + 20, sy + sh / 2);
    g.fillText('▶', sx + sw - 20, sy + sh / 2);

    const knobR = 24;
    const kx = sx + sw / 2 + touchInput.steerAxis * (sw / 2 - knobR - 5);
    g.fillStyle = steerTouchId !== null ? '#38bdf8' : 'rgba(250,204,21,0.88)';
    g.beginPath(); g.arc(kx, sy + sh / 2, knobR, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0f172a';
    g.font = 'bold 12px sans-serif';
    g.fillText('转向', kx, sy + sh / 2 + 0.5);

    // Horn button
    const hx = 12, hy = sy - 42, hw = 102, hh = 32;
    controlRects.horn = { x: hx, y: hy, w: hw, h: hh };
    g.fillStyle = 'rgba(15,23,42,0.78)';
    g.strokeStyle = 'rgba(250,204,21,0.5)';
    g.lineWidth = 1.5;
    roundRectPath(g, hx, hy, hw, hh, 16);
    g.fill(); g.stroke();
    g.fillStyle = '#fef08a';
    g.font = 'bold 11.5px sans-serif';
    g.fillText('📢 鸣笛让行', hx + hw / 2, hy + hh / 2 + 0.5);

    // Right: Vertical hydraulic throttle lever
    const tw = 68, th = 152;
    const tx = W - 12 - tw, ty = bottomY - th;
    controlRects.throttle = { x: tx, y: ty, w: tw, h: th };

    g.fillStyle = 'rgba(15,23,42,0.74)';
    g.strokeStyle = throttleTouchId !== null ? '#facc15' : 'rgba(148,163,184,0.42)';
    g.lineWidth = 2;
    roundRectPath(g, tx, ty, tw, th, 22);
    g.fill(); g.stroke();

    // Neutral center divider
    g.strokeStyle = 'rgba(148,163,184,0.35)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(tx + 12, ty + th / 2); g.lineTo(tx + tw - 12, ty + th / 2); g.stroke();

    g.fillStyle = '#4ade80'; g.font = 'bold 10.5px sans-serif';
    g.fillText('▲ 前进', tx + tw / 2, ty + 18);
    g.fillStyle = '#fb923c';
    g.fillText('▼ 倒车', tx + tw / 2, ty + th - 16);

    const tkY = ty + th / 2 - touchInput.throttleAxis * (th / 2 - 26);
    const tkCol = touchInput.throttleAxis > 0.08 ? '#22c55e' : (touchInput.throttleAxis < -0.08 ? '#f97316' : '#e2e8f0');
    g.fillStyle = tkCol;
    roundRectPath(g, tx + 6, tkY - 19, tw - 12, 38, 14);
    g.fill();
    g.fillStyle = '#0f172a';
    g.font = 'bold 13px sans-serif';
    g.fillText(touchInput.throttleAxis > 0.08 ? '进' : (touchInput.throttleAxis < -0.08 ? '倒' : '停'), tx + tw / 2, tkY + 0.5);

    // Fork / Drop button beside throttle + ⚡ Boost button above Fork
    const fw = 76, fh = 76;
    const fx = tx - 10 - fw, fy = bottomY - fh;
    controlRects.fork = { x: fx, y: fy, w: fw, h: fh };
    drawForkButton(g, fx, fy, fw, fh, p && p.carrying, canPick, canDrop);

    const bw = 76, bh = 58;
    const bx = fx, by = fy - 10 - bh;
    controlRects.boost = { x: bx, y: by, w: bw, h: bh };
    drawBoostButton(g, bx, by, bw, bh, clear, boosting);
  } else {
    // Joystick mode: Left 360° circle + Horn
    const jr = 62;
    const jcx = 16 + jr, jcy = bottomY - jr;
    controlRects.joy = { x: jcx - jr, y: jcy - jr, w: jr * 2, h: jr * 2, cx: jcx, cy: jcy, r: jr };

    g.fillStyle = 'rgba(15,23,42,0.68)';
    g.strokeStyle = joyTouchId !== null ? '#38bdf8' : 'rgba(148,163,184,0.42)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(jcx, jcy, jr, 0, Math.PI * 2); g.fill(); g.stroke();

    const kx = jcx + touchInput.joyX * (jr - 24);
    const ky = jcy + touchInput.joyY * (jr - 24);
    g.fillStyle = joyTouchId !== null ? '#38bdf8' : 'rgba(250,204,21,0.85)';
    g.beginPath(); g.arc(kx, ky, 24, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0f172a'; g.font = 'bold 11px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('开', kx, ky + 0.5);

    const hx = 14, hy = jcy - jr - 42, hw = 102, hh = 32;
    controlRects.horn = { x: hx, y: hy, w: hw, h: hh };
    g.fillStyle = 'rgba(15,23,42,0.78)';
    g.strokeStyle = 'rgba(250,204,21,0.5)';
    g.lineWidth = 1.5;
    roundRectPath(g, hx, hy, hw, hh, 16);
    g.fill(); g.stroke();
    g.fillStyle = '#fef08a';
    g.font = 'bold 11.5px sans-serif';
    g.fillText('📢 鸣笛让行', hx + hw / 2, hy + hh / 2 + 0.5);

    // Right column: ⚡ Boost (top) + Fork/Drop (mid) + Reverse (bottom)
    const rw = 80, rh = 50;
    const rx = W - 12 - rw, ry = bottomY - rh;
    controlRects.joyRev = { x: rx, y: ry, w: rw, h: rh };
    g.fillStyle = touchInput.joyRev ? 'rgba(249,115,22,0.85)' : 'rgba(15,23,42,0.78)';
    g.strokeStyle = touchInput.joyRev ? '#fed7aa' : 'rgba(249,115,22,0.65)';
    g.lineWidth = 2;
    roundRectPath(g, rx, ry, rw, rh, 14);
    g.fill(); g.stroke();
    g.fillStyle = touchInput.joyRev ? '#0f172a' : '#fed7aa';
    g.font = 'bold 12.5px sans-serif';
    g.fillText('▼ 倒车', rx + rw / 2, ry + rh / 2 + 0.5);

    const fw = 80, fh = 68;
    const fx = rx, fy = ry - 8 - fh;
    controlRects.fork = { x: fx, y: fy, w: fw, h: fh };
    drawForkButton(g, fx, fy, fw, fh, p && p.carrying, canPick, canDrop);

    const bw = 80, bh = 50;
    const bx = rx, by = fy - 8 - bh;
    controlRects.boost = { x: bx, y: by, w: bw, h: bh };
    drawBoostButton(g, bx, by, bw, bh, clear, boosting);
  }
}

function drawBoostButton(g, x, y, w, h, clear, boosting) {
  g.fillStyle = boosting
    ? 'rgba(14,165,233,0.95)'
    : (clear ? 'rgba(2,132,199,0.78)' : 'rgba(15,23,42,0.62)');
  g.strokeStyle = boosting
    ? '#fef08a'
    : (clear ? '#38bdf8' : 'rgba(100,116,139,0.45)');
  g.lineWidth = boosting ? 2.5 : (clear ? 1.8 : 1.2);
  roundRectPath(g, x, y, w, h, 14);
  g.fill(); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = boosting ? '#fef08a' : (clear ? '#ffffff' : '#64748b');
  g.font = 'bold 13px sans-serif';
  g.fillText(boosting ? '⚡ 冲刺!' : (clear ? '⚡ 加速' : '⚡ 遇阻'), x + w / 2, y + h * 0.42);
  g.fillStyle = clear ? '#bae6fd' : '#64748b';
  g.font = 'bold 9px sans-serif';
  g.fillText(clear ? '按住直道冲' : '前方有障碍', x + w / 2, y + h * 0.76);
}

function drawForkButton(g, x, y, w, h, isCarrying, canPick, canDrop) {
  const glow = canDrop || canPick;
  g.fillStyle = canDrop ? 'rgba(22,163,74,0.92)' : (canPick ? 'rgba(14,116,144,0.92)' : 'rgba(245,158,11,0.86)');
  g.strokeStyle = glow ? '#ffffff' : '#fef08a';
  g.lineWidth = glow ? 2.5 : 1.8;
  roundRectPath(g, x, y, w, h, 18);
  g.fill(); g.stroke();
  g.fillStyle = glow ? '#ffffff' : '#0f172a';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 20px sans-serif';
  g.fillText(isCarrying ? '📥' : '📦', x + w / 2, y + h * 0.36);
  g.font = 'bold 12.5px sans-serif';
  g.fillText(isCarrying ? '卸货' : '叉货', x + w / 2, y + h * 0.72);
}

// =========================================================================
// MODALS (START / VIOLATION / SHIFT END / GAME OVER)
// =========================================================================
function drawBackdrop(g, W, H, alarmStrobe) {
  g.fillStyle = 'rgba(8, 12, 20, 0.84)';
  g.fillRect(0, 0, W, H);
  if (alarmStrobe) {
    const pulse = 0.14 + 0.18 * Math.abs(Math.sin(eng.state.beaconPhase * 2.4));
    g.fillStyle = 'rgba(220, 38, 38, ' + pulse + ')';
    g.fillRect(0, 0, W, H);
  }
}

function drawModalCard(g, W, H, layout, mw, mh, borderCol, useSafeTop) {
  const topAvail = useSafeTop ? layout.safeTop : layout.contentTopY;
  const botAvail = H - layout.bottomSafe - 10;
  const x = Math.round((W - mw) / 2);
  const y = Math.max(topAvail, Math.round(topAvail + (botAvail - topAvail - mh) / 2));

  const grad = g.createLinearGradient(x, y, x, y + mh);
  grad.addColorStop(0, '#172130');
  grad.addColorStop(1, '#0f172a');
  g.fillStyle = grad;
  g.strokeStyle = borderCol || 'rgba(148,163,184,0.32)';
  g.lineWidth = 1.6;
  roundRectPath(g, x, y, mw, mh, 16);
  g.fill(); g.stroke();
  return { x, y, w: mw, h: mh };
}

function drawStartModal(g, W, H, layout) {
  const { state } = eng;
  const ch = eng.getCurrentChar();
  const d = DIFFICULTIES[state.difficulty];
  const mw = Math.min(364, W - 20);
  const mh = 480;
  const m = drawModalCard(g, W, H, layout, mw, mh, 'rgba(250,204,21,0.35)', true);
  const pad = 13;
  const iw = mw - pad * 2;
  let cy = m.y + pad;

  // Header
  g.fillStyle = '#facc15';
  roundRectPath(g, m.x + pad, cy, 36, 36, 10);
  g.fill();
  g.font = 'bold 20px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('🚜', m.x + pad + 18, cy + 19);

  g.textAlign = 'left';
  g.fillStyle = '#ffffff';
  g.font = 'bold 15.5px sans-serif';
  g.fillText('分拨叉车大作战 · 计件挑战', m.x + pad + 44, cy + 11);
  g.fillStyle = '#94a3b8';
  g.font = '10.5px sans-serif';
  g.fillText('每卸对 1 票立赚 +¥10 · 选好角色立即发车！', m.x + pad + 44, cy + 29);
  cy += 42;

  // Ultra-compact 1-line gameplay quick flow strip
  g.fillStyle = 'rgba(56,189,248,0.14)';
  g.strokeStyle = 'rgba(56,189,248,0.42)';
  g.lineWidth = 1;
  roundRectPath(g, m.x + pad, cy, iw, 22, 8);
  g.fill(); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#bae6fd';
  g.font = 'bold 10px sans-serif';
  g.fillText('玩法：①蓝区点【📦叉货】→ ②亮灯库位点【📥卸货】→ ③直道按【⚡加速】', m.x + mw / 2, cy + 11.5, iw - 10);
  g.textAlign = 'left';
  cy += 29;

  // Character Picker Label
  g.fillStyle = '#94a3b8';
  g.font = 'bold 10.5px sans-serif';
  g.fillText('选择你的打工人角色（公平竞技 · 专属头像晒战绩）', m.x + pad, cy + 6);
  cy += 16;

  // 5 Avatar buttons
  const cGap = 5;
  const cw = Math.floor((iw - cGap * 4) / 5);
  const chH = 68;
  CHARACTERS.forEach((c, idx) => {
    const cx = m.x + pad + idx * (cw + cGap);
    const sel = c.id === state.characterId;
    g.fillStyle = sel ? 'rgba(250,204,21,0.16)' : 'rgba(30,41,59,0.78)';
    g.strokeStyle = sel ? c.accent : 'rgba(148,163,184,0.22)';
    g.lineWidth = sel ? 2 : 1.2;
    roundRectPath(g, cx, cy, cw, chH, 10);
    g.fill(); g.stroke();

    drawCharacterAvatar(g, c.id, cx + cw / 2, cy + 22, 17);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = sel ? '#ffffff' : '#cbd5e1';
    g.font = 'bold 10.5px sans-serif';
    g.fillText(c.name, cx + cw / 2, cy + 48);
    g.fillStyle = sel ? '#fef08a' : '#94a3b8';
    g.font = '8.5px sans-serif';
    g.fillText(c.shortTag, cx + cw / 2, cy + 60);

    addBtn(cx, cy, cw, chH, () => eng.setCharacter(c.id));
  });
  cy += chH + 8;

  // Hero Worker ID Card
  const heroH = 74;
  g.fillStyle = 'rgba(30,41,59,0.88)';
  g.strokeStyle = ch.accent;
  g.lineWidth = 1.4;
  roundRectPath(g, m.x + pad, cy, iw, heroH, 10);
  g.fill(); g.stroke();
  g.fillStyle = ch.accent;
  g.fillRect(m.x + pad, cy + 6, 4, heroH - 12);

  g.save();
  g.strokeStyle = ch.accent;
  g.lineWidth = 2;
  g.beginPath(); g.arc(m.x + pad + 32, cy + heroH / 2, 23, 0, Math.PI * 2); g.stroke();
  drawCharacterAvatar(g, ch.id, m.x + pad + 32, cy + heroH / 2, 21.5);
  g.restore();

  const textX = m.x + pad + 62;
  const textMaxW = iw - 70;
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = ch.accent;
  g.font = 'bold 11.5px sans-serif';
  g.fillText(ch.name + ' · ' + ch.title, textX, cy + 16);

  // Job ID tag
  const tagTxt = '工号 ' + ch.jobId;
  g.font = 'bold 9.5px sans-serif';
  const tw = g.measureText(tagTxt).width + 12;
  g.fillStyle = 'rgba(250,204,21,0.14)';
  g.strokeStyle = ch.accent;
  g.lineWidth = 1;
  roundRectPath(g, m.x + mw - pad - tw - 6, cy + 8, tw, 16, 8);
  g.fill(); g.stroke();
  g.fillStyle = ch.accent;
  g.textAlign = 'center';
  g.fillText(tagTxt, m.x + mw - pad - tw / 2 - 6, cy + 16.5);

  g.textAlign = 'left';
  g.fillStyle = '#cbd5e1';
  g.font = '10px sans-serif';
  const bioLines = wrapTextLines(g, ch.bio, textMaxW).slice(0, 3);
  bioLines.forEach((line, li) => {
    g.fillText(line, textX, cy + 34 + li * 14);
  });
  cy += heroH + 8;

  // Best record bar
  const bestH = 30;
  g.fillStyle = 'rgba(250,204,21,0.12)';
  g.strokeStyle = 'rgba(250,204,21,0.38)';
  g.lineWidth = 1.2;
  roundRectPath(g, m.x + pad, cy, iw, bestH, 9);
  g.fill(); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#fef08a';
  g.font = 'bold 11.5px sans-serif';
  g.fillText('🏆 ' + d.name + ' · 本机最高工资', m.x + pad + 10, cy + bestH / 2);
  g.textAlign = 'right';
  g.fillStyle = '#facc15';
  g.font = 'bold 13px sans-serif';
  g.fillText('¥' + eng.getBestMoney(), m.x + mw - pad - 10, cy + bestH / 2);
  cy += bestH + 8;

  // Shift Difficulty selector
  g.textAlign = 'left';
  g.fillStyle = '#94a3b8';
  g.font = 'bold 10.5px sans-serif';
  g.fillText('选择作业班次（场景难度）', m.x + pad, cy + 5);
  cy += 15;

  const dGap = 6;
  const dw = Math.floor((iw - dGap * 2) / 3);
  const dh = 44;
  ['day', 'night', 'd11'].forEach((id, idx) => {
    const item = DIFFICULTIES[id];
    const dx = m.x + pad + idx * (dw + dGap);
    const sel = state.difficulty === id;
    g.fillStyle = sel ? 'rgba(250,204,21,0.16)' : 'rgba(30,41,59,0.78)';
    g.strokeStyle = sel ? item.accent : 'rgba(148,163,184,0.22)';
    g.lineWidth = sel ? 2 : 1.2;
    roundRectPath(g, dx, cy, dw, dh, 9);
    g.fill(); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = sel ? '#ffffff' : '#e2e8f0';
    g.font = 'bold 12.5px sans-serif';
    g.fillText(item.name, dx + dw / 2, cy + 16);
    g.fillStyle = '#94a3b8';
    g.font = '9.5px sans-serif';
    g.fillText(item.desc, dx + dw / 2, cy + 33);
    addBtn(dx, cy, dw, dh, () => eng.setDifficulty(id));
  });
  cy += dh + 8;

  // Shift Duration selector
  g.textAlign = 'left';
  g.fillStyle = '#94a3b8';
  g.font = 'bold 10.5px sans-serif';
  g.fillText('选择班次时长', m.x + pad, cy + 5);
  cy += 15;

  DURATIONS.forEach((item, idx) => {
    const dx = m.x + pad + idx * (dw + dGap);
    const sel = state.shiftDuration === item.sec;
    g.fillStyle = sel ? 'rgba(250,204,21,0.16)' : 'rgba(30,41,59,0.78)';
    g.strokeStyle = sel ? '#facc15' : 'rgba(148,163,184,0.22)';
    g.lineWidth = sel ? 2 : 1.2;
    roundRectPath(g, dx, cy, dw, dh, 9);
    g.fill(); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = sel ? '#fef08a' : '#e2e8f0';
    g.font = 'bold 12.5px sans-serif';
    g.fillText(item.label, dx + dw / 2, cy + 16);
    g.fillStyle = '#94a3b8';
    g.font = '9.5px sans-serif';
    g.fillText(item.desc, dx + dw / 2, cy + 33);
    addBtn(dx, cy, dw, dh, () => eng.setShiftDuration(item.sec));
  });
  cy += dh + 11;

  // Primary Start Button
  const btnH = 44;
  const bGrad = g.createLinearGradient(m.x + pad, cy, m.x + mw - pad, cy + btnH);
  bGrad.addColorStop(0, '#facc15');
  bGrad.addColorStop(1, '#f59e0b');
  g.fillStyle = bGrad;
  roundRectPath(g, m.x + pad, cy, iw, btnH, 11);
  g.fill();
  g.fillStyle = '#0f172a';
  g.font = 'bold 15.5px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('打卡上班 · 限时开赚', m.x + mw / 2, cy + btnH / 2 + 0.5);
  addBtn(m.x + pad, cy, iw, btnH, eng.startGame);
}

function drawViolationModal(g, W, H, layout) {
  const { state } = eng;
  const ev = state.currentTemptation || TEMPTATION_EVENTS[0];
  const mw = Math.min(354, W - 24);
  const mh = 312;
  const m = drawModalCard(g, W, H, layout, mw, mh, '#ef4444');
  const pad = 14;
  const iw = mw - pad * 2;
  let cy = m.y + pad;

  // Header
  g.fillStyle = '#dc2626';
  roundRectPath(g, m.x + pad, cy, 38, 38, 10);
  g.fill();
  g.font = 'bold 20px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('🚨', m.x + pad + 19, cy + 20);

  g.textAlign = 'left';
  g.fillStyle = '#ffffff';
  g.font = 'bold 15.5px sans-serif';
  g.fillText('违规次数过多（已扣满 10 分）', m.x + pad + 46, cy + 12);
  g.fillStyle = '#fca5a5';
  g.font = '10.5px sans-serif';
  g.fillText('车载监控已自动锁车，等待设备解锁需耗时 3 秒', m.x + pad + 46, cy + 30);
  cy += 48;

  // Rant Banner
  const rantH = 62;
  g.fillStyle = 'rgba(127,29,29,0.52)';
  g.strokeStyle = 'rgba(248,113,113,0.65)';
  g.lineWidth = 1.4;
  roundRectPath(g, m.x + pad, cy, iw, rantH, 10);
  g.fill(); g.stroke();
  g.fillStyle = '#fecaca';
  g.font = 'bold 11.5px sans-serif';
  const rLines = wrapTextLines(g, '💬 司机破防吐槽：“' + state.violationRant + '”', iw - 20).slice(0, 3);
  rLines.forEach((ln, idx) => g.fillText(ln, m.x + pad + 10, cy + 16 + idx * 16));
  cy += rantH + 12;

  // Choice 1: Fast-forward 3s Device Unlock
  const chH = 68;
  g.fillStyle = 'rgba(14,116,144,0.34)';
  g.strokeStyle = '#38bdf8';
  g.lineWidth = 2;
  roundRectPath(g, m.x + pad, cy, iw, chH, 12);
  g.fill(); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.font = 'bold 15px sans-serif';
  g.fillText('🔓 等待设备解锁（3秒）', m.x + mw / 2, cy + 24);
  g.fillStyle = '#bae6fd';
  g.font = '11px sans-serif';
  g.fillText('自动快进 3 秒解锁耗时 · 违规清零立刻复工', m.x + mw / 2, cy + 47);
  addBtn(m.x + pad, cy, iw, chH, eng.chooseUnlockFastForward);
  cy += chH + 10;

  // Choice 2: Random 6-in-1 Temptation Trap
  g.fillStyle = 'rgba(154,52,18,0.34)';
  g.strokeStyle = '#f97316';
  g.lineWidth = 2;
  roundRectPath(g, m.x + pad, cy, iw, chH, 12);
  g.fill(); g.stroke();
  g.fillStyle = '#fed7aa';
  g.font = 'bold 14.5px sans-serif';
  g.fillText(ev.btnTitle, m.x + mw / 2, cy + 24);
  g.fillStyle = '#cbd5e1';
  g.font = '11px sans-serif';
  g.fillText(ev.btnDesc, m.x + mw / 2, cy + 47);
  addBtn(m.x + pad, cy, iw, chH, eng.chooseTemptation);
}

function drawShiftEndModal(g, W, H, layout) {
  const { state } = eng;
  const ch = eng.getCurrentChar();
  const d = DIFFICULTIES[state.difficulty];
  const mw = Math.min(358, W - 22);
  const mh = 398;
  const m = drawModalCard(g, W, H, layout, mw, mh, ch.accent);
  const pad = 14;
  const iw = mw - pad * 2;
  let cy = m.y + pad;

  // Avatar + Header
  g.save();
  g.strokeStyle = ch.accent;
  g.lineWidth = 2.2;
  g.beginPath(); g.arc(m.x + pad + 22, cy + 22, 22, 0, Math.PI * 2); g.stroke();
  drawCharacterAvatar(g, ch.id, m.x + pad + 22, cy + 22, 20.5);
  g.restore();

  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.font = 'bold 16px sans-serif';
  g.fillText('🏁 下班打卡 · 工资结算', m.x + pad + 52, cy + 13);
  g.fillStyle = '#94a3b8';
  g.font = '10.5px sans-serif';
  g.fillText(ch.name + ' · ' + d.name + ' · ' + (state.shiftDuration / 60) + '分钟班次', m.x + pad + 52, cy + 32);
  cy += 52;

  // Big Wage Display Box
  g.fillStyle = 'rgba(30,41,59,0.8)';
  g.strokeStyle = 'rgba(250,204,21,0.45)';
  g.lineWidth = 1.6;
  roundRectPath(g, m.x + pad, cy, iw, 114, 14);
  g.fill(); g.stroke();

  g.textAlign = 'center';
  g.fillStyle = '#94a3b8';
  g.font = 'bold 11px sans-serif';
  g.fillText(state.isNewRecord ? '🎉 恭喜刷新本机最高工资纪录！' : '本班净赚计件工资', m.x + mw / 2, cy + 18);
  g.fillStyle = '#facc15';
  g.font = 'bold 46px sans-serif';
  g.fillText('¥' + state.money, m.x + mw / 2, cy + 58);
  g.fillStyle = '#4ade80';
  g.font = 'bold 12.5px sans-serif';
  g.fillText(getRankTitle(state.money, state.shiftDuration), m.x + mw / 2, cy + 96);
  cy += 124;

  // 3 Stats cells
  const sGap = 7;
  const sw = Math.floor((iw - sGap * 2) / 3);
  const stats = [
    { v: String(state.deliveredCount), k: '完成流向(票)', c: '#38bdf8' },
    { v: String(state.totalCollisions), k: '累计碰撞(次)', c: state.totalCollisions > 5 ? '#f87171' : '#4ade80' },
    { v: '¥' + Math.max(eng.getBestMoney(), state.money), k: '本机最高', c: '#facc15' }
  ];
  stats.forEach((st, idx) => {
    const sx = m.x + pad + idx * (sw + sGap);
    g.fillStyle = 'rgba(15,23,42,0.82)';
    g.strokeStyle = 'rgba(148,163,184,0.22)';
    g.lineWidth = 1;
    roundRectPath(g, sx, cy, sw, 56, 10);
    g.fill(); g.stroke();
    g.fillStyle = st.c;
    g.font = 'bold 19px sans-serif';
    g.fillText(st.v, sx + sw / 2, cy + 22);
    g.fillStyle = '#94a3b8';
    g.font = '10px sans-serif';
    g.fillText(st.k, sx + sw / 2, cy + 43);
  });
  cy += 68;

  // Native WeChat Share Row
  const halfW = Math.floor((iw - 8) / 2);
  g.fillStyle = 'rgba(22,163,74,0.26)';
  g.strokeStyle = '#4ade80';
  g.lineWidth = 1.6;
  roundRectPath(g, m.x + pad, cy, halfW, 42, 10);
  g.fill(); g.stroke();
  g.fillStyle = '#bbf7d0';
  g.font = 'bold 12.5px sans-serif';
  g.fillText('📤 炫耀战绩发群', m.x + pad + halfW / 2, cy + 21.5);
  addBtn(m.x + pad, cy, halfW, 42, () => eng.shareToWeChat(false));

  const rx = m.x + pad + halfW + 8;
  g.fillStyle = 'rgba(56,189,248,0.22)';
  g.strokeStyle = '#38bdf8';
  roundRectPath(g, rx, cy, halfW, 42, 10);
  g.fill(); g.stroke();
  g.fillStyle = '#bae6fd';
  g.fillText('📸 查看战绩长图', rx + halfW / 2, cy + 21.5);
  addBtn(rx, cy, halfW, 42, () => eng.previewPosterInWeChat(false));
  cy += 52;

  // Replay + Menu row
  const replayW = Math.floor(iw * 0.66);
  const menuW = iw - replayW - 8;
  const bGrad = g.createLinearGradient(m.x + pad, cy, m.x + pad + replayW, cy + 44);
  bGrad.addColorStop(0, '#facc15');
  bGrad.addColorStop(1, '#f59e0b');
  g.fillStyle = bGrad;
  roundRectPath(g, m.x + pad, cy, replayW, 44, 11);
  g.fill();
  g.fillStyle = '#0f172a';
  g.font = 'bold 14.5px sans-serif';
  g.fillText('再跑一班 · 冲击高薪', m.x + pad + replayW / 2, cy + 22.5);
  addBtn(m.x + pad, cy, replayW, 44, eng.startGame);

  const mx = m.x + pad + replayW + 8;
  g.fillStyle = 'rgba(30,41,59,0.9)';
  g.strokeStyle = 'rgba(148,163,184,0.4)';
  g.lineWidth = 1.4;
  roundRectPath(g, mx, cy, menuW, 44, 11);
  g.fill(); g.stroke();
  g.fillStyle = '#e2e8f0';
  g.font = 'bold 13px sans-serif';
  g.fillText('换角色', mx + menuW / 2, cy + 22.5);
  addBtn(mx, cy, menuW, 44, eng.showMenu);
}

function drawGameOverModal(g, W, H, layout) {
  const { state } = eng;
  const ev = state.currentTemptation || TEMPTATION_EVENTS[0];
  const mw = Math.min(358, W - 22);
  const mh = 408;
  const m = drawModalCard(g, W, H, layout, mw, mh, '#ef4444');
  const pad = 14;
  const iw = mw - pad * 2;
  let cy = m.y + pad;

  // Header
  g.fillStyle = '#dc2626';
  roundRectPath(g, m.x + pad, cy, 40, 40, 10);
  g.fill();
  g.font = 'bold 22px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ev.icon, m.x + pad + 20, cy + 21);

  g.textAlign = 'left';
  g.fillStyle = '#fecaca';
  g.font = 'bold 15px sans-serif';
  g.fillText(ev.title, m.x + pad + 48, cy + 13);
  g.fillStyle = '#fca5a5';
  g.font = '10.5px sans-serif';
  g.fillText(ev.sub, m.x + pad + 48, cy + 31);
  cy += 50;

  // Alarm Narrative Box
  const boxH = 114;
  g.fillStyle = 'rgba(127,29,29,0.52)';
  g.strokeStyle = '#ef4444';
  g.lineWidth = 1.6;
  roundRectPath(g, m.x + pad, cy, iw, boxH, 12);
  g.fill(); g.stroke();

  g.fillStyle = '#fef08a';
  g.font = 'bold 12.5px sans-serif';
  g.fillText(ev.alarmHead, m.x + pad + 10, cy + 20);
  g.fillStyle = '#fee2e2';
  g.font = '11px sans-serif';
  const bodyLines = wrapTextLines(g, ev.alarmBody, iw - 20).slice(0, 4);
  bodyLines.forEach((ln, idx) => g.fillText(ln, m.x + pad + 10, cy + 42 + idx * 17));
  cy += boxH + 12;

  // 3 Voided Stats
  const sGap = 7;
  const sw = Math.floor((iw - sGap * 2) / 3);
  const stats = [
    { v: '¥' + state.money, k: '已赚(作废)', c: '#f87171' },
    { v: String(state.deliveredCount), k: '完成流向(票)', c: '#e2e8f0' },
    { v: String(state.totalCollisions), k: '累计碰撞(次)', c: '#fbbf24' }
  ];
  stats.forEach((st, idx) => {
    const sx = m.x + pad + idx * (sw + sGap);
    g.fillStyle = 'rgba(15,23,42,0.82)';
    g.strokeStyle = 'rgba(248,113,113,0.35)';
    g.lineWidth = 1;
    roundRectPath(g, sx, cy, sw, 56, 10);
    g.fill(); g.stroke();
    g.textAlign = 'center';
    g.fillStyle = st.c;
    g.font = 'bold 19px sans-serif';
    g.fillText(st.v, sx + sw / 2, cy + 22);
    g.fillStyle = '#94a3b8';
    g.font = '10px sans-serif';
    g.fillText(st.k, sx + sw / 2, cy + 43);
  });
  cy += 68;

  // Native WeChat Share Row
  const halfW = Math.floor((iw - 8) / 2);
  g.fillStyle = 'rgba(239,68,68,0.24)';
  g.strokeStyle = '#f87171';
  g.lineWidth = 1.6;
  roundRectPath(g, m.x + pad, cy, halfW, 42, 10);
  g.fill(); g.stroke();
  g.fillStyle = '#fecaca';
  g.font = 'bold 12.5px sans-serif';
  g.fillText('📤 晒翻车发微信群', m.x + pad + halfW / 2, cy + 21.5);
  addBtn(m.x + pad, cy, halfW, 42, () => eng.shareToWeChat(true));

  const rx = m.x + pad + halfW + 8;
  g.fillStyle = 'rgba(56,189,248,0.22)';
  g.strokeStyle = '#38bdf8';
  roundRectPath(g, rx, cy, halfW, 42, 10);
  g.fill(); g.stroke();
  g.fillStyle = '#bae6fd';
  g.fillText('📸 翻车通报长图', rx + halfW / 2, cy + 21.5);
  addBtn(rx, cy, halfW, 42, () => eng.previewPosterInWeChat(true));
  cy += 52;

  // Restart + Menu row
  const replayW = Math.floor(iw * 0.66);
  const menuW = iw - replayW - 8;
  const bGrad = g.createLinearGradient(m.x + pad, cy, m.x + pad + replayW, cy + 44);
  bGrad.addColorStop(0, '#facc15');
  bGrad.addColorStop(1, '#f59e0b');
  g.fillStyle = bGrad;
  roundRectPath(g, m.x + pad, cy, replayW, 44, 11);
  g.fill();
  g.fillStyle = '#0f172a';
  g.font = 'bold 14.5px sans-serif';
  g.fillText('换个马甲重新上岗', m.x + pad + replayW / 2, cy + 22.5);
  addBtn(m.x + pad, cy, replayW, 44, eng.startGame);

  const mx = m.x + pad + replayW + 8;
  g.fillStyle = 'rgba(30,41,59,0.9)';
  g.strokeStyle = 'rgba(148,163,184,0.4)';
  g.lineWidth = 1.4;
  roundRectPath(g, mx, cy, menuW, 44, 11);
  g.fill(); g.stroke();
  g.fillStyle = '#e2e8f0';
  g.font = 'bold 13px sans-serif';
  g.fillText('换角色', mx + menuW / 2, cy + 22.5);
  addBtn(mx, cy, menuW, 44, eng.showMenu);
}

// =========================================================================
// MAIN UI RENDER & MULTI-TOUCH ROUTER
// =========================================================================
function renderUI(ctx, W, H, metrics) {
  hitButtons = [];
  const layout = computeLayout(W, H, metrics);
  const { state } = eng;

  if (state.phase !== 'menu') {
    drawTopHUD(ctx, W, layout);
  }

  if (state.phase === 'playing') {
    drawCargoCard(ctx, W, layout);
    drawTelemetryAndBadges(ctx, W, layout);
    drawToastsAndPrompt(ctx, W, layout);
    drawTouchControls(ctx, W, layout);
  } else if (state.phase === 'menu') {
    drawBackdrop(ctx, W, H, false);
    drawStartModal(ctx, W, H, layout);
  } else if (state.phase === 'violation') {
    drawBackdrop(ctx, W, H, false);
    drawViolationModal(ctx, W, H, layout);
  } else if (state.phase === 'shiftEnd') {
    drawBackdrop(ctx, W, H, false);
    drawShiftEndModal(ctx, W, H, layout);
  } else if (state.phase === 'gameover') {
    drawBackdrop(ctx, W, H, true);
    drawGameOverModal(ctx, W, H, layout);
  }
}

function getTouchPos(t) {
  return {
    x: t.clientX !== undefined ? t.clientX : t.pageX,
    y: t.clientY !== undefined ? t.clientY : t.pageY
  };
}

function updateSteerFromX(x) {
  const r = controlRects.steer;
  if (!r) return;
  const maxD = r.w / 2 - 24;
  const raw = clamp((x - (r.x + r.w / 2)) / maxD, -1, 1);
  eng.touchInput.steerAxis = Math.abs(raw) < 0.08 ? 0 : raw;
}

function updateThrottleFromY(y) {
  const r = controlRects.throttle;
  if (!r) return;
  const maxD = r.h / 2 - 22;
  const raw = clamp(((r.y + r.h / 2) - y) / maxD, -1, 1);
  eng.touchInput.throttleAxis = Math.abs(raw) < 0.09 ? 0 : raw;
}

function updateJoyFromXY(x, y) {
  const j = controlRects.joy;
  if (!j) return;
  const maxD = j.r - 18;
  let dx = x - j.cx, dy = y - j.cy;
  const d = Math.hypot(dx, dy);
  if (d > maxD) { dx = (dx / d) * maxD; dy = (dy / d) * maxD; }
  eng.touchInput.joyX = dx / maxD;
  eng.touchInput.joyY = dy / maxD;
}

function handleTouchStart(e) {
  sfx.unlockAudio();
  const list = e.changedTouches || [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    const id = t.identifier;
    const pos = getTouchPos(t);

    // 1) Check modal & HUD tap buttons (reverse order = topmost first)
    let hitUI = false;
    for (let bi = hitButtons.length - 1; bi >= 0; bi--) {
      if (inRect(pos.x, pos.y, hitButtons[bi])) {
        hitButtons[bi].onTap();
        hitUI = true;
        break;
      }
    }
    if (hitUI || eng.state.phase !== 'playing') continue;

    // 2) Check playing touch controls (with generous padding for thumb comfort!)
    if (controlRects.boost && inRect(pos.x, pos.y, controlRects.boost)) {
      if (eng.state.corridorClear) {
        boostTouchId = id;
        eng.touchInput.boost = true;
      } else {
        eng.showToast('❗ 前方有障碍，通道通畅才能加速！', 'warn');
      }
      continue;
    }
    if (controlRects.fork && inRect(pos.x, pos.y, controlRects.fork)) {
      eng.handleForkAction();
      continue;
    }
    if (controlRects.horn && inRect(pos.x, pos.y, controlRects.horn)) {
      eng.triggerHorn();
      continue;
    }
    if (controlRects.joyRev && inRect(pos.x, pos.y, controlRects.joyRev)) {
      revTouchId = id;
      eng.touchInput.joyRev = true;
      continue;
    }
    if (controlRects.steer) {
      const sr = controlRects.steer;
      const padRect = { x: sr.x - 10, y: sr.y - 12, w: sr.w + 20, h: sr.h + 24 };
      if (steerTouchId === null && inRect(pos.x, pos.y, padRect)) {
        steerTouchId = id;
        updateSteerFromX(pos.x);
        continue;
      }
    }
    if (controlRects.throttle) {
      const tr = controlRects.throttle;
      const padRect = { x: tr.x - 10, y: tr.y - 14, w: tr.w + 20, h: tr.h + 28 };
      if (throttleTouchId === null && inRect(pos.x, pos.y, padRect)) {
        throttleTouchId = id;
        updateThrottleFromY(pos.y);
        continue;
      }
    }
    if (controlRects.joy) {
      const j = controlRects.joy;
      if (joyTouchId === null && Math.hypot(pos.x - j.cx, pos.y - j.cy) <= j.r + 22) {
        joyTouchId = id;
        updateJoyFromXY(pos.x, pos.y);
        continue;
      }
    }
  }
}

function handleTouchMove(e) {
  if (eng.state.phase !== 'playing') return;
  const list = e.changedTouches || [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    const id = t.identifier;
    const pos = getTouchPos(t);
    if (id === steerTouchId) updateSteerFromX(pos.x);
    else if (id === throttleTouchId) updateThrottleFromY(pos.y);
    else if (id === joyTouchId) updateJoyFromXY(pos.x, pos.y);
  }
}

function handleTouchEnd(e) {
  const list = e.changedTouches || [];
  for (let i = 0; i < list.length; i++) {
    const id = list[i].identifier;
    if (id === steerTouchId) { steerTouchId = null; eng.touchInput.steerAxis = 0; }
    if (id === throttleTouchId) { throttleTouchId = null; eng.touchInput.throttleAxis = 0; }
    if (id === joyTouchId) { joyTouchId = null; eng.touchInput.joyX = 0; eng.touchInput.joyY = 0; }
    if (id === revTouchId) { revTouchId = null; eng.touchInput.joyRev = false; }
    if (id === boostTouchId) { boostTouchId = null; eng.touchInput.boost = false; }
  }
}

module.exports = {
  computeLayout,
  renderUI,
  handleTouchStart,
  handleTouchMove,
  handleTouchEnd
};
