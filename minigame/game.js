'use strict';

// =========================================================================
// 分拨叉车大作战 · 微信小游戏主入口 (AppID: wx71620415964df96d)
// =========================================================================
const eng = require('./js/engine');
const sfx = require('./js/audio');
const world = require('./js/render_world');
const ui = require('./js/ui');

const canvas = wx.createCanvas();
const ctx = canvas.getContext('2d');

function readScreenMetrics() {
  let winInfo = null;
  try {
    winInfo = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
  } catch (_) {
    winInfo = { windowWidth: 390, windowHeight: 844, pixelRatio: 2, statusBarHeight: 44, safeArea: { top: 44, bottom: 810 } };
  }
  const W = winInfo.windowWidth || 390;
  const H = winInfo.windowHeight || 844;
  const dpr = Math.min(2, winInfo.pixelRatio || 2);
  const statusBar = winInfo.statusBarHeight || 24;
  const safeBottom = winInfo.safeArea ? Math.max(0, H - winInfo.safeArea.bottom) : 0;

  let menuTop = statusBar + 4;
  let menuBottom = menuTop + 32;
  let menuLeft = W - 96;
  try {
    if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
      const r = wx.getMenuButtonBoundingClientRect();
      if (r && r.width > 0 && r.bottom > 0) {
        menuTop = r.top;
        menuBottom = r.bottom;
        menuLeft = r.left;
      }
    }
  } catch (_) {}

  return { W, H, dpr, menuTop, menuBottom, menuLeft, bottomSafe: safeBottom };
}

let metrics = readScreenMetrics();
function applyCanvasSize() {
  canvas.width = Math.round(metrics.W * metrics.dpr);
  canvas.height = Math.round(metrics.H * metrics.dpr);
}
applyCanvasSize();

if (typeof wx.onWindowResize === 'function') {
  wx.onWindowResize(() => {
    metrics = readScreenMetrics();
    applyCanvasSize();
  });
}

// Enable native WeChat sharing menu (Friends + Moments)
try {
  if (typeof wx.showShareMenu === 'function') {
    wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
  }
  if (typeof wx.onShareAppMessage === 'function') {
    wx.onShareAppMessage(() => eng.buildSharePayload(eng.state.phase === 'gameover'));
  }
  if (typeof wx.onShareTimeline === 'function') {
    wx.onShareTimeline(() => {
      const p = eng.buildSharePayload(eng.state.phase === 'gameover');
      return { title: p.title, imageUrl: p.imageUrl || '' };
    });
  }
} catch (_) {}

// Pause/resume audio cleanly on background & phone call interruptions
function pauseAudio() {
  sfx.bgmStop();
  sfx.updateMotor(0, false, 0, false);
}
function resumeAudio() {
  if (sfx.enabled && (eng.state.phase === 'playing' || eng.state.phase === 'violation')) {
    sfx.bgmSetHurry(eng.state.timeLeft <= 30);
    sfx.bgmSetDuck(eng.state.phase === 'violation');
    sfx.bgmStart(eng.state.difficulty);
  }
}
if (typeof wx.onHide === 'function') wx.onHide(pauseAudio);
if (typeof wx.onShow === 'function') wx.onShow(resumeAudio);
if (typeof wx.onAudioInterruptionBegin === 'function') wx.onAudioInterruptionBegin(pauseAudio);
if (typeof wx.onAudioInterruptionEnd === 'function') wx.onAudioInterruptionEnd(resumeAudio);

// Multi-touch events
wx.onTouchStart(ui.handleTouchStart);
wx.onTouchMove(ui.handleTouchMove);
wx.onTouchEnd(ui.handleTouchEnd);
wx.onTouchCancel(ui.handleTouchEnd);

// Boot world & floor cache
world.buildFloorCache();
eng.initWorldPreview();

let lastTs = Date.now();
function loop() {
  const now = Date.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;

  eng.step(dt);
  world.updateCamera(dt, metrics.W, metrics.H);

  ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
  const layout = ui.computeLayout(metrics.W, metrics.H, metrics);
  world.renderWorld(ctx, metrics.W, metrics.H, layout.contentTopY);
  ui.renderUI(ctx, metrics.W, metrics.H, metrics);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
