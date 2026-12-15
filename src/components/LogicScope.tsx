import React from 'react';
import type { Net } from '../types/eda';

interface LogicScopeProps {
  history: Array<{ t: number; pins: Record<string, boolean> }>;
  analogHistory?: Array<{ t: number; voltages: Record<string, number> }>;
  serialOutput?: string[];
  nets?: Net[];
}

const CHANNEL_COLORS = ['#3b82f6', '#10b981', '#a855f7', '#f59e0b'];

export const LogicScope: React.FC<LogicScopeProps> = ({
  history,
  analogHistory = [],
  serialOutput = [],
  nets = [],
}) => {
  const hasDigital = history.length >= 2;
  const hasAnalog = analogHistory.length >= 2 && Object.keys(analogHistory[analogHistory.length - 1].voltages).length > 0;

  if (!hasDigital && !hasAnalog) {
    return (
      <div className="cad-mono-log" style={{ color: 'var(--text-dim)' }}>
        Start simulation to capture live digital &amp; analog oscilloscope waveforms.
      </div>
    );
  }

  const latestPins = hasDigital ? history[history.length - 1].pins : {};
  const allPinKeys = Object.keys(latestPins);
  const activeKeys = allPinKeys
    .filter((k) => {
      const first = history[0].pins[k];
      return history.some((h) => h.pins[k] !== first) || ['D13', 'D2', 'IO2', 'GP25', 'PC13', 'PB0', 'D4', 'IO8'].includes(k);
    })
    .slice(0, 4);

  const channels = activeKeys.length > 0 ? activeKeys : allPinKeys.slice(0, 4);
  const analogKeys = hasAnalog
    ? Object.keys(analogHistory[analogHistory.length - 1].voltages).slice(0, 2)
    : [];

  if (channels.length === 0 && analogKeys.length === 0) {
    return (
      <div className="cad-mono-log" style={{ color: 'var(--text-dim)' }}>
        No active MCU or probed channels detected.
      </div>
    );
  }

  const w = 340;
  const rowH = 22;
  const spanSec = hasDigital
    ? Math.max(0.05, (history[history.length - 1].t - history[0].t) / 1000)
    : 1;

  return (
    <div className="cad-mono-log" style={{ padding: '4px 8px', overflowX: 'hidden', display: 'flex', flexDirection: 'column', gap: 2 }}>
      {channels.map((ch, idx) => {
        const col = CHANNEL_COLORS[idx % CHANNEL_COLORS.length];
        const pts: string[] = [];
        let highCount = 0;
        let edges = 0;
        history.forEach((sample, i) => {
          const val = Boolean(sample.pins[ch]);
          if (val) highCount++;
          const x = (i / Math.max(1, history.length - 1)) * (w - 92) + 46;
          const y = val ? 4 : rowH - 5;
          if (i > 0) {
            const prevVal = Boolean(history[i - 1].pins[ch]);
            const prevY = prevVal ? 4 : rowH - 5;
            if (prevY !== y) {
              pts.push(`${x.toFixed(1)},${prevY}`);
              edges++;
            }
          }
          pts.push(`${x.toFixed(1)},${y}`);
        });

        const duty = Math.round((highCount / history.length) * 100);
        const estHz = edges >= 2 ? (edges / 2 / spanSec).toFixed(1) : '0';
        const isHigh = Boolean(latestPins[ch]);
        return (
          <svg
            key={ch}
            viewBox={`0 0 ${w} ${rowH}`}
            style={{ width: '100%', height: 22, display: 'block' }}
          >
            <line x1={46} y1={rowH - 5} x2={w - 46} y2={rowH - 5} stroke="var(--border-subtle)" strokeWidth="1" />
            <text
              x={2}
              y={14}
              fontSize="10"
              fontFamily="JetBrains Mono, Consolas, monospace"
              fontWeight="600"
              fill={isHigh ? col : 'var(--text-dim)'}
            >
              {ch}
            </text>
            <polyline fill="none" stroke={col} strokeWidth="1.6" points={pts.join(' ')} />
            <text
              x={w - 2}
              y={14}
              fontSize="9"
              textAnchor="end"
              fontFamily="JetBrains Mono, Consolas, monospace"
              fill="var(--text-dim)"
            >
              {duty}% · {estHz}Hz
            </text>
          </svg>
        );
      })}

      {analogKeys.map((ak, idx) => {
        const col = CHANNEL_COLORS[(idx + 2) % CHANNEL_COLORS.length];
        const vals = analogHistory.map((s) => s.voltages[ak] ?? 0);
        const minV = Math.min(...vals);
        const maxV = Math.max(...vals);
        const vpp = maxV - minV;
        const pts: string[] = [];
        analogHistory.forEach((sample, i) => {
          const v = sample.voltages[ak] ?? 0;
          const x = (i / Math.max(1, analogHistory.length - 1)) * (w - 92) + 46;
          const norm = Math.max(0, Math.min(1, v / 5.5));
          const y = rowH - 4 - norm * (rowH - 8);
          pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        });
        return (
          <svg
            key={`ana-${ak}`}
            viewBox={`0 0 ${w} ${rowH}`}
            style={{ width: '100%', height: 22, display: 'block' }}
          >
            <line x1={46} y1={rowH - 4} x2={w - 46} y2={rowH - 4} stroke="var(--border-subtle)" strokeWidth="1" />
            <text
              x={2}
              y={14}
              fontSize="9.5"
              fontFamily="JetBrains Mono, Consolas, monospace"
              fontWeight="600"
              fill={col}
            >
              {ak.slice(0, 7)}
            </text>
            <polyline fill="none" stroke={col} strokeWidth="1.5" points={pts.join(' ')} />
            <text
              x={w - 2}
              y={14}
              fontSize="9"
              textAnchor="end"
              fontFamily="JetBrains Mono, Consolas, monospace"
              fill="var(--text-dim)"
            >
              {vals[vals.length - 1].toFixed(1)}V ({vpp.toFixed(1)}Vpp)
            </text>
          </svg>
        );
      })}

      {(() => {
        const hasI2c = nets.some((n) => n.pins.some((p) => /(SDA|SCL)/i.test(p.pinName)));
        const hasSpi = nets.some((n) => n.pins.some((p) => /(SCK|MOSI|MISO)/i.test(p.pinName)));
        const lastSerial = [...serialOutput].reverse().find((l) => !l.startsWith('[sim]') && !l.startsWith('[compiler]'));
        if (!hasI2c && !hasSpi && !lastSerial) return null;
        return (
          <div
            style={{
              marginTop: 3,
              paddingTop: 3,
              borderTop: '1px solid var(--border-subtle)',
              fontSize: 'calc(10px * var(--ui-font-scale, 1))',
              color: 'var(--text-dim)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            {lastSerial && (
              <span>
                <strong style={{ color: '#3b82f6' }}>UART:</strong> {lastSerial.replace(/^\[[^\]]+\]\s*/, '').slice(0, 42)}
              </span>
            )}
            {hasI2c && (
              <span>
                <strong style={{ color: '#10b981' }}>I2C:</strong> SDA/SCL Active
              </span>
            )}
            {hasSpi && (
              <span>
                <strong style={{ color: '#f59e0b' }}>SPI:</strong> SCK/MOSI Active
              </span>
            )}
          </div>
        );
      })()}
    </div>
  );
};
