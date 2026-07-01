// ============================================================================
// ui.js — Gerencia as telas sobrepostas ao canvas (menu, pausa, fim de jogo,
// contagem regressiva). Usa elementos HTML/CSS reais para facilitar interação.
// ============================================================================
(function (NS) {
  'use strict';

  class UI {
    constructor() {
      this.menu = document.getElementById('menu-overlay');
      this.pauseOverlay = document.getElementById('pause-overlay');
      this.gameOverOverlay = document.getElementById('gameover-overlay');
      this.countdownOverlay = document.getElementById('countdown-overlay');
      this.selectedDifficulty = 'medium';
      this._bindDifficultyButtons();
    }

    _bindDifficultyButtons() {
      const btns = this.menu.querySelectorAll('.diff-btn');
      btns.forEach((b) => {
        b.addEventListener('click', () => {
          btns.forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          this.selectedDifficulty = b.dataset.difficulty;
        });
      });
    }

    onStart(cb) {
      document.getElementById('start-btn').addEventListener('click', () => cb(this.selectedDifficulty));
    }

    onRestart(cb) {
      document.getElementById('restart-btn').addEventListener('click', cb);
    }

    onBackToMenu(cb) {
      document.getElementById('menu-btn').addEventListener('click', cb);
    }

    onResume(cb) {
      document.getElementById('resume-btn').addEventListener('click', cb);
    }

    onSoundToggle(cb) {
      document.getElementById('sound-toggle').addEventListener('change', (e) => cb(e.target.checked));
    }

    onVolumeChange(cb) {
      document.getElementById('volume-slider').addEventListener('input', (e) => cb(parseFloat(e.target.value)));
    }

    hideMenu() {
      this.menu.classList.add('hidden');
    }

    showMenu() {
      this.menu.classList.remove('hidden');
    }

    showPause() {
      this.pauseOverlay.classList.remove('hidden');
    }

    hidePause() {
      this.pauseOverlay.classList.add('hidden');
    }

    showGameOver(title, subtitle, statsHtml) {
      document.getElementById('gameover-title').textContent = title;
      document.getElementById('gameover-subtitle').textContent = subtitle;
      document.getElementById('gameover-stats').innerHTML = statsHtml;
      this.gameOverOverlay.classList.remove('hidden');
    }

    hideGameOver() {
      this.gameOverOverlay.classList.add('hidden');
    }

    showCountdown(text) {
      document.getElementById('countdown-text').textContent = text;
      this.countdownOverlay.classList.remove('hidden');
    }

    hideCountdown() {
      this.countdownOverlay.classList.add('hidden');
    }
  }

  NS.UI = UI;
})(window.TVS = window.TVS || {});
