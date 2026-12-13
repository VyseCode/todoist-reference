# Donezo — Design Anatomy (Todoist-inspired, fictional brand)

Studied from Todoist web (desktop) anatomy; recreated with original CSS-var tokens, fictional name/logo/data. No copied assets.

## Layout anatomy

- **Left rail (sidebar):** 280px fixed, own scroll. Top: brand row (logo mark + wordmark) + search field. Nav block: Inbox, Today, Upcoming, Completed, Weekly review (creative), Activity. Karma card (level, points, streak flame). "My projects" section with colored hash dots + counts, add button. "Labels" section with tag dots. Bottom: user row (avatar, name, settings gear, logout).
- **Center column:** max-width ~800px, page title (28px semibold) + date subtitle, quick-add bar (bordered input with + icon, parse-preview chips under it), task list rows (44px), section headers (13px uppercase muted), grouped day headers in Upcoming.
- **Detail panel:** right overlay panel 420px (drawer on <1024px), slides over list; fields: title, description, project/section selects, due date+time, repeat, priority flags, labels multi-select, assignee, subtasks, comments thread, focus button, delete.
- **Overlays:** menus/popovers (shadow, 8px radius), modals (project/label dialogs, settings), toasts bottom-center.

## Dimensions & density

- Sidebar 280px; header/search row 48px; task row min-height 44px (compact density — the key fidelity tell); quick-add 44px; detail panel 420px; spacing scale 4/8/12/16/20/24/32.
- Completion circle: 20px outline circle, fills with priority color on hover/complete; check animates.

## Typography

- Humanist sans stack: `-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial`. Scale: 12/13/14/16/20/28. Weights 400/500/600/700. Task titles 14px/500; section headers 12px uppercase letterspaced muted; page title 28px/700.

## Color (tokenized, light default + dark theme)

- Accent: Donezo red `#e44332`-family (Todoist-like red is a color relationship, not a copied asset) — token `--accent`.
- Surfaces: app `#fff`, rail `#fafafa`, panel `#fff`, hover `#f5f5f5`, active `#f0f0f0` (light). Dark: app `#1f1f1f`, rail `#282828`, panel `#2b2b2b`, hover `#333`, borders white-alpha.
- Text: primary `#1a1a1a`, secondary `#555`, muted `#808080`. Borders `#e6e6e6`.
- Priority flags: P1 red `#d1453b`, P2 orange `#eb8909`, P3 blue `#246fe0`, P4 grey `#808080`.
- Project colors: fixed palette of 12 hues (berry, red, orange, yellow, olive, lime, green, teal, sky, blue, grape, violet).

## Iconography

Inline SVG, 24px grid, 1.8px stroke, rounded caps, `currentColor`. Sizes: 16 inline, 20 nav/rows, 24 headers. No emoji as UI icons.

## Signature micro-interactions

- Sidebar row hover: one-step background shift; active row: stronger step + semibold.
- Task circle hover: fills with priority color at 15% → full on complete with check draw.
- Row hover reveals trailing actions (comment count, edit pencil, menu).
- Quick-add: typing NL tokens shows live parse chips (date/priority/label/recurrence) — creative enhancement.
- Panel/menu enter: 150ms ease-out fade+translateY(4px). `prefers-reduced-motion` collapses to instant.

## Responsive

- ≥1024px: rail + center (+ panel overlay). 768–1023px: rail collapses to icons? (kept 240px rail, panel full-height drawer). <768px: single pane, rail becomes slide-over drawer via hamburger, touch targets ≥40px.
