import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  Info,
  Moon,
  PlusCircle,
  Settings,
  Sun,
  Cpu,
  Layers,
  Sparkles,
  Keyboard,
  LayoutGrid,
  CheckCircle2,
  X,
} from 'lucide-react';
import { createStarterForBoard } from '../library/templates';
import { COMPONENT_LIBRARY } from '../library/components';
import { ComponentPreview } from './ComponentPreview';
import { ThemedSelect } from './ThemedSelect';
import type { CircuitProject, ComponentKind } from '../types/eda';
import {
  getDefaultProjectsDir,
  getRecentProjects,
  openProjectFolder,
  pickDirectory,
  removeRecentProject,
  type RecentProjectEntry,
} from '../services/projectStorage';

export type BoardTemplateKey =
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
  | 'teensy_41'
  | 'stm32_bluepill'
  | 'stm32_blackpill'
  | 'stm32_nucleo'
  | 'bbc_microbit'
  | 'attiny85'
  | 'blank';

interface BoardOption {
  key: BoardTemplateKey;
  name: string;
  mcu: string;
  voltage: string;
  defaultProjectName: string;
}

const BOARD_OPTIONS: BoardOption[] = [
  { key: 'arduino_uno', name: 'Arduino Uno R3', mcu: 'ATmega328P · 16 MHz', voltage: '5V', defaultProjectName: 'Arduino_Uno_v1' },
  { key: 'arduino_uno_r4_minima', name: 'Arduino UNO R4 Minima (Global)', mcu: 'RA4M1 Cortex-M4 · 48 MHz · USB-C', voltage: '5V', defaultProjectName: 'UNO_R4_Minima_v1' },
  { key: 'arduino_uno_r4_wifi', name: 'Arduino UNO R4 WiFi (Global)', mcu: 'RA4M1 + ESP32-S3 + 12x8 Matrix', voltage: '5V', defaultProjectName: 'UNO_R4_WiFi_v1' },
  { key: 'arduino_uno_r4_minima_in', name: 'Arduino UNO R4 Minima (Made in India)', mcu: 'RA4M1 Cortex-M4 · Made in India', voltage: '5V', defaultProjectName: 'UNO_R4_Minima_IN_v1' },
  { key: 'arduino_uno_r4_wifi_in', name: 'Arduino UNO R4 WiFi (Made in India)', mcu: 'RA4M1 + ESP32-S3 · Made in India', voltage: '5V', defaultProjectName: 'UNO_R4_WiFi_IN_v1' },
  { key: 'arduino_nano', name: 'Arduino Nano', mcu: 'ATmega328P · DIP-30', voltage: '5V', defaultProjectName: 'Arduino_Nano_v1' },
  { key: 'arduino_nano_every', name: 'Arduino Nano Every', mcu: 'ATmega4809 · 20 MHz', voltage: '5V', defaultProjectName: 'Nano_Every_v1' },
  { key: 'arduino_mega', name: 'Arduino Mega 2560', mcu: 'ATmega2560 · 16 MHz', voltage: '5V', defaultProjectName: 'Arduino_Mega_v1' },
  { key: 'arduino_leonardo', name: 'Arduino Leonardo', mcu: 'ATmega32U4 · USB', voltage: '5V', defaultProjectName: 'Leonardo_v1' },
  { key: 'arduino_pro_mini', name: 'Arduino Pro Mini', mcu: 'ATmega328P · Compact', voltage: '5V', defaultProjectName: 'Pro_Mini_v1' },
  { key: 'arduino_due', name: 'Arduino Due', mcu: 'AT91SAM3X8E Cortex-M3 · 84 MHz', voltage: '3.3V', defaultProjectName: 'Arduino_Due_v1' },
  { key: 'esp32_devkit', name: 'ESP32 DevKit v1', mcu: 'ESP32-WROOM · 240 MHz', voltage: '3.3V', defaultProjectName: 'ESP32_Node_v1' },
  { key: 'esp32_s3', name: 'ESP32-S3 DevKitC', mcu: 'Dual-Core · Dual USB-C', voltage: '3.3V', defaultProjectName: 'ESP32_S3_v1' },
  { key: 'esp32_c3', name: 'ESP32-C3 SuperMini', mcu: 'RISC-V · 160 MHz', voltage: '3.3V', defaultProjectName: 'ESP32_C3_v1' },
  { key: 'esp32_cam', name: 'ESP32-CAM (OV2640)', mcu: 'ESP32 + Camera + SD', voltage: '3.3V', defaultProjectName: 'ESP32_CAM_v1' },
  { key: 'esp8266_nodemcu', name: 'ESP8266 NodeMCU', mcu: 'ESP-12E · 80 MHz', voltage: '3.3V', defaultProjectName: 'ESP8266_WiFi_v1' },
  { key: 'rpi_pico', name: 'Raspberry Pi Pico', mcu: 'RP2040 · 133 MHz', voltage: '3.3V', defaultProjectName: 'Pico_RP2040_v1' },
  { key: 'rpi_pico_w', name: 'Raspberry Pi Pico W', mcu: 'RP2040 + CYW43439 WiFi', voltage: '3.3V', defaultProjectName: 'Pico_W_v1' },
  { key: 'rpi_4', name: 'Raspberry Pi 4 Model B', mcu: 'BCM2711 Quad-Core · 40-Pin', voltage: '3.3V', defaultProjectName: 'RPi4_Project_v1' },
  { key: 'rpi_5', name: 'Raspberry Pi 5', mcu: 'BCM2712 + RP1 · PCIe', voltage: '3.3V', defaultProjectName: 'RPi5_Project_v1' },
  { key: 'rpi_zero_2w', name: 'Raspberry Pi Zero 2 W', mcu: 'RP3A0 Quad-Core · WiFi/BLE', voltage: '3.3V', defaultProjectName: 'RPi_Zero2W_v1' },
  { key: 'teensy_41', name: 'Teensy 4.1', mcu: 'Cortex-M7 · 600 MHz', voltage: '3.3V', defaultProjectName: 'Teensy41_v1' },
  { key: 'stm32_bluepill', name: 'STM32F103 Blue Pill', mcu: 'Cortex-M3 · 72 MHz', voltage: '3.3V', defaultProjectName: 'STM32_BluePill_v1' },
  { key: 'stm32_blackpill', name: 'STM32F411 Black Pill', mcu: 'Cortex-M4 · USB-C', voltage: '3.3V', defaultProjectName: 'STM32_BlackPill_v1' },
  { key: 'stm32_nucleo', name: 'STM32 Nucleo-64', mcu: 'STM32F4xx + ST-LINK · Arduino Headers', voltage: '3.3V', defaultProjectName: 'STM32_Nucleo64_v1' },
  { key: 'bbc_microbit', name: 'BBC micro:bit v2', mcu: 'nRF52833 · 5x5 LED Matrix', voltage: '3.3V', defaultProjectName: 'MicroBit_v1' },
  { key: 'attiny85', name: 'ATtiny85', mcu: '8-Pin AVR · 8 MHz', voltage: '5V', defaultProjectName: 'ATtiny85_Mini_v1' },
  { key: 'blank', name: 'No Board (Blank Workspace)', mcu: 'Add boards later via +', voltage: 'Custom', defaultProjectName: 'Custom_Board_v1' },
];

interface StartPageProps {
  onOpenProject: (proj: CircuitProject, folderPath: string, boardLabel: string) => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onOpenSettings?: () => void;
  onOpenAbout?: () => void;
  availableUpdateVersion?: string;
  updateProgress?: { percent: number; status: string } | null;
  onRestartToUpdate?: () => void;
}

export const StartPage: React.FC<StartPageProps> = ({
  onOpenProject,
  theme = 'light',
  onToggleTheme,
  onOpenSettings,
  onOpenAbout,
  availableUpdateVersion,
  updateProgress,
  onRestartToUpdate,
}) => {
  const [selectedBoard, setSelectedBoard] = useState<BoardTemplateKey>('arduino_uno');
  const [projectName, setProjectName] = useState('Arduino_Uno_v1');
  const [baseDir, setBaseDir] = useState('D:\\circuitCAD\\Projects');
  const [recent, setRecent] = useState<RecentProjectEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [homeTab, setHomeTab] = useState<'home' | 'boards' | 'templates' | 'shortcuts'>('home');
  const [boardFilter, setBoardFilter] = useState<string>('');

  useEffect(() => {
    getDefaultProjectsDir().then(setBaseDir).catch(() => {});
    getRecentProjects().then(setRecent).catch(() => {});
  }, []);

  const handleBrowseDir = async () => {
    const dir = await pickDirectory();
    if (dir) setBaseDir(dir);
  };

  const handleCreate = () => {
    const trimmed = projectName.trim();
    if (!trimmed) {
      setError('Enter a project name.');
      return;
    }
    setError(null);
    const proj = createStarterForBoard(selectedBoard, trimmed);
    const boardOpt = BOARD_OPTIONS.find((b) => b.key === selectedBoard)!;
    onOpenProject(proj, '', boardOpt.name);
  };

  const handleOpenFolderDialog = async () => {
    setError(null);
    try {
      const opened = await openProjectFolder();
      if (opened) {
        onOpenProject(opened.project, opened.folderPath, opened.boardLabel);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open project folder.');
    }
  };

  const handleOpenRecent = async (entry: RecentProjectEntry) => {
    setError(null);
    try {
      const opened = await openProjectFolder(entry.folderPath);
      if (opened) {
        onOpenProject(opened.project, opened.folderPath, opened.boardLabel);
      } else {
        setError(`Project not found at ${entry.folderPath}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open recent project.');
    }
  };

  const handleRemoveRecent = async (e: React.MouseEvent, folderPath: string) => {
    e.stopPropagation();
    const next = await removeRecentProject(folderPath);
    setRecent(next);
  };

  const selectedOpt = BOARD_OPTIONS.find((opt) => opt.key === selectedBoard);

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        background: 'var(--bg-dock)',
        color: 'var(--text)',
        overflow: 'hidden',
      }}
    >
      {/* Microsoft Fluent Left Navigation Rail */}
      <aside
        style={{
          width: 232,
          background: 'var(--bg-header)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          padding: '18px 14px',
          gap: 10,
          flexShrink: 0,
        }}
      >
        <div style={{ padding: '4px 4px 12px' }}>
          <div style={{ fontSize: 'calc(16px * var(--ui-font-scale, 1))', fontWeight: 700, color: 'var(--text-bright)', letterSpacing: '-0.02em' }}>
            CirCAD
          </div>
          <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>Electronics Studio</div>
        </div>

        <button
          className="cad-btn-primary"
          style={{ height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
          onClick={handleCreate}
        >
          <PlusCircle size={14} /> Create Project
        </button>

        <button
          className="cad-btn-secondary"
          style={{ height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
          onClick={handleOpenFolderDialog}
        >
          <FolderOpen size={14} /> Open Folder...
        </button>

        <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

        {(
          [
            { id: 'home', label: 'Home', icon: <Cpu size={15} /> },
            { id: 'boards', label: `Board Catalog (${BOARD_OPTIONS.length})`, icon: <LayoutGrid size={15} /> },
            { id: 'templates', label: 'Starter Templates', icon: <Sparkles size={15} /> },
            { id: 'shortcuts', label: 'Shortcuts & Guide', icon: <Keyboard size={15} /> },
          ] as const
        ).map((item) => {
          const active = homeTab === item.id;
          return (
            <button
              key={item.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 10px',
                borderRadius: 'var(--ui-radius, 6px)',
                background: active ? 'var(--bg-active)' : 'transparent',
                border: 'none',
                color: active ? 'var(--text-active)' : 'var(--text)',
                fontWeight: active ? 600 : 500,
                fontSize: 'calc(12.5px * var(--ui-font-scale, 1))',
                cursor: 'pointer',
                textAlign: 'left',
              }}
              onClick={() => setHomeTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 10px',
            borderRadius: 'var(--ui-radius, 6px)',
            background: 'transparent',
            border: 'none',
            color: 'var(--text)',
            fontWeight: 500,
            fontSize: 'calc(12.5px * var(--ui-font-scale, 1))',
            cursor: 'pointer',
            textAlign: 'left',
          }}
          onClick={() => {
            setSelectedBoard('blank');
            setProjectName('Custom_Board_v1');
            setHomeTab('home');
          }}
        >
          <Layers size={15} color="var(--text-dim)" /> Blank Canvas
        </button>

        <div
          style={{
            marginTop: 8,
            padding: '10px 10px',
            borderRadius: 6,
            background: 'var(--bg-dock)',
            border: '1px solid var(--border-subtle)',
            fontSize: 'calc(11px * var(--ui-font-scale, 1))',
            color: 'var(--text-dim)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ fontWeight: 600, color: 'var(--text)', fontSize: 'calc(11.5px * var(--ui-font-scale, 1))' }}>Environment</div>
          <div>Recent Projects: {recent.length}</div>
          <div>Boards Available: {BOARD_OPTIONS.length}</div>
          <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={baseDir}>
            Dir: {baseDir || 'Loading...'}
          </div>
        </div>

        <div style={{ flex: 1 }} />

        {availableUpdateVersion && onRestartToUpdate && (
          <button
            className="cad-btn-primary"
            onClick={onRestartToUpdate}
            disabled={Boolean(updateProgress)}
            title={`Update to CirCAD v${availableUpdateVersion}`}
            style={{
              width: '100%',
              justifyContent: 'center',
              height: 32,
              fontWeight: 600,
              cursor: updateProgress ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {updateProgress ? `Updating ${updateProgress.percent}%...` : 'Restart to Update'}
          </button>
        )}

        {onOpenAbout && (
          <button
            className="cad-tbtn"
            style={{ width: '100%', justifyContent: 'center', height: 32 }}
            onClick={onOpenAbout}
            title="About CirCAD & Developer"
          >
            <Info size={14} /> About
          </button>
        )}

        {onOpenSettings && (
          <button
            className="cad-tbtn"
            style={{ width: '100%', justifyContent: 'center', height: 32 }}
            onClick={onOpenSettings}
            title="Open Preferences & Settings"
          >
            <Settings size={14} /> Settings
          </button>
        )}

        {onToggleTheme && (
          <button
            className="cad-tbtn"
            style={{ width: '100%', justifyContent: 'center', height: 32 }}
            onClick={onToggleTheme}
            title="Toggle Light / Dark Theme"
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        )}
      </aside>

      {/* Main Fluent Content Area */}
      {homeTab === 'boards' ? (
        <main style={{ flex: 1, padding: '22px 28px', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 'calc(18px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>Supported Board Catalog</h2>
              <div style={{ fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginTop: 2 }}>
                Click any board to select it for your new project and return to Home.
              </div>
            </div>
            <input
              className="cad-input"
              style={{ width: 240 }}
              placeholder="Filter boards (e.g. R4, ESP32, Pico)..."
              value={boardFilter}
              onChange={(e) => setBoardFilter(e.target.value)}
            />
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
              gap: 12,
            }}
          >
            {BOARD_OPTIONS.filter(
              (b) =>
                !boardFilter.trim() ||
                b.name.toLowerCase().includes(boardFilter.toLowerCase()) ||
                b.mcu.toLowerCase().includes(boardFilter.toLowerCase())
            ).map((opt) => {
              const isSel = selectedBoard === opt.key;
              return (
                <button
                  key={opt.key}
                  onClick={() => {
                    setSelectedBoard(opt.key);
                    setProjectName(opt.defaultProjectName);
                    setHomeTab('home');
                  }}
                  style={{
                    textAlign: 'left',
                    padding: 12,
                    borderRadius: 6,
                    background: 'var(--bg-header)',
                    border: isSel ? '1px solid var(--accent)' : '1px solid var(--border)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    color: 'var(--text)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 'calc(12.5px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>{opt.name}</span>
                    <span style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', padding: '1px 6px', borderRadius: 4, background: 'var(--bg-active)', color: 'var(--accent)', fontWeight: 600 }}>
                      {opt.voltage}
                    </span>
                  </div>
                  <div style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)' }}>{opt.mcu}</div>
                  {isSel && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--accent)', fontWeight: 600 }}>
                      <CheckCircle2 size={12} /> Selected
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </main>
      ) : homeTab === 'templates' ? (
        <main style={{ flex: 1, padding: '22px 28px', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 'calc(18px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>Starter Templates</h2>
            <div style={{ fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginTop: 2 }}>
              Choose a pre-configured microcontroller &amp; circuit template to jump straight in.
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
            {[
              { key: 'arduino_uno' as BoardTemplateKey, title: 'Arduino Uno R3 · Blink & Button', desc: 'ATmega328P with LED, 220Ω resistor, tactile push button, and pre-written sketch.ino.' },
              { key: 'arduino_uno_r4_wifi' as BoardTemplateKey, title: 'Arduino UNO R4 WiFi · 12×8 Matrix', desc: 'Renesas RA4M1 + ESP32-S3 WiFi board with USB-C and Qwiic connector.' },
              { key: 'esp32_devkit' as BoardTemplateKey, title: 'ESP32 DevKit v1 · 3.3V IoT Node', desc: 'Dual-core 240 MHz WiFi/BLE module ready for sensors and actuators.' },
              { key: 'rpi_pico_w' as BoardTemplateKey, title: 'Raspberry Pi Pico W · MicroPython', desc: 'RP2040 + CYW43439 wireless board with MicroPython firmware support.' },
              { key: 'stm32_bluepill' as BoardTemplateKey, title: 'STM32F103 Blue Pill · ARM Cortex-M3', desc: '72 MHz STM32 starter layout for high-speed GPIO and PWM.' },
              { key: 'blank' as BoardTemplateKey, title: 'Blank Schematic & PCB', desc: 'Empty 100×85 mm sheet for custom analog/digital circuits or breadboard prototyping.' },
            ].map((tpl) => {
              const opt = BOARD_OPTIONS.find((b) => b.key === tpl.key);
              return (
                <div
                  key={tpl.key}
                  className="adobe-home-section"
                  style={{ justifyContent: 'space-between', gap: 10 }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 'calc(13.5px * var(--ui-font-scale, 1))', color: 'var(--text-bright)', marginBottom: 4 }}>
                      {tpl.title}
                    </div>
                    <div style={{ fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', lineHeight: 1.45 }}>{tpl.desc}</div>
                  </div>
                  <button
                    className="adobe-pill-primary"
                    onClick={() => {
                      setSelectedBoard(tpl.key);
                      if (opt) setProjectName(opt.defaultProjectName);
                      setHomeTab('home');
                    }}
                  >
                    Use Template
                  </button>
                </div>
              );
            })}
          </div>
        </main>
      ) : homeTab === 'shortcuts' ? (
        <main style={{ flex: 1, padding: '22px 28px', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 'calc(18px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>Keyboard Shortcuts &amp; Quick Guide</h2>
            <div style={{ fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', marginTop: 2 }}>
              Essential shortcuts for fast schematic capture, wiring, and PCB layout.
            </div>
          </div>
          <div className="adobe-home-section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
            {[
              ['R', 'Rotate selected component 90° CW'],
              ['M', 'Mirror / flip selected component horizontally'],
              ['W', 'Wire tool (Schematic) / Route trace (PCB)'],
              ['L', 'Lasso select for multi-component move/delete'],
              ['P', 'Voltage & logic probe tool'],
              ['V / Esc', 'Return to Select mode & cancel placement'],
              ['Ctrl + Z / Ctrl + Y', 'Undo / Redo schematic & PCB edits'],
              ['Ctrl + D', 'Duplicate selected component'],
              ['Ctrl + Scroll', 'Zoom in / out at cursor position'],
              ['Right-Click + Drag', 'Pan around the workspace canvas'],
              ['Delete / Backspace', 'Delete selected component or wire'],
              ['Ctrl + S', 'Save project to disk'],
            ].map(([key, desc]) => (
              <div
                key={key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--bg-dock)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 'calc(12px * var(--ui-font-scale, 1))',
                }}
              >
                <span style={{ color: 'var(--text)' }}>{desc}</span>
                <kbd
                  style={{
                    padding: '2px 7px',
                    borderRadius: 4,
                    background: 'var(--bg-header)',
                    border: '1px solid var(--border-strong)',
                    fontFamily: 'var(--mono)',
                    fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                    color: 'var(--text-bright)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {key}
                </kbd>
              </div>
            ))}
          </div>
        </main>
      ) : (
      <main
        style={{
          flex: 1,
          padding: '22px 28px',
          display: 'grid',
          gridTemplateColumns: 'minmax(360px, 1fr) minmax(360px, 1.2fr)',
          gap: 20,
          alignItems: 'stretch',
          minHeight: 0,
          overflow: 'auto',
        }}
      >
        {/* Left Column: New Project Configurator */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}>
          {error && <div className="start-error">{error}</div>}

          <section className="adobe-home-section" style={{ gap: 14, flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div className="adobe-section-header">
              <span>New Project</span>
              {selectedOpt && (
                <span style={{ fontSize: 'calc(11.5px * var(--ui-font-scale, 1))', color: 'var(--accent)', fontWeight: 600 }}>
                  {selectedOpt.voltage} Logic
                </span>
              )}
            </div>

            {/* Live Microcontroller / Board Preview filling the space purposefully */}
            <div
              style={{
                flex: 1,
                minHeight: 210,
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--ui-radius, 3px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 12,
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              {selectedBoard !== 'blank' && COMPONENT_LIBRARY[selectedBoard as ComponentKind] ? (
                <>
                  <ComponentPreview
                    kind={selectedBoard as ComponentKind}
                    width={420}
                    height={210}
                    showPins
                  />
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 'calc(11px * var(--ui-font-scale, 1))',
                      color: 'var(--text-dim)',
                      fontFamily: 'var(--mono)',
                    }}
                  >
                    {COMPONENT_LIBRARY[selectedBoard as ComponentKind].pins.length} Pins ·{' '}
                    {COMPONENT_LIBRARY[selectedBoard as ComponentKind].footprint.widthMm}×
                    {COMPONENT_LIBRARY[selectedBoard as ComponentKind].footprint.heightMm} mm PCB Footprint
                  </div>
                </>
              ) : (
                <div style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: 'calc(12.5px * var(--ui-font-scale, 1))' }}>
                  <Layers size={28} style={{ opacity: 0.45, marginBottom: 6 }} />
                  <div>Blank Schematic &amp; PCB Workspace</div>
                  <div style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', marginTop: 2 }}>
                    Add any board, breadboard, or part from the workspace.
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="adobe-field">
                <label>Target Board</label>
                <ThemedSelect
                  value={selectedBoard}
                  style={{ width: '100%', height: 32 }}
                  onChange={(val) => {
                    const k = val as BoardTemplateKey;
                    setSelectedBoard(k);
                    const found = BOARD_OPTIONS.find((b) => b.key === k);
                    if (found) setProjectName(found.defaultProjectName);
                  }}
                  options={BOARD_OPTIONS.map((opt) => ({
                    value: opt.key,
                    label: opt.name,
                    hint: opt.voltage,
                  }))}
                />
              </div>

              <div className="adobe-field">
                <label>Project Name</label>
                <input
                  type="text"
                  className="cad-input"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                />
              </div>

              <div className="adobe-field">
                <label>Location</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    className="cad-input"
                    style={{ flex: 1 }}
                    value={baseDir}
                    onChange={(e) => setBaseDir(e.target.value)}
                  />
                  <button className="cad-btn-secondary" onClick={handleBrowseDir}>
                    Browse...
                  </button>
                </div>
              </div>

              {selectedOpt && (
                <div
                  style={{
                    fontSize: 'calc(12px * var(--ui-font-scale, 1))',
                    color: 'var(--text-dim)',
                    background: 'var(--bg-dock)',
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <strong>{selectedOpt.name}</strong> — {selectedOpt.mcu} · Logic {selectedOpt.voltage}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Recent Projects + Walkthroughs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}>
          <section className="adobe-home-section" style={{ flex: 1, minHeight: 220, display: 'flex', flexDirection: 'column' }}>
            <div className="adobe-section-header">
              <span>Recent Projects</span>
            </div>

            {recent.length === 0 ? (
              <div className="start-empty">
                No recent projects yet. Create a new project on the left or open an existing folder.
              </div>
            ) : (
              <div className="start-recent-list" style={{ flex: 1, maxHeight: 'none' }}>
                {recent.map((entry) => (
                  <div
                    key={entry.folderPath}
                    className="start-recent-item"
                    onClick={() => handleOpenRecent(entry)}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="start-recent-name">{entry.name}</div>
                      <div className="start-recent-path">{entry.folderPath}</div>
                    </div>
                    <div className="start-recent-meta">
                      <span>{entry.boardLabel}</span>
                      <span>{new Date(entry.updatedAt).toLocaleDateString()}</span>
                    </div>
                    <button
                      className="start-recent-remove"
                      title="Remove from Recent"
                      onClick={(e) => handleRemoveRecent(e, entry.folderPath)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="adobe-home-section" style={{ gap: 10 }}>
            <div className="adobe-section-header" style={{ marginBottom: 8 }}>
              <span>Quick Start Circuits</span>
              <span style={{ fontSize: 'calc(11px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', fontWeight: 400 }}>
                1-Click Launch
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {[
                { key: 'arduino_uno' as BoardTemplateKey, title: 'Arduino Uno R3', sub: 'ATmega328P · Blink + Button' },
                { key: 'esp32_devkit' as BoardTemplateKey, title: 'ESP32 DevKit v1', sub: 'Wi-Fi MCU · GPIO2 Demo' },
                { key: 'rpi_pico' as BoardTemplateKey, title: 'Raspberry Pi Pico', sub: 'RP2040 · GP25 Blink' },
                { key: 'blank' as BoardTemplateKey, title: 'Blank Schematic', sub: 'Empty Grid & PCB Canvas' },
              ].map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  className="cad-tbtn"
                  style={{
                    height: 'auto',
                    padding: '8px 10px',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 2,
                    borderColor: 'var(--border)',
                    background: 'var(--bg-dock)',
                    textAlign: 'left',
                  }}
                  onClick={() => {
                    const name =
                      tpl.key === 'blank'
                        ? 'Custom_Board_v1'
                        : BOARD_OPTIONS.find((b) => b.key === tpl.key)?.defaultProjectName ?? 'Project_v1';
                    const proj = createStarterForBoard(tpl.key, name);
                    const label = BOARD_OPTIONS.find((b) => b.key === tpl.key)?.name ?? 'Custom';
                    onOpenProject(proj, '', label);
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: 'calc(12px * var(--ui-font-scale, 1))', color: 'var(--text-bright)' }}>
                    {tpl.title}
                  </span>
                  <span style={{ fontSize: 'calc(10.5px * var(--ui-font-scale, 1))', color: 'var(--text-dim)', fontFamily: 'var(--mono)' }}>
                    {tpl.sub}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>
      )}
    </div>
  );
};
