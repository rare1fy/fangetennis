import { icon } from './m1Style';
import { baseSticker, collectionEnd } from '../core/stickers';
import type { Paint } from './paint';

export function drawSticker(p: Paint, id: number, cx: number, cy: number, size: number, seconds?: number) {
  if (!Number.isInteger(id) || id < 0 || id >= collectionEnd || (id < 48 && !p.art.stickers)) return;
  const tile = 224;
  const row = Math.floor(baseSticker(id) / 6);
  const g = p.g;
  const moving = p.motion && seconds !== undefined && seconds >= 0 && seconds < 1.14;
  if (moving) {
    g.save();
    g.translate(cx, cy);
    cx = cy = 0;
    const f = seconds / 1.14,
      a = Math.sin(Math.PI * f),
      t = f * Math.PI * 2;
    switch (row) {
      case 0:
        cy = -size * 0.06 * a * Math.abs(Math.sin(t * 1.5));
        break;
      case 1:
        cx = size * 0.032 * a * Math.sin(9 * t);
        break;
      case 2:
        cy = size * 0.045 * a;
        g.rotate(0.08 * a * Math.sin(t * 2));
        break;
      case 3: {
        const z = 1 + 0.115 * Math.sin(t * 2) * a * (1 - f);
        g.scale(z, z);
        break;
      }
      case 4:
        g.rotate(0.09 * a * Math.sin(t * 3));
        cy = -size * 0.033 * a * Math.sin(t * 5);
        break;
      case 5:
        g.rotate(0.16 * a * Math.sin(t * 1.5));
        break;
      case 6: {
        const z = 1 + 0.1 * a * Math.max(0, Math.sin(2 * t));
        g.scale(z, z);
        break;
      }
      case 7:
        g.rotate(-0.15 * a);
        cy = -size * 0.055 * a;
    }
  }
  if (id >= 48) icon(p, 'sticker', id - 48, cx, cy, size);
  else
    g.drawImage(
      p.art.stickers,
      (id % 6) * tile,
      row * tile,
      tile,
      tile,
      cx - size / 2,
      cy - size / 2,
      size,
      size,
    );
  if (moving) g.restore();
}

export function stickerIcon(g: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  g.save();
  g.translate(cx, cy);
  g.scale(size / 100, size / 100);
  g.rotate(-0.11);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const navy = '#041237';
  function fill(color: string | CanvasGradient, stroke = 0) {
    g.fillStyle = color;
    g.fill();
    if (stroke) {
      g.lineWidth = stroke;
      g.strokeStyle = navy;
      g.stroke();
    }
  }
  function disk(r: number, y: number, color: string | CanvasGradient, stroke = 0) {
    g.beginPath();
    g.arc(0, y, r, 0, Math.PI * 2);
    fill(color, stroke);
  }
  disk(50, 4, '#04123788');
  disk(49, 0, 'white', 2);
  const sun = g.createLinearGradient(0, -40, 0, 40);
  sun.addColorStop(0, '#fff66d');
  sun.addColorStop(0.35, '#ffe700');
  sun.addColorStop(1, '#ffae05');
  disk(43, 0, sun, 3);
  for (const s of [1, -1]) {
    g.beginPath();
    g.moveTo(s * 24, -20);
    g.lineTo(s * 10, -12);
    g.lineTo(s * 24, -9);
    g.lineWidth = 6;
    g.strokeStyle = navy;
    g.stroke();
  }
  g.beginPath();
  g.moveTo(-26, 1);
  g.lineTo(24, 1);
  g.quadraticCurveTo(5, 49, -26, 1);
  fill('#7b1521', 3);
  g.beginPath();
  g.moveTo(-12, 16);
  g.quadraticCurveTo(-4, 8, 13, 11);
  g.quadraticCurveTo(4, 30, -12, 16);
  fill('#ff4655');
  g.beginPath();
  g.moveTo(2, 49);
  g.quadraticCurveTo(6, 4, 49, 3);
  g.lineTo(42, 25);
  g.lineTo(22, 43);
  g.closePath();
  const fold = g.createLinearGradient(17, 20, 29, 34);
  fold.addColorStop(0, 'white');
  fold.addColorStop(0.6, '#b6cff4');
  fold.addColorStop(1, navy);
  fill(fold, 2);
  g.restore();
}
