/**
 * Simulated in-app task reminders (issue #1).
 *
 * Pure domain logic only: a task stores up to 3 reminder offsets (minutes
 * before its due time). There is no push/email delivery and no background
 * worker — due reminders are materialized as Notification records whenever
 * the app is opened (bootstrap / task list), which keeps the feature fully
 * deterministic from stored `dueAt` + offset.
 */

export const MAX_REMINDERS_PER_TASK = 3;
export const MAX_REMINDER_OFFSET_MINUTES = 7 * 24 * 60; // one week before due

/** Preset offsets offered in the UI (minutes before due). */
export const REMINDER_PRESETS: { minutes: number; label: string }[] = [
  { minutes: 0, label: "At due time" },
  { minutes: 15, label: "15m before" },
  { minutes: 30, label: "30m before" },
  { minutes: 60, label: "1h before" },
  { minutes: 1440, label: "1d before" },
];

export type SnoozeWindow = "1h" | "tomorrow9am";

/** Defensive normalization for stored data: unique, in-range, largest first, capped. */
export function normalizeReminderOffsets(input: readonly number[] | null | undefined): number[] {
  if (!input?.length) return [];
  const valid = input.filter(
    (n) => Number.isFinite(n) && n >= 0 && n <= MAX_REMINDER_OFFSET_MINUTES,
  );
  return [...new Set(valid.map((n) => Math.round(n)))].sort((a, b) => b - a).slice(0, MAX_REMINDERS_PER_TASK);
}

export function formatReminderOffset(minutes: number): string {
  if (minutes === 0) return "at due time";
  if (minutes < 60) return `${minutes}m before`;
  if (minutes < 1440) {
    const h = minutes / 60;
    return `${Number.isInteger(h) ? h : h.toFixed(1)}h before`;
  }
  const d = minutes / 1440;
  return `${Number.isInteger(d) ? d : d.toFixed(1)}d before`;
}

export interface DueReminder {
  offsetMinutes: number;
  remindAt: Date;
}

interface RemindableTask {
  dueAt: Date | string | null;
  reminderOffsetsMinutes?: readonly number[] | null;
  completedAt?: Date | string | null;
}

/**
 * Offsets whose remind time has passed for an open, dated task.
 * Completed tasks and tasks without a due date never produce reminders.
 */
export function dueReminders(task: RemindableTask, now: Date): DueReminder[] {
  if (task.completedAt || !task.dueAt) return [];
  const due = new Date(task.dueAt);
  if (Number.isNaN(due.getTime())) return [];
  const out: DueReminder[] = [];
  for (const offsetMinutes of normalizeReminderOffsets(task.reminderOffsetsMinutes)) {
    const remindAt = new Date(due.getTime() - offsetMinutes * 60000);
    if (remindAt.getTime() <= now.getTime()) out.push({ offsetMinutes, remindAt });
  }
  return out;
}

/** Next future remind time for a task, or null when nothing is pending. */
export function nextReminderAt(task: RemindableTask, now: Date): Date | null {
  if (task.completedAt || !task.dueAt) return null;
  const due = new Date(task.dueAt);
  if (Number.isNaN(due.getTime())) return null;
  let best: Date | null = null;
  for (const offsetMinutes of normalizeReminderOffsets(task.reminderOffsetsMinutes)) {
    const remindAt = new Date(due.getTime() - offsetMinutes * 60000);
    if (remindAt.getTime() > now.getTime() && (!best || remindAt.getTime() < best.getTime())) best = remindAt;
  }
  return best;
}

/**
 * Idempotency key for a (task, offset, due instant) triple. Rescheduling a
 * task changes the due instant, so stale reminders never collide with new
 * ones; refetching with the same due instant can never duplicate.
 */
export function notificationKey(taskId: string, offsetMinutes: number, dueAt: Date | string): string {
  return `${taskId}:${offsetMinutes}:${new Date(dueAt).toISOString()}`;
}

/** Snooze targets: +1 hour from now, or tomorrow at 9am local time. */
export function snoozeUntil(window: SnoozeWindow, now: Date): Date {
  if (window === "1h") return new Date(now.getTime() + 60 * 60000);
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}
