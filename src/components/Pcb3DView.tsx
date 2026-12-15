import React, { useEffect, useRef, useState } from 'react';
import { COMPONENT_LIBRARY } from '../library/components';
import type { CircuitProject, Net, SimulationSnapshot } from '../types/eda';

interface Pcb3DViewProps {
  pcb: CircuitProject['pcb'];
  sim?: SimulationSnapshot;
  nets?: Net[];
  theme?: 'light' | 'dark';
}

export const Pcb3DView: React.FC<Pcb3DViewProps> = ({
  pcb,
  sim,
  nets = [],
  theme = 'dark',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState(0.55);
  const [pitch, setPitch] = useState(0.72);
  const [zoom, setZoom] = useState(1);
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const animPhaseRef = useRef(0);

  useEffect(() => {
    let rafId = 0;

    const renderFrame = (timeMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isDark = theme === 'dark';
      ctx.fillStyle = isDark ? '#121316' : '#f1f3f6';
      ctx.fillRect(0, 0, w, h);

      const bw = pcb.board.widthMm;
      const bh = pcb.board.heightMm;
      const baseScale =
        Math.min((w * 0.66) / Math.max(30, bw), (h * 0.66) / Math.max(30, bh)) * zoom;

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
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        };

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
        isDark ? '#145333' : '#1b6b43',
        isDark ? '#0e3823' : '#134c30',
        isDark ? '#0a291a' : '#0e3a24',
        '#2f9e66'
      );

      // Corner mounting holes
      [
        [3.5, 3.5],
        [bw - 3.5, 3.5],
        [3.5, bh - 3.5],
        [bw - 3.5, bh - 3.5],
      ].forEach(([hx, hy]) => {
        const hp = project(hx, hy, 0.05);
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, Math.max(3, 1.8 * baseScale), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isDark ? '#121316' : '#f1f3f6';
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, Math.max(1.5, 0.9 * baseScale), 0, Math.PI * 2);
        ctx.fill();
      });

      // 2. Copper traces + live animated current pulses
      animPhaseRef.current = (timeMs * 0.003) % 1;
      for (const tr of pcb.traces) {
        const netV = tr.netName && sim ? sim.netVoltages[tr.netName] : undefined;
        const isEnergized = Boolean(sim?.running && netV !== undefined && Math.abs(netV) > 0.35);

        ctx.strokeStyle =
          tr.layer === 'F.Cu'
            ? isEnergized
              ? '#f59e0b'
              : '#b45309'
            : isEnergized
            ? '#38bdf8'
            : 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = Math.max(1.4, tr.widthMm * baseScale * 0.9);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const projPts = tr.points.map((pt) =>
          project(pt.x, pt.y, tr.layer === 'F.Cu' ? 0.08 : -1.62)
        );
        projPts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();

        // Animated glowing current flow particles along energized 3D traces
        if (isEnergized && projPts.length >= 2) {
          for (let i = 0; i < projPts.length - 1; i++) {
            const a = projPts[i];
            const b = projPts[i + 1];
            const t = (animPhaseRef.current + i * 0.25) % 1;
            const px = a.x + (b.x - a.x) * t;
            const py = a.y + (b.y - a.y) * t;
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(px, py, Math.max(2.2, baseScale * 0.45), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 3. Footprints + detailed 3D hardware bodies sorted back-to-front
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

        // ENIG Gold Pads
        for (const pad of fpDef.pads) {
          const p = project(fp.xMm + pad.xMm, fp.yMm + pad.yMm, 0.08);
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(2, pad.widthMm * baseScale * 0.42), 0, Math.PI * 2);
          ctx.fill();
        }

        const isMcu =
          fp.kind.includes('arduino') ||
          fp.kind.includes('esp') ||
          fp.kind.includes('rpi') ||
          fp.kind.includes('stm32');
        const isLed = fp.kind === 'led' || fp.kind === 'rgb_led';
        const isRes = fp.kind === 'resistor';
        const isBtn = fp.kind === 'button' || fp.kind === 'button_4pin';

        if (isMcu) {
          // Daughterboard PCB + USB silver shell + MCU chip + live blinking status LED
          drawBox(x0 + 0.6, y0 + 0.6, 0.4, x1 - 0.6, y1 - 0.6, 2.4, '#0d5366', '#083a47', '#062b35', 'rgba(255,255,255,0.16)');
          // USB port shell
          drawBox(x0 - 0.5, fp.yMm - 4.5, 2.4, x0 + 6.5, fp.yMm + 4.5, 6.4, '#cbd5e1', '#94a3b8', '#64748b');
          // Main IC package
          drawBox(fp.xMm - 6, fp.yMm - 6, 2.4, fp.xMm + 6, fp.yMm + 6, 4.2, '#1e2028', '#111216', '#090a0c');
          // Live blinking onboard pin-13 / GPIO2 LED
          const mcuPinState = sim?.mcuPins?.[fp.componentId];
          const ledOn = Boolean(
            sim?.running &&
              mcuPinState &&
              (mcuPinState.D13 || mcuPinState.IO2 || mcuPinState.GP25 || mcuPinState.PC13)
          );
          const ledPos = project(x1 - 5, y0 + 5, 2.6);
          if (ledOn) {
            ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
            ctx.beginPath();
            ctx.arc(ledPos.x, ledPos.y, 9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = ledOn ? '#facc15' : '#475569';
          ctx.beginPath();
          ctx.arc(ledPos.x, ledPos.y, 3, 0, Math.PI * 2);
          ctx.fill();
        } else if (isLed) {
          const bright = sim?.running ? sim.ledBrightness[fp.componentId] ?? 0 : 0;
          const baseCol = bright > 0.1 ? '#ef4444' : '#7f1d1d';
          drawBox(x0 + 0.6, y0 + 0.6, 0.2, x1 - 0.6, y1 - 0.6, 4.8, baseCol, '#5c1414', '#450a0a');
          const dome = project(fp.xMm, fp.yMm, 5.2);
          if (bright > 0.08) {
            const grad = ctx.createRadialGradient(dome.x, dome.y, 1, dome.x, dome.y, 16 * bright + 4);
            grad.addColorStop(0, 'rgba(255, 110, 110, 0.95)');
            grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(dome.x, dome.y, 16 * bright + 4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = bright > 0.1 ? '#fca5a5' : '#dc2626';
          ctx.beginPath();
          ctx.arc(dome.x, dome.y, Math.max(3.5, baseScale * 1.4), 0, Math.PI * 2);
          ctx.fill();
        } else if (isRes) {
          drawBox(x0 + 0.4, y0 + 0.4, 0.2, x1 - 0.4, y1 - 0.4, 2.6, '#d6b88d', '#b59469', '#8c6d46');
        } else if (isBtn) {
          drawBox(x0 + 0.5, y0 + 0.5, 0.2, x1 - 0.5, y1 - 0.5, 2.4, '#cbd5e1', '#94a3b8', '#64748b');
          const cap = project(fp.xMm, fp.yMm, 3.5);
          ctx.fillStyle = '#18181b';
          ctx.beginPath();
          ctx.arc(cap.x, cap.y, Math.max(3, baseScale * 1.1), 0, Math.PI * 2);
          ctx.fill();
        } else {
          drawBox(x0 + 0.5, y0 + 0.5, 0.2, x1 - 0.5, y1 - 0.5, 3.6, '#27272a', '#18181b', '#09090b', 'rgba(255,255,255,0.12)');
        }

        const lbl = project(fp.xMm, fp.yMm, isMcu ? 6.5 : 6.2);
        ctx.fillStyle = isDark ? '#e5e7eb' : '#ffffff';
        ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(fp.refDes, lbl.x, lbl.y);
      }

      ctx.fillStyle = isDark ? '#8a919e' : '#475569';
      ctx.font = '500 11px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      const simBadge = sim?.running ? 'LIVE SIM' : 'IDLE';
      ctx.fillText(
        `3D PCB · ${bw}×${bh} mm · ${nets.length} nets · ${simBadge} · Drag to orbit · Scroll to zoom`,
        12,
        h - 12
      );

      if (sim?.running) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [pcb, sim, nets, yaw, pitch, zoom, theme]);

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
