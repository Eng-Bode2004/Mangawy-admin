// Talks to the Mangawy backend (Backend/). The dashboard signs in through
// /admin/auth (password → emailed code → authenticator code) and gets an
// admin-dashboard session, which every /admin route requires.

import type { HomeLayout, toRequest } from './homeLayout';

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? 'https://mangawy-backend-mangawy.cloud.thalmet.com/api/v1';

/** Where requests really go: VITE_API_URL, or (when that is a relative path) the dev proxy's target. */
export const API_TARGET = API_URL.startsWith('/') ? `${(import.meta.env.VITE_API_TARGET as string | undefined) ?? location.origin}${API_URL}` : API_URL;

export class ApiError extends Error {
  constructor(
      readonly status: number,
      readonly code: string,
      message: string,
      readonly field?: string,
      readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
  get isNetwork() {
    return this.status === 0;
  }
}

// ── Types (shapes returned by the backend) ──────────────────────────────

export interface UserDto {
  id: string;
  username: string;
  email: string | null;
  accountStatus: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string | null;
}
export interface ProfileDto {
  displayName: string;
  avatarMediaId: string | null;
  bio: string;
  dateOfBirth: string | null;
  countryCode: string | null;
  profileVisibility: 'PUBLIC' | 'PRIVATE';
  websiteUrl: string | null;
}
export interface Me {
  user: UserDto;
  profile: ProfileDto | null;
  preferences: Record<string, unknown> | null;
  roles: string[];
  permissions: string[];
}
export interface SessionDto {
  id: string;
  deviceName: string | null;
  deviceType: string;
  operatingSystem: string | null;
  browser: string | null;
  ipAddress: string | null;
  lastUsedAt: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  current: boolean;
  kind?: 'APP' | 'ADMIN';
  status?: string;
}
export interface Overview {
  users: {
    total: number;
    verified: number;
    byStatus: Record<string, number>;
    newToday: number;
    new7Days: number;
    new30Days: number;
    dau: number;
    wau: number;
    mau: number;
    activeSessions: number;
  };
  signups: { date: string; count: number }[];
  roles: { role: string; count: number }[];
  providers: { provider: string; count: number }[];
  recentUsers: { id: string; username: string; displayName: string; accountStatus: string; createdAt: string }[];
}
export interface Health {
  status: 'ok' | 'degraded';
  environment: string;
  startedAt: string;
  uptimeSeconds: number;
  runtime: { bun: string | null; node: string; platform: string };
  memory: { rssMb: number; heapUsedMb: number; heapTotalMb: number };
  database: { ok: boolean; pingMs: number | null; name: string | null; sizeBytes: number | null; collections: Record<string, number> };
  mail: { configured: boolean; host: string | null; from: string };
  security: { accessTokenMinutes: number; refreshTokenDays: number; lockAfterFailures: number; lockMinutes: number; adminEmails: string[] };
  auditEntries: number;
}
export interface AuditItem {
  id: string;
  action: string;
  actorId: string | null;
  actorName: string | null;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
export interface AdminUserRow extends UserDto {
  displayName: string;
  roles: string[];
}
export interface AdminUserDetail {
  user: UserDto;
  profile: ProfileDto | null;
  identities: { id: string; provider: string; email: string | null; isVerified: boolean; lastAuthenticatedAt: string | null; createdAt: string | null }[];
  activeSessions: number;
  roles: string[];
  permissions: string[];
}
export interface RoleDto {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  isActive: boolean;
  permissions?: string[];
  createdAt: string | null;
}
export interface PermissionDto {
  id: string;
  name: string;
  resource: string;
  action: string;
  description: string;
}
export interface SecurityDto {
  twoFactorEnabled: boolean;
  twoFactorMethod: string | null;
  recoveryCodesLeft: number;
  hasPassword: boolean;
  lastPasswordChangedAt: string | null;
  lastSecurityEventAt: string | null;
  lockedUntil: string | null;
}

export type LoginStep =
    | { step: 'EMAIL_CODE'; challengeToken: string; firstTimeSetup: boolean; emailHint: string; expiresInSeconds: number }
    | { step: 'TOTP'; challengeToken: string; expiresInSeconds: number }
    | { step: 'DONE'; accessToken: string; refreshToken: string; expiresIn: number; me: Me };

// ── Low-level request ───────────────────────────────────────────────────

/** Binary request bodies (upload chunks, subtitle files) are sent as-is. */
const isRaw = (b: unknown): b is Blob | ArrayBuffer | Uint8Array => b instanceof Blob || b instanceof ArrayBuffer || b instanceof Uint8Array;

/**
 * Admin IP allow-list: once the backend says this network may not use the
 * dashboard, the whole app switches to the blocked screen (see App.tsx).
 */
type GateListener = (blockedIp: string | null | undefined) => void;
export const ipGate = {
  /** undefined = not blocked; string/null = blocked (the IP the backend saw, if any). */
  blockedIp: undefined as string | null | undefined,
  listeners: new Set<GateListener>(),
  block(ip: string | null) {
    this.blockedIp = ip;
    for (const l of this.listeners) l(ip);
  },
  reset() {
    this.blockedIp = undefined;
    for (const l of this.listeners) l(undefined);
  },
  subscribe(fn: GateListener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },
};

async function request<T>(method: string, path: string, body?: unknown, token?: string, extra: { headers?: Record<string, string>; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      signal: extra.signal,
      headers: {
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': isRaw(body) ? 'application/octet-stream' : 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...extra.headers,
      },
      body: body === undefined ? undefined : isRaw(body) ? (body as BodyInit) : JSON.stringify(body),
    });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK', 'Can’t reach the Mangawy API. Check your connection.');
  }
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    if (!json?.error && [502, 503, 504].includes(res.status)) {
      throw new ApiError(0, 'NETWORK', `The Mangawy API at ${API_TARGET} isn’t responding (${res.status}). Check that the backend is running.`);
    }
    const e = json?.error ?? {};
    if (res.status === 403 && e.details?.reason === 'ADMIN_IP_NOT_ALLOWED') ipGate.block(e.details.ip ?? null);
    throw new ApiError(res.status, e.code ?? `HTTP_${res.status}`, e.message ?? `Request failed (${res.status}).`, e.field, e.details);
  }
  return json as T;
}

// ── Session ─────────────────────────────────────────────────────────────

const REFRESH_KEY = 'mangawy_admin_refresh';
type Listener = (me: Me | null) => void;

/**
 * The signed-in admin. Access token in memory only; refresh token in
 * sessionStorage, so closing the tab signs out. Admin sessions last 12 hours.
 */
class AdminSession {
  private access: string | null = null;
  private accessExpiry = 0;
  private refreshing: Promise<void> | null = null;
  me: Me | null = null;
  private listeners = new Set<Listener>();

  private get refresh(): string | null {
    try {
      return sessionStorage.getItem(REFRESH_KEY);
    } catch {
      return null;
    }
  }
  private set refresh(v: string | null) {
    try {
      if (v) sessionStorage.setItem(REFRESH_KEY, v);
      else sessionStorage.removeItem(REFRESH_KEY);
    } catch {
      // storage blocked: the session lasts until reload
    }
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const l of this.listeners) l(this.me);
  }

  adopt(body: { accessToken: string; refreshToken: string; expiresIn: number; me?: Me }) {
    this.access = body.accessToken;
    this.accessExpiry = Date.now() + body.expiresIn * 1000;
    this.refresh = body.refreshToken;
    if (body.me) this.me = body.me;
    this.emit();
  }

  hasStoredSession() {
    return !!this.refresh;
  }

  async restore(): Promise<Me | null> {
    if (!this.refresh) return null;
    try {
      await this.doRefresh();
      this.me = await this.call<Me>('GET', '/me');
      this.emit();
      return this.me;
    } catch {
      this.clear();
      return null;
    }
  }

  private async doRefresh() {
    const token = this.refresh;
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in.');
    try {
      const body = await request<{ accessToken: string; refreshToken: string; expiresIn: number }>('POST', '/auth/refresh', { refreshToken: token });
      this.adopt(body);
    } catch (e) {
      if (e instanceof ApiError && !e.isNetwork) this.clear();
      throw e;
    }
  }

  private async token() {
    if (!this.access || Date.now() > this.accessExpiry - 30_000) {
      this.refreshing ??= this.doRefresh().finally(() => (this.refreshing = null));
      await this.refreshing;
    }
    return this.access!;
  }

  /** A signed-in request; refreshes once if the server says the token expired. */
  async call<T>(method: string, path: string, body?: unknown, extra: { headers?: Record<string, string>; signal?: AbortSignal } = {}): Promise<T> {
    try {
      return await request<T>(method, path, body, await this.token(), extra);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && this.refresh) {
        this.access = null;
        return request<T>(method, path, body, await this.token(), extra);
      }
      throw e;
    }
  }

  async signOut() {
    if (this.access) await request('POST', '/auth/logout', undefined, this.access).catch(() => undefined);
    this.clear();
  }

  clear() {
    this.access = null;
    this.accessExpiry = 0;
    this.refresh = null;
    this.me = null;
    this.emit();
  }
}

export const session = new AdminSession();

// ── Endpoints ───────────────────────────────────────────────────────────

export const authApi = {
  /** 200 when this network may use the admin dashboard; 403 ADMIN_IP_NOT_ALLOWED otherwise. */
  access: () => request<{ allowed: boolean; ip: string | null }>('GET', '/admin/auth/access'),
  login: (email: string, password: string) => request<LoginStep>('POST', '/admin/auth/login', { email, password }),
  verifyCode: (challengeToken: string, code: string) => request<LoginStep>('POST', '/admin/auth/verify-code', { challengeToken, code }),
  verifyTotp: (challengeToken: string, code: string) => request<LoginStep>('POST', '/admin/auth/verify-2fa', { challengeToken, code }),
  resend: (challengeToken: string) => request<{ sent: boolean; expiresInSeconds: number }>('POST', '/admin/auth/resend', { challengeToken }),
};

const qs = (params: Record<string, string | number | undefined>) => {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
  return p.length ? `?${p.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')}` : '';
};

export const adminApi = {
  overview: () => session.call<Overview>('GET', '/admin/stats/overview'),
  health: () => session.call<Health>('GET', '/admin/system/health'),
  audit: (q: { page?: number; limit?: number; action?: string; actorId?: string } = {}) => session.call<Page<AuditItem>>('GET', `/admin/audit${qs(q)}`),
  users: (q: { page?: number; limit?: number; search?: string; status?: string; role?: string }) => session.call<Page<AdminUserRow>>('GET', `/admin/users${qs(q)}`),
  user: (id: string) => session.call<AdminUserDetail>('GET', `/admin/users/${id}`),
  userSessions: (id: string) => session.call<{ items: SessionDto[] }>('GET', `/admin/users/${id}/sessions`),
  setStatus: (id: string, status: 'ACTIVE' | 'SUSPENDED' | 'BANNED', reason?: string) => session.call('PATCH', `/admin/users/${id}/status`, { status, reason }),
  /** Deletes the account and everything tied to it, for good. */
  deleteUser: (id: string) => session.call<{ deleted: boolean; username: string }>('DELETE', `/admin/users/${id}`),
  signOutUser: (id: string) => session.call<{ signedOutDevices: number }>('POST', `/admin/users/${id}/sessions/revoke`),
  grantRole: (id: string, role: string, expiresAt?: string) => session.call('POST', `/admin/users/${id}/roles`, { role, expiresAt }),
  revokeRole: (id: string, role: string) => session.call('DELETE', `/admin/users/${id}/roles/${role}`),
  roles: () => session.call<{ items: RoleDto[] }>('GET', '/admin/roles'),
  permissions: () => session.call<{ items: PermissionDto[] }>('GET', '/admin/permissions'),
  createRole: (body: { name: string; description?: string; permissions?: string[] }) => session.call<RoleDto>('POST', '/admin/roles', body),
  updateRole: (id: string, body: { name?: string; description?: string; isActive?: boolean; permissions?: string[] }) => session.call<RoleDto>('PATCH', `/admin/roles/${id}`, body),
  deleteRole: (id: string) => session.call('DELETE', `/admin/roles/${id}`),
  ipAllowlist: () => session.call<IpAllowlist>('GET', '/admin/security/ip-allowlist'),
  setIpAllowlist: (ips: { value: string; label?: string | null }[]) => session.call<IpAllowlist>('PUT', '/admin/security/ip-allowlist', { ips }),
};

/** Admin IP allow-list: empty = the dashboard works from any IP. */
export interface IpAllowlist {
  items: { id: string; value: string; label: string | null; createdAt: string }[];
  /** The IP the backend sees for this browser. */
  yourIp: string | null;
  /** ADMIN_IP_ALLOWLIST_OFF is set on the backend: the list is saved but not enforced. */
  switchedOff: boolean;
  /** What the backend received about this browser's address (older backends leave it out). */
  network?: {
    trustProxy: number | boolean | string;
    socketIp: string | null;
    headers: Record<string, string | null>;
  };
}

export const meApi = {
  me: () => session.call<Me>('GET', '/me'),
  security: () => session.call<SecurityDto>('GET', '/me/security'),
  sessions: () => session.call<{ items: SessionDto[] }>('GET', '/me/sessions'),
  revokeSession: (id: string) => session.call('DELETE', `/me/sessions/${id}`),
  totpSetup: () => session.call<{ secret: string; otpauthUrl: string }>('POST', '/me/security/2fa/totp/setup'),
  totpEnable: (code: string) => session.call<{ enabled: true; recoveryCodes: string[] }>('POST', '/me/security/2fa/totp/enable', { code }),
  twoFactorDisable: (code: string) => session.call('POST', '/me/security/2fa/disable', { code }),
  recoveryCodes: (code: string) => session.call<{ recoveryCodes: string[] }>('POST', '/me/security/2fa/recovery-codes', { code }),
  changePassword: (currentPassword: string, newPassword: string) =>
      session.call<{ signedOutDevices: number }>('POST', '/me/security/password', { currentPassword, newPassword }),
};

/** Human text for an error. */
// ── Streaming, licensing and catalogue (live) ──────────────────────────────
export interface Agreement {
  reference: string | null;
  territories: string[];
  distribution_types: string[];
  commercial_use: boolean;
  starts_at: string | null;
  expires_at: string | null;
  verified_at: string | null;
  notes: string | null;
}
export interface ProviderDto {
  id: string;
  name: string;
  providerType: string;
  adapter: 'MANGAWY_STORAGE' | 'LICENSED_ORIGIN' | 'PARTNER_EMBED';
  isActive: boolean;
  agreement: Agreement | null;
  agreementStatus: string;
  configuration: { origin_base_url?: string | null; allowed_hosts?: string[]; url_signing?: string; secret_env?: string | null; protocols?: string[] } | null;
  configurationProblems: string[];
  capabilities: Record<string, unknown>;
  timeoutMs: number;
  maxConcurrency: number;
  priority: number;
  health: { status?: string; checked_at?: string | null; latency_ms?: number | null; message?: string | null } | null;
  runtime: { breaker: { state: string; consecutiveFailures: number; retryAt: number | null }; queued: number };
  assets: number;
  activeLicenses: number;
}
export interface LicenseDto {
  _id: string;
  provider_id: string;
  providerName: string | null;
  content_type: string;
  content_id: string;
  territory_codes: string[];
  distribution_type: string;
  starts_at: string;
  ends_at: string;
  license_reference: string;
  status: string;
  daysLeft: number;
}
export interface FailureDto { id: string; code: string; message: string; providerName: string | null; operation: string | null; occurredAt: string }
export interface AdminAnimeRow { id: string; title: string; format: string; status: string; seasonYear: number | null; isPublished: boolean; episodes: number; publishedEpisodes: number; updatedAt: string }
export interface AniListItem { anilistId: number; title: string; nativeTitle: string | null; format: string | null; status: string | null; seasonYear: number | null; episodes: number | null; averageScore: number | null; coverUrl: string | null; genres: string[] }
export interface StreamingMetrics { counters: Record<string, number>; timings: Record<string, { count: number; avgMs: number; maxMs: number }> }

export const streamingApi = {
  providers: () => session.call<{ items: ProviderDto[] }>('GET', '/admin/streaming/providers'),
  createProvider: (body: Record<string, unknown>) => session.call<ProviderDto>('POST', '/admin/streaming/providers', body),
  recordAgreement: (id: string, body: Record<string, unknown>) => session.call<ProviderDto>('PUT', `/admin/streaming/providers/${id}/agreement`, body),
  enable: (id: string) => session.call<{ provider: ProviderDto; health: { status: string; message?: string } | null }>('POST', `/admin/streaming/providers/${id}/enable`),
  disable: (id: string) => session.call('POST', `/admin/streaming/providers/${id}/disable`),
  healthCheck: (id: string) => session.call<{ status: string; latencyMs?: number; message?: string }>('POST', `/admin/streaming/providers/${id}/health-check`),
  failures: (q: { providerId?: string; page?: number; limit?: number } = {}) => session.call<Page<FailureDto>>('GET', `/admin/streaming/failures${qs(q)}`),
  metrics: () => session.call<StreamingMetrics>('GET', '/admin/streaming/metrics'),
  licenses: (q: { status?: string; page?: number; limit?: number } = {}) => session.call<Page<LicenseDto>>('GET', `/admin/streaming/licenses${qs(q)}`),
  createLicense: (body: Record<string, unknown>) => session.call<LicenseDto>('POST', '/admin/streaming/licenses', body),
  revokeLicense: (id: string) => session.call('POST', `/admin/streaming/licenses/${id}/revoke`),
  anime: (q: { q?: string; page?: number; limit?: number } = {}) => session.call<Page<AdminAnimeRow>>('GET', `/admin/catalog/anime${qs(q)}`),
  setPublished: (id: string, isPublished: boolean) => session.call('PATCH', `/admin/catalog/anime/${id}`, { is_published: isPublished }),
  aniListSearch: (q: string) => session.call<{ items: AniListItem[] }>('GET', `/admin/catalog/anilist/search${qs({ q })}`),
  aniListBrowse: (kind: string) => session.call<{ items: AniListItem[] }>('GET', `/admin/catalog/anilist/browse${qs({ kind })}`),
  aniListImport: (anilistId: number) => session.call<{ animeId: string; created: boolean; title: string; episodesCreated: number }>('POST', '/admin/catalog/anilist/import', { anilistId }),
};

// ── Anime import & upload ───────────────────────────────────────────────

export interface JobProgressDto { current: number; total: number | null; message: string | null }
export interface JobDto {
  _id: string;
  type: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  payload: Record<string, unknown>;
  progress: JobProgressDto;
  result: Record<string, unknown> | null;
  error: string | null;
  attempts: number;
  max_attempts: number;
  run_after: string;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}
export interface ImportOverview {
  catalogue: { anime: number; published: number; seasons: number; episodes: number; fromAniList: number; episodesReady: number; episodesMissingVideo: number; discoveredLast7Days: number };
  uploads: { byStatus: Record<string, number>; pending: number; needsReview: number; failed: number; ready: number; uploadedBytes: number };
  jobs: { byStatus: Record<string, number>; byType: Record<string, Record<string, number>>; worker: { running: boolean; active?: { id: string; type: string }[] } };
  rights: { providerId: string; providerName: string; active: boolean; agreement: { reference: string; territories: string[]; expiresAt: string; verifiedAt: string } | null };
  limits: { maxFileBytes: number; chunkBytes: number; protocols: string[] };
  /** Can the server store a video right now? (missing on older backends) */
  storage?: { ok: boolean; path: string; usingFallback: boolean; bucket: boolean; message: string | null; freeBytes?: number };
}
export interface SyncStatus {
  scheduleEnabled: boolean;
  schedule: { name: string; everyMinutes: number; description: string; syncType: string | null }[];
  lastRuns: { syncType: string; at: string; status: string; processed: number; failed: number; error: string | null }[];
  recent: { id: string; syncType: string; status: string; processed: number; failed: number; startedAt: string | null; completedAt: string | null; error: string | null }[];
  running: { id: string; type: string; progress: JobProgressDto; startedAt: string | null }[];
  queued: { id: string; type: string; runAfter: string }[];
  errors: { id: string; type: string; error: string | null; at: string; attempts: number }[];
  newestTitles: { id: string; title: string; format: string; seasonYear: number | null; status: string; discoveredAt: string; isPublished: boolean }[];
}
export interface UploadCandidate { animeId: string; title: string; format: string | null; seasonYear: number | null; score: number }
export interface UploadDto {
  id: string;
  batchId: string;
  status: 'UPLOADING' | 'UPLOADED' | 'INSPECTING' | 'NEEDS_REVIEW' | 'QUEUED' | 'PROCESSING' | 'READY' | 'FAILED' | 'DUPLICATE' | 'CANCELLED' | 'EXPIRED';
  /** MEGA, MP4 (a direct link): the server downloads the file itself (missing on older backends). */
  source?: 'BROWSER' | 'MEGA' | 'MP4';
  fileName: string;
  relativePath: string;
  sizeBytes: number;
  chunkSize: number;
  totalChunks: number;
  receivedChunks: number[];
  bytesReceived: number;
  /** Waiting for MEGA's download limit; continues by itself then. */
  resumeAt?: string | null;
  sha256: string | null;
  duplicateOf: string | null;
  match: {
    status: 'AUTO' | 'SUGGESTED' | 'MANUAL' | 'UNMATCHED';
    confidence: number;
    animeId: string | null;
    episodeId: string | null;
    seasonNumber: number | null;
    episodeNumber: number | null;
    parsed: { title: string | null; season: number | null; episode: number | null; special: string | null; year: number | null; resolution: string | null };
    candidates: UploadCandidate[];
    reasons: string[];
    matchedBy: string | null;
  };
  probe: { duration_seconds: number; width: number; height: number; video_codec: string; container: string; frame_rate: number | null; bitrate: number | null; audio: { language: string; codec: string; channels: number | null }[]; subtitles: { language: string; codec: string; isText: boolean }[] } | null;
  sidecarSubtitles: { language: string; filename: string; isDefault: boolean }[];
  replaceExisting: boolean;
  stage: string | null;
  stagesDone: string[];
  error: string | null;
  attempts: number;
  jobId: string | null;
  subtitleLanguages: string[];
  streamingAssetIds: string[];
  animeTitle: string | null;
  episodeTitle: string | null;
  createdAt: string;
  updatedAt: string;
  /** The whole file had arrived / conversion began (missing on older backends). */
  uploadedAt?: string | null;
  processingStartedAt?: string | null;
  completedAt: string | null;
}
export interface MissingRow { animeId: string; title: string; format: string | null; seasonYear: number | null; status: string | null; episodes: number; ready: number; missing: number; missingNumbers: string }
export interface TitleHit { id: string; title: string; format: string; seasonYear: number | null; episodes: number | null; status: string; alternativeTitles: string[] }
export interface EpisodeState { id: string; seasonNumber: number; number: number; title: string | null; durationSeconds: number | null; state: 'READY' | 'PROCESSING' | 'FAILED' | 'NEEDS_REVIEW' | 'MISSING_VIDEO'; uploadId: string | null; uploadError: string | null }
export interface StorageDto {
  providers: { id: string; name: string; type: string; bytes: number; assets: number; byMediaType: Record<string, number> }[];
  tempUploads: { bytes: number; files: number };
  disk: { totalBytes: number; freeBytes: number } | null;
  mediaRoot: string;
}

export const importApi = {
  overview: () => session.call<ImportOverview>('GET', '/admin/import/overview'),
  storage: () => session.call<StorageDto>('GET', '/admin/import/storage'),
  sync: () => session.call<SyncStatus>('GET', '/admin/import/sync'),
  runSync: (body: Record<string, unknown>) => session.call<{ job: JobDto; created: boolean }>('POST', '/admin/import/sync', body),
  missing: (q: { search?: string; onlyPartial?: string; page?: number; limit?: number } = {}) => session.call<Page<MissingRow> & { total: number }>('GET', `/admin/import/missing${qs(q)}`),
  titles: (q: string) => session.call<{ items: TitleHit[] }>('GET', `/admin/import/titles${qs({ q })}`),
  episodes: (animeId: string) => session.call<{ anime: { id: string; title: string; format: string; seasonYear: number | null }; episodes: EpisodeState[] }>('GET', `/admin/import/anime/${animeId}/episodes`),
  confirmRights: (body: { reference: string; territories: string[]; expiresAt: string; notes?: string }) => session.call('POST', '/admin/import/rights', body),
  jobs: (q: { status?: string; type?: string; page?: number; limit?: number } = {}) => session.call<Page<JobDto> & { total: number }>('GET', `/admin/import/jobs${qs(q)}`),
  retryJob: (id: string) => session.call<JobDto>('POST', `/admin/import/jobs/${id}/retry`),
  cancelJob: (id: string) => session.call<JobDto>('POST', `/admin/import/jobs/${id}/cancel`),
  uploads: (q: { status?: string; matchStatus?: string; batchId?: string; search?: string; page?: number; limit?: number } = {}) => session.call<Page<UploadDto> & { total: number }>('GET', `/admin/import/uploads${qs(q)}`),
  createUpload: (body: { fileName: string; relativePath: string; sizeBytes: number; lastModified: number; mimeType?: string; batchId: string; episodeId?: string; replaceExisting?: boolean }) =>
      session.call<{ upload: UploadDto; resumed: boolean }>('POST', '/admin/import/uploads', body),
  sendChunk: (id: string, index: number, chunk: Blob, sha256: string, signal?: AbortSignal) =>
      session.call<{ received: number; totalChunks: number; bytesReceived: number }>('PUT', `/admin/import/uploads/${id}/chunks/${index}`, chunk, { headers: { 'x-chunk-sha256': sha256 }, signal }),
  complete: (id: string) => session.call<UploadDto>('POST', `/admin/import/uploads/${id}/complete`),
  subtitle: (id: string, file: Blob, filename: string, language?: string) => session.call<UploadDto>('POST', `/admin/import/uploads/${id}/subtitles${qs({ filename, language })}`, file),
  assign: (id: string, body: { episodeId?: string; animeId?: string; episodeNumber?: number; seasonNumber?: number; createEpisode?: boolean; replaceExisting?: boolean }) =>
      session.call<UploadDto>('POST', `/admin/import/uploads/${id}/assign`, body),
  retry: (id: string) => session.call<UploadDto>('POST', `/admin/import/uploads/${id}/retry`),
  cancel: (id: string) => session.call<UploadDto>('DELETE', `/admin/import/uploads/${id}`),
  /** Import from MEGA: the server downloads the file, then processes it like an upload. */
  mega: (episodeId: string, body: { url: string; replaceExisting?: boolean }) => session.call<{ upload: UploadDto; resumed: boolean }>('POST', `/admin/import/episodes/${episodeId}/mega`, body),
  /** Upload MP4: the server downloads the file behind a direct link, then processes it like an upload. */
  mp4: (episodeId: string, body: { url: string; replaceExisting?: boolean }) => session.call<{ upload: UploadDto; resumed: boolean }>('POST', `/admin/import/episodes/${episodeId}/mp4`, body),
  /** Deletes the uploaded video of an episode, including its files in storage. */
  deleteVideo: (episodeId: string) => session.call<{ deletedVideos: number; freedBytes: number; otherSources: number }>('DELETE', `/admin/import/episodes/${episodeId}/video`),
  rematch: (ids?: string[]) => session.call<{ checked: number; changed: number; queued: number }>('POST', '/admin/import/uploads/rematch', { ids }),
};

// ── Anime catalogue (admin Anime page) ─────────────────────────────────

/** 'music' is AniList's MUSIC format (older backends called it 'other'). */
export type TitleKind = 'series' | 'movie' | 'music';
export interface CatalogRow {
  id: string;
  title: string;
  originalTitle: string | null;
  format: string;
  kind: TitleKind;
  status: string;
  seasonYear: number | null;
  studios: string[];
  averageScore: number | null;
  coverUrl: string | null;
  isPublished: boolean;
  episodes: number;
  publishedEpisodes: number;
  episodesWithVideo: number;
  enriched: boolean;
  updatedAt: string;
}
export interface CatalogList extends Page<CatalogRow> {
  total: number;
  pages: number;
  counts: { all: number; movie: number; series: number; music?: number; /** Older backends. */ other?: number; withVideo: number; episodesWithVideo: number };
}
export interface CatalogQuery {
  q?: string;
  kind?: TitleKind;
  format?: string;
  status?: string;
  year?: number;
  video?: 'none' | 'some' | 'complete';
  published?: 'true' | 'false';
  sort?: 'popular' | 'updated' | 'title' | 'newest' | 'year';
  page?: number;
  limit?: number;
}
export interface CastMember { id: string; name: string; nativeName: string | null; imageUrl: string | null; role: string; voiceActors: { id: string; name: string; nativeName: string | null; imageUrl: string | null }[] }
export interface EpisodeAsset { _id: string; protocol: string; availability: string; is_active: boolean; source: 'LINK' | 'EMBED' | 'UPLOAD'; providerName: string | null; providerActive: boolean; url: string | null; created_at: string }
export interface CatalogEpisode {
  _id: string;
  episode_number: number;
  title: string | null;
  duration_seconds: number | null;
  air_date: string | null;
  is_published: boolean;
  videoState: EpisodeState['state'];
  uploadId: string | null;
  uploadError: string | null;
  /** The episode's latest upload (missing on older backends). */
  upload?: { status: UploadDto['status']; source: 'BROWSER' | 'MEGA' | 'MP4'; fileName: string; percent: number; /** Waiting for MEGA's download limit; continues by itself then. */ resumeAt?: string | null } | null;
  assets: EpisodeAsset[];
  subtitles: string[];
}
export interface CatalogDetail {
  anime: {
    _id: string;
    title: string;
    original_title: string | null;
    alternative_titles: string[];
    synopsis: string | null;
    format: string;
    status: string;
    season: string | null;
    season_year: number | null;
    episode_count: number | null;
    episode_duration_minutes: number | null;
    source_material: string | null;
    age_rating: string | null;
    average_score: number | null;
    popularity_score: number;
    studios: string[];
    tags: string[];
    start_date: string | null;
    end_date: string | null;
    is_published: boolean;
    enriched_at: string | null;
    next_episode_number: number | null;
    next_episode_at: string | null;
  };
  kind: TitleKind;
  coverUrl: string | null;
  bannerUrl: string | null;
  anilistId: number | null;
  genres: string[];
  translations: { language_code: string; title: string; synopsis: string | null }[];
  cast: CastMember[];
  seasons: { _id: string; season_number: number; title: string | null; episodes: CatalogEpisode[] }[];
}
/** `episodes`: how many episodes got the link (missing on older backends, which take one only). */
export interface LinkResult { episodes?: number; assetId: string; protocol: string; source: { id: string; name: string; host: string }; playable: boolean; problem: string | null }

export interface ImportStreamJob {
  id: string;
  episodeId: string;
  url: string | null;
  s3Key: string | null;
  languageCode: string;
  status: 'QUEUED' | 'DOWNLOADING' | 'INGESTING' | 'DONE' | 'FAILED';
  progress: number;
  message: string | null;
  error: string | null;
  result: { assetIds: string[]; protocols: string[]; mediaAssetId: string | null } | null;
  startedAt: string;
  finishedAt: string | null;
}
export const catalogApi = {
  home: () =>
    session.call<HomeLayout>('GET', '/admin/catalog/home').catch((e) => {
      throw e instanceof ApiError && e.status === 404 ? new ApiError(404, e.code, 'The server does not have this feature yet. Redeploy the backend, then try again.') : e;
    }),
  saveHome: (body: ReturnType<typeof toRequest>) => session.call<HomeLayout>('PUT', '/admin/catalog/home', body),
  list: (q: CatalogQuery) => session.call<CatalogList>('GET', `/admin/catalog/anime${qs({ ...q })}`),
  detail: (id: string) => session.call<CatalogDetail>('GET', `/admin/catalog/anime/${id}`),
  setPublished: (id: string, isPublished: boolean) => session.call('PATCH', `/admin/catalog/anime/${id}`, { is_published: isPublished }),
  /** `episodeIds`: more episodes of the same series that use this link too. */
  addLink: (episodeId: string, body: { url: string; languageCode: string; episodeIds?: string[]; confirmRights?: boolean; rightsReference?: string }) => session.call<LinkResult>('POST', `/admin/catalog/episodes/${episodeId}/links`, body),
  addEmbed: (episodeId: string, body: { url: string; languageCode: string; episodeIds?: string[]; confirmRights?: boolean; rightsReference?: string }) => session.call<LinkResult>('POST', `/admin/catalog/episodes/${episodeId}/embeds`, body),
  /** `everywhere`: also from the other episodes that share this link. */
  removeLink: (assetId: string, everywhere = false) => session.call<{ episodes?: number }>('DELETE', `/admin/catalog/links/${assetId}${everywhere ? '?everywhere=true' : ''}`),
  importStream: (episodeId: string, body: { url?: string; s3Key?: string; languageCode: string; headers?: Record<string, string>; protocols?: ('HLS' | 'DASH' | 'MP4')[] }) =>
      session.call<{ jobId: string }>('POST', `/admin/catalog/episodes/${episodeId}/import-stream`, body),
  importStreamStatus: (jobId: string) => session.call<ImportStreamJob>('GET', `/admin/catalog/import-stream/${jobId}`),
  cancelImportStream: (jobId: string) => session.call<{ cancelled: boolean }>('DELETE', `/admin/catalog/import-stream/${jobId}`),
  // -------------------------------------New Feature { Reset }---------------------
  resetLinks: (animeId: string) =>
      session.call<{ removedAssets: number; removedProviders: number; episodes: number }>(
          'POST', `/admin/catalog/anime/${animeId}/reset-links`,
      ),
};

// ── Manga (/admin/manga) ─────────────────────────────────────────────────

export type MangaStatus = 'ONGOING' | 'COMPLETED' | 'HIATUS';
export interface MangaRow {
  id: string;
  title: string;
  titleAr: string | null;
  author: string | null;
  synopsis: string | null;
  synopsisAr: string | null;
  genres: string[];
  status: MangaStatus;
  year: number | null;
  /** How many chapters the manga has, uploaded or not. */
  chapterCount: number;
  direction: 'RTL' | 'LTR';
  coverId: string | null;
  coverUrl: string | null;
  isPublished: boolean;
  readyChapters: number;
  readers: number;
  lastChapterAt: string | null;
  createdAt: string;
}
export interface MangaChapterRow {
  id: string;
  number: number;
  title: string | null;
  pageCount: number;
  isReady: boolean;
  publishedAt: string | null;
  /** A PDF whose upload stopped half-way. */
  unfinished: { sent: number; pageCount: number } | null;
}
export interface MangaDetail extends MangaRow {
  chapters: MangaChapterRow[];
}
export type MangaInput = Pick<MangaRow, 'title' | 'titleAr' | 'author' | 'synopsis' | 'synopsisAr' | 'genres' | 'status' | 'year' | 'chapterCount' | 'direction' | 'coverId' | 'isPublished'>;

export const mangaApi = {
  list: (q: { q?: string; page?: number; limit?: number }) =>
    session.call<Page<MangaRow>>('GET', `/admin/manga${qs(q)}`).catch((e) => {
      throw e instanceof ApiError && e.status === 404 ? new ApiError(404, e.code, 'The server does not have manga yet. Redeploy the backend, then try again.') : e;
    }),
  detail: (id: string) => session.call<MangaDetail>('GET', `/admin/manga/${id}`),
  create: (body: MangaInput & { confirmRights: true }) => session.call<MangaDetail>('POST', '/admin/manga', body),
  update: (id: string, body: Partial<MangaInput>) => session.call<MangaDetail>('PATCH', `/admin/manga/${id}`, body),
  remove: (id: string) => session.call<{ chapters: number; pages: number }>('DELETE', `/admin/manga/${id}`),
  uploadCover: (picture: Blob) => session.call<{ id: string; url: string }>('POST', '/admin/manga/covers', picture),
  startChapter: (mangaId: string, body: { number: number; pageCount: number; fileKey: string }) => session.call<{ chapterId: string; uploadId: string; have: number[] }>('POST', `/admin/manga/${mangaId}/chapters`, body),
  sendPage: (chapterId: string, uploadId: string, number: number, page: { blob: Blob; width: number; height: number }, signal?: AbortSignal) =>
    session.call('PUT', `/admin/manga/chapters/${chapterId}/uploads/${uploadId}/pages/${number}${qs({ width: page.width, height: page.height })}`, page.blob, { signal }),
  finishChapter: (chapterId: string, uploadId: string) => session.call<{ pageCount: number }>('POST', `/admin/manga/chapters/${chapterId}/uploads/${uploadId}/finish`),
  cancelChapter: (chapterId: string) => session.call('DELETE', `/admin/manga/chapters/${chapterId}/uploads`),
  updateChapter: (chapterId: string, body: { number?: number; title?: string | null }) => session.call('PATCH', `/admin/manga/chapters/${chapterId}`, body),
  removeChapter: (chapterId: string) => session.call<{ pages: number }>('DELETE', `/admin/manga/chapters/${chapterId}`),
};

// ── Shops (/admin/shops) ─────────────────────────────────────────────────
// Times are milliseconds, prices Egyptian pounds.

export const SHOP_STATUSES = ['pending', 'verified', 'rejected', 'suspended'] as const;
export type ShopStatus = (typeof SHOP_STATUSES)[number];
export const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface ShopRow {
  id: string;
  status: ShopStatus;
  name: string;
  tagline: string;
  description: string;
  categories: string[];
  city: string;
  address: string;
  phone: string;
  registration: string;
  instagram?: string;
  logo?: string;
  banner?: string;
  /** Why it was rejected or suspended. */
  rejectionReason?: string;
  submittedAt: number;
  reviewedAt?: number;
  createdAt: number;
  owner: { id: string; username: string; email: string | null; name: string; accountStatus: string } | null;
  totals: { products: number; activeProducts: number; soldOut: number; orders: number; delivered: number; revenue: number };
}
export interface ShopProduct { id: string; name: string; price: number; stock: number; category: string; images: string[]; active: boolean; createdAt: number; sold: number; revenue: number }
export interface OrderDto {
  id: string;
  number: string;
  shopId: string;
  shopName: string;
  customer: { name: string; phone: string; city: string; address: string };
  note?: string;
  items: { itemId: string; name: string; category: string; price: number; quantity: number }[];
  total: number;
  status: OrderStatus;
  cancelledBy?: 'customer' | 'shop';
  cancelReason?: string;
  createdAt: number;
}
/** Sales are delivered orders. */
export interface SalesStats {
  days: number;
  period: { orders: number; delivered: number; revenue: number; averageOrder: number };
  allTime: { delivered: number; revenue: number };
  open: { orders: number; value: number };
  cancelRate: number | null;
  ordersByStatus: Record<OrderStatus, number>;
  series: { date: string; orders: number; delivered: number; revenue: number }[];
  topProducts: { itemId: string; name: string; shopId: string; shopName: string; quantity: number; revenue: number }[];
  categories: { category: string; quantity: number; revenue: number }[];
}
export interface PlatformStats extends SalesStats {
  shops: Record<ShopStatus, number>;
  products: { total: number; active: number; soldOut: number };
  topShops: { shopId: string; name: string; orders: number; revenue: number }[];
}

export const shopsApi = {
  list: (q: { page?: number; limit?: number; search?: string; status?: ShopStatus }) => session.call<Page<ShopRow>>('GET', `/admin/shops${qs(q)}`),
  stats: (days: number) => session.call<PlatformStats>('GET', `/admin/shops/stats${qs({ days })}`),
  orders: (q: { shopId?: string; page?: number; limit?: number; search?: string; status?: OrderStatus }) => session.call<Page<OrderDto>>('GET', `/admin/shops/orders${qs(q)}`),
  shop: (id: string, days: number) => session.call<{ shop: ShopRow; items: ShopProduct[]; stats: SalesStats }>('GET', `/admin/shops/${id}${qs({ days })}`),
  approve: (id: string) => session.call('POST', `/admin/shops/${id}/approve`),
  reject: (id: string, reason: string) => session.call('POST', `/admin/shops/${id}/reject`, { reason }),
  suspend: (id: string, reason: string) => session.call('POST', `/admin/shops/${id}/suspend`, { reason }),
};

// ── Creators (/admin/creators) ───────────────────────────────────────────

export const CREATOR_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
export type CreatorStatus = (typeof CREATOR_STATUSES)[number];

export interface CreatorDto {
  id: string;
  handle: string;
  name: string;
  tagline: string;
  bio: string;
  accent: string;
  links: Record<string, string>;
  verified: boolean;
  trusted: boolean;
  followers: number;
  avatarUrl: string | null;
  bannerUrl: string | null;
  status: CreatorStatus;
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}
export interface CreatorOwner { id: string; username: string; email: string | null; accountStatus: string }
export type CreatorRow = CreatorDto & { owner: CreatorOwner | null; titles: number; liveTitles: number };
export interface CreatorEpisodeDto {
  id: string;
  number: number;
  title: string | null;
  synopsis: string | null;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  publishAt: string | null;
  status: 'draft' | 'review' | 'approved' | 'rejected';
  reason: string | null;
  live: boolean;
  video: 'READY' | 'PROCESSING' | 'FAILED' | 'NEEDS_REVIEW' | 'MISSING_VIDEO';
}
interface CreatorTitleBase {
  id: string;
  kind: 'series' | 'movie' | 'short';
  status: 'draft' | 'review' | 'approved' | 'rejected' | 'removed';
  reason: string | null;
  paused: boolean;
  live: boolean;
  rights: { kind: 'original' | 'licensed' | 'public_domain'; note: string | null; confirmedAt: string } | null;
  title: string;
  titleAr: string | null;
  synopsis: string;
  synopsisAr: string | null;
  genres: string[];
  tags: string[];
  ageRating: string;
  coverUrl: string | null;
  bannerUrl: string | null;
  likes: number;
  comments: number;
  submittedAt: string | null;
  /** The creator edited the words or pictures after the last review. */
  changedSinceReview: boolean;
}
export type CreatorTitleRow = CreatorTitleBase & { episodeCount: number; liveEpisodes: number; waitingEpisodes: number; views: number };
export type CreatorTitleDetails = CreatorTitleBase & { creator: CreatorDto; seasons: { number: number; episodes: CreatorEpisodeDto[] }[] };
export interface CreatorDetails {
  creator: CreatorDto & { owner: CreatorOwner | null; quotaBytes: number };
  titles: CreatorTitleRow[];
  stats: {
    period: { views: number; viewers: number; watchHours: number; newFollowers: number };
    allTime: { views: number; watchHours: number; followers: number; likes: number; comments: number };
    storage: { usedBytes: number; quotaBytes: number };
    series: { date: string; views: number; watchHours: number; followers: number }[];
  };
}
export interface CreatorStats {
  creators: Record<CreatorStatus, number>;
  titles: number;
  liveTitles: number;
  waitingTitles: number;
  followers: number;
  views: number;
  watchHours: number;
  /** Uploaded videos only play once an admin confirmed the streaming rights. */
  uploadsActive: boolean;
}
export interface CreatorComment { id: string; text: string; createdAt: string; pinned: boolean; author: { name: string } }

export const creatorsApi = {
  list: (q: { page?: number; limit?: number; search?: string; status?: CreatorStatus }) => session.call<Page<CreatorRow>>('GET', `/admin/creators${qs(q)}`),
  stats: () => session.call<CreatorStats>('GET', '/admin/creators/stats'),
  queue: () => session.call<{ items: CreatorTitleDetails[] }>('GET', '/admin/creators/queue'),
  creator: (id: string) => session.call<CreatorDetails>('GET', `/admin/creators/${id}`),
  approve: (id: string) => session.call('POST', `/admin/creators/${id}/approve`),
  reject: (id: string, reason: string) => session.call('POST', `/admin/creators/${id}/reject`, { reason }),
  suspend: (id: string, reason: string) => session.call('POST', `/admin/creators/${id}/suspend`, { reason }),
  privileges: (id: string, p: { verified?: boolean; trusted?: boolean; quotaGb?: number | null }) => session.call('PUT', `/admin/creators/${id}/privileges`, p),
  title: (id: string) => session.call<CreatorTitleDetails>('GET', `/admin/creators/titles/${id}`),
  approveTitle: (id: string, episodeIds?: string[]) => session.call('POST', `/admin/creators/titles/${id}/approve`, { episodeIds }),
  rejectTitle: (id: string, reason: string, episodeIds?: string[]) => session.call('POST', `/admin/creators/titles/${id}/reject`, { reason, episodeIds }),
  removeTitle: (id: string, reason: string) => session.call('POST', `/admin/creators/titles/${id}/remove`, { reason }),
  restoreTitle: (id: string) => session.call('POST', `/admin/creators/titles/${id}/restore`),
  comments: (id: string, page: number) => session.call<Page<CreatorComment>>('GET', `/admin/creators/titles/${id}/comments${qs({ page })}`),
  deleteComment: (id: string) => session.call('DELETE', `/admin/creators/comments/${id}`),
  /** A link that plays an episode, before it is public too. Plain MP4 where there is one: every browser plays it. */
  async video(episodeId: string) {
    interface Playback { source: { url: string; protocol: string }; alternatives: { assetId: string; protocol: string }[]; subtitles: { id: string; language: string; label: string; url: string }[] }
    const open = (assetId?: string) => session.call<Playback>('POST', '/stream/sessions', { episodeId, assetId });
    const p = await open();
    const mp4 = p.source.protocol === 'HLS' && p.alternatives.find((a) => a.protocol === 'MP4');
    const best = mp4 ? await open(mp4.assetId) : p;
    // As local files, so the video itself needs no cross-site permission.
    const subtitles = await Promise.all(best.subtitles.map(async (s) => ({ ...s, url: URL.createObjectURL(await (await fetch(s.url)).blob()) }))).catch(() => []);
    return { url: best.source.url, subtitles };
  },
};

// ── App updates (/admin/app-releases) ────────────────────────────────────

export interface AppRelease {
  id: string;
  status: 'UPLOADING' | 'READY' | 'PUBLISHED';
  version: string | null;
  build: number | null;
  minSdk: number;
  forced: boolean;
  notes: string | null;
  notesAr: string | null;
  fileName: string;
  sizeBytes: number;
  sentBytes: number;
  downloads: number;
  url: string | null;
  createdAt: string;
  publishedAt: string | null;
}
export const appApi = {
  list: () =>
    session.call<{ items: AppRelease[]; downloadUrl: string }>('GET', '/admin/app-releases').catch((e) => {
      throw e instanceof ApiError && e.status === 404 ? new ApiError(404, e.code, 'The server does not have app updates yet. Redeploy the backend, then try again.') : e;
    }),
  start: (body: { fileName: string; sizeBytes: number; fileKey: string }) => session.call<{ id: string; partBytes: number; have: number[] }>('POST', '/admin/app-releases', body),
  sendPart: (id: string, index: number, part: Blob, sha256: string, signal: AbortSignal) => session.call('PUT', `/admin/app-releases/${id}/parts/${index}`, part, { headers: { 'x-chunk-sha256': sha256 }, signal }),
  finish: (id: string) => session.call<AppRelease>('POST', `/admin/app-releases/${id}/finish`),
  update: (id: string, body: { forced?: boolean; notes?: string | null; notesAr?: string | null; publish?: true }) => session.call<AppRelease>('PATCH', `/admin/app-releases/${id}`, body),
  remove: (id: string) => session.call('DELETE', `/admin/app-releases/${id}`),
};

export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Something went wrong.');