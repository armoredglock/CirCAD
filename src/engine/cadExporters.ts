import { COMPONENT_LIBRARY } from '../library/components';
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
    `* CirCAD SPICE Netlist Export — ${project.name}`,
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
      lines.push(`D_${c.refDes} ${n('A')} ${n('K')} D_CIRCAD`);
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
  lines.push('.model D_CIRCAD D(Is=1e-14 N=1.8 Rs=5)');
  lines.push('.tran 1m 50m');
  lines.push('.end');
  return lines.join('\n');
}

export function exportKicadSchematic(project: CircuitProject): string {
  const esc = (s: string) => s.replace(/"/g, '\\"');
  const lines: string[] = [
    `(kicad_sch (version 20231120) (generator "CirCAD")`,
    `  (paper "A4")`,
    `  (title_block`,
    `    (title "${esc(project.name)}")`,
    `    (date "${new Date().toISOString().slice(0, 10)}")`,
    `    (comment 1 "Exported from CirCAD")`,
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
      `  (symbol (lib_id "CirCAD:${esc(c.kind)}") (at ${xMm} ${yMm} ${c.rotation}) (unit 1)`,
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
