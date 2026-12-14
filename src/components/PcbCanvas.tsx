import React, { useEffect, useRef, useState } from 'react';
import { drawCanvasRulers } from './canvasRulers';
import { getFootprintPadsWorld } from '../engine/pcbEngine';
import { COMPONENT_LIBRARY, getRotatedSize } from '../library/components';
import type {
  BoardOutline,
  DrcViolation,
  Net,
  PcbFootprint,
  PcbLayer,
  PcbTrace,
  Point,
  RatsnestLine,
  SimulationSnapshot,
} from '../types/eda';

const MM_TO_PX = 6; // base scale at zoom 1.0

export type PcbTool = 'select' | 'route';

interface PcbCanvasProps {
  board: BoardOutline;
  footprints: PcbFootprint[];
  traces: PcbTrace[];
  nets: Net[];
  ratsnest: RatsnestLine[];
  drcViolations: DrcViolation[];
  tool: PcbTool;
  activeLayer: PcbLayer;
  traceWidthMm: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMoveFootprint: (componentId: string, xMm: number, yMm: number) => void;
  onAddTrace: (netName: string, layer: PcbLayer, widthMm: number, points: Point[]) => void;
  onStatusChange?: (posMm: Point, zoom: number) => void;
  zoomAction?: { type: 'in' | 'out' | 'reset'; seq: number } | null;
  sim?: SimulationSnapshot;
  onOpenProperties?: () => void;
  captureRef?: React.MutableRefObject<(() => string) | null>;
  onViewportChange?: (vp: { panX: number; panY: number; zoom: number; canvasW: number; canvasH: number }) => void;
}

export const PcbCanvas: React.FC<PcbCanvasProps> = ({
  board,
  footprints,
  traces,
  nets,
  ratsnest,
  drcViolations,
  tool,
  activeLayer,
  traceWidthMm,
  selectedId,
  onSelect,
  onMoveFootprint,
  onAddTrace,
  onStatusChange,
  zoomAction,
  sim,
  onOpenProperties,
  captureRef,
  onViewportChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastVpRef = useRef({ panX: 0, panY: 0, zoom: 0, canvasW: 0, canvasH: 0 });
  const [animTick, setAnimTick] = useState(0);
  const [resizeTick, setResizeTick] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setResizeTick((t) => (t + 1) % 1000000));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!sim?.running) return;
    let rafId = 0;
    let lastTs = 0;
    const step = (ts: number) => {
      if (ts - lastTs >= 32) {
        lastTs = ts;
        setAnimTick((t) => (t + 1) % 1000000);
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [sim?.running]);

  const [pan, setPan] = useState<Point>({ x: 80, y: 50 });
  const [zoom, setZoom] = useState<number>(1.15);
  const [hoverMm, setHoverMm] = useState<Point>({ x: 0, y: 0 });
  const [panning, setPanning] = useState<{ startX: number; startY: number; origPan: Point } | null>(
    null
  );
  const [draggingFp, setDraggingFp] = useState<{
    componentId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const [traceDraft, setTraceDraft] = useState<{ netName: string; points: Point[] } | null>(null);

  const pinToNet = new Map<string, string>();
  for (const n of nets) {
    for (const p of n.pins) {
      pinToNet.set(`${p.componentId}:${p.pinId}`, n.name);
    }
  }

  const screenToMm = (clientX: number, clientY: number): Point => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - pan.x) / (zoom * MM_TO_PX);
    const wy = (sy - pan.y) / (zoom * MM_TO_PX);
    // Snap to 0.5mm grid
    return {
      x: Math.round(wx * 2) / 2,
      y: Math.round(wy * 2) / 2,
    };
  };

  useEffect(() => {
    if (tool !== 'route') setTraceDraft(null);
  }, [tool]);

  useEffect(() => {
    onStatusChange?.(hoverMm, zoom);
  }, [hoverMm, zoom, onStatusChange]);

  useEffect(() => {
    if (!zoomAction) return;
    if (zoomAction.type === 'in') setZoom((z) => Math.min(4.0, z * 1.18));
    else if (zoomAction.type === 'out') setZoom((z) => Math.max(0.35, z * 0.85));
    else {
      setZoom(1.15);
      setPan({ x: 80, y: 50 });
    }
  }, [zoomAction]);

  const renderPcbScene = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    viewPan: Point,
    viewZoom: number,
    interactive: boolean
  ) => {
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(viewPan.x, viewPan.y);
    ctx.scale(viewZoom * MM_TO_PX, viewZoom * MM_TO_PX);

    // Realistic FR-4 Emerald Soldermask PCB Substrate + Copper Ground Plane Pour
    ctx.fillStyle = '#0a3a22';
    ctx.beginPath();
    ctx.roundRect(0, 0, board.widthMm, board.heightMm, 1.5);
    ctx.fill();

    // Inner copper pour zone
    ctx.fillStyle = 'rgba(20, 83, 45, 0.52)';
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.25)';
    ctx.lineWidth = 0.25;
    ctx.fillRect(1.5, 1.5, Math.max(2, board.widthMm - 3.0), Math.max(2, board.heightMm - 3.0));
    ctx.strokeRect(1.5, 1.5, Math.max(2, board.widthMm - 3.0), Math.max(2, board.heightMm - 3.0));

    // Subtle 5mm engineering grid inside board
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 0.08;
    for (let x = 0; x <= board.widthMm; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, board.heightMm);
      ctx.stroke();
    }
    for (let y = 0; y <= board.heightMm; y += 5) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(board.widthMm, y);
      ctx.stroke();
    }

    // M3 Corner Mounting Holes (ENIG Gold Annular Ring)
    const m3Offset = 3.2;
    if (board.widthMm > 14 && board.heightMm > 14) {
      for (const [mx, my] of [
        [m3Offset, m3Offset],
        [board.widthMm - m3Offset, m3Offset],
        [m3Offset, board.heightMm - m3Offset],
        [board.widthMm - m3Offset, board.heightMm - m3Offset],
      ]) {
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(mx, my, 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#07090e';
        ctx.beginPath();
        ctx.arc(mx, my, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Perimeter GND stitching vias (Gold HASL/ENIG)
    for (let vx = 7; vx < board.widthMm - 6; vx += 6) {
      for (const vy of [2.0, board.heightMm - 2.0]) {
        ctx.fillStyle = '#ca8a04';
        ctx.beginPath();
        ctx.arc(vx, vy, 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#07090e';
        ctx.beginPath();
        ctx.arc(vx, vy, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Edge.Cuts milled board outline
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 0.28;
    ctx.beginPath();
    ctx.roundRect(0, 0, board.widthMm, board.heightMm, 1.5);
    ctx.stroke();

    const nowMs = Date.now();

    // Traces (B.Cu cobalt-teal under soldermask, F.Cu bright copper) + Live Simulation Flow Animation
    for (const layer of ['B.Cu', 'F.Cu'] as PcbLayer[]) {
      for (const tr of traces.filter((t) => t.layer === layer)) {
        if (tr.points.length < 2) continue;
        const isSel = tr.id === selectedId;
        const netV = sim?.running ? sim.netVoltages[tr.netName] : undefined;
        const energized = Boolean(sim?.running && netV !== undefined && Math.abs(netV) > 0.35);

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Energized copper glow halo during simulation
        if (energized) {
          ctx.strokeStyle =
            netV! > 3.0 ? 'rgba(250, 204, 21, 0.35)' : 'rgba(56, 189, 248, 0.38)';
          ctx.lineWidth = tr.widthMm + 0.7;
          ctx.beginPath();
          tr.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
        }

        ctx.strokeStyle = isSel
          ? '#fde047'
          : layer === 'F.Cu'
          ? '#16a34a'
          : '#0284c7';
        ctx.lineWidth = tr.widthMm + 0.14;
        ctx.beginPath();
        tr.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        ctx.strokeStyle = isSel
          ? '#fef08a'
          : layer === 'F.Cu'
          ? '#4ade80'
          : '#38bdf8';
        ctx.lineWidth = Math.max(0.15, tr.widthMm * 0.72);
        ctx.beginPath();
        tr.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        // Traveling current/signal pulse animation along PCB trace when simulating
        if (energized) {
          ctx.save();
          ctx.strokeStyle = netV! > 3.0 ? '#fef08a' : '#bae6fd';
          ctx.lineWidth = Math.max(0.18, tr.widthMm * 0.55);
          ctx.setLineDash([1.1, 1.4]);
          ctx.lineDashOffset = -((nowMs * 0.012) % 2.5);
          ctx.beginPath();
          tr.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Active trace draft
    if (tool === 'route' && traceDraft) {
      ctx.strokeStyle = activeLayer === 'F.Cu' ? '#fbbf24' : '#60a5fa';
      ctx.lineWidth = traceWidthMm;
      ctx.lineCap = 'round';
      ctx.setLineDash([0.8, 0.6]);
      ctx.beginPath();
      traceDraft.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.lineTo(hoverMm.x, hoverMm.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Footprints & Pads
    for (const fp of footprints) {
      const def = COMPONENT_LIBRARY[fp.kind];
      const size = getRotatedSize(def.footprint.widthMm, def.footprint.heightMm, fp.rotation);
      const isSel = fp.componentId === selectedId;

      // F.CrtYd (subtle amber) & F.SilkS (crisp white silkscreen) + Realistic Component Package Body
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.lineWidth = 0.1;
      ctx.strokeRect(
        fp.xMm - size.width / 2 - 0.5,
        fp.yMm - size.height / 2 - 0.5,
        size.width + 1.0,
        size.height + 1.0
      );

      // Physical package body inside silkscreen
      const bodyW = Math.max(2, size.width * 0.72);
      const bodyH = Math.max(2, size.height * 0.72);
      ctx.fillStyle =
        fp.kind === 'resistor'
          ? 'rgba(217, 185, 134, 0.85)'
          : fp.kind === 'led' || fp.kind === 'rgb_led'
          ? 'rgba(220, 38, 38, 0.78)'
          : fp.kind === 'capacitor'
          ? 'rgba(180, 83, 9, 0.8)'
          : 'rgba(15, 23, 42, 0.86)';
      ctx.beginPath();
      ctx.roundRect(fp.xMm - bodyW / 2, fp.yMm - bodyH / 2, bodyW, bodyH, 0.6);
      ctx.fill();

      ctx.strokeStyle = isSel ? '#fde047' : '#f8fafc';
      ctx.lineWidth = isSel ? 0.34 : 0.18;
      ctx.strokeRect(
        fp.xMm - size.width / 2,
        fp.yMm - size.height / 2,
        size.width,
        size.height
      );

      // Pin-1 silkscreen orientation dot
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(fp.xMm - size.width / 2 + 1.1, fp.yMm - size.height / 2 + 1.1, 0.45, 0, Math.PI * 2);
      ctx.fill();

      // RefDes label (white silkscreen)
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 2.0px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(fp.refDes, fp.xMm, fp.yMm - size.height / 2 - 1.0);

      // ENIG Gold-plated SMD/THT pads with live voltage glow & pin/net labels
      for (const pad of getFootprintPadsWorld(fp)) {
        const net = pinToNet.get(`${pad.componentId}:${pad.pinId}`);
        const padV = net && sim?.running ? sim.netVoltages[net] : undefined;
        const padHot = Boolean(sim?.running && padV !== undefined && Math.abs(padV) > 0.35);
        ctx.fillStyle = padHot ? '#fde047' : '#eab308';
        ctx.strokeStyle = padHot ? '#fef9c3' : '#a16207';
        ctx.lineWidth = padHot ? 0.14 : 0.08;
        if (pad.shape === 'rect') {
          ctx.fillRect(
            pad.xMm - pad.widthMm / 2,
            pad.yMm - pad.heightMm / 2,
            pad.widthMm,
            pad.heightMm
          );
          ctx.strokeRect(
            pad.xMm - pad.widthMm / 2,
            pad.yMm - pad.heightMm / 2,
            pad.widthMm,
            pad.heightMm
          );
        } else {
          ctx.beginPath();
          ctx.arc(pad.xMm, pad.yMm, pad.widthMm / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Drill hole
        if (pad.drillMm > 0) {
          ctx.fillStyle = '#07090e';
          ctx.beginPath();
          ctx.arc(pad.xMm, pad.yMm, pad.drillMm / 2, 0, Math.PI * 2);
          ctx.fill();
        }

        if (zoom >= 0.9) {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'bold 0.78px ui-monospace, monospace';
          ctx.fillText(net ? `${pad.pinId}:${net}` : pad.pinId, pad.xMm, pad.yMm + 0.25);
        }
      }
    }

    // Ratsnest airwires
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 0.14;
    ctx.setLineDash([0.5, 0.5]);
    for (const r of ratsnest) {
      ctx.beginPath();
      ctx.moveTo(r.from.x, r.from.y);
      ctx.lineTo(r.to.x, r.to.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // DRC violation markers
    for (const v of drcViolations) {
      if (v.xMm === undefined || v.yMm === undefined) continue;
      ctx.strokeStyle = v.severity === 'error' ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.arc(v.xMm, v.yMm, 1.8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    if (interactive) {
      drawCanvasRulers({
        ctx,
        width: w,
        height: h,
        panX: viewPan.x,
        panY: viewPan.y,
        zoom: viewZoom,
        pixelsPerUnit: MM_TO_PX,
        unitLabel: 'mm',
        cursorWorld: hoverMm,
        dark: document.documentElement.dataset.theme === 'dark',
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

    renderPcbScene(ctx, w, h, pan, zoom, true);
    const lv = lastVpRef.current;
    if (lv.panX !== pan.x || lv.panY !== pan.y || lv.zoom !== zoom || lv.canvasW !== w || lv.canvasH !== h) {
      lastVpRef.current = { panX: pan.x, panY: pan.y, zoom, canvasW: w, canvasH: h };
      onViewportChange?.(lastVpRef.current);
    }

    if (captureRef) {
      captureRef.current = () => {
        const padMm = 6;
        let minX = -padMm;
        let minY = -padMm;
        let maxX = board.widthMm + padMm;
        let maxY = board.heightMm + padMm;
        for (const fp of footprints) {
          const def = COMPONENT_LIBRARY[fp.kind];
          const sz = getRotatedSize(def.footprint.widthMm, def.footprint.heightMm, fp.rotation);
          minX = Math.min(minX, fp.xMm - sz.width / 2 - padMm);
          minY = Math.min(minY, fp.yMm - sz.height / 2 - padMm);
          maxX = Math.max(maxX, fp.xMm + sz.width / 2 + padMm);
          maxY = Math.max(maxY, fp.yMm + sz.height / 2 + padMm);
        }
        const worldW = Math.max(20, maxX - minX) * MM_TO_PX;
        const worldH = Math.max(20, maxY - minY) * MM_TO_PX;
        const outW = 1400;
        const outH = Math.max(520, Math.min(1000, Math.round((outW * worldH) / worldW)));
        const off = document.createElement('canvas');
        off.width = outW;
        off.height = outH;
        const offCtx = off.getContext('2d');
        if (!offCtx) return '';
        const fitZoom = Math.min(outW / worldW, outH / worldH);
        const fitPanX = (outW - worldW * fitZoom) / 2 - minX * MM_TO_PX * fitZoom;
        const fitPanY = (outH - worldH * fitZoom) / 2 - minY * MM_TO_PX * fitZoom;
        renderPcbScene(offCtx, outW, outH, { x: fitPanX, y: fitPanY }, fitZoom, false);
        return off.toDataURL('image/png');
      };
    }
  }, [
    board,
    footprints,
    traces,
    ratsnest,
    drcViolations,
    pan,
    zoom,
    hoverMm,
    tool,
    activeLayer,
    traceWidthMm,
    traceDraft,
    selectedId,
    sim,
    animTick,
    resizeTick,
  ]);

  const findPadAt = (pt: Point) => {
    for (const fp of footprints) {
      for (const pad of getFootprintPadsWorld(fp)) {
        if (Math.hypot(pad.xMm - pt.x, pad.yMm - pt.y) <= Math.max(1.2, pad.widthMm * 0.7)) {
          return pad;
        }
      }
    }
    return null;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || e.button === 2 || (e.button === 0 && e.altKey)) {
      setPanning({ startX: e.clientX, startY: e.clientY, origPan: pan });
      return;
    }

    const pt = screenToMm(e.clientX, e.clientY);

    if (tool === 'route') {
      const hitPad = findPadAt(pt);
      if (!traceDraft) {
        const padNet = hitPad
          ? pinToNet.get(`${hitPad.componentId}:${hitPad.pinId}`) ?? 'UNNETTED'
          : 'UNNETTED';
        const startPt = hitPad ? { x: hitPad.xMm, y: hitPad.yMm } : pt;
        setTraceDraft({ netName: padNet, points: [startPt] });
      } else {
        const endPt = hitPad ? { x: hitPad.xMm, y: hitPad.yMm } : pt;
        const nextPts = [...traceDraft.points, endPt];
        if (hitPad && nextPts.length >= 2) {
          onAddTrace(traceDraft.netName, activeLayer, traceWidthMm, nextPts);
          setTraceDraft(null);
        } else {
          setTraceDraft({ ...traceDraft, points: nextPts });
        }
      }
      return;
    }

    // Select / Move footprint
    for (let i = footprints.length - 1; i >= 0; i--) {
      const fp = footprints[i];
      const def = COMPONENT_LIBRARY[fp.kind];
      const size = getRotatedSize(def.footprint.widthMm, def.footprint.heightMm, fp.rotation);
      if (
        pt.x >= fp.xMm - size.width / 2 &&
        pt.x <= fp.xMm + size.width / 2 &&
        pt.y >= fp.yMm - size.height / 2 &&
        pt.y <= fp.yMm + size.height / 2
      ) {
        onSelect(fp.componentId);
        setDraggingFp({
          componentId: fp.componentId,
          offsetX: pt.x - fp.xMm,
          offsetY: pt.y - fp.yMm,
        });
        return;
      }
    }

    onSelect(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (panning) {
      setPan({
        x: panning.origPan.x + (e.clientX - panning.startX),
        y: panning.origPan.y + (e.clientY - panning.startY),
      });
      return;
    }
    const pt = screenToMm(e.clientX, e.clientY);
    setHoverMm(pt);
    if (draggingFp) {
      onMoveFootprint(
        draggingFp.componentId,
        pt.x - draggingFp.offsetX,
        pt.y - draggingFp.offsetY
      );
    }
  };

  const handleMouseUp = () => {
    setPanning(null);
    setDraggingFp(null);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === 'route' && traceDraft && traceDraft.points.length >= 2) {
      onAddTrace(traceDraft.netName, activeLayer, traceWidthMm, traceDraft.points);
      setTraceDraft(null);
      return;
    }
    const pt = screenToMm(e.clientX, e.clientY);
    for (let i = footprints.length - 1; i >= 0; i--) {
      const fp = footprints[i];
      const def = COMPONENT_LIBRARY[fp.kind];
      const size = getRotatedSize(def.footprint.widthMm, def.footprint.heightMm, fp.rotation);
      if (
        pt.x >= fp.xMm - size.width / 2 &&
        pt.x <= fp.xMm + size.width / 2 &&
        pt.y >= fp.yMm - size.height / 2 &&
        pt.y <= fp.yMm + size.height / 2
      ) {
        onSelect(fp.componentId);
        onOpenProperties?.();
        return;
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.min(4.0, Math.max(0.35, zoom * factor));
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
        style={{ cursor: panning ? 'grabbing' : undefined }}
        className="block w-full h-full cursor-crosshair"
      />
    </div>
  );
};
