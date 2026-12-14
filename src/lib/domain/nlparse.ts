import type { Recurrence } from "./recurrence";

export interface ParsedQuickAdd {
  title: string;
  priority: number; // 1..4
  dueAt: string | null; // ISO
  recurrence: Recurrence | null;
  labels: string[]; // names without @
  /** Simulated reminder offsets in minutes before due (issue #1). */
  reminderOffsetsMinutes: number[];
  tokens: { kind: string; text: string }[];
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6,
};

function atTime(base: Date, hour: number, minute: number): Date {
  const d = new Date(base);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function parseTimeToken(text: string): { hour: number; minute: number } | null {
  const m = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!m) return null;
  let hour = Number.parseInt(m[1], 10);
  const minute = m[2] ? Number.parseInt(m[2], 10) : 0;
  const ampm = m[3]?.toLowerCase();
  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

/**
 * Natural-language quick-add parser (creative enhancement).
 * Understands: p1..p4 / !1..!4, @label, #project-ish tags kept as labels,
 * "today|tomorrow|tonight|next week|in N days", weekday names,
 * "every day|week|month|Monday|2 weeks", times "9am", "at 17:30",
 * reminders "remind 30m|1h|1d" / "remind me 30 minutes before" (issue #1).
 * Unrecognized text stays in the title.
 */
export function parseQuickAdd(input: string, now = new Date()): ParsedQuickAdd {
  const tokens: { kind: string; text: string }[] = [];
  let text = ` ${input.trim()} `;
  let priority = 4;
  let dueAt: Date | null = null;
  let recurrence: Recurrence | null = null;
  const labels: string[] = [];
  const reminderOffsetsMinutes: number[] = [];

  // Priority: p1..p4 or !1..!4
  const pm = text.match(/\s(?:p|!)([1-4])\b/i);
  if (pm) {
    priority = Number.parseInt(pm[1], 10);
    tokens.push({ kind: "priority", text: `P${priority}` });
    text = text.replace(pm[0], " ");
  }

  // Labels: @word
  for (const m of [...text.matchAll(/@([\w-]+)/g)]) {
    labels.push(m[1].toLowerCase());
    tokens.push({ kind: "label", text: `@${m[1]}` });
  }
  text = text.replace(/@[\w-]+/g, " ");

  // Recurrence: every (N)? (day|week|month|weekday)
  const rm = text.match(/\bevery\s+(?:(\d+)\s+)?(day|week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  if (rm) {
    const interval = rm[1] ? Number.parseInt(rm[1], 10) : 1;
    const unit = rm[2].toLowerCase();
    if (unit === "day") recurrence = { freq: "daily", interval };
    else if (unit === "week") recurrence = { freq: "weekly", interval };
    else if (unit === "month") recurrence = { freq: "monthly", interval };
    else recurrence = { freq: "weekly", interval, weekday: WEEKDAYS[unit] };
    tokens.push({ kind: "recurrence", text: rm[0].trim() });
    text = text.replace(rm[0], " ");
    if (!dueAt) {
      const base = new Date(now);
      if (recurrence.freq === "weekly" && recurrence.weekday !== undefined) {
        let diff = (recurrence.weekday - base.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        base.setDate(base.getDate() + diff);
      } else if (recurrence.freq === "daily") base.setDate(base.getDate() + recurrence.interval);
      else if (recurrence.freq === "weekly") base.setDate(base.getDate() + 7 * recurrence.interval);
      else base.setMonth(base.getMonth() + recurrence.interval);
      dueAt = base;
    }
  }

  // Relative dates
  const rel = text.match(/\b(today|tomorrow|tonight|next week)\b/i);
  if (rel) {
    const word = rel[1].toLowerCase();
    const base = new Date(now);
    if (word === "tomorrow") base.setDate(base.getDate() + 1);
    if (word === "tonight") base.setHours(20, 0, 0, 0);
    if (word === "next week") base.setDate(base.getDate() + 7);
    dueAt = base;
    tokens.push({ kind: "date", text: rel[0] });
    text = text.replace(rel[0], " ");
  }
  const inDays = text.match(/\bin\s+(\d+)\s+days?\b/i);
  if (inDays) {
    const base = new Date(now);
    base.setDate(base.getDate() + Number.parseInt(inDays[1], 10));
    dueAt = base;
    tokens.push({ kind: "date", text: inDays[0] });
    text = text.replace(inDays[0], " ");
  }

  // Weekday date (bare "Monday", "next Friday")
  const wd = text.match(/\b(next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  if (wd && !recurrence) {
    const target = WEEKDAYS[wd[2].toLowerCase()];
    const base = new Date(now);
    let diff = (target - base.getDay() + 7) % 7;
    if (diff === 0 || wd[1]) diff = diff === 0 ? 7 : diff + 7;
    base.setDate(base.getDate() + diff);
    dueAt = base;
    tokens.push({ kind: "date", text: wd[0] });
    text = text.replace(wd[0], " ");
  }

  // Time: "at 9am", "9:30pm", bare "9am"
  const tm = text.match(/\bat\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i) ?? text.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i);
  if (tm) {
    const t = parseTimeToken(tm[1]);
    if (t) {
      dueAt = atTime(dueAt ?? now, t.hour, t.minute);
      tokens.push({ kind: "time", text: tm[0].trim() });
      text = text.replace(tm[0], " ");
    }
  }

  // Reminders (issue #1): "remind 30m", "remind me in 1h", "remind 1 day before".
  // Runs last so the time parser cannot swallow the offset as a clock time.
  const remindRe = /\bremind(?:\s+me)?(?:\s+in)?\s+(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)\b(?:\s+before)?/gi;
  for (const m of [...text.matchAll(remindRe)]) {
    const value = Number.parseInt(m[1], 10);
    const unit = m[2].toLowerCase();
    const minutes = unit.startsWith("d") ? value * 1440 : unit.startsWith("h") ? value * 60 : value;
    if (minutes >= 0 && minutes <= 10080 && reminderOffsetsMinutes.length < 3 && !reminderOffsetsMinutes.includes(minutes)) {
      reminderOffsetsMinutes.push(minutes);
      tokens.push({ kind: "reminder", text: m[0].trim() });
      text = text.replace(m[0], " ");
    }
  }

  const title = text.replace(/\s+/g, " ").trim();
  return {
    title: title || input.trim(),
    priority,
    dueAt: dueAt ? dueAt.toISOString() : null,
    recurrence,
    labels,
    reminderOffsetsMinutes: [...reminderOffsetsMinutes].sort((a, b) => b - a),
    tokens,
  };
}
