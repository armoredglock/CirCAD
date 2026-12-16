import { COMPONENT_LIBRARY, getPinWorldGridPos } from '../library/components';
import type { Net, Point, SchematicComponent, Wire } from '../types/eda';

function pointOnSegment(p: Point, a: Point, b: Point): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) return false;
  // Cross product == 0 for collinear grid points
  const cross = (p.y - a.y) * (b.x - a.x) - (p.x - a.x) * (b.y - a.y);
  return Math.abs(cross) < 1e-6;
}

function pointOnWire(p: Point, wire: Wire): boolean {
  for (let i = 0; i < wire.points.length - 1; i++) {
    if (pointOnSegment(p, wire.points[i], wire.points[i + 1])) {
      return true;
    }
  }
  return false;
}

class UnionFind {
  private parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]];
      i = this.parent[i];
    }
    return i;
  }
  union(a: number, b: number) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

export interface PinNode {
  componentId: string;
  refDes: string;
  pinId: string;
  pinName: string;
  kind: SchematicComponent['kind'];
  pos: Point;
}

export function extractNetlist(components: SchematicComponent[], wires: Wire[]): Net[] {
  const pinNodes: PinNode[] = [];

  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.kind];
    for (const pin of def.pins) {
      const pos = getPinWorldGridPos(comp, pin.id);
      if (pos) {
        pinNodes.push({
          componentId: comp.id,
          refDes: comp.refDes,
          pinId: pin.id,
          pinName: pin.name,
          kind: comp.kind,
          pos,
        });
      }
    }
  }

  // Nodes: [0 .. pinNodes.length - 1] are pins, [pinNodes.length .. + wires.length - 1] are wires
  const total = pinNodes.length + wires.length;
  const uf = new UnionFind(total);

  // Connect pins that share the exact same grid coordinate (direct pin-to-pin touch)
  const coordMap = new Map<string, number>();
  pinNodes.forEach((pn, idx) => {
    const key = `${pn.pos.x},${pn.pos.y}`;
    const existing = coordMap.get(key);
    if (existing !== undefined) {
      uf.union(existing, idx);
    } else {
      coordMap.set(key, idx);
    }
  });

  // Internal solderless breadboard buses (power rails & 5-hole vertical strips)
  const breadboardBusMap = new Map<string, number>();
  pinNodes.forEach((pn, idx) => {
    if (
      pn.kind !== 'breadboard' &&
      pn.kind !== 'breadboard_half' &&
      pn.kind !== 'breadboard_mini'
    ) {
      return;
    }
    let busKey: string | null = null;
    if (pn.pinId.startsWith('TP')) busKey = `${pn.componentId}:TP`;
    else if (pn.pinId.startsWith('TN')) busKey = `${pn.componentId}:TN`;
    else if (pn.pinId.startsWith('BP')) busKey = `${pn.componentId}:BP`;
    else if (pn.pinId.startsWith('BN')) busKey = `${pn.componentId}:BN`;
    else {
      const m = /^([TB]\d+)[AB]$/.exec(pn.pinId);
      if (m) busKey = `${pn.componentId}:${m[1]}`;
    }
    if (!busKey) return;
    const prev = breadboardBusMap.get(busKey);
    if (prev !== undefined) {
      uf.union(prev, idx);
    } else {
      breadboardBusMap.set(busKey, idx);
    }
  });

  // Named Net Labels (wireless bus connections sharing the same label)
  const compById = new Map(components.map((c) => [c.id, c]));
  const netLabelMap = new Map<string, number>();
  pinNodes.forEach((pn, idx) => {
    if (pn.kind !== 'net_label') return;
    const comp = compById.get(pn.componentId);
    const label = String(comp?.props.netLabel ?? comp?.refDes ?? '')
      .trim()
      .toUpperCase();
    if (!label) return;
    const prev = netLabelMap.get(label);
    if (prev !== undefined) {
      uf.union(prev, idx);
    } else {
      netLabelMap.set(label, idx);
    }
  });

  // Connect pins to wires they touch
  pinNodes.forEach((pn, pIdx) => {
    wires.forEach((w, wIdx) => {
      if (pointOnWire(pn.pos, w)) {
        uf.union(pIdx, pinNodes.length + wIdx);
      }
    });
  });

  // Connect wires that touch each other at any vertex
  for (let i = 0; i < wires.length; i++) {
    for (let j = i + 1; j < wires.length; j++) {
      const wi = wires[i];
      const wj = wires[j];
      const touches =
        wi.points.some((pt) => pointOnWire(pt, wj)) ||
        wj.points.some((pt) => pointOnWire(pt, wi));
      if (touches) {
        uf.union(pinNodes.length + i, pinNodes.length + j);
      }
    }
  }

  // Group pins by root
  const groups = new Map<number, PinNode[]>();
  pinNodes.forEach((pn, idx) => {
    const root = uf.find(idx);
    const list = groups.get(root) ?? [];
    list.push(pn);
    groups.set(root, list);
  });

  // Also merge all global GND symbols and all global VCC symbols if they are power symbols
  const nets: Net[] = [];
  let autoIdx = 1;

  for (const group of groups.values()) {
    // Only include nets with at least 2 pins OR a named power rail
    if (group.length < 2) continue;

    let name = '';
    if (group.some((p) => p.kind === 'gnd' || p.pinName === 'GND')) {
      name = 'GND';
    } else if (group.some((p) => p.kind === 'vcc')) {
      name = 'VCC';
    } else if (group.some((p) => p.pinId === '5V')) {
      name = '5V';
    } else if (group.some((p) => p.pinId === '3V3')) {
      name = '3V3';
    } else {
      name = `N${String(autoIdx++).padStart(3, '0')}`;
    }

    // Deduplicate if multiple nets got named GND or VCC
    const existing = nets.find((n) => n.name === name);
    const mappedPins = group.map((p) => ({
      componentId: p.componentId,
      refDes: p.refDes,
      pinId: p.pinId,
      pinName: p.pinName,
    }));

    if (existing) {
      existing.pins.push(...mappedPins);
    } else {
      nets.push({ name, pins: mappedPins });
    }
  }

  return nets;
}

export function buildPinToNetMap(nets: Net[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const net of nets) {
    for (const p of net.pins) {
      map.set(`${p.componentId}:${p.pinId}`, net.name);
    }
  }
  return map;
}
