import mongoose from "mongoose";
import { connectDB } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";
import { User } from "../src/models/User";
import { Project } from "../src/models/Project";
import { Section } from "../src/models/Section";
import { Label } from "../src/models/Label";
import { Task } from "../src/models/Task";
import { Comment } from "../src/models/Comment";
import { KarmaEvent } from "../src/models/KarmaEvent";
import { FocusSession } from "../src/models/FocusSession";
import { dayKey, pointsForCompletion } from "../src/lib/domain/karma";

const DEMO_PASSWORD = "Demo1234!";

function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);

function daysFromNow(n: number, hour = 9, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, minute, 0, 0);
  return d;
}

type AnyModel = {
  findOne: (filter: Record<string, unknown>) => { select: (s: string) => { lean: <T>() => Promise<T | null> } };
  create: (doc: Record<string, unknown>) => Promise<{ _id: mongoose.Types.ObjectId }>;
  countDocuments: (filter?: Record<string, unknown>) => Promise<number>;
};

async function upsert(
  Model: AnyModel,
  seedKey: string,
  doc: Record<string, unknown>,
): Promise<mongoose.Types.ObjectId> {
  const existing = await Model.findOne({ seedKey }).select("_id").lean<{ _id: mongoose.Types.ObjectId }>();
  if (existing) return existing._id;
  const created = await Model.create({ ...doc, seedKey });
  return created._id;
}

async function main() {
  const uri = process.env.MONGODB_URI ?? "";
  const dbName = uri.split("/").pop()?.split("?")[0] ?? "";
  if (!dbName.endsWith("_ref") || process.env.NODE_ENV === "production") {
    throw new Error(`Refusing to seed unexpected database: ${dbName}`);
  }
  await connectDB();
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // Users
  const demoId = await upsert(User, "user:demo", {
    name: "Alex Rivera", email: "demo@donezo.example.test", passwordHash, color: "#e44332", theme: "light", karmaPoints: 0,
  });
  const samId = await upsert(User, "user:sam", {
    name: "Sam Chen", email: "sam@donezo.example.test", passwordHash, color: "#246fe0", theme: "light", karmaPoints: 0,
  });
  const priyaId = await upsert(User, "user:priya", {
    name: "Priya Nair", email: "priya@donezo.example.test", passwordHash, color: "#299438", theme: "dark", karmaPoints: 0,
  });

  // Projects (3 + shared)
  const personalId = await upsert(Project, "project:personal", {
    name: "Personal", color: "#692ce0", ownerId: demoId, memberIds: [],
  });
  const workId = await upsert(Project, "project:work", {
    name: "Work — Product Launch", color: "#246fe0", ownerId: demoId, memberIds: [samId, priyaId],
  });
  const homeId = await upsert(Project, "project:home", {
    name: "Home & Errands", color: "#eb8909", ownerId: demoId, memberIds: [],
  });

  // Sections
  const secTodo = await upsert(Section, "section:work-todo", { projectId: workId, name: "To do", order: 0 });
  const secProgress = await upsert(Section, "section:work-progress", { projectId: workId, name: "In progress", order: 1 });
  const secReview = await upsert(Section, "section:work-review", { projectId: workId, name: "In review", order: 2 });
  const secChores = await upsert(Section, "section:home-chores", { projectId: homeId, name: "Chores", order: 0 });
  const secShopping = await upsert(Section, "section:home-shopping", { projectId: homeId, name: "Shopping", order: 1 });
  await upsert(Section, "section:personal-life", { projectId: personalId, name: "Life admin", order: 0 });

  // Labels
  const labelDefs: [string, string, string][] = [
    ["work", "#246fe0", "label:work"],
    ["errands", "#eb8909", "label:errands"],
    ["health", "#299438", "label:health"],
    ["finance", "#692ce0", "label:finance"],
    ["home", "#d1453b", "label:home"],
    ["learning", "#1e9e8a", "label:learning"],
  ];
  const labelIds = new Map<string, mongoose.Types.ObjectId>();
  for (const [name, color, key] of labelDefs) {
    labelIds.set(name, await upsert(Label, key, { ownerId: demoId, name, color }));
  }
  const L = (...names: string[]) => names.map((n) => labelIds.get(n)!).filter(Boolean);

  interface TaskSeed {
    key: string;
    title: string;
    description?: string;
    projectId?: mongoose.Types.ObjectId | null;
    sectionId?: mongoose.Types.ObjectId | null;
    priority?: number;
    dueAt?: Date | null;
    recurrence?: { freq: string; interval: number; weekday?: number } | null;
    blockedByKeys?: string[];
    labels?: string[];
    assigneeId?: mongoose.Types.ObjectId | null;
    completedDaysAgo?: number;
    parentKey?: string;
  }

  const tasks: TaskSeed[] = [
    // Overdue (3)
    { key: "t-overdue-1", title: "Submit expense report for March", projectId: workId, sectionId: secTodo, priority: 1, dueAt: daysFromNow(-2, 17), labels: ["work", "finance"] },
    { key: "t-overdue-2", title: "Book dentist appointment", projectId: personalId, priority: 2, dueAt: daysFromNow(-1, 10), labels: ["health"] },
    { key: "t-overdue-3", title: "Renew gym membership", projectId: personalId, priority: 3, dueAt: daysFromNow(-3), labels: ["health", "finance"] },
    // Today (6)
    { key: "t-today-1", title: "Review launch announcement draft", projectId: workId, sectionId: secProgress, priority: 1, dueAt: daysFromNow(0, 11), labels: ["work"], assigneeId: samId },
    { key: "t-today-2", title: "Call landlord about leaking tap", projectId: homeId, sectionId: secChores, priority: 2, dueAt: daysFromNow(0, 15), labels: ["home"] },
    { key: "t-today-3", title: "Water the plants", projectId: homeId, sectionId: secChores, priority: 4, dueAt: daysFromNow(0, 8), recurrence: { freq: "weekly", interval: 1, weekday: 6 }, labels: ["home"] },
    { key: "t-today-4", title: "Prepare slides for design review", projectId: workId, sectionId: secProgress, priority: 2, dueAt: daysFromNow(0, 16, 30), labels: ["work"] },
    { key: "t-today-5", title: "Buy oat milk and coffee beans", projectId: homeId, sectionId: secShopping, priority: 3, dueAt: daysFromNow(0, 18), labels: ["errands", "home"] },
    { key: "t-today-6", title: "Inbox zero: reply to Sam's thread", projectId: workId, sectionId: secTodo, priority: 3, dueAt: daysFromNow(0, 9, 30), labels: ["work"] },
    // Upcoming (10)
    { key: "t-up-1", title: "Team retro — bring metrics", projectId: workId, sectionId: secReview, priority: 2, dueAt: daysFromNow(1, 14), labels: ["work"] },
    { key: "t-up-2", title: "Morning run 5k", projectId: personalId, priority: 3, dueAt: daysFromNow(1, 7), recurrence: { freq: "daily", interval: 1 }, labels: ["health"] },
    { key: "t-up-3", title: "Pay electricity bill", projectId: personalId, priority: 1, dueAt: daysFromNow(2, 12), labels: ["finance", "home"] },
    { key: "t-up-4", title: "Finish onboarding doc for new hire", projectId: workId, sectionId: secTodo, priority: 2, dueAt: daysFromNow(3, 17), labels: ["work"], assigneeId: priyaId },
    { key: "t-up-5", title: "Weekly meal prep", projectId: homeId, sectionId: secChores, priority: 3, dueAt: daysFromNow(4, 10), recurrence: { freq: "weekly", interval: 1 }, labels: ["home", "health"] },
    { key: "t-up-6", title: "Read chapter 4 of 'Deep Work'", projectId: personalId, priority: 4, dueAt: daysFromNow(5, 20), labels: ["learning"] },
    { key: "t-up-7", title: "Ship v1.2 release notes", projectId: workId, sectionId: secReview, priority: 1, dueAt: daysFromNow(6, 15), blockedByKeys: ["t-parent-launch"], labels: ["work"] },
    { key: "t-up-8", title: "Call mom for Sunday lunch plans", projectId: personalId, priority: 3, dueAt: daysFromNow(2, 19), labels: ["home"] },
    { key: "t-up-9", title: "Back up laptop photos", projectId: personalId, priority: 4, dueAt: daysFromNow(7, 11), labels: ["home"] },
    { key: "t-up-10", title: "Quarterly budget review with Priya", projectId: workId, sectionId: secTodo, priority: 2, dueAt: daysFromNow(8, 13), labels: ["work", "finance"], assigneeId: priyaId },
    // Inbox (no project) (4)
    { key: "t-inbox-1", title: "Look up train times to the coast", priority: 4, dueAt: daysFromNow(3, 12) },
    { key: "t-inbox-2", title: "Idea: weekend hiking trip with Sam", priority: 4, labels: ["health"] },
    { key: "t-inbox-3", title: "Sort the bookshelf", priority: 4, dueAt: daysFromNow(9, 10), labels: ["home"] },
    { key: "t-inbox-4", title: "Gift for Priya's housewarming", priority: 3, dueAt: daysFromNow(5, 18), labels: ["errands"] },
    // Recurring parents with subtasks
    { key: "t-parent-launch", title: "Launch checklist — v1.2", description: "Everything needed before the public launch.", projectId: workId, sectionId: secTodo, priority: 1, dueAt: daysFromNow(6, 10), blockedByKeys: ["t-sub-1", "t-sub-2"], labels: ["work"] },
    { key: "t-sub-1", title: "Freeze feature branch", projectId: workId, priority: 2, parentKey: "t-parent-launch" },
    { key: "t-sub-2", title: "Write changelog", projectId: workId, priority: 3, parentKey: "t-parent-launch" },
    { key: "t-sub-3", title: "Smoke-test staging build", projectId: workId, priority: 2, parentKey: "t-parent-launch", completedDaysAgo: 0 },
    { key: "t-parent-move", title: "Plan kitchen refresh", projectId: homeId, sectionId: secChores, priority: 3, dueAt: daysFromNow(12, 10), labels: ["home"] },
    { key: "t-sub-4", title: "Measure counter space", projectId: homeId, parentKey: "t-parent-move" },
    { key: "t-sub-5", title: "Get two quotes for cabinets", projectId: homeId, parentKey: "t-parent-move" },
    // Completed history (12) — spread over past 14 days for weekly review + streak
    { key: "t-done-1", title: "Send invoice #1042 to client", projectId: workId, priority: 2, labels: ["work", "finance"], completedDaysAgo: 0 },
    { key: "t-done-2", title: "Book flights for conference", projectId: personalId, priority: 3, labels: ["errands"], completedDaysAgo: 0 },
    { key: "t-done-3", title: "Fix bike brakes", projectId: personalId, priority: 3, labels: ["errands"], completedDaysAgo: 1 },
    { key: "t-done-4", title: "Draft blog post outline", projectId: workId, priority: 4, labels: ["work", "learning"], completedDaysAgo: 1 },
    { key: "t-done-5", title: "Grocery run — weekly staples", projectId: homeId, priority: 3, labels: ["errands"], completedDaysAgo: 2 },
    { key: "t-done-6", title: "Review Priya's API proposal", projectId: workId, priority: 2, labels: ["work"], completedDaysAgo: 2 },
    { key: "t-done-7", title: "30-minute strength workout", projectId: personalId, priority: 3, labels: ["health"], completedDaysAgo: 3 },
    { key: "t-done-8", title: "Update resume with launch work", projectId: personalId, priority: 4, labels: ["work"], completedDaysAgo: 4 },
    { key: "t-done-9", title: "Clean out fridge", projectId: homeId, priority: 4, labels: ["home"], completedDaysAgo: 5 },
    { key: "t-done-10", title: "Submit Q1 timesheets", projectId: workId, priority: 1, labels: ["work", "finance"], completedDaysAgo: 6 },
    { key: "t-done-11", title: "Donate old clothes", projectId: homeId, priority: 4, labels: ["home"], completedDaysAgo: 8 },
    { key: "t-done-12", title: "Finish TypeScript course module 3", projectId: personalId, priority: 3, labels: ["learning"], completedDaysAgo: 10 },
  ];

  const taskIdByKey = new Map<string, mongoose.Types.ObjectId>();
  let order = 0;
  for (const t of tasks) {
    const parentId = t.parentKey ? (taskIdByKey.get(t.parentKey) ?? null) : null;
    const completedAt = t.completedDaysAgo !== undefined ? daysFromNow(-t.completedDaysAgo, 12 + Math.floor(rand() * 6)) : null;
    const id = await upsert(Task, t.key, {
      title: t.title,
      description: t.description ?? "",
      ownerId: demoId,
      projectId: t.projectId ?? null,
      sectionId: t.sectionId ?? null,
      parentId,
      priority: t.priority ?? 4,
      dueAt: t.dueAt ?? (completedAt ? new Date(completedAt.getTime() - 86400000) : null),
      blockedByIds: (t.blockedByKeys ?? []).map((k) => taskIdByKey.get(k)).filter(Boolean),
      recurrence: t.recurrence ?? null,
      labelIds: L(...(t.labels ?? [])),
      assigneeId: t.assigneeId ?? null,
      completedAt,
      order: order++,
    });
    taskIdByKey.set(t.key, id);
  }

  // Blocked-by edges (issue #2) reference tasks seeded above; apply after the
  // loop so forward references resolve, and update in place so re-seeding an
  // existing world still converges (upsert above is create-only).
  for (const t of tasks) {
    if (!t.blockedByKeys?.length) continue;
    const taskId = taskIdByKey.get(t.key);
    const blockedByIds = t.blockedByKeys.map((k) => taskIdByKey.get(k)).filter(Boolean);
    if (taskId) await Task.findByIdAndUpdate(taskId, { $set: { blockedByIds } });
  }

  // Comments on a few tasks
  const commentDefs: [string, string, mongoose.Types.ObjectId, string][] = [
    ["c-1", "t-today-1", samId, "Draft is in the shared doc — left comments on the pricing section."],
    ["c-2", "t-today-1", demoId, "Thanks, will fold those in before the 11am review."],
    ["c-3", "t-parent-launch", priyaId, "Staging is green. I can own the changelog if helpful."],
    ["c-4", "t-up-4", demoId, "Outline is ready; needs the new-hire laptop checklist from IT."],
    ["c-5", "t-overdue-1", demoId, "Receipts are in Drive under Finance/March."],
  ];
  for (const [key, taskKey, authorId, body] of commentDefs) {
    const taskId = taskIdByKey.get(taskKey);
    if (taskId) await upsert(Comment, key, { taskId, authorId, body });
  }

  // Karma history: one event per completed task + focus sessions (past 14 days)
  let karmaTotal = 0;
  for (const t of tasks) {
    if (t.completedDaysAgo === undefined) continue;
    const taskId = taskIdByKey.get(t.key)!;
    const points = pointsForCompletion(t.priority ?? 4, Boolean(t.parentKey));
    const when = daysFromNow(-t.completedDaysAgo, 12);
    await upsert(KarmaEvent, `karma:${t.key}`, {
      userId: demoId, taskId, points, reason: t.parentKey ? "subtask" : "complete", day: dayKey(when),
    });
    karmaTotal += points;
  }

  const focusDefs: [string, number, number][] = [
    ["focus-1", 0, 25],
    ["focus-2", 1, 25],
    ["focus-3", 2, 50],
    ["focus-4", 4, 25],
    ["focus-5", 6, 25],
  ];
  for (const [key, daysAgo, minutes] of focusDefs) {
    const started = daysFromNow(-daysAgo, 9);
    const ended = new Date(started.getTime() + minutes * 60000);
    await upsert(FocusSession, key, {
      userId: demoId, taskId: taskIdByKey.get("t-today-4") ?? null,
      plannedMinutes: minutes, actualMinutes: minutes, status: "completed",
      startedAt: started, endedAt: ended,
    });
    const points = Math.max(1, Math.round(minutes / 5));
    await upsert(KarmaEvent, `karma:${key}`, {
      userId: demoId, taskId: taskIdByKey.get("t-today-4") ?? null, points, reason: "focus", day: dayKey(ended),
    });
    karmaTotal += points;
  }

  // Extra historical karma events so the streak/level look lived-in (days 0..6 + scattered)
  const extraDays = [0, 0, 1, 1, 2, 3, 3, 4, 5, 6, 7, 9, 11, 13];
  for (let i = 0; i < extraDays.length; i++) {
    const when = daysFromNow(-extraDays[i], 8 + (i % 8));
    await upsert(KarmaEvent, `karma:extra-${i}`, {
      userId: demoId, taskId: null, points: 3 + (i % 4), reason: "complete", day: dayKey(when),
    });
    karmaTotal += 3 + (i % 4);
  }

  await User.findByIdAndUpdate(demoId, { $set: { karmaPoints: karmaTotal } });

  const counts: Record<string, number> = {};
  for (const [name, Model] of Object.entries({ users: User, projects: Project, sections: Section, labels: Label, tasks: Task, comments: Comment, karmaEvents: KarmaEvent, focusSessions: FocusSession })) {
    counts[name] = await (Model as unknown as AnyModel).countDocuments({});
  }
  console.log("Seed complete (idempotent):");
  for (const [name, n] of Object.entries(counts)) console.log(`  ${name}: ${n}`);
  console.log(`Demo login: demo@donezo.example.test / ${DEMO_PASSWORD}`);
  console.log(`Collaborators: sam@donezo.example.test, priya@donezo.example.test / ${DEMO_PASSWORD}`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
