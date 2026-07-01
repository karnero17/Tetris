// ============================================================================
// renderer.js — Desenho em Canvas 2D com tema neon futurista (peças translúcidas
// estilo gelo/vidro). Depende de: board.js, piece.js (carregados antes deste).
// ============================================================================
(function (NS) {
  'use strict';

  const { COLS, ROWS } = NS;
  const { SHAPES, COLORS } = NS;

  const CELL = 20;
  const BOARD_W = COLS * CELL; // 200
  const BOARD_H = ROWS * CELL; // 400

  const LAYOUT = {
    canvasW: 800,
    canvasH: 600,
    boardY: 70,
    player: { holdX: 15, boardX: 85, nextX: 295 },
    cpu: { nextX: 445, boardX: 515, holdX: 725 },
    boxW: 60,
    boxH: 60,
    centerX: 370,
    centerW: 60,
    footerY: 480,
  };

  function panelPath(ctx, x, y, w, h, r = 6) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCell(ctx, px, py, size, colorSet, opts = {}) {
    const { glow = false, alpha = 1, ghost = false } = opts;
    ctx.save();
    ctx.globalAlpha = alpha;

    if (ghost) {
      ctx.strokeStyle = colorSet.glow;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.55 * alpha;
      ctx.strokeRect(px + 2, py + 2, size - 4, size - 4);
      ctx.restore();
      return;
    }

    const grad = ctx.createLinearGradient(px, py, px + size, py + size);
    grad.addColorStop(0, colorSet.light);
    grad.addColorStop(0.45, colorSet.core);
    grad.addColorStop(1, colorSet.glow);

    if (glow) {
      ctx.shadowColor = colorSet.glow;
      ctx.shadowBlur = 12;
    }

    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.82 * alpha;
    panelPath(ctx, px + 1, py + 1, size - 2, size - 2, 4);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.5 * alpha;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(px + 3, py + 3);
    ctx.lineTo(px + size * 0.55, py + 3);
    ctx.lineTo(px + 3, py + size * 0.55);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.9 * alpha;
    ctx.strokeStyle = colorSet.glow;
    ctx.lineWidth = 1.2;
    panelPath(ctx, px + 1, py + 1, size - 2, size - 2, 4);
    ctx.stroke();

    ctx.restore();
  }

  class Renderer {
    constructor(ctx) {
      this.ctx = ctx;
    }

    clear() {
      const ctx = this.ctx;
      const g = ctx.createLinearGradient(0, 0, 0, LAYOUT.canvasH);
      g.addColorStop(0, '#0a0a1a');
      g.addColorStop(1, '#12102a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, LAYOUT.canvasW, LAYOUT.canvasH);

      ctx.save();
      ctx.strokeStyle = 'rgba(120,120,255,0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < LAYOUT.canvasW; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, LAYOUT.canvasH);
        ctx.stroke();
      }
      for (let y = 0; y < LAYOUT.canvasH; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(LAYOUT.canvasW, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawBoardFrame(x, y, w, h, label, accent = '#00e5ff') {
      const ctx = this.ctx;
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      panelPath(ctx, x - 4, y - 4, w + 8, h + 8, 8);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(6,8,20,0.55)';
      panelPath(ctx, x, y, w, h, 4);
      ctx.fill();
      ctx.restore();
    }

    drawBoardGrid(board, x, y) {
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let c = 0; c <= COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(x + c * CELL, y);
        ctx.lineTo(x + c * CELL, y + BOARD_H);
        ctx.stroke();
      }
      for (let r = 0; r <= ROWS; r++) {
        ctx.beginPath();
        ctx.moveTo(x, y + r * CELL);
        ctx.lineTo(x + BOARD_W, y + r * CELL);
        ctx.stroke();
      }
      ctx.restore();

      for (let ry = 0; ry < ROWS; ry++) {
        for (let cx = 0; cx < COLS; cx++) {
          const val = board.grid[ry][cx];
          if (val === null) continue;
          const colorSet = COLORS[val] || COLORS.G;
          drawCell(ctx, x + cx * CELL, y + ry * CELL, CELL, colorSet, { glow: false });
        }
      }
    }

    drawGhost(cells, colorSet, x, y) {
      for (const [cx, cy] of cells) {
        if (cy < 0) continue;
        drawCell(this.ctx, x + cx * CELL, y + cy * CELL, CELL, colorSet, { ghost: true });
      }
    }

    drawActivePiece(piece, x, y) {
      const cells = piece.getCells();
      for (const [cx, cy] of cells) {
        if (cy < 0) continue;
        drawCell(this.ctx, x + cx * CELL, y + cy * CELL, CELL, piece.color, { glow: true });
      }
    }

    drawMiniPiece(type, boxX, boxY, boxW, boxH) {
      if (!type) return;
      const ctx = this.ctx;
      const shape = SHAPES[type][0];
      const xs = shape.map((c) => c[0]);
      const ys = shape.map((c) => c[1]);
      const w = Math.max(...xs) - Math.min(...xs) + 1;
      const h = Math.max(...ys) - Math.min(...ys) + 1;
      const size = 14;
      const offsetX = boxX + (boxW - w * size) / 2 - Math.min(...xs) * size;
      const offsetY = boxY + (boxH - h * size) / 2 - Math.min(...ys) * size;
      for (const [cx, cy] of shape) {
        drawCell(ctx, offsetX + cx * size, offsetY + cy * size, size, COLORS[type], {});
      }
    }

    drawPanel(x, y, w, h, title, accent) {
      const ctx = this.ctx;
      ctx.save();
      ctx.font = "9px 'Orbitron', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 4;
      ctx.fillText(title, x + w / 2, y - 6);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 1;
      panelPath(ctx, x, y, w, h, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    drawText(text, x, y, opts = {}) {
      const ctx = this.ctx;
      const { size = 12, color = '#ffffff', align = 'left', glow = null, bold = true } = opts;
      ctx.save();
      ctx.font = `${bold ? 'bold ' : ''}${size}px 'Orbitron', sans-serif`;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = 8;
      }
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    // Desenha a peça-ataque que está caindo (vinda do adversário), com um contorno
    // vermelho pulsante para deixar claro que é uma ameaça, não uma peça do jogador.
    drawFallingAttack(atk, x, y) {
      const ctx = this.ctx;
      const shape = SHAPES[atk.type][atk.rotation];
      const cells = shape.map(([cx, cy]) => [atk.x + cx, atk.y + cy]);
      const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 90);

      for (const [cx, cy] of cells) {
        if (cy < 0) continue;
        drawCell(ctx, x + cx * CELL, y + cy * CELL, CELL, COLORS[atk.type], { glow: true });
      }
      ctx.save();
      ctx.strokeStyle = `rgba(255,40,80,${0.5 + 0.4 * pulse})`;
      ctx.lineWidth = 2;
      ctx.shadowColor = '#ff2850';
      ctx.shadowBlur = 10;
      for (const [cx, cy] of cells) {
        if (cy < 0) continue;
        ctx.strokeRect(x + cx * CELL + 1, y + cy * CELL + 1, CELL - 2, CELL - 2);
      }
      ctx.restore();
    }

    // Emblema mostrando quantas peças-ataque estão a caminho (na fila + caindo agora)
    drawIncomingAttackBadge(x, y, count) {
      if (count <= 0) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = 'rgba(255,40,80,0.85)';
      ctx.shadowColor = '#ff2850';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(x + 8, y + 10, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff';
      ctx.font = "bold 12px 'Orbitron', sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(count), x + 8, y + 11);
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
  }

  NS.CELL = CELL;
  NS.BOARD_W = BOARD_W;
  NS.BOARD_H = BOARD_H;
  NS.LAYOUT = LAYOUT;
  NS.Renderer = Renderer;
})(window.TVS = window.TVS || {});
