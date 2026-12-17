// Generates PWA / iOS home-screen icons (no external tools needed): run `node scripts/make-icons.mjs`.
// Design "C · Đồng xu quỷ": red background, black devil horns, gold coin, red M.
// Shapes are drawn in a 100×100 design space; the maskable icon shrinks them into the safe zone.
import fs from 'node:fs';
import { PNG } from 'pngjs';

const RED_BG = [179, 18, 27];
const RED = [218, 41, 28];
const GOLD = [251, 225, 34];
const BLACK = [20, 20, 20];

/** Quadratic Bézier from p0 via c to p1, as points (without p0). */
function quad(p0, c, p1, steps = 24) {
  const out = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]);
  }
  return out;
}
// Horn: M30 30 Q22 14 33 8 Q31 19 39 26 Z (and its mirror)
const hornL = [[30, 30], ...quad([30, 30], [22, 14], [33, 8]), ...quad([33, 8], [31, 19], [39, 26])];
const hornR = hornL.map(([x, y]) => [100 - x, y]);
const M = [[34, 72], [34, 40], [43, 40], [50, 53], [57, 40], [66, 40], [66, 72], [58, 72], [58, 54], [50, 66], [42, 54], [42, 72]];

function inside(poly, x, y) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}

/** Colour at a point of the 100×100 design. */
function colorAt(x, y) {
  let col = RED_BG;
  if (inside(hornL, x, y) || inside(hornR, x, y)) col = BLACK;
  const r = Math.hypot(x - 50, y - 56);
  if (r <= 32) col = GOLD;
  if (Math.abs(r - 26) <= 1) col = RED;
  if (inside(M, x, y)) col = RED;
  return col;
}

function draw(size, { maskable = false } = {}) {
  const png = new PNG({ width: size, height: size });
  const S = 4; // supersampling
  // Maskable: launchers crop to a circle of 80% → keep the design inside it.
  const scale = maskable ? 0.78 : 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const dx = ((x + (sx + 0.5) / S) / size) * 100, dy = ((y + (sy + 0.5) / S) / size) * 100;
          const col = colorAt(50 + (dx - 50) / scale, 50 + (dy - 50) / scale);
          for (let i = 0; i < 3; i++) acc[i] += col[i];
        }
      const p = (y * size + x) * 4;
      for (let i = 0; i < 3; i++) png.data[p + i] = Math.round(acc[i] / (S * S));
      png.data[p + 3] = 255; // opaque: iOS fills transparency with black
    }
  }
  return PNG.sync.write(png);
}

fs.mkdirSync('public/icons', { recursive: true });
fs.writeFileSync('public/icons/apple-touch-icon.png', draw(180));
fs.writeFileSync('public/icons/icon-192.png', draw(192));
fs.writeFileSync('public/icons/icon-512.png', draw(512));
fs.writeFileSync('public/icons/maskable-512.png', draw(512, { maskable: true }));
console.log('icons written');
