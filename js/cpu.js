// ============================================================================
// cpu.js — Inteligência artificial da CPU baseada em heurísticas
// Depende de: board.js, piece.js (devem ser carregados antes deste).
// ============================================================================
(function (NS) {
  'use strict';

  const { COLS } = NS;
  const { SHAPES } = NS;

  const DIFFICULTIES = {
    easy: {
      label: 'Fácil',
      height: -0.28,
      lines: 1,
      holes: -0.20,
      bump: -0.10,
      well: 0.02,
      mistake: 0.35,
      think: [350, 650],
      moveSpeed: 150,
      lineWeights: [0, 3, 4, 5, 6],
      dangerHeight: 16,
    },
    medium: {
      label: 'Médio',
      height: -0.42,
      lines: 1,
      holes: -0.30,
      bump: -0.15,
      well: 0.10,
      mistake: 0.16,
      think: [200, 380],
      moveSpeed: 95,
      lineWeights: [0, 2, 3.5, 5, 7.5],
      dangerHeight: 15,
    },
    hard: {
      label: 'Difícil',
      height: -0.51,
      lines: 1,
      holes: -0.38,
      bump: -0.18,
      well: 0.22,
      mistake: 0.06,
      think: [120, 220],
      moveSpeed: 60,
      lineWeights: [0, 0.5, 1.5, 4, 10],
      dangerHeight: 14,
    },
    expert: {
      label: 'Especialista',
      height: -0.56,
      lines: 1,
      holes: -0.48,
      bump: -0.22,
      well: 0.32,
      mistake: 0.015,
      think: [70, 140],
      moveSpeed: 32,
      lineWeights: [0, -1, 0.5, 4, 14],
      dangerHeight: 13,
    },
  };

  const PERMISSIVE_LINE_WEIGHTS = [0, 3, 5, 7, 10];

  class CPUController {
    constructor(game, difficultyKey = 'medium') {
      this.game = game;
      this.setDifficulty(difficultyKey);
      this.state = 'thinking';
      this.thinkTimer = this.randThink();
      this.actionQueue = [];
      this.actionTimer = 0;
      this.planningForPiece = game.current;
      this.currentTargetGhost = null;
    }

    setDifficulty(key) {
      this.difficultyKey = key;
      this.params = DIFFICULTIES[key] || DIFFICULTIES.medium;
    }

    randThink() {
      const [a, b] = this.params.think;
      return (a + Math.random() * (b - a)) / 1000;
    }

    nextActionDelay() {
      return Math.max(20, this.params.moveSpeed + (Math.random() * 40 - 20)) / 1000;
    }

    update(dt) {
      if (this.game.gameOver) return;

      if (this.state === 'thinking') {
        this.thinkTimer -= dt;
        if (this.thinkTimer <= 0) {
          const plan = this.computePlan();
          this.currentTargetGhost = plan;
          this.actionQueue = this.buildActions(plan);
          this.actionTimer = 0;
          this.state = 'acting';
        }
        return;
      }

      if (this.state === 'acting') {
        this.actionTimer -= dt;
        if (this.actionTimer <= 0 && this.actionQueue.length > 0) {
          const action = this.actionQueue.shift();
          this.executeAction(action);
          this.actionTimer = this.nextActionDelay();
        }
        if (this.actionQueue.length === 0) {
          this.state = 'waiting';
        }
        return;
      }

      if (this.state === 'waiting') {
        if (this.game.current !== this.planningForPiece) {
          this.planningForPiece = this.game.current;
          this.state = 'thinking';
          this.thinkTimer = this.randThink();
          this.currentTargetGhost = null;
        }
      }
    }

    executeAction(action) {
      switch (action.type) {
        case 'hold':
          this.game.swapHold();
          break;
        case 'rotate':
          this.game.tryRotate(1);
          break;
        case 'left':
          this.game.tryMove(-1, 0);
          break;
        case 'right':
          this.game.tryMove(1, 0);
          break;
        case 'harddrop':
          this.game.hardDrop();
          break;
        default:
          break;
      }
    }

    buildActions(plan) {
      const actions = [];
      if (plan.useHold) actions.push({ type: 'hold' });
      for (let i = 0; i < plan.rotation; i++) actions.push({ type: 'rotate' });
      const dx = plan.x - 3;
      const dir = dx < 0 ? 'left' : 'right';
      for (let i = 0; i < Math.abs(dx); i++) actions.push({ type: dir });
      actions.push({ type: 'harddrop' });
      return actions;
    }

    computePlan() {
      const board = this.game.board;
      const noiseMag = this.params.mistake * 14;
      const currentType = this.game.current.type;

      const bestCurrent = this.bestPlacement(board, currentType, noiseMag);
      let bestAlt = null;

      if (this.game.canHold) {
        const altType = this.game.hold !== null ? this.game.hold : this.game.queue[0];
        bestAlt = this.bestPlacement(board, altType, noiseMag);
      }

      if (bestAlt && bestAlt.score > bestCurrent.score) {
        return { useHold: true, rotation: bestAlt.rotation, x: bestAlt.x };
      }
      return { useHold: false, rotation: bestCurrent.rotation, x: bestCurrent.x };
    }

    bestPlacement(board, type, noiseMag) {
      const candidates = [];
      const rotations = SHAPES[type];

      for (let rotation = 0; rotation < rotations.length; rotation++) {
        const shape = rotations[rotation];
        const xs = shape.map((c) => c[0]);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);

        for (let bx = -minX; bx <= COLS - 1 - maxX; bx++) {
          const landingY = this.simulateDrop(board, shape, bx);
          if (landingY === null) continue;
          const cells = shape.map(([cx, cy]) => [bx + cx, landingY + cy]);
          const evalResult = this.evaluatePlacement(board, cells);
          const noise = (Math.random() - 0.5) * 2 * noiseMag;
          candidates.push({
            rotation,
            x: bx,
            y: landingY,
            score: evalResult.score + noise,
            linesCleared: evalResult.linesCleared,
          });
        }
        if (type === 'O') break;
      }

      candidates.sort((a, b) => b.score - a.score);
      return candidates[0] || { rotation: 0, x: 3, y: 0, score: -Infinity };
    }

    simulateDrop(board, shape, bx) {
      let y = -4;
      const fits = (yy) => !board.collides(shape.map(([cx, cy]) => [bx + cx, yy + cy]));
      if (!fits(y)) return null;
      while (fits(y + 1)) y++;
      return y;
    }

    evaluatePlacement(board, cells) {
      const clone = board.clone();
      clone.lock(cells, 'X');
      const fullLines = clone.getFullLines();
      const linesCleared = fullLines.length;
      clone.clearLines(fullLines);

      const heights = clone.columnHeights();
      const aggHeight = clone.aggregateHeight(heights);
      const holes = clone.countHoles();
      const bump = clone.bumpiness(heights);
      const well = this.computeWellBonus(heights);

      const p = this.params;
      const preClearMaxHeight = Math.max(...board.columnHeights());
      const lineWeights = preClearMaxHeight >= p.dangerHeight ? PERMISSIVE_LINE_WEIGHTS : p.lineWeights;

      const score =
        p.height * aggHeight +
        p.lines * (lineWeights[linesCleared] || 0) +
        p.holes * holes +
        p.bump * bump +
        p.well * well;

      return { score, linesCleared };
    }

    computeWellBonus(heights) {
      const minH = Math.min(...heights);
      const minIdx = heights.indexOf(minH);
      const others = heights.filter((_, i) => i !== minIdx);
      const avgOthers = others.reduce((a, b) => a + b, 0) / others.length;
      const depth = Math.max(0, avgOthers - minH);
      const edgeBonus = minIdx === 0 || minIdx === COLS - 1 ? 1.4 : 1.0;
      return depth * edgeBonus;
    }
  }

  NS.DIFFICULTIES = DIFFICULTIES;
  NS.CPUController = CPUController;
})(window.TVS = window.TVS || {});
