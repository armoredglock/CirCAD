# CirCAD

**Cross-platform Electronic Design Automation (EDA), Schematic Capture, Multi-MCU Circuit Simulator, and PCB Layout Studio** for **Windows**, **macOS**, and **Linux**.

---

## Features

- **20+ Realistic Microcontroller Boards & Breadboards**
  - Arduino Uno R3, Nano, Nano Every, Mega 2560, Leonardo, Pro Mini
  - ESP32 DevKit v1, ESP32-S3, ESP32-C3 SuperMini, ESP32-CAM, ESP8266 NodeMCU
  - Raspberry Pi Pico, Pico W, Raspberry Pi 4 Model B, Raspberry Pi 5
  - Teensy 4.1, STM32 BluePill & BlackPill, BBC micro:bit, ATtiny85
  - Solderless Breadboards (830-point MB-102, 400-point Half, 170-point Mini)
- **90+ Electronic Components, Sensors, Actuators & IR Modules**
  - Passives, Semiconductors, Logic Gates, IRF520 MOSFET & L298N Dual H-Bridge Drivers
  - Displays & Outputs: 16x2 I2C LCD, SSD1306 OLED, 8x8 LED Matrix, NeoPixel Ring, 7-Segment, Laser Diode, IR Transmitter, Solenoid, DC Fan, Water Pump, Peltier Cooler, Vibration Motor, Servo, Stepper
  - Sensors: Ultrasonic HC-SR04, DHT22, BMP280, MPU6050, BNO055 9-DOF IMU, NEO-6M GPS, TCS3200 Color, IR Obstacle (FC-51), TCRT5000 Line Tracker, 433MHz RF TX/RX, Sound Mic, Raindrop, Flex, Soil Moisture, MQ-2 Gas, HX711 Load Cell, RFID RC522
- **Real-Time Physics & Multi-MCU Simulation**
  - Modified Nodal Analysis (MNA) DC/transient solver for real voltage, current, and power calculations
  - Real `avr8js` ATmega328P instruction-level execution + multi-language behavioral MCU runner (`.ino`, `.py`, `.c`, `.cpp`)
  - Live current flow animation on both Schematic wires and PCB copper traces, Serial Monitor, Logic Scope, and Pinned Voltage Probes
- **PCB Layout & Manufacturing Export**
  - Dual-layer (`F.Cu` / `B.Cu`) routing, ratsnest airwires, Auto-Router, Design Rule Check (DRC), and RS-274X Gerber + Excellon drill export
- **IDE-Grade Workspace**
  - VS Code Dark+ and Light themes, customizable UI font size, resizable/collapsible side-by-side right dock panels (Components, Code Editor, Properties), per-design project folders, and automatic GitHub Release update checking.

---

## Development

### Prerequisites
- **Node.js** 20+ (22 LTS recommended)
- **npm** 10+

### Setup & Run
```bash
npm install
npm test
npm run dev
```

### Run Electron Desktop App
```bash
npm run desktop
```

### Build Production Installers
```bash
npm run package:win    # Windows (.exe NSIS installer & .zip)
npm run package:mac    # macOS (arm64 & x64 .dmg & .zip)
npm run package:linux  # Linux (.AppImage, .deb, .tar.gz)
```

---

## Automated GitHub Releases

Push a version tag (e.g. `v0.1.0`) to trigger [`.github/workflows/release.yml`](.github/workflows/release.yml), which tests and builds native installers for **Windows**, **macOS**, and **Linux** and publishes them to **GitHub Releases**.
