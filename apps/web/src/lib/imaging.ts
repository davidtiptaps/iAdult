/** Longest side, in pixels, of a photo before upload. Keeps passport scans readable and small. */
export const MAX_SIDE = 1600;

export function fitWithin(w: number, h: number, max = MAX_SIDE): { w: number; h: number } {
  const longest = Math.max(w, h);
  if (longest <= max) return { w, h };
  const k = max / longest;
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/**
 * Photos are resized and saved as JPEG before upload. PDFs and other files pass through untouched.
 * If the browser cannot decode the image (for example HEIC without support) the original is kept.
 */
export async function prepareUpload(file: File): Promise<{ blob: Blob; name: string; mime: string }> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return { blob: file, name: file.name, mime: file.type || 'application/octet-stream' };
  try {
    const bmp = await createImageBitmap(file);
    const { w, h } = fitWithin(bmp.width, bmp.height);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return { blob: file, name: file.name, mime: file.type };
    return { blob, name: file.name.replace(/\.[^.]+$/, '') + '.jpg', mime: 'image/jpeg' };
  } catch {
    return { blob: file, name: file.name, mime: file.type };
  }
}
