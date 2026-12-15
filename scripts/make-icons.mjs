// Generates PWA / iOS home-screen icons (no external tools needed).
import fs from 'node:fs';
import { PNG } from 'pngjs';

function draw(size, { maskable = false } = {}) {
  const png = new PNG({ width: size, height: size });
  const S = 4; // supersampling
  const c = size / 2;
  const scale = maskable ? 0.8 : 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = [0, 0, 0];
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const px = x + (sx + 0.5) / S, py = y + (sy + 0.5) / S;
          const t = py / size;
          // background gradient: deep green -> teal
          let col = [14 + 10 * t, 92 - 20 * t, 64 + 30 * t];
          const dx = (px - c) / (size * scale), dy = (py - c) / (size * scale);
          const r = Math.hypot(dx, dy);
          // coin
          if (r < 0.30) col = [247, 201, 72];
          if (r < 0.30 && r > 0.25) col = [222, 165, 40];
          // "đ"-like mark: vertical stem + bowl
          const stem = dx > 0.04 && dx < 0.09 && dy > -0.17 && dy < 0.15;
          const bar = dx > 0.0 && dx < 0.13 && dy > -0.14 && dy < -0.105;
          const br = Math.hypot(dx + 0.01, dy - 0.06);
          const bowl = br < 0.1 && br > 0.055 && dx < 0.065;
          if (r < 0.25 && (stem || bar || bowl)) col = [120, 80, 10];
          acc = acc.map((v, i) => v + col[i]);
        }
      const p = (y * size + x) * 4;
      png.data[p] = acc[0] / (S * S);
      png.data[p + 1] = acc[1] / (S * S);
      png.data[p + 2] = acc[2] / (S * S);
      png.data[p + 3] = 255;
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
