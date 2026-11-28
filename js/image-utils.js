// Lightweight image downscaling & WebP encoding utilities
// Prevents multi-megabyte raw photos/wallpapers from bloating Chromium image decode RAM.

async function sourceToBitmap(input) {
  if (input instanceof Blob) {
    return createImageBitmap(input);
  }
  if (typeof input === 'string') {
    const res = await fetch(input);
    const blob = await res.blob();
    return createImageBitmap(blob);
  }
  throw new Error('Unsupported image input');
}

/**
 * Downscales any Blob/File or data URL to fit within maxDim and encodes as a compact WebP Blob.
 * Returns null if decoding fails (caller can fall back gracefully).
 */
export async function compressImageToBlob(input, maxDim = 1280, quality = 0.84) {
  let bitmap = null;
  try {
    bitmap = await sourceToBitmap(input);
    const { width, height } = bitmap;
    const scale = Math.min(1, maxDim / Math.max(width, height, 1));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(targetW, targetH);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      return await canvas.convertToBlob({ type: 'image/webp', quality });
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  } catch {
    return input instanceof Blob ? input : null;
  } finally {
    bitmap?.close?.();
  }
}

/**
 * Turns either a stored Blob or legacy dataUrl string into a renderable src and optional revokable ObjectURL.
 */
export function resolveMediaSource(stored) {
  if (!stored) return { src: '', objectUrl: null };
  if (stored instanceof Blob) {
    const objectUrl = URL.createObjectURL(stored);
    return { src: objectUrl, objectUrl };
  }
  if (typeof stored === 'string') {
    return { src: stored, objectUrl: null };
  }
  return { src: '', objectUrl: null };
}
