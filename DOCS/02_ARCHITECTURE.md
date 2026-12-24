# 02 — System Architecture & Design Document

**Project:** smritiii — Everyday Job Tracker

---
## 1. System boundaries

React renders the workspace and calculates task scores. Guest edits stay in browser storage. Signed-in operations use same-origin requests to Express. Only the server connects to MongoDB.

See the [data flow diagrams](04_FLOWCHARTS.md) and [API reference](05_API_AND_DATA_MODEL.md).

## 2. Frontend Layer Decomposition

### 2.1 State & Orchestration
- [`src/App.tsx`](../src/App.tsx) (~1,478 lines) acts as the application container and dual-mode state coordinator:
  - Restores the session through `onAuthStateChanged` and selects guest or signed-in state.
  - Loads six collection lists and reads preferences separately when a user signs in.
  - Manages global `Ctrl/Cmd+K` Quick Capture shortcut, notification dismissal, auto carry-forward trigger, toast feedback, and `ErrorBoundary` wrapping.

### 2.2 Views & Modals (`src/components/`)

| Component | Role |
| :--- | :--- |
| `Header.tsx` | Sticky top bar (brand, 6 nav tabs, Quick Capture trigger, notification badge, preferences, New Entry CTA) |
| `MobileNav.tsx` | Bottom navigation bar for mobile viewports (`< 768px`) |
| `MyDayView.tsx` | Morning/daily command center: greeting, KPI strip, Top 3 Priorities with pinning, workload bar, AI plan suggestion, filterable task list |
| `CalendarGrid.tsx` | Month & Week calendar grid showing scheduled tasks by effective `plannedDate` |
| `DayPanel.tsx` | Selected-day task list & quick actions paired with Calendar view |
| `DailyLogView.tsx` | 3 sub-tabs: Activities ledger, Carry-Forward History, Previous Reviews + CSV export |
| `ProjectsView.tsx` | Project rollup cards (done/total, blocked count, avg progress, next ETA) |
| `FollowUpsView.tsx` | Blocker tracker grouped by urgency, follow-up recording modal, 6-tone message drafter, resolution modal |
| `StandupView.tsx` | Day/Week/Month brief builder (5 formats, Plain/Markdown, optional AI refine, clipboard copy) |
| `PreferencesView.tsx` | Schedule, working days, holidays, carry-forward modes, reminder times, browser notifications, AI toggle |
| `EntryFormModal.tsx` | Full task create/edit form (5 core fields + optional v2.0 fields + inline Blocker creation) |
| `QuickCaptureModal.tsx` | Natural-language & Web Speech voice task capture with preview/edit/duplicate check |
| `CarryForwardModal.tsx` | Batch review dialog for unfinished past tasks (`carry_today`, `reschedule`, `backlog`, `exclude`, `skip`) |
| `EndDayWizardModal.tsx` | 5-step EOD review & report generation wizard |
| `NotificationCenterPopover.tsx` | In-app reminders popover with dismiss & deep-link to task |
| `ErrorBoundary.tsx` | Top-level React crash boundary |

### 2.3 Pure Domain Logic (`src/utils/`)
- [`calendar.ts`](../src/utils/calendar.ts): ISO date arithmetic, timezone-safe parsing (noon anchor to avoid DST shifts), working-day/holiday skipping, month/week grid generation.
- [`entries.ts`](../src/utils/entries.ts): Safe ID generation, `alignStatusAndProgress()`, `sanitizeDraft()`, `validateEntryDraft()`, `isValidFirestorePayload()`, filtering, grouping, dashboard KPIs, project summaries, 5-point brief & CSV formatters, deterministic sample data.
- [`v2Logic.ts`](../src/utils/v2Logic.ts): Top-3 priority scoring, My Day metrics, workload calculation, carry-forward candidate detection, suggested actions, follow-up grouping, in-app notifications, fuzzy project matching, duplicate task detection, offline Quick Capture parser, deterministic follow-up templates, and multi-format EOD report generator.

### 2.4 Data & Service Adapters (`src/lib/`)
- [cloud.ts](../src/lib/cloud.ts) handles sessions, polling, task conversion and import.
- [`localStore.ts`](../src/lib/localStore.ts): Fault-tolerant `localStorage` JSON persistence with array length caps to prevent quota exhaustion.
- [`aiClient.ts`](../src/lib/aiClient.ts): Typed fetch wrappers around `/api/ai/*` returning standardized `{ ok, data, error, code }` envelopes.

---

## 3. Backend Architecture (`server.ts`)

[server.ts](../server.ts) mounts [workspace.ts](../workspace.ts) at `/api/db` and handles AI routes separately.

- **Environment Loading:** `import 'dotenv/config'` reads `.env` at startup.
- **Port & Binding:** `PORT` env var (default `3000`), bound to `0.0.0.0` (compatible with Cloud Run / containers).- Express sends JSON to Groq Chat Completions using Node fetch with a 30-second timeout. The default model is `openai/gpt-oss-20b`. Set `GROQ_MODEL` to override it.
- **Dev vs Prod Serving:**
  - `NODE_ENV !== 'production'`: dynamically imports `vite` and attaches `vite.middlewares` (`appType: 'spa'`).
  - `NODE_ENV === 'production'`: serves `dist/` via `express.static` with wildcard `*` fallback to `dist/index.html`.

---
## 4. Persistence and refresh

The first database request initializes indexes. Each successful mutation triggers a refresh of the affected list in that tab. Other tabs and devices poll every 15 seconds. Preferences load at sign-in and are excluded from polling. A failed session lookup can show the guest workspace. Guest edits stay separate until explicitly imported.

Lists use descending update time. The UI requests 250 entries, 400 activities, 200 blockers, 300 follow-ups, 60 plans and 60 reviews. Older records remain stored. The API has no pagination or offline write queue.

## 5. Graceful Degradation & Fallback Strategy

Every AI-powered capability has a **zero-dependency deterministic fallback** in `src/utils/v2Logic.ts`:

| Feature | AI Path (`server.ts`) | Deterministic Fallback (`v2Logic.ts`) |
| :--- | :--- | :--- |
| Quick Capture task extraction | `POST /api/ai/extract-tasks` | `parseQuickCaptureLocal()` (regex for `%`, priority, status, effort, relative dates, project, `waiting on`) |
| Day planning / execution order | `POST /api/ai/plan-day` | `getTopThreePriorities()` + `scoreTaskForToday()` |
| Follow-up message drafting | `POST /api/ai/draft-followup` | `generateFollowUpTemplate()` (6 tone templates) |
| Report refinement | `POST /api/ai/refine-report` | `generateFormattedReport()` (5 structured report formats) |

---
