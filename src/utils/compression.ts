import {
  computeScaledDimensions,
  getCompressionTargetForPageCount,
} from './compressionBudget';

export * from './compressionBudget';

export interface CompressedScriptPage {
  id: string;
  fileName: string;
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  compressedInWorker: boolean;
}

export interface CompressOptions {
  maxWidth?: number;
  initialQuality?: number;
  maxDataUrlChars?: number;
}

export interface MultiPageCompressionProgress {
  completed: number;
  total: number;
  currentFileName: string;
}

interface WorkerCompressRequest {
  id: string;
  file: Blob;
  maxWidth: number;
  initialQuality: number;
  maxDataUrlChars: number;
}

interface WorkerCompressSuccess {
  id: string;
  ok: true;
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

interface WorkerCompressFailure {
  id: string;
  ok: false;
  error: string;
}

type WorkerCompressResponse = WorkerCompressSuccess | WorkerCompressFailure;

interface PendingJob {
  resolve: (value: Omit<CompressedScriptPage, 'id' | 'fileName'>) => void;
  reject: (reason: Error) => void;
}

/**
 * Self-contained Web Worker script executed off the main UI thread.
 * Uses createImageBitmap + OffscreenCanvas to resize and JPEG-compress multiple
 * handwritten script pages without blocking user interaction.
 */
export const COMPRESSION_WORKER_SOURCE = `
function computeScaledDimensions(sourceWidth, sourceHeight, maxWidth) {
  const safeW = Math.max(1, Math.round(sourceWidth));
  const safeH = Math.max(1, Math.round(sourceHeight));
  const safeMax = Math.max(1, Math.round(maxWidth));
  if (safeW <= safeMax) {
    return { width: safeW, height: safeH };
  }
  const scale = safeMax / safeW;
  return {
    width: safeMax,
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function uint8ToBase64(bytes) {
  const chunkSize = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode.apply(null, slice));
  }
  return btoa(parts.join(''));
}

async function blobToJpegDataUrl(blob) {
  const buffer = await blob.arrayBuffer();
  const base64 = uint8ToBase64(new Uint8Array(buffer));
  return 'data:image/jpeg;base64,' + base64;
}

async function compressOffMainThread(req) {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') {
    throw new Error('WORKER_FALLBACK');
  }

  const bitmap = await createImageBitmap(req.file);
  try {
    let currentMaxWidth = req.maxWidth;
    let finalBlob = null;
    let finalWidth = bitmap.width;
    let finalHeight = bitmap.height;
    const qualitySteps = [req.initialQuality, 0.62, 0.5, 0.4];

    for (let scaleAttempt = 0; scaleAttempt < 3; scaleAttempt += 1) {
      const dims = computeScaledDimensions(bitmap.width, bitmap.height, currentMaxWidth);
      const canvas = new OffscreenCanvas(dims.width, dims.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize offscreen 2D canvas context.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, dims.width, dims.height);
      ctx.drawImage(bitmap, 0, 0, dims.width, dims.height);

      for (let qIdx = 0; qIdx < qualitySteps.length; qIdx += 1) {
        const quality = qualitySteps[qIdx];
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: quality });
        const estimatedChars = Math.ceil((blob.size * 4) / 3) + 32;
        finalBlob = blob;
        finalWidth = dims.width;
        finalHeight = dims.height;

        if (estimatedChars <= req.maxDataUrlChars) {
          const dataUrl = await blobToJpegDataUrl(blob);
          if (dataUrl.length <= req.maxDataUrlChars) {
            return {
              id: req.id,
              ok: true,
              dataUrl: dataUrl,
              originalBytes: req.file.size,
              compressedBytes: blob.size,
              width: finalWidth,
              height: finalHeight,
            };
          }
        }
      }

      currentMaxWidth = Math.max(480, Math.round(currentMaxWidth * 0.78));
    }

    if (!finalBlob) {
      throw new Error('Could not encode image in background worker.');
    }

    const fallbackDataUrl = await blobToJpegDataUrl(finalBlob);
    if (fallbackDataUrl.length > req.maxDataUrlChars * 1.15) {
      throw new Error(
        'One of your script photos is too dense to fit within the page limit. Please crop closer to the writing.'
      );
    }

    return {
      id: req.id,
      ok: true,
      dataUrl: fallbackDataUrl,
      originalBytes: req.file.size,
      compressedBytes: finalBlob.size,
      width: finalWidth,
      height: finalHeight,
    };
  } finally {
    bitmap.close();
  }
}

self.onmessage = async function (event) {
  const req = event.data;
  try {
    const result = await compressOffMainThread(req);
    self.postMessage(result);
  } catch (err) {
    self.postMessage({
      id: req.id,
      ok: false,
      error: err && err.message ? err.message : 'Background image compression failed.',
    });
  }
};
`;

let sharedWorker: Worker | null = null;
let sharedWorkerUrl: string | null = null;
let workerUnavailable = false;
const pendingJobs = new Map<string, PendingJob>();

function canUseBackgroundWorker(): boolean {
  return (
    !workerUnavailable &&
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function'
  );
}

function getCompressionWorker(): Worker | null {
  if (!canUseBackgroundWorker()) return null;
  if (sharedWorker) return sharedWorker;

  try {
    const blob = new Blob([COMPRESSION_WORKER_SOURCE], {
      type: 'application/javascript',
    });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);

    worker.onmessage = (event: MessageEvent<WorkerCompressResponse>) => {
      const msg = event.data;
      const pending = pendingJobs.get(msg.id);
      if (!pending) return;
      pendingJobs.delete(msg.id);

      if (msg.ok) {
        pending.resolve({
          dataUrl: msg.dataUrl,
          originalBytes: msg.originalBytes,
          compressedBytes: msg.compressedBytes,
          width: msg.width,
          height: msg.height,
          compressedInWorker: true,
        });
      } else {
        pending.reject(new Error(msg.error));
      }
    };

    worker.onerror = () => {
      workerUnavailable = true;
      terminateCompressionWorker();
      for (const [, job] of pendingJobs) {
        job.reject(new Error('WORKER_FALLBACK'));
      }
      pendingJobs.clear();
    };

    sharedWorker = worker;
    sharedWorkerUrl = workerUrl;
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

export function terminateCompressionWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  if (sharedWorkerUrl) {
    URL.revokeObjectURL(sharedWorkerUrl);
    sharedWorkerUrl = null;
  }
}

async function compressOnMainThreadFallback(
  file: Blob,
  maxWidth: number,
  initialQuality: number,
  maxDataUrlChars: number
): Promise<Omit<CompressedScriptPage, 'id' | 'fileName'>> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read uploaded image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    image.src = rawDataUrl;
  });

  let currentMaxWidth = maxWidth;
  let lastDataUrl = '';
  let lastWidth = img.width;
  let lastHeight = img.height;
  const qualitySteps = [initialQuality, 0.62, 0.5, 0.4];

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const dims = computeScaledDimensions(img.width, img.height, currentMaxWidth);
    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize image compressor.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dims.width, dims.height);
    ctx.drawImage(img, 0, 0, dims.width, dims.height);

    for (const quality of qualitySteps) {
      const candidate = canvas.toDataURL('image/jpeg', quality);
      lastDataUrl = candidate;
      lastWidth = dims.width;
      lastHeight = dims.height;
      if (candidate.length <= maxDataUrlChars) {
        return {
          dataUrl: candidate,
          originalBytes: file.size,
          compressedBytes: Math.round((candidate.length - 23) * 0.75),
          width: lastWidth,
          height: lastHeight,
          compressedInWorker: false,
        };
      }
    }

    currentMaxWidth = Math.max(480, Math.round(currentMaxWidth * 0.78));
  }

  if (lastDataUrl.length > maxDataUrlChars * 1.15) {
    throw new Error(
      'Image is still too large after compression. Please crop tighter around the answer sheet.'
    );
  }

  return {
    dataUrl: lastDataUrl,
    originalBytes: file.size,
    compressedBytes: Math.round((lastDataUrl.length - 23) * 0.75),
    width: lastWidth,
    height: lastHeight,
    compressedInWorker: false,
  };
}

/**
 * Compresses a single script photo in the background Web Worker (OffscreenCanvas) so the UI
 * stays completely responsive, falling back to main-thread <canvas> only on legacy browsers.
 */
export async function compressScriptImageToPage(
  file: File,
  options?: CompressOptions
): Promise<CompressedScriptPage> {
  const defaultTarget = getCompressionTargetForPageCount(1);
  const maxWidth = options?.maxWidth ?? defaultTarget.maxWidth;
  const initialQuality = options?.initialQuality ?? defaultTarget.initialQuality;
  const maxDataUrlChars = options?.maxDataUrlChars ?? defaultTarget.maxDataUrlChars;

  const jobId = `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const worker = getCompressionWorker();

  let result: Omit<CompressedScriptPage, 'id' | 'fileName'>;

  if (worker) {
    try {
      result = await new Promise<Omit<CompressedScriptPage, 'id' | 'fileName'>>((resolve, reject) => {
        pendingJobs.set(jobId, { resolve, reject });
        const payload: WorkerCompressRequest = {
          id: jobId,
          file,
          maxWidth,
          initialQuality,
          maxDataUrlChars,
        };
        worker.postMessage(payload);
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'WORKER_FALLBACK') {
        result = await compressOnMainThreadFallback(file, maxWidth, initialQuality, maxDataUrlChars);
      } else {
        throw err;
      }
    }
  } else {
    result = await compressOnMainThreadFallback(file, maxWidth, initialQuality, maxDataUrlChars);
  }

  return {
    id: jobId,
    fileName: file.name || 'script-page.jpg',
    ...result,
  };
}

/**
 * Backward-compatible helper returning only the compressed JPEG data URL.
 */
export async function compressScriptImage(
  file: File,
  maxWidth = 1200,
  quality = 0.78
): Promise<string> {
  const page = await compressScriptImageToPage(file, {
    maxWidth,
    initialQuality: quality,
    maxDataUrlChars: 420_000,
  });
  return page.dataUrl;
}

/**
 * Compresses multiple script page photos off the main thread via the Web Worker,
 * dynamically sizing each page to fit cleanly within Firestore's document size limit.
 */
export async function compressScriptPages(
  files: File[],
  totalPageCount: number,
  onProgress?: (progress: MultiPageCompressionProgress) => void
): Promise<CompressedScriptPage[]> {
  const target = getCompressionTargetForPageCount(totalPageCount);
  const results: CompressedScriptPage[] = [];

  for (let idx = 0; idx < files.length; idx += 1) {
    const file = files[idx];
    onProgress?.({
      completed: idx,
      total: files.length,
      currentFileName: file.name || `Page ${idx + 1}`,
    });

    const compressed = await compressScriptImageToPage(file, target);
    results.push(compressed);
  }

  onProgress?.({
    completed: files.length,
    total: files.length,
    currentFileName: '',
  });

  return results;
}
