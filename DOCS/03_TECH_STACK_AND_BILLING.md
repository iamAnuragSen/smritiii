# 03 — Technology Stack & Billing Analysis

**Project:** smritiii — Everyday Job Tracker

---

## 1. Complete Technology Stack
### 1.1 Frontend Stack

| Technology | Version | Purpose | License / Cost |
| :--- | :--- | :--- | :--- |
| **React** | `^19.0.1` | Declarative UI library, hooks, component architecture | MIT (Free) |
| **React DOM** | `^19.0.1` | Browser DOM rendering | MIT (Free) |
| **TypeScript** | `^7.0.2` | Static typing across UI, utils, and API contracts | Apache 2.0 (Free) |
| **Vite** | `^8.3.0` | Dev server, HMR, ESM bundling, production `dist/` build | MIT (Free) |
| **@vitejs/plugin-react** | `^6.1.1` | React JSX transform & Fast Refresh integration | MIT (Free) |
| **Tailwind CSS** | `^4.3.3` | Utility-first styling (`@tailwindcss/vite` plugin) | MIT (Free) |
| **Autoprefixer** | `^10.4.21` | CSS vendor prefixing | MIT (Free) |
| **[Streamline Freehand Duotone](https://github.com/webalys-hq/streamline-vectors/tree/main/freehand)** | Local SVG sprite | @iconify-json/streamline-freehand-color 1.2.2, sized and recolored for smritiii | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| **Lucide React** | `^0.546.0` | Crisp SVG icon library | ISC (Free) |
| **Google Fonts** | CDN | `Plus Jakarta Sans` (UI) & `IBM Plex Mono` (numeric/code) | SIL OFL (Free) |
| **Web Speech API** | Browser native | Optional voice dictation in Quick Capture | Free (built into browser) |
| **Notification API** | Browser native | Optional OS/browser reminder alerts | Free (built into browser) |
| **`localStorage`** | Browser native | Offline / guest persistence adapter | Free (built into browser) |

The description editor loads Tiptap on demand. DOMPurify limits displayed markup to text formatting and lists.

The original smritiii planner owl appears in the header and browser tab. Both switch between [light](../public/smritiii-light.svg) and [dark](../public/smritiii-dark.svg) SVGs with the selected theme.

### 1.2 Backend & AI Stack

| Technology | Version | Purpose | License / Cost |
| :--- | :--- | :--- | :--- |
| **Node.js** | Runtime | JavaScript/TypeScript server execution | MIT (Free) |
| **Express** | `^4.21.2` | HTTP server, `/api/ai/*` REST routes, static SPA hosting | MIT (Free) |
| **tsx** | `^4.21.0` | Runs `server.ts` directly in dev (`npm run dev`) | MIT (Free) |
| **dotenv** | `^17.2.3` | Loads `.env` environment variables on server startup | BSD-2 (Free) |
| **esbuild** | `^0.25.0` | Fast bundling toolchain (devDependency) | MIT (Free) || **Groq Chat Completions** | `openai/gpt-oss-20b` | Server-side JSON requests through Node fetch | Depends on account and usage |
### 1.3 Persistence and login

| Component | Role |
| --- | --- |
| `mongodb` | Node.js driver connecting Express to local MongoDB or Atlas |
| `google-auth-library` | Optional Google authorization code exchange and ID token verification |
| Node.js `crypto` | Password hashing and random session tokens |
| `mongodb-memory-server-core` | Runs an isolated MongoDB process for integration tests |

See [package.json](../package.json) for dependency versions.

## 2. What drives operating costs?

Guest mode uses browser storage. Running a local database uses local disk, memory and CPU. For a hosted deployment, budget for the Express host, database capacity, backups and network traffic. Check the configured Atlas plan and Groq usage before estimating a monthly total.

An active signed-in tab polls six lists every 15 seconds. That works out to about **1,440 list requests per hour** at the scheduled rate, plus initial reads and refreshes after edits. Each list request also checks the session. These counts describe app traffic and do not represent billable units.

## 3. Managing usage

Monitor request volume, response sizes, storage growth and AI calls. Review provider usage alerts and backup retention. The AI routes currently accept requests independently of workspace sign-in. Consider access controls and rate limits before public deployment.
