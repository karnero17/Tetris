// ============================================================================
// main.js — Ponto de entrada. Liga input do jogador, os dois motores de jogo
// (Jogador e CPU), a IA, o renderer, os efeitos, o som e a UI de telas.
// Depende de todos os outros módulos (devem ser carregados antes deste).
// ============================================================================
(function (NS) {
  'use strict';

  const { Game } = NS;
  const { CPUController, DIFFICULTIES } = NS;
  const { Renderer, LAYOUT, CELL, BOARD_W, BOARD_H } = NS;
  const { EffectsSystem } = NS;
  const { sound } = NS;
  const { UI } = NS;

  // PRNG determinístico simples (mulberry32) — usado para dar às duas bags de
  // peças (jogador e CPU) exatamente a mesma sequência, tornando a partida justa.
  function mulberry32(seed) {
    let a = seed;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const DAS_DELAY = 0.17;
  const ARR_RATE = 0.045;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const renderer = new Renderer(ctx);
  const ui = new UI();

  let playerGame = null;
  let cpuGame = null;
  let cpuController = null;
  let effectsPlayer = new EffectsSystem();
  let effectsCpu = new EffectsSystem();

  let appState = 'menu';
  let countdownValue = 3;
  let countdownTimer = 0;

  const input = {
    dasDirection: 0,
    dasTimer: 0,
    softDrop: false,
  };

  let matchTime = 0;

  function startMatch(difficultyKey) {
    const seed = Math.floor(Math.random() * 0xffffffff);
    playerGame = new Game('Jogador', mulberry32(seed));
    cpuGame = new Game('CPU', mulberry32(seed));
    cpuController = new CPUController(cpuGame, difficultyKey);
    effectsPlayer = new EffectsSystem();
    effectsCpu = new EffectsSystem();
    matchTime = 0;

    input.dasDirection = 0;
    input.softDrop = false;
    playerGame.toggleSoftDrop(false);

    ui.hideMenu();
    ui.hideGameOver();
    beginCountdown();
  }

  function beginCountdown() {
    appState = 'countdown';
    countdownValue = 3;
    countdownTimer = 1.0;
    ui.showCountdown('3');
    sound.countdown();
  }

  function updateCountdown(dt) {
    countdownTimer -= dt;
    if (countdownTimer <= 0) {
      countdownValue--;
      if (countdownValue <= 0) {
        ui.showCountdown('VAI!');
        sound.go();
        appState = 'playing';
        setTimeout(() => ui.hideCountdown(), 500);
      } else {
        ui.showCountdown(String(countdownValue));
        sound.countdown();
        countdownTimer = 1.0;
      }
    }
  }

  function togglePause() {
    if (appState === 'playing') {
      appState = 'paused';
      ui.showPause();
    } else if (appState === 'paused') {
      appState = 'playing';
      ui.hidePause();
    }
  }

  function endMatch() {
    appState = 'gameover';
    const playerLost = playerGame.gameOver;
    const cpuLost = cpuGame.gameOver;
    const playerWon = cpuLost && !playerLost;

    sound.gameOver(playerWon);

    const title = playerWon ? 'VITÓRIA!' : 'DERROTA';
    const subtitle = playerWon ? 'Você venceu a CPU!' : 'A CPU venceu esta partida.';

    const statsHtml = `
      <div><span>Sua pontuação</span><strong>${playerGame.score}</strong></div>
      <div><span>Pontuação da CPU</span><strong>${cpuGame.score}</strong></div>
      <div><span>Suas linhas</span><strong>${playerGame.lines}</strong></div>
      <div><span>Seus Tetris</span><strong>${playerGame.stats.tetrises}</strong></div>
      <div><span>Seus T-Spins</span><strong>${playerGame.stats.tspins}</strong></div>
      <div><span>Maior combo</span><strong>${playerGame.stats.maxCombo}</strong></div>
    `;

    ui.showGameOver(title, subtitle, statsHtml);
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }

    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      togglePause();
      return;
    }

    if (appState !== 'playing' || !playerGame || playerGame.gameOver) return;
    if (e.repeat) return;

    switch (e.key) {
      case 'ArrowLeft':
        if (playerGame.tryMove(-1, 0)) sound.move();
        input.dasDirection = -1;
        input.dasTimer = DAS_DELAY;
        break;
      case 'ArrowRight':
        if (playerGame.tryMove(1, 0)) sound.move();
        input.dasDirection = 1;
        input.dasTimer = DAS_DELAY;
        break;
      case 'ArrowUp':
        if (playerGame.tryRotate(1)) sound.rotate();
        break;
      case 'z':
      case 'Z':
        if (playerGame.tryRotate(-1)) sound.rotate();
        break;
      case 'ArrowDown':
        input.softDrop = true;
        playerGame.toggleSoftDrop(true);
        break;
      case ' ':
        playerGame.hardDrop();
        break;
      case 'c':
      case 'C':
      case 'Shift':
        playerGame.swapHold();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (!playerGame) return;
    switch (e.key) {
      case 'ArrowLeft':
        if (input.dasDirection === -1) input.dasDirection = 0;
        break;
      case 'ArrowRight':
        if (input.dasDirection === 1) input.dasDirection = 0;
        break;
      case 'ArrowDown':
        input.softDrop = false;
        playerGame.toggleSoftDrop(false);
        break;
      default:
        break;
    }
  });

  function updateDAS(dt) {
    if (!playerGame || playerGame.gameOver || input.dasDirection === 0) return;
    input.dasTimer -= dt;
    if (input.dasTimer <= 0) {
      if (playerGame.tryMove(input.dasDirection, 0)) sound.move();
      input.dasTimer = ARR_RATE;
    }
  }

  function processClearEffects(game, effects, boardX, boardY) {
    const info = game.consumeClearInfo();
    if (!info) return;

    const colorGlow = info.tspin ? '#c400ff' : info.lines === 4 ? '#ffd400' : '#00e5ff';
    for (const row of info.rows) {
      effects.spawnLineClear(boardX, boardY + row * CELL, BOARD_W, CELL, colorGlow);
    }

    let label = info.type;
    if (info.b2b) label = 'B2B ' + label;
    effects.spawnText(
      boardX + BOARD_W / 2,
      boardY + BOARD_H / 2 - 20,
      label.toUpperCase(),
      colorGlow,
      info.lines >= 4 || info.tspin ? 22 : 16
    );
    if (info.combo > 1) {
      effects.spawnText(boardX + BOARD_W / 2, boardY + BOARD_H / 2 + 10, `COMBO x${info.combo}`, '#5dffb0', 15);
    }
    if (info.attackSent > 0) {
      effects.spawnText(
        boardX + BOARD_W / 2,
        boardY + BOARD_H / 2 + 30,
        `ENVIOU ${info.attackSent} PEÇA${info.attackSent > 1 ? 'S' : ''}!`,
        '#ff2850',
        13
      );
    }

    effects.addShake(info.lines === 4 ? 6 : info.lines > 0 ? 3 : 0);
  }

  function processGarbageExchange() {
    const sentByPlayer = playerGame.consumeAttackSent();
    if (sentByPlayer > 0) {
      cpuGame.receiveAttack(sentByPlayer);
      effectsCpu.addShake(4);
    }
    const sentByCpu = cpuGame.consumeAttackSent();
    if (sentByCpu > 0) {
      playerGame.receiveAttack(sentByCpu);
      effectsPlayer.addShake(4);
    }
  }

  let lastTime = 0;

  function loop(t) {
    const dt = Math.min(0.05, (t - lastTime) / 1000 || 0);
    lastTime = t;

    if (appState === 'countdown') {
      updateCountdown(dt);
    } else if (appState === 'playing') {
      matchTime += dt;
      updateDAS(dt);
      playerGame.update(dt);
      cpuGame.update(dt);
      cpuController.update(dt);

      processClearEffects(playerGame, effectsPlayer, LAYOUT.player.boardX, LAYOUT.boardY);
      processClearEffects(cpuGame, effectsCpu, LAYOUT.cpu.boardX, LAYOUT.boardY);
      processGarbageExchange();

      effectsPlayer.update(dt);
      effectsCpu.update(dt);

      if (playerGame.gameOver || cpuGame.gameOver) {
        endMatch();
      }
    }

    render();
    requestAnimationFrame(loop);
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderSidePanel(game, side, accent) {
    const L = side === 'player' ? LAYOUT.player : LAYOUT.cpu;
    const boardX = L.boardX;
    const boardY = LAYOUT.boardY;

    const shakeAmt = side === 'player' ? effectsPlayer.shake : effectsCpu.shake;
    const shakeX = (Math.random() - 0.5) * shakeAmt;
    const shakeY = (Math.random() - 0.5) * shakeAmt;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    renderer.drawBoardFrame(boardX, boardY, BOARD_W, BOARD_H, game.name, accent);
    renderer.drawBoardGrid(game.board, boardX, boardY);

    if (game.fallingAttack) {
      renderer.drawFallingAttack(game.fallingAttack, boardX, boardY);
    }

    if (!game.gameOver) {
      const ghostY = game.getGhostY();
      const ghostCells = game.current.getCells(game.current.rotation, game.current.x, ghostY);
      renderer.drawGhost(ghostCells, game.current.color, boardX, boardY);
      renderer.drawActivePiece(game.current, boardX, boardY);
    }

    const effects = side === 'player' ? effectsPlayer : effectsCpu;
    ctx.save();
    ctx.beginPath();
    ctx.rect(boardX, boardY, BOARD_W, BOARD_H);
    ctx.clip();
    effects.draw(ctx);
    ctx.restore();

    ctx.restore();

    renderer.drawPanel(L.holdX, boardY, LAYOUT.boxW, LAYOUT.boxH, 'HOLD', accent);
    renderer.drawMiniPiece(game.hold, L.holdX, boardY, LAYOUT.boxW, LAYOUT.boxH);

    const nextH = 3 * 62;
    renderer.drawPanel(L.nextX, boardY, LAYOUT.boxW, nextH, 'NEXT', accent);
    for (let i = 0; i < 3; i++) {
      renderer.drawMiniPiece(game.queue[i], L.nextX, boardY + i * 62, LAYOUT.boxW, 60);
    }

    const incoming = game.getIncomingAttackCount();
    const meterX = side === 'player' ? boardX + BOARD_W + 4 : boardX - 20;
    renderer.drawIncomingAttackBadge(meterX, boardY, incoming);

    const statY = boardY + BOARD_H + 22;
    const cx = boardX + BOARD_W / 2;
    renderer.drawText(`SCORE  ${game.score}`, cx, statY, { align: 'center', size: 13, color: '#fff', glow: accent });
    renderer.drawText(`NÍVEL ${game.level}   LINHAS ${game.lines}`, cx, statY + 18, {
      align: 'center',
      size: 11,
      color: '#b3b3d9',
    });

    let comboText = '';
    if (game.combo > 0) comboText += `COMBO x${game.combo}  `;
    if (game.backToBack) comboText += 'B2B';
    if (comboText) {
      renderer.drawText(comboText, cx, statY + 36, { align: 'center', size: 11, color: '#ff2b6e', glow: '#ff2b6e' });
    }

    if (game.gameOver) {
      ctx.save();
      ctx.fillStyle = 'rgba(5,4,13,0.65)';
      ctx.fillRect(boardX, boardY, BOARD_W, BOARD_H);
      ctx.restore();
      renderer.drawText('GAME OVER', boardX + BOARD_W / 2, boardY + BOARD_H / 2, {
        align: 'center',
        size: 18,
        color: '#ff2850',
        glow: '#ff2850',
      });
    }
  }

  function render() {
    renderer.clear();

    renderer.drawText('TETRIS', 20, 34, { size: 22, color: '#fff', glow: '#00e5ff' });
    renderer.drawText('VS CPU', 20, 52, { size: 12, color: '#ff2b6e', glow: '#ff2b6e' });

    renderer.drawText(formatTime(matchTime), LAYOUT.canvasW / 2, 40, {
      align: 'center',
      size: 20,
      color: '#fff',
      glow: '#c400ff',
    });

    if (playerGame && cpuGame) {
      renderSidePanel(playerGame, 'player', '#00e5ff');
      renderSidePanel(cpuGame, 'cpu', '#ff2b6e');

      renderer.drawText('VS', LAYOUT.canvasW / 2, LAYOUT.boardY + BOARD_H / 2, {
        align: 'center',
        size: 26,
        color: 'rgba(255,255,255,0.15)',
        glow: null,
      });

      if (cpuController) {
        renderer.drawText(
          DIFFICULTIES[cpuController.difficultyKey].label.toUpperCase(),
          LAYOUT.canvasW / 2,
          LAYOUT.boardY + BOARD_H / 2 + 60,
          { align: 'center', size: 10, color: '#8686b3' }
        );
      }
    } else {
      renderer.drawText('Selecione a dificuldade e comece a partida', LAYOUT.canvasW / 2, LAYOUT.canvasH / 2, {
        align: 'center',
        size: 14,
        color: '#8686b3',
      });
    }
  }

  ui.onStart((difficulty) => startMatch(difficulty));
  ui.onRestart(() => startMatch(cpuController ? cpuController.difficultyKey : 'medium'));
  ui.onBackToMenu(() => {
    ui.hideGameOver();
    ui.showMenu();
    appState = 'menu';
    playerGame = null;
    cpuGame = null;
    cpuController = null;
  });
  ui.onResume(() => togglePause());
  ui.onSoundToggle((enabled) => sound.setEnabled(enabled));
  ui.onVolumeChange((v) => sound.setVolume(v));

  requestAnimationFrame(loop);
})(window.TVS = window.TVS || {});
