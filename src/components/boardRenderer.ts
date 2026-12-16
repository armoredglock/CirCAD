import type { ComponentKind } from '../types/eda';

function drawMountingHole(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#d4a843';
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f9fafb';
  ctx.beginPath();
  ctx.arc(x, y, 2.8, 0, Math.PI * 2);
  ctx.fill();
}

export function drawMcuBoardDiagram(
  ctx: CanvasRenderingContext2D,
  kind: ComponentKind,
  refDes: string,
  px: number,
  py: number,
  pw: number,
  ph: number,
  isSelected: boolean,
  pinStates?: Record<string, boolean>
): void {
  const cx = px + pw / 2;
  const cy = py + ph / 2;
  const selStroke = '#005fb8';

  if (kind === 'arduino_uno' || kind === 'arduino_mega' || kind === 'arduino_leonardo' || kind === 'arduino_due') {
    const isMega = kind === 'arduino_mega' || kind === 'arduino_due';
    const isLeo = kind === 'arduino_leonardo';
    // Classic Arduino Teal PCB with notched right edge
    ctx.fillStyle = '#006d77';
    ctx.strokeStyle = isSelected ? selStroke : '#004e56';
    ctx.lineWidth = isSelected ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 6);
    ctx.lineTo(px + pw - 16, py + 6);
    ctx.lineTo(px + pw - 6, py + 16);
    ctx.lineTo(px + pw - 6, py + ph - 18);
    ctx.lineTo(px + pw - 16, py + ph - 6);
    ctx.lineTo(px + 8, py + ph - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mounting holes
    drawMountingHole(ctx, px + 22, py + 18);
    drawMountingHole(ctx, px + pw - 22, py + 22);
    drawMountingHole(ctx, px + 22, py + ph - 18);
    drawMountingHole(ctx, px + pw - 22, py + ph - 22);

    // Black female header strips (top & bottom)
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px + 38, py + 6, pw - 74, 16);
    ctx.fillRect(px + 62, py + ph - 22, pw - 96, 16);

    // USB-B Silver Connector or Micro-USB for Leonardo
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    if (isLeo) {
      ctx.fillRect(px - 2, py + 36, 22, 22);
      ctx.strokeRect(px - 2, py + 36, 22, 22);
    } else {
      ctx.fillRect(px - 2, py + 32, 38, 32);
      ctx.strokeRect(px - 2, py + 32, 38, 32);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px + 4, py + 40, 24, 16);
    }

    // DC Barrel Jack (bottom-left)
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px, py + ph - 50, 42, 30);
    ctx.strokeStyle = '#3f3f46';
    ctx.strokeRect(px, py + ph - 50, 42, 30);

    // Reset Button
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(px + 44, py + 26, 14, 14);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(px + 51, py + 33, 4, 0, Math.PI * 2);
    ctx.fill();

    // Main IC
    if (isMega) {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx - 24, cy - 24, 48, 48);
      ctx.strokeStyle = '#52525b';
      ctx.strokeRect(cx - 24, cy - 24, 48, 48);
    } else if (isLeo) {
      ctx.save();
      ctx.translate(cx + 12, cy + 28);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-18, -18, 36, 36);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(-18, -18, 36, 36);
      ctx.restore();
    } else {
      // ATmega328P DIP-28 with silver legs
      ctx.fillStyle = '#94a3b8';
      for (let i = 0; i < 14; i++) {
        ctx.fillRect(cx - 20 + i * 7, cy + 20, 3, 34);
      }
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx - 24, cy + 23, 102, 28);
      ctx.strokeStyle = '#52525b';
      ctx.strokeRect(cx - 24, cy + 23, 102, 28);
    }

    // 16MHz Crystal & ICSP 2x3 header + TX/RX/ON LEDs
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px + 74, py + 76, 26, 11);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px + pw - 34, cy - 12, 18, 26);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(px + pw - 29 + c * 8, cy - 7 + r * 8, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(px + pw - 52, py + 46, 6, 4);

    // Onboard L (D13) LED
    const d13On = Boolean(pinStates?.D13);
    ctx.fillStyle = d13On ? '#facc15' : '#713f12';
    ctx.fillRect(px + 96, py + 46, 9, 5);

    // Silkscreen labels
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isMega ? 'ARDUINO MEGA 2560' : isLeo ? 'ARDUINO LEONARDO' : 'ARDUINO UNO',
      cx + 14,
      cy - 8
    );
    ctx.font = '10px Consolas, monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(refDes, cx + 14, cy + 8);
  } else if (
    kind === 'arduino_uno_r4_minima' ||
    kind === 'arduino_uno_r4_wifi' ||
    kind === 'arduino_uno_r4_minima_in' ||
    kind === 'arduino_uno_r4_wifi_in'
  ) {
    const isWifi = kind === 'arduino_uno_r4_wifi' || kind === 'arduino_uno_r4_wifi_in';
    const isIndia = kind === 'arduino_uno_r4_minima_in' || kind === 'arduino_uno_r4_wifi_in';

    // Authentic Arduino UNO R4 Teal PCB with notched right edge
    ctx.fillStyle = '#00707a';
    ctx.strokeStyle = isSelected ? selStroke : '#004e56';
    ctx.lineWidth = isSelected ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 6);
    ctx.lineTo(px + pw - 16, py + 6);
    ctx.lineTo(px + pw - 6, py + 16);
    ctx.lineTo(px + pw - 6, py + ph - 18);
    ctx.lineTo(px + pw - 16, py + ph - 6);
    ctx.lineTo(px + 8, py + ph - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mounting holes
    drawMountingHole(ctx, px + 22, py + 18);
    drawMountingHole(ctx, px + pw - 22, py + 22);
    drawMountingHole(ctx, px + 22, py + ph - 18);
    drawMountingHole(ctx, px + pw - 22, py + ph - 22);

    // Black female header strips (top & bottom)
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px + 38, py + 6, pw - 74, 16);
    ctx.fillRect(px + 62, py + ph - 22, pw - 96, 16);

    // USB-C Silver Receptacle (sleek rounded)
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(px - 2, py + 36, 26, 22, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(px + 3, py + 43, 14, 8, 3);
    ctx.fill();

    // DC Barrel Jack (bottom-left)
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px, py + ph - 50, 42, 30);
    ctx.strokeStyle = '#3f3f46';
    ctx.strokeRect(px, py + ph - 50, 42, 30);

    // White/Gold Reset Button
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px + 32, py + 25, 13, 13);
    ctx.fillStyle = '#d4a843';
    ctx.beginPath();
    ctx.arc(px + 38.5, py + 31.5, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Renesas RA4M1 LQFP-64 Arm Cortex-M4 IC
    const mcuX = isWifi ? cx - 44 : cx - 10;
    const mcuY = cy + 6;
    ctx.fillStyle = '#18181b';
    ctx.fillRect(mcuX - 18, mcuY - 18, 36, 36);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(mcuX - 18, mcuY - 18, 36, 36);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 7.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RA4M1', mcuX, mcuY + 3);

    if (isWifi) {
      // ESP32-S3-MINI-1 RF Shield Can
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(px + 56, py + 26, 34, 28);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(px + 56, py + 26, 34, 28);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 6.5px Consolas, monospace';
      ctx.fillText('ESP32-S3', px + 73, py + 42);

      // 12x8 Red LED Matrix (iconic UNO R4 WiFi feature)
      const matX = cx + 8;
      const matY = cy - 26;
      const matW = 72;
      const matH = 44;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(matX, matY, matW, matH);
      ctx.strokeStyle = '#334155';
      ctx.strokeRect(matX, matY, matW, matH);

      const active = Boolean(pinStates?.D13);
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 12; c++) {
          const lit =
            active &&
            ((r === 1 && (c === 2 || c === 3 || c === 8 || c === 9)) ||
              (r === 2 && (c >= 1 && c <= 4 || c >= 7 && c <= 10)) ||
              (r === 3 && c >= 1 && c <= 10) ||
              (r === 4 && c >= 2 && c <= 9) ||
              (r === 5 && c >= 3 && c <= 8) ||
              (r === 6 && c >= 4 && c <= 7) ||
              (r === 7 && (c === 5 || c === 6)));
          ctx.fillStyle = lit ? '#ff2d2d' : '#3f1515';
          ctx.fillRect(matX + 4 + c * 5.5, matY + 4 + r * 4.8, 3.2, 2.8);
        }
      }

      // Qwiic 4-pin JST-SH connector on right
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(px + pw - 24, cy - 10, 14, 20);
      ctx.strokeStyle = '#94a3b8';
      ctx.strokeRect(px + pw - 24, cy - 10, 14, 20);
    }

    // Power & L (D13) LEDs
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(px + pw - 48, py + 32, 6, 4);
    ctx.fillStyle = pinStates?.D13 ? '#facc15' : '#713f12';
    ctx.fillRect(px + pw - 48, py + 42, 7, 4);

    // Silkscreen Labels & Origin Badge
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isWifi ? 'ARDUINO UNO R4 WIFI' : 'ARDUINO UNO R4 MINIMA',
      cx + 12,
      py + ph - 34
    );
    ctx.font = 'bold 8.5px Consolas, monospace';
    ctx.fillStyle = isIndia ? '#fde047' : '#cbd5e1';
    ctx.fillText(
      `${refDes} · ${isIndia ? 'MADE IN INDIA' : 'MADE IN ITALY'}`,
      cx + 12,
      py + ph - 24
    );
  } else if (kind === 'arduino_nano' || kind === 'arduino_nano_every') {
    const isEvery = kind === 'arduino_nano_every';
    // Slim Blue PCB (or Deep Teal for Nano Every)
    ctx.fillStyle = isEvery ? '#005f6b' : '#0d4f8b';
    ctx.strokeStyle = isSelected ? selStroke : isEvery ? '#0d9488' : '#1d4ed8';
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.fillRect(px + 4, py + 6, pw - 8, ph - 12);
    ctx.strokeRect(px + 4, py + 6, pw - 8, ph - 12);

    // Header strips
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px + 38, py + 6, pw - 52, 13);
    ctx.fillRect(px + 38, py + ph - 19, pw - 52, 13);

    // Mini-USB on left
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px - 2, cy - 14, 24, 28);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(px - 2, cy - 14, 24, 28);

    // 45-deg rotated ATmega328P TQFP
    ctx.save();
    ctx.translate(cx - 12, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(-16, -16, 32, 32);
    ctx.restore();

    // Reset button
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(cx + 22, cy - 7, 14, 14);

    // Onboard D13 LED
    ctx.fillStyle = pinStates?.D13 ? '#facc15' : '#713f12';
    ctx.fillRect(px + pw - 30, cy - 14, 8, 5);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px Segoe UI, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${isEvery ? 'EVERY' : 'NANO'} ${refDes}`, px + pw - 14, cy + 8);
  } else if (kind === 'esp32_devkit' || kind === 'esp8266_nodemcu' || kind === 'esp32_s3') {
    const is8266 = kind === 'esp8266_nodemcu';
    const isS3 = kind === 'esp32_s3';
    // Matte Black PCB
    ctx.fillStyle = '#1f2328';
    ctx.strokeStyle = isSelected ? selStroke : '#475569';
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.fillRect(px + 8, py + 6, pw - 16, ph - 12);
    ctx.strokeRect(px + 8, py + 6, pw - 16, ph - 12);

    // Header strips
    ctx.fillStyle = '#111317';
    ctx.fillRect(px + 8, py + 86, 12, ph - 96);
    ctx.fillRect(px + pw - 20, py + 86, 12, ph - 96);

    // PCB WiFi Antenna Meander at top
    ctx.strokeStyle = '#d4a843';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 24, py + 24);
    ctx.lineTo(cx - 24, py + 13);
    ctx.lineTo(cx + 24, py + 13);
    ctx.lineTo(cx + 24, py + 24);
    ctx.stroke();

    // Silver RF Shield
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.fillRect(cx - 34, py + 26, 68, 66);
    ctx.strokeRect(cx - 34, py + 26, 68, 66);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 9.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(is8266 ? 'ESP-12E' : isS3 ? 'ESP32-S3' : 'ESP-WROOM-32', cx, py + 62);

    // Micro-USB or Dual USB-C for S3
    ctx.fillStyle = '#cbd5e1';
    if (isS3) {
      ctx.fillRect(cx - 28, py + ph - 20, 22, 18);
      ctx.fillRect(cx + 6, py + ph - 20, 22, 18);
    } else {
      ctx.fillRect(cx - 14, py + ph - 20, 28, 18);
    }

    // EN & BOOT buttons
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(cx - 34, py + ph - 36, 12, 12);
    ctx.fillRect(cx + 22, py + ph - 36, 12, 12);

    // Onboard Blue LED
    const ledOn = is8266 ? Boolean(pinStates?.D4) : Boolean(pinStates?.IO2);
    ctx.fillStyle = ledOn ? '#3b82f6' : '#1e3a8a';
    ctx.fillRect(cx + 14, py + ph - 52, 7, 5);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.fillText(refDes, cx, py + 112);
  } else if (kind === 'esp32_c3') {
    // Compact Red/Crimson ESP32-C3 SuperMini PCB
    ctx.fillStyle = '#881337';
    ctx.strokeStyle = isSelected ? selStroke : '#e11d48';
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.fillRect(px + 8, py + 6, pw - 16, ph - 12);
    ctx.strokeRect(px + 8, py + 6, pw - 16, ph - 12);

    // Ceramic Antenna at top
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx - 12, py + 12, 24, 10);

    // USB-C at top-bottom
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 14, py + ph - 22, 28, 18);

    // QFN-32 ESP32-C3 IC
    ctx.fillStyle = '#18181b';
    ctx.fillRect(cx - 14, cy - 12, 28, 28);

    ctx.fillStyle = pinStates?.IO8 ? '#3b82f6' : '#1e3a8a';
    ctx.fillRect(cx - 4, py + 32, 8, 5);

    ctx.fillStyle = '#fff1f2';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`C3 ${refDes}`, cx, cy + 34);
  } else if (kind === 'rpi_pico' || kind === 'rpi_pico_w') {
    const isPicoW = kind === 'rpi_pico_w';
    // Signature Raspberry Pi Green PCB
    ctx.fillStyle = '#1b6e35';
    ctx.strokeStyle = isSelected ? selStroke : '#15803d';
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.fillRect(px + 8, py + 6, pw - 16, ph - 12);
    ctx.strokeRect(px + 8, py + 6, pw - 16, ph - 12);

    drawMountingHole(ctx, px + 22, py + 18);
    drawMountingHole(ctx, px + pw - 22, py + 18);
    drawMountingHole(ctx, px + 22, py + ph - 18);
    drawMountingHole(ctx, px + pw - 22, py + ph - 18);

    // Micro-USB at top
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 13, py + 2, 26, 18);

    // White BOOTSEL button
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx - 10, py + 32, 20, 14);
    ctx.fillStyle = '#475569';
    ctx.font = '7px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BOOTSEL', cx, py + 55);

    // RP2040 Silicon Chip
    ctx.fillStyle = '#18181b';
    ctx.fillRect(cx - 16, cy - 10, 32, 32);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(cx - 16, cy - 10, 32, 32);

    // CYW43439 WiFi Shield for Pico W
    if (isPicoW) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(cx - 20, py + ph - 66, 40, 36);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(cx - 20, py + ph - 66, 40, 36);
    }

    // Onboard GP25 LED
    ctx.fillStyle = pinStates?.GP25 ? '#4ade80' : '#14532d';
    ctx.fillRect(cx - 22, py + 24, 7, 5);

    ctx.fillStyle = '#f0fdf4';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.fillText(`${isPicoW ? 'PICO W' : 'PICO'} ${refDes}`, cx, cy + 36);
  } else if (kind === 'stm32_bluepill' || kind === 'stm32_blackpill') {
    const isBlack = kind === 'stm32_blackpill';
    // Signature Cobalt Blue or Matte Black PCB
    ctx.fillStyle = isBlack ? '#18181b' : '#124894';
    ctx.strokeStyle = isSelected ? selStroke : isBlack ? '#52525b' : '#1d4ed8';
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.fillRect(px + 8, py + 6, pw - 16, ph - 12);
    ctx.strokeRect(px + 8, py + 6, pw - 16, ph - 12);

    // Micro-USB or USB-C at top
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - (isBlack ? 15 : 13), py + 2, isBlack ? 30 : 26, 18);

    // 45-deg rotated STM32F103 LQFP-48
    ctx.save();
    ctx.translate(cx, cy - 6);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-18, -18, 36, 36);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(-18, -18, 36, 36);
    ctx.restore();

    // Yellow BOOT Jumpers
    ctx.fillStyle = '#eab308';
    ctx.fillRect(cx - 16, cy + 36, 32, 12);

    // Reset button
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(cx - 7, py + ph - 38, 14, 14);

    // Onboard PC13 LED
    ctx.fillStyle = pinStates?.PC13 ? '#ef4444' : '#7f1d1d';
    ctx.fillRect(cx + 16, py + 28, 7, 5);

    ctx.fillStyle = '#eff6ff';
    ctx.font = 'bold 9.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${isBlack ? 'STM32F4' : 'STM32'} ${refDes}`, cx, cy + 26);
  } else if (kind === 'attiny85') {
    // Classic DIP-8 IC Package with silver pins
    ctx.fillStyle = '#27272a';
    ctx.strokeStyle = isSelected ? selStroke : '#52525b';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.fillRect(px + 12, py + 8, pw - 24, ph - 16);
    ctx.strokeRect(px + 12, py + 8, pw - 24, ph - 16);

    // Pin-1 Half-Moon Notch
    ctx.fillStyle = '#f9fafb';
    ctx.beginPath();
    ctx.arc(cx, py + 8, 8, 0, Math.PI);
    ctx.fill();
    ctx.stroke();

    // Pin-1 Dot (positioned beside top notch, clear of PB5)
    ctx.fillStyle = '#a1a1aa';
    ctx.beginPath();
    ctx.arc(cx - 16, py + 15, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f4f4f5';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ATtiny85', cx, cy + 2);
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '9px Consolas, monospace';
    ctx.fillText(refDes, cx, cy + 15);
  } else if (kind === 'rpi_4' || kind === 'rpi_5') {
    const isPi5 = kind === 'rpi_5';
    // Signature Raspberry Pi Green PCB with rounded corners
    ctx.fillStyle = '#0f6b3e';
    ctx.strokeStyle = isSelected ? selStroke : '#16a34a';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 8);
    ctx.fill();
    ctx.stroke();

    // 4 Corner M2.5 Gold Mounting Holes
    const holeOffsets = [
      [px + 18, py + 18],
      [px + pw - 96, py + 18],
      [px + 18, py + ph - 18],
      [px + pw - 96, py + ph - 18],
    ];
    for (const [hx, hy] of holeOffsets) {
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 40-pin GPIO Header shroud at top
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px + 34, py + 9, pw - 138, 22);
    ctx.strokeStyle = '#3f3f46';
    ctx.strokeRect(px + 34, py + 9, pw - 138, 22);

    // Metallic Broadcom SoC (BCM2711 / BCM2712)
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 34, cy - 22, 44, 44);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 34, cy - 22, 44, 44);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 7.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isPi5 ? 'BCM2712' : 'BCM2711', cx - 12, cy + 2);

    // LPDDR4 RAM Package
    ctx.fillStyle = '#18181b';
    ctx.fillRect(cx - 32, cy + 28, 36, 18);

    // Pi 5 RP1 Southbridge & PCIe FFC + Power Button
    if (isPi5) {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx + 22, cy - 6, 26, 26);
      ctx.strokeStyle = '#52525b';
      ctx.strokeRect(cx + 22, cy - 6, 26, 26);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '6.5px Consolas, monospace';
      ctx.fillText('RP1', cx + 35, cy + 9);

      // PCIe 16-pin FFC connector on left
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(px + 10, cy - 22, 14, 40);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + 12, cy - 18, 4, 32);

      // Physical Power Button (bottom-left)
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(px + 12, py + ph - 46, 12, 10);
    } else {
      // Pi 4 3.5mm AV Jack
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx + 46, py + ph - 26, 16, 22);
    }

    // Right edge: Gigabit Ethernet + Dual USB 3.0 (blue) + Dual USB 2.0
    const portX = px + pw - 52;
    if (isPi5) {
      // Pi 5 swaps Ethernet to bottom-right
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(portX, py + 24, 48, 32); // USB 3.0
      ctx.fillRect(portX, py + 64, 48, 32); // USB 2.0
      ctx.fillRect(portX - 4, py + ph - 58, 52, 40); // GbE
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(portX + 38, py + 28, 8, 24);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(portX - 4, py + 20, 52, 40); // GbE
      ctx.fillRect(portX, py + 68, 48, 32); // USB 3.0
      ctx.fillRect(portX, py + ph - 52, 48, 32); // USB 2.0
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(portX + 38, py + 72, 8, 24);
    }

    // Bottom edge: USB-C Power + Dual Micro-HDMI
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px + 34, py + ph - 16, 22, 14); // USB-C
    ctx.fillRect(px + 68, py + ph - 14, 16, 12); // HDMI0
    ctx.fillRect(px + 94, py + ph - 14, 16, 12); // HDMI1

    // PoE / WiFi Shield
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(px + 34, cy - 38, 26, 20);

    // ACT LED
    ctx.fillStyle = pinStates?.GPIO17 || pinStates?.GPIO18 ? '#4ade80' : '#14532d';
    ctx.fillRect(px + 24, py + ph - 24, 6, 4);

    ctx.fillStyle = '#f0fdf4';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${isPi5 ? 'RASPBERRY PI 5' : 'RASPBERRY PI 4B'} (${refDes})`, cx - 10, cy - 32);
  } else if (kind === 'teensy_41') {
    // Classic PJRC Teensy Green PCB
    ctx.fillStyle = '#0b5e36';
    ctx.strokeStyle = isSelected ? selStroke : '#16a34a';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.fillRect(px + 6, py + 8, pw - 12, ph - 16);
    ctx.strokeRect(px + 6, py + 8, pw - 12, ph - 16);

    // Micro-USB on left
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px + 2, cy - 12, 18, 24);

    // i.MX RT1062 Cortex-M7 Chip
    ctx.fillStyle = '#18181b';
    ctx.fillRect(cx - 24, cy - 22, 44, 44);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(cx - 24, cy - 22, 44, 44);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '7px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('IMXRT1062', cx - 2, cy + 2);

    // MicroSD Card Cage on right
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px + pw - 42, cy - 18, 34, 36);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(px + pw - 42, cy - 18, 34, 36);

    // Program Button & LED13
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx + 30, cy - 8, 12, 16);
    ctx.fillStyle = pinStates?.D13 ? '#fb923c' : '#7c2d12';
    ctx.fillRect(px + 28, py + 24, 6, 4);

    ctx.fillStyle = '#f0fdf4';
    ctx.font = 'bold 9.5px Consolas, monospace';
    ctx.fillText(`TEENSY 4.1 ${refDes}`, cx, cy + 34);
  } else if (kind === 'arduino_pro_mini') {
    // Classic Arduino Teal/Blue Pro Mini PCB
    ctx.fillStyle = '#006d77';
    ctx.strokeStyle = isSelected ? selStroke : '#0891b2';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.fillRect(px + 6, py + 8, pw - 12, ph - 16);
    ctx.strokeRect(px + 6, py + 8, pw - 12, ph - 16);

    // FTDI 6-pin programming header indicator on left
    ctx.fillStyle = '#eab308';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(px + 14, py + 22 + i * 12, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 45-deg ATmega328P TQFP-32
    ctx.save();
    ctx.translate(cx + 6, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(-16, -16, 32, 32);
    ctx.restore();

    // Reset button
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(cx + 36, cy - 8, 12, 16);

    // Onboard D13 LED
    ctx.fillStyle = pinStates?.D13 ? '#4ade80' : '#14532d';
    ctx.fillRect(cx - 20, py + 20, 6, 4);

    ctx.fillStyle = '#ecfeff';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`PRO MINI ${refDes}`, cx, cy + 32);
  } else if (kind === 'esp32_cam') {
    // Matte Black AI-Thinker ESP32-CAM PCB
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = isSelected ? selStroke : '#52525b';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.fillRect(px + 8, py + 6, pw - 16, ph - 12);
    ctx.strokeRect(px + 8, py + 6, pw - 16, ph - 12);

    // Gold PCB WiFi Trace at top
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 22, py + 16);
    ctx.lineTo(cx - 22, py + 10);
    ctx.lineTo(cx + 22, py + 10);
    ctx.lineTo(cx + 22, py + 16);
    ctx.stroke();

    // MicroSD Card Cage
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 26, py + 24, 52, 32);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(cx - 26, py + 24, 52, 32);

    // OV2640 Camera Module + Lens
    ctx.fillStyle = '#27272a';
    ctx.fillRect(cx - 22, cy - 8, 44, 44);
    ctx.strokeStyle = '#71717a';
    ctx.strokeRect(cx - 22, cy - 8, 44, 44);
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(cx, cy + 14, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(cx, cy + 14, 7, 0, Math.PI * 2);
    ctx.fill();
    // Lens reflection
    ctx.fillStyle = 'rgba(56,189,248,0.45)';
    ctx.beginPath();
    ctx.arc(cx - 3, cy + 11, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // High-power Flash LED (GPIO4)
    ctx.fillStyle = pinStates?.GPIO4 ? '#fef08a' : '#71717a';
    ctx.fillRect(px + 20, py + ph - 26, 10, 10);

    ctx.fillStyle = '#f4f4f5';
    ctx.font = 'bold 8.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`ESP32-CAM ${refDes}`, cx, py + ph - 14);
  } else if (kind === 'bbc_microbit') {
    // Matte Black BBC micro:bit PCB
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = isSelected ? selStroke : '#3f3f46';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 6);
    ctx.fill();
    ctx.stroke();

    // Gold Edge Connector Pads at bottom
    const edgeColors = ['#eab308', '#ca8a04'];
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = edgeColors[i % 2];
      ctx.fillRect(px + 14 + i * 14.5, py + ph - 18, 9, 12);
    }

    // Gold Touch Logo at top center
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(cx, py + 24, 8, 0, Math.PI * 2);
    ctx.fill();

    // 5x5 Red LED Matrix
    const matrixActive = !!(pinStates?.P0 || pinStates?.P1 || pinStates?.P2);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const lit = matrixActive && (r + c) % 2 === 0;
        ctx.fillStyle = lit ? '#ef4444' : '#3f1d1d';
        ctx.fillRect(cx - 28 + c * 12, cy - 22 + r * 10, 5, 7);
      }
    }

    // Button A (left) and Button B (right)
    ctx.fillStyle = '#e4e4e7';
    ctx.fillRect(px + 24, cy - 8, 16, 16);
    ctx.fillRect(px + pw - 40, cy - 8, 16, 16);
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('A', px + 32, cy + 3);
    ctx.fillText('B', px + pw - 32, cy + 3);

    ctx.fillStyle = '#f4f4f5';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.fillText(`micro:bit ${refDes}`, cx, cy + 38);
  } else if (kind === 'rpi_zero_2w') {
    // Classic Raspberry Pi Green PCB (compact Zero form factor)
    ctx.fillStyle = '#15803d';
    ctx.strokeStyle = isSelected ? selStroke : '#166534';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 8, pw - 12, ph - 16, 6);
    ctx.fill();
    ctx.stroke();

    // 40-pin GPIO header along top
    ctx.fillStyle = '#111827';
    ctx.fillRect(px + 20, py + 12, pw - 40, 14);
    for (let hx = px + 26; hx < px + pw - 24; hx += 10) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(hx, py + 14, 3, 3);
      ctx.fillRect(hx, py + 20, 3, 3);
    }

    // RP3A0-AU SiP SoC in center
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(cx - 22, cy - 14, 44, 44);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 22, cy - 14, 44, 44);

    // Mini-HDMI & Dual Micro-USB along bottom edge
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px + 26, py + ph - 18, 22, 10);
    ctx.fillRect(cx + 14, py + ph - 16, 16, 8);
    ctx.fillRect(cx + 42, py + ph - 16, 16, 8);

    // CSI Camera ribbon connector on right
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px + pw - 18, cy - 16, 10, 32);

    // 4 Corner mounting holes
    for (const [mx, my] of [
      [px + 14, py + 16],
      [px + pw - 14, py + 16],
      [px + 14, py + ph - 16],
      [px + pw - 14, py + ph - 16],
    ]) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(mx, my, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`Pi Zero 2 W · ${refDes}`, cx, cy + 44);
  } else if (kind === 'stm32_nucleo') {
    // White STMicroelectronics Nucleo-64 PCB
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = isSelected ? selStroke : '#94a3b8';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 12, py + 6, pw - 24, ph - 12, 5);
    ctx.fill();
    ctx.stroke();

    // Top ST-LINK/V2-1 programmer section
    ctx.strokeStyle = '#cbd5e1';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 48);
    ctx.lineTo(px + pw - 14, py + 48);
    ctx.stroke();
    ctx.setLineDash([]);

    // Mini-USB connector at top
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(cx - 14, py + 4, 28, 16);

    // Morpho & Arduino headers left/right
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(px + 18, py + 58, 12, ph - 74);
    ctx.fillRect(px + pw - 30, py + 58, 12, ph - 74);

    // Central STM32 LQFP-64 IC
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 22, cy - 8, 44, 44);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 8px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STM32', cx, cy + 16);

    // Blue User Button & Black Reset Button
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(px + 42, py + ph - 34, 14, 14);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px + pw - 56, py + ph - 34, 14, 14);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.fillText(`NUCLEO-64 ${refDes}`, cx, py + 34);
  } else if (kind === 'arduino_nano_esp32') {
    // Classic Nano form factor with USB-C & ESP32-S3 metal RF shield
    ctx.fillStyle = '#0d5c63';
    ctx.strokeStyle = isSelected ? selStroke : '#083d42';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 16, ph - 8, 4);
    ctx.fill();
    ctx.stroke();

    // USB-C at top
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 12, py + 2, 24, 14);

    // ESP32-S3 RF module
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(cx - 16, cy - 22, 32, 32);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 7px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ESP32', cx, cy - 4);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 8px Consolas, monospace';
    ctx.fillText(`NANO ESP32`, cx, cy + 32);
  } else if (kind === 'seeed_xiao_esp32c3') {
    // Ultra-compact matte black XIAO PCB
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = isSelected ? selStroke : '#22c55e';
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 4, pw - 16, ph - 8, 5);
    ctx.fill();
    ctx.stroke();

    // USB-C port at top
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 10, py + 2, 20, 12);

    // Silver RF Shield
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 14, cy - 10, 28, 28);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 7px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('XIAO', cx, cy + 6);
  } else if (kind === 'arduino_mkr_wifi1010') {
    // Arduino Teal MKR board with LiPo JST connector & u-blox NINA module
    ctx.fillStyle = '#006d77';
    ctx.strokeStyle = isSelected ? selStroke : '#004e56';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 4);
    ctx.fill();
    ctx.stroke();

    // Micro-USB & JST LiPo connector
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 12, py + 4, 24, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px + 12, py + 12, 16, 16);

    // u-blox NINA-W102 WiFi shield
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(cx - 16, cy - 14, 32, 28);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx - 12, cy + 20, 24, 24);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 8px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`MKR 1010`, cx, cy + 56);
  } else if (kind === 'flight_controller_f4') {
    // 30.5x30.5mm Matte-Black / Gold F405 Drone Flight Controller Stack
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = isSelected ? selStroke : '#eab308';
    ctx.lineWidth = isSelected ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 6, pw - 16, ph - 12, 8);
    ctx.fill();
    ctx.stroke();

    // 4 Corner M3 vibration grommet mounting holes
    for (const [mx, my] of [
      [px + 20, py + 18],
      [px + pw - 20, py + 18],
      [px + 20, py + ph - 18],
      [px + pw - 20, py + ph - 18],
    ]) {
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // USB-C port at bottom
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 14, py + ph - 16, 28, 12);

    // STM32F405 LQFP-64 IC in center
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 22, cy - 22, 44, 44);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 22, cy - 22, 44, 44);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 8px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STM32F405', cx, cy + 3);

    // Forward flight direction arrow
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(cx, py + 16);
    ctx.lineTo(cx - 7, py + 28);
    ctx.lineTo(cx + 7, py + 28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.fillText(`F405 FC · ${refDes}`, cx, cy + 40);
  } else {
    // Fallback realistic MCU board artwork
    ctx.fillStyle = '#0f4c5c';
    ctx.strokeStyle = isSelected ? selStroke : '#38bdf8';
    ctx.lineWidth = isSelected ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 6, pw - 16, ph - 12, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 18, cy - 18, 36, 36);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(refDes, cx, cy + 32);
  }
}
