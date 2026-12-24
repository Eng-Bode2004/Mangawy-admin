// Sends chapter PDFs one after another. Lives outside React, so it goes on
// while the admin moves around the dashboard. The server remembers which pages
// arrived: the same PDF again (after a reload or a lost connection) sends the rest.
import { ApiError, errorText, mangaApi } from './api';
import { PdfPages } from './pdfPages';

const PAGES_AT_ONCE = 4;
/** Goes up when the pictures are made differently, so old and new ones never mix in a chapter. */
const PICTURES = 1;

export type ChapterState = 'waiting' | 'opening' | 'sending' | 'done' | 'error' | 'cancelled';
export interface ChapterItem {
  key: string;
  mangaId: string;
  mangaTitle: string;
  number: number;
  file: File;
  state: ChapterState;
  sent: number;
  total: number;
  error: string | null;
}
const RUNNING: ChapterState[] = ['opening', 'sending'];
const cancelled = () => new DOMException('Cancelled', 'AbortError');

class ChapterUploader {
  items: ChapterItem[] = [];
  private listeners = new Set<() => void>();
  private version = 0;
  private running: { key: string; ctrl: AbortController } | null = null;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.version;
  private set(items: ChapterItem[]) {
    this.items = items;
    this.version++;
    for (const l of this.listeners) l();
  }
  private patch(key: string, p: Partial<ChapterItem>) {
    this.set(this.items.map((i) => (i.key === key ? { ...i, ...p } : i)));
  }

  get busy() {
    return this.items.some((i) => i.state === 'waiting' || RUNNING.includes(i.state));
  }
  of = (mangaId: string) => this.items.filter((i) => i.mangaId === mangaId);

  add(manga: { id: string; title: string }, files: { number: number; file: File }[]) {
    const added = [...files].sort((a, b) => a.number - b.number).map(({ number, file }) => ({ key: `${manga.id}:${number}`, mangaId: manga.id, mangaTitle: manga.title, number, file, state: 'waiting' as const, sent: 0, total: 0, error: null }));
    // Another PDF for a chapter that is on its way takes its place.
    for (const a of added) if (this.running?.key === a.key) this.running.ctrl.abort();
    this.set([...this.items.filter((i) => !added.some((a) => a.key === i.key)), ...added]);
    void this.pump();
  }
  retry(key: string) {
    this.patch(key, { state: 'waiting', error: null });
    void this.pump();
  }
  /** Stops it. What arrived is dropped on the server too. */
  cancel(key: string) {
    if (this.running?.key === key) this.running.ctrl.abort();
    this.patch(key, { state: 'cancelled' });
  }
  clear(mangaId: string) {
    this.set(this.items.filter((i) => i.mangaId !== mangaId || i.state === 'waiting' || RUNNING.includes(i.state)));
  }
  forget(mangaId: string) {
    for (const i of this.of(mangaId)) this.cancel(i.key);
    this.set(this.items.filter((i) => i.mangaId !== mangaId));
  }

  private async pump() {
    if (this.running) return;
    const next = this.items.find((i) => i.state === 'waiting');
    if (!next) return;
    const ctrl = new AbortController();
    this.running = { key: next.key, ctrl };
    // Only while this file is still the one for the chapter.
    const patch = (p: Partial<ChapterItem>) => this.items.some((i) => i.key === next.key && i.file === next.file && i.state !== 'cancelled') && this.patch(next.key, p);
    try {
      await this.send(next, ctrl.signal, patch);
      patch({ state: 'done' });
    } catch (e) {
      if (!ctrl.signal.aborted) patch({ state: 'error', error: errorText(e) });
    } finally {
      this.running = null;
      void this.pump();
    }
  }

  private async send(item: ChapterItem, signal: AbortSignal, patch: (p: Partial<ChapterItem>) => void) {
    patch({ state: 'opening' });
    const pdf = await PdfPages.open(item.file);
    let chapterId = '';
    try {
      if (signal.aborted) throw cancelled();
      const total = pdf.plan.length;
      const up = await mangaApi.startChapter(item.mangaId, { number: item.number, pageCount: total, fileKey: `${item.file.name}:${item.file.size}:${item.file.lastModified}:${PICTURES}` });
      chapterId = up.chapterId;
      const have = new Set(up.have);
      const queue = Array.from({ length: total }, (_, i) => i).filter((i) => !have.has(i + 1));
      let sent = have.size;
      patch({ state: 'sending', sent, total });
      // Pages are drawn one at a time and sent several at a time.
      let drawing: Promise<unknown> = Promise.resolve();
      const worker = async () => {
        for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
          const index = i;
          const drawn = drawing.then(() => {
            if (signal.aborted) throw cancelled();
            return pdf.render(index);
          });
          drawing = drawn.catch(() => undefined);
          const image = await drawn;
          await this.withRetry(signal, () => mangaApi.sendPage(chapterId, up.uploadId, index + 1, image, signal));
          patch({ sent: ++sent });
        }
      };
      try {
        await Promise.all(Array.from({ length: PAGES_AT_ONCE }, worker));
      } catch (e) {
        queue.length = 0; // The other workers stop too.
        throw e;
      }
      await this.withRetry(signal, () => mangaApi.finishChapter(chapterId, up.uploadId));
    } catch (e) {
      const still = this.items.find((i) => i.key === item.key);
      if (signal.aborted && chapterId && still?.state === 'cancelled') await mangaApi.cancelChapter(chapterId).catch(() => undefined);
      throw e;
    } finally {
      pdf.close();
    }
  }

  private async withRetry<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      if (signal.aborted) throw cancelled();
      try {
        return await run();
      } catch (e) {
        const again = e instanceof ApiError && (e.isNetwork || e.status >= 500 || e.status === 429);
        if (!again || attempt >= 6 || signal.aborted) throw e;
        await new Promise((r) => setTimeout(r, Math.min(20_000, 700 * 2 ** attempt)));
      }
    }
  }
}

export const chapterUploader = new ChapterUploader();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (chapterUploader.busy) e.preventDefault();
  });
}
