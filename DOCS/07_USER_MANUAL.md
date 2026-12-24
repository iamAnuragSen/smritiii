# 07 — End-User Manual

**Welcome to smritiii!**  
smritiii is your everyday job tracker and calendar dashboard. It helps you log work in **5 concise points**—**Usecase**, **Project**, **Update**, **ETA**, and **Progress**—track blockers, follow up on time, and generate clean standup or End-of-Day reports in seconds.

---

## 1. Getting Started: Local Mode vs. Cloud Sync

Use the moon or sun in the top bar to switch between dark and light mode. smritiii starts with your device theme and saves your choice in this browser.

### Option A: Start Immediately (Local Preview Mode — Free, No Login)
1. Open smritiii in your browser.
2. You will immediately see **7 sample tasks** and **1 sample blocker** so you can explore every view right away.
3. Everything you add or edit is saved automatically in your browser's `localStorage`.
### Option B — Sync across devices

1. Select **Sign in to sync phone & desktop**. Use your email and password or sign up with a password of at least eight characters. **Continue with Google** appears only when the server has Google login configured.
2. Use the same account on each device. Changes refresh in your current tab after saving. Other devices check for changes every 15 seconds. Reload to pick up preference changes.
3. If you see the import prompt, review your guest entries before accepting. It tries the first 50 entries, skips duplicate IDs and leaves the originals on this browser. It does not copy blockers, activity history, plans, reviews, follow-ups or preferences.
4. Signing out returns you to this browser’s guest workspace. If the app shows guest mode unexpectedly, check your connection and sign in again before editing.

**Moving from PocketBase?** The guest import only reads this browser’s local tasks. Ask the workspace administrator about older server accounts and records.


---

## 2. Navigation Tour (The 7 Views)

On **Desktop**, use the top header tabs. On **Mobile**, use the bottom navigation bar.

| View | What It's For |
| :--- | :--- |
| **My Day** | Your daily command center: greeting, KPI strip, Top 3 Priorities, workload capacity meter, suggested actions, and active task list. |
| **Calendar** | Visual **Month** or **Week** grid anchored by each task's scheduled working day (`plannedDate`), paired with the selected-day task panel. |
| **Daily Log** | Full chronological ledger with 3 sub-tabs (**Activities**, **Carry-forward**, **Previous Reviews**) plus **Export CSV**. |
| **Projects** | Automatic rollup cards grouped by project name showing completion (`done/total`), blocked count, average progress %, and next ETA. |
| **Follow-ups** | Blocker tracker grouped by urgency (**Overdue**, **Due Today**, **Upcoming**, **Waiting Response**, **Unscheduled**, **Resolved**) with message drafting. |
| **Standup** | Ready-to-copy Day / Week / Month briefs in Plain Text or Markdown across 5 report formats. |
| **Preferences** | Configure landing page, working days, daily hours, holidays, carry-forward mode, review times, browser notifications, and AI toggle. |

---

## 3. Core Workflows

### Format a task update or blocker note

In **Log task**, select text in **Update** or the blocker’s **Details / notes**. Choose bold, italic, highlight or bullet list in the toolbar. Choose the same control again to turn it off. The eraser clears formatting. Press Enter for another bullet or Enter on an empty bullet to leave the list.

Copy and paste with Ctrl+C and Ctrl+V (Cmd on Mac). The editor keeps supported formatting. The 240-character update limit counts plain text, including bullet prefixes and line breaks. Reports and CSV exports use plain text.


### 3.1 Logging a Task (The 5-Point Method)
1. Click **New Entry** (blue button in the top-right header).
2. Fill in the **5 core points**:
   - **Usecase:** Short goal or deliverable (max 140 chars).
   - **Project:** Project name (max 64 chars) — groups automatically in Projects view.
   - **Update:** Concise latest status update (max 240 chars).
   - **ETA:** Target completion date (`YYYY-MM-DD`).
   - **Progress:** Slider or number `0–100%` (automatically linked with Status!).
3. *(Optional)* Expand v2.0 details: **Priority** (`Critical`, `High`, `Medium`, `Low`), **Planned Date**, **Estimated / Remaining Minutes**, **Next Action**, **Business Impact**, **Backlog**, or **Exclude from Carry-Forward**.
4. If the task is **Blocked**, fill in the inline **Blocker** section (who you're waiting on, blocker type, next follow-up date).
5. Click **Save**.

> **Tip:** Setting Progress to **100%** automatically marks the task **Completed**. Changing status from **Completed** back to **In Progress** reopens it and drops progress below 100%.

### 3.2 Quick Capture (Text & Voice — `Ctrl/Cmd + K`)
1. Press **`Ctrl+K`** (Windows/Linux) or **`Cmd+K`** (Mac), or click **Quick Capture** in the header.
2. Type one task per line — natural language works even offline! Examples:
   - `Finish SSO migration deck under Identity Platform ETA tomorrow 50% 2h high priority`
   - `Waiting on security team approval for production firewall change blocked`
   - `Review Q1 API metrics under Core Platform`
3. *(Optional)* Click the **Microphone icon** to dictate using your browser's speech recognition.
4. Click **Extract Tasks**. smritiii matches existing project names, warns about possible duplicates, and lets you review/edit every field before saving.
5. Deselect any unwanted rows, click **Save Selected**, or open a row in the full form.

### 3.3 Planning Your Day ("My Day" View)
- **Pin Top 3 Priorities:** Click the **Pin** icon on any task to lock it into your Top 3 focus slots.
- **Workload Meter:** Shows planned minutes vs. your configured daily hours (tasks without estimates are counted separately so you know what's unestimated).
- **Quick Progress & Move:** Update progress inline, change priority, or reschedule a task to tomorrow / another date.
- **Suggested Actions:** Highlights overdue tasks, blockers open ≥ 3 days, follow-ups due today, overloaded days, and high-priority items due tomorrow.

### 3.4 Morning Carry-Forward
When unfinished tasks remain from an earlier working day, smritiii detects them automatically (excluding completed, backlog, and excluded tasks). Depending on your **Preferences → Carry-Forward Mode**:
- **Ask (default):** Opens the Carry-Forward modal once per day so you can choose **Carry to today**, **Reschedule**, **Move to backlog**, **Exclude**, or **Skip** per task.
- **Auto:** Automatically moves them to today and increments the carry-forward count.
- **Manual:** Shows a banner count on My Day; click whenever you want to review.

> Your original **ETA** and **original logged date** are *never* overwritten when a task is carried forward!

### 3.5 Tracking Blockers & Follow-ups
1. Open **Follow-ups** in the navigation bar.
2. Review cards grouped by urgency (**Overdue** and **Due Today** appear first).
3. Click **Draft Message** to generate a ready-to-edit message in 6 tones: *Friendly reminder*, *Professional follow-up*, *Urgent reminder*, *Escalation request*, *Short Teams message*, or *Formal email*. Click **Copy** and paste into Teams/Slack/Email.
4. Click **Record Follow-up** after contacting someone to log the channel, notes, response, and next follow-up date.
5. When unblocked, click **Resolve**, add a resolution note, and optionally move the linked task straight back to **In Progress**.

### 3.6 End-of-Day (EOD) Review Wizard
1. On **My Day**, click **End Day** to launch the 5-step wizard:
   1. **Today:** Review completed tasks, active progress deltas, and items completed today.
   2. **Unfinished:** Decide per unfinished task whether to carry to the next working day, reschedule, move to backlog, or skip.
   3. **Blockers:** Check open blockers and follow-up dates.
   4. **Tomorrow:** Select up to 3 priority tasks for the next working day.
   5. **Report:** Choose from 5 formats (*5-point Standup*, *Detailed EOD*, *Short Manager Update*, *Teams Message*, *Email Update*), edit directly, click **Copy**, and save the review.
2. Saved reviews remain viewable anytime under **Daily Log → Previous Reviews**.

### 3.7 Copying Standup Briefs & Exporting CSV
- **Standup View:** Pick **Day**, **Week**, or **Month** scope, choose **Plain Text** or **Markdown**, select a format, and click **Copy**.
- **CSV Export:** Go to **Daily Log** and click **Export CSV** to download all logged entries for spreadsheets or reporting tools.

---

## 4. Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` / `Cmd+K` | Open **Quick Capture** (ignored while typing inside an input/textarea) |
| `Esc` | Close the currently open modal (`Quick Capture`, etc.) |

---

## 5. Customizing Preferences

Open the **Settings gear icon** (desktop header) or **Preferences** tab:
- **Default Landing Page:** Choose which tab opens first (`My Day`, `Calendar`, `Daily Log`, `Projects`, `Follow-ups`, `Standup`).
- **Working Days & Hours:** Toggle Mon–Sun working days and set available hours per day (used by workload meter and next-working-day calculations).
- **Excluded Dates (Holidays):** Add `YYYY-MM-DD` dates so carry-forward and EOD planning skip them.
- **Carry-Forward Mode:** `Manual`, `Ask`, or `Auto`.
- **Blocked Carry Mode:** Recommend follow-up, carry forward, or keep separate.
- **Reminders:** Set morning/evening review times and optionally enable **Browser Notifications**.
- **AI Assistance Toggle:** Enable or disable server-side Groq AI calls.

---

## 6. Troubleshooting & FAQ

- **Q: I didn't sign in — will I lose my tasks?**  
  A: Tasks stay in your browser's `localStorage` on that device. Clearing browser site data or switching browsers will remove them. Sign in with Google to sync safely in the cloud.
- **Q: AI buttons say "unavailable" or use local parsing — is the app broken?**  
  A: No! smritiii is built to work 100% deterministically without AI. Every Quick Capture, follow-up draft, priority ranking, and report format works offline.
- **Q: Why can't I set Progress to 100% while Status is "In Progress"?**  
  A: smritiii keeps Status and Progress strictly consistent: `100%` always equals `Completed`, and any active/blocked/planned task stays between `0%` and `99%`.
- **Q: Voice input button isn't working?**  
  A: Voice dictation requires a browser that supports the Web Speech API (Chrome or Edge work best) and microphone permission granted.
