import { COMPONENT_LIBRARY } from '../library/components';
import type { Net, SchematicComponent } from '../types/eda';

export interface PinSyncItem {
  pinId: string;
  pinName: string;
  usedInCode: boolean;
  wiredInSchematic: boolean;
  netName?: string;
}

export function analyzeCodeToSchematicSync(
  code: string,
  mcu: SchematicComponent,
  nets: Net[]
): PinSyncItem[] {
  const def = COMPONENT_LIBRARY[mcu.kind];
  if (!def) return [];

  const vars = new Map<string, string>();
  const defRe = /#define\s+([a-zA-Z_]\w*)\s+([a-zA-Z0-9_]+)/g;
  let m: RegExpExecArray | null;
  while ((m = defRe.exec(code)) !== null) vars.set(m[1], m[2]);

  const varRe = /(?:const\s+)?(?:int|uint8_t|byte|short|long)\s+([a-zA-Z_]\w*)\s*=\s*([a-zA-Z0-9_]+)\s*;/g;
  while ((m = varRe.exec(code)) !== null) vars.set(m[1], m[2]);

  const usedRaw = new Set<string>();
  const callRe =
    /(?:pinMode|digitalWrite|digitalRead|analogRead|analogWrite|tone|noTone)\s*\(\s*([^,)]+)/g;
  while ((m = callRe.exec(code)) !== null) {
    let tok = m[1].trim().replace(/^["']|["']$/g, '');
    if (vars.has(tok)) tok = vars.get(tok)!;
    usedRaw.add(tok.toUpperCase());
  }

  const pyPinRe = /(?:machine\.)?Pin\s*\(\s*["']?([^,"')]+)["']?/g;
  while ((m = pyPinRe.exec(code)) !== null) {
    usedRaw.add(m[1].trim().toUpperCase());
  }

  const normalizeTokenToPinId = (tok: string): string => {
    if (tok === 'LED_BUILTIN') {
      if (mcu.kind.startsWith('esp32')) return mcu.kind === 'esp32_c3' ? 'IO8' : 'IO2';
      if (mcu.kind.startsWith('rpi_pico')) return 'GP25';
      if (mcu.kind.startsWith('stm32')) return 'PC13';
      return 'D13';
    }
    if (/^\d+$/.test(tok)) {
      if (mcu.kind.startsWith('esp32')) return `IO${tok}`;
      if (mcu.kind.startsWith('rpi_pico')) return `GP${tok}`;
      if (mcu.kind.startsWith('rpi_')) return `GPIO${tok}`;
      return `D${tok}`;
    }
    return tok;
  };

  const usedPinIds = new Set<string>();
  for (const raw of usedRaw) {
    usedPinIds.add(normalizeTokenToPinId(raw));
  }

  const wiredMap = new Map<string, string>();
  for (const net of nets) {
    for (const np of net.pins) {
      if (np.componentId === mcu.id) {
        wiredMap.set(np.pinId.toUpperCase(), net.name);
      }
    }
  }

  const results: PinSyncItem[] = [];
  for (const p of def.pins) {
    if (p.direction === 'power' || p.direction === 'ground') continue;
    const pidUp = p.id.toUpperCase();
    const pnameUp = p.name.replace(/~$/, '').toUpperCase();
    const usedInCode = usedPinIds.has(pidUp) || usedPinIds.has(pnameUp);
    const netName = wiredMap.get(pidUp);
    const wiredInSchematic = Boolean(netName);
    if (usedInCode || wiredInSchematic) {
      results.push({
        pinId: p.id,
        pinName: p.name,
        usedInCode,
        wiredInSchematic,
        netName,
      });
    }
  }

  return results;
}
