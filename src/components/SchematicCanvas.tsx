import React, { useEffect, useRef, useState } from 'react';
import { extractNetlist } from '../engine/netlist';
import { drawMcuBoardDiagram } from './boardRenderer';
import { drawCanvasRulers } from './canvasRulers';
import { drawRealisticComponent } from './componentRenderer';
import { drawIeeeSheetFrame, renderIeeeComponent } from './ieeeSchematicRenderer';
import {
  COMPONENT_LIBRARY,
  getPinWorldGridPos,
  getRotatedSize,
  rotateLocalPoint,
} from '../library/components';
import type {
  ComponentKind,
  Net,
  Point,
  SchematicComponent,
  SimulationSnapshot,
  Wire,
} from '../types/eda';

const GRID_PX = 24;

export type SchematicTool = 'select' | 'lasso' | 'wire' | 'probe' | 'measure' | 'place';

interface HoveredPin {
  componentId: string;
  refDes: string;
  pinId: string;
  pinName: string;
  pinType: string;
  pinColor: string;
  pos: Point;
}

function describePinType(pin: { id: string; name: string; direction: string }): { label: string; color: string } {
  const dir = pin.direction;
  const n = (pin.name || pin.id).toUpperCase();
  if (dir === 'ground' || n.includes('GND')) return { label: 'Ground (GND)', color: '#94a3b8' };
  if (dir === 'power' || n === '5V' || n === '3V3' || n === 'VCC' || n === 'VIN') return { label: 'Power Rail', color: '#ef4444' };
  if (n.includes('~') || n.includes('PWM')) return { label: 'PWM / Digital I/O', color: '#3b82f6' };
  if (/^A\d+$/.test(n) || n.includes('ADC')) return { label: 'Analog / I/O', color: '#a855f7' };
  if (/(TX|RX|SDA|SCL|SCK|MOSI|MISO)/.test(n)) return { label: 'Serial / Bus I/O', color: '#f59e0b' };
  if (dir === 'io') return { label: 'Digital I/O', color: '#3b82f6' };
  if (dir === 'input') return { label: 'Input', color: '#06b6d4' };
  if (dir === 'output') return { label: 'Output', color: '#10b981' };
  return { label: 'Passive', color: '#64748b' };
}

interface SchematicCanvasProps {
  components: SchematicComponent[];
  wires: Wire[];
  nets?: Net[];
  tool: SchematicTool;
  placingKind: ComponentKind | null;
  placingRotation: number;
  selectedId: string | null;
  selectedIds?: string[];
  sim: SimulationSnapshot;
  onSelect: (id: string | null) => void;
  onSelectMany?: (ids: string[]) => void;
  onDragStartSnapshot?: () => void;
  onMoveComponent: (id: string, x: number, y: number) => void;
  onMoveSelection?: (dx: number, dy: number) => void;
  onUpdateWirePoints?: (wireId: string, points: Point[]) => void;
  onPlaceComponent: (kind: ComponentKind, x: number, y: number, rotation: number) => void;
  onAddWire: (points: Point[]) => void;
  onToggleButton: (id: string, pressed: boolean) => void;
  onToggleSwitch?: (id: string) => void;
  onKeypadPress?: (id: string, key: { row: number; col: number } | null) => void;
  onStatusChange?: (grid: Point, zoom: number) => void;
  onWireContextMenu?: (wire: Wire, clientX: number, clientY: number, net: Net | null) => void;
  zoomAction?: { type: 'in' | 'out' | 'reset'; seq: number } | null;
  showGrid?: boolean;
  gridStyle?: 'dots' | 'checks';
  showNodeVoltages?: boolean;
  showHeatmap?: boolean;
  theme?: 'light' | 'dark';
  board?: { widthMm: number; heightMm: number };
  onPinProbe?: (label: string, voltage: number | undefined, netName?: string) => void;
  onOpenProperties?: () => void;
  captureRef?: React.MutableRefObject<(() => string) | null>;
  onViewportChange?: (vp: { panX: number; panY: number; zoom: number; canvasW: number; canvasH: number }) => void;
  schematicStyle?: 'realistic' | 'ieee';
  projectName?: string;
  sheetName?: string;
}

const LED_COLORS: Record<string, string> = {
  red: '#e5484d',
  green: '#46a758',
  blue: '#3b82f6',
  yellow: '#e5c04b',
  amber: '#e5933a',
};

function pointInPolygon(pt: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function makeOrthogonalPath(a: Point, b: Point): Point[] {
  if (a.x === b.x || a.y === b.y) return [a, b];
  return [a, { x: b.x, y: a.y }, b];
}

export const SchematicCanvas: React.FC<SchematicCanvasProps> = ({
  components,
  wires,
  tool,
  placingKind,
  placingRotation,
  selectedId,
  selectedIds = [],
  sim,
  onSelect,
  onSelectMany,
  onDragStartSnapshot,
  onMoveComponent,
  onMoveSelection,
  onUpdateWirePoints,
  onPlaceComponent,
  onAddWire,
  onToggleButton,
  onToggleSwitch,
  onKeypadPress,
  onStatusChange,
  onWireContextMenu,
  zoomAction,
  showGrid = true,
  gridStyle = 'checks',
  showNodeVoltages = false,
  showHeatmap = false,
  theme = 'light',
  board,
  onPinProbe,
  onOpenProperties,
  nets = [],
  captureRef,
  onViewportChange,
  schematicStyle = 'realistic',
  projectName = 'VolCAD Project',
  sheetName = 'main',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastVpRef = useRef({ panX: 0, panY: 0, zoom: 0, canvasW: 0, canvasH: 0 });

  const [pan, setPan] = useState<Point>({ x: 64, y: 44 });
  const [zoom, setZoom] = useState<number>(1.0);
  const [hoverGrid, setHoverGrid] = useState<Point>({ x: 0, y: 0 });
  const [hoveredPin, setHoveredPin] = useState<HoveredPin | null>(null);
  const [hoveredWire, setHoveredWire] = useState<Wire | null>(null);
  const [wireDraft, setWireDraft] = useState<Point[]>([]);
  const [lassoPoints, setLassoPoints] = useState<Point[] | null>(null);
  const [measureRange, setMeasureRange] = useState<{ a: Point; b: Point; active: boolean } | null>(null);
  const [draggingComp, setDraggingComp] = useState<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const [panning, setPanning] = useState<{
    startX: number;
    startY: number;
    origPan: Point;
    button: number;
    moved: boolean;
  } | null>(null);
  const [pressedButtonId, setPressedButtonId] = useState<string | null>(null);
  const [pressedKeypadId, setPressedKeypadId] = useState<string | null>(null);
  const [pullingWire, setPullingWire] = useState<boolean>(false);
  const [draggingSelection, setDraggingSelection] = useState<{ lastGrid: Point } | null>(null);
  const [draggingWireEnd, setDraggingWireEnd] = useState<{
    wireId: string;
    end: 'start' | 'end';
    origPoints: Point[];
  } | null>(null);

  const screenToExactGrid = (clientX: number, clientY: number): Point => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - pan.x) / (zoom * GRID_PX),
      y: (sy - pan.y) / (zoom * GRID_PX),
    };
  };

  const findNearestPin = (
    exact: Point,
    maxDist = 0.65,
    ignoreBreadboardUnderParts = false
  ): HoveredPin | null => {
    let best: HoveredPin | null = null;
    let bestD = maxDist;
    const topComp = ignoreBreadboardUnderParts ? hitTestComponent(exact.x, exact.y) : null;
    const skipBreadboards = Boolean(topComp && !isBreadboardKind(topComp.kind));
    // Check non-breadboard components first so overlapping part pins win over breadboard tie-points
    for (const passBreadboards of [false, true]) {
      if (passBreadboards && skipBreadboards) continue;
      for (const c of components) {
        if (isBreadboardKind(c.kind) !== passBreadboards) continue;
        const def = COMPONENT_LIBRARY[c.kind];
        for (const p of def.pins) {
          const pos = getPinWorldGridPos(c, p.id);
          if (!pos) continue;
          const d = Math.hypot(pos.x - exact.x, pos.y - exact.y);
          if (d < bestD - 1e-6 || (best === null && d <= bestD)) {
            bestD = d;
            const info = describePinType(p);
            best = {
              componentId: c.id,
              refDes: c.refDes,
              pinId: p.id,
              pinName: p.name,
              pinType: info.label,
              pinColor: info.color,
              pos,
            };
          }
        }
      }
    }
    return best;
  };

  const isBreadboardKind = (kind: string) =>
    kind === 'breadboard' || kind === 'breadboard_half' || kind === 'breadboard_mini';

  const hitTestComponent = (gx: number, gy: number): SchematicComponent | null => {
    // Check non-breadboard parts first so components sitting on top of a breadboard are selectable
    for (const passBreadboards of [false, true]) {
      for (let i = components.length - 1; i >= 0; i--) {
        const c = components[i];
        if (isBreadboardKind(c.kind) !== passBreadboards) continue;
        const def = COMPONENT_LIBRARY[c.kind];
        const size = getRotatedSize(def.width, def.height, c.rotation);
        if (gx >= c.x && gx <= c.x + size.width && gy >= c.y && gy <= c.y + size.height) {
          return c;
        }
      }
    }
    return null;
  };

  const hitTestWire = (gx: number, gy: number): Wire | null => {
    for (const w of wires) {
      for (let i = 0; i < w.points.length - 1; i++) {
        const a = w.points[i];
        const b = w.points[i + 1];
        const minX = Math.min(a.x, b.x) - 0.4;
        const maxX = Math.max(a.x, b.x) + 0.4;
        const minY = Math.min(a.y, b.y) - 0.4;
        const maxY = Math.max(a.y, b.y) + 0.4;
        if (gx >= minX && gx <= maxX && gy >= minY && gy <= maxY) {
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          if (len === 0) continue;
          const dist =
            Math.abs((b.y - a.y) * gx - (b.x - a.x) * gy + b.x * a.y - b.y * a.x) / len;
          if (dist < 0.5) return w;
        }
      }
    }
    return null;
  };

  useEffect(() => {
    if (tool !== 'wire' && wireDraft.length > 0 && tool !== 'select') {
      setWireDraft([]);
    }
  }, [tool, wireDraft.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWireDraft([]);
        setLassoPoints(null);
        setPullingWire(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    onStatusChange?.(hoverGrid, zoom);
  }, [hoverGrid, zoom, onStatusChange]);

  useEffect(() => {
    if (!zoomAction) return;
    if (zoomAction.type === 'in') setZoom((z) => Math.min(3.5, z * 1.18));
    else if (zoomAction.type === 'out') setZoom((z) => Math.max(0.25, z * 0.85));
    else {
      setZoom(1.0);
      setPan({ x: 64, y: 44 });
    }
  }, [zoomAction]);

  const [resizeTick, setResizeTick] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setResizeTick((t) => (t + 1) % 1000000));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const renderScene = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    viewPan: Point,
    viewZoom: number,
    interactive: boolean
  ) => {
    const isDark = theme === 'dark';
    ctx.fillStyle = isDark ? '#15181e' : '#fcfcfc';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(viewPan.x, viewPan.y);
    ctx.scale(viewZoom, viewZoom);

    const startX = Math.floor(-viewPan.x / viewZoom / GRID_PX) - 1;
    const endX = Math.ceil((w - viewPan.x) / viewZoom / GRID_PX) + 1;
    const startY = Math.floor(-viewPan.y / viewZoom / GRID_PX) - 1;
    const endY = Math.ceil((h - viewPan.y) / viewZoom / GRID_PX) + 1;

    if (showGrid) {
      if (gridStyle === 'checks') {
        ctx.lineWidth = 0.7;
        for (let gx = startX; gx <= endX; gx++) {
          ctx.strokeStyle =
            gx % 5 === 0
              ? isDark
                ? 'rgba(255, 255, 255, 0.09)'
                : 'rgba(15, 23, 42, 0.08)'
              : isDark
              ? 'rgba(255, 255, 255, 0.035)'
              : 'rgba(15, 23, 42, 0.032)';
          ctx.beginPath();
          ctx.moveTo(gx * GRID_PX, startY * GRID_PX);
          ctx.lineTo(gx * GRID_PX, endY * GRID_PX);
          ctx.stroke();
        }
        for (let gy = startY; gy <= endY; gy++) {
          ctx.strokeStyle =
            gy % 5 === 0
              ? isDark
                ? 'rgba(255, 255, 255, 0.09)'
                : 'rgba(15, 23, 42, 0.08)'
              : isDark
              ? 'rgba(255, 255, 255, 0.035)'
              : 'rgba(15, 23, 42, 0.032)';
          ctx.beginPath();
          ctx.moveTo(startX * GRID_PX, gy * GRID_PX);
          ctx.lineTo(endX * GRID_PX, gy * GRID_PX);
          ctx.stroke();
        }
      } else {
        for (let gx = startX; gx <= endX; gx++) {
          for (let gy = startY; gy <= endY; gy++) {
            const isMajor = gx % 5 === 0 && gy % 5 === 0;
            ctx.fillStyle = isDark
              ? isMajor
                ? 'rgba(255, 255, 255, 0.22)'
                : 'rgba(255, 255, 255, 0.08)'
              : isMajor
              ? '#cfcfcf'
              : '#e6e6e6';
            ctx.fillRect(gx * GRID_PX - 0.5, gy * GRID_PX - 0.5, isMajor ? 2 : 1, isMajor ? 2 : 1);
          }
        }
      }
    }

    // Wires (custom color, custom name, direction arrows, hover highlight)
    const pinNetLookup = new Map<string, Net>();
    for (const n of nets) {
      for (const p of n.pins) {
        pinNetLookup.set(`${p.componentId}:${p.pinId}`, n);
      }
    }
    const pinPositions: Array<{ pos: Point; net: Net }> = [];
    for (const comp of components) {
      const def = COMPONENT_LIBRARY[comp.kind];
      for (const pin of def.pins) {
        const net = pinNetLookup.get(`${comp.id}:${pin.id}`);
        if (!net) continue;
        const pos = getPinWorldGridPos(comp, pin.id);
        if (pos) pinPositions.push({ pos, net });
      }
    }
    const findNetForWire = (wire: Wire): Net | undefined => {
      for (const item of pinPositions) {
        for (let i = 0; i < wire.points.length - 1; i++) {
          const a = wire.points[i];
          const b = wire.points[i + 1];
          const p = item.pos;
          if (
            p.x >= Math.min(a.x, b.x) &&
            p.x <= Math.max(a.x, b.x) &&
            p.y >= Math.min(a.y, b.y) &&
            p.y <= Math.max(a.y, b.y) &&
            Math.abs((p.y - a.y) * (b.x - a.x) - (p.x - a.x) * (b.y - a.y)) < 1e-6
          ) {
            return item.net;
          }
        }
      }
      return undefined;
    };

    if (schematicStyle === 'ieee') {
      let minX = 0;
      let minY = 0;
      let maxX = 48;
      let maxY = 32;
      for (const c of components) {
        const def = COMPONENT_LIBRARY[c.kind];
        const sz = getRotatedSize(def.width, def.height, c.rotation);
        minX = Math.min(minX, c.x - 4);
        minY = Math.min(minY, c.y - 4);
        maxX = Math.max(maxX, c.x + sz.width + 6);
        maxY = Math.max(maxY, c.y + sz.height + 6);
      }
      drawIeeeSheetFrame(ctx, GRID_PX, projectName, sheetName, isDark, minX, minY, maxX, maxY);
    }

    for (const wire of wires) {
      const isSelected = wire.id === selectedId || selectedIds.includes(wire.id);
      const isHovered = hoveredWire?.id === wire.id;
      const wireNet = findNetForWire(wire);
      const wireNetV = wireNet ? sim.netVoltages[wireNet.name] : undefined;
      const isWireConnected = Boolean(wireNet && wireNet.pins.length >= 2);
      const isWireEnergized = Boolean(
        sim.running && isWireConnected && wireNetV !== undefined && Math.abs(wireNetV) > 0.35
      );
      const wireColor =
        wire.color ||
        (schematicStyle === 'ieee'
          ? isDark
            ? '#2dd4bf'
            : '#0f766e'
          : isWireEnergized
          ? '#3b82f6'
          : isDark
          ? '#94a3b8'
          : '#475569');

      if (isSelected || isHovered) {
        ctx.strokeStyle = isSelected ? 'rgba(0, 95, 184, 0.25)' : 'rgba(0, 95, 184, 0.14)';
        ctx.lineWidth = isSelected ? 6 : 5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        wire.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x * GRID_PX, pt.y * GRID_PX);
          else ctx.lineTo(pt.x * GRID_PX, pt.y * GRID_PX);
        });
        ctx.stroke();
      }

      ctx.strokeStyle = isSelected ? '#005fb8' : wireColor;
      ctx.lineWidth = isSelected ? 2.6 : 2.0;
      ctx.lineCap = 'square';
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      wire.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x * GRID_PX, pt.y * GRID_PX);
        else ctx.lineTo(pt.x * GRID_PX, pt.y * GRID_PX);
      });
      ctx.stroke();

      // Animated current/charge flow pulses only on connected, energized wires
      if (isWireEnergized && wire.points.length >= 2) {
        const flowPhase = (sim.simTimeMs * 0.045) % 16;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.setLineDash([3, 13]);
        ctx.lineDashOffset = wire.direction === 'reverse' ? flowPhase : -flowPhase;
        ctx.beginPath();
        wire.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x * GRID_PX, pt.y * GRID_PX);
          else ctx.lineTo(pt.x * GRID_PX, pt.y * GRID_PX);
        });
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = isSelected ? '#005fb8' : wireColor;
      for (const pt of [wire.points[0], wire.points[wire.points.length - 1]]) {
        ctx.beginPath();
        ctx.arc(pt.x * GRID_PX, pt.y * GRID_PX, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Find midpoint of longest segment for direction arrow & custom name
      if (wire.points.length >= 2) {
        let bestSeg = 0;
        let bestLen = -1;
        for (let i = 0; i < wire.points.length - 1; i++) {
          const l = Math.hypot(
            wire.points[i + 1].x - wire.points[i].x,
            wire.points[i + 1].y - wire.points[i].y
          );
          if (l > bestLen) {
            bestLen = l;
            bestSeg = i;
          }
        }
        const a = wire.points[bestSeg];
        const b = wire.points[bestSeg + 1];
        const mx = ((a.x + b.x) / 2) * GRID_PX;
        const my = ((a.y + b.y) / 2) * GRID_PX;

        if (wire.direction && wire.direction !== 'none' && bestLen > 0.3) {
          const ang = Math.atan2(b.y - a.y, b.x - a.x) + (wire.direction === 'reverse' ? Math.PI : 0);
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(ang);
          ctx.fillStyle = isSelected ? '#005fb8' : wireColor;
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.lineTo(-5, -4.5);
          ctx.lineTo(-5, 4.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        if (wire.name && wire.name.trim().length > 0) {
          ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
          const tw = ctx.measureText(wire.name).width + 10;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = isSelected ? '#005fb8' : wireColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(mx - tw / 2, my - 17, tw, 14, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1f2328';
          ctx.textAlign = 'center';
          ctx.fillText(wire.name, mx, my - 7);
        }
      }
    }

    // Active wire draft with orthogonal Manhattan preview
    if (wireDraft.length > 0) {
      const targetPt = hoveredPin ? hoveredPin.pos : hoverGrid;
      const last = wireDraft[wireDraft.length - 1];
      const ortho = makeOrthogonalPath(last, targetPt);

      ctx.strokeStyle = '#d7a645';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      wireDraft.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x * GRID_PX, pt.y * GRID_PX);
        else ctx.lineTo(pt.x * GRID_PX, pt.y * GRID_PX);
      });
      ortho.slice(1).forEach((pt) => ctx.lineTo(pt.x * GRID_PX, pt.y * GRID_PX));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const drawComponent = (
      comp: {
        id?: string;
        refDes: string;
        kind: ComponentKind;
        x: number;
        y: number;
        rotation: number;
        props: Record<string, string | number | boolean>;
      },
      ghost = false
    ) => {
      const def = COMPONENT_LIBRARY[comp.kind];
      const size = getRotatedSize(def.width, def.height, comp.rotation);
      const px = comp.x * GRID_PX;
      const py = comp.y * GRID_PX;
      const pw = size.width * GRID_PX;
      const ph = size.height * GRID_PX;
      const isSelected = !ghost && (comp.id === selectedId || (comp.id ? selectedIds.includes(comp.id) : false));
      const strokeCol = isSelected ? '#005fb8' : '#2c2c2c';
      const labelCol = '#2c2c2c';
      const cx = px + pw / 2;
      const cy = py + ph / 2;

      ctx.save();
      if (ghost) ctx.globalAlpha = 0.5;

      // Distinct selection bounding box & corner handles
      if (isSelected) {
        ctx.fillStyle = 'rgba(0, 95, 184, 0.08)';
        ctx.strokeStyle = '#005fb8';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.fillRect(px - 5, py - 5, pw + 10, ph + 10);
        ctx.strokeRect(px - 5, py - 5, pw + 10, ph + 10);
        ctx.setLineDash([]);

        ctx.fillStyle = '#005fb8';
        [
          [px - 8, py - 8],
          [px + pw + 2, py - 8],
          [px - 8, py + ph + 2],
          [px + pw + 2, py + ph + 2],
        ].forEach(([hx, hy]) => ctx.fillRect(hx, hy, 6, 6));
      }

      const isMirrored = Boolean(comp.props?.mirrorX);
      const isArbitraryAngle = ((comp.rotation % 90) + 90) % 90 !== 0;
      const bodyW = isArbitraryAngle ? def.width * GRID_PX : pw;
      const bodyH = isArbitraryAngle ? def.height * GRID_PX : ph;
      const bodyPx = isArbitraryAngle ? cx - bodyW / 2 : px;
      const bodyPy = isArbitraryAngle ? cy - bodyH / 2 : py;
      const bodyComp = isArbitraryAngle ? { ...comp, rotation: 0 } : comp;

      if (isMirrored) {
        ctx.save();
        ctx.translate(cx, 0);
        ctx.scale(-1, 1);
        ctx.translate(-cx, 0);
      }
      if (isArbitraryAngle) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((comp.rotation * Math.PI) / 180);
        ctx.translate(-cx, -cy);
      }

      if (schematicStyle === 'ieee') {
        renderIeeeComponent(
          ctx,
          bodyComp as SchematicComponent,
          def,
          bodyPx,
          bodyPy,
          bodyW,
          bodyH,
          cx,
          cy,
          GRID_PX,
          sim,
          isDark,
          rotateLocalPoint
        );
      } else if (def.category === 'MCU') {
        drawMcuBoardDiagram(
          ctx,
          comp.kind,
          comp.refDes,
          bodyPx,
          bodyPy,
          bodyW,
          bodyH,
          isSelected,
          comp.id ? sim.mcuPins[comp.id] : undefined
        );
      } else if (
        drawRealisticComponent(ctx, bodyComp, bodyPx, bodyPy, bodyW, bodyH, GRID_PX, sim)
      ) {
        // Rendered by realistic physical component renderer
      } else if (comp.kind === 'resistor' || comp.kind === 'ldr') {
        const p1 = rotateLocalPoint(0, 1, def.width, def.height, comp.rotation);
        const p2 = rotateLocalPoint(4, 1, def.width, def.height, comp.rotation);
        const x1 = px + p1.x * GRID_PX;
        const y1 = py + p1.y * GRID_PX;
        const x2 = px + p2.x * GRID_PX;
        const y2 = py + p2.y * GRID_PX;

        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (comp.rotation === 90 || comp.rotation === 270) {
          const topY = Math.min(y1, y2);
          const botY = Math.max(y1, y2);
          ctx.moveTo(cx, topY);
          ctx.lineTo(cx, cy - 18);
          ctx.lineTo(cx - 6, cy - 15);
          ctx.lineTo(cx + 6, cy - 9);
          ctx.lineTo(cx - 6, cy - 3);
          ctx.lineTo(cx + 6, cy + 3);
          ctx.lineTo(cx - 6, cy + 9);
          ctx.lineTo(cx + 6, cy + 15);
          ctx.lineTo(cx, cy + 18);
          ctx.lineTo(cx, botY);
        } else {
          const leftX = Math.min(x1, x2);
          const rightX = Math.max(x1, x2);
          ctx.moveTo(leftX, cy);
          ctx.lineTo(cx - 18, cy);
          ctx.lineTo(cx - 15, cy - 6);
          ctx.lineTo(cx - 9, cy + 6);
          ctx.lineTo(cx - 3, cy - 6);
          ctx.lineTo(cx + 3, cy + 6);
          ctx.lineTo(cx + 9, cy - 6);
          ctx.lineTo(cx + 15, cy + 6);
          ctx.lineTo(cx + 18, cy);
          ctx.lineTo(rightX, cy);
        }
        ctx.stroke();

        if (comp.kind === 'ldr') {
          ctx.strokeStyle = '#d7a645';
          ctx.beginPath();
          ctx.arc(cx, cy, 16, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          comp.kind === 'ldr'
            ? `${comp.refDes} (${Math.round(Number(comp.props.lightLevel ?? 0.5) * 100)}%)`
            : `${comp.refDes} ${comp.props.resistanceOhms ?? 220}Ω`,
          cx,
          cy - 12
        );
      } else if (comp.kind === 'capacitor') {
        const p1 = rotateLocalPoint(0, 1, def.width, def.height, comp.rotation);
        const p2 = rotateLocalPoint(4, 1, def.width, def.height, comp.rotation);
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px + p1.x * GRID_PX, py + p1.y * GRID_PX);
        ctx.lineTo(cx - 4, cy);
        ctx.moveTo(cx + 4, cy);
        ctx.lineTo(px + p2.x * GRID_PX, py + p2.y * GRID_PX);
        ctx.moveTo(cx - 4, cy - 11);
        ctx.lineTo(cx - 4, cy + 11);
        ctx.moveTo(cx + 4, cy - 11);
        ctx.lineTo(cx + 4, cy + 11);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} ${comp.props.capacitanceUf ?? 10}uF`, cx, cy - 15);
      } else if (comp.kind === 'led' || comp.kind === 'diode') {
        const isLed = comp.kind === 'led';
        const colorName = String(comp.props.color ?? 'red');
        const ledHex = LED_COLORS[colorName] ?? '#e5484d';
        const blownMsg = isLed && comp.id ? sim.blownComponents?.[comp.id] : undefined;
        const brightness = isLed && comp.id && !blownMsg ? sim.ledBrightness[comp.id] ?? 0 : 0;

        const pa = rotateLocalPoint(0, 1, def.width, def.height, comp.rotation);
        const pk = rotateLocalPoint(4, 1, def.width, def.height, comp.rotation);

        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px + pa.x * GRID_PX, py + pa.y * GRID_PX);
        ctx.lineTo(cx - 9, cy);
        ctx.moveTo(cx + 9, cy);
        ctx.lineTo(px + pk.x * GRID_PX, py + pk.y * GRID_PX);
        ctx.stroke();

        ctx.fillStyle = blownMsg ? '#1e1e1e' : brightness > 0.05 ? ledHex : '#2a2a2a';
        ctx.strokeStyle = blownMsg ? '#ff5a1f' : brightness > 0.05 ? ledHex : strokeCol;
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy - 9);
        ctx.lineTo(cx - 9, cy + 9);
        ctx.lineTo(cx + 9, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx + 9, cy - 9);
        ctx.lineTo(cx + 9, cy + 9);
        ctx.stroke();

        if (isLed && !blownMsg) {
          ctx.strokeStyle = brightness > 0.05 ? ledHex : '#858585';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(cx + 2, cy - 12);
          ctx.lineTo(cx + 8, cy - 18);
          ctx.moveTo(cx + 7, cy - 12);
          ctx.lineTo(cx + 13, cy - 18);
          ctx.stroke();
        }

        if (blownMsg) {
          // Tinkercad-style overvoltage/overcurrent blast starburst & smoke
          const spikes = 10;
          ctx.save();
          ctx.fillStyle = 'rgba(255, 90, 31, 0.92)';
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (let i = 0; i < spikes * 2; i++) {
            const rad = i % 2 === 0 ? 18 : 8;
            const ang = (i * Math.PI) / spikes;
            const sx = cx + Math.cos(ang) * rad;
            const sy = cy - 4 + Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Inner yellow flash
          ctx.fillStyle = '#fff3b0';
          ctx.beginPath();
          ctx.arc(cx, cy - 4, 5, 0, Math.PI * 2);
          ctx.fill();
          // Smoke puffs
          ctx.fillStyle = 'rgba(130, 130, 130, 0.55)';
          ctx.beginPath();
          ctx.arc(cx - 7, cy - 21, 5, 0, Math.PI * 2);
          ctx.arc(cx + 4, cy - 25, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.fillStyle = blownMsg ? '#ff5a1f' : labelCol;
        ctx.font = blownMsg ? 'bold 10px Consolas, monospace' : '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(blownMsg ? `${comp.refDes} BOOM!` : comp.refDes, cx, cy + 20);
      } else if (comp.kind === 'rgb_led') {
        const rgb = comp.id ? sim.rgbColors[comp.id] : undefined;
        const blownMsg = comp.id ? sim.blownComponents?.[comp.id] : undefined;
        const r = blownMsg ? 30 : rgb?.r ? 255 : 45;
        const g = blownMsg ? 30 : rgb?.g ? 255 : 45;
        const b = blownMsg ? 30 : rgb?.b ? 255 : 45;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.strokeStyle = blownMsg ? '#ff5a1f' : strokeCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(px + 10, py + 8, pw - 20, ph - 16);
        ctx.strokeRect(px + 10, py + 8, pw - 20, ph - 16);
        if (blownMsg) {
          ctx.fillStyle = 'rgba(255, 90, 31, 0.9)';
          ctx.beginPath();
          for (let i = 0; i < 16; i++) {
            const rad = i % 2 === 0 ? 16 : 7;
            const ang = (i * Math.PI) / 8;
            const sx = cx + Math.cos(ang) * rad;
            const sy = cy + Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = blownMsg ? '#ff5a1f' : '#e0e0e0';
        ctx.font = blownMsg ? 'bold 10px Consolas, monospace' : '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(blownMsg ? `${comp.refDes} BOOM!` : `${comp.refDes} RGB`, cx, py + ph + 10);
      } else if (comp.kind === 'buzzer') {
        const active = comp.id ? sim.buzzerActive[comp.id] : false;
        ctx.fillStyle = '#222';
        ctx.strokeStyle = active ? '#d7a645' : strokeCol;
        ctx.lineWidth = active ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '9.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(active ? 'BEEP' : comp.refDes, cx, cy + 3);
      } else if (comp.kind === 'servo') {
        const angle = comp.id ? sim.servoAngles[comp.id] ?? 90 : 90;
        ctx.fillStyle = '#1f2328';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(px + 10, py + 6, pw - 16, ph - 12);
        ctx.strokeRect(px + 10, py + 6, pw - 16, ph - 12);
        // Servo horn
        const rad = ((angle - 90) * Math.PI) / 180;
        ctx.strokeStyle = '#d7a645';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + 8, cy);
        ctx.lineTo(cx + 8 + Math.cos(rad) * 18, cy + Math.sin(rad) * 18);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '9.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} ${angle}°`, cx + 4, py + ph + 10);
      } else if (comp.kind === 'dc_motor') {
        const spd = comp.id ? sim.motorSpeed[comp.id] ?? 0 : 0;
        ctx.fillStyle = '#1f2328';
        ctx.strokeStyle = Math.abs(spd) > 0.05 ? '#4ec968' : strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e0e0e0';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('M', cx, cy + 4);
        ctx.font = '9.5px Consolas, monospace';
        ctx.fillText(
          Math.abs(spd) > 0.05 ? `${Math.round(spd * 100)}%` : comp.refDes,
          cx,
          cy + 26
        );
      } else if (comp.kind === 'seven_seg') {
        const mask = comp.id ? sim.sevenSegMask[comp.id] ?? 0 : 0;
        ctx.fillStyle = '#191919';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(px + 10, py + 6, pw - 20, ph - 12);
        ctx.strokeRect(px + 10, py + 6, pw - 20, ph - 12);
        const segCoords: Array<[number, number, number, number]> = [
          [cx - 12, cy - 28, cx + 12, cy - 28], // A
          [cx + 12, cy - 28, cx + 12, cy], // B
          [cx + 12, cy, cx + 12, cy + 28], // C
          [cx - 12, cy + 28, cx + 12, cy + 28], // D
          [cx - 12, cy, cx - 12, cy + 28], // E
          [cx - 12, cy - 28, cx - 12, cy], // F
          [cx - 12, cy, cx + 12, cy], // G
        ];
        segCoords.forEach(([sx1, sy1, sx2, sy2], idx) => {
          ctx.strokeStyle = (mask & (1 << idx)) !== 0 ? '#e5484d' : '#2e2e2e';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(sx1, sy1);
          ctx.lineTo(sx2, sy2);
          ctx.stroke();
        });
      } else if (comp.kind === 'lcd_16x2') {
        const powered = comp.id ? Boolean(sim.displayPowered[comp.id]) : false;
        // Green PCB bezel
        ctx.fillStyle = '#1b5e20';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(px + 8, py + 4, pw - 12, ph - 8);
        ctx.strokeRect(px + 8, py + 4, pw - 12, ph - 8);

        // LCD Backlit Screen
        ctx.fillStyle = powered ? '#9ccc65' : '#37474f';
        ctx.fillRect(px + 42, py + 16, pw - 56, ph - 32);
        ctx.strokeStyle = '#111827';
        ctx.strokeRect(px + 42, py + 16, pw - 56, ph - 32);

        if (powered) {
          ctx.fillStyle = '#1b2e0c';
          ctx.font = 'bold 11px Consolas, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(String(comp.props.line1 ?? 'CircuitForge').slice(0, 16), px + 48, py + 38);
          ctx.fillText(String(comp.props.line2 ?? 'LCD 16x2 Ready').slice(0, 16), px + 48, py + 58);
        }

        // Pin labels
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '9px Consolas, monospace';
        ctx.textAlign = 'left';
        def.pins.forEach((p) => {
          ctx.fillText(p.name, px + 14, py + p.dy * GRID_PX + 3);
        });
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} LCD 16x2`, cx, py + ph + 10);
      } else if (comp.kind === 'oled_128x64') {
        const powered = comp.id ? Boolean(sim.displayPowered[comp.id]) : false;
        // Blue OLED PCB
        ctx.fillStyle = '#0f3b6e';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(px + 8, py + 4, pw - 12, ph - 8);
        ctx.strokeRect(px + 8, py + 4, pw - 12, ph - 8);

        // Dark OLED glass
        ctx.fillStyle = '#090d14';
        ctx.fillRect(px + 40, py + 18, pw - 52, ph - 36);
        ctx.strokeStyle = '#334155';
        ctx.strokeRect(px + 40, py + 18, pw - 52, ph - 36);

        if (powered) {
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(String(comp.props.text ?? 'OLED 128x64').slice(0, 12), cx + 14, cy - 6);
          // Mini live wave bar
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          const phase = Math.floor(sim.simTimeMs / 100) % 20;
          for (let i = 0; i < 8; i++) {
            const wx = px + 48 + i * 11;
            const wy = cy + 16 + Math.sin((i + phase) * 0.8) * 8;
            if (i === 0) ctx.moveTo(wx, wy);
            else ctx.lineTo(wx, wy);
          }
          ctx.stroke();
        }

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '9px Consolas, monospace';
        ctx.textAlign = 'left';
        def.pins.forEach((p) => {
          ctx.fillText(p.name, px + 14, py + p.dy * GRID_PX + 3);
        });
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} OLED`, cx, py + ph + 10);
      } else if (comp.kind === 'button' || comp.kind === 'slide_switch') {
        const pressed = Boolean(comp.props.pressed || comp.props.closed);
        const p1 = rotateLocalPoint(0, 1, def.width, def.height, comp.rotation);
        const p2 = rotateLocalPoint(4, 1, def.width, def.height, comp.rotation);

        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px + p1.x * GRID_PX, py + p1.y * GRID_PX);
        ctx.lineTo(cx - 12, cy);
        ctx.moveTo(cx + 12, cy);
        ctx.lineTo(px + p2.x * GRID_PX, py + p2.y * GRID_PX);
        ctx.stroke();

        ctx.fillStyle = strokeCol;
        ctx.beginPath();
        ctx.arc(cx - 12, cy, 2.5, 0, Math.PI * 2);
        ctx.arc(cx + 12, cy, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = pressed ? '#4ec968' : '#d7a645';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const bridgeY = pressed ? cy : cy - 8;
        ctx.moveTo(cx - 12, bridgeY);
        ctx.lineTo(cx + 12, bridgeY);
        ctx.stroke();

        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes}${pressed ? ' [ON]' : ''}`, cx, cy + 18);
      } else if (comp.kind === 'potentiometer') {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cx - 18, cy - 8, 36, 16);
        ctx.beginPath();
        ctx.moveTo(cx, cy + 20);
        ctx.lineTo(cx, cy + 8);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(comp.refDes, cx, cy - 12);
      } else if (comp.kind === 'ultrasonic') {
        ctx.fillStyle = '#1b2631';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(px + 10, py + 6, pw - 14, ph - 12);
        ctx.strokeRect(px + 10, py + 6, pw - 14, ph - 12);
        ctx.strokeStyle = '#858585';
        ctx.beginPath();
        ctx.arc(cx - 12, cy, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 22, cy, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '9.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} ${comp.props.distanceCm ?? 42}cm`, cx + 4, py + ph + 10);
      } else if (comp.kind === 'vcc') {
        const p = rotateLocalPoint(1, 2, def.width, def.height, comp.rotation);
        const vx = px + p.x * GRID_PX;
        const vy = py + p.y * GRID_PX;
        ctx.strokeStyle = isSelected ? '#1473e6' : '#e05555';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.lineTo(vx, vy - 16);
        ctx.moveTo(vx - 9, vy - 16);
        ctx.lineTo(vx + 9, vy - 16);
        ctx.stroke();
        ctx.fillStyle = '#e05555';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`+${comp.props.voltage ?? 5}V`, vx, vy - 21);
      } else if (comp.kind === 'gnd') {
        const p = rotateLocalPoint(1, 0, def.width, def.height, comp.rotation);
        const gx0 = px + p.x * GRID_PX;
        const gy0 = py + p.y * GRID_PX;
        ctx.strokeStyle = isSelected ? '#005fb8' : '#334155';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(gx0, gy0);
        ctx.lineTo(gx0, gy0 + 10);
        ctx.moveTo(gx0 - 10, gy0 + 10);
        ctx.lineTo(gx0 + 10, gy0 + 10);
        ctx.moveTo(gx0 - 6, gy0 + 15);
        ctx.lineTo(gx0 + 6, gy0 + 15);
        ctx.moveTo(gx0 - 2, gy0 + 20);
        ctx.lineTo(gx0 + 2, gy0 + 20);
        ctx.stroke();
      } else if (comp.kind === 'battery_9v') {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(cx - 6, cy);
        ctx.moveTo(cx + 6, cy);
        ctx.lineTo(px + pw, cy);
        ctx.moveTo(cx - 6, cy - 14);
        ctx.lineTo(cx - 6, cy + 14);
        ctx.moveTo(cx + 6, cy - 7);
        ctx.lineTo(cx + 6, cy + 7);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} 9V`, cx, cy - 18);
      } else if (comp.kind === 'inductor') {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(cx - 24, cy);
        for (let i = 0; i < 4; i++) {
          ctx.arc(cx - 18 + i * 12, cy, 6, Math.PI, 0, false);
        }
        ctx.lineTo(px + pw, cy);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} ${comp.props.inductanceMh ?? 10}mH`, cx, cy - 12);
      } else if (comp.kind === 'zener_diode') {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(cx - 9, cy);
        ctx.moveTo(cx + 9, cy);
        ctx.lineTo(px + pw, cy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy - 9);
        ctx.lineTo(cx - 9, cy + 9);
        ctx.lineTo(cx + 9, cy);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + 5, cy - 11);
        ctx.lineTo(cx + 9, cy - 9);
        ctx.lineTo(cx + 9, cy + 9);
        ctx.lineTo(cx + 13, cy + 11);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} ${comp.props.breakdownV ?? 5.1}V`, cx, cy + 20);
      } else if (comp.kind === 'crystal') {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(cx - 10, cy);
        ctx.moveTo(cx + 10, cy);
        ctx.lineTo(px + pw, cy);
        ctx.moveTo(cx - 10, cy - 10);
        ctx.lineTo(cx - 10, cy + 10);
        ctx.moveTo(cx + 10, cy - 10);
        ctx.lineTo(cx + 10, cy + 10);
        ctx.stroke();
        ctx.strokeRect(cx - 5, cy - 12, 10, 24);
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} ${comp.props.freqMHz ?? 16}MHz`, cx, cy - 16);
      } else if (comp.kind === 'fuse') {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(cx - 16, cy);
        ctx.moveTo(cx + 16, cy);
        ctx.lineTo(px + pw, cy);
        ctx.stroke();
        ctx.strokeRect(cx - 16, cy - 7, 32, 14);
        ctx.beginPath();
        ctx.moveTo(cx - 16, cy);
        ctx.bezierCurveTo(cx - 6, cy - 8, cx + 6, cy + 8, cx + 16, cy);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(comp.refDes, cx, cy - 11);
      } else if (
        comp.kind === 'npn_transistor' ||
        comp.kind === 'pnp_transistor' ||
        comp.kind === 'nmos_fet'
      ) {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx + 4, cy, 20, 0, Math.PI * 2);
        ctx.stroke();
        // Base/Gate line
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(cx - 4, cy);
        ctx.moveTo(cx - 4, cy - 12);
        ctx.lineTo(cx - 4, cy + 12);
        // Collector/Drain & Emitter/Source
        ctx.moveTo(cx - 4, cy - 6);
        ctx.lineTo(px + 3 * GRID_PX, py);
        ctx.moveTo(cx - 4, cy + 6);
        ctx.lineTo(px + 3 * GRID_PX, py + ph);
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(comp.refDes, cx + 26, cy + 4);
      } else if (comp.kind === 'opamp') {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px + 10, py + 6);
        ctx.lineTo(px + 10, py + ph - 6);
        ctx.lineTo(px + pw - 10, cy);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('+', px + 14, py + GRID_PX + 3);
        ctx.fillText('-', px + 14, py + 3 * GRID_PX + 3);
        ctx.fillText(comp.refDes, cx - 8, cy + 3);
      } else if (comp.kind === 'neopixel_ring') {
        const powered = comp.id ? Boolean(sim.displayPowered[comp.id]) : false;
        ctx.fillStyle = '#1f2328';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx + 8, cy, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f9fafb';
        ctx.beginPath();
        ctx.arc(cx + 8, cy, 16, 0, Math.PI * 2);
        ctx.fill();
        const hues = ['#ef4444', '#f59e0b', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + (powered ? sim.simTimeMs * 0.004 : 0);
          ctx.fillStyle = powered ? hues[i] : '#4b5563';
          ctx.beginPath();
          ctx.arc(cx + 8 + Math.cos(a) * 25, cy + Math.sin(a) * 25, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = labelCol;
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${comp.refDes} NeoPixel`, cx + 8, py + ph + 10);
      } else {
        // Clean module box for Timer 555, Relay, Stepper, DHT22, PIR, RTC, MPU6050, Joystick, Encoder, Keypad, SD
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(px + 8, py + 4, pw - 14, ph - 8);
        ctx.strokeRect(px + 8, py + 4, pw - 14, ph - 8);

        ctx.fillStyle = '#475569';
        ctx.font = '9px Consolas, monospace';
        def.pins.forEach((p) => {
          const local = rotateLocalPoint(p.dx, p.dy, def.width, def.height, comp.rotation);
          const lx = px + local.x * GRID_PX;
          const ly = py + local.y * GRID_PX;
          ctx.textAlign = p.side === 'right' ? 'right' : 'left';
          ctx.fillText(p.name, p.side === 'right' ? lx - 10 : lx + 12, ly + 3);
        });

        ctx.fillStyle = labelCol;
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(comp.refDes, cx + 6, cy - 4);
        ctx.font = '9px Segoe UI, sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText(def.name.split(' ')[0], cx + 6, cy + 10);
      }

      if (isArbitraryAngle) {
        ctx.restore();
      }
      if (isMirrored) {
        ctx.restore();
      }

      // Draw pins & MCU pin headers/labels for all 4 sides
      for (const pin of def.pins) {
        const dx = isMirrored ? def.width - pin.dx : pin.dx;
        const local = rotateLocalPoint(dx, pin.dy, def.width, def.height, comp.rotation);
        const pinPx = px + local.x * GRID_PX;
        const pinPy = py + local.y * GRID_PX;

        if (schematicStyle !== 'ieee' && def.category === 'MCU') {
          const effSide =
            comp.rotation === 0
              ? pin.side
              : pin.side;
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(pinPx, pinPy);
          if (effSide === 'left') ctx.lineTo(pinPx + 8, pinPy);
          else if (effSide === 'right') ctx.lineTo(pinPx - 8, pinPy);
          else if (effSide === 'top') ctx.lineTo(pinPx, pinPy + 6);
          else ctx.lineTo(pinPx, pinPy - 6);
          ctx.stroke();

          ctx.fillStyle = '#f1f5f9';
          ctx.font = 'bold 8.5px Consolas, monospace';
          if (effSide === 'left') {
            ctx.textAlign = 'left';
            ctx.fillText(pin.name, pinPx + 11, pinPy + 3);
          } else if (effSide === 'right') {
            ctx.textAlign = 'right';
            ctx.fillText(pin.name, pinPx - 11, pinPy + 3);
          } else if (effSide === 'top') {
            ctx.textAlign = 'center';
            ctx.fillText(pin.name, pinPx, pinPy + 16);
          } else {
            ctx.textAlign = 'center';
            ctx.fillText(pin.name, pinPx, pinPy - 11);
          }
        }

        const mcuHigh = comp.id ? sim.mcuPins[comp.id]?.[pin.id] : undefined;
        if (
          comp.kind === 'breadboard' ||
          comp.kind === 'breadboard_half' ||
          comp.kind === 'breadboard_mini'
        ) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(pinPx - 2.6, pinPy - 2.6, 5.2, 5.2);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 0.7;
          ctx.strokeRect(pinPx - 2.6, pinPy - 2.6, 5.2, 5.2);
        } else {
          ctx.fillStyle =
            mcuHigh === true ? '#4ec968' : mcuHigh === false ? '#555555' : '#d4a843';
          ctx.beginPath();
          ctx.arc(pinPx, pinPy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (showHeatmap && !ghost && comp.id) {
        const iMa = Math.abs(sim.componentCurrentsMa?.[comp.id] ?? 0);
        const pMw = Math.abs(sim.componentPowerMw?.[comp.id] ?? 0);
        if (iMa > 0.05 || pMw > 0.1) {
          const hotColor =
            iMa >= 250 || pMw >= 500
              ? 'rgba(239, 68, 68, 0.28)'
              : iMa >= 15 || pMw >= 40
              ? 'rgba(245, 158, 11, 0.24)'
              : 'rgba(56, 189, 248, 0.20)';
          const borderCol =
            iMa >= 250 || pMw >= 500
              ? '#ef4444'
              : iMa >= 15 || pMw >= 40
              ? '#f59e0b'
              : '#38bdf8';
          ctx.fillStyle = hotColor;
          ctx.strokeStyle = borderCol;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(px - 3, py - 3, pw + 6, ph + 6, 5);
          ctx.fill();
          ctx.stroke();

          const heatTxt = `${iMa >= 1000 ? `${(iMa / 1000).toFixed(2)}A` : `${iMa.toFixed(1)}mA`} · ${pMw >= 1000 ? `${(pMw / 1000).toFixed(2)}W` : `${pMw.toFixed(0)}mW`}`;
          ctx.font = 'bold 10px "JetBrains Mono", Consolas, monospace';
          const hw = ctx.measureText(heatTxt).width + 10;
          ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.95)';
          ctx.beginPath();
          ctx.roundRect(cx - hw / 2, py - 21, hw, 15, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = borderCol;
          ctx.textAlign = 'center';
          ctx.fillText(heatTxt, cx, py - 10.5);
        }
      }

      const customName = typeof comp.props.customName === 'string' ? comp.props.customName.trim() : '';
      if (customName && !ghost) {
        const hasBottomPins = def.pins.some((p) => {
          const rp = rotateLocalPoint(p.dx, p.dy, def.width, def.height, comp.rotation);
          return rp.y >= size.height - 0.4;
        });
        ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
        const tw = ctx.measureText(customName).width;
        const bx = cx - tw / 2 - 6;
        const by = hasBottomPins ? py - 28 : py + ph + 10;
        ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.94)' : 'rgba(255, 255, 255, 0.96)';
        ctx.strokeStyle = isSelected ? '#007acc' : isDark ? '#475569' : '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, tw + 12, 16, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a';
        ctx.textAlign = 'center';
        ctx.fillText(customName, cx, by + 11.5);
      }

      ctx.restore();
    };

    for (const comp of components) {
      if (isBreadboardKind(comp.kind)) drawComponent(comp, false);
    }
    for (const comp of components) {
      if (!isBreadboardKind(comp.kind)) drawComponent(comp, false);
    }

    if (tool === 'place' && placingKind) {
      drawComponent(
        {
          refDes: 'NEW',
          kind: placingKind,
          x: hoverGrid.x,
          y: hoverGrid.y,
          rotation: placingRotation,
          props: COMPONENT_LIBRARY[placingKind].defaultProps,
        },
        true
      );
    }

    // Live node voltage badges with collision-free placement
    if ((showNodeVoltages || tool === 'probe') && sim.pinVoltages) {
      ctx.font = 'bold 12px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const seenPts = new Set<string>();
      const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
      const overlaps = (ax: number, ay: number, aw: number, ah: number) =>
        placedBoxes.some(
          (b) => ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y
        );
      const candidates = [
        [0, -17],
        [0, 17],
        [0, -37],
        [0, 37],
        [34, -17],
        [-34, -17],
        [34, 17],
        [-34, 17],
        [0, -57],
        [0, 57],
      ];

      for (const comp of components) {
        const def = COMPONENT_LIBRARY[comp.kind];
        for (const pin of def.pins) {
          const v = sim.pinVoltages[`${comp.id}:${pin.id}`];
          if (v === undefined) continue;
          const pos = getPinWorldGridPos(comp, pin.id);
          if (!pos) continue;
          const ptKey = `${pos.x},${pos.y}`;
          if (seenPts.has(ptKey)) continue;
          seenPts.add(ptKey);

          const pinX = pos.x * GRID_PX;
          const pinY = pos.y * GRID_PX;
          const txt = `${v.toFixed(2)}V`;
          const bw = ctx.measureText(txt).width + 12;
          const bh = 19;

          let bx = pinX;
          let by = pinY - 17;
          for (const [ox, oy] of candidates) {
            const tx = pinX + ox;
            const ty = pinY + oy;
            if (!overlaps(tx - bw / 2 - 2, ty - bh / 2 - 2, bw + 4, bh + 4)) {
              bx = tx;
              by = ty;
              break;
            }
          }
          placedBoxes.push({ x: bx - bw / 2 - 2, y: by - bh / 2 - 2, w: bw + 4, h: bh + 4 });

          if (Math.hypot(bx - pinX, by - pinY) > 17) {
            ctx.strokeStyle = v > 2.0 ? 'rgba(59, 130, 246, 0.55)' : 'rgba(148, 163, 184, 0.5)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(pinX, pinY);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }

          ctx.fillStyle = isDark
            ? v > 2.0
              ? 'rgba(30, 58, 138, 0.94)'
              : 'rgba(30, 41, 59, 0.94)'
            : v > 2.0
            ? '#eff6ff'
            : '#f8fafc';
          ctx.strokeStyle = v > 2.0 ? '#3b82f6' : isDark ? '#475569' : '#94a3b8';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isDark ? (v > 2.0 ? '#bfdbfe' : '#f1f5f9') : v > 2.0 ? '#1d4ed8' : '#1e293b';
          ctx.fillText(txt, bx, by + 0.5);
        }
      }
      ctx.textBaseline = 'alphabetic';
    }

    // Magnetic pin snap target ring (world space)
    if (interactive && hoveredPin) {
      const hx = hoveredPin.pos.x * GRID_PX;
      const hy = hoveredPin.pos.y * GRID_PX;
      ctx.strokeStyle = tool === 'probe' ? '#d97706' : '#1473e6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Measure ruler overlay
    if (measureRange) {
      const ax = measureRange.a.x * GRID_PX;
      const ay = measureRange.a.y * GRID_PX;
      const bx = measureRange.b.x * GRID_PX;
      const by = measureRange.b.y * GRID_PX;
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(ax, ay, 4, 0, Math.PI * 2);
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();

      const dx = Math.abs(measureRange.b.x - measureRange.a.x);
      const dy = Math.abs(measureRange.b.y - measureRange.a.y);
      const distGrid = Math.hypot(dx, dy);
      const distMm = distGrid * 2.54;
      const label = `${distMm.toFixed(1)} mm (${distGrid.toFixed(1)}g · Δ${dx},${dy})`;
      ctx.font = 'bold 10px "JetBrains Mono", Consolas, monospace';
      const lw = ctx.measureText(label).width + 14;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2 - 14;
      ctx.fillStyle = isDark ? '#1e2127' : '#ffffff';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(mx - lw / 2, my - 10, lw, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isDark ? '#fde68a' : '#92400e';
      ctx.textAlign = 'center';
      ctx.fillText(label, mx, my + 2.5);
      ctx.restore();
    }

    // Lasso selection polygon
    if (lassoPoints && lassoPoints.length >= 2) {
      ctx.fillStyle = 'rgba(0, 95, 184, 0.12)';
      ctx.strokeStyle = '#005fb8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      lassoPoints.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x * GRID_PX, pt.y * GRID_PX);
        else ctx.lineTo(pt.x * GRID_PX, pt.y * GRID_PX);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();

    if (interactive) {
      // Un-zoomed 1:1 pin hover tooltip (always readable regardless of canvas zoom)
      if (hoveredPin) {
        const hxScreen = viewPan.x + hoveredPin.pos.x * GRID_PX * viewZoom;
        const hyScreen = viewPan.y + hoveredPin.pos.y * GRID_PX * viewZoom;
        const pinV = sim.pinVoltages?.[`${hoveredPin.componentId}:${hoveredPin.pinId}`];
        const logicStr = pinV === undefined ? '' : pinV > 2.0 ? ' · HIGH' : ' · LOW';
        const tipText =
          pinV !== undefined
            ? `${hoveredPin.refDes}.${hoveredPin.pinName} · ${hoveredPin.pinType} · ${pinV.toFixed(2)}V${logicStr}`
            : `${hoveredPin.refDes}.${hoveredPin.pinName} · ${hoveredPin.pinType}`;
        ctx.save();
        ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
        const tipW = Math.max(120, ctx.measureText(tipText).width + 26);
        const tx = Math.min(w - tipW - 8, Math.max(28, hxScreen + 12));
        const ty = Math.max(26, hyScreen - 24);
        ctx.fillStyle = isDark ? 'rgba(23, 24, 28, 0.96)' : 'rgba(255, 255, 255, 0.97)';
        ctx.strokeStyle = isDark ? '#32363f' : '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(tx, ty, tipW, 22, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = hoveredPin.pinColor;
        ctx.beginPath();
        ctx.arc(tx + 10, ty + 11, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isDark ? '#f4f6f9' : '#0f172a';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tipText, tx + 18, ty + 11);
        ctx.restore();
      }

      // Un-zoomed 1:1 wire connection tooltip
      if (hoveredWire && !hoveredPin) {
        const nets = extractNetlist(components, wires);
        const startPt = hoveredWire.points[0];
        const endPt = hoveredWire.points[hoveredWire.points.length - 1];
        const matchingNet = nets.find((n) =>
          n.pins.some((p) => {
            const comp = components.find((c) => c.id === p.componentId);
            if (!comp) return false;
            const pos = getPinWorldGridPos(comp, p.pinId);
            return pos && hoveredWire.points.some((wp) => wp.x === pos.x && wp.y === pos.y);
          })
        );
        const netName = hoveredWire.name || matchingNet?.name || 'Unassigned';
        const pinsStr = matchingNet
          ? matchingNet.pins.map((p) => `${p.refDes}.${p.pinId}`).slice(0, 4).join(' ↔ ')
          : `(${startPt.x},${startPt.y}) → (${endPt.x},${endPt.y})`;
        const volt = matchingNet ? sim.netVoltages[matchingNet.name] : undefined;
        const line1 = `${netName}${volt !== undefined ? `  ·  ${volt.toFixed(2)}V` : ''}`;
        const line2 = pinsStr;

        ctx.save();
        ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
        const boxW = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 20;
        const sx = viewPan.x + hoverGrid.x * GRID_PX * viewZoom;
        const sy = viewPan.y + hoverGrid.y * GRID_PX * viewZoom;
        const tx = Math.min(w - boxW - 8, Math.max(28, sx + 12));
        const ty = Math.max(26, sy - 42);
        ctx.fillStyle = isDark ? 'rgba(24, 24, 27, 0.96)' : 'rgba(255, 255, 255, 0.96)';
        ctx.strokeStyle = isDark ? '#3f3f46' : '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(tx, ty, boxW, 36, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isDark ? '#60a5fa' : '#005fb8';
        ctx.textAlign = 'left';
        ctx.fillText(line1, tx + 9, ty + 14);
        ctx.fillStyle = isDark ? '#a1a1aa' : '#57606a';
        ctx.font = '10.5px "JetBrains Mono", Consolas, monospace';
        ctx.fillText(line2, tx + 9, ty + 28);
        ctx.restore();
      }

      drawCanvasRulers({
        ctx,
        width: w,
        height: h,
        panX: viewPan.x,
        panY: viewPan.y,
        zoom: viewZoom,
        pixelsPerUnit: GRID_PX,
        unitLabel: 'grid',
        cursorWorld: hoverGrid,
        dark: theme === 'dark',
      });
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w <= 0 || h <= 0) return;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    renderScene(ctx, w, h, pan, zoom, true);
    const lv = lastVpRef.current;
    if (lv.panX !== pan.x || lv.panY !== pan.y || lv.zoom !== zoom || lv.canvasW !== w || lv.canvasH !== h) {
      lastVpRef.current = { panX: pan.x, panY: pan.y, zoom, canvasW: w, canvasH: h };
      onViewportChange?.(lastVpRef.current);
    }

    if (captureRef) {
      captureRef.current = () => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const c of components) {
          const def = COMPONENT_LIBRARY[c.kind];
          const sz = getRotatedSize(def.width, def.height, c.rotation);
          minX = Math.min(minX, c.x);
          minY = Math.min(minY, c.y);
          maxX = Math.max(maxX, c.x + sz.width);
          maxY = Math.max(maxY, c.y + sz.height);
        }
        for (const wr of wires) {
          for (const pt of wr.points) {
            minX = Math.min(minX, pt.x);
            minY = Math.min(minY, pt.y);
            maxX = Math.max(maxX, pt.x);
            maxY = Math.max(maxY, pt.y);
          }
        }
        if (!Number.isFinite(minX)) {
          minX = 0;
          minY = 0;
          maxX = 30;
          maxY = 20;
        }
        const pad = 2.0;
        const worldW = Math.max(10, maxX - minX + pad * 2) * GRID_PX;
        const worldH = Math.max(8, maxY - minY + pad * 2) * GRID_PX;
        const outW = 1400;
        const outH = Math.max(520, Math.min(1000, Math.round((outW * worldH) / worldW)));
        const off = document.createElement('canvas');
        off.width = outW;
        off.height = outH;
        const offCtx = off.getContext('2d');
        if (!offCtx) return '';
        const fitZoom = Math.min(outW / worldW, outH / worldH);
        const fitPanX = (outW - worldW * fitZoom) / 2 - (minX - pad) * GRID_PX * fitZoom;
        const fitPanY = (outH - worldH * fitZoom) / 2 - (minY - pad) * GRID_PX * fitZoom;
        renderScene(offCtx, outW, outH, { x: fitPanX, y: fitPanY }, fitZoom, false);
        return off.toDataURL('image/png');
      };
    }
  }, [
    components,
    wires,
    pan,
    zoom,
    hoverGrid,
    hoveredPin,
    hoveredWire,
    wireDraft,
    lassoPoints,
    tool,
    placingKind,
    placingRotation,
    selectedId,
    selectedIds,
    sim,
    showGrid,
    gridStyle,
    showNodeVoltages,
    showHeatmap,
    theme,
    board,
    measureRange,
    resizeTick,
    nets,
  ]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || e.button === 2 || (e.button === 0 && e.altKey)) {
      setPanning({
        startX: e.clientX,
        startY: e.clientY,
        origPan: pan,
        button: e.button,
        moved: false,
      });
      return;
    }

    const exact = screenToExactGrid(e.clientX, e.clientY);
    const g = { x: Math.round(exact.x), y: Math.round(exact.y) };
    const snapPin = findNearestPin(exact, 0.65, tool === 'select' && wireDraft.length === 0);

    if (tool === 'measure') {
      setMeasureRange({ a: g, b: g, active: true });
      return;
    }

    if (tool === 'lasso' || (tool === 'select' && e.shiftKey)) {
      const hitSelectedComp = hitTestComponent(g.x, g.y);
      const hitSelectedWire = hitTestWire(exact.x, exact.y);
      if (
        (hitSelectedComp && selectedIds.includes(hitSelectedComp.id)) ||
        (hitSelectedWire && selectedIds.includes(hitSelectedWire.id))
      ) {
        onDragStartSnapshot?.();
        setDraggingSelection({ lastGrid: g });
        return;
      }
      setLassoPoints([exact]);
      return;
    }

    if (tool === 'place' && placingKind) {
      onPlaceComponent(placingKind, g.x, g.y, placingRotation);
      return;
    }

    // Magnetic node-to-node wiring: works in Wire mode OR when clicking a pin directly!
    if (tool === 'wire' || wireDraft.length > 0 || (tool === 'select' && snapPin)) {
      const targetPt = snapPin ? snapPin.pos : g;
      if (wireDraft.length === 0) {
        setWireDraft([targetPt]);
        setPullingWire(Boolean(snapPin));
      } else {
        setPullingWire(false);
        const last = wireDraft[wireDraft.length - 1];
        if (last.x === targetPt.x && last.y === targetPt.y) {
          if (wireDraft.length >= 2) onAddWire(wireDraft);
          setWireDraft([]);
          return;
        }
        const segment = makeOrthogonalPath(last, targetPt);
        const fullPts = [...wireDraft, ...segment.slice(1)];
        if (snapPin) {
          onAddWire(fullPts);
          setWireDraft([]);
        } else {
          setWireDraft(fullPts);
        }
      }
      return;
    }

    // Pull existing wire endpoint to resize/reroute it in Select mode
    if (tool === 'select' && !snapPin) {
      for (let i = wires.length - 1; i >= 0; i--) {
        const w = wires[i];
        if (w.points.length < 2) continue;
        const pStart = w.points[0];
        const pEnd = w.points[w.points.length - 1];
        if (Math.hypot(pStart.x - exact.x, pStart.y - exact.y) <= 0.45) {
          onDragStartSnapshot?.();
          onSelect(w.id);
          setDraggingWireEnd({ wireId: w.id, end: 'start', origPoints: w.points });
          return;
        }
        if (Math.hypot(pEnd.x - exact.x, pEnd.y - exact.y) <= 0.45) {
          onDragStartSnapshot?.();
          onSelect(w.id);
          setDraggingWireEnd({ wireId: w.id, end: 'end', origPoints: w.points });
          return;
        }
      }
    }

    const hitComp = hitTestComponent(g.x, g.y);
    if (hitComp) {
      if (sim.running) {
        if (hitComp.kind === 'button' || hitComp.kind === 'button_4pin') {
          setPressedButtonId(hitComp.id);
          onToggleButton(hitComp.id, true);
          return;
        }
        if (hitComp.kind === 'slide_switch' || hitComp.kind === 'toggle_switch') {
          onToggleSwitch?.(hitComp.id);
          return;
        }
        if (hitComp.kind === 'keypad_4x4') {
          const def = COMPONENT_LIBRARY[hitComp.kind];
          const rx = exact.x * GRID_PX;
          const ry = exact.y * GRID_PX;
          const px = hitComp.x * GRID_PX;
          const py = hitComp.y * GRID_PX;
          const pw = def.width * GRID_PX;
          const ph = def.height * GRID_PX;
          const gridX = px + 36;
          const gridY = py + 16;
          const gridW = pw - 48;
          const gridH = ph - 32;
          if (rx >= gridX && rx <= gridX + gridW && ry >= gridY && ry <= gridY + gridH) {
            const col = Math.min(3, Math.max(0, Math.floor(((rx - gridX) / gridW) * 4)));
            const row = Math.min(3, Math.max(0, Math.floor(((ry - gridY) / gridH) * 4)));
            setPressedKeypadId(hitComp.id);
            onKeypadPress?.(hitComp.id, { row, col });
            return;
          }
        }
        return;
      }

      if (selectedIds.length > 1 && selectedIds.includes(hitComp.id)) {
        onDragStartSnapshot?.();
        setDraggingSelection({ lastGrid: g });
        return;
      }
      onSelect(hitComp.id);
      onDragStartSnapshot?.();
      setDraggingComp({
        id: hitComp.id,
        offsetX: g.x - hitComp.x,
        offsetY: g.y - hitComp.y,
      });
      return;
    }

    const hitWire = hitTestWire(g.x, g.y);
    if (tool === 'probe') {
      if (hoveredPin) {
        const pinV = sim.pinVoltages?.[`${hoveredPin.componentId}:${hoveredPin.pinId}`];
        onPinProbe?.(`${hoveredPin.refDes}.${hoveredPin.pinName}`, pinV);
        return;
      }
      if (hitWire) {
        const nets = extractNetlist(components, wires);
        const matchingNet = nets.find((n) =>
          n.pins.some((p) => {
            const comp = components.find((c) => c.id === p.componentId);
            if (!comp) return false;
            const pos = getPinWorldGridPos(comp, p.pinId);
            return pos && hitWire.points.some((wp) => wp.x === pos.x && wp.y === pos.y);
          })
        );
        const volt = matchingNet ? sim.netVoltages[matchingNet.name] : undefined;
        onPinProbe?.(hitWire.name || matchingNet?.name || 'Wire', volt, matchingNet?.name);
        return;
      }
    }
    if (hitWire) {
      if (selectedIds.length > 1 && selectedIds.includes(hitWire.id)) {
        onDragStartSnapshot?.();
        setDraggingSelection({ lastGrid: g });
        return;
      }
      onSelect(hitWire.id);
      return;
    }

    onSelect(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (panning) {
      const dx = e.clientX - panning.startX;
      const dy = e.clientY - panning.startY;
      setPanning({ ...panning, moved: panning.moved || Math.hypot(dx, dy) > 4 });
      setPan({
        x: panning.origPan.x + dx,
        y: panning.origPan.y + dy,
      });
      return;
    }

    const exact = screenToExactGrid(e.clientX, e.clientY);
    const g = { x: Math.round(exact.x), y: Math.round(exact.y) };
    setHoverGrid(g);
    setHoveredPin(findNearestPin(exact, 0.65, tool === 'select' && wireDraft.length === 0));
    setHoveredWire(hitTestWire(exact.x, exact.y));

    if (measureRange?.active) {
      setMeasureRange((prev) => (prev ? { ...prev, b: g } : null));
      return;
    }

    if (lassoPoints) {
      setLassoPoints((prev) => (prev ? [...prev, exact] : [exact]));
      return;
    }

    if (draggingWireEnd) {
      const snapTarget = findNearestPin(exact)?.pos ?? g;
      const pts = draggingWireEnd.origPoints;
      if (draggingWireEnd.end === 'end') {
        const anchor = pts.length >= 2 ? pts[pts.length - 2] : pts[0];
        const seg = makeOrthogonalPath(anchor, snapTarget);
        onUpdateWirePoints?.(draggingWireEnd.wireId, [...pts.slice(0, -1), ...seg.slice(1)]);
      } else {
        const anchor = pts.length >= 2 ? pts[1] : pts[pts.length - 1];
        const seg = makeOrthogonalPath(snapTarget, anchor);
        onUpdateWirePoints?.(draggingWireEnd.wireId, [...seg.slice(0, -1), ...pts.slice(1)]);
      }
      return;
    }

    if (draggingSelection) {
      const dx = g.x - draggingSelection.lastGrid.x;
      const dy = g.y - draggingSelection.lastGrid.y;
      if (dx !== 0 || dy !== 0) {
        onMoveSelection?.(dx, dy);
        setDraggingSelection({ lastGrid: g });
      }
      return;
    }

    if (draggingComp) {
      onMoveComponent(draggingComp.id, g.x - draggingComp.offsetX, g.y - draggingComp.offsetY);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (measureRange?.active) {
      setMeasureRange((prev) => (prev ? { ...prev, active: false } : null));
      return;
    }
    if (panning && panning.button === 2 && !panning.moved) {
      const exact = screenToExactGrid(e.clientX, e.clientY);
      const hitWire = hitTestWire(exact.x, exact.y);
      if (hitWire) {
        const nets = extractNetlist(components, wires);
        const matchingNet =
          nets.find((n) =>
            n.pins.some((p) => {
              const comp = components.find((c) => c.id === p.componentId);
              if (!comp) return false;
              const pos = getPinWorldGridPos(comp, p.pinId);
              return pos && hitWire.points.some((wp) => wp.x === pos.x && wp.y === pos.y);
            })
          ) ?? null;
        onSelect(hitWire.id);
        onWireContextMenu?.(hitWire, e.clientX, e.clientY, matchingNet);
      }
    }
    setPanning(null);
    setDraggingComp(null);
    setDraggingSelection(null);
    setDraggingWireEnd(null);
    if (pullingWire && wireDraft.length >= 1) {
      setPullingWire(false);
      const exact = screenToExactGrid(e.clientX, e.clientY);
      const endPin = findNearestPin(exact);
      const startPt = wireDraft[0];
      if (endPin && (endPin.pos.x !== startPt.x || endPin.pos.y !== startPt.y)) {
        const last = wireDraft[wireDraft.length - 1];
        const segment = makeOrthogonalPath(last, endPin.pos);
        onAddWire([...wireDraft, ...segment.slice(1)]);
        setWireDraft([]);
        return;
      }
    }
    setPullingWire(false);
    if (lassoPoints && lassoPoints.length >= 3) {
      const hits: string[] = [];
      for (const c of components) {
        const def = COMPONENT_LIBRARY[c.kind];
        const size = getRotatedSize(def.width, def.height, c.rotation);
        const center = { x: c.x + size.width / 2, y: c.y + size.height / 2 };
        if (pointInPolygon(center, lassoPoints)) {
          hits.push(c.id);
        }
      }
      for (const w of wires) {
        if (w.points.some((pt) => pointInPolygon(pt, lassoPoints))) {
          hits.push(w.id);
        }
      }
      onSelectMany?.(hits);
      if (hits.length === 1) onSelect(hits[0]);
      else if (hits.length === 0) onSelect(null);
    }
    setLassoPoints(null);
    if (pressedButtonId) {
      onToggleButton(pressedButtonId, false);
      setPressedButtonId(null);
    }
    if (pressedKeypadId) {
      onKeypadPress?.(pressedKeypadId, null);
      setPressedKeypadId(null);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (wireDraft.length >= 2) {
      onAddWire(wireDraft);
      setWireDraft([]);
      return;
    }
    const pt = screenToExactGrid(e.clientX, e.clientY);
    const hit = hitTestComponent(pt.x, pt.y);
    if (hit) {
      onSelect(hit.id);
      onOpenProperties?.();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.min(3.5, Math.max(0.25, zoom * factor));
      setPan({
        x: mx - ((mx - pan.x) / zoom) * nextZoom,
        y: my - ((my - pan.y) / zoom) * nextZoom,
      });
      setZoom(nextZoom);
    } else {
      setPan((p) => ({
        x: p.x - (e.shiftKey ? e.deltaY : e.deltaX) * 0.6,
        y: p.y - (e.shiftKey ? 0 : e.deltaY) * 0.6,
      }));
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        style={{ cursor: panning ? 'grabbing' : tool === 'lasso' ? 'crosshair' : undefined }}
        className="block w-full h-full cursor-crosshair"
      />
    </div>
  );
};
