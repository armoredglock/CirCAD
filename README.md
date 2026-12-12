# CirCAD

Desktop schematic capture, multi-MCU circuit simulator, and dual-layer PCB layout studio for **Windows**, **macOS**, and **Linux**.

[![Latest Release](https://img.shields.io/github/v/release/armoredglock/CirCAD?label=Release&color=007acc)](https://github.com/armoredglock/CirCAD/releases/latest)
[![License](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-2d2d2d)](#install)

---

## Install

Download the installer for your operating system from **[GitHub Releases](https://github.com/armoredglock/CirCAD/releases/latest)** — no Node.js or terminal setup required.

| Platform | Package | Notes |
| --- | --- | --- |
| **Windows (x64)** | `CirCAD-<version>-win-x64-Setup.exe` | Run the installer (or extract `CirCAD-<version>-win-x64-Setup.zip` for portable use). |
| **macOS (Apple Silicon / Intel)** | `CirCAD-<version>-mac-arm64.dmg` / `CirCAD-<version>-mac-x64.dmg` | Drag **CirCAD** into **Applications**. On first launch, right-click → **Open** if Gatekeeper prompts for an unsigned build. |
| **Linux (x64)** | `CirCAD-<version>-linux-x64.AppImage` / `.deb` | `chmod +x *.AppImage && ./CirCAD-*.AppImage`, or `sudo dpkg -i CirCAD-*.deb`. |

CirCAD checks `armoredglock/CirCAD` on startup (and via **Settings → GitHub Updates**) and prompts when a new release is published.

---

## Capabilities

- **Schematic & Breadboard Capture**
  - 20+ microcontroller boards (Arduino Uno/Nano/Mega/Leonardo/Pro Mini, ESP32/S3/C3/CAM, ESP8266, Raspberry Pi Pico/Pico W/4/5, Teensy 4.1, STM32 BluePill/BlackPill, micro:bit, ATtiny85) and 830/400/170-point solderless breadboards.
  - 90+ parts across passives, semiconductors, MOSFET/H-bridge drivers, IR/RF/laser modules, displays (16x2 LCD, SSD1306 OLED, 8x8 matrix, NeoPixel, 7-segment), sensors, and actuators.
  - Orthogonal drag-to-connect wiring, wire endpoint resizing, color-coded/named nets, lasso group move/delete, rotate (`R`), and horizontal mirror (`M`).

- **Circuit & Firmware Simulation**
  - Modified Nodal Analysis (MNA) solver computing node voltages, branch currents, and component power.
  - Instruction-level ATmega328P execution (`avr8js`) alongside `.ino`, `.py`, `.c`, and `.cpp` sketch support per design folder.
  - Live current-flow visualization on schematic wires and PCB traces, Serial Monitor, Logic Scope, and pinned voltage probes.

- **PCB Layout & Manufacturing**
  - Dual-layer (`F.Cu` / `B.Cu`) manual routing, ratsnest airwires, auto-router, Design Rule Check (DRC), and RS-274X Gerber + Excellon drill export.

---

## Shortcuts

| Action | Shortcut |
| --- | --- |
| Select / Exit Wire Mode | `V` / `Esc` |
| Wire Tool | `W` |
| Lasso Select | `L` |
| Voltage Probe | `P` |
| Rotate 90° | `R` |
| Mirror Horizontal | `M` |
| Duplicate / Delete | `Ctrl+D` / `Del` |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Y` |
| Save Project | `Ctrl+S` |

---

## Build from Source

```bash
npm install
npm test
npm run desktop        # Run Electron app in development
npm run package:win    # Build Windows installer (also package:mac / package:linux)
```
