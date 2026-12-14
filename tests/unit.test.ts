import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseQuickAdd } from "../src/lib/domain/nlparse";
import { advanceDate, describeRecurrence } from "../src/lib/domain/recurrence";
import { computeStreak, karmaLevelFor, pointsForCompletion } from "../src/lib/domain/karma";
import { escapeRegex, sanitizeQuery } from "../src/lib/search";
import { clampLimit, clampPage, decodeCursor, encodeCursor } from "../src/lib/pagination";
import {
  blockedByIdsSchema,
  completeTaskSchema,
  createTaskSchema,
  loginSchema,
  registerSchema,
  updateMeSchema,
  updateProjectSchema,
  updateTaskSchema,
} from "../src/lib/domain/schemas";
import {
  dedupeIds,
  incompleteBlockers,
  isBlocked,
  reaches,
  wouldCreateCycle,
} from "../src/lib/domain/dependencies";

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

  it("blockedByIds: unique ObjectIds, max 20 (issue #2)", () => {
    const a = "64b64c2f4f1a2b3c4d5e6f70";
    const b = "64b64c2f4f1a2b3c4d5e6f71";
    assert.ok(blockedByIdsSchema.safeParse([a, b]).success);
    assert.ok(blockedByIdsSchema.safeParse([]).success);
    assert.equal(blockedByIdsSchema.safeParse([a, a]).success, false);
    assert.equal(blockedByIdsSchema.safeParse(["nope"]).success, false);
    assert.equal(blockedByIdsSchema.safeParse(Array.from({ length: 21 }, (_, i) => String(i).padStart(24, "0"))).success, false);
    assert.ok(createTaskSchema.safeParse({ title: "T", blockedByIds: [a] }).success);
    assert.ok(updateTaskSchema.safeParse({ blockedByIds: [] }).success);
    assert.deepEqual(completeTaskSchema.parse({}), {});
    assert.deepEqual(completeTaskSchema.parse({ force: true }), { force: true });
    assert.equal(completeTaskSchema.safeParse({ force: "yes" }).success, false);
  });
});

describe("dependencies domain (issue #2)", () => {
  it("dedupes ids preserving order", () => {
    assert.deepEqual(dedupeIds(["a", "b", "a", "c", "b"]), ["a", "b", "c"]);
  });

  it("incompleteBlockers / isBlocked reflect completion state", () => {
    const blockers = [
      { id: "1", title: "One", completed: true },
      { id: "2", title: "Two", completed: false },
    ];
    assert.deepEqual(incompleteBlockers(blockers).map((b) => b.id), ["2"]);
    assert.equal(isBlocked(blockers), true);
    assert.equal(isBlocked([{ id: "1", title: "One", completed: true }]), false);
    assert.equal(isBlocked([]), false);
  });

  it("reaches follows blockedBy edges transitively", () => {
    const edges = new Map<string, string[]>([
      ["a", ["b"]],
      ["b", ["c"]],
      ["c", []],
    ]);
    assert.equal(reaches(edges, "a", "c"), true);
    assert.equal(reaches(edges, "a", "a"), true);
    assert.equal(reaches(edges, "c", "a"), false);
    assert.equal(reaches(edges, "missing", "a"), false);
  });

  it("wouldCreateCycle rejects self and indirect cycles, allows DAGs", () => {
    // a blocked by b; b blocked by c
    const edges = new Map<string, string[]>([
      ["a", ["b"]],
      ["b", ["c"]],
      ["c", []],
    ]);
    assert.equal(wouldCreateCycle(edges, "a", ["a"]), true); // self
    assert.equal(wouldCreateCycle(edges, "c", ["a"]), true); // c -> a -> b -> c
    assert.equal(wouldCreateCycle(edges, "c", ["b"]), true); // c -> b -> c
    assert.equal(wouldCreateCycle(edges, "a", ["c"]), false); // a -> c is fine (already transitive)
    assert.equal(wouldCreateCycle(edges, "d", ["a"]), false); // new task blocked by a
    assert.equal(wouldCreateCycle(edges, "a", []), false);
  });
});
