'use strict';

const cfg = require('./config');
const sfx = require('./audio');
const { createShareCard, createPosterImage } = require('./avatar');

const {
  WORLD_W, WORLD_H, BAYS, STATIC_WALLS, STAGING_ZONES, ALL_SLOTS,
  DIFFICULTIES, AI_ROUTES, WORKER_DEFS, CAPTAIN_DEFS,
  CHARACTERS, CHAR_MAP, CAM_MODES,
  RANTS_FAR_MIX, RANTS_LAYOUT_DUMB, RANTS_BUMP, RANTS_WORKER_HIT, RANTS_CAPTAIN_HIT,
  CAPTAIN_IDLE_LINES, CAPTAIN_HIT_LINES, RANTS_VIOLATION_10_LIST,
  RANTS_PICKUP_CHAOS, AMBIENT_DRIVER_RANTS, D11_EXTRA_RANTS, WORKER_IDLE_RANTS,
  RANTS_MONEY, TEMPTATION_EVENTS,
  clamp, lerp, wrapAngle, dist, pickRand, getRankTitle
} = cfg;

// =========================================================================
// STORAGE HELPERS (wx.getStorageSync / setStorageSync with safe fallback)
// =========================================================================
const memStore = {};
function storeGet(key, fallback) {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      const v = wx.getStorageSync(key);
      if (v !== '' && v !== undefined && v !== null) return v;
    } else if (key in memStore) {
      return memStore[key];
    }
  } catch (_) {}
  return fallback;
}
function storeSet(key, val) {
  memStore[key] = val;
  try {
    if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
      wx.setStorageSync(key, val);
    }
  } catch (_) {}
}

const BEST_KEY_PREFIX = 'forklift_hub_best_v1_';
const CHAR_KEY = 'forklift_hub_char_v1';
const TOUCH_MODE_KEY = 'forklift_touch_mode_v2';
const TUTORIAL_KEY = 'forklift_tutorial_done_v1';

function getBestMoney(diffId) {
  const raw = storeGet(BEST_KEY_PREFIX + (diffId || state.difficulty), 0);
  return parseInt(raw, 10) || 0;
}
function saveBestMoney(val, diffId) {
  storeSet(BEST_KEY_PREFIX + (diffId || state.difficulty), String(val));
}

function getSavedCharId() {
  const id = storeGet(CHAR_KEY, 'dazhuang');
  return CHAR_MAP[id] ? id : 'dazhuang';
}
function getSavedTouchMode() {
  const m = storeGet(TOUCH_MODE_KEY, 'joystick');
  return (m === 'lever' || m === 'joystick') ? m : 'joystick';
}

// =========================================================================
// STATE & TOUCH INPUT
// =========================================================================
const touchInput = {
  steerAxis: 0,    // -1..+1
  throttleAxis: 0, // -1..+1 (+fwd, -rev)
  joyX: 0,
  joyY: 0,
  joyRev: false,
  boost: false     // Hold ⚡ 加速 when corridor is clear
};

const state = {
  phase: 'menu', // 'menu' | 'playing' | 'violation' | 'shiftEnd' | 'gameover'
  characterId: getSavedCharId(),
  difficulty: 'night',
  shiftDuration: 180,
  timeLeft: 180,
  warned30s: false,
  money: 0,
  deliveredCount: 0,
  violations: 0,
  totalCollisions: 0,
  isNewRecord: false,
  camModeIndex: 1, // Default: 📷 标准
  touchMode: getSavedTouchMode(), // 'lever' | 'joystick'
  cam: { x: 1238, y: 269, zoom: 1.05 },
  shake: 0,
  beaconPhase: 0,
  elapsed: 0,
  nextPalletId: 1,
  recentlyClearedBayId: null,
  currentTemptation: TEMPTATION_EVENTS[0],
  lastTemptationIdx: -1,
  violationRant: RANTS_VIOLATION_10_LIST[0],
  timerFlash: 0,
  corridorClear: false,
  tutorialStep: 0, // 0=done, 1=pickup, 2=drop, 3=celebrate
  tutorialFinishTimer: 0,

  player: null,
  pallets: [],
  ais: [],
  workers: [],
  particles: [],
  floatTexts: [],
  speechBubble: null,
  toasts: [],
  actionPrompt: null,
  ambientRantTimer: 14,
  workerRantTimer: 4
};

function getCurrentChar() {
  return CHAR_MAP[state.characterId] || CHARACTERS[0];
}

function setCharacter(charId) {
  if (!CHAR_MAP[charId]) return;
  state.characterId = charId;
  storeSet(CHAR_KEY, charId);
}

function setDifficulty(diffId) {
  if (!DIFFICULTIES[diffId]) return;
  state.difficulty = diffId;
  state.ais = createAIs();
  state.workers = createWorkers();
  state.pallets = [];
  maintainPallets();
}

function setShiftDuration(sec) {
  state.shiftDuration = sec;
  state.timeLeft = sec;
}

function cycleCamera() {
  state.camModeIndex = (state.camModeIndex + 1) % CAM_MODES.length;
  showToast('视角切换：' + CAM_MODES[state.camModeIndex].label, 'warn');
}

function cycleTouchMode() {
  state.touchMode = state.touchMode === 'lever' ? 'joystick' : 'lever';
  storeSet(TOUCH_MODE_KEY, state.touchMode);
  resetActiveInputs();
  showToast(
    state.touchMode === 'lever'
      ? '🚦 推杆模式：左滑转向，右推前进/倒车'
      : '🎮 摇杆模式：左360°指哪开哪，右叉货/倒车',
    'warn'
  );
}

function toggleSound() {
  sfx.unlockAudio();
  const next = !sfx.enabled;
  sfx.setEnabled(next);
  if (next && (state.phase === 'playing' || state.phase === 'violation')) {
    sfx.bgmSetHurry(state.timeLeft <= 30);
    sfx.bgmSetDuck(state.phase === 'violation');
    sfx.bgmStart(state.difficulty);
  }
  showToast(next ? '🔊 音效与 BGM 已开启' : '🔇 已静音', 'warn');
}

function resetActiveInputs() {
  touchInput.steerAxis = 0;
  touchInput.throttleAxis = 0;
  touchInput.joyX = 0;
  touchInput.joyY = 0;
  touchInput.joyRev = false;
  touchInput.boost = false;
}

function skipTutorial() {
  state.tutorialStep = 0;
  state.tutorialFinishTimer = 0;
  storeSet(TUTORIAL_KEY, '1');
}

function checkCorridorClear() {
  const p = state.player;
  if (!p || p.speed < -2 || touchInput.joyRev) return false;
  const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
  const probes = [48, 76, 106, 134];
  for (let pi = 0; pi < probes.length; pi++) {
    const px = p.x + cos * probes[pi];
    const py = p.y + sin * probes[pi];
    const r = 16.5;
    for (let wi = 0; wi < STATIC_WALLS.length; wi++) {
      if (resolveCircleRect(px, py, r, STATIC_WALLS[wi])) return false;
    }
    for (let bi = 0; bi < BAYS.length; bi++) {
      const b = BAYS[bi];
      if (isBayOpen(b.id)) continue;
      if (resolveCircleRect(px, py, r, b.solid)) return false;
    }
    if (p.vehicleInvuln <= 0) {
      for (let ai = 0; ai < state.ais.length; ai++) {
        if (dist(px, py, state.ais[ai].x, state.ais[ai].y) < 34) return false;
      }
    }
    for (let wi = 0; wi < state.workers.length; wi++) {
      if (dist(px, py, state.workers[wi].x, state.workers[wi].y) < 28) return false;
    }
  }
  return true;
}

// =========================================================================
// COLLISION MATH
// =========================================================================
function getForkliftCircles(f) {
  const cos = Math.cos(f.angle), sin = Math.sin(f.angle);
  const arr = [
    { x: f.x - cos * 11, y: f.y - sin * 11, r: 13.0 },
    { x: f.x + cos * 10, y: f.y + sin * 10, r: 13.0 }
  ];
  if (f.carrying) arr.push({ x: f.x + cos * 30, y: f.y + sin * 30, r: 12.5 });
  else arr.push({ x: f.x + cos * 26, y: f.y + sin * 26, r: 6.2 });
  return arr;
}

function resolveCircleRect(cx, cy, r, rect) {
  const qx = clamp(cx, rect.x, rect.x + rect.w);
  const qy = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - qx, dy = cy - qy, d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    return { nx: dx / d, ny: dy / d, overlap: r - d, px: qx, py: qy };
  }
  const left = cx - rect.x, right = rect.x + rect.w - cx;
  const top = cy - rect.y, bottom = rect.y + rect.h - cy;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { nx: -1, ny: 0, overlap: left + r, px: rect.x, py: cy };
  if (m === right) return { nx: 1, ny: 0, overlap: right + r, px: rect.x + rect.w, py: cy };
  if (m === top) return { nx: 0, ny: -1, overlap: top + r, px: cx, py: rect.y };
  return { nx: 0, ny: 1, overlap: bottom + r, px: cx, py: rect.y + rect.h };
}

function circlesTouchRect(circles, rect) {
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    if (resolveCircleRect(c.x, c.y, c.r + 3, rect)) return true;
  }
  return false;
}

// =========================================================================
// ENTITY CREATION
// =========================================================================
function createPlayer() {
  return {
    x: 1238, y: 269, angle: -Math.PI / 2,
    speed: 0, steerAngle: 0,
    carrying: null,
    forkLift: 0,
    hornTimer: 0,
    hitCooldown: 0,
    vehicleInvuln: 0,
    boosting: false
  };
}

function spawnPallet(slot) {
  const d = DIFFICULTIES[state.difficulty];
  const isDual = Math.random() < d.dualChance;
  let items = [];
  if (!isDual) {
    items = [pickRand(BAYS)];
  } else {
    if (Math.random() < d.farMixChance) {
      const aBay = pickRand(BAYS.filter(b => b.zone === 'A'));
      const farBay = pickRand(BAYS.filter(b => b.zone === 'D' || b.zone === 'E'));
      items = Math.random() < 0.5 ? [farBay, aBay] : [aBay, farBay];
    } else {
      const first = pickRand(BAYS);
      const second = pickRand(BAYS.filter(b => b.id !== first.id));
      items = [first, second];
    }
  }
  return { id: state.nextPalletId++, slotId: slot.id, x: slot.x, y: slot.y, items, spawnAnim: 1.0 };
}

function maintainPallets() {
  const d = DIFFICULTIES[state.difficulty];
  const targetStock = d ? d.palletStock : 7;
  while (state.pallets.length < targetStock) {
    const used = {};
    state.pallets.forEach(p => { used[p.slotId] = true; });
    const free = ALL_SLOTS.filter(s => !used[s.id]);
    if (free.length === 0) break;
    free.sort(() => Math.random() - 0.5);
    const chosen = free.find(s => !state.player || dist(s.x, s.y, state.player.x, state.player.y) > 65) || free[0];
    state.pallets.push(spawnPallet(chosen));
  }
}

function createAIs() {
  const d = DIFFICULTIES[state.difficulty];
  return AI_ROUTES.slice(0, d.aiCount).map((r, i) => {
    const p0 = r.points[0], p1 = r.points[1];
    return {
      id: r.id, color: r.color, route: r.points, wpIndex: 1,
      x: p0.x, y: p0.y,
      angle: Math.atan2(p1.y - p0.y, p1.x - p0.x),
      speed: 0, maxSpeed: r.speed * d.aiSpeedMult, steerAngle: 0,
      carrying: i % 2 === 0 ? { items: [BAYS[(i * 9) % BAYS.length]] } : null,
      yielding: false,
      honkYield: 0
    };
  });
}

function createWorkers() {
  const d = DIFFICULTIES[state.difficulty];
  const normals = WORKER_DEFS.slice(0, d.workerCount).map((w, idx) => ({
    name: w.name, vest: w.vest, x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, speed: w.speed,
    isCaptain: false,
    x: lerp(w.x1, w.x2, (idx * 0.37) % 1),
    y: lerp(w.y1, w.y2, (idx * 0.37) % 1),
    dir: 1,
    angle: Math.atan2(w.y2 - w.y1, w.x2 - w.x1),
    walkPhase: idx * 1.2,
    yieldTimer: 0, hitGuard: 0, bubble: '', bubbleTimer: 0
  }));
  const captains = CAPTAIN_DEFS.slice(0, d.captainCount || 1).map((c, idx) => ({
    name: c.name, vest: c.vest, x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, speed: c.speed,
    isCaptain: true,
    x: lerp(c.x1, c.x2, (idx * 0.43 + 0.2) % 1),
    y: lerp(c.y1, c.y2, (idx * 0.43 + 0.2) % 1),
    dir: idx % 2 === 0 ? 1 : -1,
    angle: Math.atan2(c.y2 - c.y1, c.x2 - c.x1),
    walkPhase: idx * 1.7,
    yieldTimer: 0, hitGuard: 0, bubble: '', bubbleTimer: 0
  }));
  return normals.concat(captains);
}

// =========================================================================
// HELPERS: BAYS, TOASTS, PARTICLES, BANTER
// =========================================================================
function getActiveTargetBayId() {
  const p = state.player;
  if (!p || !p.carrying || p.carrying.items.length === 0) return null;
  return p.carrying.items[p.carrying.items.length - 1].id;
}

function isBayOpen(bayId) {
  return bayId === getActiveTargetBayId() || bayId === state.recentlyClearedBayId;
}

function showToast(text, kind) {
  state.toasts.push({ text, kind: kind || 'warn', life: 2.6 });
  if (state.toasts.length > 2) state.toasts.shift();
}

function sayPlayer(text, isRant) {
  state.speechBubble = { text, timer: 3.4, isRant: Boolean(isRant) };
  showToast((isRant ? '🤬 ' : '💬 ') + text, isRant ? 'rant' : 'warn');
}

function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 110;
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 2 + Math.random() * 3, color, life: 1 });
  }
}

function addFloatText(x, y, text, color) {
  state.floatTexts.push({ x, y, text, color: color || '#fff', life: 1.0 });
}

// =========================================================================
// SHIFT LIFECYCLE
// =========================================================================
function initWorldPreview() {
  state.player = createPlayer();
  state.ais = createAIs();
  state.workers = createWorkers();
  state.pallets = [];
  maintainPallets();
}

function startGame() {
  sfx.unlockAudio();
  sfx.stopAlarm();
  sfx.bgmSetHurry(false);
  sfx.bgmSetDuck(false);
  sfx.bgmStart(state.difficulty);

  state.phase = 'playing';
  state.timeLeft = state.shiftDuration;
  state.warned30s = false;
  state.money = 0;
  state.deliveredCount = 0;
  state.violations = 0;
  state.totalCollisions = 0;
  state.isNewRecord = false;
  state.elapsed = 0;
  state.shake = 0;
  state.timerFlash = 0;
  state.recentlyClearedBayId = null;
  state.pallets = [];
  state.particles = [];
  state.floatTexts = [];
  state.toasts = [];
  state.speechBubble = null;
  state.ambientRantTimer = 14;
  state.workerRantTimer = 3.5;
  state.corridorClear = false;
  const tutDone = storeGet(TUTORIAL_KEY, '') === '1';
  state.tutorialStep = tutDone ? 0 : 1;
  state.tutorialFinishTimer = 0;

  state.player = createPlayer();
  state.ais = createAIs();
  state.workers = createWorkers();
  maintainPallets();
  resetActiveInputs();

  state.cam.x = state.player.x;
  state.cam.y = state.player.y;

  const d = DIFFICULTIES[state.difficulty];
  const ch = getCurrentChar();
  sayPlayer(d.peakMode ? ('🔥 双十一爆仓！' + ch.startLine) : ch.startLine, Boolean(d.peakMode));
}

function showMenu() {
  state.phase = 'menu';
  sfx.stopAlarm();
  sfx.bgmStop();
  sfx.updateMotor(0, false, 0, false);
  resetActiveInputs();
}

function addViolation(reasonText, rantText, px, py) {
  if (state.phase !== 'playing') return;
  state.violations++;
  state.totalCollisions++;
  sfx.playBump();
  state.shake = 8;
  spawnParticles(px, py, '#ef4444', 14);
  addFloatText(px, py - 20, reasonText + ' (违规 ' + state.violations + '/10)', '#fca5a5');

  if (state.violations >= 10) triggerViolationLock();
  else sayPlayer(rantText, true);
}

function triggerViolationLock() {
  state.phase = 'violation';
  sfx.updateMotor(0, false, 0, false);
  sfx.bgmSetDuck(true);
  sfx.playViolationLock();
  resetActiveInputs();

  let idx = Math.floor(Math.random() * TEMPTATION_EVENTS.length);
  if (idx === state.lastTemptationIdx) idx = (idx + 1) % TEMPTATION_EVENTS.length;
  state.lastTemptationIdx = idx;
  state.currentTemptation = TEMPTATION_EVENTS[idx];
  state.violationRant = pickRand(RANTS_VIOLATION_10_LIST);
}

function chooseUnlockFastForward() {
  if (state.phase !== 'violation') return;
  state.violations = 0;
  state.timeLeft = Math.max(0, state.timeLeft - 3);
  state.player.speed = 0;
  state.player.hitCooldown = 1.2;
  state.player.vehicleInvuln = 3.0;
  state.timerFlash = 0.9;

  if (state.timeLeft <= 0) {
    finishShiftTimeUp();
    return;
  }

  state.phase = 'playing';
  sfx.bgmSetDuck(false);
  sfx.playPickup();
  if (state.timeLeft <= 30 && !state.warned30s) {
    state.warned30s = true;
    sfx.bgmSetHurry(true);
  }
  addFloatText(state.player.x, state.player.y - 26, '🔓 设备已解锁（耗时 3s）', '#fde047');
  sayPlayer('等了3秒终于解锁了，违规清零继续赚十块！', false);
}

function chooseTemptation() {
  if (state.phase !== 'violation') return;
  state.phase = 'gameover';
  sfx.bgmStop();
  sfx.startFireAlarm();
  resetActiveInputs();
}

function finishShiftTimeUp() {
  state.phase = 'shiftEnd';
  sfx.updateMotor(0, false, 0, false);
  sfx.bgmStop();
  sfx.playShiftBell();
  resetActiveInputs();

  const prevBest = getBestMoney();
  state.isNewRecord = state.money > prevBest && state.money > 0;
  if (state.isNewRecord) saveBestMoney(state.money);
}

// =========================================================================
// FORK PICKUP, UNLOADING & HORN
// =========================================================================
function findPickablePallet() {
  const p = state.player;
  if (!p || p.carrying) return null;
  const fx = p.x + Math.cos(p.angle) * 29;
  const fy = p.y + Math.sin(p.angle) * 29;
  let best = null, bestD = Infinity;
  for (let i = 0; i < state.pallets.length; i++) {
    const pal = state.pallets[i];
    const d = dist(fx, fy, pal.x, pal.y);
    if (d > 46) continue;
    const toPal = Math.atan2(pal.y - p.y, pal.x - p.x);
    if (Math.abs(wrapAngle(toPal - p.angle)) > 0.96) continue;
    if (d < bestD) { bestD = d; best = pal; }
  }
  return best;
}

function findBayAt(x, y) {
  for (let i = 0; i < BAYS.length; i++) {
    const b = BAYS[i];
    if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) return b;
  }
  return null;
}

function inAnyStagingZone(x, y) {
  return STAGING_ZONES.some(sz => x >= sz.x + 8 && x <= sz.x + sz.w - 8 && y >= sz.y + 8 && y <= sz.y + sz.h - 8);
}

function handleForkAction() {
  if (state.phase !== 'playing') return;
  const p = state.player;
  const fx = p.x + Math.cos(p.angle) * 32;
  const fy = p.y + Math.sin(p.angle) * 32;

  if (!p.carrying) {
    const pal = findPickablePallet();
    if (!pal) {
      sfx.playError();
      showToast('请把货叉对准待叉区(C北/B南/D南)里的托盘再叉货', 'warn');
      return;
    }
    p.carrying = pal;
    state.pallets = state.pallets.filter(item => item.id !== pal.id);
    if (state.tutorialStep === 1) state.tutorialStep = 2;
    sfx.playPickup();
    spawnParticles(pal.x, pal.y, pal.items[pal.items.length - 1].color, 10);

    const topBay = pal.items[pal.items.length - 1];
    const legDist = dist(p.x, p.y, topBay.x + topBay.w / 2, topBay.y + topBay.h / 2);
    const zoneSet = {};
    pal.items.forEach(it => { zoneSet[it.zone] = true; });
    const isFarMix = (zoneSet.A && (zoneSet.D || zoneSet.E)) || (zoneSet.B && zoneSet.E);

    if (legDist >= 1050) {
      sayPlayer(pickRand(RANTS_LAYOUT_DUMB), true);
    } else if (isFarMix) {
      sayPlayer(pickRand(RANTS_FAR_MIX), true);
    } else if (Math.random() < 0.65) {
      const pool = state.difficulty === 'd11' ? RANTS_PICKUP_CHAOS.concat(D11_EXTRA_RANTS) : RANTS_PICKUP_CHAOS;
      sayPlayer(pickRand(pool), true);
    } else if (pal.items.length === 2) {
      const top = pal.items[1], bot = pal.items[0];
      sayPlayer('双流向！先去【' + top.id + '】卸上层，再去【' + bot.id + '】！', false);
    } else {
      addFloatText(p.x, p.y - 26, '已叉取 → ' + pal.items[0].id, pal.items[0].color);
    }

    setTimeout(maintainPallets, 1100);
  } else {
    const bay = findBayAt(fx, fy);
    const topItem = p.carrying.items[p.carrying.items.length - 1];

    if (bay) {
      if (bay.id === topItem.id) {
        p.carrying.items.pop();
        state.recentlyClearedBayId = bay.id;
        state.money += 10;
        state.deliveredCount++;
        if (state.tutorialStep === 1 || state.tutorialStep === 2) {
          state.tutorialStep = 3;
          state.tutorialFinishTimer = 4.2;
          storeSet(TUTORIAL_KEY, '1');
        }
        sfx.playCash();
        spawnParticles(fx, fy, bay.color, 18);
        addFloatText(fx, fy - 24, '+¥10  ' + bay.id + ' 装车完成!', '#fde047');

        if (p.carrying.items.length === 0) {
          p.carrying = null;
          showToast('💰 ' + bay.id + ' 完成 +¥10！' + pickRand(RANTS_MONEY), 'good');
        } else {
          const nextItem = p.carrying.items[0];
          const nextDist = dist(bay.x + bay.w / 2, bay.y + bay.h / 2, nextItem.x + nextItem.w / 2, nextItem.y + nextItem.h / 2);
          showToast('💰 上层 ' + bay.id + ' 已卸 (+¥10)！快送下层 → 【' + nextItem.id + '】', 'good');
          if (nextDist >= 1050) sayPlayer(pickRand(RANTS_LAYOUT_DUMB), true);
          else sayPlayer('上层' + bay.id + '卸完+10块，冲下层' + nextItem.id + '！', false);
        }
      } else {
        if (p.carrying.items.length === 2 && p.carrying.items[0].id === bay.id) {
          sfx.playError();
          showToast('❌ ' + bay.id + ' 压在下面呢！先去【' + topItem.id + '】把上层卸了！', 'bad');
          addFloatText(fx, fy - 22, '先卸上层 ' + topItem.id + '!', '#fca5a5');
        } else {
          sfx.playError();
          showToast('❌ 流向不对！这里是 ' + bay.id + '，上层发往【' + topItem.id + '】', 'bad');
        }
      }
      return;
    }

    if (inAnyStagingZone(fx, fy)) {
      const ret = p.carrying;
      ret.x = fx; ret.y = fy;
      state.pallets.push(ret);
      p.carrying = null;
      sfx.playPickup();
      addFloatText(fx, fy - 20, '已放回待叉区', '#cbd5e1');
      return;
    }

    sfx.playError();
    showToast('请驶入亮灯的目标货位【' + topItem.id + '】后再卸货', 'warn');
  }
}

function triggerHorn() {
  if (state.phase !== 'playing') return;
  const p = state.player;
  if (p.hornTimer > 0.15) return;
  p.hornTimer = 0.65;
  sfx.playHorn();

  let reacted = false;
  state.ais.forEach(ai => {
    if (dist(p.x, p.y, ai.x, ai.y) < 230) { ai.honkYield = 2.4; reacted = true; }
  });
  state.workers.forEach(w => {
    if (dist(p.x, p.y, w.x, w.y) < 200) {
      if (w.isCaptain) {
        w.bubble = '滴滴啥呢！没看见队长巡场吗！';
        w.bubbleTimer = 2.4;
        w.yieldTimer = 1.0;
      } else {
        w.yieldTimer = 2.4;
        w.bubble = '来了来了，先过！';
        w.bubbleTimer = 2.0;
      }
      reacted = true;
    }
  });
  addFloatText(p.x, p.y - 30, reacted ? '📢 嘀嘀！前方让行' : '📢 嘀嘀！', reacted ? '#38bdf8' : '#fde047');
}

// =========================================================================
// UPDATE LOOP (PHYSICS, AI, WORKERS, TIMERS, ACTION PROMPT)
// =========================================================================
function updatePlayer(dt) {
  const p = state.player;
  const carryFactor = p.carrying ? 0.92 : 1.0;
  state.corridorClear = checkCorridorClear();
  const isBoostActive = Boolean(touchInput.boost && state.corridorClear && !touchInput.joyRev);
  p.boosting = isBoostActive;

  const boostMult = isBoostActive ? 1.55 : 1.0;
  const maxFwd = 176 * carryFactor * boostMult;
  const maxRev = 110 * carryFactor;
  const accel = 305 * (isBoostActive ? 1.55 : 1.0);
  const brakeDecel = 430;
  const drag = 240;
  const maxSteer = 0.85;

  const joyMag = Math.hypot(touchInput.joyX, touchInput.joyY);

  if (state.touchMode === 'joystick' && (joyMag > 0.12 || touchInput.joyRev || isBoostActive)) {
    if (touchInput.joyRev) {
      const targetSpd = -maxRev * 0.88;
      p.speed = lerp(p.speed, targetSpd, Math.min(1, dt * 7));
      const revSteer = joyMag > 0.14 ? clamp(touchInput.joyX, -1, 1) * maxSteer * 0.75 : 0;
      p.steerAngle = lerp(p.steerAngle, revSteer, Math.min(1, dt * 10));
      const angVel = (p.speed / 27) * Math.tan(p.steerAngle);
      p.angle = wrapAngle(p.angle + angVel * dt);
      p.x += Math.cos(p.angle) * p.speed * dt;
      p.y += Math.sin(p.angle) * p.speed * dt;
    } else if (joyMag > 0.12) {
      const desiredAng = Math.atan2(touchInput.joyY, touchInput.joyX);
      const diff = wrapAngle(desiredAng - p.angle);
      const turnStep = clamp(diff, -5.6 * dt, 5.6 * dt);
      p.angle = wrapAngle(p.angle + turnStep);
      p.steerAngle = clamp(diff * 0.9, -maxSteer, maxSteer);

      const turnSlow = Math.abs(diff) > 1.35 ? 0.42 : (Math.abs(diff) > 0.65 ? 0.72 : 1.0);
      const targetSpd = (isBoostActive ? 1.0 : clamp(joyMag, 0, 1)) * maxFwd * turnSlow;
      if (p.speed < targetSpd) p.speed = Math.min(targetSpd, p.speed + accel * 1.15 * dt);
      else p.speed = Math.max(targetSpd, p.speed - brakeDecel * dt);

      p.x += Math.cos(p.angle) * p.speed * dt;
      p.y += Math.sin(p.angle) * p.speed * dt;
    } else {
      // Holding ⚡ 加速 straight ahead even without moving joystick!
      p.steerAngle = lerp(p.steerAngle, 0, Math.min(1, dt * 10));
      p.speed = Math.min(maxFwd, p.speed + accel * 1.15 * dt);
      p.x += Math.cos(p.angle) * p.speed * dt;
      p.y += Math.sin(p.angle) * p.speed * dt;
    }
  } else {
    if (state.touchMode === 'lever' && Math.abs(touchInput.steerAxis) > 0.01) {
      p.steerAngle = lerp(p.steerAngle, touchInput.steerAxis * maxSteer, Math.min(1, dt * 14));
    } else {
      const cRate = 5.6;
      if (Math.abs(p.steerAngle) < cRate * dt) p.steerAngle = 0;
      else p.steerAngle -= Math.sign(p.steerAngle) * cRate * dt;
    }

    const leverThrottle = state.touchMode === 'lever' ? touchInput.throttleAxis : 0;
    const throttleVal = isBoostActive ? 1.0 : leverThrottle;
    if (Math.abs(throttleVal) > 0.02) {
      const targetSpd = throttleVal > 0 ? (throttleVal * maxFwd) : (throttleVal * maxRev);
      if (Math.sign(targetSpd) !== Math.sign(p.speed) && Math.abs(p.speed) > 4) {
        p.speed += Math.sign(targetSpd) * brakeDecel * dt;
      } else if (Math.abs(p.speed) < Math.abs(targetSpd)) {
        p.speed += Math.sign(targetSpd) * accel * dt;
        if (Math.abs(p.speed) > Math.abs(targetSpd)) p.speed = targetSpd;
      } else {
        p.speed = lerp(p.speed, targetSpd, Math.min(1, dt * 8));
      }
    } else {
      if (Math.abs(p.speed) <= drag * dt) p.speed = 0;
      else p.speed -= Math.sign(p.speed) * drag * dt;
    }

    const wheelbase = 27;
    if (Math.abs(p.speed) > 0.4) {
      const angVel = (p.speed / wheelbase) * Math.tan(p.steerAngle);
      const pivotOffset = 10;
      const px = p.x + Math.cos(p.angle) * pivotOffset;
      const py = p.y + Math.sin(p.angle) * pivotOffset;
      const newAng = wrapAngle(p.angle + angVel * dt);
      const md = p.speed * dt;
      p.angle = newAng;
      p.x = px + Math.cos(newAng) * md - Math.cos(newAng) * pivotOffset;
      p.y = py + Math.sin(newAng) * md - Math.sin(newAng) * pivotOffset;
    }
  }

  // Turbo exhaust particles when boosting!
  if (isBoostActive && Math.abs(p.speed) > 80 && Math.random() < 0.72) {
    const bx = p.x - Math.cos(p.angle) * 24 + (Math.random() - 0.5) * 10;
    const by = p.y - Math.sin(p.angle) * 24 + (Math.random() - 0.5) * 10;
    state.particles.push({
      x: bx, y: by,
      vx: -Math.cos(p.angle) * (70 + Math.random() * 55),
      vy: -Math.sin(p.angle) * (70 + Math.random() * 55),
      r: 2.4 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#38bdf8' : '#fde047',
      life: 0.55
    });
  }

  p.forkLift = lerp(p.forkLift, p.carrying ? 1 : 0, Math.min(1, dt * 10));
  if (p.hornTimer > 0) p.hornTimer = Math.max(0, p.hornTimer - dt);
  if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);
  if (p.vehicleInvuln > 0) p.vehicleInvuln = Math.max(0, p.vehicleInvuln - dt);

  if (state.recentlyClearedBayId) {
    const clearedBay = BAYS.find(b => b.id === state.recentlyClearedBayId);
    if (clearedBay && !circlesTouchRect(getForkliftCircles(p), clearedBay.solid)) {
      state.recentlyClearedBayId = null;
    }
  }

  let hit = null;
  for (let iter = 0; iter < 3; iter++) {
    const circles = getForkliftCircles(p);
    for (let ci = 0; ci < circles.length; ci++) {
      const c = circles[ci];
      for (let wi = 0; wi < STATIC_WALLS.length; wi++) {
        const res = resolveCircleRect(c.x, c.y, c.r, STATIC_WALLS[wi]);
        if (res) {
          p.x += res.nx * res.overlap; p.y += res.ny * res.overlap;
          const vn = (Math.cos(p.angle) * p.speed) * res.nx + (Math.sin(p.angle) * p.speed) * res.ny;
          if (vn < 0) {
            const impact = Math.abs(vn);
            p.speed *= 0.42;
            if (!hit || impact > hit.impact) hit = { impact, px: res.px, py: res.py };
          }
        }
      }
      for (let bi = 0; bi < BAYS.length; bi++) {
        const b = BAYS[bi];
        if (isBayOpen(b.id)) continue;
        const res = resolveCircleRect(c.x, c.y, c.r, b.solid);
        if (res) {
          p.x += res.nx * res.overlap; p.y += res.ny * res.overlap;
          const vn = (Math.cos(p.angle) * p.speed) * res.nx + (Math.sin(p.angle) * p.speed) * res.ny;
          if (vn < 0) {
            const impact = Math.abs(vn);
            p.speed *= 0.42;
            if (!hit || impact > hit.impact) hit = { impact, px: res.px, py: res.py };
          }
        }
      }
    }
  }

  if (hit && hit.impact > 28 && p.hitCooldown <= 0) {
    p.hitCooldown = 0.95;
    addViolation('💥 剐蹭货垛', pickRand(RANTS_BUMP), hit.px, hit.py);
  }

  sfx.updateMotor(Math.abs(p.speed), p.speed < -2, dt, state.phase === 'playing', p.boosting);
}

function updateAIs(dt) {
  const p = state.player;
  for (let i = 0; i < state.ais.length; i++) {
    const ai = state.ais[i];
    if (ai.honkYield > 0) ai.honkYield = Math.max(0, ai.honkYield - dt);

    const target = ai.route[ai.wpIndex];
    const dx = target.x - ai.x, dy = target.y - ai.y;
    if (Math.hypot(dx, dy) < 20) ai.wpIndex = (ai.wpIndex + 1) % ai.route.length;

    const desiredAng = Math.atan2(dy, dx);
    const diff = wrapAngle(desiredAng - ai.angle);
    ai.angle = wrapAngle(ai.angle + clamp(diff, -2.8 * dt, 2.8 * dt));
    ai.steerAngle = clamp(diff * 1.4, -0.65, 0.65);

    const fx = Math.cos(ai.angle), fy = Math.sin(ai.angle);
    let wantSpd = ai.maxSpeed;
    ai.yielding = false;
    if (Math.abs(diff) > 0.4) wantSpd *= 0.55;
    if (ai.honkYield > 0) { wantSpd *= 0.18; ai.yielding = true; }

    const pdx = p.x - ai.x, pdy = p.y - ai.y, pD = Math.hypot(pdx, pdy);
    if (p.vehicleInvuln <= 0 && pD < 112 && (pdx * fx + pdy * fy) / (pD || 1) > 0.48) {
      wantSpd = pD < 66 ? 0 : ai.maxSpeed * 0.25;
      ai.yielding = true;
    }

    for (let j = 0; j < state.ais.length; j++) {
      if (i === j) continue;
      const o = state.ais[j];
      const odx = o.x - ai.x, ody = o.y - ai.y, oD = Math.hypot(odx, ody);
      if (oD < 92 && (odx * fx + ody * fy) / (oD || 1) > 0.52) {
        const facing = ((ai.x - o.x) * Math.cos(o.angle) + (ai.y - o.y) * Math.sin(o.angle)) / (oD || 1);
        if (!(facing > 0.5 && i < j)) { wantSpd = oD < 60 ? 0 : ai.maxSpeed * 0.25; ai.yielding = true; }
      }
    }

    ai.speed = lerp(ai.speed, wantSpd, Math.min(1, dt * 5.5));
    ai.x += Math.cos(ai.angle) * ai.speed * dt;
    ai.y += Math.sin(ai.angle) * ai.speed * dt;

    if (p.vehicleInvuln > 0) continue;

    const pC = getForkliftCircles(p), aC = getForkliftCircles(ai);
    let hit = false, hx = 0, hy = 0;
    for (let pi = 0; pi < pC.length && !hit; pi++) {
      for (let aiIdx = 0; aiIdx < aC.length; aiIdx++) {
        const cd = Math.hypot(pC[pi].x - aC[aiIdx].x, pC[pi].y - aC[aiIdx].y);
        if (cd < pC[pi].r + aC[aiIdx].r && cd > 0.001) {
          hit = true; hx = (pC[pi].x + aC[aiIdx].x) / 2; hy = (pC[pi].y + aC[aiIdx].y) / 2;
          break;
        }
      }
    }
    if (hit) {
      p.vehicleInvuln = 3.0;
      p.hitCooldown = Math.max(p.hitCooldown, 0.8);
      addViolation('🚨 撞到 ' + ai.id + ' (3秒免撞)', pickRand(RANTS_BUMP), hx, hy);
    }
  }
}

function updateWorkers(dt) {
  const p = state.player;
  const pCircles = getForkliftCircles(p);
  for (let i = state.workers.length - 1; i >= 0; i--) {
    const w = state.workers[i];
    if (w.bubbleTimer > 0) w.bubbleTimer = Math.max(0, w.bubbleTimer - dt);
    if (w.hitGuard > 0) w.hitGuard = Math.max(0, w.hitGuard - dt);
    if (w.yieldTimer > 0) {
      w.yieldTimer = Math.max(0, w.yieldTimer - dt);
    } else {
      const tx = w.dir > 0 ? w.x2 : w.x1, ty = w.dir > 0 ? w.y2 : w.y1;
      const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy);
      if (!w.isCaptain && dist(w.x, w.y, p.x, p.y) < 62 && Math.abs(p.speed) > 15) {
        // pause
      } else if (d < 4) {
        w.dir *= -1;
      } else {
        w.angle = Math.atan2(dy, dx);
        w.x += (dx / d) * w.speed * dt;
        w.y += (dy / d) * w.speed * dt;
        w.walkPhase += dt * 7;
      }
    }

    let hitCircle = null;
    for (let ci = 0; ci < pCircles.length; ci++) {
      if (Math.hypot(pCircles[ci].x - w.x, pCircles[ci].y - w.y) < pCircles[ci].r + 10) {
        hitCircle = pCircles[ci];
        break;
      }
    }

    if (hitCircle) {
      if (w.isCaptain) {
        const cdx = hitCircle.x - w.x, cdy = hitCircle.y - w.y;
        const cd = Math.hypot(cdx, cdy) || 1;
        const push = (hitCircle.r + 12) - cd;
        if (push > 0) {
          p.x += (cdx / cd) * push * 0.55;
          p.y += (cdy / cd) * push * 0.55;
          w.x -= (cdx / cd) * push * 0.65;
          w.y -= (cdy / cd) * push * 0.65;
        }
        p.speed *= -0.2;
        if (w.hitGuard <= 0) {
          w.hitGuard = 1.6;
          w.yieldTimer = 2.0;
          w.bubble = pickRand(CAPTAIN_HIT_LINES);
          w.bubbleTimer = 2.8;
          p.hitCooldown = 0.9;
          spawnParticles(w.x, w.y, '#ef4444', 14);
          addViolation('🚨 铲到' + w.name, pickRand(RANTS_CAPTAIN_HIT), w.x, w.y);
        }
      } else {
        const wx = w.x, wy = w.y, wname = w.name;
        state.workers.splice(i, 1);
        p.speed *= 0.45;
        p.hitCooldown = 0.8;
        spawnParticles(wx, wy, '#facc15', 14);
        spawnParticles(wx, wy, '#ffffff', 8);
        addViolation('💥 ' + wname + '被撞了', pickRand(RANTS_WORKER_HIT), wx, wy);
      }
    }
  }
}

function updateShiftTimer(dt) {
  if (state.phase !== 'playing') return;
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.timeLeft <= 30 && !state.warned30s) {
    state.warned30s = true;
    sfx.bgmSetHurry(true);
    showToast('⏰ 最后 30 秒冲刺！多卸一票多赚十块！', 'warn');
  }
  if (state.timeLeft <= 0) finishShiftTimeUp();
}

function updateEffects(dt) {
  state.elapsed += dt;
  state.beaconPhase += dt * 7.5;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);
  if (state.timerFlash > 0) state.timerFlash = Math.max(0, state.timerFlash - dt);
  if (state.tutorialStep === 3 && state.tutorialFinishTimer > 0) {
    state.tutorialFinishTimer -= dt;
    if (state.tutorialFinishTimer <= 0) state.tutorialStep = 0;
  }
  if (state.speechBubble) {
    state.speechBubble.timer -= dt;
    if (state.speechBubble.timer <= 0) state.speechBubble = null;
  }

  for (let i = state.toasts.length - 1; i >= 0; i--) {
    state.toasts[i].life -= dt;
    if (state.toasts[i].life <= 0) state.toasts.splice(i, 1);
  }

  if (state.phase === 'playing') {
    state.ambientRantTimer -= dt;
    if (state.ambientRantTimer <= 0) {
      state.ambientRantTimer = state.difficulty === 'd11' ? (13 + Math.random() * 6) : (18 + Math.random() * 8);
      if (!state.speechBubble) {
        const ch = getCurrentChar();
        const pool = state.difficulty === 'd11'
          ? AMBIENT_DRIVER_RANTS.concat(D11_EXTRA_RANTS, ch.rants)
          : AMBIENT_DRIVER_RANTS.concat(ch.rants);
        sayPlayer(pickRand(pool), true);
      }
    }
    state.workerRantTimer -= dt;
    if (state.workerRantTimer <= 0 && state.workers.length > 0) {
      state.workerRantTimer = 4.2 + Math.random() * 3.2;
      const idleWorkers = state.workers.filter(w => w.bubbleTimer <= 0);
      if (idleWorkers.length > 0) {
        const w = pickRand(idleWorkers);
        w.bubble = w.isCaptain ? pickRand(CAPTAIN_IDLE_LINES) : pickRand(WORKER_IDLE_RANTS);
        w.bubbleTimer = 3.2;
      }
    }

    // Update bottom action prompt hint
    const p = state.player;
    const fx = p.x + Math.cos(p.angle) * 32;
    const fy = p.y + Math.sin(p.angle) * 32;
    state.actionPrompt = null;
    if (!p.carrying) {
      const pal = findPickablePallet();
      if (pal) {
        const top = pal.items[pal.items.length - 1];
        state.actionPrompt = {
          text: '📦 点右侧【叉货】拾取 → ' + (pal.items.length === 2 ? (top.id + '+' + pal.items[0].id) : top.id),
          color: '#38bdf8'
        };
      }
    } else {
      const bay = findBayAt(fx, fy);
      const top = p.carrying.items[p.carrying.items.length - 1];
      if (bay && bay.id === top.id) {
        state.actionPrompt = { text: '✅ 已对准 ' + bay.id + '！点【卸货】立赚 +¥10', color: '#4ade80' };
      } else if (bay) {
        state.actionPrompt = { text: '❗ 这里是 ' + bay.id + '，请先送顶层【' + top.id + '】', color: '#f87171' };
      }
    }
  } else {
    state.actionPrompt = null;
  }

  state.pallets.forEach(pal => {
    if (pal.spawnAnim > 0) pal.spawnAnim = Math.max(0, pal.spawnAnim - dt * 3);
  });
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.92; pt.vy *= 0.92; pt.life -= dt * 2;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floatTexts.length - 1; i >= 0; i--) {
    const ft = state.floatTexts[i];
    ft.y -= 26 * dt; ft.life -= dt * 0.75;
    if (ft.life <= 0) state.floatTexts.splice(i, 1);
  }
}

function step(dt) {
  if (state.phase === 'playing') {
    updateShiftTimer(dt);
    updatePlayer(dt);
    updateAIs(dt);
    updateWorkers(dt);
    updateEffects(dt);
  } else if (state.phase === 'violation') {
    if (state.timerFlash > 0) state.timerFlash = Math.max(0, state.timerFlash - dt);
  if (state.tutorialStep === 3 && state.tutorialFinishTimer > 0) {
    state.tutorialFinishTimer -= dt;
    if (state.tutorialFinishTimer <= 0) state.tutorialStep = 0;
  }
  } else {
    state.beaconPhase += dt * 5;
  }
}

// =========================================================================
// NATIVE WECHAT SHARING (Share Card & Full Poster Preview)
// =========================================================================
function buildSharePayload(isAlarm) {
  const ch = getCurrentChar();
  const d = DIFFICULTIES[state.difficulty] || DIFFICULTIES.night;
  const img = createShareCard(state, isAlarm);
  let title;
  if (isAlarm) {
    title = '分拨叉车大作战｜我用【' + ch.name + '】跑' + d.shortName + '完成' + state.deliveredCount + '票，结果意外翻车了！';
  } else if (state.money > 0) {
    title = '分拨叉车大作战｜我化身【' + ch.title + '·' + ch.name + '】跑' + d.shortName + '拿下' + state.money + '分（' + state.deliveredCount + '票），来挑战！';
  } else {
    title = '分拨叉车大作战｜5大打工人角色任选，来比比谁是分拨车神！';
  }
  return img ? { title, imageUrl: img } : { title };
}

function shareToWeChat(isAlarm) {
  if (typeof wx !== 'undefined' && typeof wx.shareAppMessage === 'function') {
    wx.shareAppMessage(buildSharePayload(isAlarm));
  } else {
    showToast('请在微信内体验原生分享转发', 'warn');
  }
}

function previewPosterInWeChat(isAlarm) {
  const img = createPosterImage(state, isAlarm);
  if (img && typeof wx !== 'undefined' && typeof wx.previewImage === 'function') {
    wx.previewImage({ current: img, urls: [img] });
  } else {
    showToast('海报已生成（微信真机支持长按保存/发朋友圈）', 'good');
  }
}

module.exports = {
  state,
  touchInput,
  getBestMoney,
  getCurrentChar,
  getActiveTargetBayId,
  isBayOpen,
  findPickablePallet,
  setCharacter,
  setDifficulty,
  setShiftDuration,
  cycleCamera,
  cycleTouchMode,
  toggleSound,
  resetActiveInputs,
  skipTutorial,
  initWorldPreview,
  startGame,
  showMenu,
  chooseUnlockFastForward,
  chooseTemptation,
  handleForkAction,
  triggerHorn,
  step,
  buildSharePayload,
  shareToWeChat,
  previewPosterInWeChat,
  showToast
};
