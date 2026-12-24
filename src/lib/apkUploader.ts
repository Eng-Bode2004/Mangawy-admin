// Sends the APK of an app update. Lives outside React, so it goes on while the
// admin moves around the dashboard. The server remembers which parts arrived:
// the same file again (after a reload or a lost connection) sends the rest.
import { ApiError, appApi, errorText, type AppRelease } from './api';

const PARTS_AT_ONCE = 4;

export interface ApkUpload {
  file: File;
  releaseId: string | null;
  sent: number;
  /** checking: all sent, the server is reading the version. */
  state: 'sending' | 'checking' | 'error';
  error: string | null;
  /** The server will not take this file: trying it again does not help. */
  refused: boolean;
}

async function sha256Hex(blob: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const cancelled = () => new DOMException('Cancelled', 'AbortError');

class ApkUploader {
  current: ApkUpload | null = null;
  /** The last one that arrived, so an open page can show it. */
  finished: AppRelease | null = null;
  private listeners = new Set<() => void>();
  private version = 0;
  private ctrl: AbortController | null = null;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.version;
  private set(next: ApkUpload | null) {
    this.current = next;
    this.version++;
    for (const l of this.listeners) l();
  }

  get busy() {
    return !!this.current && this.current.state !== 'error';
  }

  start(file: File) {
    if (this.busy) return;
    const ctrl = new AbortController();
    this.ctrl = ctrl;
    this.set({ file, releaseId: null, sent: 0, state: 'sending', error: null, refused: false });
    const patch = (p: Partial<ApkUpload>) => !ctrl.signal.aborted && this.current && this.set({ ...this.current, ...p });
    this.send(file, ctrl.signal, patch).then(
      (release) => {
        if (ctrl.signal.aborted) return;
        this.finished = release;
        this.set(null);
      },
      (e) => patch({ state: 'error', error: errorText(e), refused: e instanceof ApiError && e.status === 400 }),
    );
  }
  retry() {
    if (this.current?.state === 'error') this.start(this.current.file);
  }
  /** Stops it. What arrived is dropped on the server too. */
  async cancel() {
    const id = this.current?.releaseId;
    this.ctrl?.abort();
    this.set(null);
    if (id) await appApi.remove(id).catch(() => undefined);
  }

  private async send(file: File, signal: AbortSignal, patch: (p: Partial<ApkUpload>) => void) {
    const up = await this.withRetry(signal, () => appApi.start({ fileName: file.name, sizeBytes: file.size, fileKey: `${file.name}:${file.size}:${file.lastModified}` }));
    const have = new Set(up.have);
    const queue = Array.from({ length: Math.ceil(file.size / up.partBytes) }, (_, i) => i);
    const part = (i: number) => file.slice(i * up.partBytes, (i + 1) * up.partBytes);
    let sent = queue.filter((i) => have.has(i)).reduce((sum, i) => sum + part(i).size, 0);
    patch({ releaseId: up.id, sent });
    const left = queue.filter((i) => !have.has(i));
    const worker = async () => {
      for (let i = left.shift(); i !== undefined; i = left.shift()) {
        const index = i;
        const blob = part(index);
        const hash = await sha256Hex(blob);
        await this.withRetry(signal, () => appApi.sendPart(up.id, index, blob, hash, signal));
        patch({ sent: (sent += blob.size) });
      }
    };
    try {
      await Promise.all(Array.from({ length: PARTS_AT_ONCE }, worker));
    } catch (e) {
      left.length = 0; // The other workers stop too.
      throw e;
    }
    patch({ state: 'checking' });
    return this.withRetry(signal, () => appApi.finish(up.id));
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

export const apkUploader = new ApkUploader();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (apkUploader.busy) e.preventDefault();
  });
}
