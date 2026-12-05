import { computeDownscaledDimensions } from '../../engine/imageAnalyzer';

export interface LoadedPhotoPixels {
  fileName: string;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  originalPreviewUrl: string;
}

const MAX_ANALYSIS_EDGE = 500;

function loadImageElementFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Bild konnte nicht gelesen werden.'));
    };
    img.src = url;
  });
}

/**
 * Lädt ein lokales Bild (Drag & Drop, Cmd + V oder Datei-Picker) client-seitig,
 * skaliert es sofort auf maximal 500 px lange Kante herunter und liefert den RGBA-Puffer
 * sowie eine kompakte Data-URL für die Vorschau.
 */
export async function loadAndDownscalePhoto(
  blob: Blob,
  fileName = 'Zwischenablage'
): Promise<LoadedPhotoPixels> {
  const img = await loadImageElementFromBlob(blob);
  const originalWidth = img.naturalWidth || img.width;
  const originalHeight = img.naturalHeight || img.height;

  const { width, height } = computeDownscaledDimensions(
    originalWidth,
    originalHeight,
    MAX_ANALYSIS_EDGE
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas-Kontext nicht verfügbar.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const originalPreviewUrl = canvas.toDataURL('image/png');

  return {
    fileName,
    originalWidth,
    originalHeight,
    width,
    height,
    rgba: new Uint8ClampedArray(imageData.data),
    originalPreviewUrl,
  };
}

/**
 * Wandelt einen RGBA-Pixelpuffer (z. B. virtuell WB-neutralisiert oder Zonen-Maske)
 * schnell in eine lokale Data-URL für die Mini-Vorschau um.
 */
export function rgbaToPreviewDataUrl(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const imgData = ctx.createImageData(width, height);
  imgData.data.set(rgba);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}
