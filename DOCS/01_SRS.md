# 01 — Software Requirements Specification (SRS)

**Project:** smritiii — Everyday Job Tracker  
**Standard:** Adapted from IEEE 830 / ISO/IEC/IEEE 29148  
**Version:** 2.0

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, data, and operational requirements for **smritiii**, a web-based everyday job tracker and calendar productivity workspace. It serves as the single reference for product managers, engineers, QA analysts, and security reviewers.

### 1.2 Scope
smritiii enables an individual knowledge worker to:
- Log daily work items using a concise **5-point model**: *Usecase*, *Project*, *Update*, *ETA*, and *Progress (0–100%)*.
- Organize tasks across **My Day**, **Calendar (Month/Week)**, **Daily Log**, **Projects**, **Follow-ups**, **Standup**, and **Preferences**.
- Track **blockers** and scheduled **stakeholder follow-ups** with aging and escalation visibility.
- Run a guided **Morning Carry-Forward** check and a **5-step End-of-Day Review Wizard**.
- Generate copy-ready briefs in plain text, Markdown, Teams, Email, and CSV formats.
- Store guest work in browser `localStorage` and signed-in work in MongoDB through Express.
- Optionally leverage **server-side Groq AI** for task parsing, daily planning, follow-up drafting, and report refinement, with full deterministic offline fallbacks.

**Out of Scope (v2.0):**
- Multi-user shared workspaces, team RBAC, or real-time collaborative editing.
- Direct third-party email/Teams/Slack message sending (smritiii drafts messages for copy/paste).
- Native mobile app binaries (delivered as a responsive mobile-first web app).
- Server-side cron/push notification delivery (in-app + optional browser Notification API only).

### 1.3 Definitions & Acronyms

| Term | Definition |
| :--- | :--- |
| **JobEntry** | Core task record containing v1.0 5-point fields plus optional v2.0 productivity fields. |
| **Effective Planned Date** | `entry.plannedDate \|\| entry.date`; the working day a task is currently scheduled on. |
| **Original Logged Date** | Immutable date on which the task was first created (`entry.originalLoggedDate \|\| entry.date`). |
| **Carry-Forward** | Moving an unfinished task from a previous working day to today or another date without altering its original `eta` or `originalLoggedDate`. |
| **BlockerRecord** | Structured dependency attached to a `JobEntry` describing who/what is blocking progress and when to follow up. |
| **Workspace session** | A server-side record that connects an authenticated browser to its account for up to 30 days. |
| **EOD** | End-of-Day Review completed via the 5-step wizard. |

---

## 2. Overall Description

### 2.1 User Personas
1. **Individual Contributor / Engineer / Analyst (Primary):** Logs 3–15 active items daily, manages blockers waiting on customers or internal teams, copies standup/EOD briefs to Slack/Teams/Email.
2. **Project / Delivery Lead:** Tracks multi-project ETAs, overdue counts, blocked work aging, and weekly/monthly status tables.
3. **Privacy-First / Offline User:** Uses smritiii solely in Local Preview Mode without signing in or configuring external APIs.

### 2.2 Operating Environment
- **Client:** Modern evergreen browsers (Chrome, Edge, Firefox, Safari) on desktop and mobile (`viewport-fit=cover`, responsive breakpoint `md` = 768px with bottom `MobileNav`).
- **Voice Input (Optional):** Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`).
- **Server:** Node.js runtime running Express (`server.ts`) serving `/api/ai/*` and either Vite dev middleware (development) or static `dist/` SPA bundle (production).
- **Signed-in workspace** uses Express, MongoDB and email/password or optional Google OAuth.

### 2.3 Design & Implementation Constraints
- Must preserve **100% backward compatibility** with v1.0 `JobEntry` documents (v2.0 fields are optional).
- `GROQ_API_KEY` must remain **server-side only**; never bundled into client JavaScript.
- Derive ownership from the session and scope every workspace read and write to that owner.
- Task `status` and `progress` must stay mathematically aligned at all times.

---

## 3. Functional Requirements (FR)

| ID | Feature Area | Requirement | Priority |
| :--- | :--- | :--- | :--- |
| **FR-01** | Core 5-Point Task CRUD | Users shall create, view, edit, quick-update progress, complete, reopen, and delete `JobEntry` records with `date`, `usecase`, `project`, `update`, `eta`, `progress`, and `status`. | Must |
| **FR-02** | v2.0 Optional Task Fields | Users shall optionally attach `priority`, `plannedDate`, `nextAction`, `estimatedMinutes`, `remainingMinutes`, `businessImpact`, `excludeFromCarryForward`, and `backlog` flags. | Must |
| **FR-03** | Status–Progress Invariant | Setting `status = 'completed'` shall force `progress = 100`. Setting `progress = 100` shall force `status = 'completed'`. Any non-completed status must have `0 ≤ progress ≤ 99`. | Must |
| **FR-04** | My Day Dashboard | System shall display a personalized greeting, KPI metrics, deterministic **Top 3 Priorities** (respecting user pins), workload capacity meter, suggested actions, and filterable/sortable task list. | Must |
| **FR-05** | Calendar View | System shall render **Month** and **Week** calendar grids anchored by effective planned date, with a slide-over/adjacent `DayPanel` showing tasks for the selected day. | Must |
| **FR-06** | Daily Log & History | System shall provide 3 sub-tabs: **Activities** (chronological task audit trail), **Carry-Forward History**, and **Previous Reviews**, plus **CSV export**. | Must |
| **FR-07** | Projects Rollup | System shall automatically aggregate tasks by `project` showing completion ratio (`completed/total`), blocked count, average progress bar, and next open ETA. | Must |
| **FR-08** | Quick Capture | Users shall invoke Quick Capture via header button or `Ctrl/Cmd+K`, enter multi-line natural language text or use **voice dictation**, preview extracted tasks with project matching & duplicate warnings, edit, and batch-save. | Should |
| **FR-09** | Carry-Forward Workflow | System shall detect incomplete, non-backlog, non-excluded tasks with `plannedDate < today` and support `manual`, `ask`, or `auto` carry-forward modes while preserving `eta` and `originalLoggedDate` and incrementing `carryForwardCount`. | Must |
| **FR-10** | Blockers & Follow-ups | Users shall attach structured `BlockerRecord` items to tasks, group them by urgency (Overdue, Due Today, Upcoming, Waiting Response, Unscheduled, Resolved), record `FollowUpRecord` attempts across channels, draft follow-up messages (6 tones), and resolve blockers. | Must |
| **FR-11** | End-of-Day Review Wizard | System shall guide users through a 5-step wizard: (1) Today summary, (2) Unfinished task decisions, (3) Blocker review, (4) Tomorrow Top 3 plan, and (5) Editable EOD report with 5 formats. | Should |
| **FR-12** | Standup & Report Generator | Users shall generate Day / Week / Month briefs in Plain Text or Markdown across 5 formats (`standup_5pt`, `detailed_eod`, `short_manager`, `teams`, `email`) and copy to clipboard. | Must |
| **FR-13** | Notifications Center | System shall compute in-app reminders for overdue follow-ups, follow-ups due today, aging blockers (≥ 3 days), upcoming escalations, and ETAs due tomorrow, with dismiss support and optional browser notifications. | Should |
| **FR-14** | Preferences | Users shall configure default landing tab, working days, daily available hours, excluded holiday dates, carry-forward mode, blocked carry mode, review times, browser notifications, and AI toggle. | Must |
| **FR-15** | Sync and import | Support guest storage and signed-in access across devices. Offer import of up to 50 local entries and skip existing IDs. |
| **FR-16** | Optional AI Assistance | When configured and enabled, server endpoints shall support task extraction, daily execution ordering, follow-up message drafting, and factual report refinement. Every AI flow must gracefully degrade to deterministic local logic on error/unavailable/rate limit. | Should |

---

## 4. Non-Functional Requirements (NFR)

| ID | Category | Requirement |
| :--- | :--- | :--- |
| **NFR-01** | Security | Keep MongoDB credentials server-side and require a valid session and matching owner header for data operations. |
| **NFR-02** | Reliability | After the app loads, guest storage must work without MongoDB. Signed-in changes require a connection. |
| **NFR-03** | Performance | Limit entry lists to 250 in the UI, poll every 15 seconds and limit Express JSON bodies to 512 KB. |
| **NFR-04** | Usability & Responsive | Mobile-first layout with dedicated bottom `MobileNav`; accessible `aria-*` labels, `focus-visible` outlines, Escape-to-close modals, and `tabular-nums` alignment for numeric metrics. |
| **NFR-05** | Data integrity | Validate drafts in the client and enforce uniqueness of each owner and document ID pair per collection in MongoDB. |
| **NFR-06** | Maintainability | Strict TypeScript types in [`src/types/jobEntry.ts`](../src/types/jobEntry.ts); pure deterministic business logic isolated in `src/utils/`; unit tests in `entries.test.ts` and `v2Logic.test.ts`. |
| **NFR-07** | AI Factuality & Safety | System instructions treat user text strictly as data (anti-prompt-injection) and prohibit inventing dates, metrics, stakeholders, or completed work. |
| **NFR-08** | Observability | Report workspace failures without logging credentials or raw document content. |

---

## 5. Business Rules & Scoring Logic

1. **Deterministic Top-3 Priority Scoring (`scoreTaskForToday`):**
   - Excluded: `completed` tasks, `backlog` tasks, and `blocked` tasks (unless user-pinned or a follow-up is due today/overdue).
   - **Pinned by user:** `+1000` (preserved in exact user pin order).
   - **ETA Overdue:** `+50`; **Due Today:** `+40`; **Due Next Working Day:** `+25`.
   - **Priority:** Critical `+40`, High `+25`, Medium `+10`, Low `+0`.
   - **Carried Forward (≥ 1×):** `+10`.
   - Tie-breaker: earliest `eta`.
2. **Workload Calculation (`calculateWorkload`):**
   - Missing time estimates are **never** treated as zero effort; they are counted separately (`missingEstimateCount`).
   - Status: `overloaded` if `plannedMinutes > availableMinutes`; `fully_planned` if `>= 90%`; else `available`.
3. **Carry-Forward Integrity:**
   - Carrying a task forward updates `plannedDate`, increments `carryForwardCount`, sets `lastCarriedForwardAt`, and logs a `carried_forward` `TaskActivity`. It **never** overwrites `eta` or `originalLoggedDate`.
4. **Blocker Aging:**
   - Blockers open for `≥ 3` days generate an aging warning in Suggested Actions and Notifications.
