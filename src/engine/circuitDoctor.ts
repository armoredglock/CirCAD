import { COMPONENT_LIBRARY } from '../library/components';
import type { Net, SchematicComponent } from '../types/eda';

export interface SafetyIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  netName?: string;
}

const FIVE_VOLT_MCUS = new Set([
  'arduino_uno',
  'arduino_nano',
  'arduino_nano_every',
  'arduino_mega',
  'arduino_leonardo',
  'arduino_pro_mini',
  'arduino_uno_r4_minima',
  'arduino_uno_r4_wifi',
  'arduino_uno_r4_minima_in',
  'arduino_uno_r4_wifi_in',
  'attiny85',
]);

const THREE_THREE_VOLT_MCUS = new Set([
  'esp32_devkit',
  'esp32_s3',
  'esp32_c3',
  'esp32_cam',
  'esp8266_nodemcu',
  'rpi_pico',
  'rpi_pico_w',
  'rpi_4',
  'rpi_5',
  'teensy_41',
  'stm32_bluepill',
  'stm32_blackpill',
  'arduino_due',
  'bbc_microbit',
]);

export function runCircuitDoctor(
  components: SchematicComponent[],
  nets: Net[]
): SafetyIssue[] {
  const issues: SafetyIssue[] = [];
  const compMap = new Map(components.map((c) => [c.id, c]));

  for (const net of nets) {
    let hasPower = false;
    let hasGround = false;
    const fiveVLogicPins: string[] = [];
    const threeVLogicPins: string[] = [];

    for (const np of net.pins) {
      const comp = compMap.get(np.componentId);
      if (!comp) continue;
      const def = COMPONENT_LIBRARY[comp.kind];
      const pinDef = def?.pins.find((p) => p.id === np.pinId);
      if (!pinDef) continue;

      if (pinDef.direction === 'power') {
        hasPower = true;
      }
      if (pinDef.direction === 'ground' || comp.kind === 'gnd') {
        hasGround = true;
      }
      if (def?.category === 'MCU' && pinDef.direction === 'io') {
        const label = `${comp.refDes}.${pinDef.name}`;
        if (FIVE_VOLT_MCUS.has(comp.kind)) fiveVLogicPins.push(label);
        if (THREE_THREE_VOLT_MCUS.has(comp.kind)) threeVLogicPins.push(label);
      }
    }

    if (hasPower && hasGround) {
      issues.push({
        id: `short-${net.name}`,
        severity: 'error',
        title: `Power-to-Ground Short on ${net.name}`,
        detail: 'A power rail is wired directly to GND. Remove the short before simulating.',
        netName: net.name,
      });
    }

    if (fiveVLogicPins.length > 0 && threeVLogicPins.length > 0) {
      issues.push({
        id: `lvl-${net.name}`,
        severity: 'warning',
        title: `5V ↔ 3.3V Logic Mismatch (${net.name})`,
        detail: `${fiveVLogicPins.join(', ')} (5V) connected directly to ${threeVLogicPins.join(', ')} (3.3V). Use a resistor divider or level shifter.`,
        netName: net.name,
      });
    }
  }

  // Check for LEDs without a series resistor on either pin
  const pinToNet = new Map<string, Net>();
  for (const net of nets) {
    for (const np of net.pins) {
      pinToNet.set(`${np.componentId}:${np.pinId}`, net);
    }
  }

  for (const comp of components) {
    if (comp.kind !== 'led') continue;
    const netA = pinToNet.get(`${comp.id}:A`);
    const netK = pinToNet.get(`${comp.id}:K`);
    if (!netA || !netK) continue;

    const hasSeriesResistor = [netA, netK].some((net) =>
      net.pins.some((np) => {
        const c = compMap.get(np.componentId);
        return c?.kind === 'resistor' || c?.kind === 'potentiometer';
      })
    );

    if (!hasSeriesResistor) {
      issues.push({
        id: `led-res-${comp.id}`,
        severity: 'warning',
        title: `${comp.refDes} has no current-limiting resistor`,
        detail: 'Wire a 220Ω–330Ω resistor in series with the LED to prevent over-current damage.',
      });
    }
  }

  // Check MCUs missing GND connection
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.kind];
    if (!def || def.category !== 'MCU') continue;
    const gndPins = def.pins.filter((p) => p.direction === 'ground');
    if (gndPins.length === 0) continue;
    const anyGndConnected = gndPins.some((gp) => pinToNet.has(`${comp.id}:${gp.id}`));
    if (!anyGndConnected && nets.length > 0) {
      issues.push({
        id: `gnd-${comp.id}`,
        severity: 'info',
        title: `${comp.refDes} GND pin is unconnected`,
        detail: `Connect a GND pin on ${comp.refDes} to your circuit ground reference for accurate simulation.`,
      });
    }
  }

  return issues;
}
