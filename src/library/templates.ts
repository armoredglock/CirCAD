import { COMPONENT_LIBRARY, getPinWorldGridPos } from '../library/components';
import { syncFootprintsFromSchematic } from '../engine/pcbEngine';
import { getDefaultSketchForBoard } from '../engine/sketchRunner';
import type { CircuitProject, ComponentKind, SchematicComponent } from '../types/eda';

function makeLedCircuitForPin(
  mcu: SchematicComponent,
  outputPinId: string,
  gndPinId: string,
  ledColor: string,
  customName: string
): CircuitProject {
  const def = COMPONENT_LIBRARY[mcu.kind];
  const outPos = getPinWorldGridPos(mcu, outputPinId)!;
  const gndPos = getPinWorldGridPos(mcu, gndPinId)!;

  const isTop = outPos.y === mcu.y;
  const isLeft = outPos.x === mcu.x && outputPinId === 'PC13';
  const rX = isTop ? mcu.x + def.width + 2 : isLeft ? outPos.x - 6 : outPos.x + 3;
  const rY = isTop ? mcu.y - 3 : outPos.y - 1;
  const dX = isTop ? mcu.x + def.width + 8 : isLeft ? outPos.x - 12 : outPos.x + 9;
  const dY = rY;

  const components: CircuitProject['components'] = [
    mcu,
    {
      id: 'r1',
      refDes: 'R1',
      kind: 'resistor',
      x: rX,
      y: rY,
      rotation: 0,
      props: { resistanceOhms: 220 },
    },
    {
      id: 'd1',
      refDes: 'D1',
      kind: 'led',
      x: dX,
      y: dY,
      rotation: 0,
      props: { color: ledColor, forwardVoltage: 2.0 },
    },
    {
      id: 'gnd1',
      refDes: 'GND1',
      kind: 'gnd',
      x: dX + 3,
      y: dY + 3,
      rotation: 0,
      props: {},
    },
    {
      id: 'gnd2',
      refDes: 'GND2',
      kind: 'gnd',
      x: gndPos.x - 1,
      y: gndPos.y + 2,
      rotation: 0,
      props: {},
    },
  ];

  const rPin1 = getPinWorldGridPos(components[1], '1')!;
  const rPin2 = getPinWorldGridPos(components[1], '2')!;
  const dPinA = getPinWorldGridPos(components[2], 'A')!;
  const dPinK = getPinWorldGridPos(components[2], 'K')!;
  const g1Pin = getPinWorldGridPos(components[3], 'GND')!;
  const g2Pin = getPinWorldGridPos(components[4], 'GND')!;

  const wires: CircuitProject['wires'] = [
    {
      id: 'w1',
      points: isTop ? [outPos, { x: outPos.x, y: rPin1.y }, rPin1] : [outPos, rPin1],
    },
    { id: 'w2', points: [rPin2, dPinA] },
    { id: 'w3', points: [dPinK, g1Pin] },
    { id: 'w4', points: [gndPos, g2Pin] },
  ];

  const board = { widthMm: 280, heightMm: 180 };
  return {
    name: customName,
    code: getDefaultSketchForBoard(mcu.kind),
    components,
    wires,
    pcb: {
      board,
      footprints: syncFootprintsFromSchematic(components, [], board),
      traces: [],
      vias: [],
    },
  };
}

export function createStarterForBoard(boardKey: string, customName?: string): CircuitProject {
  if (boardKey === 'blank') {
    return {
      name: customName || 'Untitled Board',
      code: getDefaultSketchForBoard('arduino_uno'),
      components: [],
      wires: [],
      pcb: { board: { widthMm: 280, heightMm: 180 }, footprints: [], traces: [], vias: [] },
    };
  }

  if (boardKey === 'arduino' || boardKey === 'arduino_uno') {
    return createArduinoStarterProject(customName);
  }
  if (boardKey === 'esp32' || boardKey === 'esp32_devkit') {
    return createEsp32StarterProject(customName);
  }
  if (boardKey === 'pico' || boardKey === 'rpi_pico') {
    return createPicoStarterProject(customName);
  }

  const configs: Record<string, { kind: ComponentKind; pin: string; gnd: string; x: number; y: number; color: string }> = {
    arduino_nano: { kind: 'arduino_nano', pin: 'D13', gnd: 'GND1', x: 6, y: 8, color: 'green' },
    arduino_nano_every: { kind: 'arduino_nano_every', pin: 'D13', gnd: 'GND1', x: 6, y: 8, color: 'amber' },
    arduino_mega: { kind: 'arduino_mega', pin: 'D13', gnd: 'GND1', x: 6, y: 6, color: 'red' },
    arduino_leonardo: { kind: 'arduino_leonardo', pin: 'D13', gnd: 'GND1', x: 6, y: 6, color: 'blue' },
    arduino_uno_r4_minima: { kind: 'arduino_uno_r4_minima', pin: 'D13', gnd: 'GND1', x: 6, y: 6, color: 'blue' },
    arduino_uno_r4_wifi: { kind: 'arduino_uno_r4_wifi', pin: 'D13', gnd: 'GND1', x: 6, y: 6, color: 'red' },
    arduino_uno_r4_minima_in: { kind: 'arduino_uno_r4_minima_in', pin: 'D13', gnd: 'GND1', x: 6, y: 6, color: 'blue' },
    arduino_uno_r4_wifi_in: { kind: 'arduino_uno_r4_wifi_in', pin: 'D13', gnd: 'GND1', x: 6, y: 6, color: 'red' },
    esp32_s3: { kind: 'esp32_s3', pin: 'IO2', gnd: 'GND', x: 6, y: 4, color: 'blue' },
    esp32_c3: { kind: 'esp32_c3', pin: 'IO8', gnd: 'GND', x: 6, y: 4, color: 'red' },
    esp8266_nodemcu: { kind: 'esp8266_nodemcu', pin: 'D4', gnd: 'GND', x: 6, y: 4, color: 'blue' },
    rpi_pico_w: { kind: 'rpi_pico_w', pin: 'GP25', gnd: 'GND1', x: 6, y: 4, color: 'green' },
    stm32_bluepill: { kind: 'stm32_bluepill', pin: 'PC13', gnd: 'GND', x: 18, y: 4, color: 'red' },
    stm32_blackpill: { kind: 'stm32_blackpill', pin: 'PC13', gnd: 'GND', x: 18, y: 4, color: 'blue' },
    attiny85: { kind: 'attiny85', pin: 'PB0', gnd: 'GND', x: 6, y: 6, color: 'amber' },
    rpi_4: { kind: 'rpi_4', pin: 'GPIO17', gnd: 'GND', x: 6, y: 5, color: 'green' },
    rpi_5: { kind: 'rpi_5', pin: 'GPIO17', gnd: 'GND', x: 6, y: 5, color: 'green' },
    teensy_41: { kind: 'teensy_41', pin: 'D13', gnd: 'GND', x: 6, y: 6, color: 'amber' },
    arduino_pro_mini: { kind: 'arduino_pro_mini', pin: 'D13', gnd: 'GND', x: 6, y: 6, color: 'blue' },
    esp32_cam: { kind: 'esp32_cam', pin: 'GPIO4', gnd: 'GND', x: 6, y: 5, color: 'amber' },
    bbc_microbit: { kind: 'bbc_microbit', pin: 'P0', gnd: 'GND', x: 6, y: 6, color: 'red' },
  };

  const cfg = configs[boardKey] ?? configs.arduino_nano;
  const mcu: SchematicComponent = {
    id: 'u1',
    refDes: 'U1',
    kind: cfg.kind,
    x: cfg.x,
    y: cfg.y,
    rotation: 0,
    props: { firmware: 'blink_d13' },
  };
  return makeLedCircuitForPin(mcu, cfg.pin, cfg.gnd, cfg.color, customName || `${cfg.kind} Starter`);
}

export function createArduinoStarterProject(customName?: string): CircuitProject {
  const mcu: SchematicComponent = {
    id: 'u1',
    refDes: 'U1',
    kind: 'arduino_uno',
    x: 6,
    y: 6,
    rotation: 0,
    props: { firmware: 'blink_d13', clockMHz: 16 },
  };

  // D13 is at (8, 6), D2 is at (18, 6), GND1 is at (11, 17)
  const components: CircuitProject['components'] = [
    mcu,
    { id: 'r1', refDes: 'R1', kind: 'resistor', x: 10, y: 2, rotation: 0, props: { resistanceOhms: 220 } },
    { id: 'd1', refDes: 'D1', kind: 'led', x: 16, y: 2, rotation: 0, props: { color: 'red', forwardVoltage: 2.0 } },
    { id: 'gnd1', refDes: 'GND1', kind: 'gnd', x: 20, y: 4, rotation: 0, props: {} },
    { id: 'gnd2', refDes: 'GND2', kind: 'gnd', x: 10, y: 19, rotation: 0, props: {} },
    { id: 'sw1', refDes: 'SW1', kind: 'button', x: 23, y: 5, rotation: 0, props: { pressed: false } },
    { id: 'vcc1', refDes: 'PWR1', kind: 'vcc', x: 28, y: 4, rotation: 0, props: { voltage: 5.0 } },
    { id: 'r2', refDes: 'R2', kind: 'resistor', x: 21, y: 7, rotation: 90, props: { resistanceOhms: 10000 } },
    { id: 'gnd3', refDes: 'GND3', kind: 'gnd', x: 21, y: 11, rotation: 0, props: {} },
  ];

  const wires: CircuitProject['wires'] = [
    { id: 'w1', points: [{ x: 8, y: 6 }, { x: 8, y: 3 }, { x: 10, y: 3 }] },
    { id: 'w2', points: [{ x: 14, y: 3 }, { x: 16, y: 3 }] },
    { id: 'w3', points: [{ x: 20, y: 3 }, { x: 21, y: 3 }, { x: 21, y: 4 }] },
    { id: 'w4', points: [{ x: 11, y: 17 }, { x: 11, y: 19 }] },
    { id: 'w5', points: [{ x: 18, y: 6 }, { x: 18, y: 5 }, { x: 23, y: 5 }, { x: 23, y: 6 }] },
    { id: 'w6', points: [{ x: 27, y: 6 }, { x: 29, y: 6 }] },
    { id: 'w7', points: [{ x: 22, y: 5 }, { x: 22, y: 7 }] },
  ];

  const board = { widthMm: 280, heightMm: 180 };
  return {
    name: customName || 'Arduino Uno — Blink & Button',
    code: getDefaultSketchForBoard('arduino_uno'),
    components,
    wires,
    pcb: {
      board,
      footprints: syncFootprintsFromSchematic(components, [], board),
      traces: [],
      vias: [],
    },
  };
}

export function createEsp32StarterProject(customName?: string): CircuitProject {
  const mcu: SchematicComponent = {
    id: 'u1',
    refDes: 'U1',
    kind: 'esp32_devkit',
    x: 6,
    y: 4,
    rotation: 0,
    props: { firmware: 'esp32_blink', wifiEnabled: true },
  };
  return makeLedCircuitForPin(mcu, 'IO2', 'GND', 'blue', customName || 'ESP32 DevKit — GPIO2 LED');
}

export function createPicoStarterProject(customName?: string): CircuitProject {
  const mcu: SchematicComponent = {
    id: 'u1',
    refDes: 'U1',
    kind: 'rpi_pico',
    x: 6,
    y: 4,
    rotation: 0,
    props: { firmware: 'pico_blink', clockMHz: 133 },
  };
  return makeLedCircuitForPin(mcu, 'GP25', 'GND1', 'green', customName || 'Raspberry Pi Pico — GP25 LED');
}
