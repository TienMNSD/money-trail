// Copy Tesseract worker, wasm core and English model into public/tesseract so the
// app can OCR fully offline (no CDN). Runs on postinstall and before build.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'public', 'tesseract');
fs.mkdirSync(out, { recursive: true });
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  // eng model reads VCB digits far better than vie (vie confuses 3 and 5 on this font).
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
];
for (const [src, dst] of files) {
  const from = path.join(root, src);
  if (!fs.existsSync(from)) {
    console.warn(`[ocr-assets] missing ${src} (run npm install)`);
    continue;
  }
  fs.copyFileSync(from, path.join(out, dst));
}
console.log(`[ocr-assets] copied to ${path.relative(root, out)}`);
