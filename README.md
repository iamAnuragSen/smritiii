<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>
# smritiii — Everyday Job Tracker

[Documentation](DOCS/README.md) · [Developer guide](DOCS/08_DEVELOPER_GUIDE.md) · [Workspace API](DOCS/05_API_AND_DATA_MODEL.md)

## Run locally

Use Node.js 24 and run `npm ci --legacy-peer-deps`. The existing build dependencies have conflicting peer requirements.

1. Start MongoDB locally or set `MONGODB_URI` in the project root `.env` to an Atlas connection string including the database name. The default is `mongodb://127.0.0.1:27017/smritiii`. The database user needs permission to create indexes and read and write records. Keep the URI on the server.
2. Set `GROQ_API_KEY` for AI features. For optional Google login set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_URL`. Register the callback URL `http://localhost:3000/api/db/callback` for local use and the corresponding HTTPS URL in production.
3. Run `npm run dev` and open http://localhost:3000. Use the Express server for both the frontend and API. For production run `npm run build` followed by `npm start` with NODE_ENV set to production behind HTTPS.

Guest data stays in the browser. Signed-in data uses MongoDB. Writes refresh the current tab immediately and other clients poll every 15 seconds. Existing PocketBase accounts and records require separate migration. The pocketbase directory contains the legacy schema for reference.

Run `npm run test:db` to test against an isolated temporary database. The first run downloads a MongoDB binary.
