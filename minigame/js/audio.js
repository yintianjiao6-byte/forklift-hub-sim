'use strict';

const { BGM_TRACKS } = require('./config');

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.motorOsc = null;
    this.motorGain = null;
    this.revTimer = 0;
    this.alarmInterval = null;
    this.started = false;
    this.bgmMaster = null;
    this.bgmFilter = null;
    this.noiseBuf = null;
    this.bgmTimer = null;
    this.bgmPlaying = false;
    this.bgmMode = 'night';
    this.bgmStep = 0;
    this.bgmPhrase = 0;
    this.bgmNextTime = 0;
    this.bgmDucked = false;
    this.bgmHurry = false;
  }

  init() {
    if (this.started) {
      try {
        if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) {
          this.ctx.resume();
        }
      } catch (_) {}
      return;
    }
    try {
      if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
        this.ctx = wx.createWebAudioContext();
      } else if (typeof AudioContext !== 'undefined') {
        this.ctx = new AudioContext();
      } else if (typeof webkitAudioContext !== 'undefined') {
        this.ctx = new webkitAudioContext();
      }
    } catch (_) {
      this.ctx = null;
    }
    if (!this.ctx) return;

    try {
      this.started = true;
      this.motorOsc = this.ctx.createOscillator();
      this.motorGain = this.ctx.createGain();
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 320;
      this.motorOsc.type = 'sawtooth';
      this.motorOsc.frequency.value = 55;
      this.motorGain.gain.value = 0;
      this.motorOsc.connect(flt);
      flt.connect(this.motorGain);
      this.motorGain.connect(this.ctx.destination);
      this.motorOsc.start();

      // Warm BGM bus
      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 4200;
      this.bgmFilter.Q.value = 0.7;
      this.bgmMaster = this.ctx.createGain();
      this.bgmMaster.gain.value = 0;
      this.bgmFilter.connect(this.bgmMaster);
      this.bgmMaster.connect(this.ctx.destination);

      // Reusable noise buffer for snare & hi-hat
      const sr = this.ctx.sampleRate || 44100;
      const len = Math.floor(sr * 0.45);
      this.noiseBuf = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (_) {
      this.started = false;
      this.ctx = null;
    }
  }

  unlockAudio() {
    this.init();
    if (!this.ctx) return;
    try {
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
      const buf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch (_) {}
  }

  setEnabled(v) {
    this.enabled = Boolean(v);
    if (!this.enabled) {
      this.stopAlarm();
      this.bgmStop();
      try {
        if (this.motorGain && this.ctx) {
          this.motorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
        }
      } catch (_) {}
    }
  }

  _midiToHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  _bgmApplyMix() {
    if (!this.ctx || !this.bgmMaster || !this.bgmFilter) return;
    try {
      const now = this.ctx.currentTime;
      const targetGain = (!this.enabled || !this.bgmPlaying) ? 0.0001 : (this.bgmDucked ? 0.08 : 0.28);
      const targetCut = this.bgmDucked ? 520 : (this.bgmHurry ? 5400 : 4200);
      if (this.bgmMaster.gain.cancelScheduledValues) this.bgmMaster.gain.cancelScheduledValues(now);
      this.bgmMaster.gain.setTargetAtTime(targetGain, now, 0.08);
      if (this.bgmFilter.frequency.cancelScheduledValues) this.bgmFilter.frequency.cancelScheduledValues(now);
      this.bgmFilter.frequency.setTargetAtTime(targetCut, now, 0.1);
    } catch (_) {}
  }

  bgmSetDuck(ducked) {
    this.bgmDucked = Boolean(ducked);
    this._bgmApplyMix();
  }

  bgmSetHurry(hurry) {
    this.bgmHurry = Boolean(hurry);
    this._bgmApplyMix();
  }

  bgmStart(mode) {
    this.bgmMode = BGM_TRACKS[mode] ? mode : 'night';
    if (!this.enabled) return;
    this.init();
    if (!this.ctx || !this.bgmMaster) return;
    try {
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch (_) {}
    if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
    this.bgmPlaying = true;
    this.bgmStep = 0;
    this.bgmPhrase = 0;
    this.bgmNextTime = this.ctx.currentTime + 0.06;
    this._bgmApplyMix();
    this.bgmTimer = setInterval(() => this._bgmScheduler(), 40);
  }

  bgmStop() {
    this.bgmPlaying = false;
    if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
    if (this.ctx && this.bgmMaster) {
      try {
        const now = this.ctx.currentTime;
        if (this.bgmMaster.gain.cancelScheduledValues) this.bgmMaster.gain.cancelScheduledValues(now);
        this.bgmMaster.gain.setTargetAtTime(0.0001, now, 0.06);
      } catch (_) {}
    }
  }

  _bgmScheduler() {
    if (!this.bgmPlaying || !this.enabled || !this.ctx) return;
    if (this.ctx.state && this.ctx.state !== 'running') return;
    const track = BGM_TRACKS[this.bgmMode] || BGM_TRACKS.night;
    const bpm = track.bpm * (this.bgmHurry ? 1.11 : 1.0);
    const stepDur = 60 / bpm / 4;
    const now = this.ctx.currentTime;
    if (this.bgmNextTime < now - 0.25) {
      this.bgmNextTime = now + 0.04;
    }
    let guard = 0;
    while (this.bgmNextTime < now + 0.14 && guard < 8) {
      guard++;
      const swing = (this.bgmStep % 2 === 1) ? (track.swing || 0) : 0;
      try {
        this._bgmTriggerStep(track, this.bgmStep, this.bgmPhrase, this.bgmNextTime + swing, stepDur);
      } catch (_) {}
      this.bgmStep++;
      if (this.bgmStep >= 64) {
        this.bgmStep = 0;
        this.bgmPhrase = (this.bgmPhrase + 1) % 2;
      }
      this.bgmNextTime += stepDur;
    }
  }

  _bgmKick(t, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(142, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    osc.connect(g);
    g.connect(this.bgmFilter);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  _bgmSnare(t, vol, tight) {
    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = tight ? 2200 : 1650;
      bp.Q.value = 0.8;
      const ng = this.ctx.createGain();
      const dur = tight ? 0.09 : 0.15;
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(vol * 0.85, t + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.bgmFilter);
      src.start(t);
      src.stop(t + dur + 0.02);
    }
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(205, t);
    osc.frequency.exponentialRampToValueAtTime(118, t + 0.06);
    og.gain.setValueAtTime(0.0001, t);
    og.gain.linearRampToValueAtTime(vol * 0.55, t + 0.003);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.connect(og);
    og.connect(this.bgmFilter);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  _bgmHat(t, open, vol) {
    if (!this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const g = this.ctx.createGain();
    const dur = open ? 0.1 : 0.032;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmFilter);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  _bgmBass(t, midi, dur, vol, wave, cut) {
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = wave || 'sawtooth';
    osc.frequency.setValueAtTime(this._midiToHz(midi), t);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cut * 1.9, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(180, cut * 0.65), t + dur);
    flt.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.bgmFilter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _bgmChord(t, notes, dur, vol, wave) {
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    flt.type = 'lowpass';
    flt.frequency.value = 1650;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    flt.connect(g);
    g.connect(this.bgmFilter);
    const perOsc = 1 / Math.max(1, notes.length);
    for (let i = 0; i < notes.length; i++) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = wave || 'triangle';
      osc.frequency.setValueAtTime(this._midiToHz(notes[i]), t);
      og.gain.value = perOsc;
      osc.connect(og);
      og.connect(flt);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }

  _bgmLead(t, midi, dur, vol, wave, cut) {
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = wave || 'triangle';
    osc.frequency.setValueAtTime(this._midiToHz(midi), t);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cut || 2600, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(550, (cut || 2600) * 0.35), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.bgmFilter);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  _bgmTriggerStep(track, step, phrase, t, stepDur) {
    const bar = Math.floor(step / 16);
    const s16 = step % 16;

    if (track.kick[s16]) this._bgmKick(t, track.kickVol);
    if (track.snare[s16]) this._bgmSnare(t, track.snareVol, track.tightSnare);
    if (track.hat[s16]) this._bgmHat(t, track.hat[s16] === 2, track.hatVol);

    const bNote = track.bass[step];
    if (bNote) {
      this._bgmBass(t, bNote, stepDur * (track.bassLen || 1.7), track.bassVol, track.bassWave, track.bassCut);
    }

    if (track.chordSteps[s16]) {
      const chordNotes = track.chords[bar];
      const cLen = track.chordSteps[s16] * stepDur;
      this._bgmChord(t, chordNotes, cLen, track.chordVol, track.chordWave);
    }

    if (track.arp && s16 % 2 === 0) {
      const arpSeq = track.arp[bar];
      const aNote = arpSeq[(s16 / 2) % arpSeq.length];
      this._bgmLead(t, aNote, stepDur * 1.4, track.arpVol, 'triangle', 1900);
    }

    const melMap = phrase === 0 ? track.melA : track.melB;
    const mEntry = melMap[step];
    if (mEntry) {
      this._bgmLead(t, mEntry[0], stepDur * mEntry[1] * 0.95, track.leadVol, track.leadWave, track.leadCut);
    }
  }

  updateMotor(speedAbs, isRev, dt, active, boosting) {
    if (!this.ctx || !this.motorGain) return;
    try {
      const now = this.ctx.currentTime;
      if (!this.enabled || !active) {
        this.motorGain.gain.setTargetAtTime(0, now, 0.05);
        return;
      }
      const ratio = Math.min(1.55, speedAbs / 160);
      const boostPitch = boosting ? 48 : 0;
      this.motorOsc.frequency.setTargetAtTime(56 + ratio * 135 + boostPitch, now, 0.05);
      this.motorGain.gain.setTargetAtTime(0.01 + Math.min(1, ratio) * 0.025 + (boosting ? 0.008 : 0), now, 0.05);
      if (isRev && speedAbs > 8) {
        this.revTimer -= dt;
        if (this.revTimer <= 0) {
          this.revTimer = 0.52;
          this.tone(1180, 0.14, 'square', 0.04);
        }
      } else {
        this.revTimer = 0.08;
      }
    } catch (_) {}
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.enabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol || 0.08, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (_) {}
  }

  playPickup() {
    this.tone(240, 0.12, 'triangle', 0.09, 410);
    setTimeout(() => this.tone(520, 0.1, 'sine', 0.07), 85);
  }

  playCash() {
    this.tone(660, 0.1, 'triangle', 0.1);
    setTimeout(() => this.tone(880, 0.12, 'triangle', 0.11), 80);
    setTimeout(() => this.tone(1320, 0.22, 'sine', 0.11), 160);
  }

  playHorn() {
    this.tone(420, 0.15, 'sawtooth', 0.075);
    this.tone(525, 0.15, 'sawtooth', 0.06);
    setTimeout(() => {
      this.tone(420, 0.2, 'sawtooth', 0.075);
      this.tone(525, 0.2, 'sawtooth', 0.06);
    }, 160);
  }

  playBump() { this.tone(145, 0.18, 'sawtooth', 0.11, 52); }

  playError() {
    this.tone(220, 0.13, 'square', 0.06);
    setTimeout(() => this.tone(165, 0.16, 'square', 0.06), 120);
  }

  playViolationLock() {
    this.tone(520, 0.18, 'sawtooth', 0.09, 260);
    setTimeout(() => this.tone(520, 0.25, 'sawtooth', 0.09, 210), 220);
  }

  playShiftBell() {
    this.tone(587, 0.16, 'triangle', 0.11);
    setTimeout(() => this.tone(784, 0.18, 'triangle', 0.11), 140);
    setTimeout(() => this.tone(1046, 0.35, 'sine', 0.12), 290);
  }

  startFireAlarm() {
    this.stopAlarm();
    if (!this.enabled || !this.ctx) return;
    let toggle = false;
    const pulse = () => {
      if (!this.enabled || !this.ctx) return;
      toggle = !toggle;
      this.tone(toggle ? 980 : 640, 0.32, 'sawtooth', 0.11, toggle ? 1320 : 520);
    };
    pulse();
    this.alarmInterval = setInterval(pulse, 360);
  }

  stopAlarm() {
    if (this.alarmInterval) { clearInterval(this.alarmInterval); this.alarmInterval = null; }
  }
}

module.exports = new SoundEngine();
