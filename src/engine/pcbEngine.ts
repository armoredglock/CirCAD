import { COMPONENT_LIBRARY, getRotatedSize, rotateMmOffset } from '../library/components';
import type {
  BoardOutline,
  DrcViolation,
  Net,
  PcbFootprint,
  PcbLayer,
  PcbTrace,
  Point,
  RatsnestLine,
  SchematicComponent,
} from '../types/eda';

export interface WorldPad {
  componentId: string;
  refDes: string;
  pinId: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  drillMm: number;
  shape: 'circle' | 'rect' | 'roundrect';
}

export function getFootprintPadsWorld(fp: PcbFootprint): WorldPad[] {
  const def = COMPONENT_LIBRARY[fp.kind];
  return def.footprint.pads.map((pad) => {
    const offset = rotateMmOffset(pad.xMm, pad.yMm, fp.rotation);
    return {
      componentId: fp.componentId,
      refDes: fp.refDes,
      pinId: pad.pinId,
      xMm: Number((fp.xMm + offset.x).toFixed(3)),
      yMm: Number((fp.yMm + offset.y).toFixed(3)),
      widthMm: pad.widthMm,
      heightMm: pad.heightMm,
      drillMm: pad.drillMm,
      shape: pad.shape,
    };
  });
}

export function syncFootprintsFromSchematic(
  components: SchematicComponent[],
  existing: PcbFootprint[],
  board: BoardOutline
): PcbFootprint[] {
  const existingMap = new Map(existing.map((f) => [f.componentId, f]));
  const result: PcbFootprint[] = [];

  const physical = components
    .filter((c) => c.kind !== 'vcc' && c.kind !== 'gnd')
    .sort((a, b) => a.x - b.x || a.y - b.y);
  let minSchX = Infinity;
  let maxSchX = -Infinity;
  let minSchY = Infinity;
  let maxSchY = -Infinity;
  for (const c of physical) {
    const def = COMPONENT_LIBRARY[c.kind];
    minSchX = Math.min(minSchX, c.x);
    maxSchX = Math.max(maxSchX, c.x + def.width);
    minSchY = Math.min(minSchY, c.y);
    maxSchY = Math.max(maxSchY, c.y + def.height);
  }
  const spanX = Math.max(12, maxSchX - minSchX);
  const spanY = Math.max(10, maxSchY - minSchY);

  const overlapsAny = (cx: number, cy: number, w: number, h: number): boolean => {
    const pad = 10;
    for (const other of result) {
      const oDef = COMPONENT_LIBRARY[other.kind];
      const ow = oDef.footprint.widthMm;
      const oh = oDef.footprint.heightMm;
      if (
        Math.abs(cx - other.xMm) < (w + ow) / 2 + pad &&
        Math.abs(cy - other.yMm) < (h + oh) / 2 + pad
      ) {
        return true;
      }
    }
    return false;
  };

  for (const comp of physical) {
    const prev = existingMap.get(comp.id);
    if (prev) {
      result.push({ ...prev, refDes: comp.refDes, kind: comp.kind });
    } else {
      const def = COMPONENT_LIBRARY[comp.kind];
      const fpW = def.footprint.widthMm;
      const fpH = def.footprint.heightMm;
      const marginX = Math.max(12, fpW / 2 + 8);
      const marginY = Math.max(12, fpH / 2 + 8);
      const effW = Math.max(board.widthMm, 280);
      const effH = Math.max(board.heightMm, 180);
      const usableW = Math.max(20, effW - marginX * 2);
      const usableH = Math.max(20, effH - marginY * 2);

      const schCx = comp.x + def.width / 2;
      const schCy = comp.y + def.height / 2;
      const normX = Number.isFinite(minSchX) ? (schCx - minSchX) / spanX : 0.5;
      const normY = Number.isFinite(minSchY) ? (schCy - minSchY) / spanY : 0.5;

      let xMm = Math.max(marginX, marginX + normX * usableW);
      let yMm = Math.max(marginY, marginY + normY * usableH);
      const desiredX = xMm;

      // Resolve any bounding-box overlap without ever wrapping left of desiredX
      let tries = 0;
      while (overlapsAny(xMm, yMm, fpW, fpH) && tries < 120) {
        yMm += 18;
        if (yMm > effH - marginY) {
          yMm = marginY;
          xMm = Math.max(desiredX, xMm + 20);
        }
        tries++;
      }

      result.push({
        componentId: comp.id,
        refDes: comp.refDes,
        kind: comp.kind,
        xMm: Number(xMm.toFixed(2)),
        yMm: Number(yMm.toFixed(2)),
        rotation: comp.rotation,
      });
    }
  }

  return result;
}

export function fitBoardToFootprints(
  board: BoardOutline,
  footprints: PcbFootprint[]
): BoardOutline {
  let reqW = Math.max(board.widthMm, 280);
  let reqH = Math.max(board.heightMm, 180);
  for (const fp of footprints) {
    const def = COMPONENT_LIBRARY[fp.kind];
    const sz = getRotatedSize(def.footprint.widthMm, def.footprint.heightMm, fp.rotation);
    reqW = Math.max(reqW, Math.ceil(fp.xMm + sz.width / 2 + 14));
    reqH = Math.max(reqH, Math.ceil(fp.yMm + sz.height / 2 + 14));
  }
  return { widthMm: reqW, heightMm: reqH };
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function arePadsConnectedByTrace(
  a: Point,
  b: Point,
  netTraces: PcbTrace[]
): boolean {
  if (netTraces.length === 0) return false;
  const tol = 0.8;
  // Simple connectivity: check if there's a trace chain connecting near a and near b
  const adj = new Map<number, number[]>();
  const pts: Point[] = [];
  for (const t of netTraces) {
    const startIdx = pts.length;
    for (let i = 0; i < t.points.length; i++) {
      pts.push(t.points[i]);
      if (i > 0) {
        const u = startIdx + i - 1;
        const v = startIdx + i;
        adj.set(u, [...(adj.get(u) ?? []), v]);
        adj.set(v, [...(adj.get(v) ?? []), u]);
      }
    }
  }
  // Merge trace vertices within tolerance
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (dist(pts[i], pts[j]) <= tol) {
        adj.set(i, [...(adj.get(i) ?? []), j]);
        adj.set(j, [...(adj.get(j) ?? []), i]);
      }
    }
  }

  const startNodes: number[] = [];
  const endNodes = new Set<number>();
  pts.forEach((p, idx) => {
    if (dist(p, a) <= tol) startNodes.push(idx);
    if (dist(p, b) <= tol) endNodes.add(idx);
  });

  if (startNodes.length === 0 || endNodes.size === 0) return false;
  const visited = new Set<number>(startNodes);
  const queue = [...startNodes];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (endNodes.has(curr)) return true;
    for (const nxt of adj.get(curr) ?? []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  return false;
}

export function computeRatsnest(
  footprints: PcbFootprint[],
  nets: Net[],
  traces: PcbTrace[]
): RatsnestLine[] {
  const padMap = new Map<string, WorldPad>();
  for (const fp of footprints) {
    for (const pad of getFootprintPadsWorld(fp)) {
      padMap.set(`${pad.componentId}:${pad.pinId}`, pad);
    }
  }

  const lines: RatsnestLine[] = [];

  for (const net of nets) {
    const netPads = net.pins
      .map((p) => padMap.get(`${p.componentId}:${p.pinId}`))
      .filter((p): p is WorldPad => Boolean(p));

    if (netPads.length < 2) continue;

    const netTraces = traces.filter((t) => t.netName === net.name);

    // Prim's MST over netPads, omitting edges already routed
    const inTree = new Set<number>([0]);
    while (inTree.size < netPads.length) {
      let bestU = -1;
      let bestV = -1;
      let bestD = Infinity;

      for (const u of inTree) {
        for (let v = 0; v < netPads.length; v++) {
          if (inTree.has(v)) continue;
          const d = dist(
            { x: netPads[u].xMm, y: netPads[u].yMm },
            { x: netPads[v].xMm, y: netPads[v].yMm }
          );
          if (d < bestD) {
            bestD = d;
            bestU = u;
            bestV = v;
          }
        }
      }

      if (bestU === -1 || bestV === -1) break;
      inTree.add(bestV);

      const from = { x: netPads[bestU].xMm, y: netPads[bestU].yMm };
      const to = { x: netPads[bestV].xMm, y: netPads[bestV].yMm };
      if (!arePadsConnectedByTrace(from, to, netTraces)) {
        lines.push({ netName: net.name, from, to });
      }
    }
  }

  return lines;
}

export function runDrc(
  board: BoardOutline,
  footprints: PcbFootprint[],
  traces: PcbTrace[],
  ratsnest: RatsnestLine[]
): DrcViolation[] {
  const violations: DrcViolation[] = [];
  let idx = 1;

  // 1. Check pads inside board outline
  for (const fp of footprints) {
    for (const pad of getFootprintPadsWorld(fp)) {
      if (
        pad.xMm < 1 ||
        pad.yMm < 1 ||
        pad.xMm > board.widthMm - 1 ||
        pad.yMm > board.heightMm - 1
      ) {
        violations.push({
          id: `drc-${idx++}`,
          severity: 'error',
          code: 'EDGE_CLEARANCE',
          message: `Pad ${fp.refDes}.${pad.pinId} is outside or too close to board edge (< 1.0mm).`,
          xMm: pad.xMm,
          yMm: pad.yMm,
        });
      }
    }
  }

  // 2. Trace width check
  for (const tr of traces) {
    if (tr.widthMm < 0.2) {
      violations.push({
        id: `drc-${idx++}`,
        severity: 'error',
        code: 'MIN_TRACE_WIDTH',
        message: `Trace on ${tr.netName} (${tr.layer}) is ${tr.widthMm}mm (< 0.20mm min).`,
        xMm: tr.points[0]?.x,
        yMm: tr.points[0]?.y,
      });
    }
  }

  // 3. Unrouted nets
  if (ratsnest.length > 0) {
    const unroutedNets = Array.from(new Set(ratsnest.map((r) => r.netName)));
    violations.push({
      id: `drc-${idx++}`,
      severity: 'warning',
      code: 'UNROUTED_NETS',
      message: `${ratsnest.length} unrouted connection(s) across net(s): ${unroutedNets.join(', ')}.`,
      xMm: ratsnest[0].from.x,
      yMm: ratsnest[0].from.y,
    });
  }

  return violations;
}

function toGerberCoord(mm: number): string {
  // Format 4.6 (mm * 1_000_000)
  return Math.round(mm * 1_000_000).toString();
}

export interface GerberBundle {
  'F.Cu.gbr': string;
  'B.Cu.gbr': string;
  'F.SilkS.gbr': string;
  'Edge.Cuts.gbr': string;
  'drill.drl': string;
}

export function exportGerberBundle(
  board: BoardOutline,
  footprints: PcbFootprint[],
  traces: PcbTrace[]
): GerberBundle {
  const header = (layerName: string) =>
    [
      `G04 CircuitForge Gerber Export - ${layerName}*`,
      '%FSLAX46Y46*%',
      '%MOMM*%',
      '%ADD10C,0.250000*%', // 0.25mm trace aperture
      '%ADD11C,0.400000*%', // 0.40mm trace aperture
      '%ADD12C,1.700000*%', // 1.70mm round pad
      '%ADD13R,1.700000X1.700000*%', // 1.70mm rect pad
      '%ADD14C,0.150000*%', // 0.15mm silk/edge
    ].join('\n');

  const buildCopperLayer = (layer: PcbLayer) => {
    const lines = [header(layer)];
    // Pads (through-hole pads appear on both F.Cu and B.Cu)
    for (const fp of footprints) {
      for (const pad of getFootprintPadsWorld(fp)) {
        lines.push(pad.shape === 'rect' ? 'D13*' : 'D12*');
        lines.push(`X${toGerberCoord(pad.xMm)}Y${toGerberCoord(pad.yMm)}D03*`);
      }
    }
    // Traces on this layer
    for (const tr of traces.filter((t) => t.layer === layer)) {
      lines.push(tr.widthMm >= 0.35 ? 'D11*' : 'D10*');
      tr.points.forEach((pt, i) => {
        lines.push(
          `X${toGerberCoord(pt.x)}Y${toGerberCoord(pt.y)}D0${i === 0 ? 2 : 1}*`
        );
      });
    }
    lines.push('M02*');
    return lines.join('\n');
  };

  // Edge.Cuts
  const edgeLines = [
    header('Edge.Cuts'),
    'D14*',
    `X0Y0D02*`,
    `X${toGerberCoord(board.widthMm)}Y0D01*`,
    `X${toGerberCoord(board.widthMm)}Y${toGerberCoord(board.heightMm)}D01*`,
    `X0Y${toGerberCoord(board.heightMm)}D01*`,
    `X0Y0D01*`,
    'M02*',
  ];

  // F.SilkS (component courtyards)
  const silkLines = [header('F.SilkS'), 'D14*'];
  for (const fp of footprints) {
    const def = COMPONENT_LIBRARY[fp.kind];
    const hw = def.footprint.widthMm / 2;
    const hh = def.footprint.heightMm / 2;
    const x1 = fp.xMm - hw;
    const y1 = fp.yMm - hh;
    const x2 = fp.xMm + hw;
    const y2 = fp.yMm + hh;
    silkLines.push(`X${toGerberCoord(x1)}Y${toGerberCoord(y1)}D02*`);
    silkLines.push(`X${toGerberCoord(x2)}Y${toGerberCoord(y1)}D01*`);
    silkLines.push(`X${toGerberCoord(x2)}Y${toGerberCoord(y2)}D01*`);
    silkLines.push(`X${toGerberCoord(x1)}Y${toGerberCoord(y2)}D01*`);
    silkLines.push(`X${toGerberCoord(x1)}Y${toGerberCoord(y1)}D01*`);
  }
  silkLines.push('M02*');

  // Excellon Drill
  const drillLines = ['M48', 'METRIC,TZ', 'T1C0.800', 'T2C1.000', '%'];
  const drills08: WorldPad[] = [];
  const drills10: WorldPad[] = [];
  for (const fp of footprints) {
    for (const pad of getFootprintPadsWorld(fp)) {
      if (pad.drillMm > 0) {
        if (pad.drillMm <= 0.85) drills08.push(pad);
        else drills10.push(pad);
      }
    }
  }
  if (drills08.length > 0) {
    drillLines.push('T1');
    drills08.forEach((p) => drillLines.push(`X${p.xMm.toFixed(3)}Y${p.yMm.toFixed(3)}`));
  }
  if (drills10.length > 0) {
    drillLines.push('T2');
    drills10.forEach((p) => drillLines.push(`X${p.xMm.toFixed(3)}Y${p.yMm.toFixed(3)}`));
  }
  drillLines.push('M30');

  return {
    'F.Cu.gbr': buildCopperLayer('F.Cu'),
    'B.Cu.gbr': buildCopperLayer('B.Cu'),
    'F.SilkS.gbr': silkLines.join('\n'),
    'Edge.Cuts.gbr': edgeLines.join('\n'),
    'drill.drl': drillLines.join('\n'),
  };
}

export function autoRouteRatsnest(
  ratsnest: RatsnestLine[],
  existingTraces: PcbTrace[],
  widthMm = 0.4
): PcbTrace[] {
  const created: PcbTrace[] = [];
  const baseIdx = existingTraces.length;

  ratsnest.forEach((line, idx) => {
    const { from, to, netName } = line;
    const dx = Math.abs(to.x - from.x);
    const dy = Math.abs(to.y - from.y);
    const idBase = `auto_${Date.now().toString(36)}_${baseIdx + idx}`;

    if (dx < 0.05 || dy < 0.05) {
      created.push({
        id: idBase,
        netName,
        layer: idx % 2 === 0 ? 'F.Cu' : 'B.Cu',
        widthMm,
        points: [from, to],
      });
    } else {
      // Manhattan 2-layer style: F.Cu horizontal, B.Cu vertical via corner
      const corner = { x: to.x, y: from.y };
      created.push({
        id: `${idBase}_h`,
        netName,
        layer: 'F.Cu',
        widthMm,
        points: [from, corner],
      });
      created.push({
        id: `${idBase}_v`,
        netName,
        layer: 'B.Cu',
        widthMm,
        points: [corner, to],
      });
    }
  });

  return [...existingTraces, ...created];
}
