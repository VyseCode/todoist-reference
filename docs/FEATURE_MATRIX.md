# Donezo — Feature Matrix

Fictional brand **Donezo**, inspired by Todoist. Every row is a contract: `Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier`. Tick only when verified against the live server.

## Core workflows (Tier 0)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 1 | Register | Guest | Form → 201 + httpOnly cookie → app | POST /api/auth/register | /register | dup email 409, weak pw 400, unknown field 400 | 0 |
| 2 | Login | Guest | Form → 200 + cookie | POST /api/auth/login | /login | wrong pw 401, unknown email 401 (same msg) | 0 |
| 3 | Logout | User | Click avatar menu → cookie cleared | POST /api/auth/logout | avatar menu | reuse old cookie 401 | 0 |
| 4 | Session boot | User | GET /me → {user} or {user:null} 200 | GET /api/auth/me | app shell | never 401 on /me | 0 |
| 5 | Inbox view | User | Sidebar Inbox → tasks with no project | GET /api/tasks?view=inbox | task list | empty state | 0 |
| 6 | Today view | User | Sidebar Today → overdue + today, grouped | GET /api/tasks?view=today | grouped list | overdue section only when >0 | 0 |
| 7 | Upcoming view | User | Sidebar Upcoming → next 7 days grouped by day | GET /api/tasks?view=upcoming | grouped list | empty days skipped | 0 |
| 8 | Project view | User | Sidebar project → tasks grouped by section | GET /api/tasks?projectId= | section groups | no-section tasks first | 0 |
| 9 | Create task | User | Quick-add input → Enter → task appears | POST /api/tasks | quick-add bar | empty title 400 | 0 |
| 10 | Complete task | User | Click circle → strike-through, karma +points | POST /api/tasks/:id/complete | task row | already completed 409 | 0 |
| 11 | Reopen task | User | Completed view → reopen | POST /api/tasks/:id/reopen | completed list | not completed 409 | 0 |
| 12 | Delete task | User | Row menu → delete | DELETE /api/tasks/:id | row menu | cascades subtasks/comments | 0 |
| 13 | Edit task | User | Click title/detail → panel edit | PATCH /api/tasks/:id | detail panel | locked fields 400, empty PATCH 400 | 0 |
| 14 | Priority P1–P4 | User | Detail panel / quick-add `p1` | Task.priority | flag icon color | invalid enum 400 | 0 |
| 15 | Due date + time | User | Detail panel date/time inputs | Task.dueAt | date chip | past date allowed (overdue) | 0 |
| 16 | Recurrence | User | Detail panel repeat select | Task.recurrence | repeat chip | complete advances server-side | 0 |
| 17 | Subtasks | User | Detail panel add subtask, nest 1 level | POST /api/tasks/:id/subtasks | subtask list | subtask of subtask 400 | 0 |
| 18 | Labels (multi) | User | Detail panel label chips | Task.labelIds | label chips | unknown label 400 | 0 |
| 19 | Comments | User | Detail panel comment box | POST /api/tasks/:id/comments | comment thread | empty body 400 | 0 |
| 20 | Projects CRUD | User | Sidebar + dialog create/edit/delete | /api/projects | sidebar list | delete cascades tasks | 0 |
| 21 | Sections | User | Project view add section, rename | /api/projects/:id/sections | section headers | dup name 409 | 0 |
| 22 | Labels CRUD | User | Sidebar labels + dialog | /api/labels | sidebar list | dup name 409 | 0 |
| 23 | Label filter view | User | Click label → tasks with label | GET /api/tasks?labelId= | task list | empty state | 0 |
| 24 | Priority filter | User | Sidebar filter P1 → tasks | GET /api/tasks?priority= | task list | — | 1 |
| 25 | Search | User | Top search box, min 2 chars, escaped regex | GET /api/tasks?q= | results list | `q=.*` returns literal only | 1 |
| 26 | Completed history | User | Sidebar Completed → history paginated | GET /api/tasks?view=completed | completed list | cursor walk | 1 |
| 27 | Karma | System | Complete → points, level, streak | KarmaEvent + User.karma | sidebar karma card | reopen does not subtract (history kept) | 0 |
| 28 | Shared projects | Owner | Add member by email (simulated) | POST /api/projects/:id/members | members dialog | non-member email 400 | 1 |
| 29 | Assignee | User | Detail panel assign to member | Task.assigneeId | avatar chip | assignee must be member | 1 |
| 30 | Ownership hiding | User | Other user's project id → 404 | services | — | never 403 for invisible | 0 |

## Creative enhancements (Tier 2/3, beyond the reference)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 31 | **NL quick-add parser** | User | Type "Call Sam tomorrow at 9am p1 #work every Monday" → live preview chips → Enter creates structured task | POST /api/parse + POST /api/tasks | quick-add preview | unparseable date stays in title | 2 |
| 32 | **Focus mode (Pomodoro)** | User | Start focus on a task → 25-min timer (simulated clock, tick via client) → complete session logs minutes, karma bonus | POST /api/focus/start, /complete | focus bar + timer ring | one active session per user 409 | 2 |
| 33 | **Weekly review dashboard** | User | Sidebar Weekly review → 14-day completion bar chart, streak, best day, focus minutes | GET /api/stats/weekly | review panel | zero-history user gets honest zeros | 2 |
| 34 | **Smart overdue reschedule** | User | Overdue banner → "Reschedule suggestions" → one-click move to tomorrow 9am / next Monday | POST /api/tasks/:id/reschedule | suggestion card | completed task 409 | 2 |
| 35 | **Keyboard-first flow** | User | `q` focus quick-add, `1/2/3` views, `/` search, `Esc` close | client only | shortcuts help (`?`) | ignored while typing in inputs | 3 |

## Secondary / settings / platform (Tier 1–3)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 36 | Settings profile | User | Edit name, theme (light/dark simulated pref) | PATCH /api/auth/me | settings dialog | empty PATCH 400 | 1 |
| 37 | Productivity stats | User | Settings → totals, completion rate, streak | GET /api/stats | settings dialog | — | 1 |
| 38 | Activity feed | User | Sidebar Activity → recent events (completions, comments) | GET /api/stats/activity | activity panel | empty state | 2 |
| 39 | Pagination clamp | System | limit>100 clamped, page bounds | lib/pagination | lists | limit=9999 → 100 | 1 |
| 40 | Error envelope | System | All failures `{error:{code,message}}` | lib/errors | toasts | no stack/secret leakage | 0 |
| 41 | Health check | System | GET /api/health 200 + db ping | GET /api/health | — | DB down → 503 | 0 |
| 42 | Bootstrap payload | User | One call: me+projects+sections+labels+karma | GET /api/bootstrap | app shell | unauth 401 | 0 |
| 43 | Empty states | User | Every list has icon+copy+CTA | components | lists | — | 3 |
| 44 | Loading skeletons | User | Skeleton rows mirror geometry | components/ui | lists | — | 3 |
| 45 | Toasts | User | Success/error feedback, aria-live | components/ui | global | — | 3 |
| 46 | Responsive | User | <768px single pane + drawer sidebar | CSS | shell | no h-scroll | 3 |
| 47 | Dark theme | User | Settings toggle flips CSS-var tokens | User.theme | shell | persisted server-side | 3 |
| 48 | Seed idempotence | System | seed twice = no-op, counts printed | scripts/seed.ts | CLI | wrong DB guard | 0 |
| 49 | Recurrence advancement | System | Complete recurring → next occurrence created, old completed | task-service | task list | monthly clamps day 31→28 | 0 |
| 50 | Karma levels | System | 0/100/300/600/1000/1500 thresholds → Novice…Zen | lib/domain/karma | karma card | boundary tested | 1 |

| 51 | Task reminders (simulated) | User | Set up to 3 offsets (detail panel presets or quick-add `remind 30m`) → due reminders materialize in-app on open → bell panel lists them, dismiss/snooze (+1h / tomorrow 9am), read-on-open | Task.reminderOffsetsMinutes + Notification model; GET /api/notifications, POST /api/notifications/:id/dismiss|snooze | bell panel + sidebar badge | complete/reschedule cancels pending; exactly one per offset (dedupe key); invalid offsets 400 | 1 |

Deferred with reason: real email invites (simulated member add by email instead), push notifications (simulated in-app reminders only — no push/email delivery), file attachments (out of scope; comments are text-only).
