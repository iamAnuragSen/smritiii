# Archived PocketBase setup

smritiii now uses MongoDB. Follow the [developer guide](../DOCS/08_DEVELOPER_GUIDE.md) for setup and migration notes. The schema and instructions below apply only to older installations.

## 1. Download & Start PocketBase (Windows)
1. Download the latest Windows binary from [pocketbase.io/docs](https://pocketbase.io/docs/).
2. Extract `pocketbase.exe` into this `pocketbase/` folder (or anywhere convenient).
3. Run:
   ```powershell
   .\pocketbase\pocketbase.exe serve
   ```
   - API URL: `http://127.0.0.1:8090`
   - Admin UI: `http://127.0.0.1:8090/_/`

*(On first launch, PocketBase prompts you to create your superuser admin account.)*

## 2. Import smritiii Collections
1. Open `http://127.0.0.1:8090/_/`.
2. Go to **Settings → Import collections**.
3. Upload or paste [`pb_schema.json`](./pb_schema.json) and click **Confirm and import**.

This creates all 7 collections with strict owner-only API rules (`ownerId = @request.auth.id`):
- `entries` (5-point tasks + v2.0 fields, unique `(ownerId, docId)`)
- `activities` (append-only audit log)
- `blockers`
- `followUps`
- `dailyPlans`
- `dailyReviews`
- `preferences`

## 3. Enable Free Google OAuth2 (Optional alongside Email/Password)
1. Open [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials).
2. Create an **OAuth 2.0 Client ID** (Web application):
   - Authorized redirect URI: `http://127.0.0.1:8090/api/oauth2-redirect`
   - *(For production, add `https://<your-pocketbase-domain>/api/oauth2-redirect`)*
3. Copy the **Client ID** and **Client Secret**.
4. In PocketBase Admin UI: **Collections → `users` → Options → OAuth2** → enable **Google**, paste the Client ID & Secret, and save.

## 4. Configure `.env` in smritiii
```env
VITE_POCKETBASE_URL="http://127.0.0.1:8090"
```
Then run `npm run dev` and click **Sign in to sync phone & desktop** in smritiii!
