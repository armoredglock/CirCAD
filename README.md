<div align="center">
  <img src="build/icon.png" alt="CirCAD Logo" width="84" height="84" />
  <h1>CirCAD</h1>
  <p>
    <strong>Free, offline schematic capture, multi-MCU circuit simulator, and dual-layer PCB layout studio</strong><br/>
    for Windows, macOS, and Linux.
  </p>
  <p>
    <a href="https://github.com/armoredglock/CirCAD/releases/latest">
      <img src="https://img.shields.io/github/v/release/armoredglock/CirCAD?label=Release&color=007acc" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-2d2d2d" alt="Platforms" />
    <img src="https://img.shields.io/badge/Price-100%25%20Free-16a34a" alt="100% Free" />
  </p>
</div>

<p align="center">
  <img src="docs/circad-workspace.png" alt="CirCAD v2.0.0 — Schematic & Simulation Workspace" width="100%" />
</p>

<p align="center">
  <img src="docs/circad-ui.png" alt="CirCAD v2.0.0 — Home & Board Configurator" width="100%" />
</p>

---

## Install

Download the installer for your operating system from **[GitHub Releases](https://github.com/armoredglock/CirCAD/releases/latest)** — no Node.js or terminal setup required.

| Platform | Package | Notes |
| --- | --- | --- |
| **Windows (x64)** | `CirCAD-<version>-win-x64-Setup.exe` | Run the installer (or extract `CirCAD-<version>-win-x64-portable.zip` for portable use). |
| **macOS (Intel / Apple Silicon)** | `CirCAD-<version>-mac-x64.dmg` / `CirCAD-<version>-mac-arm64.dmg` | Drag **CirCAD** into **Applications**. On first launch, right-click → **Open** if Gatekeeper prompts for an unsigned build. |
| **Linux (x64)** | `CirCAD-<version>-linux-x64.AppImage` / `.deb` | `chmod +x *.AppImage && ./CirCAD-*.AppImage`, or `sudo dpkg -i CirCAD-*.deb`. |

CirCAD checks `armoredglock/CirCAD` on startup (and via **Settings → GitHub Updates**) and prompts when a new release is published.

---

## Capabilities

- **Schematic & Breadboard Capture**
  - 20+ microcontroller boards (Arduino Uno R3/R4 Minima/R4 WiFi, Nano, Mega, Leonardo, Pro Mini, Due, ESP32/S3/C3/CAM, ESP8266, Raspberry Pi Pico/Pico W/4/5, Teensy 4.1, STM32 BluePill/BlackPill, micro:bit, ATtiny85) and 830/400/170-point solderless breadboards.
  - 90+ parts across passives, semiconductors, MOSFET/H-bridge drivers, IR/RF/laser modules, displays (16x2 LCD, SSD1306 OLED, 8x8 matrix, NeoPixel, 7-segment), sensors, and actuators.
  - Orthogonal drag-to-connect wiring, wire endpoint resizing, color-coded/named nets, lasso group move/delete, multi-component alignment, rotate (`R`), and horizontal mirror (`M`).

- **Circuit & Firmware Simulation**
  - Modified Nodal Analysis (MNA) solver computing node voltages, branch currents, and component power.
  - Instruction-level ATmega328P execution (`avr8js`) alongside `.ino`, `.py`, `.c`, and `.cpp` sketch support per design folder.
  - Live current-flow visualization on schematic wires and PCB traces, Serial Monitor, Logic Scope, and pinned voltage probes.

- **PCB Layout & Manufacturing**
  - Live-mirrored schematic-to-PCB placement, dual-layer (`F.Cu` / `B.Cu`) manual routing, ratsnest airwires, auto-router, Design Rule Check (DRC), RS-274X Gerber + Excellon drill export, and PDF documentation export.

---

## Shortcuts

| Action | Shortcut |
| --- | --- |
| Start / Pause Simulation | `F5` |
| Select / Exit Wire Mode | `V` / `Esc` |
| Wire Tool | `W` |
| Lasso Select | `L` |
| Voltage Probe | `P` |
| Rotate 90° | `R` |
| Mirror Horizontal | `M` |
| Switch Open Tabs | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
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
