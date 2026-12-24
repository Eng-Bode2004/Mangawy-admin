# Mangawy Command Center (Admin Dashboard)

React 19 + Vite + Tailwind. Talks to the Mangawy backend (`../Backend`).

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # static files in dist/
```

## Connecting to the API

- **Production build:** set `VITE_API_URL` (default `https://mangawy-backend-mangawy.cloud.thalmet.com/api/v1`) and add the dashboard's address to the backend's `CORS_ORIGINS`.
- **Local (`npm run dev`):** `.env.development.local` points at `/api/v1`, and Vite forwards it to the deployed backend, so you sign in with your real admin account and no CORS setup is needed. To use the throwaway local backend instead (`bun run dev:memory` in `Backend/`, codes printed in its console), start with `API_PROXY=http://localhost:4000`.

## Sign-in

1. Email + password. The first time, an address listed in the backend's `ADMIN_EMAILS` sets its password here.
2. A 5-digit code sent to that email.
3. If two-factor is on (Settings → My account & 2FA): the authenticator app code, or a recovery code.

The access token lives in memory and the refresh token in `sessionStorage`, so closing the tab signs out. Admin sessions last 12 hours.

## Modules

| Live (backend data) | Sample data (no API yet, marked **Sample**) |
| --- | --- |
| Overview, Shops, Manga, App updates, Users, Roles & Access, Security, Audit Log, System Health, Settings → My account & 2FA | Analytics, Anime, Characters, Homepage, Community, Mangawy AI, Subscriptions, Notifications, Settings → Platform, API keys, backups |

**Manga:** add a manga (cover, details, number of chapters), then drop one PDF per chapter. This browser cuts each PDF into page pictures (`src/lib/pdfPages.ts`, pdf.js) and uploads them one by one; an interrupted upload goes on where it stopped. Keep the tab open until it says ready.

**App updates:** choose the APK from the app's `release` folder, pick **Optional** or **Forced**, write what is new and publish it. The server reads the version from the file and refuses one phones could not install. Every update needs a higher build number than the one before (the app's build script takes care of it).

Sample modules keep changes in `localStorage` and are built to be wired to real endpoints as those backend modules are added (`src/lib/sample.ts` holds their data).
