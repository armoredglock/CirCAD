import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  BarChart3,
  Calculator,
  Camera,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Code2,
  Compass,
  CopyPlus,
  Cpu,
  Download,
  FileCode2,
  FilePlus2,
  Files,
  FlipHorizontal2,
  Folder,
  Gauge,
  GitBranch,
  Grid,
  Flame,
  Lasso,
  Layers,
  ListChecks,
  Magnet,
  Maximize2,
  Moon,
  MousePointer,
  Package,
  PanelRightClose,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Undo2,
  Upload,
  Usb,
  Wand2,
  Waypoints,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CodeEditor } from './components/CodeEditor';
import { ComponentPreview } from './components/ComponentPreview';
import { LogicScope } from './components/LogicScope';
import { PcbCanvas, type PcbTool } from './components/PcbCanvas';
import { Pcb3DView } from './components/Pcb3DView';
import { SchematicCanvas, type SchematicTool } from './components/SchematicCanvas';
import { StartPage } from './components/StartPage';
import { ThemedSelect } from './components/ThemedSelect';
import { solveCircuit, type DrivenPin, type TransientState } from './engine/circuitSolver';
import { runCircuitDoctor } from './engine/circuitDoctor';
import { exportKicadSchematic, exportSchematicSvg, exportSpiceNetlist } from './engine/cadExporters';
import { analyzeCodeToSchematicSync } from './engine/pinSync';
import {
  AVR_FIRMWARE_PRESETS,
  createAvrInstance,
  stepAvrInstance,
  stepBehavioralMcu,
  type AvrInstance,
} from './engine/mcuSimulator';
import { buildPinToNetMap, extractNetlist } from './engine/netlist';
import {
  autoRouteRatsnest,
  computeRatsnest,
  exportGerberBundle,
  fitBoardToFootprints,
  runDrc,
  syncFootprintsFromSchematic,
  type GerberBundle,
} from './engine/pcbEngine';
import {
  compileSketch,
  createSketchRuntime,
  getDefaultSketchForBoard,
  stepSketchOneStatement,
  stepSketchRuntime,
  type SketchRuntime,
} from './engine/sketchRunner';
import { COMPONENT_LIBRARY, getPinWorldGridPos, getRotatedSize } from './library/components';
import {
  createProjectFolder,
  exportGerbersToFolder,
  openFolderInOS,
  openProjectFolder,
  pickDirectory,
  saveProjectToFolder,
} from './services/projectStorage';
import type {
  CircuitProject,
  ComponentKind,
  DesignSheet,
  FirmwareFile,
  FirmwareLanguage,
  Net,
  PcbLayer,
  Point,
  SimulationSnapshot,
  Wire,
} from './types/eda';

const INITIAL_SIM: SimulationSnapshot = {
  running: false,
  simTimeMs: 0,
  cycles: 0,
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
  mcuPins: {},
  logicHistory: [],
  serialOutput: [],
  mcuEngineLabel: 'Idle',
};

const COMPONENT_GROUPS: Array<{ label: string; items: ComponentKind[] }> = [
  {
    label: 'Boards & MCUs',
    items: [
      'arduino_uno',
      'arduino_uno_r4_minima',
      'arduino_uno_r4_wifi',
      'arduino_uno_r4_minima_in',
      'arduino_uno_r4_wifi_in',
      'arduino_nano',
      'arduino_nano_every',
      'arduino_nano_esp32',
      'arduino_mkr_wifi1010',
      'arduino_mega',
      'arduino_leonardo',
      'arduino_pro_mini',
      'arduino_due',
      'esp32_devkit',
      'esp32_s3',
      'esp32_c3',
      'seeed_xiao_esp32c3',
      'esp32_cam',
      'esp8266_nodemcu',
      'rpi_pico',
      'rpi_pico_w',
      'rpi_4',
      'rpi_5',
      'rpi_zero_2w',
      'teensy_41',
      'stm32_bluepill',
      'stm32_blackpill',
      'stm32_nucleo',
      'flight_controller_f4',
      'bbc_microbit',
      'attiny85',
    ],
  },
  {
    label: 'Passives',
    items: ['resistor', 'capacitor', 'inductor', 'potentiometer', 'crystal', 'fuse', 'vreg_7805'],
  },
  {
    label: 'Semiconductors & ICs',
    items: [
      'diode',
      'zener_diode',
      'npn_transistor',
      'pnp_transistor',
      'nmos_fet',
      'opamp',
      'timer_555',
      'clock_gen',
      'optocoupler',
      'shift_reg_74hc595',
      'stepper_a4988',
      'mosfet_module',
      'l298n_driver',
      'logic_and',
      'logic_or',
      'logic_not',
      'usb_ttl',
    ],
  },
  {
    label: 'Outputs, Actuators & IR',
    items: [
      'led',
      'rgb_led',
      'neopixel_ring',
      'ir_transmitter',
      'laser_diode',
      'rf_433_tx',
      'buzzer',
      'relay',
      'ssr_relay',
      'servo',
      'dc_motor',
      'esc_bldc',
      'bldc_motor',
      'stepper_motor',
      'solenoid',
      'vibration_motor',
      'fan_dc',
      'peltier',
      'pump_water',
      'seven_seg',
      'lcd_16x2',
      'oled_128x64',
      'led_matrix_8x8',
      'voltmeter',
    ],
  },
  {
    label: 'Inputs & Sensors',
    items: [
      'button',
      'button_4pin',
      'slide_switch',
      'toggle_switch',
      'dip_switch_4',
      'ldr',
      'thermistor_ntc',
      'hall_sensor',
      'water_level',
      'bmp280',
      'ultrasonic',
      'dht22',
      'pir_sensor',
      'ds1307_rtc',
      'mpu6050',
      'imu_bno055',
      'gps_neo6m',
      'joystick',
      'rotary_encoder',
      'keypad_4x4',
      'sd_card',
      'rfid_rc522',
      'ir_receiver',
      'ir_obstacle',
      'tcrt5000',
      'rf_433_rx',
      'sound_mic',
      'rain_sensor',
      'flex_sensor',
      'color_tcs3200',
      'flame_sensor',
      'soil_moisture',
      'gas_mq2',
      'hx711_loadcell',
      'ina219_current',
      'vl53l0x_tof',
      'lora_sx1278',
    ],
  },
  {
    label: 'Power & Prototyping',
    items: ['vcc', 'gnd', 'battery_9v', 'lipo_3s', 'buck_lm2596', 'pdb_drone', 'net_label', 'breadboard', 'breadboard_half', 'breadboard_mini'],
  },
  {
    label: 'Drone & Flight',
    items: [
      'flight_controller_f4',
      'pdb_drone',
      'lipo_3s',
      'esc_bldc',
      'bldc_motor',
      'rc_receiver_ibus',
      'fpv_vtx_58g',
      'gps_neo6m',
      'mpu6050',
      'imu_bno055',
      'bmp280',
      'vl53l0x_tof',
      'ina219_current',
      'lora_sx1278',
      'net_label',
    ],
  },
];

const COMPONENT_ALIASES: Partial<Record<ComponentKind, string>> = {
  arduino_uno: 'atmega328 avr board',
  arduino_uno_r4_minima: 'renesas ra4m1 cortex m4 usb-c 48mhz uno r4',
  arduino_uno_r4_wifi: 'renesas ra4m1 esp32 s3 12x8 led matrix qwiic usb-c uno r4',
  arduino_uno_r4_minima_in: 'indian made in india renesas ra4m1 uno r4 minima',
  arduino_uno_r4_wifi_in: 'indian made in india renesas ra4m1 esp32 s3 led matrix uno r4 wifi',
  esp32_devkit: 'wifi bluetooth ble iot',
  esp8266_nodemcu: 'wifi iot',
  rpi_pico: 'rp2040 raspberry',
  dht22: 'temperature humidity weather',
  ldr: 'light photoresistor',
  ultrasonic: 'distance hcsr04 sonar',
  pir_sensor: 'motion infrared',
  lcd_16x2: 'screen display character i2c',
  oled_128x64: 'screen display ssd1306 i2c',
  seven_seg: 'display digit counter',
  neopixel_ring: 'ws2812 rgb display ring',
  servo: 'motor angle sg90',
  dc_motor: 'motor spin',
  stepper_motor: 'motor nema',
  stepper_a4988: 'motor driver',
  rfid_rc522: 'nfc card tag',
  gas_mq2: 'smoke air quality',
  soil_moisture: 'plant water',
  hx711_loadcell: 'weight scale',
  logic_and: 'gate boolean 74hc08',
  button_4pin: 'tactile push button 4 pin switch tinkercad',
  toggle_switch: 'spst toggle lever switch',
  dip_switch_4: '4 way dip switch bank',
  clock_gen: 'timer square wave oscillator pulse clock generator',
  logic_or: 'gate boolean 74hc32',
  logic_not: 'gate inverter 74hc04',
  shift_reg_74hc595: 'io expander',
  usb_ttl: 'serial uart ftdi',
  rpi_4: 'raspberry pi 4 model b bcm2711 linux sbc',
  rpi_5: 'raspberry pi 5 bcm2712 rp1 pcie linux sbc',
  teensy_41: 'pjrc cortex m7 600mhz',
  arduino_pro_mini: 'atmega328 compact ftdi',
  esp32_cam: 'camera ov2640 sd wifi',
  bbc_microbit: 'microbit nrf52 led matrix',
  bmp280: 'pressure barometer altitude temperature i2c',
  thermistor_ntc: 'temperature beta sensor analog',
  hall_sensor: 'magnet magnetic field a3144',
  water_level: 'rain liquid depth analog',
  led_matrix_8x8: 'max7219 dot matrix display',
  voltmeter: 'multimeter dvm voltage probe',
  breadboard: 'mb102 830 solderless prototype board rail bus',
  breadboard_half: '400 half solderless breadboard prototype',
  breadboard_mini: '170 mini solderless breadboard prototype',
  ir_transmitter: 'infrared led emitter remote ir tx ky-005',
  ir_obstacle: 'infrared proximity obstacle avoidance fc-51',
  tcrt5000: 'infrared line follower tracking reflective sensor',
  laser_diode: '650nm red laser diode ky-008 beam',
  imu_bno055: '9dof gyro accelerometer magnetometer orientation i2c',
  gps_neo6m: 'ublox gps satellite location uart nmea',
  rf_433_tx: '433mhz wireless radio transmitter ask ook',
  rf_433_rx: '433mhz wireless radio receiver ask ook',
  sound_mic: 'microphone audio voice decibel ky-038',
  rain_sensor: 'raindrop weather moisture detection',
  flex_sensor: 'bend angle resistor glove',
  color_tcs3200: 'rgb colour sensor photodiode frequency',
  solenoid: 'linear push pull actuator coil lock',
  vibration_motor: 'haptic coin rumble buzzer motor',
  fan_dc: 'cooling blower airflow 5v 12v dc fan',
  peltier: 'thermoelectric cooler tec1-12706 heater',
  pump_water: 'submersible liquid dc water pump',
  mosfet_module: 'irf520 power switch driver pwm',
  l298n_driver: 'dual h-bridge dc stepper motor driver',
  esc_bldc: 'esc bldc brushless drone motor controller pwm bec 30a quadcopter',
  arduino_nano_esp32: 'arduino nano esp32 s3 usb-c wifi bluetooth',
  seeed_xiao_esp32c3: 'seeed studio xiao esp32 c3 mini thumb wifi ble',
  arduino_mkr_wifi1010: 'arduino mkr wifi 1010 samd21 lipo jst iot',
  lipo_3s: 'lipo 3s 11.1v drone battery xt60 pack power',
  buck_lm2596: 'lm2596 dc-dc buck step down voltage regulator 5v',
  ina219_current: 'ina219 i2c current voltage power shunt sensor',
  vl53l0x_tof: 'vl53l0x laser time of flight tof distance lidar i2c',
  lora_sx1278: 'lora sx1278 ra-02 433mhz long range spi radio',
  flight_controller_f4: 'f405 stm32 drone flight controller betaflight ardupilot fc',
  bldc_motor: 'brushless dc motor 2300kv drone quadcopter propeller 3-phase',
  pdb_drone: 'pdb power distribution board 4-in-1 5v 12v bec drone',
  rc_receiver_ibus: 'rc receiver elrs sbus ibus flysky radio throttle quadcopter',
  fpv_vtx_58g: 'fpv camera 5.8ghz vtx video transmitter smartaudio drone',
  net_label: 'net label wireless bus tag sda scl tx rx vcc gnd global',
};

function getPlacementHint(kind: ComponentKind): string {
  const def = COMPONENT_LIBRARY[kind];
  if (def.category === 'MCU') {
    return `${def.name}: Place on canvas, wire GND to ground and GPIO pins to breadboard or loads. Assign its own .ino/.py/.c file in Project Explorer.`;
  }
  if (kind.startsWith('breadboard')) {
    return `${def.name}: Place first as your prototyping base, then wire 5V/3.3V & GND to its +/- rails and drop parts onto its vertical strips.`;
  }
  if (kind === 'resistor') {
    return 'Resistor (R): Place in series between an MCU GPIO pin and an LED anode (220Ω) or as a pull-up/pull-down (10kΩ).';
  }
  if (kind === 'led' || kind === 'rgb_led') {
    return 'LED: Connect Anode (A) through a 220Ω–1kΩ resistor to a signal/VCC pin, and Cathode (K) to GND.';
  }
  if (kind === 'button' || kind === 'button_4pin' || kind === 'slide_switch' || kind === 'toggle_switch' || kind === 'dip_switch_4') {
    return 'Switch/Button: Connect one side to an input GPIO (with 10kΩ pull-down to GND) and the other to 5V/3.3V.';
  }
  if (kind === 'clock_gen') {
    return 'Square-Wave Timer / Clock: Connect VCC & GND, then wire OUT to any clock input, counter, or LED (adjust Hz in Live Sim Inputs).';
  }
  if (kind === 'voltmeter') {
    return 'Digital Voltmeter: Connect (+) and (-) across any two nodes to measure live voltage difference during simulation.';
  }
  return `${def.name} (${def.prefix}): Click on the schematic canvas or breadboard tie-points to place, then wire its pins.`;
}

export function App() {
  const [project, setProject] = useState<CircuitProject | null>(null);
  const [projectFolder, setProjectFolder] = useState<string | null>(null);
  const [boardLabel, setBoardLabel] = useState<string>('Custom');
  const [dirty, setDirty] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Undo / Redo history
  const [undoStack, setUndoStack] = useState<CircuitProject[]>([]);
  const [redoStack, setRedoStack] = useState<CircuitProject[]>([]);

  const [viewMode, setViewMode] = useState<'schematic' | 'pcb' | 'code'>('schematic');
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  // Leave / Close confirmation whenever a project is open
  const [leaveConfirmAction, setLeaveConfirmAction] = useState<'app-close' | 'home' | 'update-restart' | null>(null);
  const dirtyRef = useRef<boolean>(dirty);
  dirtyRef.current = dirty;

  // Resizable panes, Theme & Pro Tools
  const [bottomDockHeight, setBottomDockHeight] = useState<number>(150);
  const [showNodeVoltages, setShowNodeVoltages] = useState<boolean>(false);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(false);
  const [serialMode, setSerialMode] = useState<'log' | 'plotter'>('log');
  const [pinnedProbes, setPinnedProbes] = useState<Array<{ label: string; netName?: string; lastV?: number; trigger?: 'none' | 'high' | 'low' }>>([]);
  const pinnedProbesRef = useRef(pinnedProbes);
  pinnedProbesRef.current = pinnedProbes;
  const [analogHistory, setAnalogHistory] = useState<Array<{ t: number; voltages: Record<string, number> }>>([]);
  const [schematicStyle, setSchematicStyle] = useState<'realistic' | 'ieee'>('realistic');
  const [pcb3D, setPcb3D] = useState<boolean>(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const qTheme = new URLSearchParams(window.location.search).get('theme');
      if (qTheme === 'dark' || qTheme === 'light') return qTheme;
      return localStorage.getItem('circuitforge.theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [calcOpen, setCalcOpen] = useState(false);
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [meterOpen, setMeterOpen] = useState(false);
  const [meterMode, setMeterMode] = useState<'V' | 'mA' | 'R'>('V');
  const [meterProbeA, setMeterProbeA] = useState('');
  const [meterProbeB, setMeterProbeB] = useState('');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfIncludeSch, setPdfIncludeSch] = useState(true);
  const [pdfIncludePcb, setPdfIncludePcb] = useState(true);
  const [pdfIncludeCode, setPdfIncludeCode] = useState(true);
  const schCaptureRef = useRef<(() => string) | null>(null);
  const pcbCaptureRef = useRef<(() => string) | null>(null);
  const [schViewport, setSchViewport] = useState({ panX: 64, panY: 44, zoom: 1, canvasW: 900, canvasH: 600 });
  const [pcbViewport, setPcbViewport] = useState({ panX: 80, panY: 50, zoom: 1.15, canvasW: 900, canvasH: 600 });
  const [aboutOpen, setAboutOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [bomOpen, setBomOpen] = useState(false);
  const [calcVs, setCalcVs] = useState(5);
  const [calcVf, setCalcVf] = useState(2);
  const [calcIfMa, setCalcIfMa] = useState(15);
  const [calcR1, setCalcR1] = useState(10000);
  const [calcR2, setCalcR2] = useState(10000);
  const [calcCapUf, setCalcCapUf] = useState(100);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('circuitforge.theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Taskbar Add Component, VS Code Explorer, Open Tabs & Right Collapsible Dock
  const [explorerOpen, setExplorerOpen] = useState(true);
  const [explorerWidth, setExplorerWidth] = useState(220);
  const [explorerFilter, setExplorerFilter] = useState('');
  const [collapsedExplorerFolders, setCollapsedExplorerFolders] = useState<Record<string, boolean>>({});
  const [renamingItem, setRenamingItem] = useState<{
    type: 'sheet' | 'fw';
    id: string;
    value: string;
  } | null>(null);
  const [explorerMenu, setExplorerMenu] = useState<{
    x: number;
    y: number;
    type: 'sheet' | 'fw';
    id: string;
    mode?: 'schematic' | 'pcb';
  } | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>(['sch:sheet_main', 'pcb:sheet_main']);
  const [activeFirmwareId, setActiveFirmwareId] = useState<string>('fw_main');
  const [openRightPanels, setOpenRightPanels] = useState<{
    components: boolean;
    code: boolean;
    properties: boolean;
    pinout: boolean;
    drc: boolean;
    analyzer: boolean;
    bom: boolean;
    inputs: boolean;
    notes: boolean;
  }>({
    components: false,
    code: false,
    properties: true,
    pinout: false,
    drc: false,
    analyzer: false,
    bom: false,
    inputs: false,
    notes: false,
  });
  const [rightPanelWidths, setRightPanelWidths] = useState<{
    components: number;
    code: number;
    properties: number;
    pinout: number;
    drc: number;
    analyzer: number;
    bom: number;
    inputs: number;
    notes: number;
  }>({
    components: 264,
    code: 320,
    properties: 256,
    pinout: 264,
    drc: 272,
    analyzer: 264,
    bom: 272,
    inputs: 268,
    notes: 268,
  });
  const [designNotes, setDesignNotes] = useState<string>(() => {
    try {
      return localStorage.getItem('cf_designNotes') || '';
    } catch {
      return '';
    }
  });
  const [reviewChecklist, setReviewChecklist] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('cf_reviewChecklist') || '{}');
    } catch {
      return {};
    }
  });
  const [collapsedPartCats, setCollapsedPartCats] = useState<Record<string, boolean>>({});
  const [taskbarPartsOpen, setTaskbarPartsOpen] = useState(false);
  const [hoveredPartKind, setHoveredPartKind] = useState<ComponentKind | null>(null);
  const [hoveredPartPopover, setHoveredPartPopover] = useState<{
    kind: ComponentKind;
    top: number;
    left: number;
  } | null>(null);
  const [gridStyle, setGridStyle] = useState<'checks' | 'dots'>('checks');
  const [componentSearch, setComponentSearch] = useState('');
  const [drawerCategory, setDrawerCategory] = useState<string>('All');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fwImportRef = useRef<HTMLInputElement | null>(null);

  // Code editor / Multi-MCU Sketch runner
  const [useCodeSketch, setUseCodeSketch] = useState<boolean>(false);
  const sketchRuntimesRef = useRef<Map<string, SketchRuntime>>(new Map());

  // Schematic state
  const [schTool, setSchTool] = useState<SchematicTool>('select');
  const [placingKind, setPlacingKind] = useState<ComponentKind | null>(null);
  const [placingRotation, setPlacingRotation] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // PCB state
  const [pcbTool, setPcbTool] = useState<PcbTool>('select');
  const [activeLayer, setActiveLayer] = useState<PcbLayer>('F.Cu');
  const [traceWidthMm, setTraceWidthMm] = useState<number>(0.4);

  const [schCursor, setSchCursor] = useState<{ pt: Point; zoom: number }>({
    pt: { x: 0, y: 0 },
    zoom: 1,
  });
  const [pcbCursor, setPcbCursor] = useState<{ pt: Point; zoom: number }>({
    pt: { x: 0, y: 0 },
    zoom: 1.15,
  });

  // Simulation state
  const [sim, setSim] = useState<SimulationSnapshot>(INITIAL_SIM);
  const [customHexMap, setCustomHexMap] = useState<Record<string, string>>({});
  const avrInstancesRef = useRef<Map<string, AvrInstance>>(new Map());
  const transientStateRef = useRef<TransientState>({ capVoltages: {}, indCurrents: {} });
  const simRef = useRef<SimulationSnapshot>(INITIAL_SIM);
  const projectRef = useRef<CircuitProject | null>(project);
  projectRef.current = project;

  const [gerberBundle, setGerberBundle] = useState<GerberBundle | null>(null);
  const [gerberClosing, setGerberClosing] = useState(false);
  const [activeGerberFile, setActiveGerberFile] = useState<keyof GerberBundle>('F.Cu.gbr');
  const [gerberSavedDir, setGerberSavedDir] = useState<string | null>(null);

  // Settings & Zoom
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsClosing, setSettingsClosing] = useState(false);
  const [showGrid, setShowGrid] = useState<boolean>(() => localStorage.getItem('cf_showGrid') !== 'false');
  const [simSpeed, setSimSpeed] = useState<number>(() => Number(localStorage.getItem('cf_simSpeed') || 1));
  const [uiFontSize, setUiFontSize] = useState<number>(() =>
    Number(localStorage.getItem('cf_uiFontSize') || 13.5)
  );
  const [accentPreset, setAccentPreset] = useState<string>(
    () => localStorage.getItem('cf_accentColor') || '#0078d4'
  );
  const [uiFontFamily, setUiFontFamily] = useState<string>(
    () => localStorage.getItem('cf_uiFontFamily') || 'system'
  );
  const [uiRadius, setUiRadius] = useState<'sharp' | 'standard' | 'soft'>(
    () => (localStorage.getItem('cf_uiRadius') as 'sharp' | 'standard' | 'soft') || 'sharp'
  );
  const [uiDensity, setUiDensity] = useState<'compact' | 'standard' | 'comfortable'>(
    () => (localStorage.getItem('cf_uiDensity') as 'compact' | 'standard' | 'comfortable') || 'standard'
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(
    () => localStorage.getItem('cf_reducedMotion') === 'true'
  );
  const [autoSaveOnSim, setAutoSaveOnSim] = useState<boolean>(
    () => localStorage.getItem('cf_autoSaveOnSim') === 'true'
  );
  const [defaultWireColor, setDefaultWireColor] = useState<string>(
    () => localStorage.getItem('cf_defaultWireColor') || 'auto'
  );
  const [defaultTraceWidthMm, setDefaultTraceWidthMm] = useState<number>(
    () => Number(localStorage.getItem('cf_defaultTraceWidthMm') || 0.5)
  );
  const [autosaveIntervalSec, setAutosaveIntervalSec] = useState<number>(
    () => Number(localStorage.getItem('cf_autosaveIntervalSec') || 0)
  );
  const [confirmUnsavedExit, setConfirmUnsavedExit] = useState<boolean>(
    () => localStorage.getItem('cf_confirmUnsavedExit') !== 'false'
  );
  const [githubRepo, setGithubRepo] = useState<string>(
    () => localStorage.getItem('cf_githubRepo') || 'armoredglock/CirCAD'
  );
  const [updatePrompt, setUpdatePrompt] = useState<{
    currentVersion: string;
    latestVersion: string;
    releaseName: string;
    releaseUrl: string;
    downloadUrl: string;
    notes: string;
  } | null>(null);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<{
    currentVersion: string;
    latestVersion: string;
    releaseName: string;
    releaseUrl: string;
    downloadUrl: string;
    notes: string;
  } | null>(null);
  const [updateProgress, setUpdateProgress] = useState<{ percent: number; status: string } | null>(null);
  const startupUpdateCheckedRef = useRef(false);

  const checkForAppUpdates = useCallback(
    async (manual = false) => {
      const repo = githubRepo.trim();
      if (!repo) {
        if (manual) setUpdateStatus('Enter owner/repo (e.g. user/circad) first.');
        return;
      }
      if (manual) setUpdateStatus('Checking GitHub Releases...');
      const res = await window.circuitCAD?.checkForUpdates?.(repo);
      if (!res) {
        if (manual) setUpdateStatus('Desktop updater available in installed app.');
        return;
      }
      if (res.hasUpdate && res.latestVersion) {
        const info = {
          currentVersion: res.currentVersion,
          latestVersion: res.latestVersion,
          releaseName: res.releaseName || `v${res.latestVersion}`,
          releaseUrl: res.releaseUrl || `https://github.com/${repo}/releases`,
          downloadUrl: res.downloadUrl || res.releaseUrl || `https://github.com/${repo}/releases`,
          notes: res.notes || '',
        };
        setUpdateStatus(`Update v${res.latestVersion} available!`);
        setAvailableUpdate(info);
        setUpdatePrompt(info);
      } else if (manual) {
        setUpdateStatus(
          res.error ? `Check failed: ${res.error}` : `Up to date (v${res.currentVersion})`
        );
      }
    },
    [githubRepo]
  );

  const handleInstallUpdate = useCallback(async (downloadUrl: string) => {
    setUpdateProgress({ percent: 1, status: 'Starting update...' });
    const unsub = window.circuitCAD?.onUpdateProgress?.((data) => {
      setUpdateProgress(data);
    });
    try {
      const res = await window.circuitCAD?.downloadAndInstallUpdate?.(downloadUrl);
      if (res && !res.ok && res.error) {
        setUpdateProgress(null);
        setUpdateStatus(`Update failed: ${res.error}`);
      } else if (res?.openedBrowser) {
        setUpdateProgress(null);
        setUpdatePrompt(null);
      }
    } finally {
      unsub?.();
    }
  }, []);

  useEffect(() => {
    if (startupUpdateCheckedRef.current || !githubRepo.trim()) return;
    startupUpdateCheckedRef.current = true;
    const timer = window.setTimeout(() => {
      void checkForAppUpdates(false);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [githubRepo, checkForAppUpdates]);

  useEffect(() => {
    document.documentElement.style.setProperty('--ui-font-size', `${uiFontSize}px`);
    document.documentElement.style.setProperty('--ui-font-scale', (uiFontSize / 13.5).toFixed(3));
    document.documentElement.style.fontSize = `${uiFontSize}px`;
    const root = document.getElementById('root');
    if (root) {
      (root.style as unknown as { zoom: string }).zoom = '';
      root.style.fontSize = `${uiFontSize}px`;
    }
    try {
      localStorage.setItem('cf_uiFontSize', String(uiFontSize));
    } catch {
      // ignore
    }
  }, [uiFontSize]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent', accentPreset);
    root.style.setProperty('--accent-hover', accentPreset);
    root.style.accentColor = accentPreset;
    try {
      localStorage.setItem('cf_accentColor', accentPreset);
    } catch {
      // ignore
    }
  }, [accentPreset, theme]);

  useEffect(() => {
    const radiusMap = { sharp: '3px', standard: '6px', soft: '10px' };
    const densityMap = { compact: '0.88', standard: '1', comfortable: '1.14' };
    document.documentElement.style.setProperty('--ui-radius', radiusMap[uiRadius]);
    document.documentElement.style.setProperty('--ui-density', densityMap[uiDensity]);
    document.documentElement.setAttribute('data-reduced-motion', String(reducedMotion));
    try {
      localStorage.setItem('cf_uiRadius', uiRadius);
      localStorage.setItem('cf_uiDensity', uiDensity);
      localStorage.setItem('cf_reducedMotion', String(reducedMotion));
    } catch {
      // ignore
    }
  }, [uiRadius, uiDensity, reducedMotion]);

  useEffect(() => {
    const fontMap: Record<string, string> = {
      system: "'Segoe UI Variable Text', 'Segoe UI', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
      inter: "'Inter', 'Segoe UI', system-ui, sans-serif",
      mono: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace",
    };
    document.documentElement.style.setProperty('--sans', fontMap[uiFontFamily] ?? fontMap.system);
    try {
      localStorage.setItem('cf_uiFontFamily', uiFontFamily);
    } catch {
      // ignore
    }
  }, [uiFontFamily]);
  const [zoomAction, setZoomAction] = useState<{ type: 'in' | 'out' | 'reset'; seq: number } | null>(
    null
  );

  // Wire Context Menu & Connection Details Modal
  const [wireMenu, setWireMenu] = useState<{
    wire: Wire;
    x: number;
    y: number;
    net: Net | null;
  } | null>(null);
  const [wireDetails, setWireDetails] = useState<{ wire: Wire; net: Net | null } | null>(null);
  const [wireDetailsClosing, setWireDetailsClosing] = useState(false);

  const nets = useMemo(
    () => (project ? extractNetlist(project.components, project.wires) : []),
    [project]
  );

  const ratsnest = useMemo(
    () => (project ? computeRatsnest(project.pcb.footprints, nets, project.pcb.traces) : []),
    [project, nets]
  );

  const drcViolations = useMemo(
    () =>
      project
        ? runDrc(project.pcb.board, project.pcb.footprints, project.pcb.traces, ratsnest)
        : [],
    [project, ratsnest]
  );

  const safetyIssues = useMemo(
    () => (project ? runCircuitDoctor(project.components, nets, sim.componentCurrentsMa) : []),
    [project, nets, sim.componentCurrentsMa]
  );

  const handleAutoColorizeWires = useCallback(() => {
    if (!project) return;
    const pinPosToNet = new Map<string, string>();
    for (const net of nets) {
      for (const np of net.pins) {
        const comp = project.components.find((c) => c.id === np.componentId);
        if (comp) {
          const pt = getPinWorldGridPos(comp, np.pinId);
          if (pt) pinPosToNet.set(`${pt.x},${pt.y}`, net.name);
        }
      }
    }

    const pickColorForNet = (netName: string): string => {
      const upper = netName.toUpperCase();
      if (upper === 'GND' || upper.includes('GND')) return '#334155';
      if (upper.includes('3V3') || upper.includes('3.3V')) return '#ea580c';
      if (upper.includes('5V') || upper.includes('VCC') || upper.includes('VIN')) return '#dc2626';
      if (/(TX|RX|SDA|SCL|SCK|MOSI|MISO|CS)/.test(upper)) return '#d97706';
      if (/^A\d/.test(upper)) return '#7c3aed';
      return '#2563eb';
    };

    updateProject((p) => ({
      ...p,
      wires: p.wires.map((w) => {
        let matchedNet = w.name || '';
        if (!matchedNet) {
          for (const pt of w.points) {
            const found = pinPosToNet.get(`${pt.x},${pt.y}`);
            if (found) {
              matchedNet = found;
              break;
            }
          }
        }
        return {
          ...w,
          color: matchedNet ? pickColorForNet(matchedNet) : '#2563eb',
        };
      }),
    }));
  }, [project, nets]);

  const handleAutoLayoutBreadboard = useCallback(() => {
    if (!project) return;
    const bb = project.components.find(
      (c) => c.kind === 'breadboard' || c.kind === 'breadboard_half' || c.kind === 'breadboard_mini'
    );
    if (!bb) {
      setStatusNotice('Place a Breadboard on the canvas first to auto-layout parts.');
      window.setTimeout(() => setStatusNotice(null), 2600);
      return;
    }
    const bbDef = COMPONENT_LIBRARY[bb.kind];
    const isMini = bb.kind === 'breadboard_mini';
    const cols = Math.max(1, Math.floor((bbDef.width - 4) / 4));
    const rowOffsets = isMini ? [1, 4] : [3, 6];
    const placeableKinds = new Set<ComponentKind>([
      'resistor',
      'led',
      'rgb_led',
      'capacitor',
      'diode',
      'zener_diode',
      'button',
      'button_4pin',
      'slide_switch',
      'toggle_switch',
      'potentiometer',
      'timer_555',
      'clock_gen',
      'buzzer',
      'ldr',
    ]);
    let slot = 0;
    updateComponents((comps) => {
      const placed = comps.map((c) => {
        if (!placeableKinds.has(c.kind)) return c;
        const col = slot % cols;
        const row = Math.floor(slot / cols);
        slot++;
        const x = bb.x + 2 + col * 4;
        const y =
          row < rowOffsets.length
            ? bb.y + rowOffsets[row]
            : bb.y + bbDef.height + 1 + (row - rowOffsets.length) * 3;
        return {
          ...c,
          x,
          y,
        };
      });
      const isBB = (k: ComponentKind) =>
        k === 'breadboard' || k === 'breadboard_half' || k === 'breadboard_mini';
      return [...placed.filter((c) => isBB(c.kind)), ...placed.filter((c) => !isBB(c.kind))];
    });
    setStatusNotice(`Auto-placed ${slot} component(s) onto ${bb.refDes}`);
    window.setTimeout(() => setStatusNotice(null), 2400);
  }, [project]);

  const handleStepSimulation = useCallback(() => {
    const proj = projectRef.current;
    if (!proj) return;
    const currentNets = extractNetlist(proj.components, proj.wires);
    const pinToNet = buildPinToNetMap(currentNets);
    const drivenPins: DrivenPin[] = [];
    const mcuPins: Record<string, Record<string, boolean>> = {};
    const stepLabels: string[] = [];
    const newSerialLines: string[] = [];

    for (const comp of proj.components) {
      if (COMPONENT_LIBRARY[comp.kind].category !== 'MCU') continue;
      const fwFiles = getProjectFirmwareFiles(proj);
      const assignedFw =
        fwFiles.find((f) => f.boardId === comp.id) ??
        fwFiles.find((f) => f.id === comp.props.firmwareFileId) ??
        fwFiles[0];
      let rt = sketchRuntimesRef.current.get(comp.id);
      if (!rt) {
        rt = createSketchRuntime(assignedFw.code, assignedFw.language);
        sketchRuntimesRef.current.set(comp.id, rt);
      }
      const inputVoltages: Record<string, number> = {};
      for (const pin of COMPONENT_LIBRARY[comp.kind].pins) {
        const netName = pinToNet.get(`${comp.id}:${pin.id}`);
        if (netName && simRef.current.netVoltages[netName] !== undefined) {
          inputVoltages[pin.id] = simRef.current.netVoltages[netName];
        }
      }
      const res = stepSketchOneStatement(
        rt,
        comp,
        (line) => newSerialLines.push(line),
        inputVoltages
      );
      drivenPins.push(...res.driven);
      mcuPins[comp.id] = res.pinStates;
      stepLabels.push(`${comp.refDes}: ${res.label}`);
    }

    const solved = solveCircuit(proj.components, currentNets, drivenPins, transientStateRef.current, 0.04);
    transientStateRef.current = solved.nextTransientState;
    const stepMsg = stepLabels.length > 0 ? `[step] ${stepLabels.join(' | ')}` : '[step] Circuit solved';
    const nextSerial = [...simRef.current.serialOutput, ...newSerialLines, stepMsg].slice(-80);
    const nextSnap: SimulationSnapshot = {
      ...simRef.current,
      running: false,
      simTimeMs: simRef.current.simTimeMs + 40,
      cycles: simRef.current.cycles + 1,
      netVoltages: solved.netVoltages,
      pinVoltages: solved.pinVoltages,
      ledBrightness: solved.ledBrightness,
      blownComponents: solved.blownComponents,
      rgbColors: solved.rgbColors,
      servoAngles: solved.servoAngles,
      buzzerActive: solved.buzzerActive,
      motorSpeed: solved.motorSpeed,
      sevenSegMask: solved.sevenSegMask,
      displayPowered: solved.displayPowered,
      componentCurrentsMa: solved.componentCurrentsMa,
      componentPowerMw: solved.componentPowerMw,
      mcuPins,
      serialOutput: nextSerial,
    };
    simRef.current = nextSnap;
    setSim(nextSnap);
    setStatusNotice(stepLabels[0] ? `Step: ${stepLabels[0]}` : 'Stepped 1 cycle');
    window.setTimeout(() => setStatusNotice(null), 2000);
  }, []);

  const handleConnectUsbBoard = useCallback(async () => {
    const navSerial = (navigator as unknown as {
      serial?: {
        requestPort: () => Promise<{
          open: (opts: { baudRate: number }) => Promise<void>;
          readable?: ReadableStream<Uint8Array>;
        }>;
      };
    }).serial;

    if (!navSerial) {
      setStatusNotice('WebSerial unavailable here — export .ino/.py from firmware/ to flash via Arduino IDE or esptool.');
      window.setTimeout(() => setStatusNotice(null), 4000);
      return;
    }
    try {
      const port = await navSerial.requestPort();
      await port.open({ baudRate: 9600 });
      setSim((s) => ({
        ...s,
        serialOutput: [...s.serialOutput, '[usb] Connected to physical USB board at 9600 baud'].slice(-80),
      }));
      if (port.readable) {
        const reader = port.readable.getReader();
        const decoder = new TextDecoder();
        void (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              if (value) {
                const text = decoder.decode(value).trim();
                if (text) {
                  setSim((s) => ({
                    ...s,
                    serialOutput: [...s.serialOutput, `[usb] ${text}`].slice(-80),
                  }));
                }
              }
            }
          } catch {
            // port closed
          }
        })();
      }
    } catch {
      setStatusNotice('USB board selection cancelled.');
      window.setTimeout(() => setStatusNotice(null), 2200);
    }
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    const curr = projectRef.current;
    if (!curr) return;
    setUndoStack((s) => [...s.slice(-49), curr]);
    setRedoStack([]);
  }, []);

  const updateProject = useCallback(
    (updater: (prev: CircuitProject) => CircuitProject, recordHistory = true) => {
      setProject((prev) => {
        if (!prev) return prev;
        if (recordHistory) {
          setUndoStack((s) => [...s.slice(-49), prev]);
          setRedoStack([]);
        }
        setDirty(true);
        const next = updater(prev);
        if (next.sheets && next.sheets.length > 0) {
          const activeId = next.activeSheetId ?? next.sheets[0].id;
          return {
            ...next,
            sheets: next.sheets.map((sh) =>
              sh.id === activeId
                ? {
                    ...sh,
                    components: next.components,
                    wires: next.wires,
                    pcb: next.pcb,
                    code: next.code,
                    firmwareFiles: next.firmwareFiles,
                  }
                : sh
            ),
          };
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      const curr = projectRef.current;
      if (curr) {
        setRedoStack((r) => [...r.slice(-49), curr]);
      }
      setProject(previous);
      setDirty(true);
      return stack.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      const curr = projectRef.current;
      if (curr) {
        setUndoStack((u) => [...u.slice(-49), curr]);
      }
      setProject(next);
      setDirty(true);
      return stack.slice(0, -1);
    });
  }, []);

  const updateComponents = useCallback(
    (updater: (prev: CircuitProject['components']) => CircuitProject['components']) => {
      updateProject((prev) => {
        const nextComponents = updater(prev.components);
        const nextFootprints = syncFootprintsFromSchematic(
          nextComponents,
          [],
          prev.pcb.board
        );
        return {
          ...prev,
          components: nextComponents,
          pcb: {
            ...prev.pcb,
            board: fitBoardToFootprints(prev.pcb.board, nextFootprints),
            footprints: nextFootprints,
          },
        };
      });
    },
    [updateProject]
  );

  const handleSaveProject = useCallback(async (): Promise<boolean> => {
    if (!project) return false;
    const syncedSheets = (project.sheets && project.sheets.length > 0 ? project.sheets : [
      {
        id: project.activeSheetId ?? 'sheet_main',
        name: 'main',
        components: project.components,
        wires: project.wires,
        pcb: project.pcb,
        code: project.code,
        firmwareFiles: project.firmwareFiles,
      },
    ]).map((sh) =>
      sh.id === (project.activeSheetId ?? sh.id)
        ? {
            ...sh,
            components: project.components,
            wires: project.wires,
            pcb: project.pcb,
            code: project.code,
            firmwareFiles: project.firmwareFiles,
          }
        : sh
    );
    const projectToSave: CircuitProject = { ...project, sheets: syncedSheets };

    if (!projectFolder) {
      const chosenDir = await pickDirectory();
      if (!chosenDir) return false;
      const { folderPath } = await createProjectFolder(chosenDir, projectToSave.name, projectToSave, boardLabel);
      setProject(projectToSave);
      setProjectFolder(folderPath);
      setDirty(false);
      setStatusNotice(`Saved to ${folderPath}`);
      window.setTimeout(() => setStatusNotice(null), 2500);
      return true;
    }
    await saveProjectToFolder(projectFolder, projectToSave, boardLabel);
    setProject(projectToSave);
    setDirty(false);
    setStatusNotice(`Saved to ${projectFolder}`);
    window.setTimeout(() => setStatusNotice(null), 2500);
    return true;
  }, [project, projectFolder, boardLabel]);

  const handleSaveProjectAs = useCallback(async (): Promise<boolean> => {
    if (!project) return false;
    const chosenDir = await pickDirectory();
    if (!chosenDir) return false;
    const { folderPath } = await createProjectFolder(chosenDir, project.name, project, boardLabel);
    setProjectFolder(folderPath);
    setDirty(false);
    setStatusNotice(`Saved to ${folderPath}`);
    window.setTimeout(() => setStatusNotice(null), 2500);
    return true;
  }, [project, boardLabel]);

  useEffect(() => {
    if (!autosaveIntervalSec || !project || !projectFolder || !dirty) return;
    const id = window.setInterval(() => {
      if (dirtyRef.current) {
        void handleSaveProject();
      }
    }, autosaveIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [autosaveIntervalSec, project, projectFolder, dirty, handleSaveProject]);

  useEffect(() => {
    const close = () => {
      setOpenMenu(null);
      setWireMenu(null);
      setExplorerMenu(null);
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  // Click outside taskbar + Add Component popover collapses it
  useEffect(() => {
    if (!taskbarPartsOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('.taskbar-parts-popover') || target.closest('.taskbar-parts-btn')) return;
      setTaskbarPartsOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [taskbarPartsOpen]);

  const mirrorSelected = useCallback(() => {
    const ids = new Set(selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []);
    if (ids.size === 0 || viewMode !== 'schematic') return;
    updateComponents((comps) =>
      comps.map((c) =>
        ids.has(c.id) ? { ...c, props: { ...c.props, mirrorX: !c.props.mirrorX } } : c
      )
    );
  }, [selectedId, selectedIds, viewMode, updateComponents]);

  const rotateSelected = useCallback(() => {
    if (schTool === 'place') {
      setPlacingRotation((r) => (r + 15) % 360);
    } else if (selectedId) {
      if (viewMode === 'schematic') {
        updateComponents((comps) =>
          comps.map((c) =>
            c.id === selectedId
              ? { ...c, rotation: (c.rotation + 15) % 360 }
              : c
          )
        );
      } else if (viewMode === 'pcb') {
        updateProject((prev) => ({
          ...prev,
          pcb: {
            ...prev.pcb,
            footprints: prev.pcb.footprints.map((fp) =>
              fp.componentId === selectedId
                ? { ...fp, rotation: (fp.rotation + 15) % 360 }
                : fp
            ),
          },
        }));
      }
    }
  }, [schTool, selectedId, viewMode, updateComponents, updateProject]);

  const deleteSelected = useCallback(() => {
    const idsToDelete = new Set(selectedIds);
    if (selectedId) idsToDelete.add(selectedId);
    if (idsToDelete.size === 0) return;

    if (viewMode === 'schematic') {
      updateProject((prev) => {
        const nextComponents = prev.components.filter((c) => !idsToDelete.has(c.id));
        return {
          ...prev,
          components: nextComponents,
          wires: prev.wires.filter((w) => !idsToDelete.has(w.id)),
          pcb: {
            ...prev.pcb,
            footprints: syncFootprintsFromSchematic(
              nextComponents,
              prev.pcb.footprints,
              prev.pcb.board
            ),
          },
        };
      });
      setSelectedId(null);
      setSelectedIds([]);
    } else if (viewMode === 'pcb') {
      updateProject((prev) => ({
        ...prev,
        pcb: {
          ...prev.pcb,
          traces: prev.pcb.traces.filter((t) => !idsToDelete.has(t.id)),
        },
      }));
      setSelectedId(null);
      setSelectedIds([]);
    }
  }, [selectedId, selectedIds, viewMode, updateProject]);

  const duplicateSelected = useCallback(() => {
    if (viewMode !== 'schematic') return;
    const ids = new Set(selectedIds);
    if (selectedId) ids.add(selectedId);
    if (ids.size === 0) return;

    updateComponents((comps) => {
      const clones: CircuitProject['components'] = [];
      for (const c of comps) {
        if (!ids.has(c.id)) continue;
        const def = COMPONENT_LIBRARY[c.kind];
        const count = comps.filter((x) => x.kind === c.kind).length + clones.filter((x) => x.kind === c.kind).length + 1;
        clones.push({
          ...c,
          id: `${c.kind}_${Date.now().toString(36)}_${count}`,
          refDes: `${def.prefix}${count}`,
          x: c.x + 2,
          y: c.y + 2,
          props: { ...c.props },
        });
      }
      return [...comps, ...clones];
    });
  }, [viewMode, selectedId, selectedIds, updateComponents]);

  useEffect(() => {
    if (!project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const inText = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCmdQuery('');
        setCmdPaletteOpen((o) => !o);
        return;
      }

      if (e.key === 'F5') {
        e.preventDefault();
        toggleSimulationRef.current();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'Tab') {
        e.preventDefault();
        if (openTabs.length > 1) {
          const curSheetId = project.activeSheetId ?? project.sheets?.[0]?.id ?? 'sheet_main';
          const curTabId =
            viewMode === 'schematic'
              ? `sch:${curSheetId}`
              : viewMode === 'pcb'
              ? `pcb:${curSheetId}`
              : `fw:${activeFirmwareId}`;
          const curIdx = openTabs.indexOf(curTabId);
          const baseIdx = curIdx >= 0 ? curIdx : 0;
          const nextIdx = e.shiftKey
            ? (baseIdx - 1 + openTabs.length) % openTabs.length
            : (baseIdx + 1) % openTabs.length;
          const targetTab = openTabs[nextIdx];
          if (targetTab.startsWith('sch:')) {
            const sid = targetTab.slice(4);
            setProject((p) => (p ? { ...p, activeSheetId: sid } : p));
            setViewMode('schematic');
          } else if (targetTab.startsWith('pcb:')) {
            const sid = targetTab.slice(4);
            setProject((p) => (p ? { ...p, activeSheetId: sid } : p));
            setViewMode('pcb');
          } else if (targetTab.startsWith('fw:')) {
            setActiveFirmwareId(targetTab.slice(3));
            setViewMode('code');
          }
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveProject();
        return;
      }

      if (!inText && (e.ctrlKey || e.metaKey)) {
        const k = e.key.toLowerCase();
        if (k === 'k') {
          e.preventDefault();
          setViewMode('schematic');
          setOpenRightPanels((p) => ({ ...p, components: true }));
          window.setTimeout(() => searchInputRef.current?.focus(), 40);
          return;
        }
        if (k === 'd') {
          e.preventDefault();
          duplicateSelected();
          return;
        }
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if (k === 'y' || (k === 'z' && e.shiftKey)) {
          e.preventDefault();
          handleRedo();
          return;
        }
      }

      if (e.key === 'Escape') {
        setSchTool('select');
        setPcbTool('select');
        setPlacingKind(null);
        setTaskbarPartsOpen(false);
        return;
      }

      if (inText) return;

      if (e.key === 'r' || e.key === 'R') rotateSelected();
      else if (e.key === 'm' || e.key === 'M') mirrorSelected();
      else if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
      else if (e.key === 'p' || e.key === 'P') {
        if (viewMode === 'schematic') {
          setSchTool('probe');
          setPlacingKind(null);
        }
      } else if (e.key === 'l' || e.key === 'L') {
        if (viewMode === 'schematic') {
          setSchTool('lasso');
          setPlacingKind(null);
        }
      } else if (e.key === 'w' || e.key === 'W') {
        if (viewMode === 'schematic') {
          setSchTool('wire');
          setPlacingKind(null);
        } else if (viewMode === 'pcb') {
          setPcbTool('route');
        }
      } else if (e.key === 'v' || e.key === 'V' || e.key === 'Escape') {
        setSchTool('select');
        setPcbTool('select');
        setPlacingKind(null);
        setTaskbarPartsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [project, viewMode, openTabs, activeFirmwareId, rotateSelected, mirrorSelected, deleteSelected, duplicateSelected, handleSaveProject, handleUndo, handleRedo]);

  useEffect(() => {
    const unsub = window.circuitCAD?.onRequestClose?.(() => {
      if (!projectRef.current) {
        window.circuitCAD?.confirmClose?.();
      } else {
        setLeaveConfirmAction('app-close');
      }
    });
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!window.circuitCAD?.isDesktop && projectRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      unsub?.();
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  const resetSimulation = useCallback(() => {
    avrInstancesRef.current.clear();
    sketchRuntimesRef.current.clear();
    transientStateRef.current = { capVoltages: {}, indCurrents: {} };
    const resetSnap: SimulationSnapshot = {
      ...INITIAL_SIM,
      running: false,
      serialOutput: ['[sim] Reset complete.'],
    };
    simRef.current = resetSnap;
    setSim(resetSnap);
  }, []);

  const getProjectFirmwareFiles = (proj: CircuitProject): FirmwareFile[] => {
    if (proj.firmwareFiles && proj.firmwareFiles.length > 0) return proj.firmwareFiles;
    const firstMcu = proj.components.find((c) => COMPONENT_LIBRARY[c.kind].category === 'MCU');
    return [
      {
        id: 'fw_main',
        name: 'sketch.ino',
        language: 'ino',
        boardId: firstMcu?.id,
        code: proj.code ?? getDefaultSketchForBoard(firstMcu?.kind ?? 'arduino_uno', 'ino'),
      },
    ];
  };

  const handleCompileAndRunCode = () => {
    if (!project) return;
    const files = getProjectFirmwareFiles(project);
    const errors: string[] = [];
    sketchRuntimesRef.current.clear();
    for (const f of files) {
      const compiled = compileSketch(f.code, f.language);
      if (compiled.errors.length > 0) {
        errors.push(`${f.name}: ${compiled.errors.join('; ')}`);
      }
    }
    if (errors.length > 0) {
      setSim((s) => ({
        ...s,
        serialOutput: [...s.serialOutput, `[compile error] ${errors.join(' | ')}`],
      }));
      return;
    }
    setUseCodeSketch(true);
    setSim((s) => {
      const next = {
        ...s,
        running: true,
        serialOutput: [
          ...s.serialOutput,
          `[compiler] Compiled ${files.length} firmware file(s) OK. Running...`,
        ].slice(-80),
      };
      simRef.current = next;
      return next;
    });
  };

  // Simulation loop
  useEffect(() => {
    if (!sim.running || !project) return;

    const timer = window.setInterval(() => {
      const proj = projectRef.current;
      if (!proj) return;
      const currentNets = extractNetlist(proj.components, proj.wires);
      const pinToNet = buildPinToNetMap(currentNets);

      const drivenPins: DrivenPin[] = [];
      const mcuPins: Record<string, Record<string, boolean>> = {};
      let totalCycles = simRef.current.cycles;
      const nextTimeMs = simRef.current.simTimeMs + 40;
      const engineLabels: string[] = [];
      const newSerialLines: string[] = [];

      for (const comp of proj.components) {
        if (COMPONENT_LIBRARY[comp.kind].category !== 'MCU') continue;

        if (useCodeSketch) {
          const fwFiles = getProjectFirmwareFiles(proj);
          const assignedFw =
            fwFiles.find((f) => f.boardId === comp.id) ??
            fwFiles.find((f) => f.id === comp.props.firmwareFileId) ??
            fwFiles[0];
          engineLabels.push(`${assignedFw.name} (${assignedFw.language})`);
          let rt = sketchRuntimesRef.current.get(comp.id);
          if (!rt) {
            rt = createSketchRuntime(assignedFw.code, assignedFw.language);
            sketchRuntimesRef.current.set(comp.id, rt);
          }
          const inputVoltages: Record<string, number> = {};
          for (const pin of COMPONENT_LIBRARY[comp.kind].pins) {
            const netName = pinToNet.get(`${comp.id}:${pin.id}`);
            if (netName && simRef.current.netVoltages[netName] !== undefined) {
              inputVoltages[pin.id] = simRef.current.netVoltages[netName];
            }
          }
          const { driven, pinStates } = stepSketchRuntime(
            rt,
            comp,
            40,
            (l) => newSerialLines.push(l),
            inputVoltages
          );
          drivenPins.push(...driven);
          mcuPins[comp.id] = pinStates;
        } else if (comp.kind === 'arduino_uno' || comp.kind === 'arduino_nano') {
          engineLabels.push('avr8js ATmega328P');
          const fw = String(comp.props.firmware ?? 'blink_d13');
          const hex = customHexMap[comp.id];
          let inst = avrInstancesRef.current.get(comp.id);
          if (!inst || inst.firmwareKey !== fw) {
            inst = createAvrInstance(comp.id, fw, hex, (line) => {
              newSerialLines.push(line);
            });
            avrInstancesRef.current.set(comp.id, inst);
          }

          const inputVoltages: Record<string, number> = {};
          for (const pin of COMPONENT_LIBRARY[comp.kind].pins) {
            const netName = pinToNet.get(`${comp.id}:${pin.id}`);
            if (netName && simRef.current.netVoltages[netName] !== undefined) {
              inputVoltages[pin.id] = simRef.current.netVoltages[netName];
            }
          }

          const driven = stepAvrInstance(inst, Math.round(80000 * simSpeed), inputVoltages);
          drivenPins.push(...driven);
          mcuPins[comp.id] = { ...inst.pinStates };
          totalCycles = inst.cpu.cycles;
        } else {
          engineLabels.push(`${COMPONENT_LIBRARY[comp.kind].name} Pin Sim`);
          const { driven, pinStates } = stepBehavioralMcu(comp, nextTimeMs);
          drivenPins.push(...driven);
          mcuPins[comp.id] = pinStates;
        }
      }

      const solved = solveCircuit(
        proj.components,
        currentNets,
        drivenPins,
        transientStateRef.current,
        0.04
      );
      transientStateRef.current = solved.nextTransientState;
      const nextSerial =
        newSerialLines.length > 0
          ? [...simRef.current.serialOutput, ...newSerialLines].slice(-80)
          : simRef.current.serialOutput;

      const firstMcuId = Object.keys(mcuPins)[0];
      const nextLogic = firstMcuId
        ? [...simRef.current.logicHistory, { t: nextTimeMs, pins: mcuPins[firstMcuId] }].slice(-48)
        : simRef.current.logicHistory;

      // Record analog probe history & check Pin Breakpoints
      let hitBreakpointMsg: string | null = null;
      const probes = pinnedProbesRef.current;
      if (probes.length > 0) {
        const snapVoltages: Record<string, number> = {};
        const updatedProbes = probes.map((pr) => {
          let v = pr.lastV;
          if (pr.netName && solved.netVoltages[pr.netName] !== undefined) {
            v = solved.netVoltages[pr.netName];
          } else {
            const [rDes, pName] = pr.label.split('.');
            const comp = proj.components.find((c) => c.refDes === rDes);
            const pinDef = comp ? COMPONENT_LIBRARY[comp.kind]?.pins.find((p) => p.name === pName) : undefined;
            if (comp && pinDef && solved.pinVoltages[`${comp.id}:${pinDef.id}`] !== undefined) {
              v = solved.pinVoltages[`${comp.id}:${pinDef.id}`];
            }
          }
          if (v !== undefined) {
            snapVoltages[pr.label] = v;
            if (pr.trigger === 'high' && v > 2.5) {
              hitBreakpointMsg = `[breakpoint] Paused: ${pr.label} went HIGH (${v.toFixed(2)}V)`;
            } else if (pr.trigger === 'low' && v < 0.8) {
              hitBreakpointMsg = `[breakpoint] Paused: ${pr.label} went LOW (${v.toFixed(2)}V)`;
            }
          }
          return { ...pr, lastV: v };
        });
        setPinnedProbes(updatedProbes);
        setAnalogHistory((ah) => [...ah.slice(-59), { t: nextTimeMs, voltages: snapVoltages }]);
      }

      const nextSnap: SimulationSnapshot = {
        running: hitBreakpointMsg ? false : true,
        simTimeMs: nextTimeMs,
        cycles: totalCycles,
        netVoltages: solved.netVoltages,
        pinVoltages: solved.pinVoltages,
        ledBrightness: solved.ledBrightness,
        blownComponents: solved.blownComponents,
        rgbColors: solved.rgbColors,
        servoAngles: solved.servoAngles,
        buzzerActive: solved.buzzerActive,
        motorSpeed: solved.motorSpeed,
        sevenSegMask: solved.sevenSegMask,
        displayPowered: solved.displayPowered,
        componentCurrentsMa: solved.componentCurrentsMa,
        componentPowerMw: solved.componentPowerMw,
        mcuPins,
        logicHistory: nextLogic,
        serialOutput: hitBreakpointMsg ? [...nextSerial, hitBreakpointMsg].slice(-80) : nextSerial,
        mcuEngineLabel: engineLabels[0] ?? 'DC Nodal Solver',
      };
      simRef.current = nextSnap;
      setSim(nextSnap);
    }, 40);

    return () => window.clearInterval(timer);
  }, [sim.running, project, customHexMap, useCodeSketch, simSpeed]);

  const toggleSimulationRef = useRef<() => void>(() => {});
  const toggleSimulation = () => {
    setSim((s) => {
      const nextRunning = !s.running;
      if (nextRunning && autoSaveOnSim && project && projectFolder) {
        saveProjectToFolder(projectFolder, project, boardLabel).catch(() => {});
        setDirty(false);
      }
      const next = { ...s, running: nextRunning };
      simRef.current = next;
      return next;
    });
  };
  toggleSimulationRef.current = toggleSimulation;

  const handleOpenProjectFromStart = (
    proj: CircuitProject,
    folderPath: string,
    label: string
  ) => {
    const fixStarterWires = (wires: Wire[]): Wire[] => {
      const hasW5 = wires.some(
        (w) =>
          w.id === 'w5' &&
          w.points.some((pt) => pt.x === 18 && pt.y === 5) &&
          w.points.some((pt) => pt.x === 23 && pt.y === 5)
      );
      if (!hasW5) return wires;
      return wires.map((w) =>
        w.id === 'w7' &&
        w.points.length === 2 &&
        w.points[0].x === 22 &&
        w.points[0].y === 6 &&
        w.points[1].x === 22 &&
        w.points[1].y === 7
          ? { ...w, points: [{ x: 22, y: 5 }, { x: 22, y: 7 }] }
          : w
      );
    };
    const migratedProj: CircuitProject = {
      ...proj,
      wires: fixStarterWires(proj.wires),
      sheets: proj.sheets?.map((sh) => ({ ...sh, wires: fixStarterWires(sh.wires) })),
    };
    resetSimulation();
    setUndoStack([]);
    setRedoStack([]);
    setSelectedId(null);
    setProject(migratedProj);
    setProjectFolder(folderPath || null);
    setBoardLabel(label);
    setDirty(false);
    setViewMode('schematic');
    const firstSheetId = proj.activeSheetId ?? proj.sheets?.[0]?.id ?? 'sheet_main';
    setOpenTabs([`sch:${firstSheetId}`, `pcb:${firstSheetId}`]);
    setActiveFirmwareId(proj.firmwareFiles?.[0]?.id ?? 'fw_main');
  };

  const handleOpenProjectDialog = async () => {
    const opened = await openProjectFolder();
    if (opened) {
      handleOpenProjectFromStart(opened.project, opened.folderPath, opened.boardLabel);
    }
  };

  const performCloseToStartPage = useCallback(() => {
    resetSimulation();
    setUndoStack([]);
    setRedoStack([]);
    setProject(null);
    setProjectFolder(null);
    setSelectedId(null);
    setDirty(false);
    setLeaveConfirmAction(null);
  }, [resetSimulation]);

  const handleCloseToStartPage = () => {
    if (project && (dirty || !projectFolder || sim.running)) {
      setLeaveConfirmAction('home');
      return;
    }
    performCloseToStartPage();
  };

  const requestRestartToUpdate = () => {
    if (!availableUpdate) return;
    if (project && (dirty || !projectFolder || sim.running)) {
      setLeaveConfirmAction('update-restart');
      return;
    }
    void handleInstallUpdate(availableUpdate.downloadUrl);
  };

  const startResizeExplorer = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = explorerWidth;
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(440, Math.max(160, startW + (ev.clientX - startX)));
      setExplorerWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeRightPanel = (
    key: 'components' | 'code' | 'properties' | 'pinout' | 'drc' | 'analyzer' | 'bom' | 'inputs' | 'notes',
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightPanelWidths[key];
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(560, Math.max(200, startW + (startX - ev.clientX)));
      setRightPanelWidths((prev) => ({ ...prev, [key]: next }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeBottomDock = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = bottomDockHeight;
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(420, Math.max(88, startH + (startY - ev.clientY)));
      setBottomDockHeight(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleConfirmLeave = async (saveFirst: boolean) => {
    const action = leaveConfirmAction;
    if (saveFirst && project) {
      const saved = await handleSaveProject();
      if (!saved) return;
    }
    setLeaveConfirmAction(null);
    if (action === 'app-close') {
      resetSimulation();
      window.circuitCAD?.confirmClose?.();
    } else if (action === 'home') {
      performCloseToStartPage();
    } else if (action === 'update-restart' && availableUpdate) {
      resetSimulation();
      void handleInstallUpdate(availableUpdate.downloadUrl);
    }
  };

  const handlePlaceComponent = (
    kind: ComponentKind,
    x: number,
    y: number,
    rotation: number
  ) => {
    if (!project) return;
    const def = COMPONENT_LIBRARY[kind];
    const prefixRe = new RegExp(`^${def.prefix}(\\d+)$`);
    const usedNums = new Set(
      project.components
        .map((c) => {
          const m = prefixRe.exec(c.refDes);
          return m ? Number(m[1]) : 0;
        })
        .filter((n) => n > 0)
    );
    let num = 1;
    while (usedNums.has(num)) num++;
    const id = `${kind}_${Date.now().toString(36)}`;
    const refDes = `${def.prefix}${num}`;
    updateComponents((prev) => [
      ...prev,
      { id, refDes, kind, x, y, rotation, props: { ...def.defaultProps } },
    ]);
    setSelectedId(id);
    setSchTool('select');
    setPlacingKind(null);
  };

  const handleMoveComponent = (id: string, x: number, y: number) => {
    updateProject(
      (prev) => {
        const nextComponents = prev.components.map((c) => (c.id === id ? { ...c, x, y } : c));
        const nextFootprints = syncFootprintsFromSchematic(nextComponents, [], prev.pcb.board);
        return {
          ...prev,
          components: nextComponents,
          pcb: {
            ...prev.pcb,
            board: fitBoardToFootprints(prev.pcb.board, nextFootprints),
            footprints: nextFootprints,
          },
        };
      },
      false
    );
  };

  const handleMoveSelection = (dx: number, dy: number) => {
    if (dx === 0 && dy === 0) return;
    const ids = new Set(selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : []);
    if (ids.size === 0) return;
    updateProject(
      (prev) => {
        const nextComponents = prev.components.map((c) =>
          ids.has(c.id) ? { ...c, x: c.x + dx, y: c.y + dy } : c
        );
        const nextFootprints = syncFootprintsFromSchematic(nextComponents, [], prev.pcb.board);
        return {
          ...prev,
          components: nextComponents,
          wires: prev.wires.map((w) =>
            ids.has(w.id)
              ? { ...w, points: w.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) }
              : w
          ),
          pcb: {
            ...prev.pcb,
            board: fitBoardToFootprints(prev.pcb.board, nextFootprints),
            footprints: nextFootprints,
          },
        };
      },
      false
    );
  };

  const handleUpdateWirePoints = (wireId: string, points: Point[]) => {
    updateProject(
      (prev) => ({
        ...prev,
        wires: prev.wires.map((w) => (w.id === wireId ? { ...w, points } : w)),
      }),
      false
    );
  };

  const handleAddWire = (points: Point[]) => {
    const id = `w_${Date.now().toString(36)}`;
    updateProject((prev) => ({
      ...prev,
      wires: [
        ...prev.wires,
        {
          id,
          points,
          ...(defaultWireColor !== 'auto' ? { color: defaultWireColor } : {}),
        },
      ],
    }));
  };

  const handleToggleButton = (id: string, pressed: boolean) => {
    setProject((prev) =>
      prev
        ? {
            ...prev,
            components: prev.components.map((c) =>
              c.id === id ? { ...c, props: { ...c.props, pressed } } : c
            ),
          }
        : prev
    );
  };

  const handleToggleSwitch = (id: string) => {
    setProject((prev) =>
      prev
        ? {
            ...prev,
            components: prev.components.map((c) =>
              c.id === id ? { ...c, props: { ...c.props, closed: !c.props.closed } } : c
            ),
          }
        : prev
    );
  };

  const handleKeypadPress = (id: string, key: { row: number; col: number } | null) => {
    const keys = [
      ['1', '2', '3', 'A'],
      ['4', '5', '6', 'B'],
      ['7', '8', '9', 'C'],
      ['*', '0', '#', 'D'],
    ];
    setProject((prev) =>
      prev
        ? {
            ...prev,
            components: prev.components.map((c) =>
              c.id === id
                ? { ...c, props: { ...c.props, pressedKey: (key ?? '') as unknown as boolean } }
                : c
            ),
          }
        : prev
    );
    if (key) {
      const ch = keys[key.row]?.[key.col] ?? '?';
      setSim((s) => {
        const next = {
          ...s,
          serialOutput: [...s.serialOutput, `[keypad] Key '${ch}' pressed (R${key.row + 1} <-> C${key.col + 1})`].slice(-80),
        };
        simRef.current = next;
        return next;
      });
    }
  };

  const handleMoveFootprint = (componentId: string, xMm: number, yMm: number) => {
    updateProject(
      (prev) => ({
        ...prev,
        pcb: {
          ...prev.pcb,
          footprints: prev.pcb.footprints.map((fp) =>
            fp.componentId === componentId ? { ...fp, xMm, yMm } : fp
          ),
        },
      }),
      false
    );
  };

  const handleAddTrace = (netName: string, layer: PcbLayer, widthMm: number, points: Point[]) => {
    const id = `tr_${Date.now().toString(36)}`;
    const traceW = defaultTraceWidthMm > 0 ? defaultTraceWidthMm : widthMm;
    updateProject((prev) => ({
      ...prev,
      pcb: {
        ...prev.pcb,
        traces: [...prev.pcb.traces, { id, netName, layer, widthMm: traceW, points }],
      },
    }));
  };

  const handleExportGerbers = async () => {
    if (!project) return;
    const bundle = exportGerberBundle(
      project.pcb.board,
      project.pcb.footprints,
      project.pcb.traces
    );
    let savedDir: string | null = null;
    if (projectFolder) {
      savedDir = await exportGerbersToFolder(projectFolder, bundle);
    }
    setGerberSavedDir(savedDir);
    setGerberBundle(bundle);
    setActiveGerberFile('F.Cu.gbr');
  };

  const handleExportProjectPdf = async (opts?: {
    title?: string;
    includeSch?: boolean;
    includePcb?: boolean;
    includeCode?: boolean;
  }) => {
    if (!project) return;
    const esc = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const titleText = (opts?.title ?? project.name).trim() || project.name;
    const incSch = opts?.includeSch ?? true;
    const incPcb = opts?.includePcb ?? false;
    const incCode = opts?.includeCode ?? true;

    const schDataUrl = incSch ? schCaptureRef.current?.() || '' : '';
    const pcbDataUrl = incPcb ? pcbCaptureRef.current?.() || '' : '';
    const fwFiles = getProjectFirmwareFiles(project);

    const codeSections = incCode
      ? fwFiles
          .map(
            (fw) => `
      <div class="code-card">
        <div class="code-head">
          <span>${esc(fw.name)}</span>
          <span class="badge">${esc(fw.language.toUpperCase())}</span>
        </div>
        <pre><code>${esc(fw.code || '// Empty file')}</code></pre>
      </div>`
          )
          .join('\n')
      : '';

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(titleText)} - CirCAD Export</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; margin: 0; padding: 24px; background: #ffffff; }
  .header { border-bottom: 2px solid #0078d4; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
  .title { font-size: 24px; font-weight: 700; color: #0f172a; margin: 0; }
  .meta { font-size: 12px; color: #64748b; text-align: right; }
  .section-title { font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #0078d4; margin: 18px 0 10px; }
  .design-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #0f172a; text-align: center; margin-bottom: 14px; page-break-inside: avoid; }
  .design-box img { max-width: 100%; max-height: 440px; object-fit: contain; border-radius: 4px; }
  .code-card { border: 1px solid #cbd5e1; border-radius: 6px; margin-bottom: 14px; overflow: hidden; page-break-inside: avoid; }
  .code-head { background: #f1f5f9; padding: 7px 12px; font-weight: 600; font-size: 12px; border-bottom: 1px solid #cbd5e1; display: flex; justify-content: space-between; align-items: center; }
  .badge { background: #dbeafe; color: #1d4ed8; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 700; }
  pre { margin: 0; padding: 12px; background: #ffffff; font-family: Consolas, "Courier New", monospace; font-size: 11px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; color: #0f172a; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">${esc(titleText)}</h1>
      <div style="font-size:12px;color:#475569;margin-top:4px;">${esc(boardLabel)} · ${project.components.length} Components · ${project.wires.length} Wires</div>
    </div>
    <div class="meta">Exported from CirCAD<br/>${esc(new Date().toLocaleString())}</div>
  </div>
  ${
    incSch
      ? `<div class="section-title">Schematic Diagram (${esc((project.sheets?.find((s) => s.id === project.activeSheetId)?.name ?? project.sheets?.[0]?.name) || 'main')}.sch)</div>
  <div class="design-box">
    ${schDataUrl ? `<img src="${schDataUrl}" alt="Schematic Diagram" />` : `<div style="color:#94a3b8;padding:30px;font-size:13px;">No schematic content to render.</div>`}
  </div>`
      : ''
  }
  ${
    incPcb
      ? `<div class="section-title">PCB Layout (${esc((project.sheets?.find((s) => s.id === project.activeSheetId)?.name ?? project.sheets?.[0]?.name) || 'main')}.pcb)</div>
  <div class="design-box">
    ${pcbDataUrl ? `<img src="${pcbDataUrl}" alt="PCB Layout" />` : `<div style="color:#94a3b8;padding:30px;font-size:13px;">No PCB layout content to render.</div>`}
  </div>`
      : ''
  }
  ${
    incCode
      ? `<div class="section-title">Firmware Code (${fwFiles.length} ${fwFiles.length === 1 ? 'File' : 'Files'})</div>
  ${codeSections}`
      : ''
  }
</body>
</html>`;

    const res = await window.circuitCAD?.exportProjectPdf?.({
      html,
      defaultFileName: `${titleText.replace(/\s+/g, '_')}.pdf`,
    });
    if (res?.saved && res.filePath) {
      setStatusNotice(`Exported PDF to ${res.filePath}`);
      window.setTimeout(() => setStatusNotice(null), 3500);
    }
  };

  const handleExportBom = () => {
    if (!project) return;
    const rows = ['RefDes,Part,Category,Footprint'];
    for (const c of project.components) {
      const def = COMPONENT_LIBRARY[c.kind];
      rows.push(`"${c.refDes}","${def.name}","${def.category}","${def.footprint.name}"`);
    }
    downloadFile(
      `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_bom.csv`,
      rows.join('\n')
    );
  };

  const handleExportPng = () => {
    if (!project) return;
    const canvas = document.querySelector('.cad-canvas-area canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${viewMode}.png`;
    a.click();
  };

  const handleAutoRoutePcb = () => {
    if (!project || ratsnest.length === 0) return;
    updateProject((p) => ({
      ...p,
      pcb: {
        ...p.pcb,
        traces: autoRouteRatsnest(ratsnest, p.pcb.traces, traceWidthMm),
      },
    }));
    setStatusNotice(`Auto-routed ${ratsnest.length} connection(s)`);
    window.setTimeout(() => setStatusNotice(null), 2500);
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadHex = (compId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const hex = String(reader.result);
      setCustomHexMap((prev) => ({ ...prev, [compId]: hex }));
      avrInstancesRef.current.delete(compId);
      setUseCodeSketch(false);
      setSim((s) => ({
        ...s,
        serialOutput: [...s.serialOutput, `[hex] Loaded ${file.name} -> ${compId}`],
      }));
    };
    reader.readAsText(file);
  };

  const handleSchStatus = useCallback((pt: Point, zoom: number) => {
    setSchCursor({ pt, zoom });
  }, []);

  const handlePcbStatus = useCallback((pt: Point, zoom: number) => {
    setPcbCursor({ pt, zoom });
  }, []);

  const settingsModal = settingsOpen ? (
    <div
      className={`cad-modal-backdrop ${settingsClosing ? 'closing' : ''}`}
      onClick={() => {
        setSettingsClosing(true);
        window.setTimeout(() => {
          setSettingsOpen(false);
          setSettingsClosing(false);
        }, 170);
      }}
    >
      <div className="cad-modal" style={{ width: 470 }} onClick={(e) => e.stopPropagation()}>
        <div className="cad-modal-header">
          <span>Preferences &amp; Settings</span>
          <button
            className="cad-btn-secondary"
            onClick={() => {
              setSettingsClosing(true);
              window.setTimeout(() => {
                setSettingsOpen(false);
                setSettingsClosing(false);
              }, 170);
            }}
          >
            Close
          </button>
        </div>
        <div className="cad-modal-body">
          <table className="cad-prop-table" style={{ marginBottom: 0 }}>
            <tbody>
              <tr>
                <td>Color Theme</td>
                <td>
                  <div className="cad-segmented">
                    <button
                      type="button"
                      className={`cad-segmented-btn ${theme === 'light' ? 'active' : ''}`}
                      onClick={() => setTheme('light')}
                    >
                      <Sun size={13} /> Light
                    </button>
                    <button
                      type="button"
                      className={`cad-segmented-btn ${theme === 'dark' ? 'active' : ''}`}
                      onClick={() => setTheme('dark')}
                    >
                      <Moon size={13} /> Dark
                    </button>
                  </div>
                </td>
              </tr>
              <tr>
                <td>UI Font Size ({uiFontSize.toFixed(1)} px)</td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      className="cad-tbtn"
                      onClick={() => setUiFontSize((f) => Math.max(11, Number((f - 0.5).toFixed(1))))}
                    >
                      A-
                    </button>
                    <input
                      type="range"
                      min={11}
                      max={18}
                      step={0.5}
                      style={{ flex: 1 }}
                      value={uiFontSize}
                      onChange={(e) => setUiFontSize(Number(e.target.value))}
                    />
                    <button
                      className="cad-tbtn"
                      onClick={() => setUiFontSize((f) => Math.min(18, Number((f + 0.5).toFixed(1))))}
                    >
                      A+
                    </button>
                    <button className="cad-tbtn" onClick={() => setUiFontSize(13.5)}>
                      Reset
                    </button>
                  </div>
                </td>
              </tr>
              <tr>
                <td>Accent Color</td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    {[
                      ['#0078d4', 'Steel Blue'],
                      ['#10b981', 'Emerald'],
                      ['#6366f1', 'Indigo'],
                      ['#d97706', 'Amber'],
                      ['#e11d48', 'Crimson'],
                      ['#0d9488', 'Teal'],
                    ].map(([hex, name]) => (
                      <button
                        key={hex}
                        title={name}
                        onClick={() => setAccentPreset(hex)}
                        style={{
                          width: 21,
                          height: 21,
                          borderRadius: '50%',
                          background: hex,
                          border: accentPreset.toLowerCase() === hex.toLowerCase() ? '2px solid var(--text-bright)' : '2px solid transparent',
                          cursor: 'pointer',
                          boxShadow: accentPreset.toLowerCase() === hex.toLowerCase() ? '0 0 0 2px var(--accent)' : 'none',
                        }}
                      />
                    ))}
                    <label
                      title="Custom Accent Color"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                        color: 'var(--text-dim)',
                        cursor: 'pointer',
                        marginLeft: 2,
                      }}
                    >
                      <input
                        type="color"
                        value={accentPreset}
                        onChange={(e) => setAccentPreset(e.target.value)}
                        style={{
                          width: 22,
                          height: 22,
                          padding: 0,
                          border: '1px solid var(--border)',
                          borderRadius: 4,
                          background: 'transparent',
                          cursor: 'pointer',
                        }}
                      />
                    </label>
                  </div>
                </td>
              </tr>
              <tr>
                <td>Corner Style</td>
                <td>
                  <ThemedSelect
                    style={{ width: '100%' }}
                    value={uiRadius}
                    onChange={(val) => setUiRadius(val as 'sharp' | 'standard' | 'soft')}
                    options={[
                      { value: 'sharp', label: 'Sharp (3px)' },
                      { value: 'standard', label: 'Standard (6px)' },
                      { value: 'soft', label: 'Soft (10px)' },
                    ]}
                  />
                </td>
              </tr>
              <tr>
                <td>Workspace Density</td>
                <td>
                  <ThemedSelect
                    style={{ width: '100%' }}
                    value={uiDensity}
                    onChange={(val) => setUiDensity(val as 'compact' | 'standard' | 'comfortable')}
                    options={[
                      { value: 'compact', label: 'Compact (More Canvas)' },
                      { value: 'standard', label: 'Standard' },
                      { value: 'comfortable', label: 'Comfortable' },
                    ]}
                  />
                </td>
              </tr>
              <tr>
                <td>UI Font Family</td>
                <td>
                  <ThemedSelect
                    style={{ width: '100%' }}
                    value={uiFontFamily}
                    onChange={(val) => setUiFontFamily(val)}
                    options={[
                      { value: 'system', label: 'Segoe UI / System (Default)' },
                      { value: 'inter', label: 'Inter Clean' },
                      { value: 'mono', label: 'JetBrains Mono' },
                    ]}
                  />
                </td>
              </tr>
              <tr>
                <td>Drawspace Grid Style</td>
                <td>
                  <ThemedSelect
                    style={{ width: '100%' }}
                    value={gridStyle}
                    onChange={(val) => setGridStyle(val as 'checks' | 'dots')}
                    options={[
                      { value: 'checks', label: 'Engineering Checks' },
                      { value: 'dots', label: 'Dotted Matrix' },
                    ]}
                  />
                </td>
              </tr>
              <tr>
                <td>Default Wire Color</td>
                <td>
                  <ThemedSelect
                    style={{ width: '100%' }}
                    value={defaultWireColor}
                    onChange={(val) => {
                      setDefaultWireColor(val);
                      localStorage.setItem('cf_defaultWireColor', val);
                    }}
                    options={[
                      { value: 'auto', label: 'Auto (Signal Blue)' },
                      { value: '#dc2626', label: 'Power Red (VCC)' },
                      { value: '#1e293b', label: 'Ground Slate (GND)' },
                      { value: '#16a34a', label: 'Data Green (GPIO)' },
                      { value: '#d97706', label: 'Clock Amber (SCL/SCK)' },
                      { value: '#7c3aed', label: 'Analog Violet (ADC)' },
                    ]}
                  />
                </td>
              </tr>
              <tr>
                <td>PCB Default Trace Width</td>
                <td>
                  <ThemedSelect
                    style={{ width: '100%' }}
                    value={String(defaultTraceWidthMm)}
                    onChange={(val) => {
                      const v = Number(val);
                      setDefaultTraceWidthMm(v);
                      localStorage.setItem('cf_defaultTraceWidthMm', String(v));
                    }}
                    options={[
                      { value: '0.25', label: '0.25 mm (Fine Signal)' },
                      { value: '0.5', label: '0.50 mm (Standard)' },
                      { value: '1', label: '1.00 mm (Power Rail)' },
                      { value: '1.5', label: '1.50 mm (High Current)' },
                    ]}
                  />
                </td>
              </tr>
              <tr>
                <td>Simulation Speed</td>
                <td>
                  <ThemedSelect
                    style={{ width: '100%' }}
                    value={String(simSpeed)}
                    onChange={(val) => {
                      const v = Number(val);
                      setSimSpeed(v);
                      localStorage.setItem('cf_simSpeed', String(v));
                    }}
                    options={[
                      { value: '0.5', label: '0.5x (Slow)' },
                      { value: '1', label: '1.0x (Normal)' },
                      { value: '2', label: '2.0x (Fast)' },
                      { value: '4', label: '4.0x (Turbo)' },
                    ]}
                  />
                </td>
              </tr>
              <tr>
                <td>Background Autosave</td>
                <td>
                  <ThemedSelect
                    style={{ width: '100%' }}
                    value={String(autosaveIntervalSec)}
                    onChange={(val) => {
                      const v = Number(val);
                      setAutosaveIntervalSec(v);
                      localStorage.setItem('cf_autosaveIntervalSec', String(v));
                    }}
                    options={[
                      { value: '0', label: 'Off (Manual Save)' },
                      { value: '30', label: 'Every 30 seconds' },
                      { value: '60', label: 'Every 60 seconds' },
                      { value: '120', label: 'Every 2 minutes' },
                    ]}
                  />
                </td>
              </tr>
              <tr>
                <td>Auto-Save on Simulate</td>
                <td>
                  <input
                    type="checkbox"
                    checked={autoSaveOnSim}
                    onChange={(e) => {
                      setAutoSaveOnSim(e.target.checked);
                      localStorage.setItem('cf_autoSaveOnSim', String(e.target.checked));
                    }}
                  />
                </td>
              </tr>
              <tr>
                <td>Confirm Unsaved Exit</td>
                <td>
                  <input
                    type="checkbox"
                    checked={confirmUnsavedExit}
                    onChange={(e) => {
                      setConfirmUnsavedExit(e.target.checked);
                      localStorage.setItem('cf_confirmUnsavedExit', String(e.target.checked));
                    }}
                  />
                </td>
              </tr>
              <tr>
                <td>Reduce Motion</td>
                <td>
                  <input
                    type="checkbox"
                    checked={reducedMotion}
                    onChange={(e) => setReducedMotion(e.target.checked)}
                  />
                </td>
              </tr>
              <tr>
                <td>GitHub Updates (owner/repo)</td>
                <td>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="cad-input"
                        style={{ flex: 1 }}
                        placeholder="e.g. yourname/circad"
                        value={githubRepo}
                        onChange={(e) => {
                          setGithubRepo(e.target.value);
                          localStorage.setItem('cf_githubRepo', e.target.value);
                        }}
                      />
                      <button
                        className="cad-tbtn"
                        onClick={() => void checkForAppUpdates(true)}
                      >
                        Check Now
                      </button>
                    </div>
                    {updateStatus && (
                      <span style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--accent)' }}>{updateStatus}</span>
                    )}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  ) : null;

  const updateModal = updatePrompt ? (
    <div className="cad-modal-backdrop" onClick={() => setUpdatePrompt(null)}>
      <div className="cad-modal" style={{ width: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="cad-modal-header">
          <span>Update Available — CirCAD v{updatePrompt.latestVersion}</span>
          <button className="cad-tbtn" onClick={() => setUpdatePrompt(null)}>
            Later
          </button>
        </div>
        <div className="cad-modal-body">
          <div style={{ fontSize: 'calc(13px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>
            A new release (<strong>{updatePrompt.releaseName}</strong>) is available on GitHub.
            You are currently running <strong>v{updatePrompt.currentVersion}</strong>.
          </div>
          {updatePrompt.notes && (
            <div
              style={{
                maxHeight: 130,
                overflowY: 'auto',
                padding: '8px 10px',
                borderRadius: 5,
                background: 'var(--bg-dock)',
                border: '1px solid var(--border)',
                fontSize: 'calc(12px * var(--ui-font-scale, 1))',
                whiteSpace: 'pre-wrap',
                color: 'var(--text)',
              }}
            >
              {updatePrompt.notes}
            </div>
          )}
          {updateProgress && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                <span>{updateProgress.status}</span>
                <span>{updateProgress.percent}%</span>
              </div>
              <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-dock)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${updateProgress.percent}%`,
                    background: 'var(--accent)',
                    transition: 'width 0.15s ease',
                  }}
                />
              </div>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button
              className="cad-btn-secondary"
              disabled={Boolean(updateProgress)}
              onClick={() => setUpdatePrompt(null)}
            >
              Later
            </button>
            <button
              className="cad-btn-primary"
              disabled={Boolean(updateProgress)}
              onClick={() => void handleInstallUpdate(updatePrompt.downloadUrl)}
            >
              {updateProgress ? `Updating (${updateProgress.percent}%)...` : 'Restart to Update →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  const aboutModal = aboutOpen ? (
    <div className="cad-modal-backdrop" onClick={() => setAboutOpen(false)}>
      <div className="cad-modal" style={{ width: 460, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
        <div className="cad-modal-header" style={{ padding: '12px 16px' }}>
          <span>About CirCAD</span>
          <button
            className="cad-tbtn"
            style={{ height: 24, padding: '0 6px' }}
            onClick={() => setAboutOpen(false)}
          >
            <X size={13} />
          </button>
        </div>
        <div className="cad-modal-body" style={{ padding: 18, gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img
              src="./icon.png"
              alt="CirCAD"
              style={{ width: 44, height: 44, borderRadius: 4, border: '1px solid var(--border)', flexShrink: 0 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 'calc(16px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-bright)' }}>
                CirCAD v2.0.2
              </div>
              <div style={{ fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginTop: 2 }}>
                Schematic Capture, Multi-MCU Simulation &amp; Dual-Layer PCB Studio
              </div>
            </div>
          </div>

          <table className="cad-prop-table" style={{ marginBottom: 0 }}>
            <tbody>
              <tr>
                <td>License &amp; Access</td>
                <td style={{ color: 'var(--text-bright)', fontWeight: 600 }}>100% Free &amp; Offline (No subscriptions or accounts)</td>
              </tr>
              <tr>
                <td>Firmware Support</td>
                <td>Arduino (.ino), MicroPython (.py), C/C++ · Tinkercad pin aliases</td>
              </tr>
              <tr>
                <td>Platforms</td>
                <td>Windows (x64), macOS (Intel / Apple Silicon), Linux (x64)</td>
              </tr>
              <tr>
                <td>Developer</td>
                <td style={{ color: 'var(--text-bright)', fontWeight: 600 }}>Sagnik Datta</td>
              </tr>
            </tbody>
          </table>

          <div style={{ padding: '10px 12px', borderRadius: 'var(--ui-radius, 3px)', background: 'var(--bg-dock)', border: '1px solid var(--border-subtle)', fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text)', lineHeight: 1.55 }}>
            CirCAD is built completely free so students, hobbyists, and engineers can draw schematics, run Tinkercad-compatible firmware, inspect live voltages and faults, and export manufacturing-ready Gerbers offline on any machine.
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              className="cad-btn-secondary"
              style={{ height: 28, padding: '0 12px' }}
              onClick={() => {
                setAboutOpen(false);
                setGuideOpen(true);
              }}
            >
              Feature Guide
            </button>
            <button
              className="cad-btn-secondary"
              style={{ height: 28, padding: '0 12px' }}
              onClick={() => void window.circuitCAD?.openExternal?.('https://github.com/armoredglock')}
            >
              github.com/armoredglock
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  const guideSections: Array<{ title: string; items: Array<{ name: string; desc: string }> }> = [
    {
      title: 'Schematic & Drafting',
      items: [
        { name: 'Wiring & Node Mode', desc: 'Click any pin to route a wire, click empty grid to add corners, click a destination pin to finish, or press Esc to exit wiring mode.' },
        { name: '15° Rotation & Mirror', desc: 'Select any part and press R to rotate in 15° steps (PCB & schematic) or M to mirror horizontally.' },
        { name: 'IEEE Schematic View', desc: 'Toggle Schematic View in the top toolbar to switch between realistic board artwork and an IEEE title-block engineering sheet.' },
        { name: 'Breadboard Auto-Layout', desc: 'Place a breadboard on the canvas, then run Auto-Place Parts on Breadboard from the top bar or Ctrl+Shift+P to arrange passives on top.' },
        { name: 'Code-to-Pin Highlighting', desc: 'Place your cursor on a pin number or pinMode/digitalWrite line in the code editor to highlight that exact pin on the board.' },
      ],
    },
    {
      title: 'Simulation & Debugging',
      items: [
        { name: 'Run & Step Debugger', desc: 'Press F5 (or Simulate) to run live firmware. Use Step (Pause / Step / Continue) to execute loop() one step at a time with live GPIO state.' },
        { name: 'Bench Multimeter & Voltages', desc: 'Toggle Voltages for floating non-overlapping node callouts, or open Meter to probe V, I, and R across any two nodes.' },
        { name: 'Logic Analyzer & Protocol Decoder', desc: 'Open the Logic Analyzer in the right dock to inspect digital waveforms and decode UART, I2C, and SPI frames.' },
        { name: 'Thermal Overload & Safety', desc: 'Resistors and bulbs enforce 0.25W / voltage ratings and show blast/burn animations on overload. Run Checks to catch floating pins or shorts.' },
        { name: 'WebSerial USB Bridge', desc: 'Click USB in the toolbar to stream Serial output from a connected physical Arduino or ESP32 directly into the simulator.' },
      ],
    },
    {
      title: 'PCB, 3D View & Exports',
      items: [
        { name: 'Dual-Layer PCB & 3D View', desc: 'Open the .pcb tab to route F.Cu / B.Cu traces from ratsnest connections, then switch to 3D View to inspect components and animated current flow.' },
        { name: 'Command Palette (Ctrl+Shift+P)', desc: 'Jump to any action, view, export, or diagnostic tool from anywhere in the workspace.' },
        { name: 'Exports', desc: 'Click Export to generate multi-page Project PDFs (Schematic + PCB + Firmware), Gerber RS-274X, SPICE (.cir), or KiCad (.kicad_sch).' },
      ],
    },
  ];

  const guideModal = guideOpen ? (
    <div className="cad-modal-backdrop" onClick={() => setGuideOpen(false)}>
      <div className="cad-modal" style={{ width: 680, maxWidth: '94vw', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
        <div className="cad-modal-header" style={{ padding: '12px 16px' }}>
          <span>CirCAD User Guide &amp; Feature Reference</span>
          <button
            className="cad-tbtn"
            style={{ height: 24, padding: '0 6px' }}
            onClick={() => setGuideOpen(false)}
          >
            <X size={13} />
          </button>
        </div>
        <div className="cad-modal-body" style={{ padding: 16, gap: 14, overflowY: 'auto' }}>
          {guideSections.map((sec) => (
            <div key={sec.title} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--accent)' }}>
                {sec.title}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {sec.items.map((item) => (
                  <div
                    key={item.name}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--ui-radius, 3px)',
                      background: 'var(--bg-dock)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontSize: 'calc(12px * var(--ui-font-scale, 1))', fontWeight: 600, color: 'var(--text-bright)' }}>
                      {item.name}
                    </div>
                    <div style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginTop: 2, lineHeight: 1.45 }}>
                      {item.desc}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  ) : null;

  if (!project) {
    return (
      <>
        <StartPage
          onOpenProject={handleOpenProjectFromStart}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAbout={() => setAboutOpen(true)}
          availableUpdateVersion={availableUpdate?.latestVersion}
          updateProgress={updateProgress}
          onRestartToUpdate={requestRestartToUpdate}
        />
        {settingsModal}
        {updateModal}
        {aboutModal}
        {guideModal}
      </>
    );
  }

  const getProjectSheets = (proj: CircuitProject): DesignSheet[] => {
    if (proj.sheets && proj.sheets.length > 0) return proj.sheets;
    return [
      {
        id: 'sheet_main',
        name: 'main',
        components: proj.components,
        wires: proj.wires,
        pcb: proj.pcb,
        code: proj.code,
        firmwareFiles: getProjectFirmwareFiles(proj),
      },
    ];
  };

  const sheets = getProjectSheets(project);
  const activeSheet = sheets.find((s) => s.id === project.activeSheetId) ?? sheets[0];
  const fwFiles = getProjectFirmwareFiles(project);
  const currentFw = fwFiles.find((f) => f.id === activeFirmwareId) ?? fwFiles[0];

  const handleSwitchSheet = (sheetId: string, targetMode: 'schematic' | 'pcb' | 'code') => {
    const target = sheets.find((s) => s.id === sheetId);
    if (!target) return;
    if (target.id !== activeSheet.id) {
      updateProject(
        (p) => {
          const curSheets = getProjectSheets(p).map((sh) =>
            sh.id === activeSheet.id
              ? {
                  ...sh,
                  components: p.components,
                  wires: p.wires,
                  pcb: p.pcb,
                  code: p.code,
                  firmwareFiles: getProjectFirmwareFiles(p),
                }
              : sh
          );
          const nextSh = curSheets.find((sh) => sh.id === sheetId) ?? target;
          return {
            ...p,
            sheets: curSheets,
            activeSheetId: nextSh.id,
            components: nextSh.components,
            wires: nextSh.wires,
            pcb: nextSh.pcb,
            code: nextSh.code,
            firmwareFiles: nextSh.firmwareFiles,
          };
        },
        false
      );
      setSelectedId(null);
      setSelectedIds([]);
      sketchRuntimesRef.current.clear();
      avrInstancesRef.current.clear();
    }
    const targetFw = target.firmwareFiles?.[0];
    if (targetMode === 'code' && targetFw) {
      setActiveFirmwareId(targetFw.id);
    }
    const tabKey =
      targetMode === 'schematic'
        ? `sch:${target.id}`
        : targetMode === 'pcb'
        ? `pcb:${target.id}`
        : `fw:${targetFw?.id ?? currentFw.id}`;
    setOpenTabs((prev) => (prev.includes(tabKey) ? prev : [...prev, tabKey]));
    setViewMode(targetMode);
  };

  const handleCreateDesignSheet = () => {
    const idx = sheets.length + 1;
    const sheetName = `design_${idx}`;
    const fwId = `fw_${sheetName}_${Date.now().toString(36)}`;
    const newFw: FirmwareFile = {
      id: fwId,
      name: `${sheetName}.ino`,
      language: 'ino',
      code: getDefaultSketchForBoard('arduino_uno', 'ino'),
    };
    const newSheet: DesignSheet = {
      id: `sheet_${Date.now().toString(36)}`,
      name: sheetName,
      components: [],
      wires: [],
      pcb: {
        board: { widthMm: 95, heightMm: 80 },
        footprints: [],
        traces: [],
        vias: [],
      },
      code: newFw.code,
      firmwareFiles: [newFw],
    };
    updateProject((p) => {
      const savedCurrent = getProjectSheets(p).map((sh) =>
        sh.id === activeSheet.id
          ? {
              ...sh,
              components: p.components,
              wires: p.wires,
              pcb: p.pcb,
              code: p.code,
              firmwareFiles: getProjectFirmwareFiles(p),
            }
          : sh
      );
      return {
        ...p,
        sheets: [...savedCurrent, newSheet],
        activeSheetId: newSheet.id,
        components: newSheet.components,
        wires: newSheet.wires,
        pcb: newSheet.pcb,
        code: newSheet.code,
        firmwareFiles: newSheet.firmwareFiles,
      };
    });
    setActiveFirmwareId(fwId);
    setOpenTabs((prev) => [...prev, `sch:${newSheet.id}`]);
    setViewMode('schematic');
    setSelectedId(null);
    setSelectedIds([]);
  };

  const handleRenameSheet = (sheetId: string, rawName: string) => {
    const clean = rawName
      .trim()
      .replace(/\.(sch|pcb)$/i, '')
      .replace(/[<>:"/\\|?*]+/g, '_');
    if (!clean) {
      setRenamingItem(null);
      return;
    }
    updateProject((p) => {
      const nextSheets = getProjectSheets(p).map((sh) => {
        if (sh.id !== sheetId) return sh;
        const oldName = sh.name;
        const nextFw = sh.firmwareFiles?.map((f, idx) =>
          idx === 0 && (f.name === `${oldName}.ino` || f.name === 'sketch.ino')
            ? { ...f, name: `${clean}.ino` }
            : f
        );
        return { ...sh, name: clean, firmwareFiles: nextFw };
      });
      const curFw =
        sheetId === activeSheet.id
          ? getProjectFirmwareFiles(p).map((f, idx) =>
              idx === 0 && (f.name === `${activeSheet.name}.ino` || f.name === 'sketch.ino')
                ? { ...f, name: `${clean}.ino` }
                : f
            )
          : p.firmwareFiles;
      return { ...p, sheets: nextSheets, firmwareFiles: curFw };
    });
    setRenamingItem(null);
  };

  const handleRenameFirmware = (fwId: string, rawName: string) => {
    const clean = rawName.trim().replace(/[<>:"/\\|?*]+/g, '_');
    if (!clean) {
      setRenamingItem(null);
      return;
    }
    const lower = clean.toLowerCase();
    const lang: FirmwareLanguage = lower.endsWith('.py')
      ? 'python'
      : lower.endsWith('.c')
      ? 'c'
      : lower.endsWith('.cpp')
      ? 'cpp'
      : 'ino';
    const finalName = /\.(ino|py|c|cpp)$/i.test(clean) ? clean : `${clean}.${lang === 'python' ? 'py' : lang}`;
    updateProject((p) => ({
      ...p,
      firmwareFiles: getProjectFirmwareFiles(p).map((f) =>
        f.id === fwId ? { ...f, name: finalName, language: lang } : f
      ),
      sheets: p.sheets?.map((sh) => ({
        ...sh,
        firmwareFiles: sh.firmwareFiles?.map((f) =>
          f.id === fwId ? { ...f, name: finalName, language: lang } : f
        ),
      })),
    }));
    setRenamingItem(null);
  };

  const handleDuplicateSheet = (sheetId: string) => {
    const src = sheets.find((s) => s.id === sheetId);
    if (!src) return;
    const copyName = `${src.name}_copy`;
    const copyFwId = `fw_${copyName}_${Date.now().toString(36)}`;
    const copyFw: FirmwareFile[] = (src.firmwareFiles ?? []).map((f, idx) => ({
      ...f,
      id: idx === 0 ? copyFwId : `${f.id}_copy_${Date.now().toString(36)}`,
      name: idx === 0 ? `${copyName}.ino` : `copy_${f.name}`,
    }));
    const clone: DesignSheet = {
      ...JSON.parse(JSON.stringify(src)),
      id: `sheet_${Date.now().toString(36)}`,
      name: copyName,
      firmwareFiles: copyFw,
    };
    updateProject((p) => ({
      ...p,
      sheets: [...getProjectSheets(p), clone],
    }));
    handleSwitchSheet(clone.id, 'schematic');
  };

  const handleDuplicateFirmware = (fwId: string) => {
    const src = fwFiles.find((f) => f.id === fwId);
    if (!src) return;
    const dot = src.name.lastIndexOf('.');
    const base = dot > 0 ? src.name.slice(0, dot) : src.name;
    const ext = dot > 0 ? src.name.slice(dot) : '.ino';
    const clone: FirmwareFile = {
      ...src,
      id: `fw_${Date.now().toString(36)}`,
      name: `${base}_copy${ext}`,
    };
    updateProject((p) => ({
      ...p,
      firmwareFiles: [...getProjectFirmwareFiles(p), clone],
    }));
    openEditorTab(`fw:${clone.id}`);
  };

  const handleDeleteSheet = (sheetId: string) => {
    if (sheets.length <= 1) {
      setStatusNotice('Cannot delete the last design sheet.');
      window.setTimeout(() => setStatusNotice(null), 2200);
      return;
    }
    const remaining = sheets.filter((s) => s.id !== sheetId);
    const nextSh = remaining[0];
    updateProject((p) => ({
      ...p,
      sheets: remaining,
      activeSheetId: p.activeSheetId === sheetId ? nextSh.id : p.activeSheetId,
      components: p.activeSheetId === sheetId ? nextSh.components : p.components,
      wires: p.activeSheetId === sheetId ? nextSh.wires : p.wires,
      pcb: p.activeSheetId === sheetId ? nextSh.pcb : p.pcb,
      code: p.activeSheetId === sheetId ? nextSh.code : p.code,
      firmwareFiles: p.activeSheetId === sheetId ? nextSh.firmwareFiles : p.firmwareFiles,
    }));
    setOpenTabs((prev) => prev.filter((t) => t !== `sch:${sheetId}` && t !== `pcb:${sheetId}`));
  };

  const handleDeleteFirmware = (fwId: string) => {
    if (fwFiles.length <= 1) {
      setStatusNotice('Cannot delete the last firmware file.');
      window.setTimeout(() => setStatusNotice(null), 2200);
      return;
    }
    updateProject((p) => ({
      ...p,
      firmwareFiles: getProjectFirmwareFiles(p).filter((f) => f.id !== fwId),
    }));
    setOpenTabs((prev) => prev.filter((t) => t !== `fw:${fwId}`));
    if (activeFirmwareId === fwId) {
      const nextFw = fwFiles.find((f) => f.id !== fwId);
      if (nextFw) setActiveFirmwareId(nextFw.id);
    }
  };

  const openEditorTab = (tabId: string) => {
    if (tabId === 'schematic') {
      handleSwitchSheet(activeSheet.id, 'schematic');
      return;
    }
    if (tabId === 'pcb') {
      handleSwitchSheet(activeSheet.id, 'pcb');
      return;
    }
    if (tabId.startsWith('sch:')) {
      handleSwitchSheet(tabId.slice(4), 'schematic');
      return;
    }
    if (tabId.startsWith('pcb:')) {
      handleSwitchSheet(tabId.slice(4), 'pcb');
      return;
    }
    if (tabId.startsWith('fw:')) {
      setOpenTabs((prev) => (prev.includes(tabId) ? prev : [...prev, tabId]));
      setActiveFirmwareId(tabId.slice(3));
      setViewMode('code');
    }
  };

  const closeEditorTab = (tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t !== tabId);
      if (next.length === 0) return [`sch:${activeSheet.id}`];
      const curTab =
        viewMode === 'schematic'
          ? `sch:${activeSheet.id}`
          : viewMode === 'pcb'
          ? `pcb:${activeSheet.id}`
          : `fw:${currentFw.id}`;
      if (curTab === tabId) {
        const fallback = next[next.length - 1];
        if (fallback.startsWith('sch:')) handleSwitchSheet(fallback.slice(4), 'schematic');
        else if (fallback.startsWith('pcb:')) handleSwitchSheet(fallback.slice(4), 'pcb');
        else if (fallback.startsWith('fw:')) {
          setActiveFirmwareId(fallback.slice(3));
          setViewMode('code');
        }
      }
      return next;
    });
  };

  const handleCreateFirmwareFile = (
    lang: FirmwareLanguage,
    boardId?: string,
    targetSheetId?: string
  ) => {
    const shId = targetSheetId ?? activeSheet.id;
    const ext = lang === 'python' ? 'py' : lang === 'c' ? 'c' : lang === 'cpp' ? 'cpp' : 'ino';
    const targetComp = boardId ? project.components.find((c) => c.id === boardId) : undefined;
    const shObj = sheets.find((s) => s.id === shId) ?? activeSheet;
    const existingList = shId === activeSheet.id ? fwFiles : shObj.firmwareFiles ?? [];
    const idx = existingList.length + 1;
    const name = targetComp ? `${targetComp.refDes}_fw.${ext}` : `firmware_${idx}.${ext}`;
    const newFile: FirmwareFile = {
      id: `fw_${Date.now().toString(36)}`,
      name,
      language: lang,
      boardId: targetComp?.id,
      code: getDefaultSketchForBoard(targetComp?.kind ?? 'arduino_uno', lang),
    };
    updateProject((p) => {
      const nextSheets = getProjectSheets(p).map((sh) =>
        sh.id === shId
          ? { ...sh, firmwareFiles: [...(sh.firmwareFiles ?? []), newFile] }
          : sh
      );
      return {
        ...p,
        sheets: nextSheets,
        firmwareFiles: shId === activeSheet.id ? [...getProjectFirmwareFiles(p), newFile] : p.firmwareFiles,
      };
    });
    if (shId !== activeSheet.id) {
      handleSwitchSheet(shId, 'code');
    }
    setActiveFirmwareId(newFile.id);
    openEditorTab(`fw:${newFile.id}`);
  };

  const handleImportFirmwareFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.hex')) {
        const firstMcu = project.components.find((c) => COMPONENT_LIBRARY[c.kind].category === 'MCU');
        if (firstMcu) {
          setCustomHexMap((prev) => ({ ...prev, [firstMcu.id]: text }));
          avrInstancesRef.current.delete(firstMcu.id);
          setUseCodeSketch(false);
          setStatusNotice(`Imported HEX into ${firstMcu.refDes}`);
          window.setTimeout(() => setStatusNotice(null), 2500);
        }
        return;
      }
      const lang: FirmwareLanguage = lower.endsWith('.py')
        ? 'python'
        : lower.endsWith('.c')
        ? 'c'
        : lower.endsWith('.cpp')
        ? 'cpp'
        : 'ino';
      const newFile: FirmwareFile = {
        id: `fw_${Date.now().toString(36)}`,
        name: file.name,
        language: lang,
        code: text,
      };
      updateProject((p) => ({
        ...p,
        firmwareFiles: [...getProjectFirmwareFiles(p), newFile],
      }));
      setActiveFirmwareId(newFile.id);
      openEditorTab(`fw:${newFile.id}`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedComp = project.components.find((c) => c.id === selectedId) ?? null;
  const selectedWire = project.wires.find((w) => w.id === selectedId) ?? null;
  const searchLower = componentSearch.trim().toLowerCase();

  return (
    <div className="cad-shell">
      {/* Clean Light Menu Bar (No Logo) */}
      <nav className="cad-menubar" onClick={(e) => e.stopPropagation()}>
        <div className="cad-menu-item">
          <button
            className={`cad-menu-trigger ${openMenu === 'file' ? 'open' : ''}`}
            onClick={() => setOpenMenu(openMenu === 'file' ? null : 'file')}
          >
            File
          </button>
          {openMenu === 'file' && (
            <div className="cad-menu-dropdown">
              <button
                className="cad-menu-action"
                onClick={() => {
                  handleCloseToStartPage();
                  setOpenMenu(null);
                }}
              >
                <span>Home / New Project...</span>
              </button>
              <button
                className="cad-menu-action"
                onClick={() => {
                  handleOpenProjectDialog();
                  setOpenMenu(null);
                }}
              >
                <span>Open Project Folder...</span>
              </button>
              <div className="cad-menu-sep" />
              <button
                className="cad-menu-action"
                onClick={() => {
                  void handleSaveProject();
                  setOpenMenu(null);
                }}
              >
                <span>Save Project</span>
                <span className="cad-shortcut">Ctrl+S</span>
              </button>
              <button
                className="cad-menu-action"
                onClick={() => {
                  void handleSaveProjectAs();
                  setOpenMenu(null);
                }}
              >
                <span>Save Project As...</span>
              </button>
              <button
                className="cad-menu-action"
                onClick={() => {
                  if (projectFolder) openFolderInOS(projectFolder);
                  setOpenMenu(null);
                }}
              >
                <span>Reveal in Explorer</span>
              </button>
              <div className="cad-menu-sep" />
              <button
                className="cad-menu-action"
                onClick={() => {
                  handleExportGerbers();
                  setOpenMenu(null);
                }}
              >
                <span>Export Gerber & Drill...</span>
              </button>
              <button
                className="cad-menu-action"
                onClick={() => {
                  handleExportBom();
                  setOpenMenu(null);
                }}
              >
                <span>Export BOM (CSV)...</span>
              </button>
              <button
                className="cad-menu-action"
                onClick={() => {
                  handleExportPng();
                  setOpenMenu(null);
                }}
              >
                <span>Export Canvas Image (PNG)...</span>
              </button>
              <div className="cad-menu-sep" />
              <button
                className="cad-menu-action"
                onClick={() => {
                  setSettingsOpen(true);
                  setOpenMenu(null);
                }}
              >
                <span>Settings...</span>
              </button>
            </div>
          )}
        </div>

        <div className="cad-menu-item">
          <button
            className={`cad-menu-trigger ${openMenu === 'edit' ? 'open' : ''}`}
            onClick={() => setOpenMenu(openMenu === 'edit' ? null : 'edit')}
          >
            Edit
          </button>
          {openMenu === 'edit' && (
            <div className="cad-menu-dropdown">
              <button
                className="cad-menu-action"
                disabled={undoStack.length === 0}
                onClick={() => {
                  handleUndo();
                  setOpenMenu(null);
                }}
              >
                <span>Undo</span>
                <span className="cad-shortcut">Ctrl+Z</span>
              </button>
              <button
                className="cad-menu-action"
                disabled={redoStack.length === 0}
                onClick={() => {
                  handleRedo();
                  setOpenMenu(null);
                }}
              >
                <span>Redo</span>
                <span className="cad-shortcut">Ctrl+Y</span>
              </button>
              <div className="cad-menu-sep" />
              <button
                className="cad-menu-action"
                disabled={!project || project.components.length === 0}
                onClick={() => {
                  if (project) {
                    const allIds = project.components.map((c) => c.id);
                    setSelectedIds(allIds);
                    setSelectedId(allIds[0] ?? null);
                  }
                  setOpenMenu(null);
                }}
              >
                <span>Select All Components</span>
                <span className="cad-shortcut">{project?.components.length ?? 0}</span>
              </button>
              <button
                className="cad-menu-action"
                disabled={selectedIds.length < 2}
                onClick={() => {
                  if (selectedIds.length >= 2) {
                    const idSet = new Set(selectedIds);
                    updateComponents((comps) => {
                      const sel = comps.filter((c) => idSet.has(c.id));
                      const minX = Math.min(...sel.map((c) => c.x));
                      return comps.map((c) => (idSet.has(c.id) ? { ...c, x: minX } : c));
                    });
                  }
                  setOpenMenu(null);
                }}
              >
                <span>Align Selected Left</span>
              </button>
              <button
                className="cad-menu-action"
                disabled={selectedIds.length < 2}
                onClick={() => {
                  if (selectedIds.length >= 2) {
                    const idSet = new Set(selectedIds);
                    updateComponents((comps) => {
                      const sel = comps.filter((c) => idSet.has(c.id));
                      const minY = Math.min(...sel.map((c) => c.y));
                      return comps.map((c) => (idSet.has(c.id) ? { ...c, y: minY } : c));
                    });
                  }
                  setOpenMenu(null);
                }}
              >
                <span>Align Selected Top</span>
              </button>
              <button
                className="cad-menu-action"
                disabled={!project || project.wires.length === 0}
                onClick={() => {
                  handleAutoColorizeWires();
                  setOpenMenu(null);
                }}
              >
                <span>Auto-Colorize Wires by Net</span>
              </button>
              <button
                className="cad-menu-action"
                disabled={!project || project.components.length === 0}
                onClick={() => {
                  handleAutoLayoutBreadboard();
                  setOpenMenu(null);
                }}
              >
                <span>Auto-Place Parts on Breadboard</span>
              </button>
              <div className="cad-menu-sep" />
              <button
                className="cad-menu-action"
                onClick={() => {
                  updateProject((p) => ({
                    ...p,
                    components: [],
                    wires: [],
                    pcb: { ...p.pcb, footprints: [], traces: [] },
                  }));
                  setSelectedId(null);
                  setSelectedIds([]);
                  setOpenMenu(null);
                }}
              >
                <span>Clear Workspace</span>
              </button>
            </div>
          )}
        </div>

        <div className="cad-menu-item">
          <button
            className={`cad-menu-trigger ${openMenu === 'sim' ? 'open' : ''}`}
            onClick={() => setOpenMenu(openMenu === 'sim' ? null : 'sim')}
          >
            Simulate
          </button>
          {openMenu === 'sim' && (
            <div className="cad-menu-dropdown">
              <button
                className="cad-menu-action"
                onClick={() => {
                  toggleSimulation();
                  setOpenMenu(null);
                }}
              >
                <span>{sim.running ? 'Pause Simulation' : 'Start Simulation'}</span>
                <span className="cad-shortcut">F5</span>
              </button>
              <button
                className="cad-menu-action"
                onClick={() => {
                  handleCompileAndRunCode();
                  setOpenMenu(null);
                }}
              >
                <span>Compile & Run Sketch</span>
              </button>
              <button
                className="cad-menu-action"
                onClick={() => {
                  resetSimulation();
                  setOpenMenu(null);
                }}
              >
                <span>Reset</span>
              </button>
            </div>
          )}
        </div>

        <div className="cad-menu-item">
          <button
            className="cad-menu-trigger"
            onClick={() => {
              setOpenMenu(null);
              setSettingsOpen(true);
            }}
          >
            Settings
          </button>
        </div>

        <div className="cad-menu-item">
          <button
            className="cad-menu-trigger"
            onClick={() => {
              setOpenMenu(null);
              setGuideOpen(true);
            }}
          >
            Guide
          </button>
        </div>

        <div className="cad-menu-item">
          <button
            className="cad-menu-trigger"
            onClick={() => {
              setOpenMenu(null);
              setAboutOpen(true);
            }}
          >
            About
          </button>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, paddingRight: 8 }}>
          {availableUpdate && (
            <button
              onClick={requestRestartToUpdate}
              disabled={Boolean(updateProgress)}
              title={`Update to CirCAD v${availableUpdate.latestVersion}`}
              style={{
                background: '#3b82f6',
                color: '#ffffff',
                border: 'none',
                borderRadius: 'var(--ui-radius, 3px)',
                padding: '3px 10px',
                fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
                fontWeight: 600,
                cursor: updateProgress ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                lineHeight: 1.3,
              }}
            >
              {updateProgress ? `Updating ${updateProgress.percent}%...` : 'Restart to Update →'}
            </button>
          )}
          <span style={{ color: 'var(--text-dim)', fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
            {project.name}
            {dirty ? ' *' : ''} · {boardLabel}
          </span>
        </div>
      </nav>

      {/* Top Toolbar */}
      <div className="cad-toolbar">
        {/* Fixed Left Controls (Home, Save, Undo, Redo) */}
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            paddingRight: 6,
            borderRight: '1px solid var(--border)',
          }}
        >
          <button className="cad-tbtn" style={{ padding: '0 7px' }} onClick={handleCloseToStartPage} title="Home">
            <Folder size={13} /> Home
          </button>
          <button className="cad-tbtn" style={{ padding: '0 7px' }} onClick={handleSaveProject} title="Save (Ctrl+S)">
            <Save size={13} /> Save
          </button>
          <button
            className="cad-tbtn"
            style={{ padding: '0 6px' }}
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={13} />
          </button>
          <button
            className="cad-tbtn"
            style={{ padding: '0 6px' }}
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="Redo (Ctrl+Y)"
          >
            <Redo2 size={13} />
          </button>
        </div>

        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            overflowX: 'auto',
            overflowY: 'hidden',
          }}
        >
        <button
          className="cad-tbtn"
          style={{ padding: '0 7px' }}
          onClick={() => {
            setPdfTitle(project.name);
            setExportModalOpen(true);
          }}
          title="Export Project (PDF, Gerber, SPICE, KiCad)"
        >
          <Download size={13} /> Export
        </button>
        <div className="cad-sep" />
        <div className="relative">
          <button
            className={`cad-tbtn taskbar-parts-btn ${taskbarPartsOpen ? 'active' : ''}`}
            onClick={() => {
              const next = !taskbarPartsOpen;
              setTaskbarPartsOpen(next);
              if (next) window.setTimeout(() => searchInputRef.current?.focus(), 30);
            }}
            title="Add Components & Breadboards with Placement Assistant"
          >
            <Plus size={13} /> Parts
          </button>
          {taskbarPartsOpen && (
            <div
              className="taskbar-parts-popover"
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                marginTop: 4,
                width: 460,
                maxHeight: 460,
                background: 'var(--bg-header)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                boxShadow: '0 14px 36px rgba(0,0,0,0.22)',
                zIndex: 60,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <div style={{ padding: 8, borderBottom: '1px solid var(--border)', display: 'flex', gap: 6 }}>
                <input
                  ref={searchInputRef}
                  type="text"
                  className="cad-input"
                  style={{ flex: 1 }}
                  placeholder="Search parts, boards, breadboards..."
                  value={componentSearch}
                  onChange={(e) => setComponentSearch(e.target.value)}
                />
              </div>
              <div
                style={{
                  padding: '6px 10px',
                  background: 'var(--bg-dock)',
                  borderBottom: '1px solid var(--border)',
                  fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
                  color: 'var(--text-dim)',
                }}
              >
                <strong style={{ color: 'var(--accent)' }}>Placement Guide: </strong>
                {hoveredPartKind
                  ? getPlacementHint(hoveredPartKind)
                  : placingKind
                  ? getPlacementHint(placingKind)
                  : 'Hover or click any part to see where and how to wire it.'}
              </div>
              <div className="fab-cats">
                {['All', ...COMPONENT_GROUPS.map((g) => g.label)].map((cat) => (
                  <button
                    key={cat}
                    className={`fab-cat-pill ${drawerCategory === cat ? 'active' : ''}`}
                    onClick={() => setDrawerCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div style={{ overflowY: 'auto', padding: 8, flex: 1 }}>
                {COMPONENT_GROUPS.filter(
                  (grp) => drawerCategory === 'All' || grp.label === drawerCategory
                ).map((grp) => {
                  const filtered = grp.items.filter((k) => {
                    if (!searchLower) return true;
                    const def = COMPONENT_LIBRARY[k];
                    const hay = `${def.name} ${def.prefix} ${grp.label} ${COMPONENT_ALIASES[k] ?? ''}`.toLowerCase();
                    return hay.includes(searchLower);
                  });
                  if (filtered.length === 0) return null;
                  return (
                    <div key={grp.label} style={{ marginBottom: 8 }}>
                      <div className="cad-group-label">{grp.label}</div>
                      <div className="fab-chip-grid">
                        {filtered.map((kind) => {
                          const def = COMPONENT_LIBRARY[kind];
                          return (
                            <button
                              key={kind}
                              className="fab-chip"
                              style={{ height: 'auto', minHeight: 36, padding: '5px 8px', gap: 8 }}
                              onMouseEnter={() => setHoveredPartKind(kind)}
                              onClick={() => {
                                setViewMode('schematic');
                                setSchTool('place');
                                setPlacingKind(kind);
                                setTaskbarPartsOpen(false);
                                setStatusNotice(getPlacementHint(kind));
                                window.setTimeout(() => setStatusNotice(null), 5000);
                              }}
                            >
                              <ComponentPreview kind={kind} width={38} height={26} />
                              <span style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {def.name}
                              </span>
                              <span style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginLeft: 4 }}>
                                {def.prefix}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <ThemedSelect
          style={{
            height: 26,
            minWidth: 126,
            maxWidth: 148,
            background: 'var(--bg-toolbar)',
          }}
          value=""
          placeholder="+ Board..."
          title="Quick Add Board"
          searchable
          onChange={(val) => {
            const k = val as ComponentKind;
            if (k && project) {
              const maxRight = project.components.reduce((acc, c) => {
                const def = COMPONENT_LIBRARY[c.kind];
                return Math.max(acc, c.x + def.width);
              }, 2);
              handlePlaceComponent(k, maxRight + 4, 4, 0);
            }
          }}
          options={COMPONENT_GROUPS[0].items.map((k) => ({
            value: k,
            label: COMPONENT_LIBRARY[k].name,
          }))}
        />

        {(viewMode === 'schematic' || viewMode === 'pcb') && (
          <>
            <div className="cad-sep" />
            <button
              className="cad-tbtn"
              onClick={() => setZoomAction((z) => ({ type: 'reset', seq: (z?.seq ?? 0) + 1 }))}
              title="Fit View to Canvas"
            >
              <Maximize2 size={13} /> Fit
            </button>
          </>
        )}

        {viewMode === 'schematic' && (
          <button
            className={`cad-tbtn ${schematicStyle === 'ieee' ? 'active' : ''}`}
            style={{ padding: '0 7px' }}
            onClick={() => setSchematicStyle((s) => (s === 'realistic' ? 'ieee' : 'realistic'))}
            title="Toggle Tinkercad-style IEEE Engineering Schematic Sheet"
          >
            <FileCode2 size={13} /> {schematicStyle === 'ieee' ? 'IEEE' : 'Sheet'}
          </button>
        )}

        {viewMode === 'pcb' && (
          <>
            <div className="cad-sep" />
            <ThemedSelect
              style={{ height: 26, minWidth: 120 }}
              value={activeLayer}
              onChange={(val) => setActiveLayer(val as PcbLayer)}
              options={[
                { value: 'F.Cu', label: 'F.Cu (Top)' },
                { value: 'B.Cu', label: 'B.Cu (Bottom)' },
              ]}
            />
            <ThemedSelect
              style={{ height: 26, minWidth: 96 }}
              value={String(traceWidthMm)}
              onChange={(val) => setTraceWidthMm(Number(val))}
              options={[
                { value: '0.25', label: '0.25 mm' },
                { value: '0.4', label: '0.40 mm' },
                { value: '0.8', label: '0.80 mm' },
              ]}
            />
            <button
              className="cad-tbtn"
              disabled={ratsnest.length === 0}
              onClick={handleAutoRoutePcb}
              title="Auto-Route all unrouted ratsnest connections"
            >
              <Wand2 size={13} /> Auto-Route ({ratsnest.length})
            </button>
            <button
              className="cad-tbtn"
              onClick={() => {
                updateProject((p) => {
                  const nextFootprints = syncFootprintsFromSchematic(p.components, [], p.pcb.board);
                  return {
                    ...p,
                    pcb: {
                      ...p.pcb,
                      board: fitBoardToFootprints(p.pcb.board, nextFootprints),
                      footprints: nextFootprints,
                    },
                  };
                });
                setStatusNotice('Synced PCB layout from schematic');
                window.setTimeout(() => setStatusNotice(null), 2000);
              }}
              title="Re-arrange PCB footprints to match your Schematic layout without overlaps"
            >
              <Layers size={13} /> Sync Layout
            </button>
            <button
              className={`cad-tbtn ${pcb3D ? 'active' : ''}`}
              onClick={() => setPcb3D((v) => !v)}
              title="Toggle Interactive 3D Isometric PCB Board Preview"
            >
              <Package size={13} /> 3D View
            </button>
          </>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <button
            className="cad-tbtn"
            style={{ padding: '0 7px' }}
            onClick={() => setGridStyle((s) => (s === 'checks' ? 'dots' : 'checks'))}
            title="Switch Drawspace Grid (Checks / Dotted Matrix)"
          >
            <Grid size={13} /> {gridStyle === 'checks' ? 'Checks' : 'Dots'}
          </button>
          <button
            className={`cad-tbtn ${showNodeVoltages ? 'active' : ''}`}
            style={{ padding: '0 7px' }}
            onClick={() => setShowNodeVoltages((v) => !v)}
            title="Show live node voltages on schematic pins"
          >
            <Activity size={13} /> Volt
          </button>
          <button
            className={`cad-tbtn ${showHeatmap ? 'active' : ''}`}
            style={{ padding: '0 7px' }}
            onClick={() => setShowHeatmap((v) => !v)}
            title="Live Current & Power Heatmap on active components"
          >
            <Flame size={13} /> Heat
          </button>
          <button
            className="cad-tbtn"
            style={{ padding: '0 7px' }}
            onClick={() => setCalcOpen(true)}
            title="Engineering Calculators (Ohm's Law, LED Resistor, Voltage Divider, RC)"
          >
            <Calculator size={13} /> Calc
          </button>
          <button
            className={`cad-tbtn ${meterOpen ? 'active' : ''}`}
            style={{ padding: '0 7px' }}
            onClick={() => setMeterOpen(true)}
            title="Bench Multimeter (Voltage, Current, Continuity)"
          >
            <Gauge size={13} /> Meter
          </button>
        </div>
        </div>

        {/* Fixed Simulation Controls (always visible, never scrolled out) */}
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            paddingLeft: 8,
            borderLeft: '1px solid var(--border)',
          }}
        >
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
              color: 'var(--text-dim)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <input
              type="checkbox"
              checked={useCodeSketch}
              onChange={(e) => setUseCodeSketch(e.target.checked)}
            />
            Use Code Sketch
          </label>
          <button
            className={`cad-tbtn ${sim.running ? 'stop' : 'run'}`}
            onClick={toggleSimulation}
            title={sim.running ? 'Stop Simulation (F5)' : 'Start Simulation (F5)'}
          >
            {sim.running ? <Pause size={13} /> : <Play size={13} />}
            {sim.running ? 'Stop' : 'Simulate'}
          </button>
          {!sim.running && (
            <button
              className="cad-tbtn"
              onClick={handleStepSimulation}
              title="Step One Firmware Instruction"
            >
              Step
            </button>
          )}
          <button
            className="cad-tbtn"
            style={{ padding: '0 7px' }}
            onClick={() => void handleConnectUsbBoard()}
            title="Connect Physical USB Board (WebSerial)"
          >
            <Usb size={13} /> USB
          </button>
          <button className="cad-tbtn" onClick={resetSimulation} title="Reset Simulation">
            <RotateCw size={13} />
          </button>
        </div>
      </div>

      {/* Lightweight Workspace */}
      <div className="cad-workspace">
        {/* Adobe Left Tool Strip */}
        <aside className="adobe-tool-rail">
          <button
            className={`adobe-tool-icon ${explorerOpen ? 'active' : ''}`}
            title="Toggle Project Explorer (VS Code Sidebar)"
            onClick={() => setExplorerOpen((o) => !o)}
          >
            <Files size={14} />
          </button>
          <div className="adobe-tool-sep" />
          <button
            className={`adobe-tool-icon ${
              (viewMode === 'schematic' && schTool === 'select') ||
              (viewMode === 'pcb' && pcbTool === 'select')
                ? 'active'
                : ''
            }`}
            title="Select / Move (V)"
            onClick={() => {
              setSchTool('select');
              setPcbTool('select');
              setPlacingKind(null);
            }}
          >
            <MousePointer size={14} />
          </button>
          {viewMode === 'schematic' && (
            <button
              className={`adobe-tool-icon ${schTool === 'lasso' ? 'active' : ''}`}
              title="Lasso Select (L) — Drag to select multiple parts/wires"
              onClick={() => {
                setSchTool('lasso');
                setPlacingKind(null);
              }}
            >
              <Lasso size={14} />
            </button>
          )}
          <button
            className={`adobe-tool-icon ${
              (viewMode === 'schematic' && schTool === 'wire') ||
              (viewMode === 'pcb' && pcbTool === 'route')
                ? 'active'
                : ''
            }`}
            title="Node-to-Node Wire / Route Trace (W)"
            onClick={() => {
              if (viewMode === 'pcb') setPcbTool('route');
              else {
                setViewMode('schematic');
                setSchTool('wire');
                setPlacingKind(null);
              }
            }}
          >
            <Waypoints size={14} />
          </button>
          {viewMode === 'schematic' && (
            <>
              <button
                className={`adobe-tool-icon ${schTool === 'probe' ? 'active' : ''}`}
                title="Signal Probe (P)"
                onClick={() => {
                  setSchTool('probe');
                  setPlacingKind(null);
                }}
              >
                <Activity size={14} />
              </button>
              <button
                className={`adobe-tool-icon ${schTool === 'measure' ? 'active' : ''}`}
                title="Measure Distance / Grid Ruler"
                onClick={() => {
                  setSchTool('measure');
                  setPlacingKind(null);
                }}
              >
                <Ruler size={14} />
              </button>
              <button
                className={`adobe-tool-icon ${schTool === 'place' && placingKind === 'vcc' ? 'active' : ''}`}
                title="Place VCC Power (+5V)"
                onClick={() => {
                  setSchTool('place');
                  setPlacingKind('vcc');
                }}
              >
                <Zap size={14} />
              </button>
              <button
                className={`adobe-tool-icon ${schTool === 'place' && placingKind === 'gnd' ? 'active' : ''}`}
                title="Place GND Ground"
                onClick={() => {
                  setSchTool('place');
                  setPlacingKind('gnd');
                }}
              >
                <ArrowDownToLine size={14} />
              </button>
            </>
          )}
          <div className="adobe-tool-sep" />
          {(selectedId || selectedIds.length > 0 || schTool === 'place') && (
            <>
              <button className="adobe-tool-icon" title="Duplicate (Ctrl+D)" onClick={duplicateSelected}>
                <CopyPlus size={14} />
              </button>
              <button className="adobe-tool-icon" title="Rotate CW 15° (R)" onClick={rotateSelected}>
                <RotateCw size={14} />
              </button>
              {viewMode === 'schematic' && (
                <button
                  className="adobe-tool-icon"
                  title="Mirror / Flip Component (M)"
                  onClick={mirrorSelected}
                >
                  <FlipHorizontal2 size={14} />
                </button>
              )}
              <button
                className="adobe-tool-icon"
                title="Rotate CCW 15°"
                onClick={() => {
                  if (schTool === 'place') {
                    setPlacingRotation((r) => (r + 345) % 360);
                  } else if (selectedId && viewMode === 'schematic') {
                    updateComponents((comps) =>
                      comps.map((c) =>
                        c.id === selectedId
                          ? { ...c, rotation: (c.rotation + 345) % 360 }
                          : c
                      )
                    );
                  }
                }}
              >
                <RotateCcw size={14} />
              </button>
            </>
          )}
          <button
            className="adobe-tool-icon"
            title="Snap All Components to Grid"
            onClick={() => {
              updateComponents((comps) =>
                comps.map((c) => ({ ...c, x: Math.round(c.x), y: Math.round(c.y) }))
              );
              setStatusNotice('Snapped all components to grid');
              window.setTimeout(() => setStatusNotice(null), 1800);
            }}
          >
            <Magnet size={14} />
          </button>
          <button className="adobe-tool-icon" title="Delete Selected (Del)" onClick={deleteSelected}>
            <Trash2 size={14} />
          </button>
          <div className="adobe-tool-sep" />
          <button
            className="adobe-tool-icon"
            title="Zoom In"
            onClick={() => setZoomAction((z) => ({ type: 'in', seq: (z?.seq ?? 0) + 1 }))}
          >
            <ZoomIn size={14} />
          </button>
          <button
            className="adobe-tool-icon"
            title="Zoom Out"
            onClick={() => setZoomAction((z) => ({ type: 'out', seq: (z?.seq ?? 0) + 1 }))}
          >
            <ZoomOut size={14} />
          </button>
          <button
            className="adobe-tool-icon"
            title="Reset View"
            onClick={() => setZoomAction((z) => ({ type: 'reset', seq: (z?.seq ?? 0) + 1 }))}
          >
            <Maximize2 size={14} />
          </button>
          <button
            className={`adobe-tool-icon ${showGrid ? 'active' : ''}`}
            title="Toggle Grid Visibility"
            onClick={() => {
              const next = !showGrid;
              setShowGrid(next);
              localStorage.setItem('cf_showGrid', String(next));
            }}
          >
            <Grid size={14} />
          </button>
          <button
            className="adobe-tool-icon"
            title="Export Canvas Snapshot (PNG)"
            onClick={handleExportPng}
          >
            <Camera size={14} />
          </button>
          <div style={{ flex: 1 }} />
          <button
            className="adobe-tool-icon"
            title="Settings"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={14} />
          </button>
        </aside>

        {/* Collapsible VS Code-Style Project Explorer */}
        {explorerOpen && (
          <>
            <aside
              style={{
                width: explorerWidth,
                background: 'var(--bg-header)',
                borderRight: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                flexShrink: 0,
              }}
            >
            <div className="cad-dock-header" style={{ justifyContent: 'space-between' }}>
              <span>Project Explorer</span>
              <div style={{ display: 'flex', gap: 2 }}>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 6px' }}
                  title="New Design (.sch + auto .pcb + .ino)"
                  onClick={handleCreateDesignSheet}
                >
                  <FilePlus2 size={12} />
                </button>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 6px' }}
                  title="Import .ino, .py, .c, or .hex"
                  onClick={() => fwImportRef.current?.click()}
                >
                  <Upload size={12} />
                </button>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 6px' }}
                  title="Collapse All Folders"
                  onClick={() => {
                    const next: Record<string, boolean> = { designs: true, firmware: true };
                    sheets.forEach((s) => (next[s.id] = true));
                    setCollapsedExplorerFolders(next);
                  }}
                >
                  <ChevronRight size={12} />
                </button>
                <input
                  ref={fwImportRef}
                  type="file"
                  accept=".ino,.py,.c,.cpp,.hex"
                  style={{ display: 'none' }}
                  onChange={handleImportFirmwareFile}
                />
              </div>
            </div>
            <div style={{ padding: '6px 6px 2px' }}>
              <input
                type="text"
                className="cad-input"
                style={{ width: '100%', height: 24, fontSize: 'calc(11.5px * var(--ui-font-scale, 1))' }}
                placeholder="Filter files..."
                value={explorerFilter}
                onChange={(e) => setExplorerFilter(e.target.value)}
              />
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '4px', fontSize: 'calc(12.5px * var(--ui-font-scale, 1))' }}>
              <div
                style={{
                  padding: '4px 6px',
                  fontWeight: 600,
                  fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                  color: 'var(--text-dim)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <button
                  style={{ background: 'none', border: 'none', color: 'inherit', fontWeight: 600, fontSize: 'calc(11px * var(--ui-font-scale, 1))', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, padding: 0 }}
                  onClick={() => setCollapsedExplorerFolders((f) => ({ ...f, designs: !f.designs }))}
                >
                  {collapsedExplorerFolders.designs ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                  DESIGNS ({sheets.length})
                </button>
                <button
                  className="cad-tbtn"
                  style={{ height: 20, padding: '0 6px', fontSize: 'calc(10.5px * var(--ui-font-scale, 1))' }}
                  onClick={handleCreateDesignSheet}
                >
                  + Design
                </button>
              </div>
              {!collapsedExplorerFolders.designs &&
                sheets
                  .filter((sh) => !explorerFilter.trim() || sh.name.toLowerCase().includes(explorerFilter.trim().toLowerCase()))
                  .map((sh) => {
                    const isShActive = sh.id === activeSheet.id;
                    const shFwList = isShActive ? fwFiles : sh.firmwareFiles ?? [];
                    const isShCollapsed = !!collapsedExplorerFolders[sh.id];
                    const isRenamingSh = renamingItem?.type === 'sheet' && renamingItem.id === sh.id;
                    return (
                      <div key={sh.id} style={{ marginBottom: 6, paddingLeft: 2 }}>
                        <div
                          className="cad-tree-sheet-head"
                          style={{
                            padding: '2px 6px',
                            fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
                            fontWeight: 600,
                            color: isShActive ? 'var(--text-bright)' : 'var(--text-dim)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 4,
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setExplorerMenu({ x: e.clientX, y: e.clientY, type: 'sheet', id: sh.id, mode: 'schematic' });
                          }}
                        >
                          {isRenamingSh ? (
                            <input
                              autoFocus
                              className="cad-input"
                              style={{ height: 20, fontSize: 'calc(11px * var(--ui-font-scale, 1))', flex: 1 }}
                              value={renamingItem.value}
                              onChange={(e) => setRenamingItem({ ...renamingItem, value: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleRenameSheet(sh.id, renamingItem.value);
                                else if (e.key === 'Escape') setRenamingItem(null);
                              }}
                              onBlur={() => handleRenameSheet(sh.id, renamingItem.value)}
                            />
                          ) : (
                            <button
                              style={{ background: 'none', border: 'none', color: 'inherit', fontWeight: 600, fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, padding: 0, flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                              onClick={() => setCollapsedExplorerFolders((f) => ({ ...f, [sh.id]: !f[sh.id] }))}
                              onDoubleClick={() => setRenamingItem({ type: 'sheet', id: sh.id, value: sh.name })}
                            >
                              {isShCollapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
                              {sh.name}
                            </button>
                          )}
                          {!isRenamingSh && (
                            <div className="cad-tree-actions" style={{ flexShrink: 0 }}>
                              <button
                                title="Rename Design & Files"
                                style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 2 }}
                                onClick={() => setRenamingItem({ type: 'sheet', id: sh.id, value: sh.name })}
                              >
                                <Pencil size={11} />
                              </button>
                              {sheets.length > 1 && (
                                <button
                                  title="Delete Design"
                                  style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 2 }}
                                  onClick={() => handleDeleteSheet(sh.id)}
                                >
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        {!isShCollapsed && (
                          <div
                            style={{
                              marginLeft: 10,
                              paddingLeft: 8,
                              borderLeft: '1px solid var(--border-subtle)',
                            }}
                          >
                            <button
                              className={`cad-tree-row ${isShActive && viewMode === 'schematic' ? 'active' : ''}`}
                              style={{ justifyContent: 'flex-start', marginBottom: 1 }}
                              onClick={() => handleSwitchSheet(sh.id, 'schematic')}
                              onDoubleClick={() => setRenamingItem({ type: 'sheet', id: sh.id, value: sh.name })}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setExplorerMenu({ x: e.clientX, y: e.clientY, type: 'sheet', id: sh.id, mode: 'schematic' });
                              }}
                            >
                              <Cpu size={13} style={{ flexShrink: 0, color: '#38bdf8' }} /> {sh.name}.sch
                            </button>
                            <button
                              className={`cad-tree-row ${isShActive && viewMode === 'pcb' ? 'active' : ''}`}
                              style={{ justifyContent: 'flex-start', marginBottom: 1 }}
                              onClick={() => handleSwitchSheet(sh.id, 'pcb')}
                              onDoubleClick={() => setRenamingItem({ type: 'sheet', id: sh.id, value: sh.name })}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setExplorerMenu({ x: e.clientX, y: e.clientY, type: 'sheet', id: sh.id, mode: 'pcb' });
                              }}
                            >
                              <Layers size={13} style={{ flexShrink: 0, color: '#22c55e' }} /> {sh.name}.pcb
                            </button>
                            {shFwList
                              .filter((f) => !explorerFilter.trim() || f.name.toLowerCase().includes(explorerFilter.trim().toLowerCase()))
                              .map((f) => {
                                const isActive = isShActive && viewMode === 'code' && currentFw.id === f.id;
                                const boardRef = f.boardId
                                  ? project.components.find((c) => c.id === f.boardId)?.refDes
                                  : undefined;
                                const isRenamingFw = renamingItem?.type === 'fw' && renamingItem.id === f.id;
                                return (
                                  <div
                                    key={f.id}
                                    className="cad-tree-group"
                                    onContextMenu={(e) => {
                                      e.preventDefault();
                                      setExplorerMenu({ x: e.clientX, y: e.clientY, type: 'fw', id: f.id });
                                    }}
                                  >
                                    {isRenamingFw ? (
                                      <input
                                        autoFocus
                                        className="cad-input"
                                        style={{ height: 22, fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', flex: 1 }}
                                        value={renamingItem.value}
                                        onChange={(e) => setRenamingItem({ ...renamingItem, value: e.target.value })}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') handleRenameFirmware(f.id, renamingItem.value);
                                          else if (e.key === 'Escape') setRenamingItem(null);
                                        }}
                                        onBlur={() => handleRenameFirmware(f.id, renamingItem.value)}
                                      />
                                    ) : (
                                      <>
                                        <button
                                          className={`cad-tree-row ${isActive ? 'active' : ''}`}
                                          style={{ flex: 1, minWidth: 0 }}
                                          onClick={() => {
                                            if (!isShActive) handleSwitchSheet(sh.id, 'code');
                                            setActiveFirmwareId(f.id);
                                            openEditorTab(`fw:${f.id}`);
                                          }}
                                          onDoubleClick={() => setRenamingItem({ type: 'fw', id: f.id, value: f.name })}
                                        >
                                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            <Code2 size={13} style={{ flexShrink: 0, color: '#f59e0b' }} /> {f.name}
                                          </span>
                                          {boardRef && (
                                            <span style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--accent)', fontFamily: 'var(--mono)', flexShrink: 0 }}>
                                              {boardRef}
                                            </span>
                                          )}
                                        </button>
                                        <div className="cad-tree-actions">
                                          <button
                                            title="Rename Code File"
                                            style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 2 }}
                                            onClick={() => setRenamingItem({ type: 'fw', id: f.id, value: f.name })}
                                          >
                                            <Pencil size={11} />
                                          </button>
                                          {shFwList.length > 1 && (
                                            <button
                                              title="Delete Code File"
                                              style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: 2 }}
                                              onClick={() => handleDeleteFirmware(f.id)}
                                            >
                                              <Trash2 size={11} />
                                            </button>
                                          )}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    );
                  })}
            </div>
            </aside>
            <div className="cad-resize-v" onMouseDown={startResizeExplorer} title="Drag to resize explorer" />
          </>
        )}

        {/* Center Document Area */}
        <main className="cad-center">
          {/* VS Code-Style Open File Tabs Bar */}
          <div className="cad-tabs" style={{ overflowX: 'auto' }}>
            {openTabs.map((tabId) => {
              const isLegacySch = tabId === 'schematic';
              const isLegacyPcb = tabId === 'pcb';
              const schSheet = tabId.startsWith('sch:') ? sheets.find((s) => s.id === tabId.slice(4)) : null;
              const pcbSheet = tabId.startsWith('pcb:') ? sheets.find((s) => s.id === tabId.slice(4)) : null;
              const fw = tabId.startsWith('fw:') ? fwFiles.find((f) => f.id === tabId.slice(3)) : null;
              if ((tabId.startsWith('fw:') && !fw) || (tabId.startsWith('sch:') && !schSheet) || (tabId.startsWith('pcb:') && !pcbSheet)) return null;
              const isSch = isLegacySch || !!schSheet;
              const isPcb = isLegacyPcb || !!pcbSheet;
              const isActive =
                (isLegacySch && viewMode === 'schematic') ||
                (isLegacyPcb && viewMode === 'pcb') ||
                (schSheet && viewMode === 'schematic' && activeSheet.id === schSheet.id) ||
                (pcbSheet && viewMode === 'pcb' && activeSheet.id === pcbSheet.id) ||
                (fw && viewMode === 'code' && currentFw.id === fw.id);
              const label = isLegacySch
                ? `${activeSheet.name}.sch`
                : isLegacyPcb
                ? `${activeSheet.name}.pcb`
                : schSheet
                ? `${schSheet.name}.sch`
                : pcbSheet
                ? `${pcbSheet.name}.pcb`
                : fw!.name;
              return (
                <button
                  key={tabId}
                  className={`cad-tab ${isActive ? 'active' : ''}`}
                  onClick={() => openEditorTab(tabId)}
                >
                  {isSch ? <Cpu size={13} /> : isPcb ? <Layers size={13} /> : <Code2 size={13} />}
                  <span>{label}</span>
                  {openTabs.length > 1 && (
                    <span
                      title="Close tab"
                      onClick={(e) => closeEditorTab(tabId, e)}
                      style={{ marginLeft: 6, opacity: 0.65, display: 'inline-flex', alignItems: 'center' }}
                    >
                      <X size={11} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="cad-canvas-area">
            {(viewMode === 'schematic' || viewMode === 'pcb') && (selectedComp || selectedIds.length > 0) && (() => {
              let barLeft: number | string = '50%';
              let barTop = 28;
              if (viewMode === 'schematic' && selectedComp) {
                const def = COMPONENT_LIBRARY[selectedComp.kind];
                const sz = getRotatedSize(def.width, def.height, selectedComp.rotation);
                const cxPx = schViewport.panX + (selectedComp.x + sz.width / 2) * 24 * schViewport.zoom;
                const topPx = schViewport.panY + selectedComp.y * 24 * schViewport.zoom;
                barLeft = Math.min(Math.max(180, cxPx), Math.max(180, schViewport.canvasW - 180));
                barTop = Math.min(Math.max(28, topPx - 40), Math.max(28, schViewport.canvasH - 44));
              } else if (viewMode === 'pcb' && selectedId) {
                const fp = project.pcb.footprints.find((f) => f.componentId === selectedId);
                if (fp) {
                  const def = COMPONENT_LIBRARY[fp.kind];
                  const sz = getRotatedSize(def.footprint.widthMm, def.footprint.heightMm, fp.rotation);
                  const cxPx = pcbViewport.panX + fp.xMm * 6 * pcbViewport.zoom;
                  const topPx = pcbViewport.panY + (fp.yMm - sz.height / 2) * 6 * pcbViewport.zoom;
                  barLeft = Math.min(Math.max(180, cxPx), Math.max(180, pcbViewport.canvasW - 180));
                  barTop = Math.min(Math.max(28, topPx - 40), Math.max(28, pcbViewport.canvasH - 44));
                }
              }
              return (
              <div
                style={{
                  position: 'absolute',
                  top: barTop,
                  left: barLeft,
                  transform: 'translateX(-50%)',
                  zIndex: 30,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 6,
                  background: 'var(--bg-header)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.28)',
                  fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
                  color: 'var(--text)',
                  whiteSpace: 'nowrap',
                }}
              >
                <span style={{ fontWeight: 600, color: 'var(--text-bright)', marginRight: 4 }}>
                  {selectedComp
                    ? `${selectedComp.refDes} · ${COMPONENT_LIBRARY[selectedComp.kind]?.name ?? selectedComp.kind}`
                    : `${selectedIds.length} selected`}
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 24, padding: '0 7px', fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}
                  onClick={rotateSelected}
                  title="Rotate 90° (R)"
                >
                  <RotateCw size={12} /> Rotate (R)
                </button>
                {viewMode === 'schematic' && (
                  <button
                    className="cad-tbtn"
                    style={{ height: 24, padding: '0 7px', fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}
                    onClick={mirrorSelected}
                    title="Mirror Horizontally (M)"
                  >
                    <FlipHorizontal2 size={12} /> Mirror (M)
                  </button>
                )}
                <button
                  className="cad-tbtn"
                  style={{ height: 24, padding: '0 7px', fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}
                  onClick={duplicateSelected}
                  title="Duplicate (Ctrl+D)"
                >
                  <CopyPlus size={12} />
                </button>
                <button
                  className="cad-tbtn"
                  style={{ height: 24, padding: '0 7px', fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--danger)' }}
                  onClick={deleteSelected}
                  title="Delete (Del)"
                >
                  <Trash2 size={12} />
                </button>
              </div>
              );
            })()}
            <div style={{ position: 'relative', width: '100%', height: '100%' }}>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  visibility: viewMode === 'schematic' ? 'visible' : 'hidden',
                  pointerEvents: viewMode === 'schematic' ? 'auto' : 'none',
                }}
              >
                <SchematicCanvas
                  components={project.components}
                  wires={project.wires}
                  tool={schTool}
                  placingKind={placingKind}
                  placingRotation={placingRotation}
                  selectedId={selectedId}
                  selectedIds={selectedIds}
                  sim={sim}
                  onSelect={(id) => {
                    setSelectedId(id);
                    if (id !== null) setSelectedIds([]);
                    else if (schTool !== 'lasso') setSelectedIds([]);
                  }}
                  onSelectMany={(ids) => setSelectedIds(ids)}
                  onDragStartSnapshot={pushUndoSnapshot}
                  onMoveComponent={handleMoveComponent}
                  onMoveSelection={handleMoveSelection}
                  onUpdateWirePoints={handleUpdateWirePoints}
                  onPlaceComponent={handlePlaceComponent}
                  onAddWire={handleAddWire}
                  onToggleButton={handleToggleButton}
                  onToggleSwitch={handleToggleSwitch}
                  onKeypadPress={handleKeypadPress}
                  onStatusChange={handleSchStatus}
                  onWireContextMenu={(wire, x, y, net) => setWireMenu({ wire, x, y, net })}
                  zoomAction={zoomAction}
                  showGrid={showGrid}
                  gridStyle={gridStyle}
                  showNodeVoltages={showNodeVoltages}
                  showHeatmap={showHeatmap}
                  theme={theme}
                  board={project.pcb.board}
                  nets={nets}
                  onPinProbe={(label, voltage, netName) => {
                    setPinnedProbes((prev) => {
                      const filtered = prev.filter((p) => p.label !== label);
                      return [{ label, netName, lastV: voltage }, ...filtered].slice(0, 10);
                    });
                    setStatusNotice(
                      `Probed ${label}${voltage !== undefined ? `: ${voltage.toFixed(2)}V` : ''}`
                    );
                    window.setTimeout(() => setStatusNotice(null), 2200);
                  }}
                  onOpenProperties={() => setOpenRightPanels((p) => ({ ...p, properties: true }))}
                  captureRef={schCaptureRef}
                  onViewportChange={setSchViewport}
                  schematicStyle={schematicStyle}
                  projectName={project.name}
                  sheetName={activeSheet.name}
                />
              </div>
              {(() => {
                const droneParts = project.components.filter((c) =>
                  ['flight_controller_f4', 'esc_bldc', 'bldc_motor', 'pdb_drone', 'lipo_3s'].includes(c.kind)
                );
                if (droneParts.length === 0) return null;
                const motors = project.components.filter((c) => c.kind === 'bldc_motor' || c.kind === 'esc_bldc');
                const lipo = project.components.find((c) => c.kind === 'lipo_3s');
                const rx = project.components.find((c) => c.kind === 'rc_receiver_ibus');
                const totalMa = Object.values(sim.componentCurrentsMa).reduce((a, b) => a + Math.abs(b), 0);
                const totalMw = Object.values(sim.componentPowerMw).reduce((a, b) => a + Math.abs(b), 0);
                const capMah = Number(lipo?.props.capacityMah ?? 2200);
                const flightMin = totalMa > 5 ? ((capMah / totalMa) * 60 * 0.8) : 0;
                return (
                  <div
                    style={{
                      position: 'absolute',
                      left: 34,
                      bottom: 14,
                      zIndex: 18,
                      width: 224,
                      padding: '8px 10px',
                      borderRadius: 'var(--ui-radius, 3px)',
                      background: 'var(--bg-header)',
                      border: '1px solid var(--border)',
                      boxShadow: '0 6px 18px rgba(0,0,0,0.28)',
                      fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                      pointerEvents: 'auto',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontWeight: 700, color: 'var(--text-bright)' }}>
                      <span>DRONE FLIGHT TELEMETRY</span>
                      <span style={{ fontSize: 10, color: sim.running ? '#22c55e' : 'var(--text-dim)', fontFamily: 'var(--mono)' }}>
                        {sim.running ? 'ARMED' : 'IDLE'}
                      </span>
                    </div>
                    {motors.slice(0, 4).map((m) => {
                      const rpm = sim.motorSpeed[m.id] ?? 0;
                      const pct = Math.min(100, Math.round((rpm / 18000) * 100));
                      return (
                        <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, fontFamily: 'var(--mono)', fontSize: 10 }}>
                          <span style={{ width: 34, color: 'var(--text-dim)' }}>{m.refDes}</span>
                          <div style={{ flex: 1, height: 6, background: 'var(--bg-dock)', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: pct > 75 ? '#f59e0b' : '#38bdf8' }} />
                          </div>
                          <span style={{ width: 52, textAlign: 'right', color: 'var(--text-bright)' }}>{rpm}</span>
                        </div>
                      );
                    })}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--border-subtle)', fontFamily: 'var(--mono)', fontSize: 10 }}>
                      <div>Draw: <strong style={{ color: 'var(--text-bright)' }}>{(totalMa / 1000).toFixed(2)}A</strong></div>
                      <div>Power: <strong style={{ color: 'var(--text-bright)' }}>{(totalMw / 1000).toFixed(1)}W</strong></div>
                      <div>Est. Flight: <strong style={{ color: '#22c55e' }}>{flightMin > 0 ? `${flightMin.toFixed(1)}m` : '--'}</strong></div>
                      <div>Throttle: <strong style={{ color: '#38bdf8' }}>{rx ? `${rx.props.throttlePct ?? 45}%` : '--'}</strong></div>
                    </div>
                  </div>
                );
              })()}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  visibility: viewMode === 'pcb' ? 'visible' : 'hidden',
                  pointerEvents: viewMode === 'pcb' ? 'auto' : 'none',
                }}
              >
                {pcb3D ? (
                  <Pcb3DView pcb={project.pcb} sim={sim} nets={nets} theme={theme} />
                ) : (
                  <PcbCanvas
                    board={project.pcb.board}
                    footprints={project.pcb.footprints}
                    traces={project.pcb.traces}
                    nets={nets}
                    ratsnest={ratsnest}
                    drcViolations={drcViolations}
                    tool={pcbTool}
                    activeLayer={activeLayer}
                    traceWidthMm={traceWidthMm}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    onMoveFootprint={handleMoveFootprint}
                    onAddTrace={handleAddTrace}
                    onStatusChange={handlePcbStatus}
                    zoomAction={zoomAction}
                    sim={sim}
                    onOpenProperties={() => setOpenRightPanels((p) => ({ ...p, properties: true }))}
                    captureRef={pcbCaptureRef}
                    onViewportChange={setPcbViewport}
                  />
                )}
              </div>
              {viewMode === 'code' && (
                <div style={{ position: 'absolute', inset: 0 }}>
                  <div className="adobe-code-wrap">
                <div className="adobe-code-bar" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ color: 'var(--text-dim)', fontFamily: 'var(--mono)' }}>
                    firmware/{currentFw.name}
                  </span>
                  <ThemedSelect
                    style={{ height: 26, minWidth: 145 }}
                    value={currentFw.language}
                    title="Firmware Language"
                    onChange={(val) => {
                      const lang = val as FirmwareLanguage;
                      updateProject(
                        (p) => ({
                          ...p,
                          firmwareFiles: getProjectFirmwareFiles(p).map((f) =>
                            f.id === currentFw.id ? { ...f, language: lang } : f
                          ),
                        }),
                        false
                      );
                    }}
                    options={[
                      { value: 'ino', label: 'Arduino (.ino)' },
                      { value: 'python', label: 'MicroPython (.py)' },
                      { value: 'c', label: 'Embedded C (.c)' },
                      { value: 'cpp', label: 'C++ (.cpp)' },
                    ]}
                  />
                  <button
                    className="cad-tbtn"
                    style={{ height: 26, fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}
                    title="New Code File in Current Design"
                    onClick={() => handleCreateFirmwareFile(currentFw.language, currentFw.boardId, activeSheet.id)}
                  >
                    <FilePlus2 size={12} /> New File
                  </button>
                  <ThemedSelect
                    style={{ height: 26, minWidth: 170 }}
                    value={currentFw.boardId ?? ''}
                    title="Assign to MCU Board"
                    onChange={(val) => {
                      const boardId = val || undefined;
                      updateProject(
                        (p) => ({
                          ...p,
                          firmwareFiles: getProjectFirmwareFiles(p).map((f) =>
                            f.id === currentFw.id ? { ...f, boardId } : f
                          ),
                        }),
                        false
                      );
                    }}
                    options={[
                      { value: '', label: 'Auto (Default MCU)' },
                      ...project.components
                        .filter((c) => COMPONENT_LIBRARY[c.kind].category === 'MCU')
                        .map((mcu) => ({
                          value: mcu.id,
                          label: `${mcu.refDes} (${COMPONENT_LIBRARY[mcu.kind].name})`,
                        })),
                    ]}
                  />
                  <button
                    className="cad-btn-primary"
                    style={{ height: 26, marginLeft: 'auto' }}
                    onClick={handleCompileAndRunCode}
                  >
                    Compile &amp; Run All
                  </button>
                </div>
                <CodeEditor
                  value={currentFw.code}
                  onChange={(code) =>
                    updateProject(
                      (p) => ({
                        ...p,
                        code: currentFw.id === fwFiles[0]?.id ? code : p.code,
                        firmwareFiles: getProjectFirmwareFiles(p).map((f) =>
                          f.id === currentFw.id ? { ...f, code } : f
                        ),
                      }),
                      false
                    )
                  }
                />
              </div>
              </div>
              )}
            </div>
          </div>

          {/* Bottom Console (Resizable) */}
          <div className="cad-resize-h" onMouseDown={startResizeBottomDock} title="Drag to resize bottom panel" />
          <section className="cad-bottom-dock" style={{ height: bottomDockHeight }}>
            <div className="cad-bottom-grid">
              <div className="cad-console-pane">
                <div className="cad-dock-header">
                  <span
                    title={`Serial Monitor (${sim.mcuEngineLabel})`}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Serial Monitor · {sim.mcuEngineLabel}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, whiteSpace: 'nowrap' }}>
                    <span style={{ fontFamily: 'var(--mono)', fontWeight: 400, fontSize: 'calc(10.5px * var(--ui-font-scale, 1))' }}>
                      {sim.simTimeMs}ms · {sim.cycles.toLocaleString()} cyc
                    </span>
                    <div className="cad-segmented" style={{ height: 18 }}>
                      <button
                        className={serialMode === 'log' ? 'active' : ''}
                        style={{ height: 16, padding: '0 6px', fontSize: 'calc(10px * var(--ui-font-scale, 1))' }}
                        onClick={() => setSerialMode('log')}
                      >
                        Log
                      </button>
                      <button
                        className={serialMode === 'plotter' ? 'active' : ''}
                        style={{ height: 16, padding: '0 6px', fontSize: 'calc(10px * var(--ui-font-scale, 1))' }}
                        onClick={() => setSerialMode('plotter')}
                      >
                        Plotter
                      </button>
                    </div>
                    {sim.serialOutput.length > 0 && (
                      <button
                        className="cad-tbtn"
                        style={{ height: 18, padding: '0 6px', fontSize: 'calc(10px * var(--ui-font-scale, 1))' }}
                        onClick={() =>
                          setSim((s) => {
                            const next = { ...s, serialOutput: [] };
                            simRef.current = next;
                            return next;
                          })
                        }
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="cad-mono-log">
                  {serialMode === 'plotter' ? (() => {
                    const samples: number[][] = [];
                    for (const line of sim.serialOutput) {
                      const clean = line.replace(/^\[[^\]]+\]\s*/, '');
                      const nums = clean.match(/-?\d+(?:\.\d+)?/g)?.map(Number).filter((v) => Number.isFinite(v));
                      if (nums && nums.length > 0) samples.push(nums.slice(0, 4));
                    }
                    if (samples.length < 2) {
                      return (
                        <span style={{ color: 'var(--text-dim)' }}>
                          Serial Plotter waiting for numeric Serial.println() data (e.g. &quot;120&quot; or &quot;120, 240&quot;)...
                        </span>
                      );
                    }
                    const chCount = Math.max(...samples.map((s) => s.length));
                    const flat = samples.flat();
                    const minV = Math.min(...flat);
                    const maxV = Math.max(...flat, minV + 1);
                    const colors = ['#38bdf8', '#22c55e', '#f59e0b', '#f43f5e'];
                    const W = 420;
                    const H = 82;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dim)', fontFamily: 'var(--mono)' }}>
                          <span>Min: {minV.toFixed(1)} · Max: {maxV.toFixed(1)}</span>
                          <span style={{ display: 'flex', gap: 8 }}>
                            {Array.from({ length: chCount }, (_, c) => (
                              <span key={c} style={{ color: colors[c % colors.length] }}>CH{c + 1}</span>
                            ))}
                          </span>
                        </div>
                        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 76, background: 'var(--bg-dock)', borderRadius: 2 }}>
                          {Array.from({ length: chCount }, (_, ch) => {
                            const pts = samples
                              .map((row, idx) => {
                                const val = row[ch] ?? row[0] ?? 0;
                                const x = (idx / Math.max(1, samples.length - 1)) * (W - 8) + 4;
                                const y = H - 6 - ((val - minV) / (maxV - minV)) * (H - 12);
                                return `${x.toFixed(1)},${y.toFixed(1)}`;
                              })
                              .join(' ');
                            return <polyline key={ch} fill="none" stroke={colors[ch % colors.length]} strokeWidth="1.8" points={pts} />;
                          })}
                        </svg>
                      </div>
                    );
                  })() : sim.serialOutput.length === 0 ? (
                    <span style={{ color: 'var(--text-dim)' }}>
                      Click + to add parts, click any pin to wire, or press Simulate.
                    </span>
                  ) : (
                    sim.serialOutput.map((line, i) => <div key={i}>{line}</div>)
                  )}
                </div>
              </div>

              <div className="cad-console-pane">
                <div className="cad-dock-header">
                  <span>Probes &amp; Power</span>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                    Total:{' '}
                    {Object.values(sim.componentPowerMw)
                      .reduce((acc, v) => acc + v, 0)
                      .toFixed(1)}{' '}
                    mW
                  </span>
                </div>
                <div className="cad-mono-log">
                  {pinnedProbes.length > 0 && (
                    <div style={{ marginBottom: 6, paddingBottom: 4, borderBottom: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginBottom: 2 }}>
                        <span>PINNED PROBES</span>
                        <button
                          style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: 'calc(10px * var(--ui-font-scale, 1))', padding: 0 }}
                          onClick={() => setPinnedProbes([])}
                        >
                          Clear
                        </button>
                      </div>
                      {pinnedProbes.map((p) => {
                        const liveV = p.netName ? sim.netVoltages[p.netName] : p.lastV;
                        return (
                          <div key={p.label} style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                            <span style={{ color: '#b45309' }}>⌖ {p.label}</span>
                            <span>{liveV !== undefined ? `${liveV.toFixed(2)} V` : '---'}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {Object.entries(sim.netVoltages).map(([net, v]) => (
                    <div key={net} style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--accent)' }}>{net}</span>
                      <span>{v.toFixed(2)} V</span>
                    </div>
                  ))}
                  {Object.entries(sim.componentCurrentsMa).map(([id, ma]) => {
                    const pwMw = sim.componentPowerMw[id];
                    const maStr =
                      Math.abs(ma) > 0 && Math.abs(ma) < 0.05
                        ? `${(ma * 1000).toFixed(1)} µA`
                        : `${ma.toFixed(2)} mA`;
                    const pwStr =
                      pwMw === undefined
                        ? ''
                        : pwMw > 0 && pwMw < 0.05
                        ? ` · ${(pwMw * 1000).toFixed(1)} µW`
                        : ` · ${pwMw.toFixed(1)} mW`;
                    return (
                      <div
                        key={id}
                        style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-dim)' }}
                      >
                        <span>I({id})</span>
                        <span>
                          {maStr}
                          {pwStr}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="cad-console-pane">
                <div className="cad-dock-header">
                  <span>Oscilloscope &amp; Logic</span>
                </div>
                <LogicScope
                  history={sim.logicHistory}
                  analogHistory={analogHistory}
                  serialOutput={sim.serialOutput}
                  nets={nets}
                />
              </div>
            </div>
          </section>
        </main>

        {/* Side-by-Side Individually Resizable & Collapsible Right Panes */}
        {openRightPanels.components && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('components', e)}
              title="Drag to resize Components"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.components, minWidth: 200 }}
              onMouseLeave={() => setHoveredPartPopover(null)}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Cpu size={13} />
                  COMPONENTS ({COMPONENT_GROUPS.reduce((a, g) => a + g.items.length, 0)})
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse Components"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, components: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 0 }}>
                <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input
                    ref={searchInputRef}
                    type="text"
                    className="cad-input"
                    placeholder="Search parts & breadboards..."
                    value={componentSearch}
                    onChange={(e) => setComponentSearch(e.target.value)}
                  />
                      {COMPONENT_GROUPS.map((grp) => {
                        const filtered = grp.items.filter((k) => {
                          if (!searchLower) return true;
                          const def = COMPONENT_LIBRARY[k];
                          const hay = `${def.name} ${def.prefix} ${grp.label} ${COMPONENT_ALIASES[k] ?? ''}`.toLowerCase();
                          return hay.includes(searchLower);
                        });
                        if (filtered.length === 0) return null;
                        const isCatCollapsed = !searchLower && !!collapsedPartCats[grp.label];
                        return (
                          <div key={grp.label} style={{ border: '1px solid var(--border-subtle)', borderRadius: 4, overflow: 'hidden' }}>
                            <button
                              style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '5px 8px',
                                background: 'var(--bg-toolbar)',
                                border: 'none',
                                color: 'var(--text-bright)',
                                fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                              onClick={() =>
                                setCollapsedPartCats((prev) => ({
                                  ...prev,
                                  [grp.label]: !prev[grp.label],
                                }))
                              }
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                {isCatCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                                {grp.label}
                              </span>
                              <span style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>{filtered.length}</span>
                            </button>
                            {!isCatCollapsed && (
                              <div style={{ padding: 5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                                {filtered.map((kind) => (
                                  <button
                                    key={kind}
                                    className="fab-chip"
                                    style={{ width: '100%', height: 'auto', minHeight: 34, padding: '4px 8px', gap: 8 }}
                                    onMouseEnter={(e) => {
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      setHoveredPartKind(kind);
                                      setHoveredPartPopover({
                                        kind,
                                        top: Math.min(window.innerHeight - 130, Math.max(54, rect.top - 4)),
                                        left: Math.max(12, rect.left - 252),
                                      });
                                    }}
                                    onMouseLeave={() => setHoveredPartPopover(null)}
                                    onClick={() => {
                                      setViewMode('schematic');
                                      setSchTool('place');
                                      setPlacingKind(kind);
                                      setStatusNotice(getPlacementHint(kind));
                                      window.setTimeout(() => setStatusNotice(null), 5000);
                                    }}
                                  >
                                    <ComponentPreview kind={kind} width={36} height={24} />
                                    <span style={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {COMPONENT_LIBRARY[kind].name}
                                    </span>
                                    <span style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                                      {COMPONENT_LIBRARY[kind].prefix}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                </div>
              </div>
            </aside>
          </>
        )}

        {openRightPanels.code && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('code', e)}
              title="Drag to resize Code Editor"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.code, minWidth: 220 }}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Code2 size={13} />
                  CODE ({currentFw.name})
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse Code Editor"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, code: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0, overflow: 'hidden' }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <ThemedSelect
                    style={{ flex: 1, minWidth: 90, height: 26 }}
                    value={currentFw.id}
                    onChange={(val) => setActiveFirmwareId(val)}
                    options={fwFiles.map((f) => ({
                      value: f.id,
                      label: f.name,
                    }))}
                  />
                  <ThemedSelect
                    style={{ minWidth: 115, height: 26 }}
                    value={currentFw.language}
                    title="Firmware Language"
                    onChange={(val) => {
                      const lang = val as FirmwareLanguage;
                      updateProject(
                        (p) => ({
                          ...p,
                          firmwareFiles: getProjectFirmwareFiles(p).map((f) =>
                            f.id === currentFw.id ? { ...f, language: lang } : f
                          ),
                        }),
                        false
                      );
                    }}
                    options={[
                      { value: 'ino', label: 'Arduino (.ino)' },
                      { value: 'python', label: 'MicroPython (.py)' },
                      { value: 'c', label: 'Embedded C (.c)' },
                      { value: 'cpp', label: 'C++ (.cpp)' },
                    ]}
                  />
                  <button
                    className="cad-tbtn"
                    style={{ height: 26, padding: '0 6px', fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}
                    title="New Code File in Current Design"
                    onClick={() => handleCreateFirmwareFile(currentFw.language, currentFw.boardId, activeSheet.id)}
                  >
                    <FilePlus2 size={12} />
                  </button>
                  <button
                    className="cad-btn-primary"
                    style={{ height: 26, fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}
                    onClick={handleCompileAndRunCode}
                  >
                    Run
                  </button>
                </div>
                <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', border: '1px solid var(--border)', borderRadius: 4, overflow: 'hidden' }}>
                  <CodeEditor
                    value={currentFw.code}
                    onChange={(code) =>
                      updateProject(
                        (p) => ({
                          ...p,
                          code: currentFw.id === fwFiles[0]?.id ? code : p.code,
                          firmwareFiles: getProjectFirmwareFiles(p).map((f) =>
                            f.id === currentFw.id ? { ...f, code } : f
                          ),
                        }),
                        false
                      )
                    }
                  />
                </div>
              </div>
            </aside>
          </>
        )}

        {openRightPanels.properties && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('properties', e)}
              title="Drag to resize Properties"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.properties, minWidth: 200 }}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ListChecks size={13} />
                  PROPERTIES
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse Properties"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, properties: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 10 }}>
            {selectedComp ? (
              <div key={selectedComp.id} className="cad-prop-anim">
                <table className="cad-prop-table">
                  <tbody>
                    <tr>
                      <td>RefDes</td>
                      <td>
                        <input
                          type="text"
                          className="cad-input"
                          style={{ width: '100%', fontWeight: 600 }}
                          value={selectedComp.refDes}
                          onChange={(e) => {
                            const nextRef = e.target.value;
                            updateComponents((comps) =>
                              comps.map((c) =>
                                c.id === selectedComp.id ? { ...c, refDes: nextRef } : c
                              )
                            );
                          }}
                        />
                      </td>
                    </tr>
                    <tr>
                      <td>Temp Name</td>
                      <td>
                        <input
                          type="text"
                          className="cad-input"
                          style={{ width: '100%' }}
                          placeholder="e.g. Status LED, Main MCU"
                          value={String(selectedComp.props.customName ?? '')}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateComponents((comps) =>
                              comps.map((c) =>
                                c.id === selectedComp.id
                                  ? { ...c, props: { ...c.props, customName: val } }
                                  : c
                              )
                            );
                          }}
                        />
                      </td>
                    </tr>
                    <tr>
                      <td>Part</td>
                      <td>{COMPONENT_LIBRARY[selectedComp.kind].name}</td>
                    </tr>
                    {selectedComp.kind === 'net_label' && (
                      <tr>
                        <td>Net Label</td>
                        <td>
                          <input
                            type="text"
                            className="cad-input"
                            style={{ height: 22 }}
                            placeholder="e.g. SDA, SCL, TX1"
                            value={String(selectedComp.props.netLabel ?? 'BUS_1')}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, netLabel: val } }
                                    : c
                                )
                              );
                            }}
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'resistor' && (
                      <>
                        <tr>
                          <td>Resistance (Ω)</td>
                          <td>
                            <input
                              type="number"
                              className="cad-input"
                              style={{ width: '100%' }}
                              value={Number(selectedComp.props.resistanceOhms ?? 220)}
                              onChange={(e) =>
                                updateComponents((comps) =>
                                  comps.map((c) =>
                                    c.id === selectedComp.id
                                      ? {
                                          ...c,
                                          props: {
                                            ...c.props,
                                            resistanceOhms: Math.max(1, Number(e.target.value)),
                                          },
                                        }
                                      : c
                                  )
                                )
                              }
                            />
                          </td>
                        </tr>
                        {sim.running && sim.componentCurrentsMa[selectedComp.id] !== undefined && (
                          <tr>
                            <td>Live I / P</td>
                            <td style={{ fontFamily: 'var(--mono)', fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
                              {Math.abs(sim.componentCurrentsMa[selectedComp.id]) > 0 &&
                              Math.abs(sim.componentCurrentsMa[selectedComp.id]) < 0.05
                                ? `${(sim.componentCurrentsMa[selectedComp.id] * 1000).toFixed(1)} µA`
                                : `${sim.componentCurrentsMa[selectedComp.id].toFixed(2)} mA`}
                              {' · '}
                              {(sim.componentPowerMw[selectedComp.id] ?? 0) > 0 &&
                              (sim.componentPowerMw[selectedComp.id] ?? 0) < 0.05
                                ? `${((sim.componentPowerMw[selectedComp.id] ?? 0) * 1000).toFixed(1)} µW`
                                : `${(sim.componentPowerMw[selectedComp.id] ?? 0).toFixed(2)} mW`}
                            </td>
                          </tr>
                        )}
                      </>
                    )}
                    {selectedComp.kind === 'potentiometer' && (
                      <tr>
                        <td>Wiper ({Math.round(Number(selectedComp.props.wiper ?? 0.5) * 100)}%)</td>
                        <td>
                          <input
                            type="range"
                            min={0.01}
                            max={0.99}
                            step={0.01}
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.wiper ?? 0.5)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, wiper: Number(e.target.value) } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'ldr' && (
                      <tr>
                        <td>Light ({Math.round(Number(selectedComp.props.lightLevel ?? 0.5) * 100)}%)</td>
                        <td>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.lightLevel ?? 0.5)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, lightLevel: Number(e.target.value) } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'pir_sensor' && (
                      <tr>
                        <td>Motion Detected</td>
                        <td>
                          <input
                            type="checkbox"
                            checked={Boolean(selectedComp.props.motion)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, motion: e.target.checked } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'thermistor_ntc' && (
                      <tr>
                        <td>Temp ({selectedComp.props.tempC ?? 25}°C)</td>
                        <td>
                          <input
                            type="range"
                            min={-20}
                            max={100}
                            step={1}
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.tempC ?? 25)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, tempC: Number(e.target.value) } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'hall_sensor' && (
                      <tr>
                        <td>Magnet Near</td>
                        <td>
                          <input
                            type="checkbox"
                            checked={Boolean(selectedComp.props.magnet)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, magnet: e.target.checked } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'water_level' && (
                      <tr>
                        <td>Water ({selectedComp.props.level ?? 35}%)</td>
                        <td>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.level ?? 35)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, level: Number(e.target.value) } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'ir_obstacle' && (
                      <tr>
                        <td>Obstacle</td>
                        <td>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(selectedComp.props.obstacle)}
                              onChange={(e) =>
                                updateComponents((comps) =>
                                  comps.map((c) =>
                                    c.id === selectedComp.id
                                      ? { ...c, props: { ...c.props, obstacle: e.target.checked } }
                                      : c
                                  )
                                )
                              }
                            />
                            <span>{selectedComp.props.obstacle ? 'Detected (OUT=0V)' : 'Clear'}</span>
                          </label>
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'tcrt5000' && (
                      <tr>
                        <td>Line</td>
                        <td>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(selectedComp.props.lineDetected)}
                              onChange={(e) =>
                                updateComponents((comps) =>
                                  comps.map((c) =>
                                    c.id === selectedComp.id
                                      ? { ...c, props: { ...c.props, lineDetected: e.target.checked } }
                                      : c
                                  )
                                )
                              }
                            />
                            <span>{selectedComp.props.lineDetected ? 'Black Line (HIGH)' : 'Surface'}</span>
                          </label>
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'sound_mic' && (
                      <tr>
                        <td>Sound ({selectedComp.props.soundLevel ?? 35}%)</td>
                        <td>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.soundLevel ?? 35)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, soundLevel: Number(e.target.value) } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'rain_sensor' && (
                      <tr>
                        <td>Rain ({selectedComp.props.rainLevel ?? 20}%)</td>
                        <td>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.rainLevel ?? 20)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, rainLevel: Number(e.target.value) } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'flex_sensor' && (
                      <tr>
                        <td>Bend ({selectedComp.props.flexAngle ?? 0}°)</td>
                        <td>
                          <input
                            type="range"
                            min={0}
                            max={90}
                            step={5}
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.flexAngle ?? 0)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, flexAngle: Number(e.target.value) } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'dht22' && (
                      <>
                        <tr>
                          <td>Temp ({selectedComp.props.tempC ?? 24.5}°C)</td>
                          <td>
                            <input
                              type="range"
                              min={-10}
                              max={60}
                              step={0.5}
                              style={{ width: '100%' }}
                              value={Number(selectedComp.props.tempC ?? 24.5)}
                              onChange={(e) =>
                                updateComponents((comps) =>
                                  comps.map((c) =>
                                    c.id === selectedComp.id
                                      ? { ...c, props: { ...c.props, tempC: Number(e.target.value) } }
                                      : c
                                  )
                                )
                              }
                            />
                          </td>
                        </tr>
                        <tr>
                          <td>Humidity ({selectedComp.props.humidity ?? 52}%)</td>
                          <td>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              style={{ width: '100%' }}
                              value={Number(selectedComp.props.humidity ?? 52)}
                              onChange={(e) =>
                                updateComponents((comps) =>
                                  comps.map((c) =>
                                    c.id === selectedComp.id
                                      ? { ...c, props: { ...c.props, humidity: Number(e.target.value) } }
                                      : c
                                  )
                                )
                              }
                            />
                          </td>
                        </tr>
                      </>
                    )}
                    {selectedComp.kind === 'ultrasonic' && (
                      <tr>
                        <td>Distance ({selectedComp.props.distanceCm ?? 42} cm)</td>
                        <td>
                          <input
                            type="range"
                            min={2}
                            max={400}
                            step={1}
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.distanceCm ?? 42)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, distanceCm: Number(e.target.value) } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'led' && (
                      <tr>
                        <td>Color</td>
                        <td>
                          <ThemedSelect
                            style={{ width: '100%' }}
                            value={String(selectedComp.props.color ?? 'red')}
                            onChange={(val) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, color: val } }
                                    : c
                                )
                              )
                            }
                            options={[
                              { value: 'red', label: 'Red' },
                              { value: 'green', label: 'Green' },
                              { value: 'blue', label: 'Blue' },
                              { value: 'yellow', label: 'Yellow' },
                              { value: 'amber', label: 'Amber' },
                            ]}
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'lcd_16x2' && (
                      <>
                        <tr>
                          <td>Line 1</td>
                          <td>
                            <input
                              type="text"
                              maxLength={16}
                              className="cad-input"
                              style={{ width: '100%' }}
                              value={String(selectedComp.props.line1 ?? 'CircuitForge')}
                              onChange={(e) =>
                                updateComponents((comps) =>
                                  comps.map((c) =>
                                    c.id === selectedComp.id
                                      ? { ...c, props: { ...c.props, line1: e.target.value } }
                                      : c
                                  )
                                )
                              }
                            />
                          </td>
                        </tr>
                        <tr>
                          <td>Line 2</td>
                          <td>
                            <input
                              type="text"
                              maxLength={16}
                              className="cad-input"
                              style={{ width: '100%' }}
                              value={String(selectedComp.props.line2 ?? 'LCD 16x2 Ready')}
                              onChange={(e) =>
                                updateComponents((comps) =>
                                  comps.map((c) =>
                                    c.id === selectedComp.id
                                      ? { ...c, props: { ...c.props, line2: e.target.value } }
                                      : c
                                  )
                                )
                              }
                            />
                          </td>
                        </tr>
                      </>
                    )}
                    {selectedComp.kind === 'oled_128x64' && (
                      <tr>
                        <td>Display Text</td>
                        <td>
                          <input
                            type="text"
                            maxLength={12}
                            className="cad-input"
                            style={{ width: '100%' }}
                            value={String(selectedComp.props.text ?? 'OLED 128x64')}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, text: e.target.value } }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {selectedComp.kind === 'vcc' && (
                      <tr>
                        <td>Voltage (V)</td>
                        <td>
                          <input
                            type="number"
                            step="0.1"
                            className="cad-input"
                            style={{ width: '100%' }}
                            value={Number(selectedComp.props.voltage ?? 5.0)}
                            onChange={(e) =>
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? {
                                        ...c,
                                        props: { ...c.props, voltage: Number(e.target.value) },
                                      }
                                    : c
                                )
                              )
                            }
                          />
                        </td>
                      </tr>
                    )}
                    {(selectedComp.kind === 'arduino_uno' || selectedComp.kind === 'arduino_nano') && (
                      <tr>
                        <td>AVR Preset</td>
                        <td>
                          <ThemedSelect
                            style={{ width: '100%' }}
                            value={String(selectedComp.props.firmware ?? 'blink_d13')}
                            onChange={(val) => {
                              setUseCodeSketch(false);
                              avrInstancesRef.current.delete(selectedComp.id);
                              updateComponents((comps) =>
                                comps.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, props: { ...c.props, firmware: val } }
                                    : c
                                )
                              );
                            }}
                            options={Object.entries(AVR_FIRMWARE_PRESETS).map(([key, meta]) => ({
                              value: key,
                              label: meta.label,
                            }))}
                          />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {(selectedComp.kind === 'arduino_uno' || selectedComp.kind === 'arduino_nano') && (
                  <label
                    className="cad-tbtn"
                    style={{
                      width: '100%',
                      justifyContent: 'center',
                      border: '1px solid var(--border)',
                      marginBottom: 6,
                    }}
                  >
                    <FileCode2 size={12} /> Load Intel .HEX
                    <input
                      type="file"
                      accept=".hex"
                      onChange={(e) => handleUploadHex(selectedComp.id, e)}
                      style={{ display: 'none' }}
                    />
                  </label>
                )}

                <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
                  <button
                    className="cad-tbtn"
                    style={{ flex: 1, justifyContent: 'center', border: '1px solid var(--border)' }}
                    onClick={rotateSelected}
                  >
                    <RotateCw size={12} /> Rotate (R)
                  </button>
                  <button
                    className="cad-tbtn"
                    style={{ justifyContent: 'center', border: '1px solid var(--border)' }}
                    onClick={mirrorSelected}
                    title="Mirror Horizontal (M)"
                  >
                    <FlipHorizontal2 size={12} /> Mirror
                  </button>
                  <button
                    className="cad-tbtn"
                    style={{ border: '1px solid var(--border)', color: 'var(--red)' }}
                    onClick={deleteSelected}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ) : selectedWire ? (
              <div key={selectedWire.id} className="cad-prop-anim">
                <table className="cad-prop-table">
                  <tbody>
                    <tr>
                      <td>Type</td>
                      <td>
                        <strong>Wire Connection</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>Custom Name</td>
                      <td>
                        <input
                          type="text"
                          className="cad-input"
                          style={{ width: '100%' }}
                          placeholder="e.g. SDA, +5V_BUS"
                          value={selectedWire.name ?? ''}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              wires: p.wires.map((w) =>
                                w.id === selectedWire.id ? { ...w, name: e.target.value } : w
                              ),
                            }))
                          }
                        />
                      </td>
                    </tr>
                    <tr>
                      <td>Color</td>
                      <td>
                        <div className="wire-swatch-row">
                          {['#475569', '#005fb8', '#dc2626', '#18181b', '#d97706', '#7c3aed', '#0d9488'].map(
                            (col) => (
                              <button
                                key={col}
                                className={`wire-swatch ${
                                  (selectedWire.color || '#475569') === col ? 'active' : ''
                                }`}
                                style={{ background: col }}
                                onClick={() =>
                                  updateProject((p) => ({
                                    ...p,
                                    wires: p.wires.map((w) =>
                                      w.id === selectedWire.id ? { ...w, color: col } : w
                                    ),
                                  }))
                                }
                              />
                            )
                          )}
                          <input
                            type="color"
                            value={selectedWire.color || '#475569'}
                            onChange={(e) =>
                              updateProject((p) => ({
                                ...p,
                                wires: p.wires.map((w) =>
                                  w.id === selectedWire.id ? { ...w, color: e.target.value } : w
                                ),
                              }))
                            }
                            style={{ width: 22, height: 20, border: 'none', padding: 0, cursor: 'pointer' }}
                          />
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td>Direction</td>
                      <td>
                        <ThemedSelect
                          style={{ width: '100%' }}
                          value={selectedWire.direction ?? 'none'}
                          onChange={(val) =>
                            updateProject((p) => ({
                              ...p,
                              wires: p.wires.map((w) =>
                                w.id === selectedWire.id
                                  ? {
                                      ...w,
                                      direction: val as 'none' | 'forward' | 'reverse',
                                    }
                                  : w
                              ),
                            }))
                          }
                          options={[
                            { value: 'none', label: 'Bidirectional / None' },
                            { value: 'forward', label: 'Forward (→)' },
                            { value: 'reverse', label: 'Reverse (←)' },
                          ]}
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
                  <button
                    className="cad-tbtn"
                    style={{ flex: 1, justifyContent: 'center', border: '1px solid var(--border)' }}
                    onClick={() => setWireDetails({ wire: selectedWire, net: null })}
                  >
                    Connection Details
                  </button>
                  <button
                    className="cad-tbtn"
                    style={{ border: '1px solid var(--border)', color: 'var(--red)' }}
                    onClick={deleteSelected}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--text-dim)', padding: '6px 2px 12px' }}>
                Select a component to inspect properties.
              </div>
            )}

            {viewMode === 'pcb' && (
              <>
                <div className="cad-group-label">PCB Board Size (mm)</div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
                  {[
                    ['100×85', 100, 85],
                    ['Uno (68.6×53.4)', 68.6, 53.4],
                    ['50×50', 50, 50],
                    ['160×100', 160, 100],
                  ].map(([lbl, bw, bh]) => (
                    <button
                      key={String(lbl)}
                      className="cad-tbtn"
                      style={{ height: 22, padding: '0 6px', fontSize: 'calc(10.5px * var(--ui-font-scale, 1))' }}
                      onClick={() =>
                        updateProject((p) => ({
                          ...p,
                          pcb: { ...p.pcb, board: { widthMm: Number(bw), heightMm: Number(bh) } },
                        }))
                      }
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <table className="cad-prop-table">
                  <tbody>
                    <tr>
                      <td>Width (mm)</td>
                      <td>
                        <input
                          type="number"
                          min={10}
                          max={500}
                          className="cad-input"
                          style={{ width: '100%' }}
                          value={project.pcb.board.widthMm}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            if (!Number.isFinite(raw)) return;
                            updateProject((p) => ({
                              ...p,
                              pcb: {
                                ...p.pcb,
                                board: { ...p.pcb.board, widthMm: Math.max(10, Math.min(500, raw)) },
                              },
                            }));
                          }}
                        />
                      </td>
                    </tr>
                    <tr>
                      <td>Height (mm)</td>
                      <td>
                        <input
                          type="number"
                          min={10}
                          max={500}
                          className="cad-input"
                          style={{ width: '100%' }}
                          value={project.pcb.board.heightMm}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            if (!Number.isFinite(raw)) return;
                            updateProject((p) => ({
                              ...p,
                              pcb: {
                                ...p.pcb,
                                board: {
                                  ...p.pcb.board,
                                  heightMm: Math.max(10, Math.min(500, raw)),
                                },
                              },
                            }));
                          }}
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </>
            )}
              </div>
            </aside>
          </>
        )}

        {/* Right Panel 4: Pinout & Board Reference */}
        {openRightPanels.pinout && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('pinout', e)}
              title="Drag to resize Pinout panel"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.pinout, minWidth: 210 }}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Compass size={12} /> PINOUT GUIDE
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse Pinout Guide"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, pinout: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(() => {
                  const targetComp =
                    selectedComp ??
                    project.components.find((c) => COMPONENT_LIBRARY[c.kind]?.category === 'MCU') ??
                    project.components[0] ??
                    null;
                  if (!targetComp) {
                    return (
                      <div style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                        Place or select a board/component to inspect its pins and live voltages.
                      </div>
                    );
                  }
                  const def = COMPONENT_LIBRARY[targetComp.kind];
                  return (
                    <>
                      <div style={{ padding: '6px 8px', borderRadius: 4, background: 'var(--bg-dock)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontWeight: 600, fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>
                          {targetComp.refDes} · {def?.name ?? targetComp.kind}
                        </div>
                        <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginTop: 2 }}>
                          {def?.pins.length ?? 0} pins · Rotation {targetComp.rotation}°
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {(def?.pins ?? []).map((pin) => {
                          const pinKey = `${targetComp.id}:${pin.id}`;
                          const net = nets.find((n) => n.pins.some((p) => p.componentId === targetComp.id && p.pinId === pin.id));
                          const v = sim.pinVoltages?.[pinKey] ?? (net ? sim.netVoltages[net.name] : undefined);
                          return (
                            <div
                              key={pin.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 6,
                                padding: '4px 7px',
                                borderRadius: 4,
                                background: 'var(--bg-header)',
                                border: '1px solid var(--border-subtle)',
                                fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                <span style={{ fontFamily: 'var(--mono)', fontWeight: 600, color: 'var(--text-bright)' }}>
                                  {pin.name}
                                </span>
                                <span style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                                  {pin.direction}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                <span style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: net ? 'var(--accent)' : 'var(--text-dim)', fontFamily: 'var(--mono)' }}>
                                  {net ? net.name : 'NC'}
                                </span>
                                {v !== undefined && (
                                  <span style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', fontFamily: 'var(--mono)', color: 'var(--text-bright)', fontWeight: 600 }}>
                                    {v.toFixed(2)}V
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {def?.category === 'MCU' && (() => {
                        const syncItems = analyzeCodeToSchematicSync(currentFw.code, targetComp, nets);
                        if (syncItems.length === 0) return null;
                        return (
                          <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-dim)' }}>
                              CODE ↔ SCHEMATIC PIN SYNC
                            </div>
                            {syncItems.map((si) => {
                              const status =
                                si.usedInCode && si.wiredInSchematic
                                  ? 'Synced'
                                  : si.usedInCode
                                  ? 'Unwired in .sch'
                                  : 'Unused in code';
                              const col =
                                si.usedInCode && si.wiredInSchematic
                                  ? 'var(--green)'
                                  : si.usedInCode
                                  ? 'var(--amber)'
                                  : 'var(--text-dim)';
                              return (
                                <div
                                  key={si.pinId}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    padding: '3px 7px',
                                    borderRadius: 3,
                                    background: 'var(--bg-dock)',
                                    border: '1px solid var(--border-subtle)',
                                    fontSize: 'calc(10.5px * var(--ui-font-scale, 1))',
                                    fontFamily: 'var(--mono)',
                                  }}
                                >
                                  <span style={{ color: 'var(--text-bright)' }}>{si.pinName}</span>
                                  <span style={{ color: col, fontWeight: 600 }}>{status}</span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </>
                  );
                })()}
              </div>
            </aside>
          </>
        )}

        {/* Right Panel 5: DRC & Netlist Inspector */}
        {openRightPanels.drc && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('drc', e)}
              title="Drag to resize DRC & Netlist panel"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.drc, minWidth: 210 }}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <ShieldCheck size={12} /> DRC &amp; NETLIST
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse DRC & Netlist"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, drc: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <div style={{ padding: '6px 8px', borderRadius: 4, background: 'var(--bg-dock)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>PCB DRC Errors</div>
                    <div style={{ fontSize: 'calc(14px * var(--ui-font-scale, 1))', fontWeight: 700, color: drcViolations.length > 0 ? 'var(--danger)' : 'var(--accent)' }}>
                      {drcViolations.length}
                    </div>
                  </div>
                  <div style={{ padding: '6px 8px', borderRadius: 4, background: 'var(--bg-dock)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>Unrouted Nets</div>
                    <div style={{ fontSize: 'calc(14px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-bright)' }}>
                      {ratsnest.length}
                    </div>
                  </div>
                </div>

                {drcViolations.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--danger)' }}>DRC VIOLATIONS</div>
                    {drcViolations.slice(0, 12).map((v, idx) => (
                      <div
                        key={idx}
                        style={{
                          fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                          padding: '5px 7px',
                          borderRadius: 4,
                          background: 'var(--bg-header)',
                          border: '1px solid var(--danger)',
                          color: 'var(--text)',
                        }}
                      >
                        {v.message}
                      </div>
                    ))}
                  </div>
                )}

                {safetyIssues.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--amber)', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <AlertTriangle size={11} /> CIRCUIT SAFETY DOCTOR ({safetyIssues.length})
                    </div>
                    {safetyIssues.map((issue) => (
                      <div
                        key={issue.id}
                        style={{
                          fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                          padding: '6px 8px',
                          borderRadius: 4,
                          background: 'var(--bg-header)',
                          border: `1px solid ${issue.severity === 'error' ? 'var(--red)' : issue.severity === 'warning' ? 'var(--amber)' : 'var(--border)'}`,
                          color: 'var(--text)',
                        }}
                      >
                        <div style={{ fontWeight: 600, color: issue.severity === 'error' ? 'var(--red)' : issue.severity === 'warning' ? 'var(--amber)' : 'var(--text-bright)' }}>
                          {issue.title}
                        </div>
                        <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginTop: 2, lineHeight: 1.4 }}>
                          {issue.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <GitBranch size={11} /> ACTIVE NETS ({nets.length})
                    </div>
                    <button
                      className="cad-tbtn"
                      style={{ height: 22, padding: '0 7px', fontSize: 'calc(10.5px * var(--ui-font-scale, 1))' }}
                      disabled={project.wires.length === 0}
                      onClick={handleAutoColorizeWires}
                      title="Color-code wires automatically (Red=5V, Slate=GND, Amber=Bus, Blue=GPIO)"
                    >
                      Auto-Color Wires
                    </button>
                  </div>
                  {nets.length === 0 ? (
                    <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                      No connected nets yet. Use the Wire tool (W) to connect pins.
                    </div>
                  ) : (
                    nets.map((n) => (
                      <div
                        key={n.name}
                        style={{
                          padding: '5px 7px',
                          borderRadius: 4,
                          background: 'var(--bg-header)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, color: 'var(--text-bright)' }}>
                          <span style={{ fontFamily: 'var(--mono)' }}>{n.name}</span>
                          <span style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>{n.pins.length} pins</span>
                        </div>
                        <div style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginTop: 2, fontFamily: 'var(--mono)' }}>
                          {n.pins
                            .map((p) => `${p.refDes}.${p.pinName}`)
                            .join(' · ')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </aside>
          </>
        )}

        {/* Right Panel 6: Power & Signal Analyzer */}
        {openRightPanels.analyzer && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('analyzer', e)}
              title="Drag to resize Analyzer panel"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.analyzer, minWidth: 210 }}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <BarChart3 size={12} /> SIGNAL ANALYZER
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse Signal Analyzer"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, analyzer: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <div style={{ padding: '6px 8px', borderRadius: 4, background: 'var(--bg-dock)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>Sim Time</div>
                    <div style={{ fontSize: 'calc(13px * var(--ui-font-scale, 1))', fontWeight: 700, fontFamily: 'var(--mono)', color: 'var(--text-bright)' }}>
                      {sim.simTimeMs} ms
                    </div>
                  </div>
                  <div style={{ padding: '6px 8px', borderRadius: 4, background: 'var(--bg-dock)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: 'calc(10px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>Total Power</div>
                    <div style={{ fontSize: 'calc(13px * var(--ui-font-scale, 1))', fontWeight: 700, fontFamily: 'var(--mono)', color: 'var(--accent)' }}>
                      {Object.values(sim.componentPowerMw).reduce((a, b) => a + b, 0).toFixed(1)} mW
                    </div>
                  </div>
                </div>

                {(() => {
                  const totalMw = Object.values(sim.componentPowerMw).reduce((a, b) => a + b, 0);
                  const estMa = totalMw / 5.0;
                  const fmtHrs = (mah: number) =>
                    estMa > 0.1 ? `${(mah / estMa).toFixed(1)} hrs` : '—';
                  return (
                    <div style={{ padding: '7px 9px', borderRadius: 4, background: 'var(--bg-dock)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', fontWeight: 600, color: 'var(--text-bright)', marginBottom: 4 }}>
                        <span>Battery Runtime Estimator</span>
                        <span style={{ fontFamily: 'var(--mono)', color: 'var(--text-dim)' }}>{estMa.toFixed(1)} mA @ 5V</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, fontSize: 'calc(10px * var(--ui-font-scale, 1))', fontFamily: 'var(--mono)' }}>
                        <div>9V (500mAh): <strong>{fmtHrs(500)}</strong></div>
                        <div>4×AA (2400): <strong>{fmtHrs(2400)}</strong></div>
                        <div>18650 (2600): <strong>{fmtHrs(2600)}</strong></div>
                      </div>
                    </div>
                  );
                })()}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-dim)' }}>
                    PINNED PROBES ({pinnedProbes.length})
                  </div>
                  <button
                    className="cad-tbtn"
                    style={{ height: 22, fontSize: 'calc(10.5px * var(--ui-font-scale, 1))' }}
                    onClick={() => setPinnedProbes([])}
                    disabled={pinnedProbes.length === 0}
                  >
                    Clear Probes
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {pinnedProbes.length === 0 ? (
                    <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                      Select the Probe tool (P) and click any pin on the schematic to monitor its voltage here.
                    </div>
                  ) : (
                    pinnedProbes.map((probe) => (
                      <div
                        key={probe.label}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '5px 7px',
                          borderRadius: 4,
                          background: 'var(--bg-header)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                          fontFamily: 'var(--mono)',
                        }}
                      >
                        <span style={{ color: 'var(--text-bright)' }}>{probe.label}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <button
                            className={`cad-tbtn ${probe.trigger && probe.trigger !== 'none' ? 'active' : ''}`}
                            style={{ height: 18, padding: '0 5px', fontSize: 'calc(9.5px * var(--ui-font-scale, 1))' }}
                            title="Cycle Breakpoint Trigger (Off -> Pause on HIGH -> Pause on LOW)"
                            onClick={() =>
                              setPinnedProbes((prev) =>
                                prev.map((p) =>
                                  p.label === probe.label
                                    ? {
                                        ...p,
                                        trigger:
                                          p.trigger === 'high'
                                            ? 'low'
                                            : p.trigger === 'low'
                                            ? 'none'
                                            : 'high',
                                      }
                                    : p
                                )
                              )
                            }
                          >
                            {probe.trigger === 'high' ? 'BP:HI' : probe.trigger === 'low' ? 'BP:LO' : 'BP'}
                          </button>
                          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                            {probe.lastV !== undefined ? `${probe.lastV.toFixed(2)} V` : '—'}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-dim)' }}>
                    COMPONENT TELEMETRY
                  </div>
                  {project.components.map((c) => {
                    const blown = sim.blownComponents?.[c.id];
                    const led = sim.ledBrightness[c.id];
                    const buzzer = sim.buzzerActive[c.id];
                    const motor = sim.motorSpeed[c.id];
                    const statusText = blown
                      ? blown
                      : led !== undefined
                        ? `Brightness ${(led * 100).toFixed(0)}%`
                        : buzzer !== undefined
                        ? buzzer
                          ? 'Active'
                          : 'Silent'
                        : motor !== undefined
                        ? `${motor.toFixed(0)} RPM`
                        : `${c.props.value ?? COMPONENT_LIBRARY[c.kind]?.category ?? 'Part'}`;
                    return (
                      <div
                        key={c.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          padding: '6px 9px',
                          borderRadius: 5,
                          background: 'var(--bg-header)',
                          border: blown ? '1px solid rgba(239, 68, 68, 0.55)' : '1px solid var(--border-subtle)',
                          fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>{c.refDes}</span>
                          {blown ? (
                            <span
                              style={{
                                fontSize: 'calc(10px * var(--ui-font-scale, 1))',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: 'rgba(239, 68, 68, 0.16)',
                                color: '#ef4444',
                                letterSpacing: '0.03em',
                              }}
                            >
                              BLOWN
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-dim)', fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
                              {statusText}
                            </span>
                          )}
                        </div>
                        {blown && (
                          <div
                            style={{
                              fontSize: 'calc(10.5px * var(--ui-font-scale, 1))',
                              color: 'var(--text-dim)',
                              lineHeight: 1.35,
                            }}
                          >
                            {blown}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>
          </>
        )}

        {/* Right Panel 7: Bill of Materials (BOM) */}
        {openRightPanels.bom && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('bom', e)}
              title="Drag to resize BOM panel"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.bom, minWidth: 220 }}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Package size={12} /> BILL OF MATERIALS
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse BOM"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, bom: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(() => {
                  const grouped = new Map<string, { name: string; footprint: string; refs: string[]; value: string }>();
                  for (const c of project.components) {
                    const def = COMPONENT_LIBRARY[c.kind];
                    const val = String(c.props.resistanceOhms ? `${c.props.resistanceOhms}Ω` : c.props.capacitanceUf ? `${c.props.capacitanceUf}µF` : c.props.value ?? '');
                    const key = `${c.kind}::${val}`;
                    const existing = grouped.get(key);
                    if (existing) existing.refs.push(c.refDes);
                    else {
                      grouped.set(key, {
                        name: def?.name ?? c.kind,
                        footprint: def?.footprint?.name ?? 'Custom',
                        refs: [c.refDes],
                        value: val,
                      });
                    }
                  }
                  const rows = Array.from(grouped.values());
                  return (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          {project.components.length} parts · {rows.length} unique
                        </span>
                        <button
                          className="cad-tbtn"
                          style={{ height: 24, fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}
                          onClick={() => {
                            const csv = ['Qty,Part,Value,Footprint,Designators']
                              .concat(
                                rows.map(
                                  (r) => `${r.refs.length},"${r.name}","${r.value}","${r.footprint}","${r.refs.join(' ')}"`
                                )
                              )
                              .join('\n');
                            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${project.name.replace(/\s+/g, '_')}_BOM.csv`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                        >
                          <Download size={12} /> CSV
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {rows.length === 0 ? (
                          <div style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                            No components placed yet.
                          </div>
                        ) : (
                          rows.map((r, i) => (
                            <div
                              key={i}
                              style={{
                                padding: '6px 8px',
                                borderRadius: 5,
                                background: 'var(--bg-header)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 3,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <span style={{ fontWeight: 600, fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>
                                  {r.name}
                                </span>
                                <span style={{ fontWeight: 700, fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--accent)' }}>
                                  ×{r.refs.length}
                                </span>
                              </div>
                              <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', fontFamily: 'var(--mono)' }}>
                                {r.refs.join(', ')}{r.value ? ` · ${r.value}` : ''} · {r.footprint}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </aside>
          </>
        )}

        {/* Right Panel 8: Live Simulation Inputs & Sensor Deck */}
        {openRightPanels.inputs && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('inputs', e)}
              title="Drag to resize Live Inputs panel"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.inputs, minWidth: 220 }}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <SlidersHorizontal size={12} /> LIVE SIM INPUTS
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse Live Sim Inputs"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, inputs: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(() => {
                  const interactiveKinds = new Set<ComponentKind>([
                    'button',
                    'button_4pin',
                    'slide_switch',
                    'toggle_switch',
                    'dip_switch_4',
                    'clock_gen',
                    'potentiometer',
                    'ldr',
                    'thermistor_ntc',
                    'pir_sensor',
                    'ultrasonic',
                    'soil_moisture',
                    'gas_mq2',
                    'water_level',
                    'flex_sensor',
                    'sound_mic',
                    'rain_sensor',
                    'hall_sensor',
                    'ir_obstacle',
                    'tcrt5000',
                  ]);
                  const inputs = project.components.filter((c) => interactiveKinds.has(c.kind));
                  if (inputs.length === 0) {
                    return (
                      <div style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', lineHeight: 1.45 }}>
                        Add buttons, switches, potentiometers, or sensors to control all live simulation inputs from one deck.
                      </div>
                    );
                  }
                  const updateProp = (id: string, key: string, val: string | number | boolean) => {
                    updateComponents((comps) =>
                      comps.map((c) => (c.id === id ? { ...c, props: { ...c.props, [key]: val } } : c))
                    );
                  };
                  return inputs.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: '7px 9px',
                        borderRadius: 5,
                        background: 'var(--bg-header)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 600, fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>
                          {c.refDes} · {COMPONENT_LIBRARY[c.kind]?.name}
                        </span>
                      </div>
                      {(c.kind === 'button' || c.kind === 'button_4pin') && (
                        <button
                          className={`cad-tbtn ${c.props.pressed ? 'active' : ''}`}
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={() => updateProp(c.id, 'pressed', !Boolean(c.props.pressed))}
                        >
                          {c.props.pressed ? 'Pressed (ON)' : 'Released (OFF)'}
                        </button>
                      )}
                      {(c.kind === 'slide_switch' || c.kind === 'toggle_switch') && (
                        <button
                          className={`cad-tbtn ${c.props.closed ? 'active' : ''}`}
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={() => updateProp(c.id, 'closed', !Boolean(c.props.closed))}
                        >
                          {c.props.closed ? 'Switched ON' : 'Switched OFF'}
                        </button>
                      )}
                      {c.kind === 'dip_switch_4' && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                          {[1, 2, 3, 4].map((ch) => {
                            const on = Boolean(c.props[`sw${ch}`]);
                            return (
                              <button
                                key={ch}
                                className={`cad-tbtn ${on ? 'active' : ''}`}
                                style={{ justifyContent: 'center', height: 24, padding: '0 4px' }}
                                onClick={() => updateProp(c.id, `sw${ch}`, !on)}
                              >
                                SW{ch}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {c.kind === 'clock_gen' && (
                        <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          Frequency ({Number(c.props.freqHz ?? 2)} Hz)
                          <input
                            type="range"
                            min={0.5}
                            max={20}
                            step={0.5}
                            style={{ width: '100%' }}
                            value={Number(c.props.freqHz ?? 2)}
                            onChange={(e) => updateProp(c.id, 'freqHz', Number(e.target.value))}
                          />
                        </label>
                      )}
                      {c.kind === 'potentiometer' && (
                        <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          Wiper ({Math.round(Number(c.props.wiper ?? 0.5) * 100)}%)
                          <input
                            type="range"
                            min={0.01}
                            max={0.99}
                            step={0.01}
                            style={{ width: '100%' }}
                            value={Number(c.props.wiper ?? 0.5)}
                            onChange={(e) => updateProp(c.id, 'wiper', Number(e.target.value))}
                          />
                        </label>
                      )}
                      {c.kind === 'ldr' && (
                        <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          Light Level ({Math.round(Number(c.props.lightLevel ?? 0.5) * 100)}%)
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            style={{ width: '100%' }}
                            value={Number(c.props.lightLevel ?? 0.5)}
                            onChange={(e) => updateProp(c.id, 'lightLevel', Number(e.target.value))}
                          />
                        </label>
                      )}
                      {c.kind === 'thermistor_ntc' && (
                        <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          Temperature ({Number(c.props.tempC ?? 25)} °C)
                          <input
                            type="range"
                            min={-10}
                            max={100}
                            step={1}
                            style={{ width: '100%' }}
                            value={Number(c.props.tempC ?? 25)}
                            onChange={(e) => updateProp(c.id, 'tempC', Number(e.target.value))}
                          />
                        </label>
                      )}
                      {(c.kind === 'pir_sensor' || c.kind === 'hall_sensor' || c.kind === 'ir_obstacle' || c.kind === 'tcrt5000') && (() => {
                        const propKey =
                          c.kind === 'pir_sensor'
                            ? 'motion'
                            : c.kind === 'hall_sensor'
                            ? 'magnet'
                            : c.kind === 'ir_obstacle'
                            ? 'obstacle'
                            : 'lineDetected';
                        const active = Boolean(c.props[propKey]);
                        return (
                          <button
                            className={`cad-tbtn ${active ? 'active' : ''}`}
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={() => updateProp(c.id, propKey, !active)}
                          >
                            {active ? 'Triggered (Active)' : 'Idle (Clear)'}
                          </button>
                        );
                      })()}
                      {(c.kind === 'water_level' || c.kind === 'sound_mic' || c.kind === 'rain_sensor') && (() => {
                        const propKey =
                          c.kind === 'water_level'
                            ? 'level'
                            : c.kind === 'sound_mic'
                            ? 'soundLevel'
                            : 'rainLevel';
                        const val = Number(c.props[propKey] ?? 30);
                        return (
                          <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                            Level ({val}%)
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              style={{ width: '100%' }}
                              value={val}
                              onChange={(e) => updateProp(c.id, propKey, Number(e.target.value))}
                            />
                          </label>
                        );
                      })()}
                      {c.kind === 'gas_mq2' && (
                        <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          Gas ({Number(c.props.ppm ?? 120)} ppm)
                          <input
                            type="range"
                            min={0}
                            max={1000}
                            step={10}
                            style={{ width: '100%' }}
                            value={Number(c.props.ppm ?? 120)}
                            onChange={(e) => updateProp(c.id, 'ppm', Number(e.target.value))}
                          />
                        </label>
                      )}
                      {c.kind === 'soil_moisture' && (
                        <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          Moisture ({Math.round(Number(c.props.moisture ?? 0.45) * 100)}%)
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            style={{ width: '100%' }}
                            value={Number(c.props.moisture ?? 0.45)}
                            onChange={(e) => updateProp(c.id, 'moisture', Number(e.target.value))}
                          />
                        </label>
                      )}
                      {c.kind === 'flex_sensor' && (
                        <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          Flex Angle ({Number(c.props.flexAngle ?? 0)}°)
                          <input
                            type="range"
                            min={0}
                            max={90}
                            step={1}
                            style={{ width: '100%' }}
                            value={Number(c.props.flexAngle ?? 0)}
                            onChange={(e) => updateProp(c.id, 'flexAngle', Number(e.target.value))}
                          />
                        </label>
                      )}
                      {c.kind === 'ultrasonic' && (
                        <label style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>
                          Distance ({Number(c.props.distanceCm ?? 42)} cm)
                          <input
                            type="range"
                            min={2}
                            max={400}
                            step={1}
                            style={{ width: '100%' }}
                            value={Number(c.props.distanceCm ?? 42)}
                            onChange={(e) => updateProp(c.id, 'distanceCm', Number(e.target.value))}
                          />
                        </label>
                      )}
                    </div>
                  ));
                })()}
              </div>
            </aside>
          </>
        )}

        {/* Right Panel 9: Engineering Notes & Pre-Fab Checklist */}
        {openRightPanels.notes && (
          <>
            <div
              className="cad-resize-v"
              onMouseDown={(e) => startResizeRightPanel('notes', e)}
              title="Drag to resize Design Notes panel"
            />
            <aside
              className="cad-dock-right"
              style={{ width: rightPanelWidths.notes, minWidth: 220 }}
            >
              <div className="cad-dock-header" style={{ padding: '0 8px', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <ClipboardCheck size={12} /> DESIGN NOTES
                </span>
                <button
                  className="cad-tbtn"
                  style={{ height: 22, padding: '0 5px' }}
                  title="Collapse Design Notes"
                  onClick={() => setOpenRightPanels((p) => ({ ...p, notes: false }))}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="cad-dock-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-dim)' }}>
                  PRE-FABRICATION CHECKLIST
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {[
                    ['vcc_gnd', 'Verify 3.3V / 5V rails & common GND'],
                    ['led_res', 'Check current-limiting resistors on LEDs'],
                    ['drc_clean', 'Resolve all PCB DRC & unrouted nets'],
                    ['fw_tested', 'Verify firmware & sensor thresholds'],
                  ].map(([key, label]) => {
                    const checked = Boolean(reviewChecklist[key]);
                    return (
                      <label
                        key={key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '5px 8px',
                          borderRadius: 4,
                          background: 'var(--bg-header)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
                          color: checked ? 'var(--text-dim)' : 'var(--text)',
                          textDecoration: checked ? 'line-through' : 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = { ...reviewChecklist, [key]: e.target.checked };
                            setReviewChecklist(next);
                            try {
                              localStorage.setItem('cf_reviewChecklist', JSON.stringify(next));
                            } catch {
                              // ignore
                            }
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>

                <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-dim)', marginTop: 2 }}>
                  ENGINEERING SCRATCHPAD
                </div>
                <textarea
                  className="cad-input"
                  style={{
                    width: '100%',
                    flex: 1,
                    minHeight: 160,
                    resize: 'vertical',
                    fontFamily: 'var(--font)',
                    fontSize: 'calc(12px * var(--ui-font-scale, 1))',
                    lineHeight: 1.45,
                    padding: 8,
                  }}
                  placeholder="Write pin assignments, voltage budget notes, or revision reminders..."
                  value={designNotes}
                  onChange={(e) => {
                    setDesignNotes(e.target.value);
                    try {
                      localStorage.setItem('cf_designNotes', e.target.value);
                    } catch {
                      // ignore
                    }
                  }}
                />
              </div>
            </aside>
          </>
        )}

        {/* Rightmost Vertical Category Rail (matches Left Tool Strip) */}
        <aside
          className="adobe-tool-rail"
          style={{ borderRight: 'none', borderLeft: '1px solid var(--border)' }}
        >
          <button
            className={`adobe-tool-icon ${openRightPanels.components ? 'active' : ''}`}
            title="Components & Parts Library"
            onClick={() => setOpenRightPanels((p) => ({ ...p, components: !p.components }))}
          >
            <Cpu size={15} />
          </button>
          <button
            className={`adobe-tool-icon ${openRightPanels.code ? 'active' : ''}`}
            title="Code Editor"
            onClick={() => setOpenRightPanels((p) => ({ ...p, code: !p.code }))}
          >
            <Code2 size={15} />
          </button>
          <button
            className={`adobe-tool-icon ${openRightPanels.properties ? 'active' : ''}`}
            title="Properties Inspector"
            onClick={() => setOpenRightPanels((p) => ({ ...p, properties: !p.properties }))}
          >
            <ListChecks size={15} />
          </button>
          <div className="adobe-tool-sep" />
          <button
            className={`adobe-tool-icon ${openRightPanels.pinout ? 'active' : ''}`}
            title="Pinout & Board Guide"
            onClick={() => setOpenRightPanels((p) => ({ ...p, pinout: !p.pinout }))}
          >
            <Compass size={15} />
          </button>
          <button
            className={`adobe-tool-icon ${openRightPanels.drc ? 'active' : ''}`}
            title="DRC & Netlist Inspector"
            onClick={() => setOpenRightPanels((p) => ({ ...p, drc: !p.drc }))}
          >
            <ShieldCheck size={15} />
          </button>
          <button
            className={`adobe-tool-icon ${openRightPanels.analyzer ? 'active' : ''}`}
            title="Power & Signal Analyzer"
            onClick={() => setOpenRightPanels((p) => ({ ...p, analyzer: !p.analyzer }))}
          >
            <BarChart3 size={15} />
          </button>
          <div className="adobe-tool-sep" />
          <button
            className={`adobe-tool-icon ${openRightPanels.bom ? 'active' : ''}`}
            title="Bill of Materials (BOM)"
            onClick={() => setOpenRightPanels((p) => ({ ...p, bom: !p.bom }))}
          >
            <Package size={15} />
          </button>
          <button
            className={`adobe-tool-icon ${openRightPanels.inputs ? 'active' : ''}`}
            title="Live Simulation Inputs & Sensor Deck"
            onClick={() => setOpenRightPanels((p) => ({ ...p, inputs: !p.inputs }))}
          >
            <SlidersHorizontal size={15} />
          </button>
          <button
            className={`adobe-tool-icon ${openRightPanels.notes ? 'active' : ''}`}
            title="Design Notes & Pre-Fab Checklist"
            onClick={() => setOpenRightPanels((p) => ({ ...p, notes: !p.notes }))}
          >
            <ClipboardCheck size={15} />
          </button>
          {(openRightPanels.components ||
            openRightPanels.code ||
            openRightPanels.properties ||
            openRightPanels.pinout ||
            openRightPanels.drc ||
            openRightPanels.analyzer ||
            openRightPanels.bom ||
            openRightPanels.inputs ||
            openRightPanels.notes) && (
            <>
              <div className="adobe-tool-sep" />
              <button
                className="adobe-tool-icon"
                title="Collapse All Right Panels"
                onClick={() =>
                  setOpenRightPanels({
                    components: false,
                    code: false,
                    properties: false,
                    pinout: false,
                    drc: false,
                    analyzer: false,
                    bom: false,
                    inputs: false,
                    notes: false,
                  })
                }
              >
                <PanelRightClose size={14} />
              </button>
            </>
          )}
        </aside>
      </div>

      {hoveredPartPopover && (
        <div
          key={hoveredPartPopover.kind}
          style={{
            position: 'fixed',
            top: hoveredPartPopover.top,
            left: hoveredPartPopover.left,
            width: 240,
            padding: '10px 12px',
            background: 'var(--bg-header)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.28)',
            zIndex: 400,
            pointerEvents: 'none',
            animation: 'fadeSlideUp 0.14s ease-out',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <ComponentPreview kind={hoveredPartPopover.kind} width={34} height={24} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-bright)', lineHeight: 1.25 }}>
                {COMPONENT_LIBRARY[hoveredPartPopover.kind].name}
              </div>
              <div style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--accent)', fontFamily: 'var(--mono)' }}>
                {COMPONENT_LIBRARY[hoveredPartPopover.kind].prefix} · {COMPONENT_LIBRARY[hoveredPartPopover.kind].category}
              </div>
            </div>
          </div>
          <div style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', lineHeight: 1.45, color: 'var(--text)' }}>
            {getPlacementHint(hoveredPartPopover.kind)}
          </div>
        </div>
      )}

      {/* Clean Light Status Bar */}
      <footer className="cad-statusbar">
        <div className="cad-status-group">
          {viewMode === 'schematic' ? (
            <>
              <span>
                XY: ({schCursor.pt.x}, {schCursor.pt.y})
              </span>
              <span>Zoom: {Math.round(schCursor.zoom * 100)}%</span>
            </>
          ) : viewMode === 'pcb' ? (
            <>
              <span>
                Pos: {pcbCursor.pt.x.toFixed(1)}mm, {pcbCursor.pt.y.toFixed(1)}mm
              </span>
              <span>Layer: {activeLayer}</span>
              <span>
                Board: {project.pcb.board.widthMm}×{project.pcb.board.heightMm}mm
              </span>
            </>
          ) : (
            <span>firmware/sketch.ino</span>
          )}
          {statusNotice && <span style={{ color: 'var(--green)' }}>{statusNotice}</span>}
        </div>
        <div className="cad-status-group">
          {selectedIds.length > 1 && <span>Selected: {selectedIds.length}</span>}
          <span>Nets: {nets.length}</span>
          <span>DRC: {drcViolations.length}</span>
          <span>{sim.running ? 'SIM: RUNNING' : 'SIM: PAUSED'}</span>
        </div>
      </footer>

      {explorerMenu && (
        <div
          className="cad-menu-dropdown"
          style={{ position: 'fixed', left: explorerMenu.x, top: explorerMenu.y, zIndex: 90, minWidth: 190 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="cad-menu-action"
            onClick={() => {
              if (explorerMenu.type === 'sheet') handleSwitchSheet(explorerMenu.id, explorerMenu.mode ?? 'schematic');
              else openEditorTab(`fw:${explorerMenu.id}`);
              setExplorerMenu(null);
            }}
          >
            <span>Open</span>
          </button>
          <button
            className="cad-menu-action"
            onClick={() => {
              if (explorerMenu.type === 'sheet') {
                const sh = sheets.find((s) => s.id === explorerMenu.id);
                if (sh) setRenamingItem({ type: 'sheet', id: sh.id, value: sh.name });
              } else {
                const fw = fwFiles.find((f) => f.id === explorerMenu.id);
                if (fw) setRenamingItem({ type: 'fw', id: fw.id, value: fw.name });
              }
              setExplorerMenu(null);
            }}
          >
            <span>Rename</span>
            <span className="cad-shortcut">F2 / Dbl-Click</span>
          </button>
          <button
            className="cad-menu-action"
            onClick={() => {
              if (explorerMenu.type === 'sheet') handleDuplicateSheet(explorerMenu.id);
              else handleDuplicateFirmware(explorerMenu.id);
              setExplorerMenu(null);
            }}
          >
            <span>Duplicate</span>
          </button>
          <button
            className="cad-menu-action"
            onClick={() => {
              let rel = '';
              if (explorerMenu.type === 'sheet') {
                const sh = sheets.find((s) => s.id === explorerMenu.id);
                if (sh) rel = explorerMenu.mode === 'pcb' ? `pcb\\${sh.name}.pcb` : `schematic\\${sh.name}.sch`;
              } else {
                const fw = fwFiles.find((f) => f.id === explorerMenu.id);
                if (fw) rel = `firmware\\${fw.name}`;
              }
              if (rel) {
                navigator.clipboard?.writeText(rel).catch(() => {});
                setStatusNotice(`Copied path: ${rel}`);
                window.setTimeout(() => setStatusNotice(null), 2000);
              }
              setExplorerMenu(null);
            }}
          >
            <span>Copy Relative Path</span>
          </button>
          {projectFolder && (
            <button
              className="cad-menu-action"
              onClick={() => {
                let rel = '';
                if (explorerMenu.type === 'sheet') {
                  const sh = sheets.find((s) => s.id === explorerMenu.id);
                  if (sh) rel = explorerMenu.mode === 'pcb' ? `pcb\\${sh.name}.pcb` : `schematic\\${sh.name}.sch`;
                } else {
                  const fw = fwFiles.find((f) => f.id === explorerMenu.id);
                  if (fw) rel = `firmware\\${fw.name}`;
                }
                if (rel) openFolderInOS(`${projectFolder}\\${rel}`);
                setExplorerMenu(null);
              }}
            >
              <span>Reveal in File Explorer</span>
            </button>
          )}
          <div className="cad-menu-sep" />
          <button
            className="cad-menu-action"
            style={{ color: 'var(--red)' }}
            onClick={() => {
              if (explorerMenu.type === 'sheet') handleDeleteSheet(explorerMenu.id);
              else handleDeleteFirmware(explorerMenu.id);
              setExplorerMenu(null);
            }}
          >
            <span>Delete</span>
          </button>
        </div>
      )}

      {/* Wire Right-Click Context Menu */}
      {wireMenu && (
        <div
          className="cad-context-menu"
          style={{ left: wireMenu.x, top: wireMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="cad-menu-action"
            onClick={() => {
              setWireDetails({ wire: wireMenu.wire, net: wireMenu.net });
              setWireMenu(null);
            }}
          >
            <span>Details</span>
          </button>
          <button
            className="cad-menu-action"
            onClick={() => {
              setSelectedId(wireMenu.wire.id);
              setWireMenu(null);
            }}
          >
            <span>Edit Color / Name / Direction</span>
          </button>
          <div className="cad-menu-sep" />
          <button
            className="cad-menu-action"
            style={{ color: 'var(--red)' }}
            onClick={() => {
              updateProject((p) => ({
                ...p,
                wires: p.wires.filter((w) => w.id !== wireMenu.wire.id),
              }));
              setSelectedId(null);
              setWireMenu(null);
            }}
          >
            <span>Delete Wire</span>
          </button>
        </div>
      )}

      {/* Full Connection Details Modal */}
      {wireDetails && (
        <div
          className={`cad-modal-backdrop ${wireDetailsClosing ? 'closing' : ''}`}
          onClick={() => {
            setWireDetailsClosing(true);
            window.setTimeout(() => {
              setWireDetails(null);
              setWireDetailsClosing(false);
            }, 170);
          }}
        >
          <div className="cad-modal" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="cad-dock-header">
              <span>Connection Details</span>
              <button
                className="cad-tbtn"
                onClick={() => {
                  setWireDetailsClosing(true);
                  window.setTimeout(() => {
                    setWireDetails(null);
                    setWireDetailsClosing(false);
                  }, 170);
                }}
              >
                Close
              </button>
            </div>
            <div className="cad-modal-body">
              <table className="cad-prop-table" style={{ marginBottom: 0 }}>
                <tbody>
                  <tr>
                    <td>Wire ID</td>
                    <td style={{ fontFamily: 'var(--mono)' }}>{wireDetails.wire.id}</td>
                  </tr>
                  <tr>
                    <td>Custom Name</td>
                    <td>{wireDetails.wire.name || '—'}</td>
                  </tr>
                  <tr>
                    <td>Electrical Net</td>
                    <td>
                      <strong>{wireDetails.net?.name || 'Floating / Unconnected'}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>Live Voltage</td>
                    <td style={{ fontFamily: 'var(--mono)' }}>
                      {wireDetails.net && sim.netVoltages[wireDetails.net.name] !== undefined
                        ? `${sim.netVoltages[wireDetails.net.name].toFixed(3)} V`
                        : 'Not simulating'}
                    </td>
                  </tr>
                  <tr>
                    <td>Color</td>
                    <td>
                      <span
                        style={{
                          display: 'inline-block',
                          width: 12,
                          height: 12,
                          borderRadius: 2,
                          background: wireDetails.wire.color || '#475569',
                          verticalAlign: 'middle',
                          marginRight: 6,
                        }}
                      />
                      {wireDetails.wire.color || '#475569'}
                    </td>
                  </tr>
                  <tr>
                    <td>Direction</td>
                    <td>{wireDetails.wire.direction ?? 'none'}</td>
                  </tr>
                  <tr>
                    <td>Connected Pins</td>
                    <td style={{ fontFamily: 'var(--mono)' }}>
                      {wireDetails.net
                        ? wireDetails.net.pins.map((p) => `${p.refDes}.${p.pinId}`).join(', ')
                        : 'None'}
                    </td>
                  </tr>
                  <tr>
                    <td>Waypoints ({wireDetails.wire.points.length})</td>
                    <td style={{ fontFamily: 'var(--mono)' }}>
                      {wireDetails.wire.points.map((pt) => `(${pt.x},${pt.y})`).join(' → ')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {settingsModal}
      {updateModal}
      {aboutModal}
      {guideModal}

      {/* Gerber Export Modal */}
      {gerberBundle && (
        <div
          className={`cad-modal-backdrop ${gerberClosing ? 'closing' : ''}`}
          onClick={() => {
            setGerberClosing(true);
            window.setTimeout(() => {
              setGerberBundle(null);
              setGerberClosing(false);
            }, 170);
          }}
        >
          <div className="cad-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cad-dock-header">
              <span>Export Gerber RS-274X & Excellon Drill</span>
              <button
                className="cad-tbtn"
                onClick={() => {
                  setGerberClosing(true);
                  window.setTimeout(() => {
                    setGerberBundle(null);
                    setGerberClosing(false);
                  }, 170);
                }}
              >
                Close
              </button>
            </div>
            <div className="cad-modal-body">
              {gerberSavedDir && (
                <div
                  style={{
                    fontSize: 'calc(11.5px * var(--ui-font-scale, 1))',
                    color: 'var(--green)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span>Written to: {gerberSavedDir}</span>
                  <button
                    className="cad-btn-secondary"
                    onClick={() => openFolderInOS(gerberSavedDir)}
                  >
                    Open Folder
                  </button>
                </div>
              )}
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {(Object.keys(gerberBundle) as Array<keyof GerberBundle>).map((fname) => (
                  <button
                    key={fname}
                    className={`cad-tbtn ${activeGerberFile === fname ? 'active' : ''}`}
                    style={{ border: '1px solid var(--border)' }}
                    onClick={() => setActiveGerberFile(fname)}
                  >
                    {fname}
                  </button>
                ))}
              </div>

              <pre
                className="cad-mono-log"
                style={{ maxHeight: 320, margin: 0, border: '1px solid var(--border)' }}
              >
                {gerberBundle[activeGerberFile]}
              </pre>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  className="cad-btn-primary"
                  onClick={() => downloadFile(activeGerberFile, gerberBundle[activeGerberFile])}
                >
                  Download {activeGerberFile}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {leaveConfirmAction && (
        <div className="cad-modal-backdrop" onClick={() => setLeaveConfirmAction(null)}>
          <div
            className="cad-modal"
            style={{ width: 420, maxWidth: '92vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cad-modal-header">
              <span>
                {dirty
                  ? `Save changes to ${project?.name ?? 'project'}?`
                  : sim.running
                  ? 'Stop simulation?'
                  : 'Leave project?'}
              </span>
              <button
                className="cad-tbtn"
                style={{ height: 22, padding: '0 6px' }}
                onClick={() => setLeaveConfirmAction(null)}
                title="Cancel"
              >
                <X size={13} />
              </button>
            </div>
            <div className="cad-modal-body" style={{ padding: '16px', gap: 14 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 'calc(13px * var(--ui-font-scale, 1))', color: 'var(--text-bright)', lineHeight: 1.45 }}>
                  {dirty
                    ? `Do you want to save the changes to "${project?.name ?? 'Untitled Project'}" before ${
                        leaveConfirmAction === 'app-close'
                          ? 'closing CirCAD'
                          : leaveConfirmAction === 'update-restart'
                          ? 'restarting to update'
                          : 'returning to Home'
                      }?`
                    : `Stop the running simulation and ${
                        leaveConfirmAction === 'app-close'
                          ? 'close CirCAD'
                          : leaveConfirmAction === 'update-restart'
                          ? 'restart to update'
                          : 'return to Home'
                      }?`}
                </div>
                <div style={{ fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', lineHeight: 1.45 }}>
                  {dirty ? "Your changes will be lost if you don't save them." : 'All project changes are already saved.'}
                  {sim.running ? ' The active simulation will be stopped.' : ''}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <button
                  className="cad-btn-secondary"
                  onClick={() => setLeaveConfirmAction(null)}
                >
                  Cancel
                </button>
                <button
                  className="cad-btn-secondary"
                  onClick={() => handleConfirmLeave(false)}
                >
                  {dirty ? "Don't Save" : 'Continue'}
                </button>
                {dirty && (
                  <button
                    className="cad-btn-primary"
                    onClick={() => handleConfirmLeave(true)}
                  >
                    {leaveConfirmAction === 'app-close'
                      ? 'Save & Exit'
                      : leaveConfirmAction === 'update-restart'
                      ? 'Save & Update'
                      : 'Save'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {exportModalOpen && (
        <div className="cad-modal-backdrop" onClick={() => setExportModalOpen(false)}>
          <div
            className="cad-modal"
            style={{ width: 440, maxWidth: '94vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cad-modal-header" style={{ padding: '12px 16px' }}>
              <span>Export Project</span>
              <button
                className="cad-tbtn"
                style={{ height: 24, padding: '0 6px' }}
                onClick={() => setExportModalOpen(false)}
              >
                <X size={13} />
              </button>
            </div>
            <div className="cad-modal-body" style={{ padding: 16, gap: 12 }}>
              <div style={{ padding: '10px 12px', borderRadius: 6, background: 'var(--bg-dock)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 'calc(13px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>
                  Export Project as PDF
                </div>
                <label style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  Project Name (PDF Title)
                  <input
                    className="cad-input"
                    value={pdfTitle}
                    onChange={(e) => setPdfTitle(e.target.value)}
                    placeholder={project.name}
                  />
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input type="checkbox" checked={pdfIncludeSch} onChange={(e) => setPdfIncludeSch(e.target.checked)} />
                    <span>Include Schematic Diagram (.sch — full extent)</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input type="checkbox" checked={pdfIncludePcb} onChange={(e) => setPdfIncludePcb(e.target.checked)} />
                    <span>Include PCB Layout (.pcb — full extent)</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input type="checkbox" checked={pdfIncludeCode} onChange={(e) => setPdfIncludeCode(e.target.checked)} />
                    <span>Include Firmware Code ({getProjectFirmwareFiles(project).length} files)</span>
                  </label>
                </div>
                <button
                  className="cad-btn-primary"
                  disabled={!pdfIncludeSch && !pdfIncludePcb && !pdfIncludeCode}
                  onClick={async () => {
                    setExportModalOpen(false);
                    await handleExportProjectPdf({
                      title: pdfTitle,
                      includeSch: pdfIncludeSch,
                      includePcb: pdfIncludePcb,
                      includeCode: pdfIncludeCode,
                    });
                  }}
                >
                  Export PDF
                </button>
              </div>

              <button
                className="cad-btn-secondary"
                style={{
                  textAlign: 'left',
                  padding: '12px 14px',
                  height: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 4,
                }}
                onClick={async () => {
                  setExportModalOpen(false);
                  await handleExportGerbers();
                }}
              >
                <span style={{ fontWeight: 700, fontSize: 'calc(13px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>
                  Export Gerber &amp; Drill Files (RS-274X)
                </span>
                <span style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', lineHeight: 1.4 }}>
                  Generates F.Cu, B.Cu, Mask, Silkscreen, Edge.Cuts, and Excellon drill files for PCB manufacturing.
                </span>
              </button>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  className="cad-btn-secondary"
                  style={{ height: 34 }}
                  onClick={() => {
                    const spice = exportSpiceNetlist(project, nets);
                    const blob = new Blob([spice], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${project.name.replace(/\s+/g, '_')}.cir`;
                    a.click();
                    URL.revokeObjectURL(url);
                    setExportModalOpen(false);
                    setStatusNotice('Exported SPICE Netlist (.cir)');
                    window.setTimeout(() => setStatusNotice(null), 2200);
                  }}
                >
                  Export SPICE (.cir)
                </button>
                <button
                  className="cad-btn-secondary"
                  style={{ height: 34 }}
                  onClick={() => {
                    const kicad = exportKicadSchematic(project);
                    const blob = new Blob([kicad], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${project.name.replace(/\s+/g, '_')}.kicad_sch`;
                    a.click();
                    URL.revokeObjectURL(url);
                    setExportModalOpen(false);
                    setStatusNotice('Exported KiCad Schematic (.kicad_sch)');
                    window.setTimeout(() => setStatusNotice(null), 2200);
                  }}
                >
                  Export KiCad (.kicad_sch)
                </button>
                <button
                  className="cad-btn-secondary"
                  style={{ height: 34 }}
                  onClick={() => {
                    const svg = exportSchematicSvg(project, nets, theme);
                    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${project.name.replace(/\s+/g, '_')}.svg`;
                    a.click();
                    URL.revokeObjectURL(url);
                    setExportModalOpen(false);
                    setStatusNotice('Exported Vector Schematic (.svg)');
                    window.setTimeout(() => setStatusNotice(null), 2200);
                  }}
                >
                  Export Vector SVG (.svg)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {cmdPaletteOpen && (() => {
        const actions: Array<{ label: string; hint?: string; run: () => void }> = [
          { label: sim.running ? 'Stop Simulation' : 'Start Simulation', hint: 'F5', run: toggleSimulation },
          { label: 'Step One Firmware Instruction', hint: 'Debug', run: handleStepSimulation },
          { label: schematicStyle === 'ieee' ? 'Switch to Realistic View' : 'Switch to IEEE Schematic Sheet', hint: 'View', run: () => { setViewMode('schematic'); setSchematicStyle((s) => (s === 'realistic' ? 'ieee' : 'realistic')); } },
          { label: pcb3D ? 'Switch to 2D PCB Layout' : 'Open 3D Isometric PCB View', hint: 'PCB', run: () => { setViewMode('pcb'); setPcb3D((v) => !v); } },
          { label: 'Auto-Route Unrouted PCB Nets', hint: `${ratsnest.length} nets`, run: () => { setViewMode('pcb'); handleAutoRoutePcb(); } },
          { label: 'Auto-Colorize Wires by Net', hint: 'Schematic', run: handleAutoColorizeWires },
          { label: showHeatmap ? 'Hide Current & Power Heatmap' : 'Show Current & Power Heatmap', hint: 'View', run: () => setShowHeatmap((v) => !v) },
          { label: 'Auto-Place Parts on Breadboard', hint: 'Schematic', run: handleAutoLayoutBreadboard },
          { label: 'Open User Guide & Feature Reference', hint: 'Help', run: () => setGuideOpen(true) },
          { label: 'Open Bench Multimeter (V / mA / Ω)', hint: 'Instrument', run: () => setMeterOpen(true) },
          { label: 'Export Project (PDF / Gerber / SPICE / KiCad / SVG)', hint: 'Export', run: () => setExportModalOpen(true) },
          { label: 'Save Project', hint: 'Ctrl+S', run: () => void handleSaveProject() },
          { label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode', hint: 'Theme', run: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) },
          { label: 'Open Preferences & Settings', hint: 'Settings', run: () => setSettingsOpen(true) },
          ...Object.entries(COMPONENT_LIBRARY).map(([k, def]) => ({
            label: `Add ${def.name}`,
            hint: def.category,
            run: () => {
              setViewMode('schematic');
              setSchTool('place');
              setPlacingKind(k as ComponentKind);
            },
          })),
        ];
        const q = cmdQuery.trim().toLowerCase();
        const filtered = (q ? actions.filter((a) => a.label.toLowerCase().includes(q) || (a.hint && a.hint.toLowerCase().includes(q))) : actions).slice(0, 14);
        return (
          <div className="cad-modal-backdrop" onClick={() => setCmdPaletteOpen(false)}>
            <div
              className="cad-modal"
              style={{ width: 520, maxWidth: '94vw', alignSelf: 'flex-start', marginTop: 64 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)', background: 'var(--bg-dock)' }}>
                <input
                  autoFocus
                  className="cad-input"
                  style={{ width: '100%' }}
                  placeholder="Type a command or component name (e.g. IEEE, 3D, resistor, ESP32)..."
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setCmdPaletteOpen(false);
                    else if (e.key === 'Enter' && filtered[0]) {
                      filtered[0].run();
                      setCmdPaletteOpen(false);
                    }
                  }}
                />
              </div>
              <div style={{ maxHeight: 340, overflowY: 'auto', padding: 4, display: 'flex', flexDirection: 'column', gap: 1 }}>
                {filtered.length === 0 ? (
                  <div style={{ padding: 14, textAlign: 'center', color: 'var(--text-dim)', fontSize: 'calc(12px * var(--ui-font-scale, 1))' }}>
                    No matching commands or parts
                  </div>
                ) : (
                  filtered.map((item, idx) => (
                    <button
                      key={`${item.label}-${idx}`}
                      className="cad-menu-action"
                      onClick={() => {
                        item.run();
                        setCmdPaletteOpen(false);
                      }}
                    >
                      <span>{item.label}</span>
                      {item.hint && <span className="cad-shortcut">{item.hint}</span>}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {meterOpen && (() => {
        const pinOptions = project.components.flatMap((c) => {
          const def = COMPONENT_LIBRARY[c.kind];
          return (def?.pins ?? []).map((p) => ({
            value: `${c.id}:${p.id}`,
            label: `${c.refDes}.${p.name}`,
            hint: def?.name,
          }));
        });
        const compOptions = project.components.map((c) => ({
          value: c.id,
          label: `${c.refDes} (${COMPONENT_LIBRARY[c.kind]?.name ?? c.kind})`,
        }));
        const vA = meterProbeA ? sim.pinVoltages?.[meterProbeA] : undefined;
        const vB = meterProbeB ? sim.pinVoltages?.[meterProbeB] : undefined;
        const netA = meterProbeA ? nets.find((n) => n.pins.some((p) => `${p.componentId}:${p.pinId}` === meterProbeA))?.name : undefined;
        const netB = meterProbeB ? nets.find((n) => n.pins.some((p) => `${p.componentId}:${p.pinId}` === meterProbeB))?.name : undefined;

        let displayVal = '0.00 V';
        let subInfo = 'Select Red (+) and Black (−) probes';
        if (meterMode === 'V') {
          if (vA !== undefined && vB !== undefined) {
            displayVal = `${(vA - vB).toFixed(2)} V`;
            subInfo = `V+ = ${vA.toFixed(2)}V · V− = ${vB.toFixed(2)}V`;
          } else if (vA !== undefined) {
            displayVal = `${vA.toFixed(2)} V`;
            subInfo = 'Referenced to 0V GND';
          } else {
            displayVal = sim.running ? '0.00 V' : 'PAUSED';
          }
        } else if (meterMode === 'R') {
          if (meterProbeA && meterProbeB) {
            if (netA && netB && netA === netB) {
              displayVal = '0.05 Ω · BEEP';
              subInfo = `Continuity on net ${netA}`;
            } else {
              displayVal = 'OL (Open)';
              subInfo = 'No direct continuity between probes';
            }
          } else {
            displayVal = 'OL';
          }
        } else {
          const targetCid = meterProbeA.split(':')[0] || selectedId || project.components[0]?.id || '';
          const ma = targetCid ? sim.componentCurrentsMa[targetCid] : undefined;
          displayVal = ma !== undefined ? `${ma.toFixed(2)} mA` : '0.00 mA';
          const cObj = project.components.find((c) => c.id === targetCid);
          subInfo = cObj ? `Branch current through ${cObj.refDes}` : 'Select a component';
        }

        return (
          <div className="cad-modal-backdrop" onClick={() => setMeterOpen(false)}>
            <div className="cad-modal" style={{ width: 420, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
              <div className="cad-modal-header" style={{ padding: '10px 14px' }}>
                <span>Bench Multimeter</span>
                <button className="cad-btn-secondary" onClick={() => setMeterOpen(false)}>
                  Close
                </button>
              </div>
              <div className="cad-modal-body" style={{ gap: 12 }}>
                <div style={{ padding: '12px 14px', borderRadius: 4, background: '#0e1714', border: '1px solid #264037', fontFamily: 'var(--mono)' }}>
                  <div style={{ fontSize: 'calc(22px * var(--ui-font-scale, 1))', fontWeight: 700, color: '#4ade80', letterSpacing: '0.03em' }}>
                    {displayVal}
                  </div>
                  <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: '#86efac', opacity: 0.85, marginTop: 2 }}>
                    {subInfo}
                  </div>
                </div>

                <div className="cad-segmented" style={{ width: '100%' }}>
                  {(
                    [
                      ['V', 'DC Volts (V)'],
                      ['mA', 'Current (mA)'],
                      ['R', 'Continuity (Ω)'],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      className={`cad-segmented-btn ${meterMode === m ? 'active' : ''}`}
                      style={{ flex: 1, justifyContent: 'center' }}
                      onClick={() => setMeterMode(m)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {meterMode === 'mA' ? (
                  <div>
                    <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginBottom: 4 }}>
                      Component Branch
                    </div>
                    <ThemedSelect
                      style={{ width: '100%' }}
                      value={meterProbeA.split(':')[0] || selectedId || ''}
                      placeholder="Select component..."
                      searchable
                      onChange={(val) => setMeterProbeA(val)}
                      options={compOptions}
                    />
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: '#ef4444', fontWeight: 600, marginBottom: 4 }}>
                        Red Probe (+)
                      </div>
                      <ThemedSelect
                        style={{ width: '100%' }}
                        value={meterProbeA}
                        placeholder="Select pin..."
                        searchable
                        onChange={(val) => setMeterProbeA(val)}
                        options={pinOptions}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', fontWeight: 600, marginBottom: 4 }}>
                        Black Probe (−)
                      </div>
                      <ThemedSelect
                        style={{ width: '100%' }}
                        value={meterProbeB}
                        placeholder="GND (0V)"
                        searchable
                        onChange={(val) => setMeterProbeB(val)}
                        options={pinOptions}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {calcOpen && (
        <div className="cad-modal-backdrop" onClick={() => setCalcOpen(false)}>
          <div
            className="cad-modal"
            style={{ width: 460, maxWidth: '94vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cad-modal-header" style={{ padding: '10px 14px' }}>
              <span>Engineering Calculators</span>
              <button className="cad-btn-secondary" onClick={() => setCalcOpen(false)}>
                Close
              </button>
            </div>
            <div className="cad-modal-body" style={{ gap: 12 }}>
              <div style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', fontWeight: 600, color: 'var(--accent)' }}>
                LED Series Resistor &amp; Ohm&apos;s Law
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <label style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
                  Vs (V)
                  <input
                    type="number"
                    className="cad-input"
                    style={{ width: '100%', marginTop: 3 }}
                    value={calcVs}
                    onChange={(e) => setCalcVs(Number(e.target.value))}
                  />
                </label>
                <label style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
                  Vf (V)
                  <input
                    type="number"
                    step={0.1}
                    className="cad-input"
                    style={{ width: '100%', marginTop: 3 }}
                    value={calcVf}
                    onChange={(e) => setCalcVf(Number(e.target.value))}
                  />
                </label>
                <label style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
                  If (mA)
                  <input
                    type="number"
                    className="cad-input"
                    style={{ width: '100%', marginTop: 3 }}
                    value={calcIfMa}
                    onChange={(e) => setCalcIfMa(Math.max(0.1, Number(e.target.value)))}
                  />
                </label>
              </div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', padding: '6px 8px', background: 'var(--bg-dock)', borderRadius: 4 }}>
                R = {(((calcVs - calcVf) / (calcIfMa / 1000)) || 0).toFixed(1)} Ω · P_R ={' '}
                {((Math.max(0, calcVs - calcVf) * calcIfMa)).toFixed(1)} mW
              </div>

              <div style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', fontWeight: 600, color: 'var(--accent)', marginTop: 4 }}>
                Voltage Divider &amp; RC Filter
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <label style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
                  R1 (Ω)
                  <input
                    type="number"
                    className="cad-input"
                    style={{ width: '100%', marginTop: 3 }}
                    value={calcR1}
                    onChange={(e) => setCalcR1(Math.max(1, Number(e.target.value)))}
                  />
                </label>
                <label style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
                  R2 (Ω)
                  <input
                    type="number"
                    className="cad-input"
                    style={{ width: '100%', marginTop: 3 }}
                    value={calcR2}
                    onChange={(e) => setCalcR2(Math.max(1, Number(e.target.value)))}
                  />
                </label>
                <label style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))' }}>
                  C (µF)
                  <input
                    type="number"
                    className="cad-input"
                    style={{ width: '100%', marginTop: 3 }}
                    value={calcCapUf}
                    onChange={(e) => setCalcCapUf(Math.max(0.001, Number(e.target.value)))}
                  />
                </label>
              </div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', padding: '6px 8px', background: 'var(--bg-dock)', borderRadius: 4 }}>
                Vout = {((calcVs * calcR2) / (calcR1 + calcR2)).toFixed(3)} V · τ ={' '}
                {(calcR1 * (calcCapUf * 1e-6) * 1000).toFixed(2)} ms · fc ={' '}
                {(1 / (2 * Math.PI * calcR1 * (calcCapUf * 1e-6))).toFixed(2)} Hz
              </div>
            </div>
          </div>
        </div>
      )}

      {bomOpen && (
        <div className="cad-modal-backdrop" onClick={() => setBomOpen(false)}>
          <div
            className="cad-modal"
            style={{ width: 560, maxWidth: '94vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cad-modal-header" style={{ padding: '10px 14px' }}>
              <span>Bill of Materials ({project.components.length} parts)</span>
              <button className="cad-btn-secondary" onClick={() => setBomOpen(false)}>
                Close
              </button>
            </div>
            <div className="cad-modal-body" style={{ gap: 10 }}>
              <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 4 }}>
                <table className="cad-prop-table" style={{ width: '100%' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-toolbar)', textAlign: 'left' }}>
                      <th style={{ padding: '6px 8px' }}>RefDes</th>
                      <th style={{ padding: '6px 8px' }}>Part</th>
                      <th style={{ padding: '6px 8px' }}>Value / Spec</th>
                    </tr>
                  </thead>
                  <tbody>
                    {project.components.map((c) => {
                      const val =
                        c.props.resistanceOhms !== undefined
                          ? `${c.props.resistanceOhms} Ω`
                          : c.props.capacitanceUf !== undefined
                          ? `${c.props.capacitanceUf} µF`
                          : c.props.inductanceMh !== undefined
                          ? `${c.props.inductanceMh} mH`
                          : c.props.color !== undefined
                          ? String(c.props.color)
                          : c.props.voltage !== undefined
                          ? `${c.props.voltage} V`
                          : '—';
                      return (
                        <tr key={c.id}>
                          <td style={{ padding: '5px 8px', fontFamily: 'var(--mono)' }}>{c.refDes}</td>
                          <td style={{ padding: '5px 8px' }}>{COMPONENT_LIBRARY[c.kind].name}</td>
                          <td style={{ padding: '5px 8px', fontFamily: 'var(--mono)' }}>{val}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  className="cad-btn-primary"
                  onClick={() => {
                    const csv = [
                      'RefDes,Part,Kind,Value',
                      ...project.components.map(
                        (c) =>
                          `${c.refDes},"${COMPONENT_LIBRARY[c.kind].name}",${c.kind},"${
                            c.props.resistanceOhms ?? c.props.capacitanceUf ?? c.props.color ?? ''
                          }"`
                      ),
                    ].join('\n');
                    downloadFile(`${project.name}_BOM.csv`, csv);
                  }}
                >
                  Export BOM CSV
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
