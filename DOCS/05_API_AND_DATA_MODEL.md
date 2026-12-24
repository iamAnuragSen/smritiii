# 05 — API Reference & Data Model

**Project:** smritiii — Everyday Job Tracker

---

## 1. Express REST API

All endpoints are served from [`server.ts`](../server.ts) on `http://localhost:3000` (default `PORT=3000`).  
JSON body size limit: **`512kb`**.  
AI client wrapper: [`src/lib/aiClient.ts`](../src/lib/aiClient.ts).

### Groq AI routes

`GET /api/ai/status` reports whether `GROQ_API_KEY` is configured and returns the selected model. This check does not contact Groq. The server sends JSON to `https://api.groq.com/openai/v1/chat/completions` using `GROQ_MODEL` or `openai/gpt-oss-20b` by default.

| POST route | Request fields | Response fields |
| --- | --- | --- |
| `/api/ai/extract-tasks` | `input` (first 2,000 characters), `todayIso`, `existingProjects` (first 40), `workingDays` | `tasks` with titles, project names, updates, priority, status and progress |
| `/api/ai/plan-day` | `tasks` (first 20), `todayIso`, `availableMinutes` (default 480) | `orderedTaskIds`, `rationale`, `perTaskNotes` |
| `/api/ai/draft-followup` | `taskTitle` or `blockerTitle`, tone, project, blocker description and follow-up context | `message` and optional `subject` |
| `/api/ai/refine-report` | `draft` (first 6,000 characters), `mode`, `format` | `refinedText` |

The API returns 400 for missing required inputs, 429 for a provider rate limit, 503 for missing or rejected credentials and 502 for other provider or output errors. See [aiClient.ts](../src/lib/aiClient.ts) for the typed payloads.


[workspace.ts](../workspace.ts) handles the following routes under `/api/db`. Send JSON bodies with `Content-Type: application/json`. Every non-GET request requires `X-Workspace: 1`. The browser sends the HTTP-only `workspace` cookie on same-origin requests.

| Method and path | Input and result |
| --- | --- |
| GET `/session` | Returns `{uid,email,displayName}` or `null`. |
| POST `/register` | Send `email`, `password` and optional `displayName`. Creates an account and returns the signed-in user. |
| POST `/login` | Send `email` and `password`. Returns the user and sets a session cookie. |
| GET `/google` and GET `/callback` | Begin and finish optional Google OAuth in a popup. |
| POST `/logout` | Deletes the current session, clears the cookie and returns `null`. |

### Workspace records

All `/data/:name` routes require a valid session and `X-Owner` equal to the signed-in user's `uid`. Append `?id=` with a URL-encoded document ID of 1–256 characters for individual records.

| Request | Behavior |
| --- | --- |
| GET `/data/entries?limit=250` | Array ordered by descending `updated`. Default 250, maximum 1,000. |
| GET `/data/entries?id=abc` | One record without MongoDB `_id`, or `null`. |
| POST `/data/entries?id=abc` | Insert a new document. Duplicate IDs for that owner return 409. |
| PATCH `/data/entries?id=abc` | Set supplied top-level fields. Missing documents return 404. |
| PUT `/data/preferences?id=default` | Set supplied fields and create the document if missing. A new `payload` replaces the previous payload. |
| DELETE `/data/entries?id=abc` | Remove the matching document if present. |

Successful mutations return JSON `null`. Invalid sessions return 401, mismatched owners or missing write headers return 403, unknown collections return 404 and database failures can return 503.

### Collections and indexes

- `users` stores a unique normalized email, display name and either a salt and password hash or a Google subject with a sparse unique index.
- `sessions` stores a unique token digest, user summary and `expires` date with a TTL index.
- `entries` stores task fields directly. `activities`, `blockers`, `followUps`, `dailyPlans`, `dailyReviews` and `preferences` store application data under `payload`. Preferences use `docId` of `default`.
- All seven data collections use server-controlled `ownerId`, `docId`, `created` and `updated`. Timestamps are epoch milliseconds. Each collection indexes `{ownerId:1,docId:1}` uniquely and `{ownerId:1,updated:-1}` for sorted lists.

Task updates store plain `update` and optional `updateHtml`. Blocker payloads store `description` and optional `descriptionHtml`. The UI sanitizes rich text before display. Existing plain records remain editable.

### 2.1 Client field limits

The following are application conventions from [jobEntry.ts](../src/types/jobEntry.ts). The generic API does not enforce the full task schema.

| Field / Pattern | Constraint |
| :--- | :--- |
| ID (`id`, `ownerId`, `taskId`, `operationId`) | `^[a-zA-Z0-9_-]+$`, length `1..128` |
| ISO Date (`date`, `eta`, `plannedDate`, `originalLoggedDate`, `completedDate`, `blockedSince`) | `^\d{4}-\d{2}-\d{2}$` (10 chars) |
| `displayName` | `1..80` chars |
| `usecase` (Task title) | `1..140` chars |
| `project` | `1..64` chars |
| `update` | `1..240` chars |
| `nextAction` / `businessImpact` | `<= 180` chars |
| `note` / `description` / `resolutionNote` / `response` | `<= 600` chars |
| `draftMessage` | `<= 1800` chars |
| `reportContent` | `<= 12000` chars |
| `progress` | Integer `0..100` (`completed` ⇔ `100`) |
| `estimatedMinutes` / `remainingMinutes` | Integer `0..2880` |
| `carryForwardCount` | Integer `0..999` |
| `availableWorkingHours` | Number `1..24` |
| `availableWorkingMinutes` | Integer `60..1440` |
| `workingDays` | List of length `1..7` |
| `excludedDates` | List of length `<= 100` |

### 2.2 Allowed Enumerations
- **`EntryStatus`:** `planned` | `in_progress` | `blocked` | `completed`
- **`TaskPriority`:** `critical` | `high` | `medium` | `low`
- **`ActivityEventType`:** `created`, `progress_changed`, `status_changed`, `update_added`, `eta_changed`, `priority_changed`, `carried_forward`, `rescheduled`, `blocker_added`, `followup_recorded`, `blocker_resolved`, `completed`, `reopened`
- **`BlockerType`:** `customer_dependency`, `internal_team`, `approval_pending`, `technical_issue`, `access_required`, `information_required`, `vendor_dependency`, `other`
- **`FollowUpChannel`:** `email`, `teams`, `slack`, `phone`, `meeting`, `whatsapp`, `other`
- **`ReportFormatType`:** `standup_5pt`, `detailed_eod`, `short_manager`, `teams`, `email`
- **`CarryForwardMode`:** `manual` | `ask` | `auto`
- **`BlockedCarryMode`:** `recommend_followup` | `carry_forward` | `keep_separate`
- **`LandingTab`:** `my-day` | `calendar` | `log` | `projects` | `follow-ups` | `standup`

---

## 3. Browser `localStorage` Keys

| Key | Purpose | Retention Cap |
| :--- | :--- | :--- |
| `cadence_job_entries_v1` | Core `JobEntry[]` in Local Mode | Unbounded (manual) |
| `cadence_v2_preferences` | `UserPreferences` | Single object |
| `cadence_v2_activities` | `TaskActivity[]` | Max 600 items |
| `cadence_v2_blockers` | `BlockerRecord[]` | Unbounded |
| `cadence_v2_followups` | `FollowUpRecord[]` | Max 500 items |
| `cadence_v2_daily_plans` | `DailyPlan[]` | Max 120 days |
| `cadence_v2_daily_reviews` | `DailyReview[]` | Max 90 days |
| `cadence_v2_dismissed_notifs` | Dismissed notification IDs | Last 200 IDs |
| `cadence_v2_cf_prompt_date` | Last date Carry-Forward modal was dismissed | Single `YYYY-MM-DD` |
| `cadence_v2_starter_blocker_seeded` | One-time guard (`'1'`) for sample blocker | Single flag |
