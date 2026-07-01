// ============================================================================
// piece.js — Definição das peças (tetraminós), rotações SRS e wall-kicks
// Carregado como <script> clássico (sem "type=module") para funcionar via
// duplo-clique em file://, sem precisar de servidor local. Usa o namespace
// global window.TVS para compartilhar código entre os módulos.
// ============================================================================
(function (NS) {
  'use strict';

  // Cada peça tem 4 estados de rotação (0=spawn, 1=R, 2=180°, 3=L).
  // Coordenadas relativas dentro de uma caixa delimitadora (4x4 para I/O, 3x3 para as demais)
  // usando sistema de coordenadas com Y crescendo para BAIXO (compatível com o board).
  const SHAPES = {
    I: [
      [[0, 1], [1, 1], [2, 1], [3, 1]],
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 2], [1, 2], [2, 2], [3, 2]],
      [[1, 0], [1, 1], [1, 2], [1, 3]],
    ],
    J: [
      [[0, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [2, 2]],
      [[1, 0], [1, 1], [0, 2], [1, 2]],
    ],
    L: [
      [[2, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 2]],
      [[0, 1], [1, 1], [2, 1], [0, 2]],
      [[0, 0], [1, 0], [1, 1], [1, 2]],
    ],
    O: [
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
    ],
    S: [
      [[1, 0], [2, 0], [0, 1], [1, 1]],
      [[1, 0], [1, 1], [2, 1], [2, 2]],
      [[1, 1], [2, 1], [0, 2], [1, 2]],
      [[0, 0], [0, 1], [1, 1], [1, 2]],
    ],
    T: [
      [[1, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [1, 2]],
      [[1, 0], [0, 1], [1, 1], [1, 2]],
    ],
    Z: [
      [[0, 0], [1, 0], [1, 1], [2, 1]],
      [[2, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 2]],
      [[1, 0], [0, 1], [1, 1], [0, 2]],
    ],
  };

  // Para o T-spin, precisamos saber quais são os 4 "cantos" da caixa 3x3 em cada rotação
  const T_CORNERS = [
    [[0, 0], [2, 0], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [0, 2], [2, 2]],
  ];
  // Cantos "frontais" (na direção que o T aponta) por rotação — usados para diferenciar
  // T-spin normal de T-spin mini.
  const T_FRONT_CORNERS = [
    [[0, 0], [2, 0]],
    [[2, 0], [2, 2]],
    [[0, 2], [2, 2]],
    [[0, 0], [0, 2]],
  ];

  const COLORS = {
    I: { core: '#3ff1ff', glow: '#00e5ff', light: '#c7fbff' },
    O: { core: '#ffe94f', glow: '#ffd400', light: '#fff8cf' },
    T: { core: '#e06bff', glow: '#c400ff', light: '#f6d8ff' },
    S: { core: '#5dffb0', glow: '#00ff85', light: '#d3ffe9' },
    Z: { core: '#ff5f8f', glow: '#ff2b6e', light: '#ffd6e2' },
    J: { core: '#6b9bff', glow: '#2b7bff', light: '#d6e4ff' },
    L: { core: '#ffab5f', glow: '#ff8f2b', light: '#ffe4c9' },
    G: { core: '#7b7b8c', glow: '#55556a', light: '#c9c9d6' }, // garbage
  };

  const PIECE_TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

  // Tabelas de wall-kick estilo SRS (Super Rotation System), adaptadas para Y crescente para baixo.
  const KICKS_JLSTZ = {
    '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  };

  const KICKS_I = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  };

  class Piece {
    constructor(type) {
      this.type = type;
      this.rotation = 0;
      this.color = COLORS[type];
      this.x = 3; // posição da caixa delimitadora no board
      this.y = type === 'I' ? -1 : -2;
      this.lastMoveWasRotation = false; // usado para detecção de T-spin
      this.lastKickIndex = 0;
    }

    // Retorna células absolutas [ [col,row], ... ] no board para um estado dado
    getCells(rotation = this.rotation, x = this.x, y = this.y) {
      return SHAPES[this.type][rotation].map(([cx, cy]) => [x + cx, y + cy]);
    }

    clone() {
      const p = new Piece(this.type);
      p.rotation = this.rotation;
      p.x = this.x;
      p.y = this.y;
      p.lastMoveWasRotation = this.lastMoveWasRotation;
      p.lastKickIndex = this.lastKickIndex;
      return p;
    }
  }

  // Gerador "7-bag": embaralha as 7 peças e garante que todas apareçam antes de repetir
  class SevenBag {
    constructor(rng = Math.random) {
      this.rng = rng;
      this.bag = [];
    }

    next() {
      if (this.bag.length === 0) this.refill();
      return this.bag.pop();
    }

    refill() {
      const arr = [...PIECE_TYPES];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      this.bag = arr.reverse(); // pop() tira do "início" lógico
    }
  }

  // Exporta para o namespace global compartilhado
  NS.SHAPES = SHAPES;
  NS.T_CORNERS = T_CORNERS;
  NS.T_FRONT_CORNERS = T_FRONT_CORNERS;
  NS.COLORS = COLORS;
  NS.PIECE_TYPES = PIECE_TYPES;
  NS.KICKS_JLSTZ = KICKS_JLSTZ;
  NS.KICKS_I = KICKS_I;
  NS.Piece = Piece;
  NS.SevenBag = SevenBag;
})(window.TVS = window.TVS || {});
