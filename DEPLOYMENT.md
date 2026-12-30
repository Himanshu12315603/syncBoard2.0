# Deploy SyncBoard on Vercel and Render

The public starter board works without the API. Opening a full guest workspace, accounts, shared boards, Google sign-in, and live updates need the Render API and database. Guest workspaces use a 90-day browser token; they are separate from the starter board and from later accounts.

## 1. Render: API and WebSocket

Create one **Web Service** from the repository. Use the repository root as its root directory so Bun can resolve the `db` workspace package.

- Runtime: Bun
- Build command: `bun install --frozen-lockfile && cd packages/db && bun run generate && bunx prisma migrate deploy && cd ../.. && cd apps/backend && bun run build`
- Start command: `cd apps/backend && bun run start`
- Health check path: `/health`

Set these environment variables on the Render service:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Your production PostgreSQL connection string |
| `JWT_SECRET` | A long, randomly generated secret |
| `BUN_VERSION` | `1.3.6` or newer |
| `FRONTEND_URL` | `https://syncboard2.vercel.app` |
| `GOOGLE_CLIENT_ID` | Google OAuth web client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth web client secret |
| `GOOGLE_REDIRECT_URI` | `https://syncboard2-0.onrender.com/api/v1/auth/google/callback` |

Render supplies `PORT`; the API listens on it. WebSockets run on the same service at `/ws`. Do not deploy `apps/ws` as a second WebSocket server for this setup. Check `https://syncboard2-0.onrender.com/health` after deployment.

## 2. Vercel: frontend

Import the same repository and set the project root directory to `apps/frontend`. Use the TanStack Start framework preset and `bun run build`. The Nitro plugin detects Vercel during the build and emits `.vercel/output`.

The production frontend now includes `VITE_API_URL=https://syncboard2-0.onrender.com` in `apps/frontend/.env.production`. Vercel environment variables override this file, so remove or correct any `VITE_API_URL` value pointing to `localhost`. Set the same Render origin for Preview environments that should support sign-in. `VITE_WS_URL` is optional; when omitted the browser derives `wss://syncboard2-0.onrender.com/ws` from `VITE_API_URL`.

For local development, restart Vite after changing `.env`. An explicit `VITE_WS_URL` should end in `/ws`; the frontend also normalizes a host-only WebSocket URL to that path. When live sync is down, the board refreshes from the API every 15 seconds.

Redeploy the frontend after changing `VITE_*` variables because they are included in the browser build. The current live frontend still contains `localhost:3000`; it needs a new deployment of this source to receive the fix.

## 3. Google Cloud Console

Create an OAuth **Web application** client. Add the exact Render callback URI above to **Authorized redirect URIs**. The URI must match `GOOGLE_REDIRECT_URI` exactly. The sign-in flow starts on Render and returns to Vercel's `/oauth-callback` route.

If using a custom frontend domain, update `FRONTEND_URL` on Render and redeploy it. Add preview origins as comma-separated values to `FRONTEND_URL` only when previews need API access; the first URL is the OAuth return destination.

## Quick checks

1. Open the Vercel home page in a private window. The starter board should work without sign-in.
2. Open `/login`, sign in or use Google, and confirm you return to the workspace.
3. Open a shared board in two signed-in browsers. Both should show **Live**, and moving a task in one should update the other.

If the production login says it cannot reach `localhost:3000`, `VITE_API_URL` was missing during the frontend build. If Google reports `redirect_uri_mismatch`, compare the Google Console URI with `GOOGLE_REDIRECT_URI` character for character.
