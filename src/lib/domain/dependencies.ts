/**
 * Task dependencies ("blocked by") — pure domain logic (issue #2).
 *
 * A task may list other tasks (same owner) that must complete first.
 * Dependencies are owner-scoped only: no cross-user edges, no Gantt view.
 * The graph must stay acyclic; `wouldCreateCycle` guards every write.
 */

export interface BlockerRef {
  id: string;
  title: string;
  completed: boolean;
}

export function dedupeIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** Blockers that are not yet completed (missing/deleted blockers are ignored). */
export function incompleteBlockers(blockers: readonly BlockerRef[]): BlockerRef[] {
  return blockers.filter((b) => !b.completed);
}

export function isBlocked(blockers: readonly BlockerRef[]): boolean {
  return incompleteBlockers(blockers).length > 0;
}

/**
 * True when `target` is reachable from `from` by following blockedBy edges
 * (`edges`: taskId -> its blockedByIds). Used for cycle detection.
 */
export function reaches(edges: ReadonlyMap<string, readonly string[]>, from: string, target: string): boolean {
  const seen = new Set<string>();
  const stack: string[] = [from];
  while (stack.length) {
    const cur = stack.pop() as string;
    if (cur === target) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const next of edges.get(cur) ?? []) stack.push(next);
  }
  return false;
}

/**
 * Adding `proposedBlockers` to `taskId` creates a cycle iff any proposed
 * blocker is the task itself or can already reach the task through its own
 * blockedBy chain (task -> ... -> blocker -> task).
 */
export function wouldCreateCycle(
  edges: ReadonlyMap<string, readonly string[]>,
  taskId: string,
  proposedBlockers: readonly string[],
): boolean {
  return proposedBlockers.some((b) => b === taskId || reaches(edges, b, taskId));
}
