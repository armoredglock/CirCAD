<div align="center">
  <img src="build/icon.png" alt="CirCAD Logo" width="80" height="80" />
  <h1>CirCAD</h1>
  <p>
    <strong>Draw the schematic. Write the firmware. Catch wiring faults before they smoke. Export Gerbers.</strong><br/>
    A fast, 100% free, offline desktop CAD &amp; multi-MCU circuit simulator for Windows, macOS, and Linux.
  </p>
  <p>
    <a href="https://github.com/armoredglock/CirCAD/releases/latest">
      <img src="https://img.shields.io/github/v/release/armoredglock/CirCAD?label=Release&color=007acc" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-23262c" alt="Platforms" />
    <img src="https://img.shields.io/badge/Cost-100%25%20Free%20%26%20Offline-16a34a" alt="Free & Offline" />
  </p>
</div>

<p align="center">
  <img src="docs/circad-workspace.png" alt="CirCAD v2.0.0 — Schematic & Simulation Workspace (Dark Mode)" width="100%" />
</p>

<details>
  <summary><strong>Preview: Start Screen &amp; Board Configurator (Dark Mode)</strong></summary>
  <br/>
  <img src="docs/circad-ui.png" alt="CirCAD v2.0.0 — Home & Board Configurator (Dark Mode)" width="100%" />
</details>

---

## Why CirCAD?

Most hardware tools force you to bounce between three separate apps — a browser simulator for Arduino code, a schematic editor, and a PCB layout tool — or lock basic features behind subscriptions and cloud accounts.

**CirCAD puts the whole workbench in one offline desktop app:**

- **Drop-In Tinkercad Compatibility** — Paste standard `setup()` / `loop()` sketches using `LED_BUILTIN`, `digitalWrite(13, HIGH)`, `analogWrite()`, `tone()`, `INPUT_PULLUP`, `#define`, or `A0`–`A5` and run them immediately across Arduino, ESP32, Pico, STM32, and ATtiny85 boards without rewriting pin names.
- **Circuit Safety Doctor** — Automatically flags **5V ↔ 3.3V logic mismatches**, **power-to-GND shorts**, **LEDs missing series resistors**, and **unconnected MCU grounds** right in the DRC & Netlist panel.
- **One-Click Wire Auto-Coloring** — Color-code an entire schematic by net (`5V` Red, `3V3` Orange, `GND` Slate, `TX/RX/I2C/SPI` Amber, Analog Violet, GPIO Blue) in a single click.
- **Battery Runtime Estimator** — Live current draw (`mA @ 5V`) and estimated hours on **9V (500 mAh)**, **4×AA (2400 mAh)**, and **18650 Li-Ion (2600 mAh)** packs.
- **Multi-MCU, Multi-Language** — Wire multiple boards together (e.g. dual ESP32s or Uno + Nano) and assign separate `.ino`, `.py` (MicroPython), `.c`, or `.cpp` files to each board.
- **Live-Mirrored PCB & Manufacturing** — Every board and component placed or moved in `.sch` mirrors its exact layout into `.pcb`, ready for manual/auto-routing, DRC, RS-274X Gerber + Excellon drill export, or PDF documentation export.

---

## From Idea to Gerber in 4 Steps

1. **Pick a Board or Quick-Start Circuit** — Choose from 28 boards (Arduino Uno R3 / R4 Minima & WiFi Global & Made in India, Nano, Mega, ESP32/S3/C3/CAM, ESP8266, Raspberry Pi Pico / Pico W / 4 / 5, Teensy 4.1, STM32, micro:bit, ATtiny85) plus 830/400/170-point breadboards.
2. **Wire & Audit** — Connect pins orthogonally (`W`), press **Auto-Color Wires**, and check **Circuit Safety Doctor** for any level-shifter or resistor warnings.
3. **Code & Simulate (`F5`)** — Write or import firmware per board, press `F5` to run real-time Modified Nodal Analysis + `avr8js` simulation, and inspect live pin voltages, Serial Monitor, and Logic Scope waveforms.
4. **Route & Export** — Switch to `.pcb`, auto-route or manually route `F.Cu` / `B.Cu` traces, run DRC, and export **Gerber** or **PDF**.

---

## Install

Download the installer for your OS from **[GitHub Releases](https://github.com/armoredglock/CirCAD/releases/latest)** — no Node.js or terminal setup required.

| Platform | Package | Notes |
| --- | --- | --- |
| **Windows (x64)** | `CirCAD-<version>-win-x64-Setup.exe` | Run the installer (or extract `CirCAD-<version>-win-x64-portable.zip` for portable use). |
| **macOS (Intel / Apple Silicon)** | `CirCAD-<version>-mac-x64.dmg` / `CirCAD-<version>-mac-arm64.dmg` | Drag **CirCAD** into **Applications**. On first launch, right-click → **Open** if Gatekeeper prompts for an unsigned build. |
| **Linux (x64)** | `CirCAD-<version>-linux-x64.AppImage` / `.deb` | `chmod +x *.AppImage && ./CirCAD-*.AppImage`, or `sudo dpkg -i CirCAD-*.deb`. |

CirCAD checks `armoredglock/CirCAD` on startup (and via **Settings → GitHub Updates**) and can update in-place when a new release is published.

---

## Keyboard Shortcuts

| Action | Shortcut |
| --- | --- |
| Start / Pause Simulation | `F5` |
| Select / Exit Wire Mode | `V` / `Esc` |
| Wire / Route Tool | `W` |
| Lasso Select | `L` |
| Voltage Probe | `P` |
| Rotate 90° / Mirror Horizontal | `R` / `M` |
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
