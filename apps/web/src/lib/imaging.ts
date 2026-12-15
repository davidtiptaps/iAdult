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

/** One page of a scan: JPEG bytes and their size in pixels. */
export interface ScanPage {
  jpeg: Uint8Array;
  w: number;
  h: number;
}

const PAGE_WIDTH_PT = 595; // A4 width; height follows the photo's shape

/**
 * Builds a PDF with one full-page JPEG per page. Written by hand (a PDF can hold a JPEG as is),
 * so no library is needed. Offsets in the cross-reference table are byte offsets into the file.
 */
export function buildPdf(pages: ScanPage[]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (b: Uint8Array | string) => {
    const u = typeof b === 'string' ? enc.encode(b) : b;
    parts.push(u);
    len += u.length;
  };
  const obj = (n: number, body: Array<Uint8Array | string>) => {
    offsets[n] = len;
    push(`${n} 0 obj\n`);
    body.forEach(push);
    push('\nendobj\n');
  };
  push('%PDF-1.4\n');
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  obj(2, [`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`]);
  pages.forEach((p, i) => {
    const page = 3 + i * 3;
    const hPt = Math.round((PAGE_WIDTH_PT * p.h) / p.w);
    const content = `q ${PAGE_WIDTH_PT} 0 0 ${hPt} 0 0 cm /Im0 Do Q`;
    obj(page, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH_PT} ${hPt}] /Resources << /XObject << /Im0 ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`]);
    obj(page + 1, [`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, '\nendstream']);
    obj(page + 2, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
  });
  const count = 3 + pages.length * 3;
  const xref = len;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function toScanPage(blob: Blob): Promise<ScanPage> {
  const bmp = await createImageBitmap(blob);
  const { w, h } = fitWithin(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const jpg = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
  if (!jpg) throw new Error('Could not read that photo');
  return { jpeg: new Uint8Array(await jpg.arrayBuffer()), w, h };
}

/** Merges several photos (in order) into one PDF. */
export async function photosToPdf(photos: Blob[], name: string): Promise<{ blob: Blob; name: string; mime: string }> {
  const pages = await Promise.all(photos.map(toScanPage));
  return { blob: new Blob([buildPdf(pages) as BlobPart], { type: 'application/pdf' }), name: `${name.replace(/\.[^.]+$/, '') || 'Scan'}.pdf`, mime: 'application/pdf' };
}
