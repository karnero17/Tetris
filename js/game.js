// ============================================================================
// game.js — Motor de uma partida (usado tanto para o jogador quanto para a CPU)
// Implementa: 7-Bag, Hold, Ghost Piece, Hard/Soft Drop, Lock Delay, Combos,
// Back-to-Back, T-Spins (regra dos 3 cantos) e o sistema de ATAQUE POR PEÇAS:
// ao limpar linhas, o jogador "arremessa" peças aleatórias que caem sozinhas
// no tabuleiro do adversário (estilo Tetris Attack do SNES), em vez de linhas
// de garbage instantâneas.
// Depende de: board.js, piece.js, sound.js (devem ser carregados antes deste).
// ============================================================================
(function (NS) {
  'use strict';

  const { Board, COLS } = NS;
  const { Piece, SevenBag, KICKS_JLSTZ, KICKS_I, T_CORNERS, T_FRONT_CORNERS, SHAPES, PIECE_TYPES } = NS;
  const { sound } = NS;

  const LOCK_DELAY = 0.5; // segundos
  const MAX_LOCK_RESETS = 15; // evita "infinite spin lock"
  const ATTACK_FALL_INTERVAL = 1 / 16; // segundos por linha de queda da peça-ataque (~16 linhas/seg)
  const ATTACK_SPAWN_GAP = 0.35; // segundos entre o pouso de uma peça-ataque e o início da próxima

  // Velocidade de queda (segundos por célula) por nível — curva estilo guideline simplificada
  function gravityForLevel(level) {
    const table = [1.0, 0.79, 0.62, 0.47, 0.35, 0.26, 0.19, 0.14, 0.10, 0.08, 0.06, 0.05, 0.04, 0.035, 0.03];
    const idx = Math.min(level - 1, table.length - 1);
    return table[Math.max(0, idx)];
  }

  class Game {
    constructor(name, seedRng = Math.random) {
      this.name = name;
      this.board = new Board();
      this.bag = new SevenBag(seedRng);
      this.queue = [this.bag.next(), this.bag.next(), this.bag.next(), this.bag.next(), this.bag.next()];
      this.current = null;
      this.hold = null;
      this.canHold = true;

      this.score = 0;
      this.lines = 0;
      this.level = 1;
      this.combo = -1; // -1 = nenhum combo ativo
      this.backToBack = false;

      this.gravityTimer = 0;
      this.lockTimer = 0;
      this.isLocking = false;
      this.lockResets = 0;

      this.softDropping = false;
      this.softDropDistance = 0;

      // ---- Sistema de ataque por peças (estilo Tetris Attack) ----
      this.attackQueue = []; // tipos de peça ('I','O','T'...) aguardando para cair
      this.fallingAttack = null; // { type, x, y, rotation, timer } — peça-ataque caindo agora
      this.attackSpawnCooldown = 0; // pequeno intervalo entre o pouso de uma e o início da próxima

      this.gameOver = false;
      this.winner = false;

      this.lastAction = null; // 'move' | 'rotate' | null — para regra do T-spin
      this.lastClearInfo = null; // usado pela UI/efeitos: { type, tspin, lines, b2b, combo }
      this.linesClearedFlashTimer = 0;

      this.stats = { pieces: 0, tetrises: 0, tspins: 0, maxCombo: 0 };

      this.spawnNext();
    }

    spawnNext() {
      const type = this.queue.shift();
      this.queue.push(this.bag.next());
      this.current = new Piece(type);
      this.canHold = true;
      this.gravityTimer = 0;
      this.lockTimer = 0;
      this.isLocking = false;
      this.lockResets = 0;
      this.lastAction = null;
      this.stats.pieces++;

      // Detecção robusta de "topo estourado": como a peça nasce em linhas
      // negativas (acima do tabuleiro visível, sempre "livres" para a colisão),
      // não basta checar se ela colide na posição de spawn — também é preciso
      // checar se ela sequer consegue descer 1 linha. Se não conseguir, a pilha
      // já invadiu a zona de spawn e a partida acabou (mesmo que nenhuma célula
      // da peça esteja, ainda, dentro da área visível do tabuleiro).
      const spawnCells = this.current.getCells();
      const oneDownCells = this.current.getCells(this.current.rotation, this.current.x, this.current.y + 1);
      if (this.board.collides(spawnCells) || this.board.collides(oneDownCells)) {
        this.gameOver = true;
      }
    }

    // ---- Movimentação ----

    tryMove(dx, dy) {
      const cells = this.current.getCells(this.current.rotation, this.current.x + dx, this.current.y + dy);
      if (!this.board.collides(cells)) {
        this.current.x += dx;
        this.current.y += dy;
        this.lastAction = 'move';
        if (this.isLocking) this.registerLockReset();
        return true;
      }
      return false;
    }

    tryRotate(dir) {
      const from = this.current.rotation;
      const to = (from + dir + 4) % 4;
      if (this.current.type === 'O') {
        this.current.rotation = to;
        return true;
      }
      const key = `${from}>${to}`;
      const table = this.current.type === 'I' ? KICKS_I : KICKS_JLSTZ;
      const kicks = table[key] || [[0, 0]];

      for (let i = 0; i < kicks.length; i++) {
        const [kx, ky] = kicks[i];
        const cells = this.current.getCells(to, this.current.x + kx, this.current.y + ky);
        if (!this.board.collides(cells)) {
          this.current.rotation = to;
          this.current.x += kx;
          this.current.y += ky;
          this.current.lastMoveWasRotation = true;
          this.current.lastKickIndex = i;
          this.lastAction = 'rotate';
          if (this.isLocking) this.registerLockReset();
          return true;
        }
      }
      return false;
    }

    registerLockReset() {
      if (this.lockResets < MAX_LOCK_RESETS) {
        this.lockTimer = 0;
        this.lockResets++;
      }
    }

    isGrounded() {
      const cells = this.current.getCells(this.current.rotation, this.current.x, this.current.y + 1);
      return this.board.collides(cells);
    }

    getGhostY() {
      let y = this.current.y;
      while (!this.board.collides(this.current.getCells(this.current.rotation, this.current.x, y + 1))) {
        y++;
      }
      return y;
    }

    hardDrop() {
      const ghostY = this.getGhostY();
      const dropDistance = ghostY - this.current.y;
      this.current.y = ghostY;
      this.score += dropDistance * 2;
      sound.hardDrop();
      this.lockPiece(true);
    }

    toggleSoftDrop(active) {
      this.softDropping = active;
    }

    swapHold() {
      if (!this.canHold) return false;
      sound.hold();
      const currentType = this.current.type;
      if (this.hold === null) {
        this.hold = currentType;
        this.spawnNext();
      } else {
        const newType = this.hold;
        this.hold = currentType;
        this.current = new Piece(newType);
        this.gravityTimer = 0;
        this.lockTimer = 0;
        this.isLocking = false;
        this.lockResets = 0;
      }
      this.canHold = false;
      return true;
    }

    // ---- Detecção de T-Spin (regra dos 3 cantos) ----

    detectTSpin() {
      if (this.current.type !== 'T' || this.lastAction !== 'rotate') return null;
      const corners = T_CORNERS[this.current.rotation];
      const front = T_FRONT_CORNERS[this.current.rotation];

      const isFilled = ([cx, cy]) => {
        const x = this.current.x + cx;
        const y = this.current.y + cy;
        if (x < 0 || x >= COLS || y >= NS.ROWS) return true; // fora do board conta como "preenchido"
        if (y < 0) return false;
        return this.board.grid[y][x] !== null;
      };

      const filledCorners = corners.filter(isFilled).length;
      if (filledCorners < 3) return null;

      const frontFilled = front.filter(isFilled).length;
      const isMini = frontFilled < 2 && this.current.lastKickIndex < 4;
      return isMini ? 'mini' : 'normal';
    }

    // ---- Fixação da peça e resolução da jogada ----

    lockPiece(isHardDrop = false) {
      const tspin = this.detectTSpin();
      this.board.lock(this.current.getCells(), this.current.type);
      sound.lock();

      const fullLines = this.board.getFullLines();
      const clearedCount = fullLines.length;

      this.board.clearLines(fullLines);

      this.resolveScoring(clearedCount, tspin, fullLines);

      if (this.board.isTopOut()) {
        this.gameOver = true;
      }

      this.spawnNext();
    }

    resolveScoring(clearedCount, tspin, clearedRows = []) {
      const isTspin = tspin !== null;
      let baseType = null;
      let attackCount = 0;
      let points = 0;

      if (isTspin) {
        if (tspin === 'mini') {
          const miniTable = [100, 200, 400];
          points = (miniTable[clearedCount] || 100) * this.level;
          baseType = clearedCount === 0 ? 'T-Spin Mini' : `T-Spin Mini ${this.clearName(clearedCount)}`;
          attackCount = [0, 1, 2, 3][clearedCount] || 0;
        } else {
          const table = [400, 800, 1200, 1600];
          points = (table[clearedCount] || 400) * this.level;
          baseType = clearedCount === 0 ? 'T-Spin' : `T-Spin ${this.clearName(clearedCount)}`;
          attackCount = [0, 2, 4, 6][clearedCount] || 0;
        }
        if (clearedCount > 0) this.stats.tspins++;
      } else if (clearedCount > 0) {
        const table = [0, 100, 300, 500, 800];
        points = table[clearedCount] * this.level;
        baseType = this.clearName(clearedCount);
        // Toda linha limpa arremessa ao menos 1 peça — quanto mais linhas de uma vez, mais peças.
        attackCount = [0, 1, 2, 3, 5][clearedCount] || 0;
        if (clearedCount === 4) this.stats.tetrises++;
      }

      const isDifficult = clearedCount === 4 || (isTspin && clearedCount > 0);
      if (clearedCount > 0 || (isTspin && clearedCount === 0)) {
        if (isDifficult) {
          if (this.backToBack) {
            points = Math.floor(points * 1.5);
            attackCount = Math.ceil(attackCount * 1.5);
          }
          this.backToBack = true;
        } else if (clearedCount > 0) {
          this.backToBack = false;
        }
      }

      if (clearedCount > 0) {
        this.combo++;
        if (this.combo > 0) {
          points += 50 * this.combo * this.level;
          attackCount += Math.floor(this.combo / 2);
        }
        this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
      } else {
        this.combo = -1;
      }

      this.score += points;
      this.lines += clearedCount;

      const newLevel = 1 + Math.floor(this.lines / 10);
      if (newLevel !== this.level) {
        this.level = newLevel;
        sound.levelUp();
      }

      if (clearedCount > 0) {
        if (clearedCount === 4) sound.tetris();
        else if (isTspin) sound.tspin();
        else sound.clearLine(clearedCount);
      }

      this.lastClearInfo =
        clearedCount > 0 || isTspin
          ? {
              type: baseType,
              tspin: isTspin,
              lines: clearedCount,
              b2b: isDifficult && this.backToBack && points > 0,
              combo: this.combo > 0 ? this.combo : 0,
              points,
              attackSent: attackCount,
              rows: clearedRows,
            }
          : null;

      this.pendingSendAttack = attackCount;
    }

    clearName(n) {
      return ['', 'Single', 'Double', 'Triple', 'Tetris'][n] || '';
    }

    // ---- Sistema de ataque por peças ----

    // Enfileira `count` peças aleatórias para caírem (uma de cada vez) no MEU tabuleiro,
    // como um ataque vindo do adversário.
    receiveAttack(count) {
      for (let i = 0; i < count; i++) {
        const type = PIECE_TYPES[Math.floor(Math.random() * PIECE_TYPES.length)];
        this.attackQueue.push(type);
      }
      if (count > 0) sound.garbageReceive();
    }

    getIncomingAttackCount() {
      return this.attackQueue.length + (this.fallingAttack ? 1 : 0);
    }

    getAttackCells(atk, y = atk.y) {
      return SHAPES[atk.type][atk.rotation].map(([cx, cy]) => [atk.x + cx, y + cy]);
    }

    spawnFallingAttack(type) {
      const shape = SHAPES[type][0];
      const xs = shape.map((c) => c[0]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const range = COLS - (maxX - minX) - 1;
      const x = Math.floor(Math.random() * (range + 1)) - minX;
      this.fallingAttack = { type, rotation: 0, x, y: -4, timer: 0 };
    }

    updateAttackPieces(dt) {
      if (this.fallingAttack) {
        this.fallingAttack.timer += dt;
        while (this.fallingAttack && this.fallingAttack.timer >= ATTACK_FALL_INTERVAL) {
          this.fallingAttack.timer -= ATTACK_FALL_INTERVAL;
          const nextCells = this.getAttackCells(this.fallingAttack, this.fallingAttack.y + 1);
          const blockedByBoard = this.board.collides(nextCells);
          const blockedByCurrentPiece = this.current && this.cellsOverlap(nextCells, this.current.getCells());
          if (blockedByBoard || blockedByCurrentPiece) {
            const lockCells = this.getAttackCells(this.fallingAttack);
            this.board.lock(lockCells, this.fallingAttack.type);
            sound.lock();
            if (this.board.isTopOut()) this.gameOver = true;
            this.fallingAttack = null;
            this.attackSpawnCooldown = ATTACK_SPAWN_GAP;
          } else {
            this.fallingAttack.y += 1;
          }
        }
      } else if (this.attackQueue.length > 0) {
        if (this.attackSpawnCooldown > 0) {
          this.attackSpawnCooldown -= dt;
        } else {
          this.spawnFallingAttack(this.attackQueue.shift());
        }
      }
    }

    cellsOverlap(cellsA, cellsB) {
      for (const [ax, ay] of cellsA) {
        for (const [bx, by] of cellsB) {
          if (ax === bx && ay === by) return true;
        }
      }
      return false;
    }

    // ---- Loop principal ----

    update(dt) {
      if (this.gameOver) return;

      if (this.linesClearedFlashTimer > 0) this.linesClearedFlashTimer -= dt;

      this.updateAttackPieces(dt);
      if (this.gameOver) return;

      const grounded = this.isGrounded();
      const gravityInterval = this.softDropping ? gravityForLevel(this.level) / 20 : gravityForLevel(this.level);

      if (!grounded) {
        this.isLocking = false;
        this.lockTimer = 0;
        this.gravityTimer += dt;
        if (this.gravityTimer >= gravityInterval) {
          this.gravityTimer -= gravityInterval;
          this.tryMove(0, 1);
          if (this.softDropping) this.score += 1;
        }
      } else {
        this.isLocking = true;
        this.lockTimer += dt;
        if (this.lockTimer >= LOCK_DELAY) {
          this.lockPiece(false);
        }
      }
    }

    consumeClearInfo() {
      const info = this.lastClearInfo;
      this.lastClearInfo = null;
      return info;
    }

    consumeAttackSent() {
      const a = this.pendingSendAttack || 0;
      this.pendingSendAttack = 0;
      return a;
    }
  }

  NS.Game = Game;
})(window.TVS = window.TVS || {});
