export const MAX_SCRIPT_PAGES = 4;

/**
 * Total image payload cap across all uploaded pages (in data-URL characters / approx bytes).
 * Leaves comfortable headroom under Firestore's 1 MiB document cap for a 90s voice note (<= 450 KB),
 * red-pen annotations, rubric scores, and metadata.
 */
export const MAX_TOTAL_IMAGES_CHARS = 500_000;

/** Hard cap for any single element stored inside Firestore uploadedImageUrls[] */
export const MAX_MULTI_PAGE_ITEM_CHARS = 250_000;

/** Hard cap for a single-page upload stored in Firestore uploadedImageUrl */
export const MAX_SINGLE_PAGE_CHARS = 480_000;

export interface CompressionTarget {
  maxWidth: number;
  initialQuality: number;
  maxDataUrlChars: number;
}

/**
 * Computes optimal resize width, JPEG quality, and byte budget per page based on total page count.
 */
export function getCompressionTargetForPageCount(totalPages: number): CompressionTarget {
  const clamped = Math.max(1, Math.min(MAX_SCRIPT_PAGES, Math.round(totalPages)));
  if (clamped === 1) {
    return {
      maxWidth: 1200,
      initialQuality: 0.78,
      maxDataUrlChars: 420_000,
    };
  }
  if (clamped === 2) {
    return {
      maxWidth: 1050,
      initialQuality: 0.72,
      maxDataUrlChars: 225_000,
    };
  }
  if (clamped === 3) {
    return {
      maxWidth: 960,
      initialQuality: 0.68,
      maxDataUrlChars: 155_000,
    };
  }
  return {
    maxWidth: 880,
    initialQuality: 0.64,
    maxDataUrlChars: 118_000,
  };
}

/**
 * Computes aspect-preserving target dimensions capped at maxWidth.
 */
export function computeScaledDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth: number
): { width: number; height: number } {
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

/**
 * Normalizes script image fields (supporting both legacy single `uploadedImageUrl`
 * and multi-page `uploadedImageUrls`) into a deduplicated ordered array of up to MAX_SCRIPT_PAGES.
 */
export function normalizeScriptImageUrls(
  uploadedImageUrls?: string[] | null,
  uploadedImageUrl?: string | null
): string[] {
  const result: string[] = [];
  if (Array.isArray(uploadedImageUrls)) {
    for (const url of uploadedImageUrls) {
      if (typeof url === 'string' && url.trim().length > 0 && !result.includes(url)) {
        result.push(url);
      }
      if (result.length >= MAX_SCRIPT_PAGES) break;
    }
  }
  if (
    result.length === 0 &&
    typeof uploadedImageUrl === 'string' &&
    uploadedImageUrl.trim().length > 0
  ) {
    result.push(uploadedImageUrl);
  }
  return result;
}

/**
 * Reorders an array of pages immutably without mutating the source array.
 */
export function reorderPages<T>(pages: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= pages.length ||
    toIndex < 0 ||
    toIndex >= pages.length ||
    fromIndex === toIndex
  ) {
    return [...pages];
  }
  const copy = [...pages];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

/**
 * Formats byte counts cleanly for student upload cards (e.g. "124 KB", "1.8 MB").
 */
export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

/**
 * Computes percentage size savings between original image file and compressed JPEG data URL.
 */
export function computeCompressionSavingsPct(originalBytes: number, compressedBytes: number): number {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return 0;
  if (!Number.isFinite(compressedBytes) || compressedBytes >= originalBytes) return 0;
  return Math.max(0, Math.min(99, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100)));
}
