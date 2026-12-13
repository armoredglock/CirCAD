import {
  AVRIOPort,
  AVRTimer,
  AVRUSART,
  CPU,
  PinState,
  avrInstruction,
  portBConfig,
  portCConfig,
  portDConfig,
  timer0Config,
  usart0Config,
} from 'avr8js';
import type { SchematicComponent } from '../types/eda';
import type { DrivenPin } from './circuitSolver';

export function parseIntelHex(hex: string, target: Uint8Array): void {
  const lines = hex.split(/\r?\n/);
  let baseAddr = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith(':') || line.length < 11) continue;
    const byteCount = parseInt(line.slice(1, 3), 16);
    const addr = parseInt(line.slice(3, 7), 16);
    const recordType = parseInt(line.slice(7, 9), 16);
    if (recordType === 0) {
      for (let i = 0; i < byteCount; i++) {
        const b = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
        const fullAddr = baseAddr + addr + i;
        if (fullAddr < target.length) {
          target[fullAddr] = b;
        }
      }
    } else if (recordType === 2) {
      baseAddr = parseInt(line.slice(9, 13), 16) << 4;
    } else if (recordType === 4) {
      baseAddr = parseInt(line.slice(9, 13), 16) << 16;
    } else if (recordType === 1) {
      break;
    }
  }
}

// Tiny AVR instruction emitters for built-in ATmega328P firmware presets
const avr = {
  nop: () => 0x0000,
  ldi: (rd: number, k: number) =>
    0xe000 | ((k & 0xf0) << 4) | ((rd - 16) << 4) | (k & 0x0f),
  out: (ioAddr: number, rr: number) =>
    0xb800 | ((ioAddr & 0x30) << 5) | (rr << 4) | (ioAddr & 0x0f),
  in: (rd: number, ioAddr: number) =>
    0xb000 | ((ioAddr & 0x30) << 5) | (rd << 4) | (ioAddr & 0x0f),
  eor: (rd: number, rr: number) =>
    0x2400 | ((rr & 0x10) << 5) | ((rd & 0x10) << 4) | ((rd & 0x0f) << 4) | (rr & 0x0f),
  dec: (rd: number) => 0x940a | (rd << 4),
  brne: (offsetWords: number) => 0xf401 | ((offsetWords & 0x7f) << 3),
  rjmp: (offsetWords: number) => 0xc000 | (offsetWords & 0x0fff),
  sbi: (ioAddr: number, bit: number) => 0x9a00 | (ioAddr << 3) | (bit & 7),
  cbi: (ioAddr: number, bit: number) => 0x9800 | (ioAddr << 3) | (bit & 7),
  sbic: (ioAddr: number, bit: number) => 0x9900 | (ioAddr << 3) | (bit & 7),
  sbis: (ioAddr: number, bit: number) => 0x9b00 | (ioAddr << 3) | (bit & 7),
  sts: (addr16: number, rr: number) => [0x9200 | (rr << 4), addr16],
  lsl: (rd: number) => 0x0c00 | ((rd & 0x10) << 5) | ((rd & 0x10) << 4) | ((rd & 0x0f) << 4) | (rd & 0x0f),
};

const IO_DDRB = 0x04;
const IO_PORTB = 0x05;
const IO_DDRD = 0x0a;
const IO_PIND = 0x09;

function buildBlinkD13Program(): Uint16Array {
  // Toggle PB5 (D13) with nested delay loop (~250ms at 16MHz, scaled in sim)
  const prog: number[] = [
    avr.ldi(16, 0x20), // r16 = 0b00100000 (PB5)
    avr.out(IO_DDRB, 16), // DDRB = 0x20
    avr.ldi(17, 0x00), // r17 = 0
    // loop:
    avr.eor(17, 16), // toggle bit 5
    avr.out(IO_PORTB, 17), // PORTB = r17
    avr.ldi(18, 40), // outer
    avr.ldi(19, 250), // mid
    avr.ldi(20, 250), // inner
    avr.dec(20),
    avr.brne(-2),
    avr.dec(19),
    avr.brne(-5),
    avr.dec(18),
    avr.brne(-8),
    avr.rjmp(-12),
  ];
  return new Uint16Array(prog);
}

function buildButtonToLedProgram(): Uint16Array {
  // PD2 (D2) input with pull-down/external button -> drives PB5 (D13)
  const prog: number[] = [
    avr.ldi(16, 0x20), // PB5 output
    avr.out(IO_DDRB, 16),
    avr.ldi(16, 0x00),
    avr.out(IO_DDRD, 16), // PORTD inputs
    // poll:
    avr.sbis(IO_PIND, 2), // skip next if PD2 is HIGH
    avr.rjmp(2), // jump to off
    avr.sbi(IO_PORTB, 5), // LED ON
    avr.rjmp(-4), // back to poll
    avr.cbi(IO_PORTB, 5), // LED OFF
    avr.rjmp(-6), // back to poll
  ];
  return new Uint16Array(prog);
}

function buildChaserProgram(): Uint16Array {
  // Cycles PB0..PB5 (D8..D13)
  const prog: number[] = [
    avr.ldi(16, 0x3f), // PB0..PB5 outputs
    avr.out(IO_DDRB, 16),
    avr.ldi(17, 0x01),
    // loop:
    avr.out(IO_PORTB, 17),
    avr.lsl(17),
    avr.ldi(18, 0x40),
    avr.eor(18, 17), // check if shifted past PB5
    avr.brne(1),
    avr.ldi(17, 0x01),
    // delay
    avr.ldi(19, 25),
    avr.ldi(20, 250),
    avr.ldi(21, 200),
    avr.dec(21),
    avr.brne(-2),
    avr.dec(20),
    avr.brne(-5),
    avr.dec(19),
    avr.brne(-8),
    avr.rjmp(-16),
  ];
  return new Uint16Array(prog);
}

function buildUartHelloProgram(): Uint16Array {
  // Enable USART0 TX, send 'OK\n' repeatedly and blink PB5
  const prog: number[] = [
    avr.ldi(16, 0x20),
    avr.out(IO_DDRB, 16),
    avr.ldi(16, 103), // 9600 baud @ 16MHz
    ...avr.sts(0x00c4, 16), // UBRR0L
    avr.ldi(16, 0x08), // TXEN0
    ...avr.sts(0x00c1, 16), // UCSR0B
    avr.ldi(17, 0x00),
    // loop:
    avr.ldi(22, 0x20),
    avr.eor(17, 22),
    avr.out(IO_PORTB, 17),
    avr.ldi(16, 79), // 'O'
    ...avr.sts(0x00c6, 16),
    avr.ldi(16, 75), // 'K'
    ...avr.sts(0x00c6, 16),
    avr.ldi(16, 10), // '\n'
    ...avr.sts(0x00c6, 16),
    // delay
    avr.ldi(19, 30),
    avr.ldi(20, 250),
    avr.ldi(21, 200),
    avr.dec(21),
    avr.brne(-2),
    avr.dec(20),
    avr.brne(-5),
    avr.dec(19),
    avr.brne(-8),
    avr.rjmp(-22),
  ];
  return new Uint16Array(prog);
}

export const AVR_FIRMWARE_PRESETS: Record<string, { label: string; description: string }> = {
  blink_d13: {
    label: 'Blink D13 (PB5)',
    description: 'Toggles digital pin D13 (PB5) continuously using AVR machine code.',
  },
  button_to_led: {
    label: 'Button D2 -> LED D13',
    description: 'Reads digital input D2 (PD2) and mirrors its state to D13 (PB5).',
  },
  chaser_d8_d13: {
    label: 'Chaser D8..D13',
    description: 'Shifts a HIGH bit across PORTB pins D8 through D13.',
  },
  uart_hello: {
    label: 'UART Serial + Blink',
    description: 'Sends "OK" over USART0 (9600 baud) while blinking D13.',
  },
};

export interface AvrInstance {
  componentId: string;
  cpu: CPU;
  portB: AVRIOPort;
  portC: AVRIOPort;
  portD: AVRIOPort;
  usart: AVRUSART;
  firmwareKey: string;
  pinStates: Record<string, boolean>;
  serialBuffer: string;
}

export function createAvrInstance(
  componentId: string,
  firmwareKey: string,
  customHex?: string,
  onSerialLine?: (line: string) => void
): AvrInstance {
  const cpu = new CPU(new Uint16Array(0x8000));
  if (customHex && customHex.trim().length > 0) {
    parseIntelHex(customHex, cpu.progBytes);
  } else {
    let words: Uint16Array;
    switch (firmwareKey) {
      case 'button_to_led':
        words = buildButtonToLedProgram();
        break;
      case 'chaser_d8_d13':
        words = buildChaserProgram();
        break;
      case 'uart_hello':
        words = buildUartHelloProgram();
        break;
      case 'blink_d13':
      default:
        words = buildBlinkD13Program();
        break;
    }
    cpu.progMem.set(words);
  }

  const portB = new AVRIOPort(cpu, portBConfig);
  const portC = new AVRIOPort(cpu, portCConfig);
  const portD = new AVRIOPort(cpu, portDConfig);
  new AVRTimer(cpu, timer0Config);
  const usart = new AVRUSART(cpu, usart0Config, 16e6);

  const instance: AvrInstance = {
    componentId,
    cpu,
    portB,
    portC,
    portD,
    usart,
    firmwareKey,
    pinStates: {},
    serialBuffer: '',
  };

  usart.onByteTransmit = (byte: number) => {
    const ch = String.fromCharCode(byte);
    if (ch === '\n') {
      if (onSerialLine && instance.serialBuffer.trim().length > 0) {
        onSerialLine(`[${componentId} UART] ${instance.serialBuffer.trim()}`);
      }
      instance.serialBuffer = '';
    } else if (ch !== '\r') {
      instance.serialBuffer += ch;
    }
  };

  return instance;
}

const PORT_B_PINS: Array<[number, string]> = [
  [0, 'D8'],
  [1, 'D9'],
  [2, 'D10'],
  [3, 'D11'],
  [4, 'D12'],
  [5, 'D13'],
];
const PORT_C_PINS: Array<[number, string]> = [
  [0, 'A0'],
  [1, 'A1'],
  [2, 'A2'],
  [3, 'A3'],
  [4, 'A4'],
  [5, 'A5'],
];
const PORT_D_PINS: Array<[number, string]> = [
  [1, 'TX1'],
  [2, 'D2'],
  [4, 'D4'],
  [5, 'D5'],
  [6, 'D6'],
  [7, 'D7'],
];

export function stepAvrInstance(
  inst: AvrInstance,
  cyclesToRun: number,
  inputPinVoltages: Record<string, number>
): DrivenPin[] {
  // Feed external input voltages into AVR ports
  for (const [bit, pinId] of PORT_D_PINS) {
    const v = inputPinVoltages[pinId];
    if (v !== undefined && inst.portD.pinState(bit) === PinState.Input) {
      inst.portD.setPin(bit, v > 2.2);
    }
  }
  for (const [bit, pinId] of PORT_B_PINS) {
    const v = inputPinVoltages[pinId];
    if (v !== undefined && inst.portB.pinState(bit) === PinState.Input) {
      inst.portB.setPin(bit, v > 2.2);
    }
  }

  const targetCycles = inst.cpu.cycles + cyclesToRun;
  while (inst.cpu.cycles < targetCycles) {
    avrInstruction(inst.cpu);
    inst.cpu.tick();
  }

  const driven: DrivenPin[] = [];
  const collectPort = (port: AVRIOPort, mapping: Array<[number, string]>) => {
    for (const [bit, pinId] of mapping) {
      const state = port.pinState(bit);
      if (state === PinState.High) {
        inst.pinStates[pinId] = true;
        driven.push({ componentId: inst.componentId, pinId, voltage: 5.0, impedanceOhms: 35 });
      } else if (state === PinState.Low) {
        inst.pinStates[pinId] = false;
        driven.push({ componentId: inst.componentId, pinId, voltage: 0.0, impedanceOhms: 35 });
      } else {
        inst.pinStates[pinId] = (inputPinVoltages[pinId] ?? 0) > 2.2;
      }
    }
  };

  collectPort(inst.portB, PORT_B_PINS);
  collectPort(inst.portC, PORT_C_PINS);
  collectPort(inst.portD, PORT_D_PINS);

  return driven;
}

export function stepBehavioralMcu(
  comp: SchematicComponent,
  simTimeMs: number
): { driven: DrivenPin[]; pinStates: Record<string, boolean> } {
  const driven: DrivenPin[] = [];
  const pinStates: Record<string, boolean> = {};
  const phase = Math.floor(simTimeMs / 400) % 2 === 0;

  if (comp.kind === 'esp32_devkit' || comp.kind === 'esp32_s3') {
    const io2 = phase;
    const io5 = !phase;
    pinStates['IO2'] = io2;
    pinStates['IO5'] = io5;
    driven.push(
      { componentId: comp.id, pinId: 'IO2', voltage: io2 ? 3.3 : 0, impedanceOhms: 40 },
      { componentId: comp.id, pinId: 'IO5', voltage: io5 ? 3.3 : 0, impedanceOhms: 40 }
    );
  } else if (comp.kind === 'esp32_c3') {
    pinStates['IO8'] = phase;
    driven.push({ componentId: comp.id, pinId: 'IO8', voltage: phase ? 3.3 : 0, impedanceOhms: 40 });
  } else if (comp.kind === 'esp8266_nodemcu') {
    pinStates['D4'] = phase;
    driven.push({
      componentId: comp.id,
      pinId: 'D4',
      voltage: phase ? 3.3 : 0,
      impedanceOhms: 40,
    });
  } else if (comp.kind === 'rpi_pico' || comp.kind === 'rpi_pico_w') {
    const gp25 = phase;
    const gp15 = Math.floor(simTimeMs / 200) % 2 === 0;
    pinStates['GP25'] = gp25;
    pinStates['GP15'] = gp15;
    driven.push(
      { componentId: comp.id, pinId: 'GP25', voltage: gp25 ? 3.3 : 0, impedanceOhms: 40 },
      { componentId: comp.id, pinId: 'GP15', voltage: gp15 ? 3.3 : 0, impedanceOhms: 40 }
    );
  } else if (comp.kind === 'stm32_bluepill' || comp.kind === 'stm32_blackpill') {
    pinStates['PC13'] = phase;
    driven.push({
      componentId: comp.id,
      pinId: 'PC13',
      voltage: phase ? 3.3 : 0,
      impedanceOhms: 40,
    });
  } else if (
    comp.kind === 'arduino_mega' ||
    comp.kind === 'arduino_nano_every' ||
    comp.kind === 'arduino_leonardo' ||
    comp.kind === 'arduino_pro_mini' ||
    comp.kind === 'arduino_uno_r4_minima' ||
    comp.kind === 'arduino_uno_r4_wifi' ||
    comp.kind === 'arduino_uno_r4_minima_in' ||
    comp.kind === 'arduino_uno_r4_wifi_in'
  ) {
    pinStates['D13'] = phase;
    driven.push({
      componentId: comp.id,
      pinId: 'D13',
      voltage: phase ? 5.0 : 0,
      impedanceOhms: 40,
    });
  } else if (comp.kind === 'esp32_cam') {
    pinStates['GPIO4'] = phase;
    driven.push({
      componentId: comp.id,
      pinId: 'GPIO4',
      voltage: phase ? 3.3 : 0,
      impedanceOhms: 40,
    });
  } else if (comp.kind === 'rpi_4' || comp.kind === 'rpi_5') {
    pinStates['GPIO17'] = phase;
    pinStates['GPIO18'] = !phase;
    driven.push(
      { componentId: comp.id, pinId: 'GPIO17', voltage: phase ? 3.3 : 0, impedanceOhms: 40 },
      { componentId: comp.id, pinId: 'GPIO18', voltage: !phase ? 3.3 : 0, impedanceOhms: 40 }
    );
  } else if (comp.kind === 'teensy_41') {
    pinStates['D13'] = phase;
    driven.push({
      componentId: comp.id,
      pinId: 'D13',
      voltage: phase ? 3.3 : 0,
      impedanceOhms: 40,
    });
  } else if (comp.kind === 'bbc_microbit') {
    pinStates['P0'] = phase;
    pinStates['P1'] = !phase;
    driven.push(
      { componentId: comp.id, pinId: 'P0', voltage: phase ? 3.3 : 0, impedanceOhms: 40 },
      { componentId: comp.id, pinId: 'P1', voltage: !phase ? 3.3 : 0, impedanceOhms: 40 }
    );
  } else if (comp.kind === 'attiny85') {
    pinStates['PB0'] = phase;
    driven.push({
      componentId: comp.id,
      pinId: 'PB0',
      voltage: phase ? 5.0 : 0,
      impedanceOhms: 40,
    });
  }

  return { driven, pinStates };
}
