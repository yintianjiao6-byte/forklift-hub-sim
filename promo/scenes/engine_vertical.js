(() => {
  'use strict';

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const W = 1080;
  const H = 1920;

  const TL = window.TIMELINE || {
    fps: 30,
    totalDuration: 32,
    scenes: [
      { id: 'hook', start: 0.4, duration: 5.5 },
      { id: 'map_rules', start: 5.9, duration: 7.0 },
      { id: 'dual_layer', start: 12.9, duration: 7.0 },
      { id: 'avoid_chaos', start: 19.9, duration: 7.2 },
      { id: 'cta', start: 27.1, duration: 5.5 }
    ],
    subtitles: []
  };

  // =========================================================================
  // 1. EXACT GAME FLOORPLAN (2360 x 1000) PRE-RENDERED TO OFFSCREEN CANVAS
  // =========================================================================
  const WORLD_W = 2360;
  const WORLD_H = 1000;
  const COL_W = 116;

  const ZONE_META = [
    { id: 'A', x: 110,  color: '#ef4444', dark: '#991b1b' },
    { id: 'B', x: 558,  color: '#3b82f6', dark: '#1e40af' },
    { id: 'C', x: 1006, color: '#10b981', dark: '#065f46' },
    { id: 'D', x: 1454, color: '#f59e0b', dark: '#92400e' },
    { id: 'E', x: 1902, color: '#a855f7', dark: '#581c87' }
  ];

  const ROW_SPECS = [
    { row: 0, y: 52,  h: 176, nums: ['01', '02', '03'] },
    { row: 1, y: 310, h: 130, nums: ['04', '05', '06'] },
    { row: 2, y: 522, h: 130, nums: ['07', '08', '09'] },
    { row: 3, y: 734, h: 214, nums: ['10', '11', '12'] }
  ];

  const H_AISLES = [
    { y: 228, h: 82, mid: 269 },
    { y: 440, h: 82, mid: 481 },
    { y: 652, h: 82, mid: 693 }
  ];
  const V_AISLES = [
    { x: 458,  w: 100, mid: 508 },
    { x: 906,  w: 100, mid: 956 },
    { x: 1354, w: 100, mid: 1404 },
    { x: 1802, w: 100, mid: 1852 }
  ];

  const STAGING_ZONES = [
    { id: 'WAIT-C', label: '待叉区', sub: 'C区北月台', x: 1006 + COL_W, y: 52,  w: COL_W * 2, h: 176, side: 'top' },
    { id: 'WAIT-B', label: '待叉区', sub: 'B区南月台', x: 558 + COL_W,  y: 734, w: COL_W * 2, h: 214, side: 'bottom' },
    { id: 'WAIT-D', label: '待叉区', sub: 'D区南月台', x: 1454 + COL_W, y: 734, w: COL_W * 2, h: 214, side: 'bottom' }
  ];

  const BAYS = [];
  const BAY_MAP = {};
  ZONE_META.forEach(z => {
    ROW_SPECS.forEach(r => {
      for (let c = 0; c < 3; c++) {
        const id = `${z.id}${r.nums[c]}`;
        if (['C02', 'C03', 'B11', 'B12', 'D11', 'D12'].includes(id)) continue;
        const bx = z.x + c * COL_W, by = r.y, bw = COL_W, bh = r.h;
        const b = { id, zone: z.id, color: z.color, dark: z.dark, x: bx, y: by, w: bw, h: bh,
                    solid: { x: bx + 6, y: by + 6, w: bw - 12, h: bh - 12 } };
        BAYS.push(b);
        BAY_MAP[id] = b;
      }
    });
  });

  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = WORLD_W;
  floorCanvas.height = WORLD_H;
  const fctx = floorCanvas.getContext('2d');

  function drawHazardStripe(g, x, y, w, h) {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#eab308'; g.fillRect(x, y, w, h);
    g.fillStyle = '#18181b';
    for (let sx = x - h; sx < x + w + h; sx += 16) {
      g.beginPath();
      g.moveTo(sx, y); g.lineTo(sx + 8, y);
      g.lineTo(sx + 8 - h, y + h); g.lineTo(sx - h, y + h);
      g.closePath(); g.fill();
    }
    g.restore();
  }

  function buildFloor() {
    const g = fctx;
    g.fillStyle = '#252e3a';
    g.fillRect(0, 0, WORLD_W, WORLD_H);

    g.strokeStyle = 'rgba(255,255,255,0.032)';
    g.lineWidth = 1;
    for (let x = 0; x <= WORLD_W; x += 58) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, WORLD_H); g.stroke(); }
    for (let y = 0; y <= WORLD_H; y += 58) { g.beginPath(); g.moveTo(0, y); g.lineTo(WORLD_W, y); g.stroke(); }

    // North & South Yellow 月台
    [0, 948].forEach(y => {
      g.fillStyle = '#facc15';
      g.fillRect(110, y, 2140, 52);
      g.strokeStyle = '#0f172a'; g.lineWidth = 2.5;
      g.strokeRect(110, y + 1, 2140, 50);
      drawHazardStripe(g, 110, y === 0 ? 45 : 948, 2140, 6);
      g.fillStyle = '#0f172a';
      g.font = '900 22px "PingFang SC", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      [284, 732, 1180, 1628, 2076].forEach(lx => g.fillText('月 台', lx, y === 0 ? 23 : 977));
    });

    // Left 办公室
    g.fillStyle = '#1e293b'; g.fillRect(0, 0, 110, WORLD_H);
    g.strokeStyle = '#475569'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 107, WORLD_H - 3);
    g.fillStyle = '#f8fafc'; g.font = '900 26px "PingFang SC", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('办', 55, 450); g.fillText('公', 55, 500); g.fillText('室', 55, 550);

    // Right 充电区
    g.fillStyle = '#162825'; g.fillRect(2250, 0, 110, WORLD_H);
    g.strokeStyle = '#10b981'; g.lineWidth = 3; g.strokeRect(2251.5, 1.5, 107, WORLD_H - 3);
    g.fillStyle = '#a7f3d0'; g.font = '900 26px "PingFang SC", sans-serif';
    g.fillText('充', 2305, 450); g.fillText('电', 2305, 500); g.fillText('区', 2305, 550);

    // Corridors
    g.save();
    g.fillStyle = 'rgba(15,23,42,0.22)';
    V_AISLES.forEach(v => g.fillRect(v.x, 52, v.w, 896));
    g.strokeStyle = 'rgba(250,204,21,0.38)';
    g.lineWidth = 2.2; g.setLineDash([16, 14]);
    V_AISLES.forEach(v => { g.beginPath(); g.moveTo(v.mid, 64); g.lineTo(v.mid, 936); g.stroke(); });
    H_AISLES.forEach(h => { g.beginPath(); g.moveTo(120, h.mid); g.lineTo(2240, h.mid); g.stroke(); });
    g.restore();

    // 通道 stencils
    g.fillStyle = 'rgba(255,255,255,0.24)';
    g.font = '800 17px "PingFang SC", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    ZONE_META.forEach(z => {
      const cx = z.x + COL_W * 1.5;
      H_AISLES.forEach((h, hi) => {
        if (!(z.id === 'C' && hi === 1)) g.fillText('通   道', cx, h.mid);
      });
    });

    // 3 待叉区
    STAGING_ZONES.forEach(sz => {
      g.fillStyle = 'rgba(56,189,248,0.18)';
      g.fillRect(sz.x, sz.y, sz.w, sz.h);
      g.strokeStyle = '#38bdf8'; g.lineWidth = 3.5;
      g.strokeRect(sz.x + 1.5, sz.y + 1.5, sz.w - 3, sz.h - 3);
      g.fillStyle = '#bae6fd';
      g.font = '900 24px "PingFang SC", sans-serif';
      const ly = sz.side === 'top' ? sz.y + 132 : sz.y + 52;
      g.fillText('待 叉 区', sz.x + sz.w / 2, ly);
      g.fillStyle = 'rgba(186,230,253,0.75)';
      g.font = '700 12px "PingFang SC", sans-serif';
      g.fillText(`(${sz.sub})`, sz.x + sz.w / 2, ly + 24);
    });
  }
  buildFloor();

  // =========================================================================
  // 2. HELPERS & GAME ENTITY RENDERERS
  // =========================================================================
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOut = t => {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };

  function samplePath(pts, progress) {
    const segs = [];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      segs.push({ a: pts[i], b: pts[i + 1], d, start: total });
      total += d;
    }
    const dist = clamp(progress, 0, 1) * total;
    for (const s of segs) {
      if (dist <= s.start + s.d || s === segs[segs.length - 1]) {
        const lt = s.d > 0 ? clamp((dist - s.start) / s.d, 0, 1) : 0;
        const x = lerp(s.a.x, s.b.x, lt);
        const y = lerp(s.a.y, s.b.y, lt);
        const ang = Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x);
        return { x, y, angle: ang };
      }
    }
    return { x: pts[0].x, y: pts[0].y, angle: 0 };
  }

  function drawBays(g, openBayId, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 9);
    for (const b of BAYS) {
      if (b.id === openBayId) {
        g.save();
        g.fillStyle = b.color;
        g.globalAlpha = 0.25 + pulse * 0.25;
        g.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
        g.globalAlpha = 1;
        g.strokeStyle = '#ffffff';
        g.lineWidth = 4;
        g.setLineDash([10, 6]);
        g.lineDashOffset = -t * 42;
        g.strokeRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
        g.setLineDash([]);
        g.fillStyle = '#fff';
        g.font = '900 26px ui-monospace, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(b.id, b.x + b.w / 2, b.y + b.h / 2 - 8);
        g.fillStyle = '#fef08a';
        g.font = '800 13px "PingFang SC", sans-serif';
        g.fillText('▼ 驶入卸货 ▼', b.x + b.w / 2, b.y + b.h / 2 + 18);
        g.restore();
      } else {
        const s = b.solid;
        g.fillStyle = 'rgba(0,0,0,0.34)'; g.fillRect(s.x + 4, s.y + 5, s.w, s.h);
        g.fillStyle = '#1e293b'; g.fillRect(s.x, s.y, s.w, s.h);
        g.fillStyle = b.color; g.fillRect(s.x, s.y, s.w, 6);
        const pad = 9, bw = (s.w - pad * 3) / 2, bh = (s.h - pad * 3 - 4) / 2;
        g.fillStyle = '#a87948'; g.fillRect(s.x + pad, s.y + 6 + pad, bw, bh);
        g.fillStyle = '#8b6138'; g.fillRect(s.x + pad * 2 + bw, s.y + 6 + pad, bw, bh);
        g.fillStyle = '#966c41'; g.fillRect(s.x + pad, s.y + 6 + pad * 2 + bh, bw, bh);
        g.fillStyle = '#b4824c'; g.fillRect(s.x + pad * 2 + bw, s.y + 6 + pad * 2 + bh, bw, bh);
        g.strokeStyle = 'rgba(250,204,21,0.42)'; g.lineWidth = 1.4;
        g.strokeRect(s.x + 0.7, s.y + 0.7, s.w - 1.4, s.h - 1.4);

        g.fillStyle = 'rgba(15,23,42,0.88)';
        g.fillRect(b.x + b.w / 2 - 26, b.y + b.h / 2 - 12, 52, 24);
        g.strokeStyle = b.color; g.lineWidth = 1.5;
        g.strokeRect(b.x + b.w / 2 - 26, b.y + b.h / 2 - 12, 52, 24);
        g.fillStyle = '#f8fafc';
        g.font = '900 14px ui-monospace, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(b.id, b.x + b.w / 2, b.y + b.h / 2 + 0.5);
      }
    }
  }

  function drawPallet(g, x, y, items, highlight = false, scale = 1) {
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    if (highlight) {
      g.strokeStyle = '#facc15'; g.lineWidth = 3;
      g.strokeRect(-20, -20, 40, 40);
    }
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-13, -12, 29, 29);
    g.fillStyle = '#926239'; g.fillRect(-15, -15, 30, 30);

    const bot = BAY_MAP[items[0]];
    const hasTop = items.length >= 2;
    const top = hasTop ? BAY_MAP[items[1]] : bot;

    g.fillStyle = bot.color; g.fillRect(-13, -13, 26, 26);
    g.strokeStyle = '#0f172a'; g.lineWidth = 1.2; g.strokeRect(-13, -13, 26, 26);

    if (!hasTop) {
      g.fillStyle = '#fff'; g.fillRect(-11, -7, 22, 14);
      g.fillStyle = bot.dark; g.font = '900 10.5px ui-monospace, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(bot.id, 0, 0.5);
    } else {
      g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(-8, -8, 20, 20);
      g.fillStyle = top.color; g.fillRect(-11, -12, 22, 20);
      g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.strokeRect(-11, -12, 22, 20);
      g.fillStyle = '#fff'; g.fillRect(-9.5, -8, 19, 12);
      g.fillStyle = top.dark; g.font = '900 9.5px ui-monospace, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(top.id, 0, -2);
      g.fillStyle = '#0f172a'; g.fillRect(-11, 8, 22, 5.5);
      g.fillStyle = '#fde047'; g.font = '800 6.5px ui-monospace, sans-serif';
      g.fillText('下:' + bot.id, 0, 10.8);
      g.fillStyle = '#facc15'; g.beginPath(); g.arc(12, -12, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0f172a'; g.font = '900 8.5px sans-serif';
      g.fillText('2', 12, -11.5);
    }
    g.restore();
  }

  function drawBlueSpot(g, x, y, angle, isPlayer) {
    const sx = x + Math.cos(angle) * 82;
    const sy = y + Math.sin(angle) * 82;
    const grad = g.createRadialGradient(sx, sy, 2, sx, sy, isPlayer ? 22 : 28);
    grad.addColorStop(0, isPlayer ? 'rgba(56,189,248,0.55)' : 'rgba(59,130,246,0.82)');
    grad.addColorStop(0.55, 'rgba(59,130,246,0.24)');
    grad.addColorStop(1, 'rgba(59,130,246,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(sx, sy, isPlayer ? 22 : 28, 0, Math.PI * 2); g.fill();
  }

  function drawForklift(g, { x, y, angle, color, isPlayer, carrying, invuln = false, steer = 0, label = '', horn = 0 }, t) {
    drawBlueSpot(g, x, y, angle, isPlayer);
    g.save();
    g.translate(x, y);
    g.rotate(angle);

    if (invuln) {
      g.save();
      g.strokeStyle = '#38bdf8'; g.lineWidth = 3; g.setLineDash([6, 4]);
      g.beginPath(); g.ellipse(4, 0, 36, 22, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
      g.globalAlpha = 0.56 + 0.4 * Math.sin(t * 22);
    }
    if (horn > 0) {
      g.strokeStyle = `rgba(250,204,21,${horn * 0.8})`; g.lineWidth = 3;
      g.beginPath(); g.arc(10, 0, 26 + (1 - horn) * 90, -0.9, 0.9); g.stroke();
    }

    g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(-21, -12, 42, 28);
    g.fillStyle = '#cbd5e1';
    g.fillRect(16, -9.5, 24, 4.2); g.fillRect(16, 5.3, 24, 4.2);
    g.fillStyle = '#0f172a';
    g.fillRect(6, -15.5, 11.5, 4.8); g.fillRect(6, 10.7, 11.5, 4.8);
    [-11.8, 11.8].forEach(wy => {
      g.save(); g.translate(-14, wy); g.rotate(-steer * 0.7);
      g.fillStyle = '#0f172a'; g.fillRect(-4.8, -2.5, 9.6, 5); g.restore();
    });

    g.fillStyle = isPlayer ? '#facc15' : color;
    g.beginPath(); g.roundRect(-23, -13.5, 39, 27, [10, 4, 4, 10]); g.fill();
    g.strokeStyle = '#0f172a'; g.lineWidth = 1.6; g.stroke();

    g.fillStyle = '#1e293b'; g.fillRect(13, -12.5, 5, 25); g.fillRect(-10, -9.5, 20, 19);
    g.fillStyle = isPlayer ? '#22c55e' : '#38bdf8';
    g.beginPath(); g.ellipse(-3, 0, 5.2, 7.2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-2, 0, 4.4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(15,23,42,0.85)'; g.lineWidth = 1.8; g.strokeRect(-11, -10.5, 22, 21);

    const fl = 0.5 + 0.5 * Math.sin(t * 9 + (isPlayer ? 0 : x * 0.03));
    g.fillStyle = `rgba(249,115,22,${0.45 + fl * 0.55})`;
    g.beginPath(); g.arc(-9, 0, 3.6, 0, Math.PI * 2); g.fill();

    if (carrying && carrying.length > 0) drawPallet(g, 31, 0, carrying, false, 1.06);
    g.restore();

    if (!isPlayer && label) {
      g.save();
      g.fillStyle = 'rgba(15,23,42,0.85)'; g.fillRect(x - 19, y - 30, 38, 14);
      g.fillStyle = '#e2e8f0'; g.font = '800 10px ui-monospace, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, x, y - 23);
      g.restore();
    }
  }

  function drawWorker(g, x, y, angle, name, vest, t) {
    g.save();
    g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(2, 3, 9, 7, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.rotate(angle);
    const swing = Math.sin(t * 8) * 3;
    g.fillStyle = '#334155'; g.fillRect(-3 + swing, -8, 5, 4); g.fillRect(-3 - swing, 4, 5, 4);
    g.fillStyle = vest; g.beginPath(); g.ellipse(0, 0, 6.5, 9, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#0f172a'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = '#facc15'; g.beginPath(); g.arc(1.5, 0, 5, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = 'rgba(15,23,42,0.82)'; g.fillRect(-24, -24, 48, 13);
    g.fillStyle = '#e2e8f0'; g.font = '700 9px "PingFang SC", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, 0, -17.5);
    g.restore();
  }

  function drawBurst(g, x, y, progress, color, count = 16) {
    if (progress <= 0 || progress >= 1) return;
    g.save();
    g.globalAlpha = 1 - progress;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.3;
      const r = 12 + progress * (55 + (i % 3) * 22);
      g.fillStyle = i % 2 === 0 ? color : '#ffffff';
      g.beginPath();
      g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 3.5 * (1 - progress * 0.5), 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function drawWorldBubble(g, x, y, text, isRant = true) {
    g.save();
    g.font = '900 13px "PingFang SC", sans-serif';
    const w = Math.min(310, g.measureText(text).width + 24);
    const h = 28;
    g.fillStyle = isRant ? 'rgba(127, 29, 29, 0.96)' : 'rgba(15, 23, 42, 0.94)';
    g.strokeStyle = isRant ? '#f87171' : '#facc15';
    g.lineWidth = 2;
    g.beginPath(); g.roundRect(x - w / 2, y - h, w, h, 9); g.fill(); g.stroke();
    g.fillStyle = isRant ? '#fecaca' : '#fef08a';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, x, y - h / 2, w - 14);
    g.restore();
  }

  // =========================================================================
  // 3. PHONE GAME VIEWPORT & IN-GAME HUD OVERLAY
  // =========================================================================
  const STAGE = { x: 40, y: 278, w: 1000, h: 1030, r: 28 };

  function drawGameViewport(t, opts) {
    const {
      camX, camY, camZoom,
      openBayId, player, ais = [], workers = [], staticPallets = [],
      bursts = [], floatText = null, bubble = null,
      hudTimer = '02:48', hudMoney = '¥0', hudViol = '0/10', violDanger = false,
      cargoItems = null, pressedBtns = {}, showPinDiagram = false,
      modalMode = null, // null | 'violation' | 'alarm'
      alarmProgress = 0
    } = opts;

    ctx.save();
    // Viewport shadow & neon industrial frame
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 32;
    ctx.fillStyle = '#0f151f';
    ctx.beginPath(); ctx.roundRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h, STAGE.r); ctx.fill();
    ctx.shadowBlur = 0;

    // Clip to viewport
    ctx.beginPath(); ctx.roundRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h, STAGE.r); ctx.clip();

    // Inner World Transform
    ctx.save();
    ctx.translate(STAGE.x + STAGE.w / 2, STAGE.y + STAGE.h / 2 + 24);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -camY);

    ctx.drawImage(floorCanvas, 0, 0);
    drawBays(ctx, openBayId, t);

    // Optional 「品」字形 glowing connection overlay in Scene 2!
    if (showPinDiagram) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 7);
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 8;
      ctx.setLineDash([20, 14]);
      ctx.beginPath();
      ctx.moveTo(1238, 140); // C北待叉区
      ctx.lineTo(790, 840);  // B南待叉区
      ctx.lineTo(1686, 840); // D南待叉区
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);

      // Big badge in center of triangle
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(1020, 445, 436, 76, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#38bdf8'; ctx.font = '900 32px "PingFang SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('「品」字形 3 待叉区 · 贴月台', 1238, 483);
      ctx.restore();
    }

    staticPallets.forEach(sp => drawPallet(ctx, sp.x, sp.y, sp.items, sp.hl));
    workers.forEach(w => drawWorker(ctx, w.x, w.y, w.angle, w.name, w.vest, t));
    ais.forEach(ai => drawForklift(ctx, ai, t));
    if (player) {
      drawForklift(ctx, player, t);
      if (bubble) drawWorldBubble(ctx, player.x, player.y - 46, bubble.text, bubble.isRant);
    }
    bursts.forEach(b => drawBurst(ctx, b.x, b.y, b.p, b.color));
    if (floatText) {
      ctx.save();
      ctx.font = '900 22px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = '#0f172a';
      ctx.strokeText(floatText.text, floatText.x, floatText.y);
      ctx.fillStyle = floatText.color;
      ctx.fillText(floatText.text, floatText.x, floatText.y);
      ctx.restore();
    }
    ctx.restore();

    // ---- In-Game Top HUD Bar inside Viewport ----
    ctx.fillStyle = 'rgba(16, 23, 34, 0.94)';
    ctx.fillRect(STAGE.x, STAGE.y, STAGE.w, 82);
    ctx.strokeStyle = 'rgba(148,163,184,0.25)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(STAGE.x, STAGE.y + 82); ctx.lineTo(STAGE.x + STAGE.w, STAGE.y + 82); ctx.stroke();

    // Brand badge
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.roundRect(STAGE.x + 20, STAGE.y + 18, 46, 46, 10); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.font = '900 25px "PingFang SC", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('叉', STAGE.x + 43, STAGE.y + 42);

    ctx.fillStyle = '#f8fafc'; ctx.font = '900 22px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('分拨中心 · 班次挑战', STAGE.x + 78, STAGE.y + 42);

    // 3 Stat chips
    drawHudChip(STAGE.x + 430, STAGE.y + 14, 165, 54, '班次倒计时', hudTimer, '#f8fafc', false);
    drawHudChip(STAGE.x + 610, STAGE.y + 14, 165, 54, '计件工资', hudMoney, '#facc15', false);
    drawHudChip(STAGE.x + 790, STAGE.y + 14, 185, 54, '违规扣分', hudViol, violDanger ? '#fca5a5' : '#4ade80', violDanger);

    // ---- Cargo Stack Card (Top-Left inside viewport) ----
    if (cargoItems) {
      const cx = STAGE.x + 20, cy = STAGE.y + 98, cw = 300, ch = cargoItems.length === 2 ? 150 : 104;
      ctx.fillStyle = 'rgba(16, 23, 34, 0.92)';
      ctx.strokeStyle = BAY_MAP[cargoItems[cargoItems.length - 1]].color;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 14); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#94a3b8'; ctx.font = '800 16px "PingFang SC", sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('📦 货叉托盘', cx + 14, cy + 24);
      ctx.fillStyle = '#facc15'; ctx.font = '800 14px "PingFang SC", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(cargoItems.length === 2 ? '双层(先上后下)' : '单流向', cx + cw - 14, cy + 24);

      for (let i = cargoItems.length - 1, row = 0; i >= 0; i--, row++) {
        const b = BAY_MAP[cargoItems[i]];
        const isTop = (i === cargoItems.length - 1);
        const ry = cy + 44 + row * 48;
        ctx.fillStyle = isTop ? 'rgba(250,204,21,0.16)' : 'rgba(30,41,59,0.75)';
        ctx.strokeStyle = isTop ? '#facc15' : 'rgba(148,163,184,0.25)';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.roundRect(cx + 12, ry, cw - 24, 40, 9); ctx.fill(); ctx.stroke();

        ctx.fillStyle = b.color;
        ctx.beginPath(); ctx.roundRect(cx + 20, ry + 7, 54, 26, 6); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '900 17px ui-monospace, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.id, cx + 47, ry + 20);

        ctx.fillStyle = isTop ? '#fef08a' : '#94a3b8';
        ctx.font = '800 16px "PingFang SC", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(isTop ? (cargoItems.length === 2 ? '🔼 先卸 +¥10' : '🎯 目标 +¥10') : '🔽 后卸 +¥10', cx + cw - 22, ry + 20);
      }
    }

    // ---- Translucent Mobile Touch Controls Overlay at Bottom of Viewport ----
    if (!modalMode) {
      drawTouchDeck(pressedBtns);
    }

    // ---- Violation / Alarm Modal Overlay (Scene 4 climax!) ----
    if (modalMode === 'violation') {
      ctx.fillStyle = 'rgba(8, 12, 20, 0.78)';
      ctx.fillRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h);
      const mx = STAGE.x + 110, my = STAGE.y + 230, mw = 780, mh = 510;
      ctx.fillStyle = '#151e2c';
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 24); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#fff'; ctx.font = '900 34px "PingFang SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🚨 违规次数过多（已扣满 10 分）', mx + mw / 2, my + 62);

      // Rant box
      ctx.fillStyle = 'rgba(127, 29, 29, 0.65)';
      ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(mx + 34, my + 108, mw - 68, 96, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fecaca'; ctx.font = '900 24px "PingFang SC", sans-serif';
      ctx.fillText('💬 “mlgb，总部领导傻逼！”', mx + mw / 2, my + 142);
      ctx.fillText('“通道留这么窄还天天扣老子分！”', mx + mw / 2, my + 178);

      // Choice 1: Rest 3s
      ctx.fillStyle = 'rgba(14, 116, 144, 0.35)';
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(mx + 34, my + 240, 340, 150, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 27px "PingFang SC", sans-serif';
      ctx.fillText('😮‍💨 休息一下(3秒)', mx + 204, my + 298);
      ctx.fillStyle = '#bae6fd'; ctx.font = '700 18px "PingFang SC", sans-serif';
      ctx.fillText('违规清零继续赚钱', mx + 204, my + 344);

      // Choice 2: Temptation trap!
      ctx.fillStyle = 'rgba(154, 52, 18, 0.48)';
      ctx.strokeStyle = '#f97316'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.roundRect(mx + 406, my + 240, 340, 150, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef08a'; ctx.font = '900 26px "PingFang SC", sans-serif';
      ctx.fillText('🚬 忍不了，来一根', mx + 576, my + 292);
      ctx.fillStyle = '#fed7aa'; ctx.font = '700 17px "PingFang SC", sans-serif';
      ctx.fillText('或 📱刷红果 / 😏撩小姐姐', mx + 576, my + 340);

      // Animated warning tag
      ctx.fillStyle = '#f87171'; ctx.font = '900 22px "PingFang SC", sans-serif';
      ctx.fillText('👇 千万别手欠点右边！👇', mx + mw / 2, my + 448);
    } else if (modalMode === 'alarm') {
      const flash = 0.35 + 0.55 * Math.abs(Math.sin(t * 16));
      ctx.fillStyle = `rgba(220, 38, 38, ${flash * 0.65})`;
      ctx.fillRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h);

      const mx = STAGE.x + 100, my = STAGE.y + 250, mw = 800, mh = 460;
      ctx.fillStyle = 'rgba(20, 10, 14, 0.94)';
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 26); ctx.fill(); ctx.stroke();

      ctx.font = '900 66px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🔥🚨🔥', mx + mw / 2, my + 86);
      ctx.fillStyle = '#fecaca'; ctx.font = '900 42px "PingFang SC", sans-serif';
      ctx.fillText('触发烟感报警 · 游戏结束！', mx + mw / 2, my + 178);
      ctx.fillStyle = '#facc15'; ctx.font = '800 26px "PingFang SC", sans-serif';
      ctx.fillText('安保拎着灭火器冲过来了！', mx + mw / 2, my + 256);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 22px "PingFang SC", sans-serif';
      ctx.fillText('抽烟 / 刷红果短剧 / 撩叉车小姐姐 = 当场吊销工牌', mx + mw / 2, my + 332);
      ctx.fillStyle = '#f87171'; ctx.font = '900 26px "PingFang SC", sans-serif';
      ctx.fillText('本班计件工资全部泡汤！', mx + mw / 2, my + 398);
    }

    ctx.restore();

    // Outer viewport border
    ctx.strokeStyle = modalMode === 'alarm' ? '#ef4444' : 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h, STAGE.r); ctx.stroke();
  }

  function drawHudChip(x, y, w, h, label, value, color, danger) {
    ctx.fillStyle = danger ? 'rgba(127,29,29,0.72)' : 'rgba(30,41,59,0.92)';
    ctx.strokeStyle = danger ? '#ef4444' : 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + 16);
    ctx.fillStyle = color; ctx.font = '900 24px ui-monospace, sans-serif';
    ctx.fillText(value, x + w / 2, y + 39);
  }

  function drawTouchDeck(pressed) {
    const by = STAGE.y + STAGE.h - 115;
    const drawBtn = (x, y, w, h, text, active, accent = '#facc15') => {
      ctx.fillStyle = active ? `${accent}44` : 'rgba(15,23,42,0.72)';
      ctx.strokeStyle = active ? accent : 'rgba(148,163,184,0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = active ? '#fff' : '#e2e8f0';
      ctx.font = '900 22px "PingFang SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, x + w / 2, y + h / 2);
    };
    // Left steering + horn
    drawBtn(STAGE.x + 26, by, 92, 92, '◀', pressed.left);
    drawBtn(STAGE.x + 132, by, 92, 92, '▶', pressed.right);
    drawBtn(STAGE.x + 26, by - 66, 92, 52, '📢鸣笛', pressed.horn, '#38bdf8');
    // Right pedals + fork
    drawBtn(STAGE.x + STAGE.w - 234, by, 108, 92, '📦叉/卸', pressed.fork, '#22c55e');
    drawBtn(STAGE.x + STAGE.w - 114, by - 96, 88, 86, '▲前进', pressed.fwd, '#22c55e');
    drawBtn(STAGE.x + STAGE.w - 114, by + 6, 88, 86, '▼倒车', pressed.rev, '#ef4444');
  }

  // =========================================================================
  // 4. TOP HEADER, BOTTOM RULE CARDS & SYNCED SUBTITLES
  // =========================================================================
  function drawBackground(t) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#0b111c');
    grad.addColorStop(1, '#111827');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle diagonal industrial caution stripes at very top edge
    drawHazardStripe(ctx, 0, 0, W, 14);
  }

  function drawTopHeader(tag, title, subtitle, accent = '#facc15', enter = 1) {
    const slideY = (1 - easeOut(enter)) * -28;
    ctx.save();
    ctx.globalAlpha = clamp(enter * 1.4, 0, 1);
    ctx.translate(0, slideY);

    // Pill tag
    ctx.font = '900 24px "PingFang SC", sans-serif';
    const tw = ctx.measureText(tag).width + 44;
    ctx.fillStyle = accent + '24';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, 48, tw, 48, 24); ctx.fill(); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(tag, W / 2, 72);

    // Big punchy title
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 58px "PingFang SC", sans-serif';
    ctx.fillText(title, W / 2, 162);

    // Sub line
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 27px "PingFang SC", sans-serif';
    ctx.fillText(subtitle, W / 2, 226);
    ctx.restore();
  }

  function drawRuleCards(cards, enter = 1) {
    const y0 = 1344;
    const gap = 20;
    const cardW = (W - 80 - gap * (cards.length - 1)) / cards.length;
    const cardH = 196;

    cards.forEach((c, idx) => {
      const localE = easeOut(clamp((enter - idx * 0.12) * 1.6, 0, 1));
      const cx = 40 + idx * (cardW + gap);
      const cy = y0 + (1 - localE) * 32;
      ctx.save();
      ctx.globalAlpha = localE;
      ctx.fillStyle = 'rgba(22, 32, 48, 0.94)';
      ctx.strokeStyle = c.color || 'rgba(250,204,21,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(cx, cy, cardW, cardH, 20); ctx.fill(); ctx.stroke();

      ctx.fillStyle = c.color || '#facc15';
      ctx.font = '900 32px "PingFang SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.title, cx + cardW / 2, cy + 56);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 24px "PingFang SC", sans-serif';
      const lines = c.desc.split('\n');
      lines.forEach((ln, li) => {
        ctx.fillText(ln, cx + cardW / 2, cy + 114 + li * 34);
      });
      ctx.restore();
    });
  }

  function drawSubtitle(t) {
    const sub = TL.subtitles.find(s => t >= s.start && t <= s.end + 0.15);
    if (!sub) return;

    const text = sub.text;
    ctx.save();
    ctx.font = '900 38px "PingFang SC", sans-serif';
    // Wrap if longer than 940px
    const maxW = 940;
    const lines = [];
    let cur = '';
    for (const ch of text) {
      if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) {
        lines.push(cur); cur = ch;
      } else cur += ch;
    }
    if (cur) lines.push(cur);

    const lh = 52;
    const boxH = lines.length * lh + 38;
    const boxY = 1690 - boxH / 2;

    ctx.fillStyle = 'rgba(10, 15, 24, 0.88)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(48, boxY, W - 96, boxH, 20); ctx.fill(); ctx.stroke();

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      const ly = boxY + 19 + lh / 2 + i * lh;
      ctx.lineWidth = 6; ctx.strokeStyle = '#0f172a'; ctx.strokeText(ln, W / 2, ly);
      ctx.fillStyle = '#fef08a'; ctx.fillText(ln, W / 2, ly);
    });
    ctx.restore();
  }

  function drawProgressBar(t) {
    const prog = clamp(t / (TL.totalDuration || 32), 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(48, 1864, W - 96, 8);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(48, 1864, (W - 96) * prog, 8);
  }

  // =========================================================================
  // 5. FIVE CHOREOGRAPHED SCENES
  // =========================================================================
  function getSceneState(t) {
    for (let i = 0; i < TL.scenes.length; i++) {
      const sc = TL.scenes[i];
      if (t < sc.start + sc.duration || i === TL.scenes.length - 1) {
        return { idx: i, sc, p: clamp((t - sc.start) / Math.max(0.01, sc.duration), 0, 1) };
      }
    }
    return { idx: 0, sc: TL.scenes[0], p: 0 };
  }

  function renderAt(t) {
    drawBackground(t);
    const { idx, p } = getSceneState(t);
    const enter = clamp(p * 4.5, 0, 1);

    // Ambient background AI forklifts moving along straight corridors (offset so they don't overlap player in Scene 1)
    const ai1 = samplePath([{ x: 508, y: 269 }, { x: 1404, y: 269 }, { x: 1404, y: 693 }, { x: 508, y: 693 }, { x: 508, y: 269 }], (t * 0.045 + 0.52) % 1);
    const ai2 = samplePath([{ x: 1852, y: 693 }, { x: 956, y: 693 }, { x: 956, y: 269 }, { x: 1852, y: 269 }, { x: 1852, y: 693 }], (t * 0.042 + 0.3) % 1);
    const ai3 = samplePath([{ x: 508, y: 481 }, { x: 1852, y: 481 }, { x: 1852, y: 693 }, { x: 508, y: 693 }, { x: 508, y: 481 }], (t * 0.04 + 0.6) % 1);

    if (idx === 0) {
      // ===== SCENE 1: HOOK — LIVE MOBILE GAMEPLAY =====
      drawTopHeader('🚜 手机叉车实机', '分拨中心叉车模拟器', '真实后轮摆尾 · 窄道穿行 · 计件赚十块', '#facc15', enter);

      // Player drives North into C北待叉区, picks up [A02, B05], backs out & turns into 通道1!
      let px, py, pang, carrying = null, steer = 0, pressed = {};
      const bursts = [];
      const staticPallets = [
        { x: 1166, y: 102, items: ['D08'] },
        { x: 1310, y: 102, items: ['E04', 'C09'] }
      ];
      if (p < 0.36) {
        const k = easeInOut(p / 0.36);
        px = 1238; py = lerp(248, 140, k); pang = -Math.PI / 2;
        staticPallets.push({ x: 1238, y: 102, items: ['A02', 'B05'], hl: p > 0.24 });
        pressed = { fwd: p < 0.3, fork: p >= 0.3 };
      } else if (p < 0.64) {
        const k = easeInOut((p - 0.36) / 0.28);
        px = 1238; py = lerp(140, 269, k); pang = lerp(-Math.PI / 2, -Math.PI, k * 0.85);
        carrying = ['A02', 'B05']; steer = -0.6;
        pressed = { rev: true, left: true };
        bursts.push({ x: 1238, y: 102, p: (p - 0.36) * 4, color: '#3b82f6' });
      } else {
        const k = easeInOut((p - 0.64) / 0.36);
        px = lerp(1238, 956, k); py = 269; pang = Math.PI;
        carrying = ['A02', 'B05'];
        pressed = { fwd: true };
      }

      drawGameViewport(t, {
        camX: px, camY: py, camZoom: 1.95,
        openBayId: carrying ? 'B05' : null,
        player: { x: px, y: py, angle: pang, isPlayer: true, carrying, steer },
        ais: [{ ...ai1, color: '#f97316', label: 'AI-01' }],
        workers: [{ x: 1185 + Math.sin(t * 1.4) * 50, y: 158, angle: 0, name: '卸车老王', vest: '#22c55e' }],
        staticPallets, bursts,
        hudTimer: '02:56', hudMoney: '¥0', hudViol: '0/10',
        cargoItems: carrying,
        pressedBtns: pressed
      });

      drawRuleCards([
        { title: '📱 手机即点即玩', desc: '双拇指触屏操作\n电脑键盘也支持', color: '#38bdf8' },
        { title: '🛞 真实叉车手感', desc: '后轮转向带摆尾\n过窄道超有内味', color: '#facc15' }
      ], enter);

    } else if (idx === 1) {
      // ===== SCENE 2: 1:1 BLUEPRINT + 品字待叉区 + +¥10 BILLING =====
      drawTopHeader('🗺️ 玩法规则 ①', '1:1 库区 · 卸一票赚 ¥10', 'A–E 五大货区 · 3 个待叉区贴月台成「品」字', '#38bdf8', enter);

      if (p < 0.52) {
        // Panoramic view showing full blueprint & 「品」字形 triangle!
        const z = lerp(0.41, 0.43, p / 0.52);
        drawGameViewport(t, {
          camX: WORLD_W / 2, camY: WORLD_H / 2, camZoom: z,
          openBayId: 'B05',
          player: { x: 956, y: 269, angle: Math.PI, isPlayer: true, carrying: ['B05'] },
          ais: [
            { ...ai1, color: '#f97316', label: 'AI-01' },
            { ...ai2, color: '#06b6d4', label: 'AI-02' },
            { ...ai3, color: '#ec4899', label: 'AI-03' }
          ],
          staticPallets: [
            { x: 1238, y: 102, items: ['A01'] },
            { x: 790, y: 892, items: ['C05', 'E10'] },
            { x: 1686, y: 892, items: ['A08', 'D02'] }
          ],
          showPinDiagram: true,
          hudTimer: '02:42', hudMoney: '¥0', hudViol: '0/10',
          cargoItems: ['B05']
        });
      } else {
        // Zoom into B05 unloading for +¥10 cash burst!
        const k = (p - 0.52) / 0.48;
        const delivered = k > 0.55;
        const pos = samplePath([{ x: 840, y: 269 }, { x: 732, y: 269 }, { x: 732, y: 348 }], Math.min(1, k / 0.55));
        drawGameViewport(t, {
          camX: lerp(800, 732, easeOut(k)), camY: lerp(290, 350, easeOut(k)), camZoom: lerp(1.2, 2.05, easeOut(k)),
          openBayId: 'B05',
          player: { x: pos.x, y: pos.y, angle: pos.angle, isPlayer: true, carrying: delivered ? null : ['B05'] },
          bursts: delivered ? [{ x: 732, y: 375, p: (k - 0.55) / 0.45, color: '#facc15' }] : [],
          floatText: delivered ? { x: 732, y: 330 - (k - 0.55) * 45, text: '+¥10  B05 装车成功!', color: '#fde047' } : null,
          hudTimer: '02:35', hudMoney: delivered ? '¥10' : '¥0', hudViol: '0/10',
          cargoItems: delivered ? null : ['B05'],
          pressedBtns: { fwd: !delivered, fork: delivered && k < 0.78 }
        });
      }

      drawRuleCards([
        { title: '📍 品字待叉区', desc: 'C北 / B南 / D南\n贴月台就近叉货', color: '#38bdf8' },
        { title: '💰 计件 +¥10', desc: '送进亮灯目标货位\n每卸 1 流向赚十块', color: '#facc15' }
      ], enter);

    } else if (idx === 2) {
      // ===== SCENE 3: DUAL-LAYER STACKED PALLET + DRIVER RANTS =====
      drawTopHeader('📦 玩法规则 ②', '双层混装 · 灵魂吐槽', '先卸上层再送下层 · 远单当场开喷卸车工', '#f97316', enter);

      const unloadedTop = p > 0.52;
      let px, py, pang;
      if (!unloadedTop) {
        const pos = samplePath([{ x: 460, y: 269 }, { x: 284, y: 269 }, { x: 284, y: 175 }], p / 0.52);
        px = pos.x; py = pos.y; pang = pos.angle;
      } else {
        const k = (p - 0.52) / 0.48;
        const pos = samplePath([{ x: 284, y: 175 }, { x: 284, y: 269 }, { x: 560, y: 269 }], k);
        px = pos.x; py = pos.y; pang = pos.angle;
      }

      const carrying = unloadedTop ? ['E11'] : ['E11', 'A02'];
      const bubble = !unloadedTop
        ? { text: '卧槽A配E跨场混装！卸车工闭着眼打的托吧！', isRant: true }
        : { text: '这么远去E11？！设计这库区的人太蠢了吧！', isRant: true };

      drawGameViewport(t, {
        camX: px, camY: py, camZoom: 1.92,
        openBayId: unloadedTop ? 'E11' : 'A02',
        player: { x: px, y: py, angle: pang, isPlayer: true, carrying },
        ais: [{ ...ai1, color: '#f97316', label: 'AI-01' }],
        bursts: unloadedTop ? [{ x: 284, y: 140, p: (p - 0.52) * 3.5, color: '#ef4444' }] : [],
        floatText: unloadedTop && p < 0.78 ? { x: 284, y: 130 - (p - 0.52) * 55, text: '+¥10 上层A02已卸！', color: '#fde047' } : null,
        bubble,
        hudTimer: '01:58', hudMoney: unloadedTop ? '¥20' : '¥10', hudViol: '2/10',
        cargoItems: carrying,
        pressedBtns: { fwd: true, fork: p > 0.48 && p < 0.58 }
      });

      drawRuleCards([
        { title: '🔼 先上后下', desc: '双流向托盘按顺序卸\n一托连赚 ¥20', color: '#22c55e' },
        { title: '🤬 打工人吐槽', desc: 'A+E 混装喷卸车工\n距离太远喷设计师', color: '#f97316' }
      ], enter);

    } else if (idx === 3) {
      // ===== SCENE 4: AVOIDANCE, GHOST SHIELD, WORKER HIT & 10-POINT TRAP! =====
      drawTopHeader('🚨 高能机制 ③', '窄道避让 · 别乱摸鱼', '撞车3秒免撞 · 撞人扣1分 · 满10分强制锁车', '#ef4444', enter);

      if (p < 0.34) {
        // Beat 1: AI forklift collision -> 3s cyan ghost invulnerability!
        const k = p / 0.34;
        const px = lerp(650, 960, k), py = 481;
        const aix = lerp(960, 680, k), aiy = 481;
        const collided = k > 0.45;
        drawGameViewport(t, {
          camX: px, camY: py, camZoom: 2.0,
          openBayId: 'D04',
          player: { x: px, y: py, angle: 0, isPlayer: true, carrying: ['D04'], invuln: collided, horn: k < 0.3 ? 1 - k * 3 : 0 },
          ais: [{ x: aix, y: aiy, angle: Math.PI, color: '#06b6d4', label: 'AI-02', carrying: ['A05'] }],
          bursts: collided ? [{ x: 805, y: 481, p: (k - 0.45) * 2.5, color: '#38bdf8' }] : [],
          floatText: collided ? { x: px, y: py - 50, text: '🛡️ 3秒车辆免撞穿透！', color: '#38bdf8' } : null,
          hudTimer: '01:12', hudMoney: '¥90', hudViol: collided ? '9/10' : '8/10', violDanger: true,
          cargoItems: ['D04'],
          pressedBtns: { fwd: true, horn: k < 0.3 }
        });
      } else if (p < 0.62) {
        // Beat 2: Worker hit -> worker gone + hilarious dark-humor rant!
        const k = (p - 0.34) / 0.28;
        const px = lerp(1020, 1230, k), py = 693;
        const hitW = k > 0.45;
        drawGameViewport(t, {
          camX: px, camY: py, camZoom: 2.05,
          openBayId: 'D04',
          player: { x: px, y: py, angle: 0, isPlayer: true, carrying: ['D04'] },
          workers: hitW ? [] : [{ x: 1140, y: 693, angle: Math.PI, name: '装车老陈', vest: '#38bdf8' }],
          bursts: hitW ? [{ x: 1140, y: 693, p: (k - 0.45) * 2.2, color: '#facc15' }] : [],
          bubble: hitW ? { text: '吓死了！还好只是人没了，货没破损就行！', isRant: true } : null,
          hudTimer: '01:05', hudMoney: '¥90', hudViol: hitW ? '10/10' : '9/10', violDanger: true,
          cargoItems: ['D04'],
          pressedBtns: { fwd: true }
        });
      } else {
        // Beat 3: 10/10 Violation Lock Modal -> Fire Alarm Game Over!
        const k = (p - 0.62) / 0.38;
        const isAlarm = k > 0.52;
        drawGameViewport(t, {
          camX: 1230, camY: 693, camZoom: 1.6,
          openBayId: 'D04',
          player: { x: 1230, y: 693, angle: 0, isPlayer: true, carrying: ['D04'] },
          hudTimer: '01:02', hudMoney: '¥90', hudViol: '10/10', violDanger: true,
          modalMode: isAlarm ? 'alarm' : 'violation',
          alarmProgress: isAlarm ? (k - 0.52) / 0.48 : 0
        });
      }

      drawRuleCards([
        { title: '🛡️ 3秒免撞', desc: '撞车触发护盾穿透\n窄道绝不互卡死', color: '#38bdf8' },
        { title: '🚬 摸鱼必翻车', desc: '满10分乖乖休3秒\n抽烟/刷红果=直接GG', color: '#ef4444' }
      ], enter);

    } else {
      // ===== SCENE 5: DIFFICULTIES + LEADERBOARD CTA =====
      drawTopHeader('🏆 班次计件冲榜', '三档难度 · 比谁赚得多', '简单 2 车 / 普通 5 车 / 困难双11爆仓 8 车', '#22c55e', enter);

      // Lively zoomed hub background filling the whole viewport cleanly behind the settlement card!
      drawGameViewport(t, {
        camX: lerp(960, 1420, p), camY: 500, camZoom: 1.05,
        openBayId: 'E05',
        player: { x: lerp(956, 1650, p), y: 481, angle: 0, isPlayer: true, carrying: ['E05'] },
        ais: [
          { ...ai1, color: '#f97316', label: 'AI-01' },
          { ...ai2, color: '#06b6d4', label: 'AI-02' },
          { ...ai3, color: '#ec4899', label: 'AI-03' }
        ],
        hudTimer: '00:00', hudMoney: '¥260', hudViol: '3/10',
        modalMode: 'cta-clean'
      });

      // Overlay high-score trophy card right over the viewport center!
      const pop = easeOut(clamp(p * 3.5, 0, 1));
      ctx.save();
      ctx.translate(W / 2, STAGE.y + STAGE.h / 2 + 20);
      ctx.scale(0.85 + pop * 0.15, 0.85 + pop * 0.15);
      ctx.globalAlpha = pop;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.93)';
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-380, -250, 760, 500, 28); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#94a3b8'; ctx.font = '800 24px "PingFang SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🏁 3 分钟标准班次 · 计件结算', 0, -186);

      ctx.fillStyle = '#facc15'; ctx.font = '900 108px ui-monospace, sans-serif';
      ctx.fillText('¥260', 0, -82);

      ctx.fillStyle = '#4ade80'; ctx.font = '900 32px "PingFang SC", sans-serif';
      ctx.fillText('🏆 分拨中心车神 · 计件天花板！', 0, 8);

      // 3 Difficulty pills
      const diffs = [
        { t: '🟢 简单 · 2台车', c: '#22c55e', x: -235 },
        { t: '🟡 普通 · 5台车', c: '#facc15', x: 0 },
        { t: '🔴 困难 · 8台车', c: '#ef4444', x: 235 }
      ];
      diffs.forEach(d => {
        ctx.fillStyle = d.c + '22';
        ctx.strokeStyle = d.c; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.roundRect(d.x - 106, 62, 212, 58, 14); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '800 22px "PingFang SC", sans-serif';
        ctx.fillText(d.t, d.x, 91);
      });

      // CTA Button
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.roundRect(-290, 152, 580, 68, 18); ctx.fill();
      ctx.fillStyle = '#0f172a'; ctx.font = '900 30px "PingFang SC", sans-serif';
      ctx.fillText('📱 手机 / 电脑打开浏览器直接开玩！', 0, 186);
      ctx.restore();

      drawRuleCards([
        { title: '⏱ 限时冲刺', desc: '2 / 3 / 5 分钟班次\n本地自动记录最高薪', color: '#facc15' },
        { title: '💬 晒晒战绩', desc: '你一班能赚多少块？\n评论区来比一比！', color: '#22c55e' }
      ], enter);
    }

    drawSubtitle(t);
    drawProgressBar(t);
  }

  window.renderAt = renderAt;
  window.__READY__ = true;
  renderAt(0.5);
})();
