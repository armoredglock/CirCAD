import React from 'react';

interface LogicScopeProps {
  history: Array<{ t: number; pins: Record<string, boolean> }>;
}

const CHANNEL_COLORS = ['#005fb8', '#0d9488', '#7c3aed', '#d97706'];

export const LogicScope: React.FC<LogicScopeProps> = ({ history }) => {
  if (history.length < 2) {
    return (
      <div className="cad-mono-log" style={{ color: 'var(--text-dim)' }}>
        Start simulation to capture live digital pin waveforms.
      </div>
    );
  }

  const latestPins = history[history.length - 1].pins;
  const allPinKeys = Object.keys(latestPins);
  // Prioritize pins that have toggled or standard LED/IO pins
  const activeKeys = allPinKeys
    .filter((k) => {
      const first = history[0].pins[k];
      return history.some((h) => h.pins[k] !== first) || ['D13', 'D2', 'IO2', 'GP25', 'PC13', 'PB0', 'D4', 'IO8'].includes(k);
    })
    .slice(0, 4);

  const channels = activeKeys.length > 0 ? activeKeys : allPinKeys.slice(0, 4);

  if (channels.length === 0) {
    return (
      <div className="cad-mono-log" style={{ color: 'var(--text-dim)' }}>
        No active MCU channels detected.
      </div>
    );
  }

  const w = 320;
  const rowH = 22;

  return (
    <div className="cad-mono-log" style={{ padding: '4px 8px', overflowX: 'hidden' }}>
      {channels.map((ch, idx) => {
        const col = CHANNEL_COLORS[idx % CHANNEL_COLORS.length];
        const pts: string[] = [];
        history.forEach((sample, i) => {
          const x = (i / Math.max(1, history.length - 1)) * (w - 48) + 44;
          const y = sample.pins[ch] ? 4 : rowH - 5;
          if (i > 0) {
            const prevY = history[i - 1].pins[ch] ? 4 : rowH - 5;
            if (prevY !== y) pts.push(`${x.toFixed(1)},${prevY}`);
          }
          pts.push(`${x.toFixed(1)},${y}`);
        });

        const isHigh = Boolean(latestPins[ch]);
        return (
          <svg
            key={ch}
            viewBox={`0 0 ${w} ${rowH}`}
            style={{ width: '100%', height: 22, display: 'block' }}
          >
            <line x1={44} y1={rowH - 5} x2={w} y2={rowH - 5} stroke="#eceef1" strokeWidth="1" />
            <text
              x={2}
              y={14}
              fontSize="10"
              fontFamily="JetBrains Mono, Consolas, monospace"
              fontWeight="600"
              fill={isHigh ? col : '#6a737d'}
            >
              {ch}
            </text>
            <polyline fill="none" stroke={col} strokeWidth="1.6" points={pts.join(' ')} />
          </svg>
        );
      })}
    </div>
  );
};
