// Bulk episode uploader. Lives outside React so uploads keep going while the
// admin moves around the dashboard.
// - Files go up in chunks (size chosen by the server), several chunks and
//   several files at a time; every chunk carries its SHA-256 and is retried.
// - The server remembers which chunks arrived. Dropping the same file again
//   (even after a reload or a crash) sends only the missing chunks.
// - Subtitle files dropped with the videos ("05.ar.srt", "Show - 05 [Arabic].ass")
//   are attached to the video with the same name.
import { ApiError, errorText, importApi, type UploadDto } from './api';

export const VIDEO_EXT = ['mkv', 'mp4', 'm4v', 'mov', 'webm', 'avi', 'ts', 'm2ts', 'mts', 'wmv', 'flv', 'mpg', 'mpeg', 'ogv'];
export const SUB_EXT = ['srt', 'vtt', 'ass', 'ssa'];
const FILES_AT_ONCE = 2;
// Each chunk waits for the server to store it; more at once keeps the line busy.
const CHUNKS_AT_ONCE = 6;

export type ItemState = 'waiting' | 'starting' | 'uploading' | 'finishing' | 'sent' | 'error' | 'cancelled';

export interface UploadItem {
  key: string;
  file: File;
  path: string;
  subtitles: File[];
  batchId: string;
  state: ItemState;
  sentBytes: number;
  bytesPerSecond: number;
  resumed: boolean;
  error: string | null;
  upload: UploadDto | null;
  /** Uploaded straight to this episode (from the Anime page). */
  episodeId?: string;
  replaceExisting?: boolean;
}

type Listener = () => void;
const ext = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
const stem = (name: string) => name.replace(/\.[^./]+$/, '');
const folder = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const LANG_SUFFIX = /(?:[._-]|\s)*(?:\.([a-z]{2,3}(?:-[a-z]{2})?)|[[(]([a-z]+)[\])])\s*$/i;
const subtitleBase = (name: string) => stem(name).replace(LANG_SUFFIX, '').trim().toLowerCase();

async function sha256Hex(blob: Blob) {
  const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

class Uploader {
  items: UploadItem[] = [];
  private listeners = new Set<Listener>();
  private controllers = new Map<string, AbortController>();
  private version = 0;
  private polling: ReturnType<typeof setInterval> | null = null;

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  snapshot = () => this.version;
  private emit() {
    this.version++;
    for (const l of this.listeners) l();
  }
  private patch(key: string, p: Partial<UploadItem>) {
    this.items = this.items.map((i) => (i.key === key ? { ...i, ...p } : i));
    this.emit();
  }

  get busy() {
    return this.items.some((i) => ['starting', 'uploading', 'finishing'].includes(i.state));
  }

  /** Adds dropped files (videos and their subtitle files). Returns what was skipped. */
  add(entries: { file: File; path: string }[]) {
    const batchId = crypto.randomUUID();
    const videos = entries.filter((e) => VIDEO_EXT.includes(ext(e.file.name)));
    const subs = entries.filter((e) => SUB_EXT.includes(ext(e.file.name)));
    const skipped = entries.filter((e) => !videos.includes(e) && !subs.includes(e)).map((e) => e.path);
    const used = new Set<File>();
    for (const v of videos) {
      const key = `${v.path}:${v.file.size}:${v.file.lastModified}`;
      if (this.items.some((i) => i.key === key && !['error', 'cancelled'].includes(i.state))) continue;
      const base = stem(v.file.name).toLowerCase();
      const mine = subs.filter((s) => folder(s.path) === folder(v.path) && subtitleBase(s.file.name) === base);
      mine.forEach((s) => used.add(s.file));
      this.items = [...this.items.filter((i) => i.key !== key), { key, file: v.file, path: v.path, subtitles: mine.map((s) => s.file), batchId, state: 'waiting', sentBytes: 0, bytesPerSecond: 0, resumed: false, error: null, upload: null }];
    }
    // Subtitles dropped after their video join it.
    for (const sub of subs.filter((x) => !used.has(x.file))) {
      const target = this.items.find((i) => folder(i.path) === folder(sub.path) && stem(i.file.name).toLowerCase() === subtitleBase(sub.file.name) && !['error', 'cancelled'].includes(i.state));
      if (!target) continue;
      used.add(sub.file);
      if (target.upload) {
        void importApi
          .subtitle(target.upload.id, sub.file, sub.file.name)
          .then((u) => this.patch(target.key, { upload: { ...target.upload!, ...u } }))
          .catch((e) => this.patch(target.key, { error: `Subtitle ${sub.file.name}: ${errorText(e)}` }));
      } else {
        this.patch(target.key, { subtitles: [...target.subtitles, sub.file] });
      }
    }
    this.emit();
    this.pump();
    return { videos: videos.length, subtitles: used.size, unmatchedSubtitles: subs.filter((s) => !used.has(s.file)).map((s) => s.path), skipped };
  }

  /** One video (and its subtitle files) for a known episode: no file-name matching needed. */
  addForEpisode(episodeId: string, video: File, subtitles: File[] = [], replaceExisting = false) {
    if (!VIDEO_EXT.includes(ext(video.name))) throw new Error(`.${ext(video.name) || '?'} is not a video file (${VIDEO_EXT.join(', ')}).`);
    const key = `episode:${episodeId}:${video.name}:${video.size}:${video.lastModified}`;
    if (this.items.some((i) => i.key === key && !['error', 'cancelled'].includes(i.state))) return key;
    this.items = [
      ...this.items.filter((i) => i.key !== key),
      { key, file: video, path: video.name, subtitles: subtitles.filter((f) => SUB_EXT.includes(ext(f.name))), batchId: crypto.randomUUID(), state: 'waiting', sentBytes: 0, bytesPerSecond: 0, resumed: false, error: null, upload: null, episodeId, replaceExisting },
    ];
    this.emit();
    this.pump();
    return key;
  }

  /** Uploads started for an episode, newest last. */
  forEpisode(episodeId: string) {
    return this.items.filter((i) => i.episodeId === episodeId || i.upload?.match.episodeId === episodeId);
  }

  retry(key: string) {
    this.patch(key, { state: 'waiting', error: null });
    this.pump();
  }

  cancel(key: string) {
    this.controllers.get(key)?.abort();
    const item = this.items.find((i) => i.key === key);
    this.patch(key, { state: 'cancelled' });
    if (item?.upload && ['UPLOADING', 'NEEDS_REVIEW', 'FAILED'].includes(item.upload.status)) void importApi.cancel(item.upload.id).catch(() => undefined);
    this.pump();
  }

  /** Drops an episode's finished uploads from this page (its video was deleted). */
  forgetEpisode(episodeId: string) {
    const gone = new Set(this.forEpisode(episodeId).filter((i) => i.state === 'sent').map((i) => i.key));
    if (!gone.size) return;
    this.items = this.items.filter((i) => !gone.has(i.key));
    this.emit();
  }

  clearFinished() {
    this.items = this.items.filter((i) => !['sent', 'cancelled'].includes(i.state) || (i.upload && !['READY', 'DUPLICATE', 'CANCELLED', 'FAILED'].includes(i.upload.status)));
    this.emit();
  }

  private pump() {
    const running = this.items.filter((i) => ['starting', 'uploading', 'finishing'].includes(i.state)).length;
    const next = this.items.filter((i) => i.state === 'waiting').slice(0, Math.max(0, FILES_AT_ONCE - running));
    for (const item of next) void this.run(item.key);
    this.ensurePolling();
  }

  private async run(key: string) {
    const ctrl = new AbortController();
    this.controllers.set(key, ctrl);
    const item = this.items.find((i) => i.key === key)!;
    try {
      this.patch(key, { state: 'starting', error: null });
      const { upload, resumed } = await importApi.createUpload({ fileName: item.file.name, relativePath: item.path, sizeBytes: item.file.size, lastModified: item.file.lastModified, mimeType: item.file.type || undefined, batchId: item.batchId, episodeId: item.episodeId, replaceExisting: item.replaceExisting });
      const have = new Set(upload.receivedChunks);
      let sent = upload.bytesReceived;
      this.patch(key, { upload, resumed, state: 'uploading', sentBytes: sent });
      for (const sub of this.items.find((i) => i.key === key)?.subtitles ?? item.subtitles) await importApi.subtitle(upload.id, sub, sub.name).catch((e) => this.patch(key, { error: `Subtitle ${sub.name}: ${errorText(e)}` }));

      const queue = [...Array(upload.totalChunks).keys()].filter((i) => !have.has(i));
      const started = performance.now();
      const startBytes = sent;
      const worker = async () => {
        for (;;) {
          const index = queue.shift();
          if (index === undefined) return;
          const blob = item.file.slice(index * upload.chunkSize, Math.min(item.file.size, (index + 1) * upload.chunkSize));
          const hash = await sha256Hex(blob);
          for (let attempt = 1; ; attempt++) {
            if (ctrl.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
            try {
              await importApi.sendChunk(upload.id, index, blob, hash, ctrl.signal);
              break;
            } catch (e) {
              if ((e as Error).name === 'AbortError') throw e;
              const retryable = !(e instanceof ApiError) || e.isNetwork || e.status >= 500 || e.status === 429;
              if (!retryable || attempt >= 6) throw e;
              await new Promise((r) => setTimeout(r, Math.min(30_000, 1000 * 2 ** attempt)));
            }
          }
          sent += blob.size;
          const secs = (performance.now() - started) / 1000;
          this.patch(key, { sentBytes: sent, bytesPerSecond: secs > 0.5 ? (sent - startBytes) / secs : 0 });
        }
      };
      await Promise.all(Array.from({ length: CHUNKS_AT_ONCE }, worker));
      this.patch(key, { state: 'finishing' });
      const done = await importApi.complete(upload.id);
      this.patch(key, { state: 'sent', upload: done, sentBytes: item.file.size });
    } catch (e) {
      if ((e as Error).name === 'AbortError') this.patch(key, { state: 'cancelled' });
      else this.patch(key, { state: 'error', error: errorText(e) });
    } finally {
      this.controllers.delete(key);
      this.pump();
    }
  }

  /** Follows sent files through inspection and processing. */
  private ensurePolling() {
    if (this.polling) return;
    this.polling = setInterval(async () => {
      const open = this.items.filter((i) => i.upload && (i.state === 'sent' || i.state === 'uploading') && !['READY', 'FAILED', 'DUPLICATE', 'CANCELLED', 'EXPIRED', 'NEEDS_REVIEW'].includes(i.upload.status));
      if (!open.length) {
        if (!this.busy && this.polling) {
          clearInterval(this.polling);
          this.polling = null;
        }
        return;
      }
      for (const batch of new Set(open.map((i) => i.batchId))) {
        try {
          const page = await importApi.uploads({ batchId: batch, limit: 200 });
          const byId = new Map(page.items.map((u) => [u.id, u]));
          this.items = this.items.map((i) => (i.upload && byId.has(i.upload.id) && i.state === 'sent' ? { ...i, upload: byId.get(i.upload.id)! } : i));
          this.emit();
        } catch {
          // next tick
        }
      }
    }, 3000);
  }

  /** Re-reads one upload (after a manual assignment or retry). */
  async refresh(uploadId: string) {
    try {
      const u = await (await import('./api')).session.call<UploadDto>('GET', `/admin/import/uploads/${uploadId}`);
      this.items = this.items.map((i) => (i.upload?.id === uploadId ? { ...i, upload: u } : i));
      this.emit();
      this.ensurePolling();
    } catch {
      // ignore
    }
  }
}

export const uploader = new Uploader();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (uploader.busy) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

/** Files from a drop, walking dropped folders (keeps their relative paths). */
export async function filesFromDrop(dt: DataTransfer): Promise<{ file: File; path: string }[]> {
  const out: { file: File; path: string }[] = [];
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return [...dt.files].map((f) => ({ file: f, path: f.name }));
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
      out.push({ file, path: prefix + file.name });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const child of batch) await walk(child, `${prefix}${entry.name}/`);
      }
    }
  };
  for (const e of entries) await walk(e, '');
  return out;
}

export const filesFromInput = (list: FileList | null) => [...(list ?? [])].map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }));
