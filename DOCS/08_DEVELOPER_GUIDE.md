# 08 — Developer guide

## Local setup

Use Node.js 24. From the repository root run the following in PowerShell.

```powershell
npm ci --legacy-peer-deps
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

The install flag accommodates existing peer dependency conflicts. Start a local MongoDB instance or configure Atlas. Edit the root `.env` and restart Express after changes.

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Defaults to `mongodb://127.0.0.1:27017/smritiii`. Include the database name in an Atlas URI. |
| `MONGODB_DB` | Optional database name override. |
| `PORT` | Defaults to 3000. |
| `APP_URL` | Public origin for OAuth, default `http://localhost:3000`. Match the browser origin and port. |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Optional Google login credentials. Register `http://localhost:3000/api/db/callback` locally and your HTTPS equivalent in production. |
| `GROQ_API_KEY` and `GROQ_MODEL` | Optional AI configuration. |

Run `npm run dev` and open http://localhost:3000. Register a test account, save an entry and reload. Sign out and back in to confirm persistence. Guest mode alone does not test the database.

## Code map

[server.ts](../server.ts) loads dotenv, parses JSON and mounts [workspace.ts](../workspace.ts). The router initializes indexes on first database access. [cloud.ts](../src/lib/cloud.ts) handles browser requests and refreshes. [App.tsx](../src/App.tsx) switches between local and signed-in state. See the [API reference](05_API_AND_DATA_MODEL.md) for document shapes.

## Verification

```powershell
npm run lint
node --import tsx --test src/utils/entries.test.ts src/utils/v2Logic.test.ts
npm run test:db
npm run build
```

[check-db.mjs](../check-db.mjs) launches an isolated temporary MongoDB process. Its first run downloads the binary. It checks email authentication, session restoration, entry mutations, a preference upsert, logout and a mismatched owner request. Verify Google OAuth separately with configured credentials.

## Deployment and troubleshooting

Build the frontend with `npm run build`. Set `NODE_ENV=production` and run `npm start` behind HTTPS. Deploy the Node server and `dist/` together. Vite preview alone cannot serve the API.

- **503 during registration** — Check MongoDB availability, the URI, network access and permission to create indexes and read/write documents.
- **401 or 403 during sync** — Reload and sign in again. Switching accounts in another tab can leave an old owner ID in memory.
- **Missing older entries** — The task list requests the most recently updated 250 records. Check the database before assuming older entries were deleted.

## Existing installations

There is no automatic PocketBase migration. Preserve a backup and review the [legacy schema](../pocketbase/pb_schema.json). A separate import must map account IDs to MongoDB user IDs, preserve document IDs and task references, convert timestamps and reconcile record counts per owner. Plan account re-enrollment separately. The browser import only handles guest entries.
