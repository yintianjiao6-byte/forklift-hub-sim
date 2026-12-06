'use strict';

const {
  CHARACTERS, CHAR_MAP, DIFFICULTIES, TEMPTATION_EVENTS,
  roundRectPath, drawHazardStripe, getRankTitle
} = require('./config');

// Hand-crafted vector-style Canvas cartoon portrait renderer (zero external images!)
function drawCharacterAvatar(g, charId, cx, cy, r) {
  const ch = CHAR_MAP[charId] || CHARACTERS[0];
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.clip();

  const bg = g.createRadialGradient(cx, cy - r * 0.25, r * 0.1, cx, cy, r);
  bg.addColorStop(0, ch.bg1);
  bg.addColorStop(1, ch.bg2);
  g.fillStyle = bg;
  g.fillRect(cx - r, cy - r, r * 2, r * 2);

  g.fillStyle = ch.accent;
  g.globalAlpha = 0.12;
  g.beginPath();
  g.arc(cx, cy - r * 0.18, r * 0.72, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;

  const u = r / 50;

  if (charId === 'sasa') {
    g.fillStyle = '#1e1b4b';
    g.beginPath();
    g.moveTo(cx + 16 * u, cy - 16 * u);
    g.quadraticCurveTo(cx + 42 * u, cy - 12 * u, cx + 38 * u, cy + 20 * u);
    g.quadraticCurveTo(cx + 26 * u, cy + 12 * u, cx + 20 * u, cy + 2 * u);
    g.closePath();
    g.fill();
    g.fillStyle = '#f472b6';
    g.beginPath();
    g.arc(cx + 20 * u, cy - 12 * u, 4.5 * u, 0, Math.PI * 2);
    g.fill();
  }

  const shirtColor = charId === 'xiaoma' ? '#1d4ed8' : (charId === 'sasa' ? '#1f2937' : (charId === 'laopao' ? '#334155' : '#0f172a'));
  g.fillStyle = shirtColor;
  g.beginPath();
  g.ellipse(cx, cy + 44 * u, 36 * u, 24 * u, 0, Math.PI, Math.PI * 2);
  g.fill();

  if (charId === 'xiaoma') {
    g.strokeStyle = 'rgba(147,197,253,0.45)';
    g.lineWidth = 1.6 * u;
    for (let px = -24; px <= 24; px += 8) {
      g.beginPath();
      g.moveTo(cx + px * u, cy + 22 * u);
      g.lineTo(cx + px * u, cy + 50 * u);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx - 32 * u, cy + 36 * u);
    g.lineTo(cx + 32 * u, cy + 36 * u);
    g.stroke();
  }

  g.fillStyle = ch.vestColor;
  g.beginPath();
  g.moveTo(cx - 28 * u, cy + 52 * u);
  g.lineTo(cx - 21 * u, cy + 23 * u);
  g.lineTo(cx - 9 * u, cy + 23 * u);
  g.lineTo(cx - 6 * u, cy + 52 * u);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(cx + 28 * u, cy + 52 * u);
  g.lineTo(cx + 21 * u, cy + 23 * u);
  g.lineTo(cx + 9 * u, cy + 23 * u);
  g.lineTo(cx + 6 * u, cy + 52 * u);
  g.closePath();
  g.fill();

  g.fillStyle = '#e2e8f0';
  g.fillRect(cx - 24 * u, cy + 34 * u, 16 * u, 4 * u);
  g.fillRect(cx + 8 * u, cy + 34 * u, 16 * u, 4 * u);

  const skin = charId === 'sasa' ? '#fde2d2' : (charId === 'xiaoma' ? '#fce5d4' : (charId === 'laopao' ? '#eab68a' : '#f7cfa8'));
  g.fillStyle = skin;
  g.fillRect(cx - 7 * u, cy + 14 * u, 14 * u, 14 * u);
  g.beginPath();
  g.arc(cx - 21 * u, cy + 2 * u, 5.5 * u, 0, Math.PI * 2);
  g.arc(cx + 21 * u, cy + 2 * u, 5.5 * u, 0, Math.PI * 2);
  g.fill();

  if (charId === 'baibai') {
    g.strokeStyle = '#34d399';
    g.lineWidth = 4 * u;
    g.beginPath();
    g.arc(cx, cy + 24 * u, 15 * u, 0.2, Math.PI - 0.2);
    g.stroke();
    g.fillStyle = '#0f172a';
    roundRectPath(g, cx - 19 * u, cy + 24 * u, 7 * u, 11 * u, 3 * u);
    g.fill();
    roundRectPath(g, cx + 12 * u, cy + 24 * u, 7 * u, 11 * u, 3 * u);
    g.fill();
  }

  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(cx, cy + 1 * u, 21.5 * u, 22.5 * u, 0, 0, Math.PI * 2);
  g.fill();

  if (charId === 'laopao') {
    g.fillStyle = 'rgba(51,65,85,0.28)';
    g.beginPath();
    g.arc(cx, cy + 6 * u, 18.5 * u, 0.18 * Math.PI, 0.82 * Math.PI);
    g.fill();
  }

  if (charId === 'sasa' || charId === 'dazhuang') {
    g.fillStyle = charId === 'sasa' ? 'rgba(244,114,182,0.34)' : 'rgba(249,115,22,0.22)';
    g.beginPath();
    g.ellipse(cx - 12 * u, cy + 6 * u, 5 * u, 3 * u, 0, 0, Math.PI * 2);
    g.ellipse(cx + 12 * u, cy + 6 * u, 5 * u, 3 * u, 0, 0, Math.PI * 2);
    g.fill();
  }

  if (charId === 'sasa') {
    g.fillStyle = '#1e1b4b';
    g.beginPath();
    g.moveTo(cx - 22 * u, cy - 4 * u);
    g.quadraticCurveTo(cx - 14 * u, cy - 17 * u, cx - 2 * u, cy - 9 * u);
    g.quadraticCurveTo(cx + 12 * u, cy - 17 * u, cx + 22 * u, cy - 4 * u);
    g.lineTo(cx + 22 * u, cy - 16 * u);
    g.lineTo(cx - 22 * u, cy - 16 * u);
    g.closePath();
    g.fill();
  } else if (charId === 'baibai') {
    g.fillStyle = '#c4b5fd';
    g.beginPath();
    g.moveTo(cx - 22 * u, cy - 6 * u);
    g.lineTo(cx - 10 * u, cy - 1 * u);
    g.lineTo(cx - 3 * u, cy - 8 * u);
    g.lineTo(cx + 7 * u, cy - 1 * u);
    g.lineTo(cx + 22 * u, cy - 8 * u);
    g.lineTo(cx + 20 * u, cy - 19 * u);
    g.lineTo(cx - 20 * u, cy - 19 * u);
    g.closePath();
    g.fill();
  } else if (charId === 'xiaoma') {
    g.fillStyle = '#1e293b';
    g.fillRect(cx - 21 * u, cy - 13 * u, 4 * u, 9 * u);
    g.fillRect(cx + 17 * u, cy - 13 * u, 4 * u, 9 * u);
  } else if (charId === 'laopao') {
    g.fillStyle = '#64748b';
    g.fillRect(cx - 21 * u, cy - 12 * u, 4 * u, 11 * u);
    g.fillRect(cx + 17 * u, cy - 12 * u, 4 * u, 11 * u);
  }

  if (charId === 'laopao') {
    g.fillStyle = '#0f172a';
    g.strokeStyle = '#f59e0b';
    g.lineWidth = 1.6 * u;
    roundRectPath(g, cx - 17 * u, cy - 6 * u, 15 * u, 10 * u, 3.5 * u);
    g.fill(); g.stroke();
    roundRectPath(g, cx + 2 * u, cy - 6 * u, 15 * u, 10 * u, 3.5 * u);
    g.fill(); g.stroke();
    g.beginPath();
    g.moveTo(cx - 2 * u, cy - 2 * u);
    g.lineTo(cx + 2 * u, cy - 2 * u);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 1.5 * u;
    g.beginPath();
    g.moveTo(cx - 14 * u, cy - 3 * u); g.lineTo(cx - 9 * u, cy + 1 * u);
    g.moveTo(cx + 5 * u, cy - 3 * u); g.lineTo(cx + 10 * u, cy + 1 * u);
    g.stroke();
  } else {
    g.strokeStyle = '#1e293b';
    g.lineWidth = (charId === 'dazhuang' ? 3.2 : 2.1) * u;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - 13 * u, cy - 7 * u); g.lineTo(cx - 5 * u, cy - (charId === 'baibai' ? 6 : 8) * u);
    g.moveTo(cx + 5 * u, cy - (charId === 'baibai' ? 6 : 8) * u); g.lineTo(cx + 13 * u, cy - 7 * u);
    g.stroke();

    g.fillStyle = '#0f172a';
    if (charId === 'baibai') {
      g.fillRect(cx - 12 * u, cy - 2 * u, 7 * u, 3.2 * u);
      g.fillRect(cx + 5 * u, cy - 2 * u, 7 * u, 3.2 * u);
    } else {
      g.beginPath();
      g.arc(cx - 8.5 * u, cy - 1 * u, (charId === 'sasa' ? 3.4 : 2.9) * u, 0, Math.PI * 2);
      g.arc(cx + 8.5 * u, cy - 1 * u, (charId === 'sasa' ? 3.4 : 2.9) * u, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(cx - 7.5 * u, cy - 2.1 * u, 1.1 * u, 0, Math.PI * 2);
      g.arc(cx + 9.5 * u, cy - 2.1 * u, 1.1 * u, 0, Math.PI * 2);
      g.fill();
    }

    if (charId === 'sasa') {
      g.strokeStyle = '#0f172a';
      g.lineWidth = 1.6 * u;
      g.beginPath();
      g.moveTo(cx - 12 * u, cy - 2 * u); g.lineTo(cx - 15 * u, cy - 4 * u);
      g.moveTo(cx + 12 * u, cy - 2 * u); g.lineTo(cx + 15 * u, cy - 4 * u);
      g.stroke();
    }

    if (charId === 'xiaoma') {
      g.strokeStyle = '#0f172a';
      g.lineWidth = 2.4 * u;
      g.fillStyle = 'rgba(224,242,254,0.28)';
      roundRectPath(g, cx - 16 * u, cy - 6.5 * u, 13.5 * u, 10.5 * u, 2.5 * u);
      g.fill(); g.stroke();
      roundRectPath(g, cx + 2.5 * u, cy - 6.5 * u, 13.5 * u, 10.5 * u, 2.5 * u);
      g.fill(); g.stroke();
      g.beginPath();
      g.moveTo(cx - 2.5 * u, cy - 1.5 * u);
      g.lineTo(cx + 2.5 * u, cy - 1.5 * u);
      g.stroke();
    }
  }

  g.strokeStyle = '#7c2d12';
  g.lineWidth = 2.2 * u;
  g.lineCap = 'round';
  if (charId === 'dazhuang') {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(cx, cy + 8.5 * u, 7.5 * u, 0.08 * Math.PI, 0.92 * Math.PI);
    g.closePath();
    g.fill(); g.stroke();
  } else if (charId === 'sasa') {
    g.strokeStyle = '#be185d';
    g.beginPath();
    g.arc(cx, cy + 7.5 * u, 6.5 * u, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
  } else if (charId === 'baibai') {
    g.beginPath();
    g.moveTo(cx - 5 * u, cy + 11 * u);
    g.quadraticCurveTo(cx + 2 * u, cy + 12 * u, cx + 8 * u, cy + 7.5 * u);
    g.stroke();
  } else if (charId === 'laopao') {
    g.fillStyle = '#334155';
    g.beginPath();
    g.ellipse(cx, cy + 8 * u, 9 * u, 2.8 * u, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.beginPath();
    g.moveTo(cx - 4.5 * u, cy + 12 * u);
    g.quadraticCurveTo(cx, cy + 14.5 * u, cx + 5.5 * u, cy + 11 * u);
    g.stroke();
  } else {
    g.beginPath();
    g.moveTo(cx - 6 * u, cy + 10.5 * u);
    g.quadraticCurveTo(cx + 1 * u, cy + 13.5 * u, cx + 7 * u, cy + 9 * u);
    g.stroke();
  }

  g.fillStyle = ch.helmetColor;
  g.beginPath();
  g.arc(cx, cy - 11 * u, 24 * u, Math.PI, Math.PI * 2);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(15,23,42,0.55)';
  g.lineWidth = 1.6 * u;
  g.stroke();

  g.fillStyle = 'rgba(255,255,255,0.28)';
  roundRectPath(g, cx - 5 * u, cy - 35 * u, 10 * u, 18 * u, 4 * u);
  g.fill();

  g.fillStyle = ch.helmetColor;
  if (charId === 'baibai') {
    roundRectPath(g, cx - 22 * u, cy - 14 * u, 49 * u, 6 * u, 3 * u);
  } else {
    roundRectPath(g, cx - 27 * u, cy - 14 * u, 54 * u, 6.2 * u, 3 * u);
  }
  g.fill();
  g.strokeStyle = 'rgba(15,23,42,0.5)';
  g.stroke();

  if (charId === 'sasa') {
    g.fillStyle = '#0f172a';
    g.fillRect(cx - 23 * u, cy - 22 * u, 46 * u, 4.5 * u);
    g.fillStyle = '#38bdf8';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.6 * u;
    roundRectPath(g, cx - 15 * u, cy - 25 * u, 13 * u, 9 * u, 4 * u);
    g.fill(); g.stroke();
    roundRectPath(g, cx + 2 * u, cy - 25 * u, 13 * u, 9 * u, 4 * u);
    g.fill(); g.stroke();
  }

  g.restore();
}

// =========================================================================
// DYNAMIC 5:4 (500x400) WECHAT SHARE CARD FOR wx.shareAppMessage
// =========================================================================
function createShareCard(state, isAlarm) {
  if (typeof wx === 'undefined' || typeof wx.createCanvas !== 'function') return '';
  const sc = wx.createCanvas();
  sc.width = 500;
  sc.height = 400;
  const g = sc.getContext('2d');
  const ch = CHAR_MAP[state.characterId] || CHARACTERS[0];
  const cfg = DIFFICULTIES[state.difficulty] || DIFFICULTIES.night;
  const themeCol = isAlarm ? '#ef4444' : ch.accent;

  const grad = g.createLinearGradient(0, 0, 0, 400);
  grad.addColorStop(0, isAlarm ? '#2b0b12' : '#0f172a');
  grad.addColorStop(1, '#090d14');
  g.fillStyle = grad;
  g.fillRect(0, 0, 500, 400);
  drawHazardStripe(g, 0, 0, 500, 14);
  drawHazardStripe(g, 0, 386, 500, 14);

  // Header badge + Character Avatar
  g.save();
  g.strokeStyle = themeCol;
  g.lineWidth = 4;
  g.beginPath(); g.arc(82, 86, 42, 0, Math.PI * 2); g.stroke();
  drawCharacterAvatar(g, ch.id, 82, 86, 39);
  g.restore();

  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.font = 'bold 26px sans-serif';
  g.fillText(ch.name + ' · ' + ch.title, 140, 64);
  g.fillStyle = themeCol;
  g.font = 'bold 17px sans-serif';
  g.fillText('工号 ' + ch.jobId + '  |  分拨叉车大作战', 140, 96);
  g.fillStyle = '#94a3b8';
  g.font = '15px sans-serif';
  g.fillText(cfg.name + ' · ' + (state.shiftDuration / 60) + '分钟班次', 140, 122);

  // Main Result Box
  g.fillStyle = isAlarm ? 'rgba(127,29,29,0.52)' : 'rgba(30,41,59,0.82)';
  g.strokeStyle = themeCol;
  g.lineWidth = 3;
  roundRectPath(g, 28, 148, 444, 152, 18);
  g.fill(); g.stroke();

  g.textAlign = 'center';
  if (isAlarm) {
    const ev = state.currentTemptation || TEMPTATION_EVENTS[0];
    g.fillStyle = '#fecaca';
    g.font = 'bold 24px sans-serif';
    g.fillText(ev.icon + ' ' + ev.title, 250, 188);
    g.fillStyle = '#f87171';
    g.font = 'bold 42px sans-serif';
    g.fillText('¥' + state.money + ' (已作废)', 250, 238);
    g.fillStyle = '#fed7aa';
    g.font = '16px sans-serif';
    g.fillText('原因：' + ev.btnTitle, 250, 278);
  } else {
    g.fillStyle = '#94a3b8';
    g.font = 'bold 16px sans-serif';
    g.fillText('本班净赚计件工资（卸完 ' + state.deliveredCount + ' 票）', 250, 178);
    g.fillStyle = '#facc15';
    g.font = 'bold 64px sans-serif';
    g.fillText('¥' + state.money, 250, 232);
    g.fillStyle = '#4ade80';
    g.font = 'bold 18px sans-serif';
    g.fillText(getRankTitle(state.money, state.shiftDuration), 250, 278);
  }

  // Bottom CTA bar
  g.fillStyle = 'rgba(15,23,42,0.92)';
  g.strokeStyle = 'rgba(250,204,21,0.45)';
  g.lineWidth = 2;
  roundRectPath(g, 28, 316, 444, 54, 14);
  g.fill(); g.stroke();
  g.fillStyle = '#fde047';
  g.font = 'bold 18px sans-serif';
  g.fillText(isAlarm ? '点开帮我报仇，看看你能撑几分钟 👉' : '敢不敢点开选个角色，挑战我的工资单 👉', 250, 343);

  try {
    return sc.toTempFilePathSync({
      x: 0, y: 0, width: 500, height: 400,
      destWidth: 500, destHeight: 400, fileType: 'png'
    });
  } catch (_) {
    return '';
  }
}

// =========================================================================
// VERTICAL 750x1040 POSTER FOR wx.previewImage (Long-press to save/forward)
// =========================================================================
function createPosterImage(state, isAlarm) {
  if (typeof wx === 'undefined' || typeof wx.createCanvas !== 'function') return '';
  const pc = wx.createCanvas();
  pc.width = 750;
  pc.height = 1040;
  const g = pc.getContext('2d');
  const ch = CHAR_MAP[state.characterId] || CHARACTERS[0];
  const cfg = DIFFICULTIES[state.difficulty] || DIFFICULTIES.night;
  const themeCol = isAlarm ? '#ef4444' : ch.accent;

  const grad = g.createLinearGradient(0, 0, 0, 1040);
  grad.addColorStop(0, isAlarm ? '#2a0c12' : '#0f172a');
  grad.addColorStop(1, '#090d14');
  g.fillStyle = grad;
  g.fillRect(0, 0, 750, 1040);
  drawHazardStripe(g, 0, 0, 750, 22);
  drawHazardStripe(g, 0, 1018, 750, 22);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = isAlarm ? 'rgba(239,68,68,0.22)' : 'rgba(250,204,21,0.16)';
  g.strokeStyle = themeCol;
  g.lineWidth = 3;
  roundRectPath(g, 175, 48, 400, 50, 25);
  g.fill(); g.stroke();
  g.fillStyle = isAlarm ? '#fca5a5' : themeCol;
  g.font = 'bold 24px sans-serif';
  g.fillText(isAlarm ? '🚨 分拨中心违纪通报' : '🏁 分拨中心计件工资单', 375, 73);

  g.save();
  g.strokeStyle = themeCol;
  g.lineWidth = 5;
  g.beginPath(); g.arc(136, 176, 52, 0, Math.PI * 2); g.stroke();
  drawCharacterAvatar(g, ch.id, 136, 176, 49);
  g.restore();

  g.textAlign = 'left';
  g.fillStyle = '#ffffff';
  g.font = 'bold 36px sans-serif';
  g.fillText(ch.name + ' · ' + ch.title, 208, 152);
  g.fillStyle = themeCol;
  g.font = 'bold 22px sans-serif';
  g.fillText('工号 ' + ch.jobId + '  |  分拨叉车大作战', 208, 194);
  g.fillStyle = '#94a3b8';
  g.font = '19px sans-serif';
  g.fillText(cfg.name + ' · ' + (state.shiftDuration / 60) + '分钟班次 · 公平竞技', 208, 226);

  g.textAlign = 'center';
  g.fillStyle = isAlarm ? 'rgba(127,29,29,0.45)' : 'rgba(30,41,59,0.75)';
  g.strokeStyle = themeCol;
  g.lineWidth = 4;
  roundRectPath(g, 54, 260, 642, 304, 24);
  g.fill(); g.stroke();

  if (isAlarm) {
    const ev = state.currentTemptation || TEMPTATION_EVENTS[0];
    g.font = 'bold 64px sans-serif';
    g.fillText(ev.icon, 375, 326);
    g.fillStyle = '#fecaca';
    g.font = 'bold 34px sans-serif';
    g.fillText(ev.title, 375, 398);
    g.fillStyle = '#f87171';
    g.font = 'bold 50px sans-serif';
    g.fillText('¥' + state.money + ' (已作废)', 375, 468);
    g.fillStyle = '#fed7aa';
    g.font = '21px sans-serif';
    g.fillText('原因：' + ev.btnTitle, 375, 524);
  } else {
    g.fillStyle = '#94a3b8';
    g.font = 'bold 23px sans-serif';
    g.fillText('本班净赚计件工资', 375, 310);
    g.fillStyle = '#facc15';
    g.font = 'bold 114px sans-serif';
    g.fillText('¥' + state.money, 375, 412);
    g.fillStyle = '#4ade80';
    g.font = 'bold 29px sans-serif';
    g.fillText(getRankTitle(state.money, state.shiftDuration), 375, 508);
  }

  const stats = [
    { k: '作业班次', v: cfg.shortName, c: '#38bdf8' },
    { k: '卸完流向', v: state.deliveredCount + ' 票', c: '#facc15' },
    { k: '累计碰撞', v: state.totalCollisions + ' 次', c: state.totalCollisions > 5 ? '#f87171' : '#4ade80' }
  ];
  stats.forEach((st, idx) => {
    const bx = 54 + idx * 222;
    g.fillStyle = 'rgba(30,41,59,0.85)';
    g.strokeStyle = 'rgba(148,163,184,0.3)';
    g.lineWidth = 2;
    roundRectPath(g, bx, 594, 198, 122, 18);
    g.fill(); g.stroke();
    g.fillStyle = st.c;
    g.font = 'bold 34px sans-serif';
    g.fillText(st.v, bx + 99, 642);
    g.fillStyle = '#94a3b8';
    g.font = '19px sans-serif';
    g.fillText(st.k, bx + 99, 686);
  });

  g.fillStyle = 'rgba(15,23,42,0.9)';
  g.strokeStyle = themeCol;
  g.lineWidth = 2.5;
  roundRectPath(g, 54, 744, 642, 94, 18);
  g.fill(); g.stroke();
  g.fillStyle = '#fed7aa';
  g.font = 'bold 22px sans-serif';
  g.fillText(isAlarm ? ch.alarmQuote : ch.posterQuote, 375, 791);

  g.fillStyle = 'rgba(30,41,59,0.78)';
  g.strokeStyle = 'rgba(250,204,21,0.45)';
  g.lineWidth = 2.5;
  roundRectPath(g, 54, 864, 642, 118, 20);
  g.fill(); g.stroke();
  g.fillStyle = '#facc15';
  g.font = 'bold 28px sans-serif';
  g.fillText('🚜 微信搜小游戏：分拨叉车大作战', 375, 906);
  g.fillStyle = '#cbd5e1';
  g.font = '20px sans-serif';
  g.fillText('白班/晚班/双十一 · 躲避红马甲队长 · 每卸一票 +¥10', 375, 948);

  try {
    return pc.toTempFilePathSync({
      x: 0, y: 0, width: 750, height: 1040,
      destWidth: 750, destHeight: 1040, fileType: 'png'
    });
  } catch (_) {
    return '';
  }
}

module.exports = {
  drawCharacterAvatar,
  createShareCard,
  createPosterImage
};
