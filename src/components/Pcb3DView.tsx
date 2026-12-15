import React, { useEffect, useRef, useState } from 'react';
import { COMPONENT_LIBRARY } from '../library/components';
import type { CircuitProject } from '../types/eda';

interface Pcb3DViewProps {
  pcb: CircuitProject['pcb'];
  theme?: 'light' | 'dark';
}

export const Pcb3DView: React.FC<Pcb3DViewProps> = ({ pcb, theme = 'dark' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState(0.62);
  const [pitch, setPitch] = useState(0.68);
  const [zoom, setZoom] = useState(1);
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isDark = theme === 'dark';
    ctx.fillStyle = isDark ? '#121316' : '#f1f3f6';
    ctx.fillRect(0, 0, w, h);

    const bw = pcb.board.widthMm;
    const bh = pcb.board.heightMm;
    const baseScale = Math.min((w * 0.62) / Math.max(30, bw), (h * 0.62) / Math.max(30, bh)) * zoom;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const project = (xMm: number, yMm: number, zMm: number) => {
      const cx = xMm - bw / 2;
      const cy = yMm - bh / 2;
      const rx = cx * cosY - cy * sinY;
      const ry = cx * sinY + cy * cosY;
      const sx = w / 2 + rx * baseScale;
      const sy = h / 2 + (ry * cosP - zMm * sinP) * baseScale;
      return { x: sx, y: sy, depth: ry * sinP + zMm * cosP };
    };

    const drawBox = (
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
      topCol: string,
      sideColA: string,
      sideColB: string,
      strokeCol?: string
    ) => {
      const corners = [
        project(x0, y0, z0),
        project(x1, y0, z0),
        project(x1, y1, z0),
        project(x0, y1, z0),
        project(x0, y0, z1),
        project(x1, y0, z1),
        project(x1, y1, z1),
        project(x0, y1, z1),
      ];
      const poly = (idxs: number[], fill: string, stroke?: string) => {
        ctx.beginPath();
        idxs.forEach((idx, i) => {
          const p = corners[idx];
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      };

      // Draw 2 visible vertical faces based on yaw quadrant
      const faces: Array<{ idxs: number[]; depth: number; fill: string }> = [
        { idxs: [0, 1, 5, 4], depth: (corners[0].depth + corners[1].depth) / 2, fill: sideColA },
        { idxs: [1, 2, 6, 5], depth: (corners[1].depth + corners[2].depth) / 2, fill: sideColB },
        { idxs: [2, 3, 7, 6], depth: (corners[2].depth + corners[3].depth) / 2, fill: sideColA },
        { idxs: [3, 0, 4, 7], depth: (corners[3].depth + corners[0].depth) / 2, fill: sideColB },
      ];
      faces.sort((a, b) => a.depth - b.depth);
      for (const f of faces.slice(2)) {
        poly(f.idxs, f.fill, strokeCol);
      }
      poly([4, 5, 6, 7], topCol, strokeCol);
    };

    // 1. FR4 PCB Substrate (1.6mm thick)
    drawBox(
      0,
      0,
      -1.6,
      bw,
      bh,
      0,
      isDark ? '#14492e' : '#1b633f',
      isDark ? '#0e3320' : '#13472d',
      isDark ? '#0a2618' : '#0d3622',
      '#2d8a5b'
    );

    // 2. Copper traces on top surface (z = 0.05)
    for (const tr of pcb.traces) {
      ctx.strokeStyle = tr.layer === 'F.Cu' ? '#d97706' : 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = Math.max(1.2, tr.widthMm * baseScale * 0.85);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      tr.points.forEach((pt, idx) => {
        const p = project(pt.x, pt.y, tr.layer === 'F.Cu' ? 0.08 : -1.62);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // 3. Footprints + extruded 3D bodies sorted back-to-front
    const sortedFp = [...pcb.footprints].sort((a, b) => {
      const pa = project(a.xMm, a.yMm, 0);
      const pb = project(b.xMm, b.yMm, 0);
      return pa.depth - pb.depth;
    });

    for (const fp of sortedFp) {
      const fpDef = COMPONENT_LIBRARY[fp.kind]?.footprint;
      if (!fpDef) continue;
      const rot = fp.rotation === 90 || fp.rotation === 270;
      const fw = rot ? fpDef.heightMm : fpDef.widthMm;
      const fh = rot ? fpDef.widthMm : fpDef.heightMm;
      const x0 = fp.xMm - fw / 2;
      const y0 = fp.yMm - fh / 2;
      const x1 = fp.xMm + fw / 2;
      const y1 = fp.yMm + fh / 2;

      // Pads
      for (const pad of fpDef.pads) {
        const p = project(fp.xMm + pad.xMm, fp.yMm + pad.yMm, 0.08);
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2, pad.widthMm * baseScale * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }

      const isMcu = fp.kind.includes('arduino') || fp.kind.includes('esp') || fp.kind.includes('rpi') || fp.kind.includes('stm32');
      const isLed = fp.kind === 'led' || fp.kind === 'rgb_led';
      const isRes = fp.kind === 'resistor';
      const hMm = isMcu ? 5.5 : isLed ? 6.5 : isRes ? 2.2 : 3.5;

      const bodyTop = isMcu ? '#0f4c5c' : isLed ? '#dc2626' : isRes ? '#d6b88d' : '#27272a';
      const bodyA = isMcu ? '#093440' : isLed ? '#991b1b' : isRes ? '#b59469' : '#18181b';
      const bodyB = isMcu ? '#06232b' : isLed ? '#7f1d1d' : isRes ? '#96764f' : '#09090b';

      drawBox(x0 + 0.5, y0 + 0.5, 0.1, x1 - 0.5, y1 - 0.5, hMm, bodyTop, bodyA, bodyB, 'rgba(255,255,255,0.14)');

      const lbl = project(fp.xMm, fp.yMm, hMm + 1.2);
      ctx.fillStyle = isDark ? '#e5e7eb' : '#ffffff';
      ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(fp.refDes, lbl.x, lbl.y);
    }

    // HUD hint
    ctx.fillStyle = isDark ? '#8a919e' : '#475569';
    ctx.font = '500 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`3D PCB Preview · ${bw}×${bh} mm · Drag to orbit · Scroll to zoom`, 12, h - 12);
  }, [pcb, yaw, pitch, zoom, theme]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: '100%', display: 'block', cursor: 'grab' }}
      onMouseDown={(e) => {
        dragRef.current = { x: e.clientX, y: e.clientY, yaw, pitch };
      }}
      onMouseMove={(e) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        setYaw(dragRef.current.yaw + dx * 0.008);
        setPitch(Math.max(0.2, Math.min(1.45, dragRef.current.pitch + dy * 0.008)));
      }}
      onMouseUp={() => {
        dragRef.current = null;
      }}
      onMouseLeave={() => {
        dragRef.current = null;
      }}
      onWheel={(e) => {
        e.preventDefault();
        setZoom((z) => Math.max(0.45, Math.min(2.8, z * (e.deltaY < 0 ? 1.08 : 0.92))));
      }}
    />
  );
};
