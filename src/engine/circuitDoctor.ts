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
  'arduino_nano_esp32',
  'seeed_xiao_esp32c3',
  'arduino_mkr_wifi1010',
  'flight_controller_f4',
]);

export function runCircuitDoctor(
  components: SchematicComponent[],
  nets: Net[],
  componentCurrentsMa?: Record<string, number>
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

  // Check MCU GPIO pin over-current risks (static & live simulation)
  for (const comp of components) {
    const def = COMPONENT_LIBRARY[comp.kind];
    if (!def || def.category !== 'MCU') continue;
    const is5V = FIVE_VOLT_MCUS.has(comp.kind);
    const is33V = THREE_THREE_VOLT_MCUS.has(comp.kind);
    if (!is5V && !is33V) continue;

    const vIo = is5V ? 5.0 : 3.3;
    const maxPinMa = is5V ? 20 : 12;

    for (const pinDef of def.pins) {
      if (pinDef.direction !== 'io') continue;
      const net = pinToNet.get(`${comp.id}:${pinDef.id}`);
      if (!net) continue;

      let directRailShort = false;
      let directMotorOrRelay = false;
      let minResistorOhms: number | null = null;
      let liveLoadMa = 0;

      for (const np of net.pins) {
        if (np.componentId === comp.id) continue;
        const other = compMap.get(np.componentId);
        if (!other) continue;
        const otherDef = COMPONENT_LIBRARY[other.kind];
        const otherPin = otherDef?.pins.find((p) => p.id === np.pinId);
        if (otherPin && (otherPin.direction === 'power' || otherPin.direction === 'ground' || other.kind === 'gnd')) {
          directRailShort = true;
        }
        if (other.kind === 'resistor') {
          const r = Math.max(1, Number(other.props.resistanceOhms ?? 220));
          minResistorOhms = minResistorOhms === null ? r : Math.min(minResistorOhms, r);
        }
        if (other.kind === 'dc_motor' || other.kind === 'relay' || other.kind === 'solenoid') {
          directMotorOrRelay = true;
        }
        const cur = componentCurrentsMa?.[other.id] ?? 0;
        if (cur > liveLoadMa) liveLoadMa = cur;
      }

      if (directRailShort) {
        issues.push({
          id: `gpio-short-${comp.id}-${pinDef.id}`,
          severity: 'error',
          title: `GPIO Short Risk: ${comp.refDes}.${pinDef.name}`,
          detail: `GPIO pin ${pinDef.name} is wired directly to a power/GND rail. Driving it HIGH/LOW can damage the ${maxPinMa} mA pin driver.`,
          netName: net.name,
        });
      } else if (liveLoadMa > maxPinMa) {
        issues.push({
          id: `gpio-oc-live-${comp.id}-${pinDef.id}`,
          severity: 'warning',
          title: `GPIO Over-Current: ${comp.refDes}.${pinDef.name} (${liveLoadMa.toFixed(1)} mA)`,
          detail: `Measured load (${liveLoadMa.toFixed(1)} mA) exceeds ${comp.refDes}'s ${maxPinMa} mA per-pin safe limit. Increase series resistance or use a transistor/MOSFET driver.`,
          netName: net.name,
        });
      } else if (directMotorOrRelay) {
        issues.push({
          id: `gpio-inductive-${comp.id}-${pinDef.id}`,
          severity: 'warning',
          title: `High-Current Load on ${comp.refDes}.${pinDef.name}`,
          detail: `Motors, relays, and solenoids exceed ${maxPinMa} mA GPIO limits. Drive them through an NPN transistor, MOSFET, or relay module.`,
          netName: net.name,
        });
      } else if (minResistorOhms !== null) {
        const estMa = (vIo / minResistorOhms) * 1000;
        if (estMa > maxPinMa) {
          issues.push({
            id: `gpio-rlow-${comp.id}-${pinDef.id}`,
            severity: 'warning',
            title: `GPIO Current Warning: ${comp.refDes}.${pinDef.name} (~${estMa.toFixed(0)} mA)`,
            detail: `A ${minResistorOhms}Ω load at ${vIo}V can draw ~${estMa.toFixed(0)} mA, exceeding the ${maxPinMa} mA safe GPIO limit.`,
            netName: net.name,
          });
        }
      }
    }
  }

  return issues;
}
