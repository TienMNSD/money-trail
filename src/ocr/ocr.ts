import { createWorker, OEM, type Worker } from 'tesseract.js';
import { preprocess } from './preprocess';

const base = `${import.meta.env.BASE_URL}tesseract/`;
let workerPromise: Promise<Worker> | null = null;

/** One shared worker, loaded from self-hosted assets (works offline). */
export function getWorker(onProgress?: (p: number) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${base}worker.min.js`,
      corePath: base,
      langPath: base,
      gzip: true,
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === 'recognizing text') onProgressRef?.(m.progress);
      },
    }).catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  onProgressRef = onProgress;
  return workerPromise;
}
let onProgressRef: ((p: number) => void) | undefined;

async function fileToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close?.();
  const img = ctx.getImageData(0, 0, c.width, c.height);
  // Keep native size (tested best for 1284px-wide iPhone screenshots); upscale small images.
  const targetWidth = c.width < 1000 ? 1300 : 0;
  const pre = preprocess(img, { targetWidth, binarize: false });
  c.width = pre.width;
  c.height = pre.height;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pre.data), pre.width, pre.height), 0, 0);
  return c;
}

export async function ocrImage(file: Blob, onProgress?: (p: number) => void): Promise<string> {
  const worker = await getWorker(onProgress);
  onProgressRef = onProgress;
  const canvas = await fileToCanvas(file);
  try {
    const { data } = await worker.recognize(canvas);
    return data.text;
  } finally {
    // iOS caps total canvas memory; free the bitmap right away.
    canvas.width = canvas.height = 0;
  }
}

export async function hashFile(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  if (crypto?.subtle) {
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback (non-secure context): cheap FNV-1a
  let h = 0x811c9dc5;
  const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 0x01000193);
  return `fnv-${(h >>> 0).toString(16)}-${u.length}`;
}
