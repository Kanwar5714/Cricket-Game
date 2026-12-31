import * as THREE from 'three';
import { SPONSOR_BRANDS } from '../../data/constants';
import type { PitchProfile } from '../../types/cricket';

/**
 * Generates lush, broadcast-grade concentric + striped mowed cricket outfield texture.
 */
export function createOutfieldTexture(grassTint = '#427732'): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = grassTint;
  ctx.fillRect(0, 0, size, size);

  // Subtle mowed longitudinal lawn stripes (classic Test cricket ground look)
  const stripes = 24;
  const sw = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,235,0.065)' : 'rgba(10,32,8,0.07)';
    ctx.fillRect(i * sw, 0, sw, size);
  }

  // Concentric circular mow bands around the square
  const cx = size / 2;
  const cy = size / 2;
  for (let r = 80; r < size * 0.65; r += 36) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 16;
    ctx.strokeStyle = (r / 36) % 2 === 0 ? 'rgba(255,255,230,0.045)' : 'rgba(0,0,0,0.04)';
    ctx.stroke();
  }

  // Organic blade micro-noise
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(210,235,165,0.08)' : 'rgba(15,40,12,0.09)';
    ctx.fillRect(x, y, 2, 3);
  }

  // Subtle radial vignette towards the boundary stands
  const grad = ctx.createRadialGradient(cx, cy, size * 0.12, cx, cy, size * 0.52);
  grad.addColorStop(0, 'rgba(255,255,220,0.04)');
  grad.addColorStop(0.75, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(12,28,10,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates authentic 22-yard cricket pitch texture with crisp popping/bowling/return
 * creases, bowler footmarks, ball-pitch wear patches, and subtle hairline cracks.
 */
export function createPitchTexture(pitch: PitchProfile): THREE.CanvasTexture {
  const w = 512;
  const h = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base rolled clay
  ctx.fillStyle = pitch.color;
  ctx.fillRect(0, 0, w, h);

  // Subtle green tinge strips for green seam pitches
  if (pitch.id === 'green') {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(84, 128, 52, 0.36)');
    g.addColorStop(0.25, 'rgba(84, 128, 52, 0.18)');
    g.addColorStop(0.5, 'rgba(84, 128, 52, 0.28)');
    g.addColorStop(0.75, 'rgba(84, 128, 52, 0.18)');
    g.addColorStop(1, 'rgba(84, 128, 52, 0.36)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // Natural clay speckles & roller striations
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle =
      Math.random() > 0.5
        ? 'rgba(255,248,225,0.09)'
        : 'rgba(65,48,28,0.1)';
    ctx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 5);
  }

  // Bowler landing footmarks & good-length wear zones
  const drawWear = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
    grad.addColorStop(0, `rgba(92, 69, 44, ${alpha})`);
    grad.addColorStop(1, 'rgba(92, 69, 44, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  };

  // Both ends rough patches
  drawWear(w * 0.34, h * 0.15, 65, 95, 0.45);
  drawWear(w * 0.66, h * 0.85, 65, 95, 0.45);
  // Good length bounce marks
  drawWear(w * 0.52, h * 0.68, 70, 140, 0.25);
  drawWear(w * 0.48, h * 0.32, 70, 140, 0.22);

  // Fine cracks for dry/bouncy tracks
  const crackCount = pitch.id === 'dry' ? 42 : pitch.id === 'bouncy' ? 22 : 8;
  ctx.strokeStyle = 'rgba(58,42,26,0.34)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < crackCount; i++) {
    let x = 40 + Math.random() * (w - 80);
    let y = 120 + Math.random() * (h - 240);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 28;
      y += (Math.random() - 0.5) * 32;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Painted white ICC creases (22.56m pitch -> scale: y = (z / 22.56 + 0.5) * h)
  const zToY = (z: number) => (z / 22.56 + 0.5) * h;
  const xToPx = (x: number) => (x / 3.05 + 0.5) * w;

  ctx.strokeStyle = '#f5f6f3';
  ctx.lineWidth = 9;
  ctx.lineCap = 'square';

  for (const dir of [-1, 1]) {
    const stumpY = zToY(dir * 10.06);
    const popY = zToY(dir * 8.84);
    const retEndY = zToY(dir * 11.28);

    // Popping crease (extends past pitch slightly visually)
    ctx.beginPath();
    ctx.moveTo(0, popY);
    ctx.lineTo(w, popY);
    ctx.stroke();

    // Bowling crease
    ctx.beginPath();
    ctx.moveTo(xToPx(-1.32), stumpY);
    ctx.lineTo(xToPx(1.32), stumpY);
    ctx.stroke();

    // Return creases
    ctx.beginPath();
    ctx.moveTo(xToPx(-1.32), popY);
    ctx.lineTo(xToPx(-1.32), retEndY);
    ctx.moveTo(xToPx(1.32), popY);
    ctx.lineTo(xToPx(1.32), retEndY);
    ctx.stroke();

    // Wide guide tramlines
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(xToPx(-0.89), popY);
    ctx.lineTo(xToPx(-0.89), stumpY);
    ctx.moveTo(xToPx(0.89), popY);
    ctx.lineTo(xToPx(0.89), stumpY);
    ctx.stroke();
    ctx.lineWidth = 9;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates repeating LED advertising perimeter board strip with original fictional brands.
 */
export function createSponsorStripTexture(): THREE.CanvasTexture {
  const panelW = 512;
  const panelH = 96;
  const canvas = document.createElement('canvas');
  canvas.width = panelW * SPONSOR_BRANDS.length;
  canvas.height = panelH;
  const ctx = canvas.getContext('2d')!;

  SPONSOR_BRANDS.forEach((brand, idx) => {
    const ox = idx * panelW;
    ctx.fillStyle = brand.bg;
    ctx.fillRect(ox, 0, panelW, panelH);

    // Subtle LED scanline glow bar
    ctx.fillStyle = brand.fg;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(ox, 0, panelW, 5);
    ctx.fillRect(ox, panelH - 5, panelW, 5);
    ctx.globalAlpha = 1;

    // Divider
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(ox, 0, 3, panelH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 38px "Barlow Condensed", sans-serif';
    ctx.fillStyle = brand.fg;
    ctx.fillText(brand.name, ox + panelW / 2, panelH * 0.44);

    ctx.font = '600 16px "Inter", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.fillText(brand.sub, ox + panelW / 2, panelH * 0.76);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

/**
 * Generates authentic stitched leather cricket ball texture (red Test / cherry leather).
 */
export function createBallLeatherTexture(isWhite = false): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isWhite ? '#f3f1ea' : '#8b161b';
  ctx.fillRect(0, 0, size, size);

  // Subtle leather sheen variation
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = isWhite ? 'rgba(180,175,165,0.12)' : 'rgba(255,140,120,0.08)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 2);
  }

  // Prominent stitched equator seam
  const cy = size / 2;
  ctx.fillStyle = isWhite ? '#d0ccc4' : '#5e0a0e';
  ctx.fillRect(0, cy - 11, size, 22);

  ctx.strokeStyle = isWhite ? '#888278' : '#f4eedd';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 5]);
  for (const dy of [-7, -2.5, 2.5, 7]) {
    ctx.beginPath();
    ctx.moveTo(0, cy + dy);
    ctx.lineTo(size, cy + dy);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dynamic canvas texture for the stadium scoreboard jumbotron.
 */
export function createScoreboardTexture(
  teamCode: string,
  runs: number,
  wickets: number,
  oversStr: string,
  lastEvent: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0a1426');
  grad.addColorStop(1, '#132440');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#c9a24c';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = '#c9a24c';
  ctx.font = '700 22px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CROWN SERIES • TEST ARENA', 256, 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 84px "Barlow Condensed", sans-serif';
  ctx.fillText(`${teamCode}  ${runs}/${wickets}`, 256, 138);

  ctx.fillStyle = '#93c5fd';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText(`OVERS ${oversStr}`, 256, 186);

  ctx.fillStyle = '#facc15';
  ctx.font = '700 22px "Inter", sans-serif';
  ctx.fillText(lastEvent.toUpperCase(), 256, 224);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
