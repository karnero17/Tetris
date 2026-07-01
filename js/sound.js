// ============================================================================
// sound.js — Efeitos sonoros sintetizados via WebAudio API (sem arquivos externos)
// ============================================================================
(function (NS) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.masterGain = null;
    }

    // O AudioContext só pode ser criado após uma interação do usuário (política dos navegadores)
    ensureContext() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.25;
      this.masterGain.connect(this.ctx.destination);
    }

    setEnabled(v) {
      this.enabled = v;
    }

    setVolume(v) {
      if (this.masterGain) this.masterGain.gain.value = v;
    }

    tone(freq, duration, type = 'sine', gainStart = 0.35, delay = 0) {
      if (!this.enabled) return;
      this.ensureContext();
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(gainStart, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }

    move() {
      this.tone(220, 0.04, 'square', 0.12);
    }

    rotate() {
      this.tone(330, 0.06, 'triangle', 0.18);
    }

    lock() {
      this.tone(140, 0.08, 'square', 0.2);
    }

    hold() {
      this.tone(260, 0.07, 'sine', 0.15);
    }

    softDrop() {
      this.tone(180, 0.02, 'square', 0.08);
    }

    hardDrop() {
      this.tone(90, 0.12, 'sawtooth', 0.25);
    }

    clearLine(count) {
      const base = 440;
      for (let i = 0; i < count; i++) {
        this.tone(base + i * 120, 0.15, 'triangle', 0.25, i * 0.05);
      }
    }

    tetris() {
      [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.2, 'sawtooth', 0.3, i * 0.06));
    }

    tspin() {
      [392, 587, 880].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.28, i * 0.05));
    }

    garbageSend() {
      this.tone(80, 0.2, 'sawtooth', 0.2);
    }

    garbageReceive() {
      this.tone(60, 0.3, 'square', 0.25);
    }

    levelUp() {
      [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.15, 'sine', 0.25, i * 0.07));
    }

    gameOver(win) {
      const notes = win ? [523, 659, 784, 1046, 1318] : [392, 349, 293, 220];
      notes.forEach((f, i) => this.tone(f, 0.3, win ? 'triangle' : 'sawtooth', 0.28, i * 0.12));
    }

    countdown() {
      this.tone(500, 0.1, 'square', 0.2);
    }

    go() {
      this.tone(900, 0.25, 'triangle', 0.3);
    }
  }

  NS.sound = new SoundEngine();
})(window.TVS = window.TVS || {});
