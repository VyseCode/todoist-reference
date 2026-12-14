import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseQuickAdd } from "../src/lib/domain/nlparse";
import { advanceDate, describeRecurrence } from "../src/lib/domain/recurrence";
import { computeStreak, karmaLevelFor, pointsForCompletion } from "../src/lib/domain/karma";
import { escapeRegex, sanitizeQuery } from "../src/lib/search";
import { clampLimit, clampPage, decodeCursor, encodeCursor } from "../src/lib/pagination";
import {
  createTaskSchema,
  loginSchema,
  registerSchema,
  reminderOffsetsSchema,
  snoozeNotificationSchema,
  updateMeSchema,
  updateProjectSchema,
  updateTaskSchema,
} from "../src/lib/domain/schemas";
import {
  dueReminders,
  formatReminderOffset,
  nextReminderAt,
  normalizeReminderOffsets,
  notificationKey,
  snoozeUntil,
} from "../src/lib/domain/reminders";

const NOW = new Date("2026-12-14T10:00:00"); // Monday

describe("nlparse", () => {
  it("parses priority, label, date and time", () => {
    const r = parseQuickAdd("Call Sam tomorrow at 9am p1 @work", NOW);
    assert.equal(r.title, "Call Sam");
    assert.equal(r.priority, 1);
    assert.deepEqual(r.labels, ["work"]);
    assert.ok(r.dueAt);
    const d = new Date(r.dueAt!);
    assert.equal(d.getDate(), 15);
    assert.equal(d.getHours(), 9);
  });

  it("parses weekly recurrence with weekday", () => {
    const r = parseQuickAdd("Water plants every Monday", NOW);
    assert.equal(r.recurrence?.freq, "weekly");
    assert.equal(r.recurrence?.weekday, 1);
    assert.ok(r.dueAt);
    assert.equal(new Date(r.dueAt!).getDay(), 1);
  });

  it("parses daily recurrence and 'in 3 days'", () => {
    const a = parseQuickAdd("Stretch every day", NOW);
    assert.equal(a.recurrence?.freq, "daily");
    const b = parseQuickAdd("Pay rent in 3 days", NOW);
    assert.equal(new Date(b.dueAt!).getDate(), 17);
    assert.equal(b.title, "Pay rent");
  });

  it("keeps plain text as title with defaults", () => {
    const r = parseQuickAdd("Buy milk", NOW);
    assert.equal(r.title, "Buy milk");
    assert.equal(r.priority, 4);
    assert.equal(r.dueAt, null);
    assert.equal(r.recurrence, null);
  });

  it("parses 24h time", () => {
    const r = parseQuickAdd("Standup at 17:30 today", NOW);
    assert.ok(r.dueAt);
    assert.equal(new Date(r.dueAt!).getHours(), 17);
    assert.equal(new Date(r.dueAt!).getMinutes(), 30);
  });

  it("parses reminder offsets (issue #1)", () => {
    const r = parseQuickAdd("Call Sam tomorrow at 9am remind 30m", NOW);
    assert.deepEqual(r.reminderOffsetsMinutes, [30]);
    assert.equal(r.title, "Call Sam");
    assert.equal(new Date(r.dueAt!).getHours(), 9);
    const multi = parseQuickAdd("Pay rent tomorrow remind 1h remind 1d", NOW);
    assert.deepEqual(multi.reminderOffsetsMinutes, [1440, 60]);
    const none = parseQuickAdd("Buy milk", NOW);
    assert.deepEqual(none.reminderOffsetsMinutes, []);
  });
});

describe("recurrence", () => {
  it("advances daily/weekly/monthly", () => {
    assert.equal(advanceDate(new Date("2026-01-01T09:00:00"), { freq: "daily", interval: 1 }).getDate(), 2);
    assert.equal(advanceDate(new Date("2026-01-01T09:00:00"), { freq: "weekly", interval: 1 }).getDate(), 8);
    assert.equal(advanceDate(new Date("2026-01-15T09:00:00"), { freq: "monthly", interval: 1 }).getMonth(), 1);
  });

  it("clamps Jan 31 monthly to Feb 28", () => {
    const d = advanceDate(new Date("2026-01-31T09:00:00"), { freq: "monthly", interval: 1 });
    assert.equal(d.getMonth(), 1);
    assert.equal(d.getDate(), 28);
  });

  it("describes rules", () => {
    assert.equal(describeRecurrence({ freq: "weekly", interval: 1, weekday: 1 }), "Every week on Monday");
    assert.equal(describeRecurrence({ freq: "daily", interval: 3 }), "Every 3 days");
    assert.equal(describeRecurrence(null), "");
  });
});

describe("karma", () => {
  it("levels at boundaries", () => {
    assert.equal(karmaLevelFor(0).level.name, "Novice");
    assert.equal(karmaLevelFor(99).level.name, "Novice");
    assert.equal(karmaLevelFor(100).level.name, "Getting Warm");
    assert.equal(karmaLevelFor(1500).level.name, "Zen Master");
    assert.equal(karmaLevelFor(1500).next, null);
    assert.equal(karmaLevelFor(1500).progress, 1);
  });

  it("points scale with priority, subtasks halved", () => {
    assert.equal(pointsForCompletion(1, false), 10);
    assert.equal(pointsForCompletion(4, false), 3);
    assert.equal(pointsForCompletion(1, true), 5);
    assert.equal(pointsForCompletion(4, true), 2);
  });

  it("streak counts consecutive days with grace day", () => {
    const today = new Date("2026-12-14T12:00:00Z");
    assert.equal(computeStreak(["2026-12-14", "2026-12-13", "2026-12-12"], today), 3);
    assert.equal(computeStreak(["2026-12-13", "2026-12-12"], today), 2);
    assert.equal(computeStreak(["2026-12-10"], today), 0);
    assert.equal(computeStreak([], today), 0);
  });
});

describe("search + pagination safety", () => {
  it("escapes regex metacharacters", () => {
    assert.equal(escapeRegex(".*"), "\\.\\*");
    assert.equal(escapeRegex("a+b?"), "a\\+b\\?");
    assert.equal(sanitizeQuery("  hi  "), "hi");
    assert.equal(sanitizeQuery("x".repeat(200)).length, 100);
  });

  it("clamps limit and page", () => {
    assert.equal(clampLimit("9999", 20, 100), 100);
    assert.equal(clampLimit("0", 20, 100), 1);
    assert.equal(clampLimit(null, 20, 100), 20);
    assert.equal(clampPage("999999"), 10000);
    assert.equal(clampPage("-5"), 1);
  });

  it("cursor round-trips and rejects tampering", () => {
    const c = encodeCursor(new Date("2026-12-14T10:00:00Z"), "abc123");
    const decoded = decodeCursor(c);
    assert.equal(decoded?.id, "abc123");
    assert.equal(decoded?.createdAt.toISOString(), "2026-12-14T10:00:00.000Z");
    assert.equal(decodeCursor("not-a-cursor"), null);
    assert.equal(decodeCursor(null), null);
  });
});

describe("zod schemas", () => {
  it("register: valid, weak password, unknown field", () => {
    assert.ok(registerSchema.safeParse({ name: "A", email: "a@b.co", password: "password123" }).success);
    assert.equal(registerSchema.safeParse({ name: "A", email: "a@b.co", password: "short" }).success, false);
    assert.equal(registerSchema.safeParse({ name: "A", email: "a@b.co", password: "password123", admin: true }).success, false);
  });

  it("login normalizes email", () => {
    const r = loginSchema.parse({ email: "  USER@Example.COM ", password: "x" });
    assert.equal(r.email, "user@example.com");
  });

  it("PATCH schemas reject empty and locked fields", () => {
    assert.equal(updateTaskSchema.safeParse({}).success, false);
    assert.equal(updateTaskSchema.safeParse({ ownerId: "x" }).success, false);
    assert.equal(updateTaskSchema.safeParse({ title: "New" }).success, true);
    assert.equal(updateProjectSchema.safeParse({}).success, false);
    assert.equal(updateMeSchema.safeParse({ theme: "dark" }).success, true);
    assert.equal(updateMeSchema.safeParse({ karmaPoints: 9999 }).success, false);
  });

  it("createTask defaults priority 4 and rejects bad priority", () => {
    const r = createTaskSchema.parse({ title: "Task" });
    assert.equal(r.priority, 4);
    assert.equal(createTaskSchema.safeParse({ title: "Task", priority: 9 }).success, false);
    assert.equal(createTaskSchema.safeParse({ title: "  " }).success, false);
  });

  it("reminder offsets: 0-3 unique values in range (issue #1)", () => {
    assert.ok(reminderOffsetsSchema.safeParse([0, 30, 1440]).success);
    assert.ok(reminderOffsetsSchema.safeParse([]).success);
    assert.equal(reminderOffsetsSchema.safeParse([-1]).success, false);
    assert.equal(reminderOffsetsSchema.safeParse([0, 15, 30, 60]).success, false);
    assert.equal(reminderOffsetsSchema.safeParse([30, 30]).success, false);
    assert.equal(reminderOffsetsSchema.safeParse([10081]).success, false);
    assert.equal(reminderOffsetsSchema.safeParse([1.5]).success, false);
    assert.ok(createTaskSchema.safeParse({ title: "T", reminderOffsetsMinutes: [30] }).success);
    assert.equal(createTaskSchema.safeParse({ title: "T", reminderOffsetsMinutes: [-5] }).success, false);
    assert.ok(updateTaskSchema.safeParse({ reminderOffsetsMinutes: [] }).success);
    assert.ok(snoozeNotificationSchema.safeParse({ window: "1h" }).success);
    assert.equal(snoozeNotificationSchema.safeParse({ window: "next-week" }).success, false);
  });
});

describe("reminders domain (issue #1)", () => {
  const DUE = new Date("2026-12-14T12:00:00");
  const task = (over: Partial<{ dueAt: Date | null; reminderOffsetsMinutes: number[]; completedAt: Date | null }> = {}) => ({
    dueAt: DUE,
    reminderOffsetsMinutes: [1440, 30, 0],
    completedAt: null,
    ...over,
  });

  it("computes due reminders only after remind time passes", () => {
    const before = dueReminders(task(), new Date("2026-12-13T13:00:00")); // 23h before due, past the 1d remind time
    assert.deepEqual(before.map((d) => d.offsetMinutes), [1440]);
    const near = dueReminders(task(), new Date("2026-12-14T11:45:00")); // 15m before due
    assert.deepEqual(near.map((d) => d.offsetMinutes), [1440, 30]);
    const atDue = dueReminders(task(), DUE);
    assert.deepEqual(atDue.map((d) => d.offsetMinutes), [1440, 30, 0]);
    assert.equal(atDue[1].remindAt.getTime(), DUE.getTime() - 30 * 60000);
  });

  it("completed or undated tasks never remind", () => {
    const now = new Date("2026-12-20T00:00:00");
    assert.deepEqual(dueReminders(task({ completedAt: new Date() }), now), []);
    assert.deepEqual(dueReminders(task({ dueAt: null }), now), []);
    assert.deepEqual(dueReminders(task({ reminderOffsetsMinutes: [] }), now), []);
  });

  it("normalizes stored offsets defensively", () => {
    assert.deepEqual(normalizeReminderOffsets([30, 30, -5, 999999, 60.4]), [60, 30]);
    assert.deepEqual(normalizeReminderOffsets(null), []);
    assert.deepEqual(normalizeReminderOffsets([0, 15, 30, 60]), [60, 30, 15]);
  });

  it("nextReminderAt finds the next future remind time", () => {
    assert.equal(nextReminderAt(task(), new Date("2026-12-13T11:00:00"))?.getTime(), new Date("2026-12-13T12:00:00").getTime());
    assert.equal(nextReminderAt(task(), new Date("2026-12-13T13:00:00"))?.getTime(), new Date("2026-12-14T11:30:00").getTime());
    assert.equal(nextReminderAt(task(), new Date("2026-12-15T00:00:00")), null);
    assert.equal(nextReminderAt(task({ completedAt: new Date() }), new Date("2026-12-13T00:00:00")), null);
  });

  it("dedupe key is stable per due instant and changes on reschedule", () => {
    const a = notificationKey("task1", 30, DUE);
    assert.equal(a, notificationKey("task1", 30, new Date(DUE)));
    assert.notEqual(a, notificationKey("task1", 30, new Date(DUE.getTime() + 86400000)));
    assert.notEqual(a, notificationKey("task1", 60, DUE));
  });

  it("snooze windows: +1h and tomorrow 9am", () => {
    const now = new Date("2026-12-14T15:30:00");
    assert.equal(snoozeUntil("1h", now).getTime(), now.getTime() + 3600000);
    const t = snoozeUntil("tomorrow9am", now);
    assert.equal(t.getDate(), 15);
    assert.equal(t.getHours(), 9);
    assert.equal(t.getMinutes(), 0);
  });

  it("formats offsets for display", () => {
    assert.equal(formatReminderOffset(0), "at due time");
    assert.equal(formatReminderOffset(30), "30m before");
    assert.equal(formatReminderOffset(60), "1h before");
    assert.equal(formatReminderOffset(1440), "1d before");
  });
});
