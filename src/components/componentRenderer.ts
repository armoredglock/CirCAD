import { rotateLocalPoint } from '../library/components';
import type { ComponentKind, SimulationSnapshot } from '../types/eda';

const LED_COLORS: Record<string, string> = {
  red: '#ef4444',
  green: '#22c55e',
  blue: '#3b82f6',
  yellow: '#eab308',
  amber: '#f59e0b',
};

const BAND_COLORS = [
  '#111827', // 0 black
  '#78350f', // 1 brown
  '#dc2626', // 2 red
  '#ea580c', // 3 orange
  '#eab308', // 4 yellow
  '#16a34a', // 5 green
  '#2563eb', // 6 blue
  '#9333ea', // 7 violet
  '#6b7280', // 8 grey
  '#f8fafc', // 9 white
];

function getResistorBands(ohms: number): [string, string, string] {
  const val = Math.max(10, Math.round(ohms));
  const str = String(val);
  const d1 = parseInt(str[0], 10) || 1;
  const d2 = parseInt(str[1] ?? '0', 10) || 0;
  const mult = Math.max(0, Math.min(9, str.length - 2));
  return [BAND_COLORS[d1], BAND_COLORS[d2], BAND_COLORS[mult]];
}

export function drawRealisticComponent(
  ctx: CanvasRenderingContext2D,
  comp: {
    id?: string;
    refDes: string;
    kind: ComponentKind;
    x: number;
    y: number;
    rotation: number;
    props: Record<string, string | number | boolean>;
  },
  px: number,
  py: number,
  pw: number,
  ph: number,
  gridPx: number,
  sim: SimulationSnapshot
): boolean {
  const cx = px + pw / 2;
  const cy = py + ph / 2;
  const isDark = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
  const labelCol = isDark ? '#e2e8f0' : '#1e293b';

  if (comp.kind === 'resistor') {
    const p1 = rotateLocalPoint(0, 1, 4, 2, comp.rotation);
    const p2 = rotateLocalPoint(4, 1, 4, 2, comp.rotation);
    const isVert = comp.rotation === 90 || comp.rotation === 270;
    const ohms = Number(comp.props.resistanceOhms ?? 220);
    const [b1, b2, b3] = getResistorBands(ohms);

    // Silver tinned leads
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px + p1.x * gridPx, py + p1.y * gridPx);
    ctx.lineTo(px + p2.x * gridPx, py + p2.y * gridPx);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    if (isVert) ctx.rotate(Math.PI / 2);

    // Ceramic beige body
    ctx.fillStyle = '#e7d2aa';
    ctx.strokeStyle = '#9a7b4f';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-22, -8, 44, 16, 5);
    ctx.fill();
    ctx.stroke();

    // 4-band color code
    ctx.fillStyle = b1;
    ctx.fillRect(-14, -7.5, 4, 15);
    ctx.fillStyle = b2;
    ctx.fillRect(-6, -7.5, 4, 15);
    ctx.fillStyle = b3;
    ctx.fillRect(2, -7.5, 4, 15);
    ctx.fillStyle = '#d4a843'; // Gold tolerance band
    ctx.fillRect(12, -7.5, 3.5, 15);
    ctx.restore();

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    const ohmsLabel =
      ohms >= 1_000_000
        ? `${(ohms / 1_000_000).toFixed(2).replace(/\.00$/, '')}MΩ`
        : ohms >= 1_000
        ? `${(ohms / 1_000).toFixed(1).replace(/\.0$/, '')}kΩ`
        : `${ohms}Ω`;
    if (isVert) {
      ctx.textAlign = 'left';
      ctx.fillText(`${comp.refDes} ${ohmsLabel}`, cx + 13, cy + 4);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(`${comp.refDes} ${ohmsLabel}`, cx, cy - 13);
    }
    return true;
  }

  if (comp.kind === 'led') {
    const colorName = String(comp.props.color ?? 'red');
    const ledHex = LED_COLORS[colorName] ?? '#ef4444';
    const blownMsg = comp.id ? sim.blownComponents?.[comp.id] : undefined;
    const brightness = comp.id && !blownMsg ? sim.ledBrightness[comp.id] ?? 0 : 0;
    const pa = rotateLocalPoint(0, 1, 4, 2, comp.rotation);
    const pk = rotateLocalPoint(4, 1, 4, 2, comp.rotation);

    // Silver leads
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px + pa.x * gridPx, py + pa.y * gridPx);
    ctx.lineTo(px + pk.x * gridPx, py + pk.y * gridPx);
    ctx.stroke();

    if (blownMsg) {
      const pulse = 0.88 + 0.14 * Math.sin((sim.simTimeMs || 0) * 0.025);
      // Blast heat glow
      const blastGrad = ctx.createRadialGradient(cx, cy, 3, cx, cy, 34 * pulse);
      blastGrad.addColorStop(0, 'rgba(255, 196, 61, 0.85)');
      blastGrad.addColorStop(0.5, 'rgba(255, 90, 31, 0.45)');
      blastGrad.addColorStop(1, 'rgba(255, 90, 31, 0)');
      ctx.fillStyle = blastGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 34 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Charred bulb dome
      ctx.fillStyle = '#1f1a18';
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cracked glass lines
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 6);
      ctx.lineTo(cx - 1, cy + 1);
      ctx.lineTo(cx + 6, cy - 5);
      ctx.moveTo(cx - 1, cy + 1);
      ctx.lineTo(cx + 3, cy + 9);
      ctx.stroke();

      // Animated Tinkercad-style starburst explosion
      const spikes = 10;
      ctx.fillStyle = 'rgba(255, 90, 31, 0.92)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const rad = (i % 2 === 0 ? 17 : 7.5) * pulse;
        const ang = (i * Math.PI) / spikes + ((sim.simTimeMs || 0) * 0.002);
        const sx = cx + Math.cos(ang) * rad;
        const sy = cy - 2 + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright core flash
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 4.5 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Rising smoke puffs
      const drift = ((sim.simTimeMs || 0) % 800) / 800;
      ctx.fillStyle = `rgba(148, 163, 184, ${0.55 - drift * 0.25})`;
      ctx.beginPath();
      ctx.arc(cx - 6, cy - 18 - drift * 5, 4.5, 0, Math.PI * 2);
      ctx.arc(cx + 5, cy - 22 - drift * 6, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Outer glow when lit
      if (brightness > 0.05) {
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 32);
        grad.addColorStop(0, ledHex);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, 32, 0, Math.PI * 2);
        ctx.fill();
      }

      // Epoxy rim & dome
      ctx.fillStyle = brightness > 0.05 ? ledHex : '#e2e8f0';
      ctx.strokeStyle = ledHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Specular highlight
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = blownMsg ? '#ff5a1f' : labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    if (comp.rotation === 90 || comp.rotation === 270) {
      ctx.textAlign = 'left';
      ctx.fillText(blownMsg ? `${comp.refDes} BOOM!` : comp.refDes, cx + 15, cy + 4);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(blownMsg ? `${comp.refDes} BOOM!` : comp.refDes, cx, cy + 23);
    }
    return true;
  }

  if (comp.kind === 'button') {
    const pressed = Boolean(comp.props.pressed);
    const p1 = rotateLocalPoint(0, 1, 4, 2, comp.rotation);
    const p2 = rotateLocalPoint(4, 1, 4, 2, comp.rotation);

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px + p1.x * gridPx, py + p1.y * gridPx);
    ctx.lineTo(px + p2.x * gridPx, py + p2.y * gridPx);
    ctx.stroke();

    // Metal housing
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(cx - 16, cy - 14, 32, 28, 3);
    ctx.fill();
    ctx.stroke();

    // 4 corner brass rivets
    ctx.fillStyle = '#b45309';
    [
      [-11, -9],
      [11, -9],
      [-11, 9],
      [11, 9],
    ].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Plunger cap
    ctx.fillStyle = pressed ? '#005fb8' : '#1e293b';
    ctx.beginPath();
    ctx.arc(cx, cy, pressed ? 7.5 : 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    if (comp.rotation === 90 || comp.rotation === 270) {
      ctx.textAlign = 'left';
      ctx.fillText(`${comp.refDes}${pressed ? ' [ON]' : ''}`, cx + 19, cy + 4);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(`${comp.refDes}${pressed ? ' [ON]' : ''}`, cx, cy + 24);
    }
    return true;
  }

  if (comp.kind === 'slide_switch') {
    const closed = Boolean(comp.props.closed);
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.fillRect(cx - 18, cy - 10, 36, 20);
    ctx.strokeRect(cx - 18, cy - 10, 36, 20);

    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 12, cy - 5, 24, 10);

    // Sliding black knob
    ctx.fillStyle = closed ? '#005fb8' : '#0f172a';
    ctx.fillRect(closed ? cx + 1 : cx - 11, cy - 7, 10, 14);

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(comp.refDes, cx, cy - 14);
    return true;
  }

  if (comp.kind === 'button_4pin') {
    const pressed = Boolean(comp.props.pressed);
    // 4-leg tactile push button (bridged pairs 1A-1B, 2A-2B)
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    [1, 3].forEach((dy) => {
      const a = rotateLocalPoint(0, dy, 4, 4, comp.rotation);
      const b = rotateLocalPoint(4, dy, 4, 4, comp.rotation);
      ctx.beginPath();
      ctx.moveTo(px + a.x * gridPx, py + a.y * gridPx);
      ctx.lineTo(px + b.x * gridPx, py + b.y * gridPx);
      ctx.stroke();
    });

    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(cx - 22, cy - 22, 44, 44, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#b45309';
    [
      [-15, -15],
      [15, -15],
      [-15, 15],
      [15, 15],
    ].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = pressed ? '#005fb8' : '#1e293b';
    ctx.beginPath();
    ctx.arc(cx, cy, pressed ? 10 : 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes}${pressed ? ' [ON]' : ''}`, cx, cy + 34);
    return true;
  }

  if (comp.kind === 'toggle_switch') {
    const closed = Boolean(comp.props.closed);
    const p1 = rotateLocalPoint(0, 1, 4, 2, comp.rotation);
    const p2 = rotateLocalPoint(4, 1, 4, 2, comp.rotation);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px + p1.x * gridPx, py + p1.y * gridPx);
    ctx.lineTo(px + p2.x * gridPx, py + p2.y * gridPx);
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.fillRect(cx - 16, cy - 11, 32, 22);
    ctx.strokeRect(cx - 16, cy - 11, 32, 22);

    // Metallic hex bushing + toggle lever
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = closed ? '#38bdf8' : '#cbd5e1';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(closed ? cx + 11 : cx - 11, cy - 8);
    ctx.stroke();

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} [${closed ? 'ON' : 'OFF'}]`, cx, cy + 23);
    return true;
  }

  if (comp.kind === 'dip_switch_4') {
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.4;
    ctx.fillRect(cx - 24, cy - 42, 48, 84);
    ctx.strokeRect(cx - 24, cy - 42, 48, 84);

    for (let i = 0; i < 4; i++) {
      const sy = cy - 30 + i * 20;
      const on = Boolean(comp.props[`sw${i + 1}`]);
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(cx - 14, sy - 5, 28, 10);
      ctx.fillStyle = on ? '#f8fafc' : '#cbd5e1';
      ctx.fillRect(on ? cx + 2 : cx - 12, sy - 4, 10, 8);
      ctx.fillStyle = '#fca5a5';
      ctx.font = '600 9px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), cx - 21, sy + 3);
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(comp.refDes, cx, cy - 48);
    return true;
  }

  if (comp.kind === 'clock_gen') {
    const freqHz = Number(comp.props.freqHz ?? 2);
    const outV = sim.pinVoltages?.[`${comp.id}:OUT`] ?? 0;
    const high = outV > 2.0;

    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.fillRect(px + 8, py + 8, pw - 16, ph - 16);
    ctx.strokeRect(px + 8, py + 8, pw - 16, ph - 16);

    // Crystal can + pulse LED
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 14, cy - 16, 28, 12);
    ctx.fillStyle = high ? '#22c55e' : '#334155';
    ctx.beginPath();
    ctx.arc(cx + 22, cy - 10, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${freqHz} Hz`, cx, cy + 12);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('CLK TIMER', cx, cy + 25);

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(comp.refDes, cx, py - 4);
    return true;
  }

  if (comp.kind === 'capacitor') {
    const p1 = rotateLocalPoint(0, 1, 4, 2, comp.rotation);
    const p2 = rotateLocalPoint(4, 1, 4, 2, comp.rotation);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px + p1.x * gridPx, py + p1.y * gridPx);
    ctx.lineTo(px + p2.x * gridPx, py + p2.y * gridPx);
    ctx.stroke();

    // Electrolytic blue cylinder
    ctx.fillStyle = '#1e3a8a';
    ctx.strokeStyle = '#172554';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(cx - 13, cy - 11, 26, 22, 4);
    ctx.fill();
    ctx.stroke();

    // Silver negative stripe
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(cx + 5, cy - 10, 5, 20);

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    if (comp.rotation === 90 || comp.rotation === 270) {
      ctx.textAlign = 'left';
      ctx.fillText(`${comp.refDes} ${comp.props.capacitanceUf ?? 10}uF`, cx + 16, cy + 4);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(`${comp.refDes} ${comp.props.capacitanceUf ?? 10}uF`, cx, cy - 15);
    }
    return true;
  }

  if (comp.kind === 'potentiometer') {
    const wiper = Number(comp.props.wiper ?? 0.5);
    // Blue trimmer housing
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(cx - 18, cy - 18, 36, 36, 6);
    ctx.fill();
    ctx.stroke();

    // Rotary dial
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();

    const angle = (-135 + wiper * 270) * (Math.PI / 180) - Math.PI / 2;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * 10, cy + Math.sin(angle) * 10);
    ctx.stroke();

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(comp.refDes, cx, cy - 22);
    return true;
  }

  if (comp.kind === 'buzzer') {
    const active = comp.id ? sim.buzzerActive[comp.id] : false;
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = active ? '#005fb8' : '#0f172a';
    ctx.lineWidth = active ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sound hole
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    if (active) {
      ctx.strokeStyle = '#005fb8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 23, -0.7, 0.7);
      ctx.stroke();
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(active ? `${comp.refDes} ♪` : comp.refDes, cx, cy + 28);
    return true;
  }

  if (comp.kind === 'servo') {
    const angle = comp.id ? sim.servoAngles[comp.id] ?? 90 : 90;
    // Translucent blue SG90 housing
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 1.4;
    ctx.fillRect(px + 12, py + 8, pw - 20, ph - 16);
    ctx.strokeRect(px + 12, py + 8, pw - 20, ph - 16);

    // Gear hub
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(cx + 12, cy, 10, 0, Math.PI * 2);
    ctx.fill();

    // White servo horn
    const rad = ((angle - 90) * Math.PI) / 180;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy);
    ctx.lineTo(cx + 12 + Math.cos(rad) * 20, cy + Math.sin(rad) * 20);
    ctx.stroke();
    ctx.lineCap = 'butt';

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} ${angle}°`, cx + 4, py + ph + 10);
    return true;
  }

  if (comp.kind === 'dc_motor') {
    const spd = comp.id ? sim.motorSpeed[comp.id] ?? 0 : 0;
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = Math.abs(spd) > 0.05 ? '#005fb8' : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    if (Math.abs(spd) > 0.05) {
      const a = (sim.simTimeMs * 0.02 * spd) % (Math.PI * 2);
      ctx.strokeStyle = '#005fb8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
      ctx.stroke();
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(Math.abs(spd) > 0.05 ? `${Math.round(spd * 100)}%` : comp.refDes, cx, cy + 28);
    return true;
  }

  if (comp.kind === 'esc_bldc') {
    const rpm = comp.id ? sim.motorSpeed[comp.id] ?? 0 : 0;
    const powered = comp.id ? (sim.componentCurrentsMa?.[comp.id] ?? 0) > 10 : false;
    // Heatshrink sleeve body
    ctx.fillStyle = '#181c24';
    ctx.strokeStyle = rpm > 0 ? '#0ea5e9' : '#475569';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 5, pw - 16, ph - 10, 4);
    ctx.fill();
    ctx.stroke();

    // Ribbed aluminum heatsink plate
    ctx.fillStyle = '#334155';
    ctx.fillRect(px + 20, py + 12, pw - 40, ph - 24);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.8;
    for (let rx = px + 26; rx < px + pw - 24; rx += 8) {
      ctx.beginPath();
      ctx.moveTo(rx, py + 13);
      ctx.lineTo(rx, py + ph - 13);
      ctx.stroke();
    }

    // Left heavy power leads (VBAT+ red, GND black) & PWM/BEC leads
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(px, py + 20);
    ctx.lineTo(px + 10, py + 20);
    ctx.stroke();
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(px, py + 40);
    ctx.lineTo(px + 10, py + 40);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(px, py + 60);
    ctx.lineTo(px + 10, py + 60);
    ctx.stroke();
    ctx.strokeStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(px, py + 80);
    ctx.lineTo(px + 10, py + 80);
    ctx.stroke();

    // Right 3-phase motor pads (A, B, C)
    for (const dy of [20, 40, 80]) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(px + pw - 12, py + dy - 4, 12, 8);
    }

    // Status LED
    ctx.fillStyle = rpm > 0 ? '#38bdf8' : powered ? '#22c55e' : '#334155';
    ctx.beginPath();
    ctx.arc(px + pw - 20, py + 12, 3, 0, Math.PI * 2);
    ctx.fill();

    // Silkscreen label
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 10px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BLDC ESC 30A', cx, py + 24);
    ctx.fillStyle = rpm > 0 ? '#38bdf8' : '#94a3b8';
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(rpm > 0 ? `${rpm} RPM` : 'BEC 5V · DSHOT/PWM', cx, py + ph - 14);
    return true;
  }

  if (comp.kind === 'lipo_3s') {
    // Yellow/Blue 3S LiPo drone battery pack with XT60 leads
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 6, pw - 16, ph - 12, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.fillRect(px + 12, py + 12, pw - 28, 18);
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('3S LiPo 11.1V', cx - 2, py + 24);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.props.capacityMah ?? 2200}mAh · XT60`, cx - 2, py + ph - 14);

    // Red & black power wires
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(px + pw - 10, py + 20);
    ctx.lineTo(px + pw, py + 20);
    ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(px + pw - 10, py + 60);
    ctx.lineTo(px + pw, py + 60);
    ctx.stroke();
    return true;
  }

  if (comp.kind === 'buck_lm2596') {
    // Blue LM2596 DC-DC Buck Converter PCB with inductor coil & brass trimpot
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 3);
    ctx.fill();
    ctx.stroke();

    // Toroidal/shielded inductor
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(px + 20, cy - 14, 26, 28);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 7px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('470', px + 33, cy + 2);

    // Blue brass trimpot
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(px + pw - 34, py + 12, 16, 16);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(px + pw - 26, py + 20, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`LM2596 ${comp.props.outputV ?? 5}V`, cx, py + ph - 12);
    return true;
  }

  if (comp.kind === 'ina219_current' || comp.kind === 'vl53l0x_tof' || comp.kind === 'lora_sx1278') {
    const bg = comp.kind === 'ina219_current' ? '#1e3a8a' : comp.kind === 'vl53l0x_tof' ? '#6d28d9' : '#065f46';
    const bd = comp.kind === 'ina219_current' ? '#3b82f6' : comp.kind === 'vl53l0x_tof' ? '#a78bfa' : '#34d399';
    const title = comp.kind === 'ina219_current' ? 'INA219 I2C' : comp.kind === 'vl53l0x_tof' ? 'VL53L0X ToF' : 'LoRa SX1278';
    ctx.fillStyle = bg;
    ctx.strokeStyle = bd;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = comp.kind === 'lora_sx1278' ? '#cbd5e1' : '#0f172a';
    ctx.fillRect(cx - 12, cy - 12, 24, 24);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, py + ph - 12);
    return true;
  }

  if (comp.kind === 'bldc_motor') {
    const rpm = comp.id ? sim.motorSpeed[comp.id] ?? 0 : 0;
    const r = Math.min(pw, ph) * 0.36;
    // Copper stator & gunmetal bell housing
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = rpm > 0 ? '#38bdf8' : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx + 6, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx + 6, cy, r * 0.66, 0, Math.PI * 2);
    ctx.stroke();

    // Animated 2-blade quadcopter propeller
    const angle = rpm > 0 ? ((sim.simTimeMs * 0.015 * Math.min(rpm, 18000)) / 1000) % (Math.PI * 2) : 0.4;
    ctx.save();
    ctx.translate(cx + 6, cy);
    ctx.rotate(angle);
    ctx.fillStyle = rpm > 0 ? 'rgba(56, 189, 248, 0.72)' : 'rgba(148, 163, 184, 0.8)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.25, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Aluminum prop nut
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx + 6, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = labelCol;
    ctx.font = '700 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(rpm > 0 ? `${rpm} RPM` : `${comp.refDes} 2300KV`, cx + 6, py + ph + 10);
    return true;
  }

  if (comp.kind === 'pdb_drone') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 8, pw - 16, ph - 16, 5);
    ctx.fill();
    ctx.stroke();

    // Heavy copper bus bars
    ctx.fillStyle = '#b45309';
    ctx.fillRect(px + 22, py + 24, pw - 44, 10);
    ctx.fillStyle = '#334155';
    ctx.fillRect(px + 22, py + ph - 34, pw - 44, 10);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DRONE PDB', cx, cy - 2);
    ctx.fillStyle = '#eab308';
    ctx.font = '600 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('4x ESC · 5V/12V', cx, cy + 12);
    return true;
  }

  if (comp.kind === 'rc_receiver_ibus') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 4);
    ctx.fill();
    ctx.stroke();

    // Dual diversity antennas on top
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 18, py + 6);
    ctx.lineTo(px + 12, py - 8);
    ctx.moveTo(px + pw - 18, py + 6);
    ctx.lineTo(px + pw - 12, py - 8);
    ctx.stroke();

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(px + 16, py + 16, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 9px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ELRS/SBUS RX', cx, cy + 4);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 8px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`THR ${comp.props.throttlePct ?? 45}%`, cx, cy + 18);
    return true;
  }

  if (comp.kind === 'fpv_vtx_58g') {
    const on = comp.id ? sim.displayPowered[comp.id] : false;
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = on ? '#f97316' : '#64748b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 4);
    ctx.fill();
    ctx.stroke();

    // Camera lens
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px + 24, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = on ? '#38bdf8' : '#1e293b';
    ctx.beginPath();
    ctx.arc(px + 24, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('5.8G VTX', cx + 14, cy - 2);
    ctx.fillStyle = on ? '#f97316' : '#94a3b8';
    ctx.font = '600 8px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.props.powerMw ?? 200}mW`, cx + 14, cy + 12);
    return true;
  }

  if (comp.kind === 'net_label') {
    const lbl = String(comp.props.netLabel ?? comp.refDes ?? 'BUS').trim() || 'BUS';
    ctx.fillStyle = isDark ? '#0f172a' : '#f0f9ff';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + 2, cy);
    ctx.lineTo(px + 12, py + 8);
    ctx.lineTo(px + pw - 4, py + 8);
    ctx.lineTo(px + pw - 4, py + ph - 8);
    ctx.lineTo(px + 12, py + ph - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDark ? '#7dd3fc' : '#0369a1';
    ctx.font = '700 10px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, cx + 4, cy + 3.5);
    return true;
  }

  if (comp.kind === 'ultrasonic') {
    // Blue HC-SR04 PCB
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.4;
    ctx.fillRect(px + 10, py + 6, pw - 14, ph - 12);
    ctx.strokeRect(px + 10, py + 6, pw - 14, ph - 12);

    // Silver transducer barrels
    [cx - 14, cx + 22].forEach((tx) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(tx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(tx, cy, 9, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} ${comp.props.distanceCm ?? 42}cm`, cx + 4, py + ph + 10);
    return true;
  }

  if (comp.kind === 'battery_9v') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(cx - 22, cy - 16, 44, 32, 4);
    ctx.fill();
    ctx.stroke();

    // Copper-top band
    ctx.fillStyle = '#d97706';
    ctx.fillRect(cx - 21, cy - 15, 14, 30);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('9V', cx + 6, cy + 4);
    return true;
  }

  if (comp.kind === 'keypad_4x4') {
    const keys = [
      ['1', '2', '3', 'A'],
      ['4', '5', '6', 'B'],
      ['7', '8', '9', 'C'],
      ['*', '0', '#', 'D'],
    ];
    const pressed = comp.props.pressedKey as unknown as { row: number; col: number } | undefined;

    // Dark membrane keypad housing
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 5);
    ctx.fill();
    ctx.stroke();

    // Pin labels on left strip
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'left';
    ['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4'].forEach((lbl, idx) => {
      ctx.fillText(lbl, px + 12, py + (idx + 1) * gridPx + 3);
    });

    // 4x4 Tactile Key Grid
    const gridX = px + 36;
    const gridY = py + 16;
    const gridW = pw - 48;
    const gridH = ph - 32;
    const cellW = gridW / 4;
    const cellH = gridH / 4;

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const ch = keys[r][c];
        const isDigit = /^[0-9]$/.test(ch);
        const isPressed = pressed && pressed.row === r && pressed.col === c;
        const kx = gridX + c * cellW + 2;
        const ky = gridY + r * cellH + 2;
        const kw = cellW - 4;
        const kh = cellH - 4;

        ctx.fillStyle = isPressed
          ? '#f59e0b'
          : isDigit
          ? '#1d4ed8'
          : ch === '*' || ch === '#'
          ? '#334155'
          : '#b91c1c';
        ctx.strokeStyle = isPressed ? '#fef08a' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(kx, ky + (isPressed ? 1.5 : 0), kw, kh, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px "Inter", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ch, kx + kw / 2, ky + kh / 2 + 4 + (isPressed ? 1.5 : 0));
      }
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      pressed ? `${comp.refDes} [${keys[pressed.row]?.[pressed.col] ?? ''}]` : `${comp.refDes} 4x4 Keypad`,
      cx + 6,
      py + ph + 11
    );
    return true;
  }

  if (comp.kind === 'logic_and' || comp.kind === 'logic_or' || comp.kind === 'logic_not') {
    ctx.fillStyle = isDark ? '#1e293b' : '#ffffff';
    ctx.strokeStyle = isDark ? '#94a3b8' : '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (comp.kind === 'logic_not') {
      ctx.moveTo(px + 12, py + 6);
      ctx.lineTo(px + 12, py + ph - 6);
      ctx.lineTo(px + pw - 20, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px + pw - 14, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (comp.kind === 'logic_and') {
      ctx.moveTo(px + 12, py + 6);
      ctx.lineTo(cx, py + 6);
      ctx.arc(cx, cy, ph / 2 - 6, -Math.PI / 2, Math.PI / 2, false);
      ctx.lineTo(px + 12, py + ph - 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.moveTo(px + 10, py + 6);
      ctx.quadraticCurveTo(cx + 10, py + 6, px + pw - 10, cy);
      ctx.quadraticCurveTo(cx + 10, py + ph - 6, px + 10, py + ph - 6);
      ctx.quadraticCurveTo(px + 24, cy, px + 10, py + 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = labelCol;
    ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(comp.refDes, cx, cy + 3);
    return true;
  }

  if (comp.kind === 'rfid_rc522') {
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();
    // White RFID antenna coil loops
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px + 42, py + 24, pw - 56, ph - 48);
    ctx.strokeRect(px + 48, py + 30, pw - 68, ph - 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RC522', cx + 16, cy + 3);
    return true;
  }

  if (comp.kind === 'gas_mq2') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.fillRect(px + 8, py + 4, pw - 12, ph - 8);
    ctx.strokeRect(px + 8, py + 4, pw - 12, ph - 8);
    // Stainless steel mesh dome
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(cx + 10, cy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 9px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MQ-2', cx + 10, cy + 3);
    return true;
  }

  if (comp.kind === 'voltmeter') {
    // Rugged yellow & slate digital multimeter body
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 6);
    ctx.fill();
    ctx.stroke();

    // Inner dark bezel
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(px + 14, py + 9, pw - 24, ph - 18, 4);
    ctx.fill();

    // Backlit LCD Screen
    ctx.fillStyle = sim.running ? '#d9f99d' : '#cbd5e1';
    ctx.fillRect(px + 20, py + 14, pw - 36, 26);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 20, py + 14, pw - 36, 26);

    const vPos = sim.pinVoltages?.[`${comp.id}:+`] ?? 0;
    const vNeg = sim.pinVoltages?.[`${comp.id}:-`] ?? 0;
    const vDiff = vPos - vNeg;
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(sim.running ? `${vDiff.toFixed(2)} V` : '--- V', cx + 2, py + 31);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 8px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} DVM`, cx + 2, py + ph - 13);
    return true;
  }

  if (comp.kind === 'led_matrix_8x8') {
    const powered = comp.id ? !!sim.displayPowered[comp.id] : false;
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();

    // Black 8x8 matrix module face
    const mx = px + 26;
    const my = py + 10;
    const mw = pw - 36;
    const mh = ph - 20;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(mx, my, mw, mh);

    const stepX = mw / 8;
    const stepY = mh / 8;
    const t = Math.floor(sim.simTimeMs / 350);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        // Animated heart/wave pattern when powered
        const lit = powered && ((r + c + t) % 3 === 0 || (r === 3 || r === 4) && (c >= 2 && c <= 5));
        ctx.fillStyle = lit ? '#ef4444' : '#27272a';
        ctx.beginPath();
        ctx.arc(mx + (c + 0.5) * stepX, my + (r + 0.5) * stepY, Math.min(stepX, stepY) * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = labelCol;
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} 8x8`, cx + 8, py + ph + 10);
    return true;
  }

  if (comp.kind === 'thermistor_ntc') {
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();

    // Blue NTC epoxy bead on leads
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + 8, cy + 4);
    ctx.lineTo(cx + 8, cy + 16);
    ctx.moveTo(cx + 16, cy + 4);
    ctx.lineTo(cx + 16, cy + 16);
    ctx.stroke();

    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(cx + 12, cy - 2, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0369a1';
    ctx.stroke();

    const tempC = Number(comp.props.tempC ?? 25);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${tempC}°C`, cx + 10, py + ph - 10);
    return true;
  }

  if (comp.kind === 'hall_sensor') {
    const magnet = !!comp.props.magnet;
    ctx.fillStyle = '#1e3a8a';
    ctx.strokeStyle = '#172554';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();

    // TO-92 Hall sensor package
    ctx.fillStyle = '#18181b';
    ctx.fillRect(cx + 2, cy - 12, 18, 16);
    // Indicator LED
    ctx.fillStyle = magnet ? '#22c55e' : '#14532d';
    ctx.beginPath();
    ctx.arc(cx + 10, cy + 14, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 8px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(magnet ? 'HALL ON' : 'HALL', cx + 10, py + 14);
    return true;
  }

  if (comp.kind === 'water_level') {
    const level = Math.max(0, Math.min(100, Number(comp.props.level ?? 35)));
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();

    // Parallel gold-plated sense stripes
    const sx = px + 26;
    const sw = pw - 36;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(sx + i * (sw / 8), py + 12, 3, ph - 24);
    }

    // Translucent water overlay based on level %
    const waterH = ((ph - 24) * level) / 100;
    if (waterH > 0) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.fillRect(sx - 2, py + ph - 12 - waterH, sw + 4, waterH);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${level}%`, cx + 8, py + 12);
    return true;
  }

  if (comp.kind === 'bmp280' || comp.kind === 'mpu6050' || comp.kind === 'ds1307_rtc' || comp.kind === 'sd_card' || comp.kind === 'hx711_loadcell') {
    const colors: Record<string, [string, string, string]> = {
      bmp280: ['#6d28d9', '#4c1d95', 'BMP280'],
      mpu6050: ['#1d4ed8', '#1e3a8a', 'MPU6050'],
      ds1307_rtc: ['#0369a1', '#0c4a6e', 'DS1307'],
      sd_card: ['#1d4ed8', '#1e3a8a', 'microSD'],
      hx711_loadcell: ['#15803d', '#14532d', 'HX711'],
    };
    const [fill, stroke, title] = colors[comp.kind];
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();

    if (comp.kind === 'bmp280') {
      // Silver MEMS pressure sensor can with vent hole
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(cx + 4, cy - 10, 18, 18);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx + 13, cy - 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (comp.kind === 'ds1307_rtc') {
      // Silver CR2032 coin-cell holder
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(cx + 10, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.stroke();
    } else if (comp.kind === 'sd_card') {
      // Silver card cage
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(cx - 4, py + 10, pw - 42, ph - 20);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(cx - 4, py + 10, pw - 42, ph - 20);
    } else {
      // QFN/SOIC IC chip
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx + 2, cy - 10, 20, 20);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx + 10, py + ph - 10);
    return true;
  }

  if (comp.kind === 'dht22') {
    // Classic white plastic slatted sensor housing
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();
    // Slatted ventilation grid
    ctx.fillStyle = '#cbd5e1';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillRect(px + 28 + c * 11, py + 16 + r * 11, 7, 6);
      }
    }
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DHT22', cx + 10, py + ph - 10);
    return true;
  }

  if (comp.kind === 'pir_sensor') {
    ctx.fillStyle = '#15803d';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1.4;
    ctx.fillRect(px + 8, py + 4, pw - 12, ph - 8);
    ctx.strokeRect(px + 8, py + 4, pw - 12, ph - 8);
    // White Fresnel geodesic dome
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(cx + 10, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx + 10, cy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HC-SR501', cx + 10, cy + 3);
    return true;
  }

  if (comp.kind === 'joystick' || comp.kind === 'rotary_encoder') {
    ctx.fillStyle = comp.kind === 'joystick' ? '#14532d' : '#1d4ed8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();
    // Knob / Thumbstick
    ctx.fillStyle = comp.kind === 'joystick' ? '#18181b' : '#cbd5e1';
    ctx.beginPath();
    ctx.arc(cx + 10, cy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.stroke();
    ctx.fillStyle = comp.kind === 'joystick' ? '#3f3f46' : '#64748b';
    ctx.beginPath();
    ctx.arc(cx + 10, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }

  if (comp.kind === 'ir_receiver' || comp.kind === 'flame_sensor' || comp.kind === 'soil_moisture' || comp.kind === 'usb_ttl') {
    const cfg: Record<string, [string, string]> = {
      ir_receiver: ['#18181b', 'IR RX'],
      flame_sensor: ['#b91c1c', 'FLAME'],
      soil_moisture: ['#1e293b', 'SOIL'],
      usb_ttl: ['#dc2626', 'FT232'],
    };
    const [fill, label] = cfg[comp.kind];
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 12, ph - 8, 4);
    ctx.fill();
    ctx.stroke();
    if (comp.kind === 'ir_receiver' || comp.kind === 'flame_sensor') {
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(cx + 10, cy, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (comp.kind === 'soil_moisture') {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(px + pw - 22, py + 12, 16, 10);
      ctx.fillRect(px + pw - 22, py + ph - 22, 16, 10);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(px + pw - 20, cy - 12, 16, 24);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx + 6, py + ph - 10);
    return true;
  }

  if (comp.kind === 'shift_reg_74hc595' || comp.kind === 'timer_555' || comp.kind === 'stepper_a4988') {
    const isA4988 = comp.kind === 'stepper_a4988';
    ctx.fillStyle = isA4988 ? '#dc2626' : '#18181b';
    ctx.strokeStyle = isA4988 ? '#991b1b' : '#52525b';
    ctx.lineWidth = 1.5;
    ctx.fillRect(px + 10, py + 6, pw - 20, ph - 12);
    ctx.strokeRect(px + 10, py + 6, pw - 20, ph - 12);
    if (isA4988) {
      // Aluminum heatsink
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(cx - 14, cy - 14, 28, 28);
    } else {
      // DIP notch
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(cx, py + 6, 6, 0, Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      comp.kind === 'shift_reg_74hc595' ? '74HC595' : comp.kind === 'timer_555' ? 'NE555' : 'A4988',
      cx,
      cy + 3
    );
    return true;
  }

  if (comp.kind === 'relay') {
    // Classic Sky-Blue SRD-05VDC-SL-C Relay Cube
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 16, ph - 8, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f0f9ff';
    ctx.font = 'bold 9px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('5V RELAY', cx, cy - 2);
    ctx.font = '8px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(comp.refDes, cx, cy + 12);
    return true;
  }

  if (comp.kind === 'stepper_motor') {
    // NEMA-style brushed metal stepper motor
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 16, py + 8, pw - 24, ph - 16, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx + 4, cy, Math.min(pw, ph) * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating shaft line when running
    const angle = sim.running ? (sim.simTimeMs * 0.008) % (Math.PI * 2) : 0;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(cx + 4, cy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy);
    ctx.lineTo(cx + 4 + Math.cos(angle) * 14, cy + Math.sin(angle) * 14);
    ctx.stroke();

    ctx.fillStyle = labelCol;
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} STEPPER`, cx + 4, py + ph + 10);
    return true;
  }

  if (comp.kind === 'breadboard' || comp.kind === 'breadboard_half' || comp.kind === 'breadboard_mini') {
    const isMini = comp.kind === 'breadboard_mini';
    const isHalf = comp.kind === 'breadboard_half';
    const cols = isMini ? 6 : isHalf ? 10 : 18;

    // Classic ABS Solderless Breadboard
    ctx.fillStyle = isMini ? '#eff6ff' : '#f8fafc';
    ctx.strokeStyle = isMini ? '#93c5fd' : '#cbd5e1';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px + 2, py + 2, pw - 4, ph - 4, 6);
    ctx.fill();
    ctx.stroke();

    // Recessed DIP IC center ravine
    ctx.fillStyle = isMini ? '#dbeafe' : '#e2e8f0';
    ctx.fillRect(px + 10, cy - 6, pw - 20, 12);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(px + 10, cy - 6, pw - 20, 12);

    if (!isMini) {
      // Top & Bottom Red (+) and Blue (-) power rail lines
      const topPlusY = py + 1 * gridPx - 8;
      const topMinusY = py + 2 * gridPx + 8;
      const botPlusY = py + 8 * gridPx - 8;
      const botMinusY = py + 9 * gridPx + 8;

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(px + 18, topPlusY);
      ctx.lineTo(px + pw - 18, topPlusY);
      ctx.moveTo(px + 18, botPlusY);
      ctx.lineTo(px + pw - 18, botPlusY);
      ctx.stroke();

      ctx.strokeStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(px + 18, topMinusY);
      ctx.lineTo(px + pw - 18, topMinusY);
      ctx.moveTo(px + 18, botMinusY);
      ctx.lineTo(px + pw - 18, botMinusY);
      ctx.stroke();

      ctx.font = 'bold 10px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#dc2626';
      ctx.fillText('+', px + 11, py + 1 * gridPx + 3);
      ctx.fillText('+', px + 11, py + 8 * gridPx + 3);
      ctx.fillStyle = '#2563eb';
      ctx.fillText('-', px + 11, py + 2 * gridPx + 3);
      ctx.fillText('-', px + 11, py + 9 * gridPx + 3);

      if (sim.running && comp.id) {
        const tpV = sim.pinVoltages?.[`${comp.id}:TP1`];
        if (tpV !== undefined && tpV > 0.5) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
          ctx.fillRect(px + 20, py + 1 * gridPx - 6, pw - 40, 12);
        }
        const bpV = sim.pinVoltages?.[`${comp.id}:BP1`];
        if (bpV !== undefined && bpV > 0.5) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
          ctx.fillRect(px + 20, py + 8 * gridPx - 6, pw - 40, 12);
        }
      }
    }

    // Live simulation highlight for terminal columns
    if (sim.running && comp.id) {
      for (let col = 1; col <= cols; col++) {
        const tv = sim.pinVoltages?.[`${comp.id}:T${col}A`];
        if (tv !== undefined && tv > 1.5) {
          ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
          ctx.fillRect(
            px + (isMini ? col : 1 + col) * gridPx - 6,
            py + (isMini ? 0.6 : 3.6) * gridPx,
            12,
            1.8 * gridPx
          );
        }
        const bv = sim.pinVoltages?.[`${comp.id}:B${col}A`];
        if (bv !== undefined && bv > 1.5) {
          ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
          ctx.fillRect(
            px + (isMini ? col : 1 + col) * gridPx - 6,
            py + (isMini ? 3.6 : 5.6) * gridPx,
            12,
            1.8 * gridPx
          );
        }
      }
    }

    if (!isMini) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 7.5px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      for (const col of cols === 10 ? [1, 5, 10] : [1, 5, 10, 15, 18]) {
        ctx.fillText(String(col), px + (1 + col) * gridPx, py + 3.35 * gridPx);
        ctx.fillText(String(col), px + (1 + col) * gridPx, py + 7.65 * gridPx);
      }
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${comp.refDes} ${isMini ? 'MINI 170' : isHalf ? 'HALF 400' : 'BREADBOARD 830'}`,
      cx,
      py - 6
    );
    return true;
  }

  const nowMs = Date.now();
  const strokeCol = isDark ? '#475569' : '#334155';
  const rr = (x: number, y: number, w: number, h: number, r = 4) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };

  // ── IR Transmitter LED / Module ───────────────────────────────────────────
  if (comp.kind === 'ir_transmitter') {
    const vcc = sim.pinVoltages?.[`${comp.id}:VCC`] ?? 0;
    const gnd = sim.pinVoltages?.[`${comp.id}:GND`] ?? 0;
    const sig = sim.pinVoltages?.[`${comp.id}:SIG`] ?? 0;
    const active = sim.running && vcc - gnd > 2.2 && sig > 1.5;

    ctx.fillStyle = '#0f172a';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.arc(px + 12, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(px + 12, cy, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = active ? '#6366f1' : '#1e1b4b';
    ctx.beginPath();
    ctx.arc(px + pw - 14, cy, 9, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(px + pw - 22, cy + 9);
    ctx.lineTo(px + pw - 22, cy - 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4338ca';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (active) {
      const pulse = (Math.sin(nowMs * 0.015) + 1) * 0.5;
      ctx.strokeStyle = `rgba(129, 140, 248, ${0.4 + pulse * 0.5})`;
      ctx.lineWidth = 1.6;
      for (let r = 13; r <= 23; r += 5) {
        ctx.beginPath();
        ctx.arc(px + pw - 12, cy, r, -0.65, 0.65);
        ctx.stroke();
      }
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 7.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('IR TX', cx - 6, cy + 3);
    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} IR-TX`, cx, py - 5);
    return true;
  }

  // ── IR Obstacle Avoidance Sensor (FC-51) ──────────────────────────────────
  if (comp.kind === 'ir_obstacle') {
    const vcc = sim.pinVoltages?.[`${comp.id}:VCC`] ?? 0;
    const gnd = sim.pinVoltages?.[`${comp.id}:GND`] ?? 0;
    const powered = sim.running && vcc - gnd > 2.5;
    const obstacle = Boolean(comp.props.obstacle);

    ctx.fillStyle = '#1d4ed8';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(px + pw - 10, cy - 11, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(px + pw - 10, cy + 11, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx - 8, cy - 8, 16, 16);
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = powered && obstacle ? '#22c55e' : '#14532d';
    ctx.beginPath();
    ctx.arc(px + 12, cy - 12, 3, 0, Math.PI * 2);
    ctx.fill();

    if (powered && obstacle) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px + pw + 6, cy, 8, -0.8, 0.8);
      ctx.stroke();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 7px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FC-51', cx, py + ph - 6);
    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} IR-OBS`, cx, py - 5);
    return true;
  }

  // ── TCRT5000 IR Line Tracking Sensor ──────────────────────────────────────
  if (comp.kind === 'tcrt5000') {
    const vcc = sim.pinVoltages?.[`${comp.id}:VCC`] ?? 0;
    const gnd = sim.pinVoltages?.[`${comp.id}:GND`] ?? 0;
    const powered = sim.running && vcc - gnd > 2.5;
    const lineDetected = Boolean(comp.props.lineDetected);

    ctx.fillStyle = '#1e3a8a';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#111827';
    rr(px + pw - 24, cy - 13, 18, 26, 3);
    ctx.fill();
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.arc(px + pw - 15, cy - 6, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#030712';
    ctx.beginPath();
    ctx.arc(px + pw - 15, cy + 6, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1f2937';
    ctx.fillRect(cx - 8, cy - 7, 12, 14);

    ctx.fillStyle = powered && lineDetected ? '#facc15' : '#422006';
    ctx.beginPath();
    ctx.arc(px + 12, cy + 12, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 7px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TCRT5000', cx - 4, py + 11);
    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} LINE`, cx, py - 5);
    return true;
  }

  // ── KY-008 650nm Laser Diode Module ───────────────────────────────────────
  if (comp.kind === 'laser_diode') {
    const vcc = sim.pinVoltages?.[`${comp.id}:VCC`] ?? 0;
    const gnd = sim.pinVoltages?.[`${comp.id}:GND`] ?? 0;
    const sig = sim.pinVoltages?.[`${comp.id}:S`] ?? vcc;
    const firing = sim.running && vcc - gnd > 2.5 && sig > 2.0;

    ctx.fillStyle = '#18181b';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const brassGrad = ctx.createLinearGradient(0, cy - 9, 0, cy + 9);
    brassGrad.addColorStop(0, '#fde047');
    brassGrad.addColorStop(0.5, '#ca8a04');
    brassGrad.addColorStop(1, '#854d0e');
    ctx.fillStyle = brassGrad;
    ctx.fillRect(cx - 2, cy - 9, pw / 2 + 4, 18);
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 2, cy - 9, pw / 2 + 4, 18);

    ctx.fillStyle = firing ? '#ff1e1e' : '#7f1d1d';
    ctx.beginPath();
    ctx.arc(px + pw + 2, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    if (firing) {
      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px + pw + 4, cy);
      ctx.lineTo(px + pw + 64, cy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + pw + 4, cy);
      ctx.lineTo(px + pw + 64, cy);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} LASER 650nm`, cx, py - 5);
    return true;
  }

  // ── BNO055 9-DOF IMU ──────────────────────────────────────────────────────
  if (comp.kind === 'imu_bno055') {
    ctx.fillStyle = '#0f766e';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#18181b';
    ctx.fillRect(cx - 10, cy - 10, 20, 20);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 6px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BNO', cx, cy - 1);
    ctx.fillText('055', cx, cy + 6);

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 14);
    ctx.lineTo(px + 22, py + 14);
    ctx.moveTo(px + 12, py + 14);
    ctx.lineTo(px + 12, py + 24);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 7px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('9-DOF IMU', cx, py + ph - 6);
    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} BNO055`, cx, py - 5);
    return true;
  }

  // ── NEO-6M GPS Receiver ───────────────────────────────────────────────────
  if (comp.kind === 'gps_neo6m') {
    const vcc = sim.pinVoltages?.[`${comp.id}:VCC`] ?? 0;
    const gnd = sim.pinVoltages?.[`${comp.id}:GND`] ?? 0;
    const powered = sim.running && vcc - gnd > 2.5;

    ctx.fillStyle = '#1e40af';
    rr(px, py, pw, ph, 5);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    rr(px + 10, py + 10, pw - 20, 26, 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 7.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('u-blox NEO-6M', cx, py + 26);

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx - 12, cy + 16, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.stroke();

    const blink = powered && Math.floor(nowMs / 500) % 2 === 0;
    ctx.fillStyle = blink ? '#22c55e' : '#14532d';
    ctx.beginPath();
    ctx.arc(cx + 18, cy + 16, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} GPS NEO-6M`, cx, py - 5);
    return true;
  }

  // ── 433MHz RF Transmitter & Receiver ──────────────────────────────────────
  if (comp.kind === 'rf_433_tx' || comp.kind === 'rf_433_rx') {
    const isTx = comp.kind === 'rf_433_tx';
    ctx.fillStyle = '#15803d';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx - 8, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.stroke();

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      ctx.arc(cx + 12 + i * 4, cy - 6, 3, 0, Math.PI * 2);
    }
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 7.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isTx ? '433MHz TX' : '433MHz RX', cx, py + ph - 6);
    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} RF-${isTx ? 'TX' : 'RX'}`, cx, py - 5);
    return true;
  }

  // ── Sound Microphone Module (KY-038) ──────────────────────────────────────
  if (comp.kind === 'sound_mic') {
    const vcc = sim.pinVoltages?.[`${comp.id}:VCC`] ?? 0;
    const gnd = sim.pinVoltages?.[`${comp.id}:GND`] ?? 0;
    const powered = sim.running && vcc - gnd > 2.5;
    const soundLevel = Number(comp.props.soundLevel ?? 35);

    ctx.fillStyle = '#b91c1c';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(px + pw - 14, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(px + pw - 14, cy, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(cx - 14, cy - 8, 16, 16);

    ctx.fillStyle = powered && soundLevel > 50 ? '#22c55e' : '#14532d';
    ctx.beginPath();
    ctx.arc(px + 12, cy - 12, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} MIC (${soundLevel}%)`, cx, py - 5);
    return true;
  }

  // ── Raindrop Detection Sensor ─────────────────────────────────────────────
  if (comp.kind === 'rain_sensor') {
    const rainLevel = Number(comp.props.rainLevel ?? 20);

    ctx.fillStyle = '#0f172a';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    for (let x = px + 14; x < px + pw - 14; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, py + 8);
      ctx.lineTo(x, py + ph - 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 4, py + 14);
      ctx.lineTo(x + 4, py + ph - 8);
      ctx.stroke();
    }

    if (rainLevel > 10) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.beginPath();
      ctx.arc(cx - 10, cy - 4, 6, 0, Math.PI * 2);
      ctx.arc(cx + 12, cy + 5, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} RAIN (${rainLevel}%)`, cx, py - 5);
    return true;
  }

  // ── Flex / Bend Sensor ────────────────────────────────────────────────────
  if (comp.kind === 'flex_sensor') {
    const angle = Number(comp.props.flexAngle ?? 0);

    ctx.fillStyle = '#334155';
    rr(px, py, pw, ph, 6);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    for (let x = px + 16; x < px + pw - 16; x += 9) {
      ctx.fillRect(x, py + 4, 5, ph - 8);
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} FLEX (${angle}°)`, cx, py - 5);
    return true;
  }

  // ── TCS3200 Color Sensor ──────────────────────────────────────────────────
  if (comp.kind === 'color_tcs3200') {
    const vcc = sim.pinVoltages?.[`${comp.id}:VCC`] ?? 0;
    const gnd = sim.pinVoltages?.[`${comp.id}:GND`] ?? 0;
    const powered = sim.running && vcc - gnd > 2.5;

    ctx.fillStyle = '#1e3a8a';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx - 10, cy - 10, 20, 20);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx - 5, cy - 5, 10, 10);

    const corners = [
      [px + 12, py + 12],
      [px + pw - 12, py + 12],
      [px + 12, py + ph - 12],
      [px + pw - 12, py + ph - 12],
    ];
    for (const [lx, ly] of corners) {
      ctx.fillStyle = powered ? '#fef9c3' : '#94a3b8';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} TCS3200`, cx, py - 5);
    return true;
  }

  // ── 5V/12V Linear Push-Pull Solenoid ──────────────────────────────────────
  if (comp.kind === 'solenoid') {
    const vp = sim.pinVoltages?.[`${comp.id}:+`] ?? 0;
    const vn = sim.pinVoltages?.[`${comp.id}:-`] ?? 0;
    const engaged = sim.running && Math.abs(vp - vn) > 3.0;
    const plungerOffset = engaged ? 10 : 0;

    ctx.fillStyle = '#64748b';
    rr(px + 8, py + 4, pw - 26, ph - 8, 3);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#b45309';
    ctx.fillRect(px + 16, py + 9, pw - 42, ph - 18);

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(px + pw - 18 + plungerOffset, cy - 5, 18, 10);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(px + pw - 18 + plungerOffset, cy - 5, 18, 10);

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} SOLENOID${engaged ? ' [PULL]' : ''}`, cx, py - 5);
    return true;
  }

  // ── Coin Vibration Motor ──────────────────────────────────────────────────
  if (comp.kind === 'vibration_motor') {
    const vp = sim.pinVoltages?.[`${comp.id}:+`] ?? 0;
    const vn = sim.pinVoltages?.[`${comp.id}:-`] ?? 0;
    const buzzing = sim.running && Math.abs(vp - vn) > 2.0;
    const jitterX = buzzing ? Math.sin(nowMs * 0.08) * 1.8 : 0;
    const jitterY = buzzing ? Math.cos(nowMs * 0.09) * 1.8 : 0;

    ctx.save();
    ctx.translate(jitterX, jitterY);
    const coinGrad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 18);
    coinGrad.addColorStop(0, '#f8fafc');
    coinGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = coinGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} VIB-MOTOR`, cx, py - 5);
    return true;
  }

  // ── DC Cooling Fan ────────────────────────────────────────────────────────
  if (comp.kind === 'fan_dc') {
    const vp = sim.pinVoltages?.[`${comp.id}:+`] ?? 0;
    const vn = sim.pinVoltages?.[`${comp.id}:-`] ?? 0;
    const spinning = sim.running && Math.abs(vp - vn) > 2.5;
    const spinAngle = spinning ? (nowMs * 0.02) % (Math.PI * 2) : 0;

    ctx.fillStyle = '#1e293b';
    rr(px, py, pw, ph, 6);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spinAngle);
    ctx.fillStyle = '#64748b';
    for (let i = 0; i < 5; i++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(11, 0, 9, 4, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} DC FAN`, cx, py - 5);
    return true;
  }

  // ── TEC1-12706 Peltier Thermoelectric Cooler ──────────────────────────────
  if (comp.kind === 'peltier') {
    const vp = sim.pinVoltages?.[`${comp.id}:+`] ?? 0;
    const vn = sim.pinVoltages?.[`${comp.id}:-`] ?? 0;
    const active = sim.running && Math.abs(vp - vn) > 2.5;

    ctx.fillStyle = active ? '#bae6fd' : '#f1f5f9';
    rr(px, py, pw, ph, 3);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 8px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TEC1-12706', cx, cy - 2);
    ctx.fillStyle = active ? '#0284c7' : '#64748b';
    ctx.font = '7px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(active ? 'COOLING' : 'PELTIER', cx, cy + 9);

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} PELTIER`, cx, py - 5);
    return true;
  }

  // ── Mini 5V Water Pump ────────────────────────────────────────────────────
  if (comp.kind === 'pump_water') {
    const vp = sim.pinVoltages?.[`${comp.id}:+`] ?? 0;
    const vn = sim.pinVoltages?.[`${comp.id}:-`] ?? 0;
    const pumping = sim.running && Math.abs(vp - vn) > 2.5;

    ctx.fillStyle = '#f8fafc';
    rr(px, py + 4, pw - 14, ph - 8, 12);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(px + pw - 16, cy - 6, 16, 12);
    ctx.strokeRect(px + pw - 16, cy - 6, 16, 12);

    if (pumping) {
      const flow = (nowMs * 0.04) % 16;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(px + pw + 6 + flow, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 7.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('H2O PUMP', cx - 6, cy + 3);
    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} PUMP`, cx, py - 5);
    return true;
  }

  // ── IRF520 MOSFET Driver Module ───────────────────────────────────────────
  if (comp.kind === 'mosfet_module') {
    const sig = sim.pinVoltages?.[`${comp.id}:SIG`] ?? 0;
    const active = sim.running && sig > 2.2;

    ctx.fillStyle = '#0f172a';
    rr(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 10, cy - 12, 20, 16);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 10, cy - 18, 20, 6);

    ctx.fillStyle = '#16a34a';
    ctx.fillRect(px + pw - 20, py + 8, 16, ph - 16);

    ctx.fillStyle = active ? '#ef4444' : '#450a0a';
    ctx.beginPath();
    ctx.arc(px + 14, cy + 12, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${comp.refDes} IRF520`, cx, py - 5);
    return true;
  }

  // ── L298N Dual H-Bridge Motor Driver ──────────────────────────────────────
  if (comp.kind === 'l298n_driver') {
    ctx.fillStyle = '#991b1b';
    rr(px, py, pw, ph, 5);
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#18181b';
    ctx.fillRect(cx - 20, py + 10, 40, 26);
    ctx.strokeStyle = '#52525b';
    for (let x = cx - 15; x <= cx + 15; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, py + 10);
      ctx.lineTo(x, py + 36);
      ctx.stroke();
    }

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(px + 4, cy - 12, 14, 24);
    ctx.fillRect(px + pw - 18, cy - 12, 14, 24);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 8px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('L298N', cx, py + ph - 8);
    ctx.fillStyle = labelCol;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${comp.refDes} L298N`, cx, py - 5);
    return true;
  }

  return false;
}
