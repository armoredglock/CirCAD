export type Point = {
  x: number;
  y: number;
};

export type ComponentKind =
  // 20 Microcontroller Boards & Variants
  | 'arduino_uno'
  | 'arduino_uno_r4_minima'
  | 'arduino_uno_r4_wifi'
  | 'arduino_uno_r4_minima_in'
  | 'arduino_uno_r4_wifi_in'
  | 'arduino_nano'
  | 'arduino_nano_every'
  | 'arduino_mega'
  | 'arduino_leonardo'
  | 'arduino_pro_mini'
  | 'arduino_due'
  | 'esp32_devkit'
  | 'esp32_s3'
  | 'esp32_c3'
  | 'esp32_cam'
  | 'esp8266_nodemcu'
  | 'rpi_pico'
  | 'rpi_pico_w'
  | 'rpi_4'
  | 'rpi_5'
  | 'rpi_zero_2w'
  | 'stm32_bluepill'
  | 'stm32_blackpill'
  | 'stm32_nucleo'
  | 'teensy_41'
  | 'bbc_microbit'
  | 'attiny85'
  | 'arduino_nano_esp32'
  | 'seeed_xiao_esp32c3'
  | 'arduino_mkr_wifi1010'
  | 'flight_controller_f4'
  // Passives & Semiconductors (TinyCAD)
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'diode'
  | 'zener_diode'
  | 'potentiometer'
  | 'npn_transistor'
  | 'pnp_transistor'
  | 'nmos_fet'
  | 'opamp'
  | 'timer_555'
  | 'shift_reg_74hc595'
  | 'stepper_a4988'
  | 'logic_and'
  | 'logic_or'
  | 'logic_not'
  | 'crystal'
  | 'fuse'
  | 'relay'
  | 'vreg_7805'
  | 'optocoupler'
  | 'ssr_relay'
  // Outputs & Displays (Tinkercad / Wokwi)
  | 'led'
  | 'rgb_led'
  | 'neopixel_ring'
  | 'buzzer'
  | 'servo'
  | 'dc_motor'
  | 'esc_bldc'
  | 'bldc_motor'
  | 'stepper_motor'
  | 'seven_seg'
  | 'lcd_16x2'
  | 'oled_128x64'
  | 'led_matrix_8x8'
  | 'voltmeter'
  // Inputs & Sensors (Wokwi)
  | 'button'
  | 'button_4pin'
  | 'slide_switch'
  | 'toggle_switch'
  | 'dip_switch_4'
  | 'clock_gen'
  | 'ldr'
  | 'ultrasonic'
  | 'dht22'
  | 'pir_sensor'
  | 'ds1307_rtc'
  | 'mpu6050'
  | 'joystick'
  | 'rotary_encoder'
  | 'keypad_4x4'
  | 'sd_card'
  | 'rfid_rc522'
  | 'ir_receiver'
  | 'flame_sensor'
  | 'soil_moisture'
  | 'gas_mq2'
  | 'hx711_loadcell'
  | 'usb_ttl'
  | 'bmp280'
  | 'thermistor_ntc'
  | 'hall_sensor'
  | 'water_level'
  // IR, Optics, Additional Sensors & Actuators
  | 'ir_transmitter'
  | 'ir_obstacle'
  | 'tcrt5000'
  | 'laser_diode'
  | 'imu_bno055'
  | 'gps_neo6m'
  | 'rf_433_tx'
  | 'rf_433_rx'
  | 'sound_mic'
  | 'rain_sensor'
  | 'flex_sensor'
  | 'color_tcs3200'
  | 'solenoid'
  | 'vibration_motor'
  | 'fan_dc'
  | 'peltier'
  | 'pump_water'
  | 'mosfet_module'
  | 'l298n_driver'
  | 'ina219_current'
  | 'vl53l0x_tof'
  | 'lora_sx1278'
  | 'rc_receiver_ibus'
  | 'fpv_vtx_58g'
  // Power & Prototyping
  | 'vcc'
  | 'gnd'
  | 'battery_9v'
  | 'lipo_3s'
  | 'buck_lm2596'
  | 'pdb_drone'
  | 'net_label'
  | 'breadboard'
  | 'breadboard_half'
  | 'breadboard_mini';

export type PinDirection = 'io' | 'power' | 'ground' | 'passive' | 'input' | 'output';

export interface PinDef {
  id: string;
  name: string;
  dx: number;
  dy: number;
  side: 'left' | 'right' | 'top' | 'bottom';
  direction: PinDirection;
  avrPort?: string;
}

export interface PadDef {
  pinId: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  drillMm: number;
  shape: 'circle' | 'rect' | 'roundrect';
}

export interface FootprintDef {
  name: string;
  widthMm: number;
  heightMm: number;
  pads: PadDef[];
}

export interface ComponentDef {
  kind: ComponentKind;
  name: string;
  category: 'MCU' | 'Passive' | 'Semiconductor' | 'Output' | 'Input' | 'Sensor' | 'Power';
  prefix: string;
  width: number;
  height: number;
  pins: PinDef[];
  footprint: FootprintDef;
  defaultProps: Record<string, string | number | boolean>;
}

export interface SchematicComponent {
  id: string;
  refDes: string;
  kind: ComponentKind;
  x: number;
  y: number;
  rotation: number;
  props: Record<string, string | number | boolean>;
}

export interface Wire {
  id: string;
  points: Point[];
  name?: string;
  color?: string;
  direction?: 'none' | 'forward' | 'reverse';
}

export interface Net {
  name: string;
  pins: Array<{ componentId: string; refDes: string; pinId: string; pinName: string }>;
}

export type PcbLayer = 'F.Cu' | 'B.Cu';

export interface PcbFootprint {
  componentId: string;
  refDes: string;
  kind: ComponentKind;
  xMm: number;
  yMm: number;
  rotation: number;
}

export interface PcbTrace {
  id: string;
  netName: string;
  layer: PcbLayer;
  widthMm: number;
  points: Point[];
}

export interface PcbVia {
  id: string;
  netName: string;
  xMm: number;
  yMm: number;
  diameterMm: number;
  drillMm: number;
}

export interface BoardOutline {
  widthMm: number;
  heightMm: number;
}

export interface DrcViolation {
  id: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
  xMm?: number;
  yMm?: number;
}

export interface RatsnestLine {
  netName: string;
  from: Point;
  to: Point;
}

export interface SimulationSnapshot {
  running: boolean;
  simTimeMs: number;
  cycles: number;
  netVoltages: Record<string, number>;
  pinVoltages?: Record<string, number>;
  ledBrightness: Record<string, number>;
  blownComponents?: Record<string, string>;
  rgbColors: Record<string, { r: number; g: number; b: number }>;
  servoAngles: Record<string, number>;
  buzzerActive: Record<string, boolean>;
  motorSpeed: Record<string, number>;
  sevenSegMask: Record<string, number>; // bitmask a..g
  displayPowered: Record<string, boolean>;
  componentCurrentsMa: Record<string, number>;
  componentPowerMw: Record<string, number>;
  mcuPins: Record<string, Record<string, boolean>>;
  logicHistory: Array<{ t: number; pins: Record<string, boolean> }>;
  serialOutput: string[];
  mcuEngineLabel: string;
}

export type FirmwareLanguage = 'ino' | 'cpp' | 'python' | 'c';

export interface FirmwareFile {
  id: string;
  name: string;
  language: FirmwareLanguage;
  boardId?: string; // Component id (e.g. 'u1', 'u2')
  code: string;
}

export interface DesignSheet {
  id: string;
  name: string;
  components: SchematicComponent[];
  wires: Wire[];
  pcb: {
    board: BoardOutline;
    footprints: PcbFootprint[];
    traces: PcbTrace[];
    vias: PcbVia[];
  };
  code?: string;
  firmwareFiles?: FirmwareFile[];
}

export interface CircuitProject {
  name: string;
  code?: string;
  firmwareFiles?: FirmwareFile[];
  sheets?: DesignSheet[];
  activeSheetId?: string;
  components: SchematicComponent[];
  wires: Wire[];
  pcb: {
    board: BoardOutline;
    footprints: PcbFootprint[];
    traces: PcbTrace[];
    vias: PcbVia[];
  };
}
