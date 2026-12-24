# 04 — Mermaid Flowcharts & Architecture Diagrams

**Project:** smritiii — Everyday Job Tracker  
All diagrams below are written in standard **Mermaid** syntax and render natively on GitHub, VS Code, Notion, Obsidian, and Markdown previewers.

---
## 1. System architecture

```mermaid
flowchart LR
    UI[React workspace] <-->|Guest| Local[(Browser storage)]
    UI <-->|/api/db| API[Express workspace router]
    API <--> DB[(MongoDB)]
    API <-->|Optional OAuth| Google[Google]
    UI <-->|/api/ai| AI[Express AI routes]
    AI <--> Groq[Groq]
```

## 2. Logical ownership

The links represent application identifiers. MongoDB stores separate collections. Each workspace collection has a unique compound index on `ownerId` and `docId`.

```mermaid
erDiagram
    users ||--o{ sessions : authenticates
    users ||--o{ entries : owns
    users ||--o{ activities : owns
    users ||--o{ blockers : owns
    users ||--o{ followUps : owns
    users ||--o{ dailyPlans : owns
    users ||--o{ dailyReviews : owns
    users ||--o{ preferences : owns
```

## 3. Session and sync

```mermaid
sequenceDiagram
    participant App as React
    participant API as Express
    participant DB as MongoDB
    App->>API: GET /api/db/session
    API-->>App: User or null
    opt Guest chooses email sign-in
        App->>API: POST /api/db/login
        API->>DB: Find account
        API->>API: Verify password
        API->>DB: Save session digest and expiry
        API-->>App: User and HTTP-only cookie
    end
    opt Signed in
        App->>API: Load preferences once
        loop Initially and every 15 seconds
            App->>API: Request each list with cookie and owner ID
            API->>DB: Check session and query owner records
            DB-->>API: Latest records
            API-->>App: JSON list
        end
    end
```

## 4. JobEntry Lifecycle & Status-Progress State Machine

```mermaid
stateDiagram-v2
    [*] --> planned : Create task (progress 0..99)
    [*] --> in_progress : Create active task (progress 1..99)
    [*] --> completed : Create done task (progress = 100)

    planned --> in_progress : Start work (progress 1..99)
    planned --> blocked : Attach BlockerRecord
    in_progress --> blocked : Attach BlockerRecord
    blocked --> in_progress : Resolve blocker (move to active)
    blocked --> planned : Resolve blocker (re-plan)

    planned --> completed : Set progress = 100 / Complete
    in_progress --> completed : Set progress = 100 / Complete
    blocked --> completed : Set progress = 100 / Complete

    completed --> in_progress : Reopen (progress < 100, clears completedAt/Date)
```

> Client validation checks the following relationship.
> `completed` ⇔ `progress === 100`, and `planned | in_progress | blocked` ⇔ `0 ≤ progress ≤ 99`.

---

## 5. Quick Capture Workflow (AI + Voice + Local Fallback)

```mermaid
flowchart TD
    Start(["User presses Ctrl/Cmd+K or clicks Quick Capture"]) --> Input["Type multi-line notes\nor use Web Speech Voice Input"]
    Input --> CheckAI{"prefs.aiEnabled\nAND aiAvailable?"}
    CheckAI -->|"Yes"| CallAPI["POST /api/ai/extract-tasks"]
    CallAPI --> APISuccess{"HTTP 200\n& valid tasks?"}
    APISuccess -->|"No (503 / 429 / 400 / Error)"| Fallback["Run parseQuickCaptureLocal()\n(regex: %, priority, status, effort, dates, project)"]
    CheckAI -->|"No"| Fallback
    APISuccess -->|"Yes"| Preview
    Fallback --> Preview["Preview Extracted Tasks\n(fuzzy project match + duplicate warning)"]
    Preview --> Edit["User toggles selection,\nedits fields, or opens Full Form"]
    Edit --> Save["Batch Save to localStorage or MongoDB via Express\n+ create 'created' TaskActivity"]
    Save --> Done(["Done — Toast confirmation"])
```

---

## 6. Morning Carry-Forward & Top-3 Priority Scoring

```mermaid
flowchart TD
    Open(["App Load / My Day View"]) --> Filter["Find Carry-Forward Candidates:\nstatus != completed\nAND !backlog\nAND !excludeFromCarryForward\nAND plannedDate < todayIso"]
    Filter --> HasCand{"Any candidates?"}
    HasCand -->|"No"| Score
    HasCand -->|"Yes"| Mode{"prefs.carryForwardMode"}
    Mode -->|"auto"| AutoApply["Auto-move to todayIso\nIncrement carryForwardCount\nLog 'carried_forward' activity"]
    Mode -->|"ask"| Modal["Open CarryForwardModal\n(once per day)"]
    Mode -->|"manual"| Banner["Show candidate count button\non My Day"]
    AutoApply --> Score
    Modal --> UserChoice["User picks per task:\ncarry_today | reschedule | backlog | exclude | skip"]
    UserChoice --> Score["Run getTopThreePriorities()\nPinned (+1000) | Overdue (+50) | Due Today (+40)\nCritical (+40) | High (+25) | Carried (+10)"]
    Banner --> Score
    Score --> Render["Render Top 3 Priorities\n(preserves original ETA & originalLoggedDate)"]
```

---

## 7. Blocker & Follow-Up Lifecycle

```mermaid
stateDiagram-v2
    [*] --> open : Blocker attached to JobEntry
    open --> waiting_response : Record follow-up (waiting reply)
    waiting_response --> waiting_response : Record another follow-up & reschedule nextFollowUpAt
    open --> resolved : Resolve blocker + note
    waiting_response --> resolved : Resolve blocker + note
    resolved --> [*]
```

Follow-up urgency grouping (`groupFollowUps`):
- **Overdue:** `status != resolved` and `nextFollowUpAt < todayIso`
- **Due Today:** `status != resolved` and `nextFollowUpAt == todayIso`
- **Upcoming:** `status != resolved`, future date, `status == open`
- **Waiting Response:** `status == waiting_response` (future or unscheduled)
- **Unscheduled:** `status == open` and no `nextFollowUpAt`
- **Resolved:** `status == resolved`

---

## 8. 5-Step End-of-Day Review Wizard Flow

```mermaid
flowchart LR
    S0["Step 1: Today\nCompleted, active,\n& progress delta"] --> S1["Step 2: Unfinished\nPer-task decision:\ncarry / reschedule / backlog / skip"]
    S1 --> S2["Step 3: Blockers\nReview open blockers\n& follow-up schedule"]
    S2 --> S3["Step 4: Tomorrow\nPick Top 3 priorities\nfor next working day"]
    S3 --> S4["Step 5: Report\n5 formats + editable text\n+ optional AI refine + Copy"]
    S4 --> Save["Save DailyReview\nApply carry-forward decisions\nUpdate next-day DailyPlan"]
```

---

## 9. Build, Dev & Production Deployment Pipeline

```mermaid
flowchart LR
    Src["src/ + workspace.ts + server.ts + index.html"] --> Mode{"Environment"}
    Mode -->|"Development\n(npm run dev)"| TSX["tsx server.ts\nMounts Vite middleware\n:3000"]
    Mode -->|"Typecheck\n(npm run lint)"| TSC["tsc --noEmit"]
    Mode -->|"Production Build\n(npm run build)"| ViteBuild["vite build\nOutputs dist/ + copies src/assets"]
    ViteBuild --> ProdSrv["NODE_ENV=production\nnode server.ts\nServes dist/ + /api/db + /api/ai"]
    ProdSrv --> Host["Cloud Run / Container\nPort 3000 (0.0.0.0)"]
```
