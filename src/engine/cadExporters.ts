import { COMPONENT_LIBRARY, getPinWorldGridPos, getRotatedSize } from '../library/components';
import type { CircuitProject, Net } from '../types/eda';

function spiceNode(
  netName: string | undefined,
  fallbackCounter: { n: number }
): string {
  if (!netName) return `NC_${fallbackCounter.n++}`;
  const up = netName.toUpperCase();
  if (up === 'GND' || up.includes('GND')) return '0';
  return netName.replace(/[^a-zA-Z0-9_]/g, '_');
}

export function exportSpiceNetlist(project: CircuitProject, nets: Net[]): string {
  const pinToNet = new Map<string, string>();
  for (const net of nets) {
    for (const np of net.pins) {
      pinToNet.set(`${np.componentId}:${np.pinId}`, net.name);
    }
  }

  const lines: string[] = [
    `* VolCAD SPICE Netlist Export — ${project.name}`,
    `* Generated ${new Date().toISOString()}`,
    '',
  ];
  const nc = { n: 1 };

  for (const c of project.components) {
    const n = (pinId: string) => spiceNode(pinToNet.get(`${c.id}:${pinId}`), nc);
    if (c.kind === 'resistor') {
      const r = Number(c.props.resistanceOhms ?? 220);
      lines.push(`R_${c.refDes} ${n('1')} ${n('2')} ${r}`);
    } else if (c.kind === 'capacitor') {
      const uf = Number(c.props.capacitanceUf ?? 100);
      lines.push(`C_${c.refDes} ${n('1')} ${n('2')} ${uf}u`);
    } else if (c.kind === 'inductor') {
      const mh = Number(c.props.inductanceMh ?? 10);
      lines.push(`L_${c.refDes} ${n('1')} ${n('2')} ${mh}m`);
    } else if (c.kind === 'led' || c.kind === 'diode' || c.kind === 'zener_diode') {
      lines.push(`D_${c.refDes} ${n('A')} ${n('K')} D_VOLCAD`);
    } else if (c.kind === 'vcc') {
      const v = Number(c.props.voltage ?? 5);
      lines.push(`V_${c.refDes} ${n('VCC')} 0 DC ${v}`);
    } else if (c.kind === 'battery_9v') {
      lines.push(`V_${c.refDes} ${n('+')} ${n('-')} DC 9`);
    } else if (c.kind === 'clock_gen') {
      const f = Number(c.props.freqHz ?? 2);
      const amp = Number(c.props.amplitudeV ?? 5);
      const period = (1 / Math.max(0.1, f)).toFixed(4);
      const half = (0.5 / Math.max(0.1, f)).toFixed(4);
      lines.push(`V_${c.refDes} ${n('OUT')} ${n('GND')} PULSE(0 ${amp} 0 1n 1n ${half} ${period})`);
    } else {
      const def = COMPONENT_LIBRARY[c.kind];
      const pinNodes = (def?.pins ?? []).map((p) => n(p.id)).join(' ');
      lines.push(`X_${c.refDes} ${pinNodes} ${c.kind.toUpperCase()}`);
    }
  }

  lines.push('');
  lines.push('.model D_VOLCAD D(Is=1e-14 N=1.8 Rs=5)');
  lines.push('.tran 1m 50m');
  lines.push('.end');
  return lines.join('\n');
}

export function exportKicadSchematic(project: CircuitProject): string {
  const esc = (s: string) => s.replace(/"/g, '\\"');
  const lines: string[] = [
    `(kicad_sch (version 20231120) (generator "VolCAD")`,
    `  (paper "A4")`,
    `  (title_block`,
    `    (title "${esc(project.name)}")`,
    `    (date "${new Date().toISOString().slice(0, 10)}")`,
    `    (comment 1 "Exported from VolCAD")`,
    `  )`,
  ];

  for (const c of project.components) {
    const def = COMPONENT_LIBRARY[c.kind];
    const xMm = (c.x * 2.54).toFixed(2);
    const yMm = (c.y * 2.54).toFixed(2);
    const val =
      c.kind === 'resistor'
        ? `${c.props.resistanceOhms ?? 220}Ohm`
        : c.kind === 'capacitor'
        ? `${c.props.capacitanceUf ?? 100}uF`
        : def?.name ?? c.kind;
    lines.push(
      `  (symbol (lib_id "VolCAD:${esc(c.kind)}") (at ${xMm} ${yMm} ${c.rotation}) (unit 1)`,
      `    (property "Reference" "${esc(c.refDes)}" (at ${xMm} ${yMm} 0))`,
      `    (property "Value" "${esc(String(val))}" (at ${xMm} ${(Number(yMm) + 2.54).toFixed(2)} 0))`,
      `  )`
    );
  }

  for (const w of project.wires) {
    for (let i = 0; i < w.points.length - 1; i++) {
      const a = w.points[i];
      const b = w.points[i + 1];
      lines.push(
        `  (wire (pts (xy ${(a.x * 2.54).toFixed(2)} ${(a.y * 2.54).toFixed(2)}) (xy ${(b.x * 2.54).toFixed(2)} ${(b.y * 2.54).toFixed(2)})))`
      );
    }
  }

  lines.push(`)`);
  return lines.join('\n');
}

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportSchematicSvg(
  project: CircuitProject,
  nets: Net[],
  theme: 'dark' | 'light' = 'light'
): string {
  const GRID = 20;
  const PAD = 60;
  const TITLE_H = 44;
  const isDark = theme === 'dark';

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const c of project.components) {
    const def = COMPONENT_LIBRARY[c.kind];
    if (!def) continue;
    const sz = getRotatedSize(def.width, def.height, c.rotation);
    minX = Math.min(minX, c.x * GRID);
    minY = Math.min(minY, c.y * GRID);
    maxX = Math.max(maxX, (c.x + sz.width) * GRID);
    maxY = Math.max(maxY, (c.y + sz.height) * GRID);
  }
  for (const w of project.wires) {
    for (const pt of w.points) {
      minX = Math.min(minX, pt.x * GRID);
      minY = Math.min(minY, pt.y * GRID);
      maxX = Math.max(maxX, pt.x * GRID);
      maxY = Math.max(maxY, pt.y * GRID);
    }
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 640;
    maxY = 400;
  }

  const contentW = Math.max(480, maxX - minX);
  const contentH = Math.max(300, maxY - minY);
  const width = Math.ceil(contentW + PAD * 2);
  const height = Math.ceil(contentH + PAD * 2 + TITLE_H);
  const ox = PAD - minX;
  const oy = PAD - minY;

  const bg = isDark ? '#11141a' : '#ffffff';
  const gridCol = isDark ? '#1e232d' : '#eef2f6';
  const borderCol = isDark ? '#2d3544' : '#cbd5e1';
  const textCol = isDark ? '#e2e8f0' : '#0f172a';
  const dimCol = isDark ? '#94a3b8' : '#475569';
  const defaultWire = isDark ? '#38bdf8' : '#0284c7';

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <rect x="0" y="0" width="${width}" height="${height}" fill="${bg}" />`,
    `  <defs>`,
    `    <pattern id="volcad-grid" width="${GRID}" height="${GRID}" patternUnits="userSpaceOnUse">`,
    `      <path d="M ${GRID} 0 L 0 0 0 ${GRID}" fill="none" stroke="${gridCol}" stroke-width="1" />`,
    `    </pattern>`,
    `  </defs>`,
    `  <rect x="8" y="8" width="${width - 16}" height="${height - 16}" fill="url(#volcad-grid)" stroke="${borderCol}" stroke-width="1.5" />`,
    `  <g transform="translate(${ox.toFixed(1)}, ${oy.toFixed(1)})">`,
  ];

  const isBB = (kind: string) =>
    kind === 'breadboard' || kind === 'breadboard_half' || kind === 'breadboard_mini';

  const drawComp = (c: CircuitProject['components'][number]) => {
    const def = COMPONENT_LIBRARY[c.kind];
    if (!def) return;
    const sz = getRotatedSize(def.width, def.height, c.rotation);
    const x = c.x * GRID;
    const y = c.y * GRID;
    const w = sz.width * GRID;
    const h = sz.height * GRID;

    let fill = isDark ? '#1b2230' : '#f8fafc';
    let stroke = isDark ? '#475569' : '#64748b';
    if (isBB(c.kind)) {
      fill = isDark ? '#e2e8f0' : '#f1f5f9';
      stroke = '#94a3b8';
    } else if (def.category === 'MCU') {
      fill = c.kind.startsWith('esp')
        ? '#1f2937'
        : c.kind.startsWith('rpi')
        ? '#14532d'
        : '#0f4c5c';
      stroke = '#38bdf8';
    } else if (c.kind === 'resistor') {
      fill = '#d6b685';
      stroke = '#92400e';
    } else if (c.kind === 'led') {
      const ledColor = String(c.props.color ?? 'red');
      fill = ledColor === 'green' ? '#16a34a' : ledColor === 'blue' ? '#2563eb' : ledColor === 'yellow' ? '#eab308' : '#dc2626';
      stroke = '#f8fafc';
    }

    if (c.kind === 'led') {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) * 0.34;
      out.push(`    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.5" />`);
    } else {
      out.push(
        `    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1.5" />`
      );
    }

    const refFill = isBB(c.kind) ? '#1e293b' : textCol;
    out.push(
      `    <text x="${x + w / 2}" y="${y - 5}" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="${textCol}">${xmlEscape(c.refDes)}</text>`
    );

    const subtitle =
      c.kind === 'resistor'
        ? `${c.props.resistanceOhms ?? 220}Ω`
        : c.kind === 'capacitor'
        ? `${c.props.capacitanceUf ?? 100}µF`
        : def.category === 'MCU'
        ? def.name
        : '';
    if (subtitle) {
      out.push(
        `    <text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="Consolas, monospace" font-size="10" fill="${isBB(c.kind) || c.kind === 'resistor' ? '#1e293b' : '#cbd5e1'}">${xmlEscape(subtitle)}</text>`
      );
    }

    for (const p of def.pins) {
      const pos = getPinWorldGridPos(c, p.id);
      if (!pos) continue;
      const px = pos.x * GRID;
      const py = pos.y * GRID;
      out.push(`    <circle cx="${px}" cy="${py}" r="3.5" fill="#eab308" stroke="#1e293b" stroke-width="1" />`);
      if (def.category === 'MCU') {
        out.push(
          `    <text x="${px}" y="${py - 6}" text-anchor="middle" font-family="Consolas, monospace" font-size="8" fill="${refFill}">${xmlEscape(p.name)}</text>`
        );
      }
    }
  };

  for (const c of project.components) {
    if (isBB(c.kind)) drawComp(c);
  }
  for (const c of project.components) {
    if (!isBB(c.kind)) drawComp(c);
  }

  for (const w of project.wires) {
    if (w.points.length < 2) continue;
    const ptsAttr = w.points.map((p) => `${p.x * GRID},${p.y * GRID}`).join(' ');
    const stroke = w.color || defaultWire;
    out.push(
      `    <polyline points="${ptsAttr}" fill="none" stroke="${xmlEscape(stroke)}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />`
    );
    const first = w.points[0];
    const last = w.points[w.points.length - 1];
    out.push(`    <circle cx="${first.x * GRID}" cy="${first.y * GRID}" r="2.8" fill="${xmlEscape(stroke)}" />`);
    out.push(`    <circle cx="${last.x * GRID}" cy="${last.y * GRID}" r="2.8" fill="${xmlEscape(stroke)}" />`);
  }

  out.push(`  </g>`);

  // IEEE-style footer title block
  const tbY = height - TITLE_H - 8;
  out.push(
    `  <rect x="8" y="${tbY}" width="${width - 16}" height="${TITLE_H}" fill="${isDark ? '#161b22' : '#f8fafc'}" stroke="${borderCol}" stroke-width="1.2" />`,
    `  <text x="20" y="${tbY + 20}" font-family="Segoe UI, sans-serif" font-size="13" font-weight="700" fill="${textCol}">${xmlEscape(project.name)}</text>`,
    `  <text x="20" y="${tbY + 35}" font-family="Consolas, monospace" font-size="10" fill="${dimCol}">VolCAD Vector Schematic · ${project.components.length} Components · ${nets.length} Nets</text>`,
    `  <text x="${width - 20}" y="${tbY + 27}" text-anchor="end" font-family="Consolas, monospace" font-size="10" fill="${dimCol}">${new Date().toISOString().slice(0, 10)}</text>`,
    `</svg>`
  );

  return out.join('\n');
}
