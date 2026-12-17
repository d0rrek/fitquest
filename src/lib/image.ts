export interface PreparedImage {
  base64: string; // ohne data:-Präfix
  dataUrl: string;
  mediaType: 'image/jpeg';
  width: number;
  height: number;
}

/**
 * Verkleinert ein Foto (iPhone-Fotos sind 12–48 MP) auf max. `maxDim` px und
 * konvertiert es zu JPEG. Spart Upload-Zeit und API-Kosten; HEIC wird dabei
 * automatisch zu JPEG.
 */
export async function prepareImage(file: File, maxDim = 1280, quality = 0.82): Promise<PreparedImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
      el.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas nicht verfügbar.');
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    return { base64: dataUrl.split(',')[1], dataUrl, mediaType: 'image/jpeg', width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
