import React, { useEffect, useRef } from 'react';
import { COMPONENT_LIBRARY } from '../library/components';
import type { ComponentKind, SimulationSnapshot } from '../types/eda';
import { drawMcuBoardDiagram } from './boardRenderer';
import { drawRealisticComponent } from './componentRenderer';

const PREVIEW_SIM: SimulationSnapshot = {
  running: false,
  simTimeMs: 0,
  cycles: 0,
  netVoltages: {},
  pinVoltages: {},
  ledBrightness: {},
  rgbColors: {},
  servoAngles: {},
  buzzerActive: {},
  motorSpeed: {},
  sevenSegMask: {},
  displayPowered: {},
  componentCurrentsMa: {},
  componentPowerMw: {},
  mcuPins: {},
  logicHistory: [],
  serialOutput: [],
  mcuEngineLabel: 'Idle',
};

interface ComponentPreviewProps {
  kind: ComponentKind;
  width: number;
  height: number;
  showPins?: boolean;
}

export const ComponentPreview: React.FC<ComponentPreviewProps> = ({
  kind,
  width,
  height,
  showPins = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const def = COMPONENT_LIBRARY[kind];
    if (!def) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const GRID_PX = 24;
    const rawW = def.width * GRID_PX;
    const rawH = def.height * GRID_PX;
    const pad = showPins ? 18 : 4;
    const scale = Math.min((width - pad * 2) / rawW, (height - pad * 2) / rawH);
    const ox = (width - rawW * scale) / 2;
    const oy = (height - rawH * scale) / 2;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    if (def.category === 'MCU') {
      drawMcuBoardDiagram(ctx, kind, def.prefix + '1', 0, 0, rawW, rawH, false, undefined);
      if (showPins) {
        for (const pin of def.pins) {
          const px = pin.dx * GRID_PX;
          const py = pin.dy * GRID_PX;
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'bold 8px Consolas, monospace';
          if (pin.side === 'left') {
            ctx.textAlign = 'left';
            ctx.fillText(pin.name, px + 8, py + 3);
          } else if (pin.side === 'right') {
            ctx.textAlign = 'right';
            ctx.fillText(pin.name, px - 8, py + 3);
          } else if (pin.side === 'top') {
            ctx.textAlign = 'center';
            ctx.fillText(pin.name, px, py + 13);
          } else {
            ctx.textAlign = 'center';
            ctx.fillText(pin.name, px, py - 8);
          }
        }
      }
    } else {
      const dummyComp = {
        id: 'preview',
        refDes: def.prefix,
        kind,
        x: 0,
        y: 0,
        rotation: 0 as const,
        props: { ...def.defaultProps },
      };
      const drawn = drawRealisticComponent(ctx, dummyComp, 0, 0, rawW, rawH, GRID_PX, PREVIEW_SIM);
      if (!drawn) {
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(6, 4, rawW - 12, rawH - 8, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(def.prefix, rawW / 2, rawH / 2 + 4);
      }
    }

    ctx.restore();
  }, [kind, width, height, showPins]);

  return <canvas ref={canvasRef} style={{ display: 'block', flexShrink: 0 }} />;
};
