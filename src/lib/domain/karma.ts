export interface KarmaLevel {
  name: string;
  minPoints: number;
}

export const KARMA_LEVELS: KarmaLevel[] = [
  { name: "Novice", minPoints: 0 },
  { name: "Getting Warm", minPoints: 100 },
  { name: "On Fire", minPoints: 300 },
  { name: "Unstoppable", minPoints: 600 },
  { name: "Productivity Pro", minPoints: 1000 },
  { name: "Zen Master", minPoints: 1500 },
];

export function karmaLevelFor(points: number): { level: KarmaLevel; next: KarmaLevel | null; progress: number } {
  let current = KARMA_LEVELS[0];
  for (const l of KARMA_LEVELS) if (points >= l.minPoints) current = l;
  const idx = KARMA_LEVELS.indexOf(current);
  const next = idx + 1 < KARMA_LEVELS.length ? KARMA_LEVELS[idx + 1] : null;
  const progress = next ? Math.min(1, (points - current.minPoints) / (next.minPoints - current.minPoints)) : 1;
  return { level: current, next, progress };
}

/** Points awarded for completing a task. Priority and subtask completion scale the reward. */
export function pointsForCompletion(priority: number, isSubtask: boolean): number {
  const base = priority === 1 ? 10 : priority === 2 ? 7 : priority === 3 ? 5 : 3;
  return isSubtask ? Math.max(1, Math.round(base / 2)) : base;
}

export function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Current consecutive-day streak ending today or yesterday (grace day). */
export function computeStreak(days: Iterable<string>, today = new Date()): number {
  const set = new Set(days);
  const cursor = new Date(today);
  if (!set.has(dayKey(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (set.has(dayKey(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
