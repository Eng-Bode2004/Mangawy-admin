// Turns a chapter PDF into page pictures, in the browser: the server never has
// to open a PDF, and readers load one light picture per page.
import type { PDFDocumentProxy } from 'pdfjs-dist';

export interface PagePlan {
  /** Page of the PDF, from 1. */
  page: number;
  /** The part of it this picture shows, from the top (0..1). */
  from: number;
  to: number;
  width: number;
  height: number;
}
export interface PageImage {
  blob: Blob;
  width: number;
  height: number;
}

/** The server takes 3 MB a picture. */
const MAX_BYTES = 2.9 * 1024 * 1024;
export const MAX_PAGES = 600;

/**
 * How big each picture is. Webtoon strips (one very tall page) are cut into
 * several pictures: phones cannot show one that tall sharply.
 */
export function planPages(sizes: { width: number; height: number }[]): PagePlan[] {
  return sizes.flatMap(({ width, height }, i) => {
    const ratio = height / width;
    const parts = Math.max(1, Math.floor(ratio / 1.9));
    // Two pages scanned side by side need twice the width.
    const w = ratio < 0.95 ? 2400 : ratio >= 1.9 ? 1200 : 1600;
    const h = Math.round((w * ratio) / parts);
    return Array.from({ length: parts }, (_, p) => ({ page: i + 1, from: p / parts, to: (p + 1) / parts, width: w, height: h }));
  });
}

const reason = (e: unknown) => {
  const name = (e as Error)?.name;
  if (name === 'PasswordException') return 'This PDF is locked with a password. Save a copy without one and upload that.';
  if (name === 'InvalidPDFException') return 'This file is damaged or is not a PDF.';
  return `This PDF could not be opened (${(e as Error)?.message ?? 'unknown reason'}).`;
};

const toBlob = (c: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, type, quality));

async function encode(canvas: HTMLCanvasElement): Promise<Blob> {
  for (const quality of [0.86, 0.72, 0.55, 0.4]) {
    let blob = await toBlob(canvas, 'image/webp', quality);
    // Safari cannot write WebP and answers with a PNG.
    if (blob?.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality);
    if (!blob) throw new Error('The browser ran out of memory for this page. Close other tabs and try again.');
    if (blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('A page is too detailed to fit in 3 MB.');
}

export class PdfPages {
  private constructor(
    private readonly doc: PDFDocumentProxy,
    private readonly stop: () => void,
    readonly plan: PagePlan[],
  ) {}

  static async open(file: Blob): Promise<PdfPages> {
    const pdfjs = await import('pdfjs-dist');
    const thread = new Worker(new URL('./pdfWorker.ts', import.meta.url), { type: 'module' });
    const worker = pdfjs.PDFWorker.create({ port: thread });
    const stop = () => {
      worker.destroy();
      thread.terminate();
    };
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      // A file with any other ending can be renamed .pdf.
      if (!data.length) throw Object.assign(new Error('empty'), { name: 'InvalidPDFException' });
      const base = `${location.origin}${import.meta.env.BASE_URL}pdfjs/`;
      const doc = await pdfjs.getDocument({ data, worker, wasmUrl: `${base}wasm/`, cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/`, iccUrl: `${base}iccs/` }).promise;
      const sizes: { width: number; height: number }[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const { width, height } = (await doc.getPage(n)).getViewport({ scale: 1 });
        sizes.push({ width, height });
      }
      const plan = planPages(sizes);
      if (plan.length > MAX_PAGES) throw Object.assign(new Error(`it has ${plan.length} pages; a chapter can have up to ${MAX_PAGES}`), { name: 'TooLong' });
      return new PdfPages(doc, stop, plan);
    } catch (e) {
      stop();
      throw new Error(reason(e), { cause: e });
    }
  }

  /** Draws one planned picture. */
  async render(index: number): Promise<PageImage> {
    const p = this.plan[index]!;
    const page = await this.doc.getPage(p.page);
    const scale = p.width / page.getViewport({ scale: 1 }).width;
    const canvas = document.createElement('canvas');
    canvas.width = p.width;
    canvas.height = p.height;
    const context = canvas.getContext('2d', { alpha: false })!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, p.width, p.height);
    const viewport = page.getViewport({ scale, offsetY: -p.from * page.getViewport({ scale }).height });
    // 'print' draws without waiting for the screen, so it goes on in a background tab.
    await page.render({ canvas, canvasContext: context, viewport, intent: 'print' }).promise;
    const blob = await encode(canvas);
    canvas.width = canvas.height = 0;
    if (p.to === 1) page.cleanup();
    return { blob, width: p.width, height: p.height };
  }

  close() {
    this.stop();
  }
}

/** A cover picture at a sensible size (up to 1000 px wide). */
export async function coverPicture(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('This picture could not be opened. Use a JPG, PNG or WebP.');
  });
  const width = Math.min(1000, image.width);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((image.height * width) / image.width);
  const context = canvas.getContext('2d', { alpha: false })!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return encode(canvas);
}
