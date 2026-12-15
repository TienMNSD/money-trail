/**
 * Pure image preprocessing for OCR on Vietcombank dark-theme screenshots.
 * Works on raw RGBA buffers so it runs in the browser (canvas ImageData) and in tests (pngjs).
 * Steps: grayscale -> invert if background is dark -> scale -> threshold.
 */
export interface RGBAImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export function toGray(img: RGBAImage): Uint8Array {
  const { width, height, data } = img;
  const g = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) {
    g[i] = (data[p] * 299 + data[p + 1] * 587 + data[p + 2] * 114) / 1000;
  }
  return g;
}

/** Bilinear resize of a grayscale buffer. */
export function resizeGray(g: Uint8Array, w: number, h: number, nw: number, nh: number): Uint8Array {
  const out = new Uint8Array(nw * nh);
  const sx = w / nw;
  const sy = h / nh;
  for (let y = 0; y < nh; y++) {
    const fy = Math.max(0, (y + 0.5) * sy - 0.5);
    const y0 = Math.floor(fy);
    const y1 = Math.min(h - 1, y0 + 1);
    const dy = fy - y0;
    for (let x = 0; x < nw; x++) {
      const fx = Math.max(0, (x + 0.5) * sx - 0.5);
      const x0 = Math.floor(fx);
      const x1 = Math.min(w - 1, x0 + 1);
      const dx = fx - x0;
      const a = g[y0 * w + x0], b = g[y0 * w + x1], c = g[y1 * w + x0], d = g[y1 * w + x1];
      out[y * nw + x] = a * (1 - dx) * (1 - dy) + b * dx * (1 - dy) + c * (1 - dx) * dy + d * dx * dy;
    }
  }
  return out;
}

/** Otsu threshold value for a grayscale buffer. */
export function otsu(g: Uint8Array): number {
  const hist = new Array(256).fill(0);
  for (const v of g) hist[v]++;
  const total = g.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

export interface PreprocessOptions {
  /** Target width after scaling (Tesseract likes ~30px cap height). */
  targetWidth?: number;
  /** Apply binarization (default true). */
  binarize?: boolean;
}

/** Returns an RGBA image with black text on white background. */
export function preprocess(img: RGBAImage, opts: PreprocessOptions = {}): RGBAImage {
  const { targetWidth = 1800, binarize = true } = opts;
  let g = toGray(img);
  let w = img.width, h = img.height;
  if (targetWidth && w !== targetWidth) {
    const nh = Math.round((h * targetWidth) / w);
    g = resizeGray(g, w, h, targetWidth, nh);
    w = targetWidth; h = nh;
  }
  let mean = 0;
  for (const v of g) mean += v;
  mean /= g.length;
  if (mean < 128) for (let i = 0; i < g.length; i++) g[i] = 255 - g[i];
  if (binarize) {
    const t = otsu(g);
    for (let i = 0; i < g.length; i++) g[i] = g[i] > t ? 255 : 0;
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) {
    out[p] = out[p + 1] = out[p + 2] = g[i];
    out[p + 3] = 255;
  }
  return { width: w, height: h, data: out };
}
