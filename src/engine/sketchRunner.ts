import type { FirmwareLanguage, SchematicComponent } from '../types/eda';
import type { DrivenPin } from './circuitSolver';

export interface SketchStep {
  op: 'write' | 'delay' | 'serial' | 'if_read';
  pin?: string;
  value?: boolean;
  ms?: number;
  text?: string;
  thenSteps?: SketchStep[];
  elseSteps?: SketchStep[];
}

export interface CompiledSketch {
  setupSteps: SketchStep[];
  loopSteps: SketchStep[];
  errors: string[];
}

export function getDefaultSketchForBoard(
  kind: SchematicComponent['kind'],
  language: FirmwareLanguage = 'ino'
): string {
  const defaultPin =
    kind === 'esp32_devkit' || kind === 'esp32_s3'
      ? 'IO2'
      : kind === 'esp32_c3'
      ? 'IO8'
      : kind === 'esp32_cam'
      ? 'GPIO4'
      : kind === 'rpi_pico' || kind === 'rpi_pico_w'
      ? 'GP25'
      : kind === 'rpi_4' || kind === 'rpi_5'
      ? 'GPIO17'
      : kind === 'stm32_bluepill' || kind === 'stm32_blackpill'
      ? 'PC13'
      : kind === 'esp8266_nodemcu'
      ? 'D4'
      : kind === 'attiny85'
      ? 'PB0'
      : kind === 'bbc_microbit'
      ? 'P0'
      : '13';

  if (language === 'python') {
    return `# MicroPython Firmware (${kind})
from machine import Pin
import time

led = Pin("${defaultPin}", Pin.OUT)

while True:
    led.value(1)
    print("${defaultPin} HIGH")
    time.sleep(0.4)
    led.value(0)
    time.sleep(0.4)`;
  }

  if (language === 'c') {
    return `// Embedded C Firmware (${kind})
#include <stdint.h>

int main(void) {
  pinMode(${defaultPin}, OUTPUT);
  while (1) {
    digitalWrite(${defaultPin}, HIGH);
    delay(400);
    digitalWrite(${defaultPin}, LOW);
    delay(400);
  }
  return 0;
}`;
  }

  switch (kind) {
    case 'esp32_devkit':
      return `// ESP32 Sketch (CircuitForge)
void setup() {
  Serial.begin(115200);
  pinMode(IO2, OUTPUT);
}

void loop() {
  digitalWrite(IO2, HIGH);
  Serial.println("ESP32 GPIO2 HIGH");
  delay(400);
  digitalWrite(IO2, LOW);
  delay(400);
}`;
    case 'rpi_pico':
      return `// Raspberry Pi Pico (RP2040)
void setup() {
  Serial.begin(115200);
  pinMode(GP25, OUTPUT);
}

void loop() {
  digitalWrite(GP25, HIGH);
  Serial.println("Pico GP25 ON");
  delay(350);
  digitalWrite(GP25, LOW);
  delay(350);
}`;
    case 'stm32_bluepill':
      return `// STM32F103C8 Blue Pill
void setup() {
  pinMode(PC13, OUTPUT);
}

void loop() {
  digitalWrite(PC13, HIGH);
  delay(500);
  digitalWrite(PC13, LOW);
  delay(500);
}`;
    case 'esp8266_nodemcu':
      return `// ESP8266 NodeMCU
void setup() {
  Serial.begin(115200);
  pinMode(D4, OUTPUT);
}

void loop() {
  digitalWrite(D4, HIGH);
  delay(400);
  digitalWrite(D4, LOW);
  delay(400);
}`;
    case 'attiny85':
      return `// ATtiny85
void setup() {
  pinMode(PB0, OUTPUT);
}

void loop() {
  digitalWrite(PB0, HIGH);
  delay(300);
  digitalWrite(PB0, LOW);
  delay(300);
}`;
    default:
      return `// Arduino Sketch (CircuitForge)
void setup() {
  Serial.begin(9600);
  pinMode(13, OUTPUT);
  pinMode(2, INPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  Serial.println("D13 HIGH");
  delay(400);
  digitalWrite(13, LOW);
  delay(400);
}`;
  }
}

function normalizePinName(raw: string): string {
  const s = raw.trim().replace(/^["']|["']$/g, '');
  if (/^\d+$/.test(s)) return `D${s}`;
  return s;
}

function extractBlock(src: string, fnName: string): string {
  const re = new RegExp(`void\\s+${fnName}\\s*\\(\\s*\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) return '';
  let depth = 1;
  let i = m.index + m[0].length;
  const start = i;
  while (i < src.length && depth > 0) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  return src.slice(start, i - 1);
}

function parseStatements(body: string): SketchStep[] {
  const steps: SketchStep[] = [];
  const cleaned = body.replace(/\/\/.*$/gm, '');

  // Support simple if (digitalRead(PIN) == HIGH/LOW) { ... } else { ... }
  const ifRe =
    /if\s*\(\s*digitalRead\s*\(\s*([^)]+)\s*\)\s*==\s*(HIGH|LOW|1|0)\s*\)\s*\{([^}]*)\}(?:\s*else\s*\{([^}]*)\})?/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  const parseFlat = (chunk: string) => {
    const out: SketchStep[] = [];
    for (const line of chunk
      .split(/;|\n/)
      .map((l) => l.trim())
      .filter(Boolean)) {
      const dw = /^digitalWrite\s*\(\s*([^,]+)\s*,\s*(HIGH|LOW|1|0|true|false)\s*\)$/i.exec(line);
      if (dw) {
        out.push({
          op: 'write',
          pin: normalizePinName(dw[1]),
          value: dw[2].toUpperCase() === 'HIGH' || dw[2] === '1' || dw[2].toLowerCase() === 'true',
        });
        continue;
      }
      const dl = /^delay\s*\(\s*(\d+)\s*\)$/i.exec(line);
      if (dl) {
        out.push({ op: 'delay', ms: Math.max(20, parseInt(dl[1], 10)) });
        continue;
      }
      const ser = /^Serial\.println?\s*\(\s*"([^"]*)"\s*\)$/i.exec(line);
      if (ser) {
        out.push({ op: 'serial', text: ser[1] });
      }
    }
    return out;
  };

  while ((match = ifRe.exec(cleaned)) !== null) {
    if (match.index > lastIdx) {
      steps.push(...parseFlat(cleaned.slice(lastIdx, match.index)));
    }
    steps.push({
      op: 'if_read',
      pin: normalizePinName(match[1]),
      value: match[2].toUpperCase() === 'HIGH' || match[2] === '1',
      thenSteps: parseFlat(match[3]),
      elseSteps: match[4] ? parseFlat(match[4]) : [],
    });
    lastIdx = ifRe.lastIndex;
  }
  if (lastIdx < cleaned.length) {
    steps.push(...parseFlat(cleaned.slice(lastIdx)));
  }
  return steps;
}

function parsePythonSketch(code: string): CompiledSketch {
  const errors: string[] = [];
  const pinVars = new Map<string, string>();
  const setupSteps: SketchStep[] = [];
  const loopSteps: SketchStep[] = [];

  const lines = code.split(/\r?\n/);
  let inWhileTrue = false;
  let whileIndent = 0;

  for (const rawLine of lines) {
    const lineNoComment = rawLine.replace(/#.*$/, '');
    const trimmed = lineNoComment.trim();
    if (!trimmed) continue;
    const indent = rawLine.length - rawLine.trimStart().length;

    const assignPin = /^([a-zA-Z_]\w*)\s*=\s*(?:machine\.)?Pin\s*\(\s*([^,)]+)/.exec(trimmed);
    if (assignPin) {
      pinVars.set(assignPin[1], normalizePinName(assignPin[2]));
      continue;
    }

    if (/^while\s+True\s*:/i.test(trimmed)) {
      inWhileTrue = true;
      whileIndent = indent;
      continue;
    }

    const target = inWhileTrue && indent > whileIndent ? loopSteps : setupSteps;
    if (inWhileTrue && indent <= whileIndent && !/^while\s+True/i.test(trimmed)) {
      inWhileTrue = false;
    }

    const valCall = /^([a-zA-Z_]\w*)\.value\s*\(\s*(0|1|True|False)\s*\)$/i.exec(trimmed);
    if (valCall && pinVars.has(valCall[1])) {
      target.push({
        op: 'write',
        pin: pinVars.get(valCall[1])!,
        value: valCall[2] === '1' || valCall[2].toLowerCase() === 'true',
      });
      continue;
    }
    const onOffCall = /^([a-zA-Z_]\w*)\.(on|off|high|low)\s*\(\s*\)$/i.exec(trimmed);
    if (onOffCall && pinVars.has(onOffCall[1])) {
      const m = onOffCall[2].toLowerCase();
      target.push({
        op: 'write',
        pin: pinVars.get(onOffCall[1])!,
        value: m === 'on' || m === 'high',
      });
      continue;
    }
    const sleepSec = /^(?:time\.|utime\.)?sleep\s*\(\s*([0-9.]+)\s*\)$/i.exec(trimmed);
    if (sleepSec) {
      target.push({ op: 'delay', ms: Math.max(20, Math.round(parseFloat(sleepSec[1]) * 1000)) });
      continue;
    }
    const sleepMs = /^(?:time\.|utime\.)?sleep_ms\s*\(\s*(\d+)\s*\)$/i.exec(trimmed);
    if (sleepMs) {
      target.push({ op: 'delay', ms: Math.max(20, parseInt(sleepMs[1], 10)) });
      continue;
    }
    const pr = /^print\s*\(\s*["']([^"']*)["']\s*\)$/i.exec(trimmed);
    if (pr) {
      target.push({ op: 'serial', text: pr[1] });
    }
  }

  if (setupSteps.length === 0 && loopSteps.length === 0) {
    errors.push('No executable Pin/sleep/print statements found in MicroPython script.');
  }
  return { setupSteps, loopSteps, errors };
}

export function compileSketch(code: string, language?: FirmwareLanguage): CompiledSketch {
  const isPython =
    language === 'python' ||
    (!language && (/^\s*(?:from\s+machine\s+import|import\s+machine|def\s+\w+\(|while\s+True\s*:)/m.test(code)));
  if (isPython) {
    return parsePythonSketch(code);
  }

  const errors: string[] = [];
  let setupBody = extractBlock(code, 'setup');
  let loopBody = extractBlock(code, 'loop');

  // Support Embedded C int main(void) { ... while (1) { ... } }
  if (!setupBody && !loopBody) {
    const mainMatch = /(?:int|void)\s+main\s*\([^)]*\)\s*\{([\s\S]*)\}/.exec(code);
    if (mainMatch) {
      const mainBody = mainMatch[1];
      const whileMatch = /while\s*\(\s*(?:1|true)\s*\)\s*\{([\s\S]*?)\}/i.exec(mainBody);
      if (whileMatch) {
        setupBody = mainBody.slice(0, whileMatch.index);
        loopBody = whileMatch[1];
      } else {
        setupBody = mainBody;
      }
    }
  }

  if (!loopBody && !setupBody) {
    errors.push('Missing void setup()/void loop() or int main() function.');
  }

  return {
    setupSteps: parseStatements(setupBody),
    loopSteps: parseStatements(loopBody),
    errors,
  };
}

export interface SketchRuntime {
  compiled: CompiledSketch;
  pc: number;
  inSetup: boolean;
  waitMsRemaining: number;
  pinOutputs: Record<string, boolean>;
}

export function createSketchRuntime(code: string, language?: FirmwareLanguage): SketchRuntime {
  return {
    compiled: compileSketch(code, language),
    pc: 0,
    inSetup: true,
    waitMsRemaining: 0,
    pinOutputs: {},
  };
}

export function stepSketchRuntime(
  rt: SketchRuntime,
  comp: SchematicComponent,
  dtMs: number,
  onSerial?: (line: string) => void,
  inputPinVoltages?: Record<string, number>
): { driven: DrivenPin[]; pinStates: Record<string, boolean> } {
  const logicV =
    comp.kind === 'arduino_uno' ||
    comp.kind === 'arduino_nano' ||
    comp.kind === 'arduino_nano_every' ||
    comp.kind === 'arduino_mega' ||
    comp.kind === 'arduino_leonardo' ||
    comp.kind === 'arduino_pro_mini' ||
    comp.kind === 'arduino_uno_r4_minima' ||
    comp.kind === 'arduino_uno_r4_wifi' ||
    comp.kind === 'arduino_uno_r4_minima_in' ||
    comp.kind === 'arduino_uno_r4_wifi_in' ||
    comp.kind === 'attiny85'
      ? 5.0
      : 3.3;

  if (rt.waitMsRemaining > 0) {
    rt.waitMsRemaining = Math.max(0, rt.waitMsRemaining - dtMs);
  }

  let guard = 0;
  while (rt.waitMsRemaining === 0 && guard++ < 32) {
    const list = rt.inSetup ? rt.compiled.setupSteps : rt.compiled.loopSteps;
    if (list.length === 0) {
      if (rt.inSetup) {
        rt.inSetup = false;
        rt.pc = 0;
        continue;
      }
      break;
    }

    if (rt.pc >= list.length) {
      if (rt.inSetup) {
        rt.inSetup = false;
      }
      rt.pc = 0;
      continue;
    }

    const step = list[rt.pc++];
    if (step.op === 'write' && step.pin) {
      rt.pinOutputs[step.pin] = Boolean(step.value);
    } else if (step.op === 'serial' && step.text !== undefined) {
      onSerial?.(`[${comp.refDes} Serial] ${step.text}`);
    } else if (step.op === 'if_read' && step.pin) {
      const v = inputPinVoltages?.[step.pin] ?? 0;
      const isHigh = v > 1.8;
      const branch = isHigh === Boolean(step.value) ? step.thenSteps : step.elseSteps;
      for (const bStep of branch ?? []) {
        if (bStep.op === 'write' && bStep.pin) {
          rt.pinOutputs[bStep.pin] = Boolean(bStep.value);
        } else if (bStep.op === 'serial' && bStep.text !== undefined) {
          onSerial?.(`[${comp.refDes} Serial] ${bStep.text}`);
        }
      }
    } else if (step.op === 'delay' && step.ms) {
      rt.waitMsRemaining = step.ms;
      break;
    }
  }

  const driven: DrivenPin[] = Object.entries(rt.pinOutputs).map(([pinId, high]) => ({
    componentId: comp.id,
    pinId,
    voltage: high ? logicV : 0,
    impedanceOhms: 35,
  }));

  return { driven, pinStates: { ...rt.pinOutputs } };
}
