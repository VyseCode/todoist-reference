# Donezo — Todoist-inspired reference clone

**Donezo** is an independent reference implementation inspired by Todoist, built for learning. It is **not affiliated with or endorsed by Todoist** (or Doist). All names, people, companies, and data are fictional; no real logos, artwork, or assets are copied. The UI recreates the familiar task-manager anatomy (left rail, task list, priority flags, quick-add) with original CSS-var design tokens and inline SVG icons.

## Features

### Core task management
- **Auth** — register/login/logout with bcryptjs-hashed passwords and a `jose` JWT in an httpOnly cookie; `GET /api/auth/me` returns `{user:null}` (200) when signed out.
- **Projects** — CRUD with color palette, open-task counts, cascade delete; **sections** per project (create/rename/reorder/delete, duplicate names rejected).
- **Shared projects (simulated)** — add members by email (must be a registered Donezo user); members can see and work in the project, only the owner edits/deletes it.
- **Tasks** — full CRUD, complete/reopen, priorities P1–P4 with colored flags, due date + time, multi-labels, assignee (must be a project member), description.
- **Recurrence** — daily / weekly (optional weekday) / monthly / custom; completing a recurring task **advances server-side** and creates the next occurrence (monthly clamps Jan 31 → Feb 28).
- **Reminders (simulated, in-app)** — up to 3 offsets per task (detail-panel presets or quick-add `remind 30m`); due reminders materialize as notifications on app open (idempotent, one per offset), listed in the bell panel with dismiss/snooze (+1h / tomorrow 9am) and read-on-open. Completing or rescheduling cancels pending reminders. No push/email delivery.
- **Subtasks** — one nesting level, progress counts on the parent row, half karma points.
- **Comments** — threaded discussion per task with author avatars.
- **Views** — Inbox, Today (overdue + today), Upcoming (next 7 days grouped by day), project view grouped by section, label filter, priority filter (P1–P4), search (escaped regex, min 2 chars), Completed history with cursor pagination.
- **Karma** — points per completion (priority-scaled), levels Novice → Zen Master, day streaks with a grace day; sidebar karma card + settings stats.

### Creative enhancements
1. **Natural-language quick-add parser with live preview** — type `Call Sam tomorrow at 9am p1 @work every Monday` and structured chips (date, priority, label, recurrence) appear before you press Enter (`POST /api/parse` + client preview). Unknown `@labels` are created on the fly.
2. **Focus mode (Pomodoro)** — start a timed sprint linked to a task from the detail panel or the focus bar; completing logs real minutes and awards karma server-side. One active session per user.
3. **Weekly review dashboard** — 14-day completion bar chart, karma earned, streak, best day, and focus minutes (`GET /api/stats?kind=weekly`).
4. **Smart overdue reschedule** — the Today view surfaces overdue tasks with one-click suggestions (Tomorrow 9am / Next Monday) via `POST /api/tasks/:id/reschedule`.
5. **Keyboard-first flow** — `q` quick-add, `/` search, `1/2/3` views, `?` shortcuts help, `Esc` closes layers; ignored while typing.

### Platform
- Settings (profile name, light/dark theme persisted server-side, productivity stats), activity feed, toasts, skeletons mirroring layout geometry, empty states everywhere, responsive drawer sidebar on mobile, `prefers-reduced-motion` support.
- Central `{ ok, data }` / `{ ok:false, error:{code,message} }` envelope; ownership-hiding 404s; clamped pagination; lean queries with batched hydration; event seam (`lib/events.ts#publish`) ready for a realtime gateway.

## Scalability notes

- **Modular monolith**: thin routes → services (business logic + authorization) → repositories/models. Stateless JWT sessions; no server memory.
- **Indexes match queries**: compound `{ownerId, completedAt, dueAt}`, `{ownerId, projectId, completedAt, order}`, `{userId, createdAt, _id}` cursors, partial-unique seed keys.
- **Pagination**: cursor (base64 `{createdAt,_id}`) for Completed history; server clamps `limit` to 1–100 on every list.
- **Search safety**: `escapeRegex` + trim/slice to 100 chars + min length before any `$regex`.
- **Batched hydration**: labels/assignees/subtask & comment counts fetched with `$in` + aggregation maps — constant query count per request, no N+1, no `populate()` on hot paths.
- **Atomic counters**: karma via `$inc`; recurrence advancement is a server-side transaction-like sequence in the task service.
- **Production swaps**: real email adapter behind the member-invite seam, SSE/WebSocket behind `publish()`, object storage for attachments, rate limiting on auth/search — none require route/service rewrites.

## Setup

Prerequisites: Node 20+, local MongoDB on `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env.local   # then set a real JWT_SECRET (32+ chars)
npm run seed                 # idempotent; safe to re-run
npm run dev                  # http://127.0.0.1:4011
# or production:
npm run build && npm run start
```

## Environment

| Variable | Required | Example | Purpose |
|----------|----------|---------|---------|
| `MONGODB_URI` | yes | `mongodb://127.0.0.1:27017/todoist_ref` | Mongo connection string (own `<slug>_ref` DB) |
| `JWT_SECRET` | yes (≥32 chars) | `change-me-…` | HS256 signing secret for session cookies |
| `PORT` | no (default 4011) | `4011` | Assigned port for this clone |

## Demo accounts

All seeded accounts share the password **`Demo1234!`** (bcrypt-hashed in DB).

| Email | Role | Try first |
|-------|------|-----------|
| `demo@donezo.example.test` | Owner (Alex Rivera) | Today view → complete the recurring “Water the plants”; open Weekly review |
| `sam@donezo.example.test` | Collaborator on “Work — Product Launch” | See the shared project; try opening a demo-only project (404) |
| `priya@donezo.example.test` | Collaborator, dark theme | Check theme persistence in Settings |

Seeded world: 3 users, 3 projects, 6 sections, 6 labels, **42 tasks** (3 overdue, 6 today, 10 upcoming, 4 inbox, 2 parents + 5 subtasks, 12 completed), 5 comments, 32 karma events, 5 focus sessions.

## Checks

```bash
npm run lint && npm run typecheck && npm test && npm run build
npm run seed && npm run seed   # counts identical both runs (idempotence proof)
PORT=4011 npm run start &      # then:
npm run smoke                  # BASE_URL=http://127.0.0.1:4011
```

## API

| Method | Path | Auth | Summary |
|--------|------|------|---------|
| POST | `/api/auth/register` | no | Create account → 201 + cookie (409 dup email, 400 weak pw) |
| POST | `/api/auth/login` | no | Login → 200 + httpOnly cookie (401 bad credentials) |
| POST | `/api/auth/logout` | yes | Clear cookie |
| GET/PATCH | `/api/auth/me` | session | `{user}` or `{user:null}`; PATCH name/theme/color |
| GET | `/api/bootstrap` | yes | me + projects + sections + labels + members in one call |
| GET/POST | `/api/projects` | yes | List (with open counts) / create |
| GET/PATCH/DELETE | `/api/projects/:id` | yes | Visible-only (404 hidden); owner-only edits (403) |
| POST | `/api/projects/:id/members` | owner | Simulated invite by email |
| GET/POST | `/api/projects/:id/sections` | yes | List / create section (409 dup name) |
| PATCH/DELETE | `/api/sections/:id` | yes | Rename/reorder/delete (tasks keep no-section) |
| GET/POST | `/api/labels` | yes | List / create (409 dup name) |
| PATCH/DELETE | `/api/labels/:id` | yes | Update / delete (pulls from tasks) |
| GET/POST | `/api/tasks` | yes | List with `view/projectId/labelId/priority/q/cursor/limit`; create |
| GET/PATCH/DELETE | `/api/tasks/:id` | owner | Hydrated DTO; locked-field PATCH → 400 |
| POST | `/api/tasks/:id/complete` | owner | +karma; recurring → next occurrence (409 if done) |
| POST | `/api/tasks/:id/reopen` | owner | Reopen completed (409 if open) |
| POST | `/api/tasks/:id/reschedule` | owner | Move due date (creative) |
| GET | `/api/notifications` | yes | Simulated reminders; materializes due ones, marks read on open |
| POST | `/api/notifications/:id/dismiss` | yes | Dismiss a reminder notification |
| POST | `/api/notifications/:id/snooze` | yes | Snooze a reminder (`1h` / `tomorrow9am`) |
| GET/POST | `/api/tasks/:id/subtasks` | owner | One level only (400 deeper) |
| GET/POST | `/api/tasks/:id/comments` | owner | Thread + create |
| POST | `/api/parse` | yes | NL quick-add parse preview (creative) |
| GET/POST | `/api/focus` | yes | Active session / start (409 if one active) |
| POST | `/api/focus/:id/complete` | yes | Log minutes + karma |
| POST | `/api/focus/:id/abandon` | yes | Abandon session |
| GET | `/api/stats` | yes | Totals, completion rate, streak (`?kind=weekly|activity`) |
| GET | `/api/health` | no | `{status:"healthy"}` or 503 |

Errors: `400` validation · `401` unauthenticated · `403` visible-but-forbidden · `404` not found **or hidden by ownership** · `409` conflict · `503` DB down. All failures use `{ ok:false, error:{ code, message, details? } }`.

## Simulation boundary

- **Real**: auth (bcrypt + JWT), all CRUD, permissions/ownership hiding, recurrence advancement, karma/streak math, pagination, search safety, focus-session logging.
- **Simulated**: project member invites (add by email of an existing user — no email is sent; labeled “simulated” in the UI), theme sync (stored preference, no cross-device push), the focus clock (client-side ticking; minutes are logged server-side on completion), realtime (event seam logs only; the client refetches after mutations), task reminders (in-app notification records materialized on app open — no push/email/SMS delivery, no background worker).
- **Not included**: file attachments, push notifications, real email delivery.

## Known limitations

- No realtime push — lists refresh after mutations (polling seam exists via `lib/events.ts`).
- Tasks are owner-scoped: collaborators see shared projects but task ownership stays with the creator (assignee is metadata, not a transfer).
- Recurrence “custom” advances by `interval` days (the UI exposes daily/weekly/monthly presets).
- Search is title-substring only (escaped regex), no full-text ranking.
- Focus timer pauses are client-side only; server stores planned/actual minutes at completion.
- Single-device theme preference; no email verification or password reset flow.
