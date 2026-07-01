// ============================================================================
// board.js — Grade do tabuleiro, colisões, limpeza de linhas e garbage
// ============================================================================
(function (NS) {
  'use strict';

  const COLS = 10;
  const ROWS = 20;
  const HIDDEN_ROWS = 2; // linhas ocultas acima do topo visível (zona de spawn)

  class Board {
    constructor() {
      this.grid = this.createEmptyGrid();
    }

    createEmptyGrid() {
      return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    }

    isInsideX(x) {
      return x >= 0 && x < COLS;
    }

    // Verifica se um conjunto de células colide com paredes, chão ou blocos fixos
    collides(cells) {
      for (const [x, y] of cells) {
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && this.grid[y][x] !== null) return true;
      }
      return false;
    }

    lock(cells, colorKey) {
      for (const [x, y] of cells) {
        if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
          this.grid[y][x] = colorKey;
        }
      }
    }

    getFullLines() {
      const lines = [];
      for (let y = 0; y < ROWS; y++) {
        if (this.grid[y].every((c) => c !== null)) lines.push(y);
      }
      return lines;
    }

    // Remove as linhas indicadas e insere linhas vazias no topo
    clearLines(lines) {
      for (const y of lines) {
        this.grid.splice(y, 1);
        this.grid.unshift(Array(COLS).fill(null));
      }
      return lines.length;
    }

    // Adiciona `count` linhas de garbage na base, empurrando a pilha para cima.
    // Cada linha de garbage tem exatamente um buraco em coluna aleatória.
    addGarbage(count, holeColumns = null) {
      for (let i = 0; i < count; i++) {
        this.grid.shift();
        const holeX = holeColumns ? holeColumns[i] : Math.floor(Math.random() * COLS);
        const row = Array(COLS).fill('G');
        row[holeX] = null;
        this.grid.push(row);
      }
    }

    isTopOut() {
      for (let y = 0; y < HIDDEN_ROWS; y++) {
        if (this.grid[y].some((c) => c !== null)) return true;
      }
      return false;
    }

    // --- Heurísticas usadas pela IA e também exibidas em debug ---

    columnHeights() {
      const heights = Array(COLS).fill(0);
      for (let x = 0; x < COLS; x++) {
        for (let y = 0; y < ROWS; y++) {
          if (this.grid[y][x] !== null) {
            heights[x] = ROWS - y;
            break;
          }
        }
      }
      return heights;
    }

    countHoles() {
      let holes = 0;
      for (let x = 0; x < COLS; x++) {
        let blockFound = false;
        for (let y = 0; y < ROWS; y++) {
          if (this.grid[y][x] !== null) blockFound = true;
          else if (blockFound) holes++;
        }
      }
      return holes;
    }

    bumpiness(heights = null) {
      const h = heights || this.columnHeights();
      let bump = 0;
      for (let i = 0; i < h.length - 1; i++) bump += Math.abs(h[i] - h[i + 1]);
      return bump;
    }

    aggregateHeight(heights = null) {
      const h = heights || this.columnHeights();
      return h.reduce((a, b) => a + b, 0);
    }

    clone() {
      const b = new Board();
      b.grid = this.grid.map((row) => row.slice());
      return b;
    }
  }

  NS.COLS = COLS;
  NS.ROWS = ROWS;
  NS.HIDDEN_ROWS = HIDDEN_ROWS;
  NS.Board = Board;
})(window.TVS = window.TVS || {});
