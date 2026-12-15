import type { ComponentDef, SchematicComponent, SimulationSnapshot } from '../types/eda';

export function drawIeeeSheetFrame(
  ctx: CanvasRenderingContext2D,
  gridPx: number,
  projectName: string,
  sheetName: string,
  isDark: boolean,
  minXGrid: number,
  minYGrid: number,
  maxXGrid: number,
  maxYGrid: number
): void {
  const x0 = minXGrid * gridPx;
  const y0 = minYGrid * gridPx;
  const w = Math.max(48 * gridPx, (maxXGrid - minXGrid) * gridPx);
  const h = Math.max(32 * gridPx, (maxYGrid - minYGrid) * gridPx);
  const margin = 18;

  const strokeCol = isDark ? '#525866' : '#475569';
  const textCol = isDark ? '#9ca3af' : '#334155';
  const fillBg = isDark ? 'rgba(18, 19, 22, 0.45)' : 'rgba(255, 255, 255, 0.72)';

  ctx.save();
  ctx.fillStyle = fillBg;
  ctx.fillRect(x0, y0, w, h);

  // Outer & Inner CAD engineering border
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0, y0, w, h);
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + margin, y0 + margin, w - margin * 2, h - margin * 2);

  // Zone ticks & labels: 1..6 horizontal, A..E vertical
  const cols = 6;
  const rows = 5;
  const rowLabels = ['A', 'B', 'C', 'D', 'E'];
  const innerW = w - margin * 2;
  const innerH = h - margin * 2;

  ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = textCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let c = 0; c < cols; c++) {
    const cx = x0 + margin + ((c + 0.5) * innerW) / cols;
    ctx.fillText(String(c + 1), cx, y0 + margin / 2);
    ctx.fillText(String(c + 1), cx, y0 + h - margin / 2);
    if (c > 0) {
      const lx = x0 + margin + (c * innerW) / cols;
      ctx.beginPath();
      ctx.moveTo(lx, y0);
      ctx.lineTo(lx, y0 + margin);
      ctx.moveTo(lx, y0 + h - margin);
      ctx.lineTo(lx, y0 + h);
      ctx.stroke();
    }
  }

  for (let r = 0; r < rows; r++) {
    const ry = y0 + margin + ((r + 0.5) * innerH) / rows;
    ctx.fillText(rowLabels[r], x0 + margin / 2, ry);
    ctx.fillText(rowLabels[r], x0 + w - margin / 2, ry);
    if (r > 0) {
      const ly = y0 + margin + (r * innerH) / rows;
      ctx.beginPath();
      ctx.moveTo(x0, ly);
      ctx.lineTo(x0 + margin, ly);
      ctx.moveTo(x0 + w - margin, ly);
      ctx.lineTo(x0 + w, ly);
      ctx.stroke();
    }
  }

  // Bottom-left watermark
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = textCol;
  ctx.fillText('CirCAD Engineering Schematic', x0 + margin + 10, y0 + h - margin - 8);

  // Bottom-right Title Block (Tinkercad / ANSI style)
  const tbW = 280;
  const tbH = 54;
  const tbx = x0 + w - margin - tbW;
  const tby = y0 + h - margin - tbH;
  ctx.fillStyle = isDark ? '#17181c' : '#f8fafc';
  ctx.fillRect(tbx, tby, tbW, tbH);
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(tbx, tby, tbW, tbH);
  ctx.beginPath();
  ctx.moveTo(tbx, tby + 27);
  ctx.lineTo(tbx + tbW, tby + 27);
  ctx.moveTo(tbx + 175, tby + 27);
  ctx.lineTo(tbx + 175, tby + tbH);
  ctx.stroke();

  ctx.fillStyle = textCol;
  ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Title: ${projectName}`, tbx + 8, tby + 13.5);
  const dateStr = new Date().toLocaleDateString();
  ctx.font = '500 10px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(`Date: ${dateStr}`, tbx + 8, tby + 40.5);
  ctx.fillText(`Sheet: ${sheetName}`, tbx + 183, tby + 40.5);

  ctx.restore();
}

export function renderIeeeComponent(
  ctx: CanvasRenderingContext2D,
  comp: SchematicComponent,
  def: ComponentDef,
  px: number,
  py: number,
  pw: number,
  ph: number,
  cx: number,
  cy: number,
  gridPx: number,
  sim: SimulationSnapshot,
  isDark: boolean,
  rotateLocalPoint: (dx: number, dy: number, w: number, h: number, rot: 0 | 90 | 180 | 270) => { x: number; y: number }
): void {
  const symStroke = isDark ? '#f87171' : '#b91c1c';
  const labelCol = isDark ? '#e5e7eb' : '#1e293b';
  const subCol = isDark ? '#9ca3af' : '#475569';
  const boxFill = isDark ? '#1a1c22' : '#fffdf9';

  ctx.save();
  ctx.strokeStyle = symStroke;
  ctx.fillStyle = symStroke;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (comp.kind === 'resistor' || comp.kind === 'potentiometer') {
    const p1 = rotateLocalPoint(0, 1, def.width, def.height, comp.rotation);
    const p2 = rotateLocalPoint(def.width, 1, def.width, def.height, comp.rotation);
    const x1 = px + p1.x * gridPx;
    const y1 = py + p1.y * gridPx;
    const x2 = px + p2.x * gridPx;
    const y2 = py + p2.y * gridPx;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.hypot(x2 - x1, y2 - y1);

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const bodyStart = len * 0.25;
    const bodyEnd = len * 0.75;
    const step = (bodyEnd - bodyStart) / 6;
    ctx.lineTo(bodyStart, 0);
    for (let i = 0; i < 6; i++) {
      const zx = bodyStart + (i + 0.5) * step;
      const zy = i % 2 === 0 ? -7 : 7;
      ctx.lineTo(zx, zy);
    }
    ctx.lineTo(bodyEnd, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    if (comp.kind === 'potentiometer') {
      ctx.beginPath();
      ctx.moveTo(len / 2, -14);
      ctx.lineTo(len / 2, -6);
      ctx.lineTo(len / 2 - 4, -10);
      ctx.moveTo(len / 2, -6);
      ctx.lineTo(len / 2 + 4, -10);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = labelCol;
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    const ohms = Number(comp.props.resistanceOhms ?? 220);
    const rLabel = ohms >= 1000 ? `${(ohms / 1000).toFixed(ohms % 1000 === 0 ? 0 : 1)}kΩ` : `${ohms}Ω`;
    ctx.fillText(comp.refDes, cx, cy - 13);
    ctx.fillStyle = subCol;
    ctx.font = '500 10px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(rLabel, cx, cy + 17);
    ctx.restore();
    return;
  }

  if (comp.kind === 'led' || comp.kind === 'diode' || comp.kind === 'zener_diode') {
    const p1 = rotateLocalPoint(0, 1, def.width, def.height, comp.rotation);
    const p2 = rotateLocalPoint(def.width, 1, def.width, def.height, comp.rotation);
    const x1 = px + p1.x * gridPx;
    const y1 = py + p1.y * gridPx;
    const x2 = px + p2.x * gridPx;
    const y2 = py + p2.y * gridPx;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.hypot(x2 - x1, y2 - y1);

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.36, 0);
    ctx.moveTo(len * 0.64, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // Triangle
    ctx.beginPath();
    ctx.moveTo(len * 0.36, -9);
    ctx.lineTo(len * 0.36, 9);
    ctx.lineTo(len * 0.64, 0);
    ctx.closePath();
    ctx.stroke();
    if (comp.kind === 'led' && (sim.ledBrightness[comp.id] ?? 0) > 0.1) {
      ctx.fillStyle = isDark ? 'rgba(248, 113, 113, 0.35)' : 'rgba(185, 28, 28, 0.25)';
      ctx.fill();
    }

    // Cathode bar
    ctx.beginPath();
    ctx.moveTo(len * 0.64, -9);
    ctx.lineTo(len * 0.64, 9);
    if (comp.kind === 'zener_diode') {
      ctx.lineTo(len * 0.64 + 4, 12);
      ctx.moveTo(len * 0.64, -9);
      ctx.lineTo(len * 0.64 - 4, -12);
    }
    ctx.stroke();

    // LED light arrows
    if (comp.kind === 'led') {
      ctx.lineWidth = 1.2;
      [0, 6].forEach((off) => {
        ctx.beginPath();
        ctx.moveTo(len * 0.48 + off, -11);
        ctx.lineTo(len * 0.56 + off, -18);
        ctx.lineTo(len * 0.56 + off - 4, -18);
        ctx.moveTo(len * 0.56 + off, -18);
        ctx.lineTo(len * 0.56 + off, -14);
        ctx.stroke();
      });
    }
    ctx.restore();

    ctx.fillStyle = labelCol;
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(comp.refDes, cx, cy + 17);
    if (comp.kind === 'led') {
      ctx.fillStyle = subCol;
      ctx.font = '500 9.5px "JetBrains Mono", Consolas, monospace';
      ctx.fillText(String(comp.props.color ?? 'RED').toUpperCase(), cx, cy + 28);
    }
    ctx.restore();
    return;
  }

  if (comp.kind === 'capacitor') {
    const p1 = rotateLocalPoint(0, 1, def.width, def.height, comp.rotation);
    const p2 = rotateLocalPoint(def.width, 1, def.width, def.height, comp.rotation);
    const x1 = px + p1.x * gridPx;
    const y1 = py + p1.y * gridPx;
    const x2 = px + p2.x * gridPx;
    const y2 = py + p2.y * gridPx;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.hypot(x2 - x1, y2 - y1);

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.44, 0);
    ctx.moveTo(len * 0.56, 0);
    ctx.lineTo(len, 0);
    ctx.moveTo(len * 0.44, -10);
    ctx.lineTo(len * 0.44, 10);
    ctx.moveTo(len * 0.56, -10);
    ctx.lineTo(len * 0.56, 10);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = labelCol;
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} ${comp.props.capacitanceUf ?? 100}µF`, cx, cy - 14);
    ctx.restore();
    return;
  }

  if (comp.kind === 'gnd') {
    ctx.beginPath();
    ctx.moveTo(cx, py);
    ctx.lineTo(cx, cy + 2);
    ctx.moveTo(cx - 12, cy + 2);
    ctx.lineTo(cx + 12, cy + 2);
    ctx.moveTo(cx - 8, cy + 7);
    ctx.lineTo(cx + 8, cy + 7);
    ctx.moveTo(cx - 4, cy + 12);
    ctx.lineTo(cx + 4, cy + 12);
    ctx.stroke();
    ctx.fillStyle = labelCol;
    ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GND', cx, cy + 24);
    ctx.restore();
    return;
  }

  if (comp.kind === 'vcc') {
    ctx.beginPath();
    ctx.moveTo(cx, py + ph);
    ctx.lineTo(cx, cy - 4);
    ctx.moveTo(cx - 8, cy + 3);
    ctx.lineTo(cx, cy - 6);
    ctx.lineTo(cx + 8, cy + 3);
    ctx.stroke();
    ctx.fillStyle = labelCol;
    ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`+${comp.props.voltage ?? 5}V`, cx, cy - 14);
    ctx.restore();
    return;
  }

  if (comp.kind === 'button' || comp.kind === 'toggle_switch') {
    const active = Boolean(comp.props.pressed || comp.props.closed);
    const p1 = rotateLocalPoint(0, 1, def.width, def.height, comp.rotation);
    const p2 = rotateLocalPoint(def.width, 1, def.width, def.height, comp.rotation);
    const x1 = px + p1.x * gridPx;
    const y1 = py + p1.y * gridPx;
    const x2 = px + p2.x * gridPx;
    const y2 = py + p2.y * gridPx;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.hypot(x2 - x1, y2 - y1);

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.34, 0);
    ctx.moveTo(len * 0.66, 0);
    ctx.lineTo(len, 0);
    ctx.moveTo(len * 0.34, 0);
    ctx.lineTo(len * 0.65, active ? 0 : -11);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = labelCol;
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(comp.refDes, cx, cy + 16);
    ctx.restore();
    return;
  }

  // Generic IEEE / ANSI IC & MCU Schematic Block (Arduino, ESP32, Pico, 555, Sensors, etc.)
  const boxX = px + 10;
  const boxY = py + 10;
  const boxW = Math.max(24, pw - 20);
  const boxH = Math.max(24, ph - 20);

  ctx.fillStyle = boxFill;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = symStroke;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  // RefDes above box, short model name centered inside
  ctx.fillStyle = labelCol;
  ctx.font = '700 11px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(comp.refDes, cx, boxY - 3);

  const shortName = def.name.replace(/\s*\([^)]*\)/g, '');
  ctx.fillStyle = subCol;
  ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortName.length > 18 ? shortName.slice(0, 17) + '…' : shortName, cx, cy);

  // Pin stubs & names inside IEEE box
  ctx.font = '500 9px "JetBrains Mono", Consolas, monospace';
  for (const p of def.pins) {
    const rp = rotateLocalPoint(p.dx, p.dy, def.width, def.height, comp.rotation);
    const pinPx = px + rp.x * gridPx;
    const pinPy = py + rp.y * gridPx;
    ctx.strokeStyle = symStroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (rp.x <= 0.1) {
      ctx.moveTo(pinPx, pinPy);
      ctx.lineTo(boxX, pinPy);
      ctx.fillStyle = labelCol;
      ctx.textAlign = 'left';
      ctx.fillText(p.name, boxX + 4, pinPy);
    } else if (rp.x >= (comp.rotation === 90 || comp.rotation === 270 ? def.height : def.width) - 0.1) {
      ctx.moveTo(pinPx, pinPy);
      ctx.lineTo(boxX + boxW, pinPy);
      ctx.fillStyle = labelCol;
      ctx.textAlign = 'right';
      ctx.fillText(p.name, boxX + boxW - 4, pinPy);
    } else if (rp.y <= 0.1) {
      ctx.moveTo(pinPx, pinPy);
      ctx.lineTo(pinPx, boxY);
      ctx.fillStyle = labelCol;
      ctx.textAlign = 'center';
      ctx.fillText(p.name, pinPx, boxY + 9);
    } else {
      ctx.moveTo(pinPx, pinPy);
      ctx.lineTo(pinPx, boxY + boxH);
      ctx.fillStyle = labelCol;
      ctx.textAlign = 'center';
      ctx.fillText(p.name, pinPx, boxY + boxH - 9);
    }
    ctx.stroke();
  }

  ctx.restore();
}
