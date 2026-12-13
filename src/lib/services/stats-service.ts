import { connectDB } from "../db";
import { Task } from "@/models/Task";
import { KarmaEvent } from "@/models/KarmaEvent";
import { FocusSession } from "@/models/FocusSession";
import { computeStreak, dayKey } from "../domain/karma";

export async function getStats(userId: string) {
  await connectDB();
  const [open, completed, overdue, todayCount, focusAgg, days] = await Promise.all([
    Task.countDocuments({ ownerId: userId, completedAt: null, parentId: null }),
    Task.countDocuments({ ownerId: userId, completedAt: { $ne: null }, parentId: null }),
    Task.countDocuments({ ownerId: userId, completedAt: null, parentId: null, dueAt: { $lt: new Date() } }),
    Task.countDocuments({
      ownerId: userId,
      completedAt: null,
      parentId: null,
      dueAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)), $lte: new Date(new Date().setHours(23, 59, 59, 999)) },
    }),
    FocusSession.aggregate([
      { $match: { userId: { $eq: userId }, status: "completed" } },
      { $group: { _id: null, minutes: { $sum: "$actualMinutes" }, sessions: { $sum: 1 } } },
    ]),
    KarmaEvent.distinct("day", { userId }),
  ]);
  const total = open + completed;
  return {
    open,
    completed,
    overdue,
    today: todayCount,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    focusMinutes: focusAgg[0]?.minutes ?? 0,
    focusSessions: focusAgg[0]?.sessions ?? 0,
    streak: computeStreak(days),
    activeDays: days.length,
  };
}

export async function getWeeklyReview(userId: string, daysBack = 14) {
  await connectDB();
  const since = new Date();
  since.setDate(since.getDate() - (daysBack - 1));
  since.setHours(0, 0, 0, 0);

  const [events, focusAgg] = await Promise.all([
    KarmaEvent.find({ userId, createdAt: { $gte: since } }).select("day points reason").lean<{ day: string; points: number; reason: string }[]>(),
    FocusSession.aggregate([
      { $match: { userId: { $eq: userId }, status: "completed", endedAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$endedAt" } }, minutes: { $sum: "$actualMinutes" } } },
    ]),
  ]);

  const byDay = new Map<string, { day: string; completions: number; points: number; focusMinutes: number }>();
  for (let i = 0; i < daysBack; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    const key = dayKey(d);
    byDay.set(key, { day: key, completions: 0, points: 0, focusMinutes: 0 });
  }
  for (const e of events) {
    const row = byDay.get(e.day);
    if (row) {
      row.completions += 1;
      row.points += e.points;
    }
  }
  for (const f of focusAgg as { _id: string; minutes: number }[]) {
    const row = byDay.get(f._id);
    if (row) row.focusMinutes = f.minutes;
  }
  const series = [...byDay.values()];
  const totalCompletions = series.reduce((s, r) => s + r.completions, 0);
  const totalPoints = series.reduce((s, r) => s + r.points, 0);
  const totalFocus = series.reduce((s, r) => s + r.focusMinutes, 0);
  const best = series.reduce((b, r) => (r.completions > b.completions ? r : b), series[0]);
  const allDays = await KarmaEvent.distinct("day", { userId });
  return {
    series,
    totalCompletions,
    totalPoints,
    totalFocusMinutes: totalFocus,
    bestDay: best ? { day: best.day, completions: best.completions } : null,
    streak: computeStreak(allDays),
  };
}

export async function getActivity(userId: string, limit = 30) {
  await connectDB();
  const events = await KarmaEvent.find({ userId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(Math.min(Math.max(limit, 1), 100))
    .lean<{ _id: unknown; taskId: unknown; points: number; reason: string; createdAt: Date }[]>();
  const taskIds = events.map((e) => e.taskId).filter(Boolean) as string[];
  const tasks = taskIds.length
    ? await Task.find({ _id: { $in: taskIds } }).select("title").lean<{ _id: unknown; title: string }[]>()
    : [];
  const titleMap = new Map(tasks.map((t) => [String(t._id), t.title]));
  return events.map((e) => ({
    id: String(e._id),
    type: e.reason === "focus" ? "focus" : "complete",
    points: e.points,
    taskTitle: e.taskId ? (titleMap.get(String(e.taskId)) ?? "Task") : "Focus session",
    occurredAt: new Date(e.createdAt).toISOString(),
  }));
}
