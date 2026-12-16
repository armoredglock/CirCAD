import type { Net, SchematicComponent } from '../types/eda';
import { buildPinToNetMap } from './netlist';

export interface DrivenPin {
  componentId: string;
  pinId: string;
  voltage: number;
  impedanceOhms?: number;
}

export interface TransientState {
  capVoltages: Record<string, number>;
  indCurrents: Record<string, number>;
  timer555Q?: Record<string, boolean>;
  blownFuses?: Record<string, boolean>;
  clockTimeSec?: number;
}

export interface SolveResult {
  netVoltages: Record<string, number>;
  pinVoltages: Record<string, number>;
  ledBrightness: Record<string, number>;
  blownComponents: Record<string, string>;
  rgbColors: Record<string, { r: number; g: number; b: number }>;
  servoAngles: Record<string, number>;
  buzzerActive: Record<string, boolean>;
  motorSpeed: Record<string, number>;
  sevenSegMask: Record<string, number>;
  displayPowered: Record<string, boolean>;
  componentCurrentsMa: Record<string, number>;
  componentPowerMw: Record<string, number>;
  nextTransientState: TransientState;
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = r;
      }
    }
    if (maxVal < 1e-12) continue;
    [M[col], M[maxRow]] = [M[maxRow], M[col]];

    const pivot = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) {
      sum -= M[r][c] * x[c];
    }
    x[r] = Math.abs(M[r][r]) > 1e-12 ? sum / M[r][r] : 0;
  }
  return x;
}

export function solveCircuit(
  components: SchematicComponent[],
  nets: Net[],
  drivenPins: DrivenPin[],
  prevState?: TransientState,
  dtSec = 0.04
): SolveResult {
  const pinToNet = buildPinToNetMap(nets);
  const netNames = nets.map((n) => n.name);
  const netIndex = new Map<string, number>();
  netNames.forEach((name, idx) => netIndex.set(name, idx));

  const n = netNames.length;
  if (n === 0) {
    return {
      netVoltages: {},
      pinVoltages: {},
      ledBrightness: {},
      blownComponents: {},
      rgbColors: {},
      servoAngles: {},
      buzzerActive: {},
      motorSpeed: {},
      sevenSegMask: {},
      displayPowered: {},
      componentCurrentsMa: {},
      componentPowerMw: {},
      nextTransientState: { capVoltages: {}, indCurrents: {} },
    };
  }

  const getNet = (compId: string, pinId: string): number => {
    const name = pinToNet.get(`${compId}:${pinId}`);
    if (!name) return -1;
    return netIndex.get(name) ?? -1;
  };

  const sources: Array<{ netIdx: number; voltage: number; rOhms: number }> = [];

  for (const comp of components) {
    if (comp.kind === 'pir_sensor' && Boolean(comp.props.motion)) {
      const outIdx = getNet(comp.id, 'OUT');
      if (outIdx >= 0) sources.push({ netIdx: outIdx, voltage: 3.3, rOhms: 40 });
    } else if (comp.kind === 'soil_moisture') {
      const aoIdx = getNet(comp.id, 'AO');
      const v = Number(comp.props.moisture ?? 0.45) * 3.3;
      if (aoIdx >= 0) sources.push({ netIdx: aoIdx, voltage: v, rOhms: 100 });
    } else if (comp.kind === 'gas_mq2') {
      const aoIdx = getNet(comp.id, 'AO');
      const ppm = Math.min(1000, Math.max(0, Number(comp.props.ppm ?? 120)));
      if (aoIdx >= 0) sources.push({ netIdx: aoIdx, voltage: (ppm / 1000) * 5.0, rOhms: 100 });
    }
    if (comp.kind === 'gnd') {
      const idx = getNet(comp.id, 'GND');
      if (idx >= 0) sources.push({ netIdx: idx, voltage: 0, rOhms: 0.001 });
    } else if (comp.kind === 'vcc') {
      const idx = getNet(comp.id, 'VCC');
      const v = Number(comp.props.voltage ?? 5.0);
      if (idx >= 0) sources.push({ netIdx: idx, voltage: v, rOhms: 0.01 });
    } else if (comp.kind === 'battery_9v' || comp.kind === 'lipo_3s') {
      const neg = getNet(comp.id, '-');
      const pos = getNet(comp.id, '+');
      const v = Number(comp.props.voltage ?? (comp.kind === 'lipo_3s' ? 11.1 : 9.0));
      if (neg >= 0) sources.push({ netIdx: neg, voltage: 0, rOhms: 0.05 });
      if (pos >= 0) sources.push({ netIdx: pos, voltage: v, rOhms: comp.kind === 'lipo_3s' ? 0.08 : 0.5 });
    } else if (comp.kind === 'buck_lm2596') {
      const inP = getNet(comp.id, 'IN+');
      const inN = getNet(comp.id, 'IN-');
      const outP = getNet(comp.id, 'OUT+');
      const outN = getNet(comp.id, 'OUT-');
      if (inN >= 0 && outN >= 0) {
        sources.push({ netIdx: outN, voltage: 0, rOhms: 0.05 });
      }
      if (inP >= 0 && outP >= 0) {
        sources.push({ netIdx: outP, voltage: Number(comp.props.outputV ?? 5.0), rOhms: 0.5 });
      }
    } else if (comp.kind === 'pdb_drone') {
      const vbat = getNet(comp.id, 'VBAT');
      const gnd = getNet(comp.id, 'GND');
      const v5 = getNet(comp.id, '5V');
      const v12 = getNet(comp.id, '12V');
      if (vbat >= 0 && v5 >= 0) sources.push({ netIdx: v5, voltage: Number(comp.props.bec5v ?? 5.0), rOhms: 0.5 });
      if (vbat >= 0 && v12 >= 0) sources.push({ netIdx: v12, voltage: Number(comp.props.bec12v ?? 12.0), rOhms: 0.5 });
      if (gnd >= 0) sources.push({ netIdx: gnd, voltage: 0, rOhms: 0.01 });
    } else if (comp.kind === 'rc_receiver_ibus') {
      const vcc = getNet(comp.id, 'VCC');
      const gnd = getNet(comp.id, 'GND');
      if (gnd >= 0) sources.push({ netIdx: gnd, voltage: 0, rOhms: 0.05 });
      if (vcc >= 0) {
        const ch = [
          ['CH1', Number(comp.props.rollPct ?? 50)],
          ['CH2', Number(comp.props.pitchPct ?? 50)],
          ['CH3', Number(comp.props.throttlePct ?? 45)],
          ['CH4', Number(comp.props.yawPct ?? 50)],
          ['SBUS', Number(comp.props.throttlePct ?? 45)],
        ] as const;
        for (const [pinId, pct] of ch) {
          const idx = getNet(comp.id, pinId);
          if (idx >= 0) {
            const pwmV = 0.5 + (Math.max(0, Math.min(100, pct)) / 100) * 4.0;
            sources.push({ netIdx: idx, voltage: pwmV, rOhms: 50 });
          }
        }
      }
    } else if (comp.kind === 'esc_bldc') {
      const vbat = getNet(comp.id, 'VBAT');
      const bec = getNet(comp.id, 'BEC');
      if (vbat >= 0 && bec >= 0) {
        sources.push({ netIdx: bec, voltage: Number(comp.props.becVoltage ?? 5.0), rOhms: 10 });
      }
    } else if (
      comp.kind === 'arduino_uno' ||
      comp.kind === 'arduino_nano' ||
      comp.kind === 'arduino_nano_every' ||
      comp.kind === 'arduino_mega' ||
      comp.kind === 'arduino_leonardo' ||
      comp.kind === 'arduino_uno_r4_minima' ||
      comp.kind === 'arduino_uno_r4_wifi' ||
      comp.kind === 'arduino_uno_r4_minima_in' ||
      comp.kind === 'arduino_uno_r4_wifi_in' ||
      comp.kind === 'arduino_due' ||
      comp.kind === 'arduino_nano_esp32' ||
      comp.kind === 'seeed_xiao_esp32c3' ||
      comp.kind === 'arduino_mkr_wifi1010' ||
      comp.kind === 'flight_controller_f4'
    ) {
      const gnd = getNet(comp.id, 'GND1');
      const v5 = getNet(comp.id, '5V');
      const v3 = getNet(comp.id, '3V3');
      if (gnd >= 0) sources.push({ netIdx: gnd, voltage: 0, rOhms: 0.001 });
      if (v5 >= 0) sources.push({ netIdx: v5, voltage: 5.0, rOhms: 0.05 });
      if (v3 >= 0) sources.push({ netIdx: v3, voltage: 3.3, rOhms: 0.05 });
    } else if (
      comp.kind === 'esp32_devkit' ||
      comp.kind === 'esp32_s3' ||
      comp.kind === 'esp32_c3' ||
      comp.kind === 'esp8266_nodemcu'
    ) {
      const gnd = getNet(comp.id, 'GND');
      const v3 = getNet(comp.id, '3V3');
      if (gnd >= 0) sources.push({ netIdx: gnd, voltage: 0, rOhms: 0.001 });
      if (v3 >= 0) sources.push({ netIdx: v3, voltage: 3.3, rOhms: 0.05 });
    } else if (comp.kind === 'rpi_pico' || comp.kind === 'rpi_pico_w') {
      const gnd1 = getNet(comp.id, 'GND1');
      const gnd2 = getNet(comp.id, 'GND2');
      const v3 = getNet(comp.id, '3V3');
      const vbus = getNet(comp.id, 'VBUS');
      if (gnd1 >= 0) sources.push({ netIdx: gnd1, voltage: 0, rOhms: 0.001 });
      if (gnd2 >= 0) sources.push({ netIdx: gnd2, voltage: 0, rOhms: 0.001 });
      if (v3 >= 0) sources.push({ netIdx: v3, voltage: 3.3, rOhms: 0.05 });
      if (vbus >= 0) sources.push({ netIdx: vbus, voltage: 5.0, rOhms: 0.05 });
    } else if (comp.kind === 'stm32_bluepill' || comp.kind === 'stm32_blackpill' || comp.kind === 'stm32_nucleo' || comp.kind === 'rpi_zero_2w') {
      const gnd = getNet(comp.id, 'GND');
      const v3 = getNet(comp.id, '3V3');
      const v5 = getNet(comp.id, '5V');
      if (gnd >= 0) sources.push({ netIdx: gnd, voltage: 0, rOhms: 0.001 });
      if (v3 >= 0) sources.push({ netIdx: v3, voltage: 3.3, rOhms: 0.05 });
      if (v5 >= 0) sources.push({ netIdx: v5, voltage: 5.0, rOhms: 0.05 });
    } else if (comp.kind === 'attiny85') {
      const gnd = getNet(comp.id, 'GND');
      const vcc = getNet(comp.id, 'VCC');
      if (gnd >= 0) sources.push({ netIdx: gnd, voltage: 0, rOhms: 0.001 });
      if (vcc >= 0) sources.push({ netIdx: vcc, voltage: 5.0, rOhms: 0.05 });
    }
  }

  for (const dp of drivenPins) {
    const idx = getNet(dp.componentId, dp.pinId);
    if (idx >= 0) {
      sources.push({
        netIdx: idx,
        voltage: dp.voltage,
        rOhms: dp.impedanceOhms ?? 40,
      });
    }
  }

  let voltages = new Array<number>(n).fill(0);
  const ledConducting = new Map<string, boolean>();
  const nextTimer555Q: Record<string, boolean> = { ...(prevState?.timer555Q ?? {}) };
  const nextBlownFuses: Record<string, boolean> = { ...(prevState?.blownFuses ?? {}) };

  for (let iter = 0; iter < 12; iter++) {
    const prevVoltages = voltages;
    const G: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(1e-9));
    const I = new Array<number>(n).fill(0);

    for (let i = 0; i < n; i++) G[i][i] += 1e-7;

    const stampResistor = (a: number, b: number, rOhms: number) => {
      const g = 1 / Math.max(rOhms, 1e-4);
      if (a >= 0) G[a][a] += g;
      if (b >= 0) G[b][b] += g;
      if (a >= 0 && b >= 0) {
        G[a][b] -= g;
        G[b][a] -= g;
      }
    };

    for (const s of sources) {
      const g = 1 / s.rOhms;
      G[s.netIdx][s.netIdx] += g;
      I[s.netIdx] += s.voltage * g;
    }

    for (const comp of components) {
      if (comp.kind === 'resistor') {
        stampResistor(
          getNet(comp.id, '1'),
          getNet(comp.id, '2'),
          Math.max(1, Number(comp.props.resistanceOhms ?? 220))
        );
      } else if (comp.kind === 'ldr') {
        const lux = Math.min(1, Math.max(0, Number(comp.props.lightLevel ?? 0.5)));
        const r = 500 + (1 - lux) * 49500;
        stampResistor(getNet(comp.id, '1'), getNet(comp.id, '2'), r);
      } else if (comp.kind === 'inductor') {
        const p1 = getNet(comp.id, '1');
        const p2 = getNet(comp.id, '2');
        if (prevState && dtSec > 0) {
          const L = Math.max(1e-6, Number(comp.props.inductanceMh ?? 10) * 1e-3);
          const geq = Math.min(10, dtSec / L);
          const iPrev = prevState.indCurrents[comp.id] ?? 0;
          if (p1 >= 0) {
            G[p1][p1] += geq;
            I[p1] -= iPrev;
          }
          if (p2 >= 0) {
            G[p2][p2] += geq;
            I[p2] += iPrev;
          }
          if (p1 >= 0 && p2 >= 0) {
            G[p1][p2] -= geq;
            G[p2][p1] -= geq;
          }
        } else {
          stampResistor(p1, p2, 0.1);
        }
      } else if (comp.kind === 'fuse') {
        const isBlown = Boolean(nextBlownFuses[comp.id]);
        stampResistor(getNet(comp.id, '1'), getNet(comp.id, '2'), isBlown ? 1e8 : 0.1);
      } else if (comp.kind === 'vreg_7805') {
        const inNet = getNet(comp.id, 'IN');
        const gndNet = getNet(comp.id, 'GND');
        const outNet = getNet(comp.id, 'OUT');
        const vin = inNet >= 0 ? voltages[inNet] : 0;
        const vgnd = gndNet >= 0 ? voltages[gndNet] : 0;
        if (outNet >= 0 && vin - vgnd >= 2.0) {
          const targetOut = Math.min(vgnd + Number(comp.props.outputV ?? 5.0), vin - 1.5);
          const g = 1 / 0.2;
          G[outNet][outNet] += g;
          I[outNet] += targetOut * g;
          stampResistor(inNet, outNet, 5);
        }
      } else if (comp.kind === 'optocoupler') {
        const a = getNet(comp.id, 'A');
        const k = getNet(comp.id, 'K');
        const c = getNet(comp.id, 'C');
        const e = getNet(comp.id, 'E');
        const va = a >= 0 ? voltages[a] : 0;
        const vk = k >= 0 ? voltages[k] : 0;
        const ledOn = iter > 0 && va - vk > 1.2;
        stampResistor(a, k, va - vk > 0.8 ? 40 : 1e8);
        stampResistor(c, e, ledOn ? 15 : 1e8);
      } else if (comp.kind === 'ssr_relay') {
        const inp = getNet(comp.id, 'IN+');
        const inm = getNet(comp.id, 'IN-');
        const l1 = getNet(comp.id, 'LOAD1');
        const l2 = getNet(comp.id, 'LOAD2');
        const vIn = (inp >= 0 ? voltages[inp] : 0) - (inm >= 0 ? voltages[inm] : 0);
        stampResistor(inp, inm, 300);
        stampResistor(l1, l2, iter > 0 && vIn >= 2.5 ? 0.2 : 1e8);
      } else if (comp.kind === 'voltmeter') {
        stampResistor(getNet(comp.id, '+'), getNet(comp.id, '-'), 1e7);
      } else if (comp.kind === 'thermistor_ntc') {
        const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
        const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
        const ao = getNet(comp.id, 'AO');
        const tempC = Number(comp.props.tempC ?? 25);
        const tk = Math.max(173.15, tempC + 273.15);
        const rNtc = 10000 * Math.exp(3950 * (1 / tk - 1 / 298.15));
        const vOut = vcc - gnd > 2.2 ? gnd + (vcc - gnd) * (10000 / (10000 + rNtc)) : 0;
        if (ao >= 0) {
          const g = 1 / 100;
          G[ao][ao] += g;
          I[ao] += vOut * g;
        }
      } else if (comp.kind === 'hall_sensor') {
        const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
        const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
        const doNet = getNet(comp.id, 'DO');
        const aoNet = getNet(comp.id, 'AO');
        const powered = vcc - gnd > 2.4;
        const magnet = Boolean(comp.props.magnet);
        if (doNet >= 0 && powered) {
          const g = 1 / 100;
          G[doNet][doNet] += g;
          I[doNet] += (magnet ? gnd : vcc) * g;
        }
        if (aoNet >= 0 && powered) {
          const g = 1 / 100;
          G[aoNet][aoNet] += g;
          I[aoNet] += (magnet ? vcc * 0.92 : vcc * 0.5) * g;
        }
      } else if (comp.kind === 'water_level') {
        const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
        const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
        const sNet = getNet(comp.id, 'S');
        const level = Math.max(0, Math.min(100, Number(comp.props.level ?? 35)));
        if (sNet >= 0 && vcc - gnd > 2.4) {
          const g = 1 / 150;
          G[sNet][sNet] += g;
          I[sNet] += (gnd + ((vcc - gnd) * level) / 100) * g;
        }
      } else if (comp.kind === 'flex_sensor') {
        const angle = Math.max(0, Math.min(90, Number(comp.props.flexAngle ?? 0)));
        const rFlex = 10000 + angle * 280;
        stampResistor(getNet(comp.id, '1'), getNet(comp.id, '2'), rFlex);
      } else if (comp.kind === 'ir_obstacle') {
        const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
        const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
        const outNet = getNet(comp.id, 'OUT');
        const obstacle = Boolean(comp.props.obstacle);
        if (outNet >= 0 && vcc - gnd > 2.4) {
          const g = 1 / 120;
          G[outNet][outNet] += g;
          I[outNet] += (obstacle ? gnd : vcc) * g;
        }
      } else if (comp.kind === 'tcrt5000') {
        const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
        const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
        const doNet = getNet(comp.id, 'DO');
        const aoNet = getNet(comp.id, 'AO');
        const lineDetected = Boolean(comp.props.lineDetected);
        if (vcc - gnd > 2.4) {
          const g = 1 / 120;
          if (doNet >= 0) {
            G[doNet][doNet] += g;
            I[doNet] += (lineDetected ? vcc : gnd) * g;
          }
          if (aoNet >= 0) {
            G[aoNet][aoNet] += g;
            I[aoNet] += (gnd + (vcc - gnd) * (lineDetected ? 0.88 : 0.15)) * g;
          }
        }
      } else if (comp.kind === 'sound_mic') {
        const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
        const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
        const doNet = getNet(comp.id, 'DO');
        const aoNet = getNet(comp.id, 'AO');
        const level = Math.max(0, Math.min(100, Number(comp.props.soundLevel ?? 35)));
        if (vcc - gnd > 2.4) {
          const g = 1 / 150;
          if (doNet >= 0) {
            G[doNet][doNet] += g;
            I[doNet] += (level > 50 ? vcc : gnd) * g;
          }
          if (aoNet >= 0) {
            G[aoNet][aoNet] += g;
            I[aoNet] += (gnd + ((vcc - gnd) * level) / 100) * g;
          }
        }
      } else if (comp.kind === 'rain_sensor') {
        const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
        const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
        const doNet = getNet(comp.id, 'DO');
        const aoNet = getNet(comp.id, 'AO');
        const rain = Math.max(0, Math.min(100, Number(comp.props.rainLevel ?? 20)));
        if (vcc - gnd > 2.4) {
          const g = 1 / 150;
          if (doNet >= 0) {
            G[doNet][doNet] += g;
            I[doNet] += (rain > 35 ? gnd : vcc) * g;
          }
          if (aoNet >= 0) {
            G[aoNet][aoNet] += g;
            I[aoNet] += (vcc - ((vcc - gnd) * rain) / 100) * g;
          }
        }
      } else if (comp.kind === 'imu_bno055') {
        stampResistor(getNet(comp.id, 'VCC'), getNet(comp.id, 'GND'), 275);
      } else if (comp.kind === 'gps_neo6m') {
        stampResistor(getNet(comp.id, 'VCC'), getNet(comp.id, 'GND'), 85);
      } else if (comp.kind === 'color_tcs3200') {
        stampResistor(getNet(comp.id, 'VCC'), getNet(comp.id, 'GND'), 180);
      } else if (comp.kind === 'rf_433_tx' || comp.kind === 'rf_433_rx') {
        stampResistor(getNet(comp.id, 'VCC'), getNet(comp.id, 'GND'), 220);
      } else if (comp.kind === 'ir_transmitter') {
        const sig = getNet(comp.id, 'SIG') >= 0 ? voltages[getNet(comp.id, 'SIG')] : 0;
        stampResistor(getNet(comp.id, 'VCC'), getNet(comp.id, 'GND'), sig > 1.5 ? 120 : 1e5);
      } else if (comp.kind === 'laser_diode') {
        const sig = getNet(comp.id, 'S') >= 0 ? voltages[getNet(comp.id, 'S')] : 0;
        stampResistor(getNet(comp.id, 'VCC'), getNet(comp.id, 'GND'), sig > 2.0 ? 140 : 1e5);
      } else if (comp.kind === 'mosfet_module') {
        const sigNet = getNet(comp.id, 'SIG');
        const gndNet = getNet(comp.id, 'GND');
        const vSig = sigNet >= 0 ? voltages[sigNet] : 0;
        const vGnd = gndNet >= 0 ? voltages[gndNet] : 0;
        const on = iter > 0 && vSig - vGnd > 2.0;
        stampResistor(getNet(comp.id, 'V-'), gndNet, on ? 0.25 : 1e8);
        stampResistor(getNet(comp.id, 'V+'), getNet(comp.id, 'VCC'), 0.1);
      } else if (comp.kind === 'l298n_driver') {
        const v12 = getNet(comp.id, '12V') >= 0 ? voltages[getNet(comp.id, '12V')] : 0;
        const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
        const drive = (inPin: string, outPin: string) => {
          const inNet = getNet(comp.id, inPin);
          const outNet = getNet(comp.id, outPin);
          if (outNet >= 0 && v12 - gnd > 4.0) {
            const vin = inNet >= 0 ? voltages[inNet] : 0;
            const g = 1 / 1.5;
            G[outNet][outNet] += g;
            I[outNet] += (vin - gnd > 2.0 ? Math.max(gnd, v12 - 1.4) : gnd) * g;
          }
        };
        drive('IN1', 'OUT1');
        drive('IN2', 'OUT2');
        drive('IN3', 'OUT3');
        drive('IN4', 'OUT4');
      } else if (comp.kind === 'crystal') {
        stampResistor(getNet(comp.id, '1'), getNet(comp.id, '2'), 1e7);
      } else if (comp.kind === 'npn_transistor') {
        const b = getNet(comp.id, 'B');
        const c = getNet(comp.id, 'C');
        const e = getNet(comp.id, 'E');
        const vb = b >= 0 ? voltages[b] : 0;
        const ve = e >= 0 ? voltages[e] : 0;
        const on = iter > 0 && vb - ve > 0.65;
        if (on && b >= 0 && e >= 0) {
          // Base-emitter forward diode drop (~0.65V)
          const gBe = 1 / 1000;
          G[b][b] += gBe;
          G[e][e] += gBe;
          G[b][e] -= gBe;
          G[e][b] -= gBe;
          I[b] += 0.65 * gBe;
          I[e] -= 0.65 * gBe;
        }
        stampResistor(c, e, on ? 10 : 1e8);
      } else if (comp.kind === 'pnp_transistor') {
        const b = getNet(comp.id, 'B');
        const c = getNet(comp.id, 'C');
        const e = getNet(comp.id, 'E');
        const vb = b >= 0 ? voltages[b] : 0;
        const ve = e >= 0 ? voltages[e] : 0;
        const on = iter > 0 && ve - vb > 0.65;
        if (on && e >= 0 && b >= 0) {
          const gEb = 1 / 1000;
          G[e][e] += gEb;
          G[b][b] += gEb;
          G[e][b] -= gEb;
          G[b][e] -= gEb;
          I[e] += 0.65 * gEb;
          I[b] -= 0.65 * gEb;
        }
        stampResistor(e, c, on ? 10 : 1e8);
      } else if (comp.kind === 'zener_diode') {
        const a = getNet(comp.id, 'A');
        const k = getNet(comp.id, 'K');
        const va = a >= 0 ? voltages[a] : 0;
        const vk = k >= 0 ? voltages[k] : 0;
        const vz = Math.max(1.2, Number(comp.props.breakdownV ?? 5.1));
        const vf = 0.7;
        if (iter > 0 && va - vk > vf && a >= 0 && k >= 0) {
          const g = 1 / 10;
          G[a][a] += g;
          G[k][k] += g;
          G[a][k] -= g;
          G[k][a] -= g;
          I[a] += vf * g;
          I[k] -= vf * g;
        } else if (iter > 0 && vk - va > vz && a >= 0 && k >= 0) {
          // Reverse Zener breakdown clamping K above A by Vz
          const g = 1 / 10;
          G[k][k] += g;
          G[a][a] += g;
          G[k][a] -= g;
          G[a][k] -= g;
          I[k] += vz * g;
          I[a] -= vz * g;
        } else {
          stampResistor(a, k, 1e8);
        }
      } else if (comp.kind === 'opamp') {
        const inP = getNet(comp.id, 'IN+');
        const inM = getNet(comp.id, 'IN-');
        const out = getNet(comp.id, 'OUT');
        const vp = inP >= 0 ? voltages[inP] : 0;
        const vm = inM >= 0 ? voltages[inM] : 0;
        if (out >= 0) {
          const vMax = Number(comp.props.vcc ?? 5.0);
          const vMin = Number(comp.props.vee ?? 0.0);
          const g = 1 / 50;
          const A = 1000;
          const rawOut = (vp - vm) * A;
          if (iter > 0 && rawOut > vMax) {
            G[out][out] += g;
            I[out] += vMax * g;
          } else if (iter > 0 && rawOut < vMin) {
            G[out][out] += g;
            I[out] += vMin * g;
          } else {
            G[out][out] += g;
            if (inP >= 0) G[out][inP] -= A * g;
            if (inM >= 0) G[out][inM] += A * g;
          }
        }
      } else if (comp.kind === 'timer_555') {
        const gndNet = getNet(comp.id, 'GND');
        const trigNet = getNet(comp.id, 'TRIG');
        const outNet = getNet(comp.id, 'OUT');
        const rstNet = getNet(comp.id, 'RST');
        const vccNet = getNet(comp.id, 'VCC');
        const disNet = getNet(comp.id, 'DIS');
        const thrsNet = getNet(comp.id, 'THRS');
        const ctrlNet = getNet(comp.id, 'CTRL');
        const vcc = vccNet >= 0 ? voltages[vccNet] : 0;
        const gnd = gndNet >= 0 ? voltages[gndNet] : 0;
        if (vcc - gnd >= 4.0) {
          const vCtrl = ctrlNet >= 0 ? voltages[ctrlNet] : gnd + ((vcc - gnd) * 2) / 3;
          const vTrigThresh = gnd + (vCtrl - gnd) * 0.5;
          let q = Boolean(nextTimer555Q[comp.id]);
          if (iter === 1) {
            const vRst = rstNet >= 0 ? voltages[rstNet] : vcc;
            const vThrs = thrsNet >= 0 ? voltages[thrsNet] : gnd;
            const vTrig = trigNet >= 0 ? voltages[trigNet] : vcc;
            if (vRst < gnd + 0.7) q = false;
            else if (vThrs > vCtrl) q = false;
            else if (vTrig < vTrigThresh) q = true;
            nextTimer555Q[comp.id] = q;
          }
          if (outNet >= 0) {
            const gOut = 1 / 25;
            G[outNet][outNet] += gOut;
            I[outNet] += (q ? Math.max(gnd, vcc - 1.2) : gnd) * gOut;
          }
          if (disNet >= 0 && gndNet >= 0) {
            stampResistor(disNet, gndNet, q ? 1e8 : 0.5);
          }
        }
      } else if (comp.kind === 'nmos_fet') {
        const g = getNet(comp.id, 'G');
        const d = getNet(comp.id, 'D');
        const s = getNet(comp.id, 'S');
        const vg = g >= 0 ? voltages[g] : 0;
        const vs = s >= 0 ? voltages[s] : 0;
        const on = iter > 0 && vg - vs > Number(comp.props.vth ?? 2.0);
        stampResistor(d, s, on ? 0.5 : 1e8);
      } else if (comp.kind === 'relay') {
        const cp = getNet(comp.id, 'COIL+');
        const cm = getNet(comp.id, 'COIL-');
        const vCoil = Math.abs((cp >= 0 ? voltages[cp] : 0) - (cm >= 0 ? voltages[cm] : 0));
        stampResistor(cp, cm, 70);
        const energized = vCoil > 3.0;
        const com = getNet(comp.id, 'COM');
        stampResistor(com, getNet(comp.id, 'NO'), energized ? 0.05 : 1e8);
        stampResistor(com, getNet(comp.id, 'NC'), energized ? 1e8 : 0.05);
      } else if (comp.kind === 'keypad_4x4') {
        const pk = comp.props.pressedKey as unknown as { row: number; col: number } | undefined;
        if (pk && pk.row >= 0 && pk.row < 4 && pk.col >= 0 && pk.col < 4) {
          stampResistor(getNet(comp.id, `R${pk.row + 1}`), getNet(comp.id, `C${pk.col + 1}`), 0.05);
        }
      } else if (comp.kind === 'logic_and' || comp.kind === 'logic_or' || comp.kind === 'logic_not') {
        const a = getNet(comp.id, 'A');
        const b = getNet(comp.id, 'B');
        const y = getNet(comp.id, 'Y');
        const va = a >= 0 ? voltages[a] : 0;
        const vb = b >= 0 ? voltages[b] : 0;
        let outHigh = false;
        if (comp.kind === 'logic_and') outHigh = va > 2.0 && vb > 2.0;
        else if (comp.kind === 'logic_or') outHigh = va > 2.0 || vb > 2.0;
        else outHigh = va <= 2.0;
        if (y >= 0) {
          const g = 1 / 40;
          G[y][y] += g;
          I[y] += (outHigh ? 5.0 : 0.0) * g;
        }
      } else if (comp.kind === 'capacitor') {
        const p1 = getNet(comp.id, '1');
        const p2 = getNet(comp.id, '2');
        if (prevState && dtSec > 0) {
          const C = Math.max(1e-9, Number(comp.props.capacitanceUf ?? 100) * 1e-6);
          const geq = C / dtSec;
          const vPrev = prevState.capVoltages[comp.id] ?? 0;
          const ieq = geq * vPrev;
          if (p1 >= 0) {
            G[p1][p1] += geq;
            I[p1] += ieq;
          }
          if (p2 >= 0) {
            G[p2][p2] += geq;
            I[p2] -= ieq;
          }
          if (p1 >= 0 && p2 >= 0) {
            G[p1][p2] -= geq;
            G[p2][p1] -= geq;
          }
        } else {
          // DC steady state: high leakage resistance
          stampResistor(p1, p2, 1e7);
        }
      } else if (comp.kind === 'button') {
        stampResistor(
          getNet(comp.id, '1'),
          getNet(comp.id, '2'),
          Boolean(comp.props.pressed) ? 0.05 : 1e8
        );
      } else if (comp.kind === 'button_4pin') {
        const p1a = getNet(comp.id, '1A');
        const p1b = getNet(comp.id, '1B');
        const p2a = getNet(comp.id, '2A');
        const p2b = getNet(comp.id, '2B');
        stampResistor(p1a, p1b, 0.02);
        stampResistor(p2a, p2b, 0.02);
        stampResistor(p1a, p2a, Boolean(comp.props.pressed) ? 0.05 : 1e8);
      } else if (comp.kind === 'toggle_switch') {
        stampResistor(
          getNet(comp.id, '1'),
          getNet(comp.id, '2'),
          Boolean(comp.props.closed) ? 0.05 : 1e8
        );
      } else if (comp.kind === 'dip_switch_4') {
        for (let ch = 1; ch <= 4; ch++) {
          stampResistor(
            getNet(comp.id, `${ch}A`),
            getNet(comp.id, `${ch}B`),
            Boolean(comp.props[`sw${ch}`]) ? 0.05 : 1e8
          );
        }
      } else if (comp.kind === 'clock_gen') {
        const vccNet = getNet(comp.id, 'VCC');
        const gndNet = getNet(comp.id, 'GND');
        const outNet = getNet(comp.id, 'OUT');
        const vcc = vccNet >= 0 ? voltages[vccNet] : 5.0;
        const gnd = gndNet >= 0 ? voltages[gndNet] : 0;
        const freqHz = Math.max(0.1, Number(comp.props.freqHz ?? 2));
        const ampV = Math.max(1, Number(comp.props.amplitudeV ?? 5));
        const t = (prevState?.clockTimeSec ?? 0) + dtSec;
        const high = Math.floor(t * freqHz * 2) % 2 === 0;
        const targetV = high ? Math.min(vcc > gnd + 1 ? vcc : ampV, ampV) : gnd;
        if (outNet >= 0) {
          const gOut = 1 / 25;
          G[outNet][outNet] += gOut;
          I[outNet] += targetV * gOut;
        }
      } else if (comp.kind === 'slide_switch') {
        const closed = Boolean(comp.props.closed);
        const com = getNet(comp.id, 'COM');
        const p1 = getNet(comp.id, '1');
        const p2 = getNet(comp.id, '2');
        stampResistor(com, p1, closed ? 1e8 : 0.05);
        stampResistor(com, p2, closed ? 0.05 : 1e8);
      } else if (comp.kind === 'potentiometer') {
        const p1 = getNet(comp.id, '1');
        const pw = getNet(comp.id, 'W');
        const p2 = getNet(comp.id, '2');
        const totalR = Math.max(10, Number(comp.props.resistanceOhms ?? 10000));
        const wiper = Math.min(0.99, Math.max(0.01, Number(comp.props.wiper ?? 0.5)));
        stampResistor(p1, pw, totalR * wiper);
        stampResistor(pw, p2, totalR * (1 - wiper));
      } else if (comp.kind === 'buzzer') {
        stampResistor(getNet(comp.id, '+'), getNet(comp.id, '-'), 150);
      } else if (comp.kind === 'dc_motor') {
        stampResistor(getNet(comp.id, '+'), getNet(comp.id, '-'), 24);
      } else if (comp.kind === 'esc_bldc') {
        stampResistor(getNet(comp.id, 'VBAT'), getNet(comp.id, 'GND'), 120);
        stampResistor(getNet(comp.id, 'SIG'), getNet(comp.id, 'GND'), 10000);
      } else if (comp.kind === 'ina219_current') {
        stampResistor(getNet(comp.id, 'VIN+'), getNet(comp.id, 'VIN-'), 0.1);
      } else if (comp.kind === 'buck_lm2596') {
        stampResistor(getNet(comp.id, 'IN+'), getNet(comp.id, 'IN-'), 450);
      } else if (comp.kind === 'pdb_drone') {
        const vbat = getNet(comp.id, 'VBAT');
        const gnd = getNet(comp.id, 'GND');
        const egnd = getNet(comp.id, 'EGND');
        if (gnd >= 0 && egnd >= 0) stampResistor(gnd, egnd, 0.02);
        for (const escPin of ['ESC1', 'ESC2', 'ESC3', 'ESC4']) {
          const enet = getNet(comp.id, escPin);
          if (vbat >= 0 && enet >= 0) stampResistor(vbat, enet, 0.02);
        }
      } else if (comp.kind === 'bldc_motor') {
        const a = getNet(comp.id, 'A');
        const b = getNet(comp.id, 'B');
        const c = getNet(comp.id, 'C');
        if (a >= 0 && b >= 0) stampResistor(a, b, 12);
        if (b >= 0 && c >= 0) stampResistor(b, c, 12);
      } else if (comp.kind === 'rc_receiver_ibus') {
        stampResistor(getNet(comp.id, 'VCC'), getNet(comp.id, 'GND'), 1000);
      } else if (comp.kind === 'fpv_vtx_58g') {
        stampResistor(getNet(comp.id, 'VCC'), getNet(comp.id, 'GND'), 28);
      } else if (comp.kind === 'solenoid') {
        stampResistor(getNet(comp.id, '+'), getNet(comp.id, '-'), 18);
      } else if (comp.kind === 'fan_dc') {
        stampResistor(getNet(comp.id, '+'), getNet(comp.id, '-'), 30);
      } else if (comp.kind === 'pump_water') {
        stampResistor(getNet(comp.id, '+'), getNet(comp.id, '-'), 16);
      } else if (comp.kind === 'vibration_motor') {
        stampResistor(getNet(comp.id, '+'), getNet(comp.id, '-'), 35);
      } else if (comp.kind === 'peltier') {
        stampResistor(getNet(comp.id, '+'), getNet(comp.id, '-'), 4);
      } else if (comp.kind === 'led' || comp.kind === 'diode') {
        const a = getNet(comp.id, 'A');
        const k = getNet(comp.id, 'K');
        const vf = Number(comp.props.forwardVoltage ?? (comp.kind === 'diode' ? 0.7 : 2.0));
        const va = a >= 0 ? voltages[a] : 0;
        const vk = k >= 0 ? voltages[k] : 0;
        const estCurrentA = (va - vk - vf) / 25;
        const conducting =
          iter === 0 ? true : va - vk > vf * 0.95 && estCurrentA >= 0.00005;
        ledConducting.set(comp.id, conducting);

        if (conducting && a >= 0 && k >= 0) {
          const rOn = 25;
          const g = 1 / rOn;
          G[a][a] += g;
          G[k][k] += g;
          G[a][k] -= g;
          G[k][a] -= g;
          I[a] += vf * g;
          I[k] -= vf * g;
        } else if (va - vk > 0.3 && a >= 0 && k >= 0) {
          // Sub-threshold diode knee resistance when current is below 50 uA
          stampResistor(a, k, 50000);
        } else {
          stampResistor(a, k, 1e8);
        }
      }
    }

    voltages = solveLinearSystem(G, I);
    if (iter > 1) {
      let maxDelta = 0;
      for (let i = 0; i < n; i++) {
        const d = Math.abs(voltages[i] - prevVoltages[i]);
        if (d > maxDelta) maxDelta = d;
      }
      if (maxDelta < 1e-4) break;
    }
  }

  const netVoltages: Record<string, number> = {};
  netNames.forEach((name, idx) => {
    netVoltages[name] = Number(voltages[idx].toFixed(3));
  });

  const ledBrightness: Record<string, number> = {};
  const blownComponents: Record<string, string> = {};
  const rgbColors: Record<string, { r: number; g: number; b: number }> = {};
  const servoAngles: Record<string, number> = {};
  const buzzerActive: Record<string, boolean> = {};
  const motorSpeed: Record<string, number> = {};
  const sevenSegMask: Record<string, number> = {};
  const displayPowered: Record<string, boolean> = {};
  const componentCurrentsMa: Record<string, number> = {};
  const componentPowerMw: Record<string, number> = {};
  const pinVoltages: Record<string, number> = {};
  const escPhaseNetV = new Map<number, number>();
  const nextTransientState: TransientState = {
    capVoltages: {},
    indCurrents: {},
    timer555Q: nextTimer555Q,
    blownFuses: nextBlownFuses,
    clockTimeSec: (prevState?.clockTimeSec ?? 0) + dtSec,
  };

  for (const [key, netName] of pinToNet.entries()) {
    const idx = netIndex.get(netName);
    if (idx !== undefined) {
      pinVoltages[key] = Number((voltages[idx] ?? 0).toFixed(3));
    }
  }

  for (const comp of components) {
    if (comp.kind === 'resistor') {
      const a = getNet(comp.id, '1');
      const b = getNet(comp.id, '2');
      const va = a >= 0 ? voltages[a] : 0;
      const vb = b >= 0 ? voltages[b] : 0;
      const r = Math.max(1, Number(comp.props.resistanceOhms ?? 220));
      const iMa = ((va - vb) / r) * 1000;
      const pMw = Math.abs((va - vb) * iMa);
      componentCurrentsMa[comp.id] = Number(iMa.toFixed(4));
      componentPowerMw[comp.id] = Number(pMw.toFixed(4));
      if (pMw > 250) {
        blownComponents[comp.id] = `Thermal overload (${pMw.toFixed(0)} mW > 250 mW 1/4W)`;
      }
    } else if (comp.kind === 'capacitor') {
      const p1 = getNet(comp.id, '1');
      const p2 = getNet(comp.id, '2');
      const v1 = p1 >= 0 ? voltages[p1] : 0;
      const v2 = p2 >= 0 ? voltages[p2] : 0;
      nextTransientState.capVoltages[comp.id] = v1 - v2;
    } else if (comp.kind === 'inductor') {
      const p1 = getNet(comp.id, '1');
      const p2 = getNet(comp.id, '2');
      const v1 = p1 >= 0 ? voltages[p1] : 0;
      const v2 = p2 >= 0 ? voltages[p2] : 0;
      const L = Math.max(1e-6, Number(comp.props.inductanceMh ?? 10) * 1e-3);
      const geq = dtSec > 0 ? Math.min(10, dtSec / L) : 0;
      const iPrev = prevState?.indCurrents[comp.id] ?? 0;
      nextTransientState.indCurrents[comp.id] = iPrev + geq * (v1 - v2);
    } else if (comp.kind === 'led') {
      const a = getNet(comp.id, 'A');
      const k = getNet(comp.id, 'K');
      const va = a >= 0 ? voltages[a] : 0;
      const vk = k >= 0 ? voltages[k] : 0;
      const vf = Number(comp.props.forwardVoltage ?? 2.0);
      const vd = va - vk;
      const currentMa = vd > vf && ledConducting.get(comp.id) ? ((vd - vf) / 25) * 1000 : 0;
      componentCurrentsMa[comp.id] = Number(currentMa.toFixed(2));
      componentPowerMw[comp.id] = Number(Math.abs(vd * currentMa).toFixed(2));
      if (vd >= 3.4 || currentMa > 30) {
        blownComponents[comp.id] = `Overcurrent (${currentMa.toFixed(0)} mA > 30 mA max)`;
        ledBrightness[comp.id] = 0;
      } else if (vd < -5.5) {
        blownComponents[comp.id] = `Reverse overvoltage (${vd.toFixed(1)}V)`;
        ledBrightness[comp.id] = 0;
      } else {
        ledBrightness[comp.id] = Math.min(1, Math.max(0, currentMa / 15));
      }
    } else if (comp.kind === 'rgb_led') {
      const k = getNet(comp.id, 'K');
      const vk = k >= 0 ? voltages[k] : 0;
      const rV = (getNet(comp.id, 'R') >= 0 ? voltages[getNet(comp.id, 'R')] : 0) - vk;
      const gV = (getNet(comp.id, 'G') >= 0 ? voltages[getNet(comp.id, 'G')] : 0) - vk;
      const bV = (getNet(comp.id, 'B') >= 0 ? voltages[getNet(comp.id, 'B')] : 0) - vk;
      if (rV >= 3.4 || gV >= 3.4 || bV >= 3.4) {
        blownComponents[comp.id] = `Overvoltage (${Math.max(rV, gV, bV).toFixed(1)}V > 3.3V max)`;
        rgbColors[comp.id] = { r: 0, g: 0, b: 0 };
      } else {
        rgbColors[comp.id] = {
          r: rV > 1.8 ? 1 : 0,
          g: gV > 1.8 ? 1 : 0,
          b: bV > 1.8 ? 1 : 0,
        };
      }
    } else if (comp.kind === 'buzzer') {
      const vp = getNet(comp.id, '+') >= 0 ? voltages[getNet(comp.id, '+')] : 0;
      const vn = getNet(comp.id, '-') >= 0 ? voltages[getNet(comp.id, '-')] : 0;
      const diff = vp - vn;
      const iMa = (diff / 150) * 1000;
      componentCurrentsMa[comp.id] = Number(iMa.toFixed(2));
      componentPowerMw[comp.id] = Number(Math.abs(diff * iMa).toFixed(2));
      buzzerActive[comp.id] = Math.abs(diff) > 1.8;
    } else if (comp.kind === 'dc_motor') {
      const vp = getNet(comp.id, '+') >= 0 ? voltages[getNet(comp.id, '+')] : 0;
      const vn = getNet(comp.id, '-') >= 0 ? voltages[getNet(comp.id, '-')] : 0;
      const diff = vp - vn;
      const iMa = (diff / 24) * 1000;
      componentCurrentsMa[comp.id] = Number(iMa.toFixed(2));
      componentPowerMw[comp.id] = Number(Math.abs(diff * iMa).toFixed(2));
      motorSpeed[comp.id] = Math.abs(diff) > 0.5 ? Math.max(-1, Math.min(1, diff / 5.0)) : 0;
    } else if (comp.kind === 'esc_bldc') {
      const vbat = getNet(comp.id, 'VBAT') >= 0 ? voltages[getNet(comp.id, 'VBAT')] : 0;
      const vgnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
      const vsig = getNet(comp.id, 'SIG') >= 0 ? voltages[getNet(comp.id, 'SIG')] : 0;
      const vSupply = vbat - vgnd;
      const sigDiff = vsig - vgnd;
      const armed = vSupply >= 5.5;
      const throttle = armed && sigDiff > 0.4 ? Math.max(0, Math.min(1, (sigDiff - 0.4) / 4.1)) : 0;
      const kv = Number(comp.props.kvRating ?? 2300);
      const rpm = Math.round(throttle * vSupply * kv * 0.65);
      const iMa = armed ? 45 + throttle * 1800 : 0;
      componentCurrentsMa[comp.id] = Number(iMa.toFixed(1));
      componentPowerMw[comp.id] = Number(Math.abs(vSupply * iMa).toFixed(1));
      motorSpeed[comp.id] = rpm;
      const phaseV = Number((vSupply * throttle).toFixed(2));
      pinVoltages[`${comp.id}:A`] = phaseV;
      pinVoltages[`${comp.id}:B`] = phaseV;
      pinVoltages[`${comp.id}:C`] = phaseV;
      for (const p of ['A', 'B', 'C']) {
        const nIdx = getNet(comp.id, p);
        if (nIdx >= 0) escPhaseNetV.set(nIdx, Math.max(escPhaseNetV.get(nIdx) ?? 0, phaseV));
      }
    } else if (comp.kind === 'fuse') {
      const v1 = getNet(comp.id, '1') >= 0 ? voltages[getNet(comp.id, '1')] : 0;
      const v2 = getNet(comp.id, '2') >= 0 ? voltages[getNet(comp.id, '2')] : 0;
      const ratingMa = Math.max(10, Number(comp.props.ratingMa ?? 500));
      if (nextBlownFuses[comp.id]) {
        componentCurrentsMa[comp.id] = 0;
        componentPowerMw[comp.id] = 0;
        blownComponents[comp.id] = `Fuse blown (> ${ratingMa} mA)`;
      } else {
        const iMa = (Math.abs(v1 - v2) / 0.1) * 1000;
        componentCurrentsMa[comp.id] = Number(iMa.toFixed(2));
        componentPowerMw[comp.id] = Number((Math.abs(v1 - v2) * iMa).toFixed(2));
        if (iMa > ratingMa) {
          nextBlownFuses[comp.id] = true;
          blownComponents[comp.id] = `Fuse blown (${iMa.toFixed(0)} mA > ${ratingMa} mA)`;
        }
      }
    } else if (comp.kind === 'zener_diode') {
      const a = getNet(comp.id, 'A');
      const k = getNet(comp.id, 'K');
      const va = a >= 0 ? voltages[a] : 0;
      const vk = k >= 0 ? voltages[k] : 0;
      const vz = Math.max(1.2, Number(comp.props.breakdownV ?? 5.1));
      let iMa = 0;
      if (va - vk > 0.7) iMa = ((va - vk - 0.7) / 10) * 1000;
      else if (vk - va > vz) iMa = -((vk - va - vz) / 10) * 1000;
      componentCurrentsMa[comp.id] = Number(iMa.toFixed(2));
      componentPowerMw[comp.id] = Number(Math.abs((va - vk) * iMa).toFixed(2));
    } else if (comp.kind === 'potentiometer') {
      const v1 = getNet(comp.id, '1') >= 0 ? voltages[getNet(comp.id, '1')] : 0;
      const vw = getNet(comp.id, 'W') >= 0 ? voltages[getNet(comp.id, 'W')] : 0;
      const v2 = getNet(comp.id, '2') >= 0 ? voltages[getNet(comp.id, '2')] : 0;
      const totalR = Math.max(10, Number(comp.props.resistanceOhms ?? 10000));
      const wiper = Math.min(0.99, Math.max(0.01, Number(comp.props.wiper ?? 0.5)));
      const i1 = (v1 - vw) / (totalR * wiper);
      const i2 = (vw - v2) / (totalR * (1 - wiper));
      const pMw = (Math.abs((v1 - vw) * i1) + Math.abs((vw - v2) * i2)) * 1000;
      componentCurrentsMa[comp.id] = Number((Math.max(Math.abs(i1), Math.abs(i2)) * 1000).toFixed(3));
      componentPowerMw[comp.id] = Number(pMw.toFixed(3));
    } else if (
      comp.kind === 'solenoid' ||
      comp.kind === 'fan_dc' ||
      comp.kind === 'pump_water' ||
      comp.kind === 'vibration_motor' ||
      comp.kind === 'peltier'
    ) {
      const vp = getNet(comp.id, '+') >= 0 ? voltages[getNet(comp.id, '+')] : 0;
      const vn = getNet(comp.id, '-') >= 0 ? voltages[getNet(comp.id, '-')] : 0;
      const rMap: Record<string, number> = {
        solenoid: 18,
        fan_dc: 30,
        pump_water: 16,
        vibration_motor: 35,
        peltier: 4,
      };
      const r = rMap[comp.kind] ?? 24;
      const iMa = ((vp - vn) / r) * 1000;
      componentCurrentsMa[comp.id] = Number(iMa.toFixed(2));
      componentPowerMw[comp.id] = Number(Math.abs((vp - vn) * iMa).toFixed(2));
    } else if (comp.kind === 'flex_sensor') {
      const v1 = getNet(comp.id, '1') >= 0 ? voltages[getNet(comp.id, '1')] : 0;
      const v2 = getNet(comp.id, '2') >= 0 ? voltages[getNet(comp.id, '2')] : 0;
      const angle = Math.max(0, Math.min(90, Number(comp.props.flexAngle ?? 0)));
      const rFlex = 10000 + angle * 280;
      const iMa = ((v1 - v2) / rFlex) * 1000;
      componentCurrentsMa[comp.id] = Number(iMa.toFixed(4));
      componentPowerMw[comp.id] = Number(Math.abs((v1 - v2) * iMa).toFixed(4));
    } else if (comp.kind === 'servo') {
      const sig = getNet(comp.id, 'SIG') >= 0 ? voltages[getNet(comp.id, 'SIG')] : 0;
      const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
      servoAngles[comp.id] = vcc > 3.0 ? (sig > 2.0 ? 150 : 30) : Number(comp.props.angle ?? 90);
    } else if (comp.kind === 'seven_seg') {
      const com = getNet(comp.id, 'COM') >= 0 ? voltages[getNet(comp.id, 'COM')] : 0;
      let mask = 0;
      ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach((seg, idx) => {
        const sNet = getNet(comp.id, seg);
        const sv = sNet >= 0 ? voltages[sNet] : 0;
        if (sv - com > 1.8) mask |= 1 << idx;
      });
      sevenSegMask[comp.id] = mask;
    } else if (
      comp.kind === 'lcd_16x2' ||
      comp.kind === 'oled_128x64' ||
      comp.kind === 'neopixel_ring' ||
      comp.kind === 'led_matrix_8x8'
    ) {
      const vccNet = getNet(comp.id, 'VCC');
      const gndNet = getNet(comp.id, 'GND');
      const vcc = vccNet >= 0 ? voltages[vccNet] : 0;
      const gnd = gndNet >= 0 ? voltages[gndNet] : 0;
      displayPowered[comp.id] = vcc - gnd >= 2.8;
    }
  }

  // Propagate ESC 3-phase drive to connected BLDC motors & compute VTX telemetry
  for (const comp of components) {
    if (comp.kind === 'bldc_motor') {
      const nA = getNet(comp.id, 'A');
      const nB = getNet(comp.id, 'B');
      const nC = getNet(comp.id, 'C');
      const phaseV = Math.max(
        escPhaseNetV.get(nA) ?? (nA >= 0 ? Math.abs(voltages[nA]) : 0),
        escPhaseNetV.get(nB) ?? (nB >= 0 ? Math.abs(voltages[nB]) : 0),
        escPhaseNetV.get(nC) ?? (nC >= 0 ? Math.abs(voltages[nC]) : 0)
      );
      const kv = Number(comp.props.kvRating ?? 2300);
      const rpm = phaseV > 0.5 ? Math.round(phaseV * kv * 0.65) : 0;
      const iMa = phaseV > 0.5 ? Number((phaseV * 180).toFixed(1)) : 0;
      motorSpeed[comp.id] = rpm;
      componentCurrentsMa[comp.id] = iMa;
      componentPowerMw[comp.id] = Number((phaseV * iMa).toFixed(1));
    } else if (comp.kind === 'fpv_vtx_58g') {
      const vcc = getNet(comp.id, 'VCC') >= 0 ? voltages[getNet(comp.id, 'VCC')] : 0;
      const gnd = getNet(comp.id, 'GND') >= 0 ? voltages[getNet(comp.id, 'GND')] : 0;
      const diff = vcc - gnd;
      displayPowered[comp.id] = diff >= 4.5;
      const iMa = diff >= 4.5 ? (diff / 28) * 1000 : 0;
      componentCurrentsMa[comp.id] = Number(iMa.toFixed(1));
      componentPowerMw[comp.id] = Number(Math.abs(diff * iMa).toFixed(1));
    }
  }

  return {
    netVoltages,
    pinVoltages,
    ledBrightness,
    blownComponents,
    rgbColors,
    servoAngles,
    buzzerActive,
    motorSpeed,
    sevenSegMask,
    displayPowered,
    componentCurrentsMa,
    componentPowerMw,
    nextTransientState,
  };
}
