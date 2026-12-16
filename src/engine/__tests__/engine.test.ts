import { describe, expect, it } from 'vitest';
import { createArduinoStarterProject } from '../../library/templates';
import { exportSchematicSvg } from '../cadExporters';
import { runCircuitDoctor } from '../circuitDoctor';
import { solveCircuit } from '../circuitSolver';
import { createAvrInstance, stepAvrInstance } from '../mcuSimulator';
import { extractNetlist } from '../netlist';
import { computeRatsnest, exportGerberBundle, runDrc } from '../pcbEngine';
import type { SchematicComponent } from '../../types/eda';

describe('CircuitForge Core Engines', () => {
  it('extracts nets accurately from the Arduino starter schematic', () => {
    const proj = createArduinoStarterProject();
    const nets = extractNetlist(proj.components, proj.wires);

    const gndNet = nets.find((n) => n.name === 'GND');
    expect(gndNet).toBeDefined();
    expect(gndNet!.pins.some((p) => p.refDes === 'D1' && p.pinId === 'K')).toBe(true);
    expect(gndNet!.pins.some((p) => p.refDes === 'U1' && p.pinId === 'GND1')).toBe(true);

    const d13Net = nets.find((n) =>
      n.pins.some((p) => p.refDes === 'U1' && p.pinId === 'D13')
    );
    expect(d13Net).toBeDefined();
    expect(d13Net!.pins.some((p) => p.refDes === 'R1' && p.pinId === '1')).toBe(true);
  });

  it('solves LED current and brightness when D13 is driven HIGH', () => {
    const proj = createArduinoStarterProject();
    const nets = extractNetlist(proj.components, proj.wires);
    const result = solveCircuit(proj.components, nets, [
      { componentId: 'u1', pinId: 'D13', voltage: 5.0, impedanceOhms: 35 },
    ]);

    expect(result.componentCurrentsMa['d1']).toBeGreaterThan(8);
    expect(result.ledBrightness['d1']).toBeGreaterThan(0.5);
  });

  it('executes real avr8js machine code to toggle PB5 (D13) and transmit UART', () => {
    const blinkAvr = createAvrInstance('u1', 'blink_d13');
    const initialDriven = stepAvrInstance(blinkAvr, 50, {});
    const d13Initial = initialDriven.find((d) => d.pinId === 'D13')?.voltage;
    expect(d13Initial).toBe(5.0);

    // Run enough cycles to pass the delay loop and toggle PB5 LOW
    let sawLow = false;
    for (let i = 0; i < 60; i++) {
      const driven = stepAvrInstance(blinkAvr, 200000, {});
      if (driven.find((d) => d.pinId === 'D13')?.voltage === 0.0) {
        sawLow = true;
        break;
      }
    }
    expect(sawLow).toBe(true);

    // Test UART transmit
    const lines: string[] = [];
    const uartAvr = createAvrInstance('u1', 'uart_hello', undefined, (l) => lines.push(l));
    stepAvrInstance(uartAvr, 100000, {});
    expect(lines.some((l) => l.includes('OK'))).toBe(true);
  });

  it('computes PCB ratsnest, runs DRC, and exports valid RS-274X Gerbers', () => {
    const proj = createArduinoStarterProject();
    const nets = extractNetlist(proj.components, proj.wires);
    const ratsnest = computeRatsnest(proj.pcb.footprints, nets, proj.pcb.traces);
    expect(ratsnest.length).toBeGreaterThan(0);

    const drc = runDrc(proj.pcb.board, proj.pcb.footprints, proj.pcb.traces, ratsnest);
    expect(drc.some((v) => v.code === 'UNROUTED_NETS')).toBe(true);

    const gerbers = exportGerberBundle(proj.pcb.board, proj.pcb.footprints, proj.pcb.traces);
    expect(gerbers['F.Cu.gbr']).toContain('%FSLAX46Y46*%');
    expect(gerbers['Edge.Cuts.gbr']).toContain('M02*');
    expect(gerbers['drill.drl']).toContain('METRIC,TZ');
  });

  it('reduces current to microamps and turns off LED when resistance is raised to 1999999 ohms', () => {
    const proj = createArduinoStarterProject();
    proj.components = proj.components.map((c) =>
      c.id === 'r1' ? { ...c, props: { ...c.props, resistanceOhms: 1999999 } } : c
    );
    const nets = extractNetlist(proj.components, proj.wires);
    const solved = solveCircuit(proj.components, nets, [
      { componentId: 'u1', pinId: 'D13', voltage: 5.0, impedanceOhms: 35 },
    ]);
    expect(solved.ledBrightness['d1']).toBe(0);
    expect(solved.componentCurrentsMa['r1']).toBeGreaterThan(0);
    expect(solved.componentCurrentsMa['r1']).toBeLessThan(0.01);
    expect(solved.pinVoltages['d1:A']).toBeGreaterThan(3.0);
  });

  it('connects breadboard power rails and vertical 5-hole strips electrically', () => {
    const components: SchematicComponent[] = [
      { id: 'bb1', refDes: 'BB1', kind: 'breadboard', x: 0, y: 0, rotation: 0, props: {} },
      { id: 'v1', refDes: 'PWR1', kind: 'vcc', x: 1, y: -1, rotation: 0, props: { voltage: 5 } },
      { id: 'r1', refDes: 'R1', kind: 'resistor', x: 10, y: 10, rotation: 0, props: { resistanceOhms: 1000 } },
      { id: 'g1', refDes: 'GND1', kind: 'gnd', x: 1, y: 2, rotation: 0, props: {} },
    ];
    // Connect VCC(2,1) -> BB1.TP1(2,1) -> internal rail -> BB1.TP8(16,1) -> R1.1(10,11)
    // Connect R1.2(14,11) -> BB1.T4A(5,4) -> internal strip -> BB1.T4B(5,5) -> BB1.TN5(10,2) -> internal rail -> GND(2,2)
    const wires = [
      { id: 'w1', points: [{ x: 16, y: 1 }, { x: 10, y: 11 }] },
      { id: 'w2', points: [{ x: 14, y: 11 }, { x: 5, y: 4 }] },
      { id: 'w3', points: [{ x: 5, y: 5 }, { x: 10, y: 2 }] },
    ];
    const nets = extractNetlist(components, wires);
    const solved = solveCircuit(components, nets, []);
    expect(solved.componentCurrentsMa['r1']).toBeCloseTo(5.0, 1);
  });

  it('blasts an LED when high voltage is applied directly without a resistor', () => {
    const components: SchematicComponent[] = [
      { id: 'v1', refDes: 'VCC', kind: 'vcc', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'd1', refDes: 'D1', kind: 'led', x: 4, y: 0, rotation: 0, props: { color: 'red', forwardVoltage: 2.0 } },
      { id: 'g1', refDes: 'GND', kind: 'gnd', x: 10, y: 0, rotation: 0, props: {} },
    ];
    // VCC pin is at (0+1, 0+2) = (1,2), LED A at (4,1), LED K at (8,1), GND pin at (10+1, 0+0) = (11,0)
    const wires = [
      { id: 'w1', points: [{ x: 1, y: 2 }, { x: 4, y: 1 }] },
      { id: 'w2', points: [{ x: 8, y: 1 }, { x: 11, y: 0 }] },
    ];
    const nets = extractNetlist(components, wires);
    const solved = solveCircuit(components, nets, []);
    expect(solved.blownComponents['d1']).toBeDefined();
    expect(solved.ledBrightness['d1']).toBe(0);
  });

  it('regulates voltage accurately with a Zener diode and resistor divider', () => {
    // 9V -> R1(1k) -> Zener K, Zener A -> GND
    const components: SchematicComponent[] = [
      { id: 'v1', refDes: 'VCC', kind: 'vcc', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'r1', refDes: 'R1', kind: 'resistor', x: 4, y: 0, rotation: 0, props: { resistanceOhms: 1000 } },
      { id: 'dz1', refDes: 'DZ1', kind: 'zener_diode', x: 10, y: 0, rotation: 0, props: { breakdownV: 5.1 } },
      { id: 'g1', refDes: 'GND', kind: 'gnd', x: 16, y: 0, rotation: 0, props: {} },
    ];
    // VCC(1,2) -> R1.1(4,1); R1.2(8,1) -> (8,0) -> (14,0) -> DZ1.K(14,1); DZ1.A(10,1) -> GND(17,0)
    const wires = [
      { id: 'w1', points: [{ x: 1, y: 2 }, { x: 4, y: 1 }] },
      { id: 'w2', points: [{ x: 8, y: 1 }, { x: 8, y: 0 }, { x: 14, y: 0 }, { x: 14, y: 1 }] },
      { id: 'w3', points: [{ x: 10, y: 1 }, { x: 17, y: 0 }] },
    ];
    const nets = extractNetlist(components, wires);
    const solved = solveCircuit(components, nets, []);
    expect(solved.pinVoltages['dz1:K']).toBeGreaterThan(5.0);
    expect(solved.pinVoltages['dz1:K']).toBeLessThan(5.3);
  });

  it('solves an op-amp voltage follower accurately', () => {
    const components: SchematicComponent[] = [
      { id: 'v1', refDes: 'VCC', kind: 'vcc', x: 0, y: 0, rotation: 0, props: { voltage: 3.0 } },
      { id: 'u1', refDes: 'U1', kind: 'opamp', x: 4, y: 0, rotation: 0, props: { vcc: 5, vee: 0 } },
    ];
    // VCC(1,2) -> U1.IN+(4,1); U1.OUT(9,2) -> U1.IN-(4,3)
    const wires = [
      { id: 'w1', points: [{ x: 1, y: 2 }, { x: 4, y: 1 }] },
      { id: 'w2', points: [{ x: 9, y: 2 }, { x: 4, y: 3 }] },
    ];
    const nets = extractNetlist(components, wires);
    const solved = solveCircuit(components, nets, []);
    expect(solved.pinVoltages['u1:OUT']).toBeCloseTo(3.0, 1);
  });

  it('blows a fuse on overcurrent and opens the circuit on the next step', () => {
    const components: SchematicComponent[] = [
      { id: 'v1', refDes: 'VCC', kind: 'vcc', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'f1', refDes: 'F1', kind: 'fuse', x: 4, y: 0, rotation: 0, props: { ratingMa: 500 } },
      { id: 'r1', refDes: 'R1', kind: 'resistor', x: 10, y: 0, rotation: 0, props: { resistanceOhms: 5 } },
      { id: 'g1', refDes: 'GND', kind: 'gnd', x: 16, y: 0, rotation: 0, props: {} },
    ];
    // VCC(1,2) -> F1.1(4,1); F1.2(8,1) -> R1.1(10,1); R1.2(14,1) -> GND(17,0)
    const wires = [
      { id: 'w1', points: [{ x: 1, y: 2 }, { x: 4, y: 1 }] },
      { id: 'w2', points: [{ x: 8, y: 1 }, { x: 10, y: 1 }] },
      { id: 'w3', points: [{ x: 14, y: 1 }, { x: 17, y: 0 }] },
    ];
    const nets = extractNetlist(components, wires);
    const step1 = solveCircuit(components, nets, []);
    expect(step1.blownComponents['f1']).toBeDefined();
    expect(step1.nextTransientState.blownFuses?.['f1']).toBe(true);

    const step2 = solveCircuit(components, nets, [], step1.nextTransientState, 0.04);
    expect(step2.componentCurrentsMa['r1']).toBeLessThan(0.01);
  });

  it('flags MCU GPIO pin over-current in Circuit Doctor when load exceeds pin rating', () => {
    const components: SchematicComponent[] = [
      { id: 'u1', refDes: 'U1', kind: 'arduino_uno', x: 0, y: 0, rotation: 0, props: {} },
      { id: 'r1', refDes: 'R1', kind: 'resistor', x: 20, y: 0, rotation: 0, props: { resistanceOhms: 50 } },
    ];
    const nets = [
      {
        name: 'D13',
        pins: [
          { componentId: 'u1', refDes: 'U1', pinId: 'D13', pinName: '13' },
          { componentId: 'r1', refDes: 'R1', pinId: '1', pinName: '1' },
        ],
      },
    ];
    const staticIssues = runCircuitDoctor(components, nets);
    expect(staticIssues.some((i) => i.id === 'gpio-rlow-u1-D13')).toBe(true);

    const liveIssues = runCircuitDoctor(components, nets, { r1: 35.5 });
    expect(liveIssues.some((i) => i.id === 'gpio-oc-live-u1-D13' && i.title.includes('35.5 mA'))).toBe(true);
  });

  it('exports a valid vector SVG schematic with project title, components, and wires', () => {
    const proj = createArduinoStarterProject();
    const nets = extractNetlist(proj.components, proj.wires);
    const svg = exportSchematicSvg(proj, nets, 'dark');
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('Arduino Uno — Blink &amp; Button');
    expect(svg).toContain('<polyline');
    expect(svg.trim().endsWith('</svg>')).toBe(true);
  });

  it('simulates Drone BLDC ESC 5V BEC output and PWM throttle RPM', () => {
    const components: SchematicComponent[] = [
      { id: 'vbat', refDes: 'BAT1', kind: 'vcc', x: 0, y: 0, rotation: 0, props: { voltage: 11.1 } },
      { id: 'vsig', refDes: 'PWM1', kind: 'vcc', x: 0, y: 4, rotation: 0, props: { voltage: 4.5 } },
      { id: 'g1', refDes: 'GND', kind: 'gnd', x: 0, y: 8, rotation: 0, props: {} },
      { id: 'esc1', refDes: 'ESC1', kind: 'esc_bldc', x: 10, y: 0, rotation: 0, props: { maxAmps: 30, becVoltage: 5, kvRating: 2300 } },
    ];
    const nets = [
      { name: 'VBAT', pins: [{ componentId: 'vbat', refDes: 'BAT1', pinId: 'VCC', pinName: 'VCC' }, { componentId: 'esc1', refDes: 'ESC1', pinId: 'VBAT', pinName: 'VBAT+' }] },
      { name: 'GND', pins: [{ componentId: 'g1', refDes: 'GND', pinId: 'GND', pinName: 'GND' }, { componentId: 'esc1', refDes: 'ESC1', pinId: 'GND', pinName: 'GND' }] },
      { name: 'SIG', pins: [{ componentId: 'vsig', refDes: 'PWM1', pinId: 'VCC', pinName: 'VCC' }, { componentId: 'esc1', refDes: 'ESC1', pinId: 'SIG', pinName: 'PWM' }] },
      { name: 'BEC5V', pins: [{ componentId: 'esc1', refDes: 'ESC1', pinId: 'BEC', pinName: '5V_BEC' }] },
    ];
    const solved = solveCircuit(components, nets, []);
    expect(solved.pinVoltages['esc1:BEC']).toBeCloseTo(5.0, 1);
    expect(solved.motorSpeed['esc1']).toBeGreaterThan(10000);
    expect(solved.pinVoltages['esc1:A']).toBeGreaterThan(10.0);
  });

  it('simulates full drone power & propulsion chain (3S LiPo -> PDB -> RC RX -> ESC -> BLDC Motor)', () => {
    const components: SchematicComponent[] = [
      { id: 'bat', refDes: 'BAT1', kind: 'lipo_3s', x: 0, y: 0, rotation: 0, props: { voltage: 11.1, capacityMah: 2200 } },
      { id: 'pdb', refDes: 'PDB1', kind: 'pdb_drone', x: 10, y: 0, rotation: 0, props: { bec5v: 5, bec12v: 12 } },
      { id: 'rx', refDes: 'RX1', kind: 'rc_receiver_ibus', x: 10, y: 10, rotation: 0, props: { throttlePct: 60 } },
      { id: 'esc', refDes: 'ESC1', kind: 'esc_bldc', x: 20, y: 0, rotation: 0, props: { maxAmps: 30, becVoltage: 5, kvRating: 2300 } },
      { id: 'mot', refDes: 'M1', kind: 'bldc_motor', x: 30, y: 0, rotation: 0, props: { kvRating: 2300 } },
    ];
    const nets = [
      { name: 'VBAT', pins: [{ componentId: 'bat', refDes: 'BAT1', pinId: '+', pinName: 'VBAT+' }, { componentId: 'pdb', refDes: 'PDB1', pinId: 'VBAT', pinName: 'BAT+' }] },
      { name: 'GND', pins: [{ componentId: 'bat', refDes: 'BAT1', pinId: '-', pinName: 'GND-' }, { componentId: 'pdb', refDes: 'PDB1', pinId: 'GND', pinName: 'BAT-' }, { componentId: 'pdb', refDes: 'PDB1', pinId: 'EGND', pinName: 'ESC_GND' }, { componentId: 'rx', refDes: 'RX1', pinId: 'GND', pinName: 'GND' }, { componentId: 'esc', refDes: 'ESC1', pinId: 'GND', pinName: 'GND' }] },
      { name: '5V_BEC', pins: [{ componentId: 'pdb', refDes: 'PDB1', pinId: '5V', pinName: '5V_BEC' }, { componentId: 'rx', refDes: 'RX1', pinId: 'VCC', pinName: '5V' }] },
      { name: 'ESC1_PWR', pins: [{ componentId: 'pdb', refDes: 'PDB1', pinId: 'ESC1', pinName: 'ESC1+' }, { componentId: 'esc', refDes: 'ESC1', pinId: 'VBAT', pinName: 'VBAT+' }] },
      { name: 'THR', pins: [{ componentId: 'rx', refDes: 'RX1', pinId: 'CH3', pinName: 'CH3_THR' }, { componentId: 'esc', refDes: 'ESC1', pinId: 'SIG', pinName: 'PWM' }] },
      { name: 'PH_A', pins: [{ componentId: 'esc', refDes: 'ESC1', pinId: 'A', pinName: 'PH_A' }, { componentId: 'mot', refDes: 'M1', pinId: 'A', pinName: 'PH_A' }] },
    ];
    const solved = solveCircuit(components, nets, []);
    expect(solved.pinVoltages['pdb:5V']).toBeCloseTo(5.0, 1);
    expect(solved.motorSpeed['esc']).toBeGreaterThan(8000);
    expect(solved.motorSpeed['mot']).toBeGreaterThan(8000);
  });

  it('merges nets wirelessly when two Net Labels share the same name', () => {
    const components: SchematicComponent[] = [
      { id: 'v1', refDes: 'VCC', kind: 'vcc', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'n1', refDes: 'NET1', kind: 'net_label', x: 4, y: 0, rotation: 0, props: { netLabel: 'BUS_5V' } },
      { id: 'n2', refDes: 'NET2', kind: 'net_label', x: 20, y: 0, rotation: 0, props: { netLabel: 'bus_5v' } },
      { id: 'r1', refDes: 'R1', kind: 'resistor', x: 24, y: 0, rotation: 0, props: { resistanceOhms: 1000 } },
      { id: 'g1', refDes: 'GND', kind: 'gnd', x: 30, y: 0, rotation: 0, props: {} },
    ];
    // VCC(1,2)->NET1(4,1), NET2(20,1)->R1.1(24,1), R1.2(28,1)->GND(31,0)
    const wires = [
      { id: 'w1', points: [{ x: 1, y: 2 }, { x: 4, y: 1 }] },
      { id: 'w2', points: [{ x: 20, y: 1 }, { x: 24, y: 1 }] },
      { id: 'w3', points: [{ x: 28, y: 1 }, { x: 31, y: 0 }] },
    ];
    const nets = extractNetlist(components, wires);
    const solved = solveCircuit(components, nets, []);
    expect(solved.pinVoltages['r1:1']).toBeCloseTo(5.0, 1);
    expect(solved.componentCurrentsMa['r1']).toBeCloseTo(5.0, 1);
  });
});
