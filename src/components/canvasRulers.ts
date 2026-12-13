export interface RulerOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  panX: number;
  panY: number;
  zoom: number;
  pixelsPerUnit: number;
  unitLabel: string;
  cursorWorld: { x: number; y: number } | null;
  dark: boolean;
}

function pickNiceStep(pxPerUnit: number): number {
  const minLabelPx = 56;
  const raw = minLabelPx / Math.max(0.001, pxPerUnit);
  const candidates = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500];
  for (const c of candidates) {
    if (c >= raw) return c;
  }
  return 1000;
}

/**
 * Draws fixed AutoCAD-style horizontal (top) and vertical (left) scales
 * with live moving cursor indicators and coordinate readouts.
 */
export function drawCanvasRulers({
  ctx,
  width,
  height,
  panX,
  panY,
  zoom,
  pixelsPerUnit,
  unitLabel,
  cursorWorld,
  dark,
}: RulerOptions): void {
  const rulerH = 22;
  const rulerW = 24;
  const pxPerUnit = zoom * pixelsPerUnit;
  const majorStep = pickNiceStep(pxPerUnit);
  const minorDivs = majorStep >= 10 ? 5 : majorStep >= 2 ? 2 : 1;
  const minorStep = majorStep / minorDivs;

  const bg = dark ? '#1f1f23' : '#f1f5f9';
  const border = dark ? '#32323a' : '#cbd5e1';
  const tickCol = dark ? '#6b7280' : '#94a3b8';
  const textCol = dark ? '#9ca3af' : '#475569';
  const accent = dark ? '#3794ff' : '#0066cc';
  const cursorFill = dark ? 'rgba(55, 148, 255, 0.16)' : 'rgba(0, 102, 204, 0.12)';

  ctx.save();

  // Horizontal ruler background (top)
  ctx.fillStyle = bg;
  ctx.fillRect(rulerW, 0, width - rulerW, rulerH);

  // Vertical ruler background (left)
  ctx.fillRect(0, rulerH, rulerW, height - rulerH);

  // Cursor highlight bands on rulers
  const cursorScreenX = cursorWorld ? panX + cursorWorld.x * pxPerUnit : null;
  const cursorScreenY = cursorWorld ? panY + cursorWorld.y * pxPerUnit : null;

  if (cursorScreenX !== null && cursorScreenX >= rulerW && cursorScreenX <= width) {
    ctx.fillStyle = cursorFill;
    ctx.fillRect(cursorScreenX - 18, 0, 36, rulerH);
  }
  if (cursorScreenY !== null && cursorScreenY >= rulerH && cursorScreenY <= height) {
    ctx.fillStyle = cursorFill;
    ctx.fillRect(0, cursorScreenY - 14, rulerW, 28);
  }

  // Horizontal ticks & labels
  ctx.save();
  ctx.beginPath();
  ctx.rect(rulerW, 0, width - rulerW, rulerH);
  ctx.clip();

  const startUx = Math.floor((rulerW - panX) / pxPerUnit / minorStep) * minorStep;
  const endUx = Math.ceil((width - panX) / pxPerUnit / minorStep) * minorStep;

  ctx.font = '500 9.5px Consolas, "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  for (let u = startUx; u <= endUx + minorStep * 0.5; u += minorStep) {
    const sx = panX + u * pxPerUnit;
    if (sx < rulerW - 1 || sx > width + 1) continue;
    const isMajor = Math.abs(Math.round(u / majorStep) * majorStep - u) < 1e-6;
    ctx.strokeStyle = tickCol;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(sx) + 0.5, isMajor ? 4 : rulerH - 6);
    ctx.lineTo(Math.round(sx) + 0.5, rulerH);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = textCol;
      ctx.fillText(String(Math.round(u)), Math.round(sx) + 3, 3);
    }
  }

  // Horizontal live cursor marker
  if (cursorScreenX !== null && cursorScreenX >= rulerW && cursorScreenX <= width) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cursorScreenX, 0);
    ctx.lineTo(cursorScreenX, rulerH);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(cursorScreenX - 4, rulerH);
    ctx.lineTo(cursorScreenX + 4, rulerH);
    ctx.lineTo(cursorScreenX, rulerH - 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Vertical ticks & labels
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, rulerH, rulerW, height - rulerH);
  ctx.clip();

  const startUy = Math.floor((rulerH - panY) / pxPerUnit / minorStep) * minorStep;
  const endUy = Math.ceil((height - panY) / pxPerUnit / minorStep) * minorStep;

  for (let u = startUy; u <= endUy + minorStep * 0.5; u += minorStep) {
    const sy = panY + u * pxPerUnit;
    if (sy < rulerH - 1 || sy > height + 1) continue;
    const isMajor = Math.abs(Math.round(u / majorStep) * majorStep - u) < 1e-6;
    ctx.strokeStyle = tickCol;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(isMajor ? 4 : rulerW - 6, Math.round(sy) + 0.5);
    ctx.lineTo(rulerW, Math.round(sy) + 0.5);
    ctx.stroke();

    if (isMajor) {
      ctx.save();
      ctx.translate(3, Math.round(sy) + 3);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = textCol;
      ctx.font = '500 9.5px Consolas, "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(String(Math.round(u)), 0, 0);
      ctx.restore();
    }
  }

  // Vertical live cursor marker
  if (cursorScreenY !== null && cursorScreenY >= rulerH && cursorScreenY <= height) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, cursorScreenY);
    ctx.lineTo(rulerW, cursorScreenY);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(rulerW, cursorScreenY - 4);
    ctx.lineTo(rulerW, cursorScreenY + 4);
    ctx.lineTo(rulerW - 5, cursorScreenY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Top-left corner unit box
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, rulerW, rulerH);
  ctx.fillStyle = textCol;
  ctx.font = '700 8.5px Consolas, "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unitLabel, rulerW / 2, rulerH / 2);

  // Crisp ruler borders
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, rulerH + 0.5);
  ctx.lineTo(width, rulerH + 0.5);
  ctx.moveTo(rulerW + 0.5, 0);
  ctx.lineTo(rulerW + 0.5, height);
  ctx.stroke();

  // Live cursor coordinate pill (top-left next to ruler intersection)
  if (cursorWorld) {
    const coordText = `X ${cursorWorld.x.toFixed(unitLabel === 'mm' ? 1 : 0)}  Y ${cursorWorld.y.toFixed(unitLabel === 'mm' ? 1 : 0)} ${unitLabel}`;
    ctx.font = '600 10px Consolas, "JetBrains Mono", monospace';
    const textW = ctx.measureText(coordText).width;
    const bx = rulerW + 8;
    const by = rulerH + 8;
    ctx.fillStyle = dark ? 'rgba(24, 24, 27, 0.86)' : 'rgba(255, 255, 255, 0.9)';
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, textW + 14, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(coordText, bx + 7, by + 10);
  }

  ctx.restore();
}
