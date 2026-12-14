import { Types } from "mongoose";
import { connectDB } from "../db";
import { Task } from "@/models/Task";
import { Comment } from "@/models/Comment";
import { Label } from "@/models/Label";
import { Project } from "@/models/Project";
import { Section } from "@/models/Section";
import { User } from "@/models/User";
import { KarmaEvent } from "@/models/KarmaEvent";
import { badRequest, conflict, notFound } from "../errors";
import { publish } from "../events";
import { escapeRegex, sanitizeQuery } from "../search";
import { clampLimit, decodeCursor, encodeCursor } from "../pagination";
import { advanceDate, type Recurrence } from "../domain/recurrence";
import { dedupeIds, incompleteBlockers, wouldCreateCycle, type BlockerRef } from "../domain/dependencies";
import { dayKey, pointsForCompletion } from "../domain/karma";
import { getVisibleProject } from "./project-service";
import { resolveLabelNames } from "./label-service";
import type { CommentDTO, LabelDTO, TaskDTO } from "../domain/types";

type TaskLean = {
  _id: Types.ObjectId;
  title: string;
  description: string;
  ownerId: Types.ObjectId;
  projectId: Types.ObjectId | null;
  sectionId: Types.ObjectId | null;
  parentId: Types.ObjectId | null;
  blockedByIds: Types.ObjectId[];
  priority: number;
  dueAt: Date | null;
  recurrence: Recurrence | null;
  labelIds: Types.ObjectId[];
  assigneeId: Types.ObjectId | null;
  completedAt: Date | null;
  order: number;
  createdAt: Date;
};

const TASK_FIELDS = "title description ownerId projectId sectionId parentId blockedByIds priority dueAt recurrence labelIds assigneeId completedAt order createdAt";

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

async function hydrate(tasks: TaskLean[]): Promise<TaskDTO[]> {
  if (!tasks.length) return [];
  const labelIds = [...new Set(tasks.flatMap((t) => t.labelIds.map(String)))];
  const assigneeIds = [...new Set(tasks.map((t) => t.assigneeId?.toString()).filter(Boolean) as string[])];
  const taskIds = tasks.map((t) => String(t._id));
  const blockerIds = [...new Set(tasks.flatMap((t) => (t.blockedByIds ?? []).map(String)))];

  const [labels, assignees, subtaskAgg, commentAgg, blockerRows] = await Promise.all([
    labelIds.length
      ? Label.find({ _id: { $in: labelIds } }).select("name color").lean<{ _id: Types.ObjectId; name: string; color: string }[]>()
      : Promise.resolve([] as { _id: Types.ObjectId; name: string; color: string }[]),
    assigneeIds.length
      ? User.find({ _id: { $in: assigneeIds } }).select("name color").lean<{ _id: Types.ObjectId; name: string; color: string }[]>()
      : Promise.resolve([] as { _id: Types.ObjectId; name: string; color: string }[]),
    Task.aggregate([
      { $match: { parentId: { $in: tasks.map((t) => t._id) } } },
      { $group: { _id: "$parentId", total: { $sum: 1 }, done: { $sum: { $cond: [{ $ne: ["$completedAt", null] }, 1, 0] } } } },
    ]),
    Comment.aggregate([
      { $match: { taskId: { $in: tasks.map((t) => t._id) } } },
      { $group: { _id: "$taskId", n: { $sum: 1 } } },
    ]),
    blockerIds.length
      ? Task.find({ _id: { $in: blockerIds } }).select("title completedAt").lean<{ _id: Types.ObjectId; title: string; completedAt: Date | null }[]>()
      : Promise.resolve([] as { _id: Types.ObjectId; title: string; completedAt: Date | null }[]),
  ]);

  const labelMap = new Map(labels.map((l) => [String(l._id), { id: String(l._id), name: l.name, color: l.color } as LabelDTO]));
  const userMap = new Map(assignees.map((u) => [String(u._id), { id: String(u._id), name: u.name, color: u.color }]));
  const subMap = new Map(subtaskAgg.map((s: { _id: Types.ObjectId; total: number; done: number }) => [String(s._id), s]));
  const commentMap = new Map(commentAgg.map((c: { _id: Types.ObjectId; n: number }) => [String(c._id), c.n]));
  const blockerMap = new Map<string, BlockerRef>(
    blockerRows.map((b) => [String(b._id), { id: String(b._id), title: b.title, completed: Boolean(b.completedAt) }]),
  );
  void taskIds;

  return tasks.map((t) => {
    const blockers = (t.blockedByIds ?? []).map((id) => blockerMap.get(String(id))).filter((x): x is BlockerRef => Boolean(x));
    return {
    id: String(t._id),
    title: t.title,
    description: t.description,
    projectId: t.projectId ? String(t.projectId) : null,
    sectionId: t.sectionId ? String(t.sectionId) : null,
    parentId: t.parentId ? String(t.parentId) : null,
    blockedByIds: (t.blockedByIds ?? []).map(String),
    blockers,
    blockedByCount: blockers.length,
    blockedIncompleteCount: incompleteBlockers(blockers).length,
    priority: t.priority,
    dueAt: t.dueAt ? new Date(t.dueAt).toISOString() : null,
    recurrence: t.recurrence ?? null,
    labelIds: t.labelIds.map(String),
    labels: t.labelIds.map((id) => labelMap.get(String(id))).filter((x): x is LabelDTO => Boolean(x)),
    assigneeId: t.assigneeId ? String(t.assigneeId) : null,
    assignee: t.assigneeId ? (userMap.get(String(t.assigneeId)) ?? null) : null,
    completedAt: t.completedAt ? new Date(t.completedAt).toISOString() : null,
    subtaskTotal: subMap.get(String(t._id))?.total ?? 0,
    subtaskDone: subMap.get(String(t._id))?.done ?? 0,
    commentCount: commentMap.get(String(t._id)) ?? 0,
    createdAt: new Date(t.createdAt).toISOString(),
    };
  });
}

/**
 * Validate a proposed blockedBy set for `taskId` (issue #2): every blocker
 * must exist and belong to the same owner; self-references and cycles are
 * rejected. Returns the deduped ids to store.
 */
async function validateBlockedBy(userId: string, taskId: string | null, proposed: string[]): Promise<string[]> {
  const ids = dedupeIds(proposed);
  if (!ids.length) return [];
  if (taskId && ids.includes(taskId)) throw badRequest("A task cannot be blocked by itself");
  const blockers = await Task.find({ _id: { $in: ids } }).select("_id ownerId blockedByIds").lean<{ _id: Types.ObjectId; ownerId: Types.ObjectId; blockedByIds: Types.ObjectId[] }[]>();
  if (blockers.length !== ids.length || blockers.some((b) => String(b.ownerId) !== userId)) {
    throw badRequest("One or more blocking tasks do not exist");
  }
  if (taskId) {
    const edges = new Map<string, string[]>(blockers.map((b) => [String(b._id), (b.blockedByIds ?? []).map(String)]));
    // Include the task's current edges so reachability through it is accurate.
    const current = await Task.findById(taskId).select("blockedByIds").lean<{ blockedByIds: Types.ObjectId[] } | null>();
    if (current) edges.set(taskId, (current.blockedByIds ?? []).map(String));
    if (wouldCreateCycle(edges, taskId, ids)) throw conflict("Blocked-by would create a dependency cycle");
  }
  return ids;
}

/** Lightweight owner task list for the dependency picker (issue #2). */
export async function listDependencyTasks(userId: string): Promise<{ id: string; title: string; completedAt: string | null }[]> {
  await connectDB();
  const rows = await Task.find({ ownerId: userId }).select("title completedAt").sort({ completedAt: 1, title: 1 }).limit(200).lean<{ _id: Types.ObjectId; title: string; completedAt: Date | null }[]>();
  return rows.map((r) => ({ id: String(r._id), title: r.title, completedAt: r.completedAt ? new Date(r.completedAt).toISOString() : null }));
}

export async function getOwnedTask(userId: string, taskId: string): Promise<TaskLean> {
  await connectDB();
  const task = await Task.findOne({ _id: taskId, ownerId: userId }).select(TASK_FIELDS).lean<TaskLean | null>();
  if (!task) throw notFound("Task not found");
  return task;
}

/** Fully hydrated single-task DTO (labels, assignee, subtask/comment counts). */
export async function getTaskDTO(userId: string, taskId: string): Promise<TaskDTO> {
  const task = await getOwnedTask(userId, taskId);
  const [dto] = await hydrate([task]);
  return dto;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  projectId?: string | null;
  sectionId?: string | null;
  parentId?: string | null;
  blockedByIds?: string[];
  priority?: number;
  dueAt?: string | null;
  recurrence?: Recurrence | null;
  labelIds?: string[];
  labelNames?: string[];
  assigneeId?: string | null;
}

export async function createTask(userId: string, input: CreateTaskInput): Promise<TaskDTO> {
  await connectDB();
  let parent: TaskLean | null = null;
  if (input.parentId) {
    parent = await getOwnedTask(userId, input.parentId);
    if (parent.parentId) throw badRequest("Subtasks cannot have subtasks");
  }
  if (input.projectId) await getVisibleProject(input.projectId, userId);
  if (input.sectionId) {
    const section = await Section.findById(input.sectionId).select("projectId").lean<{ projectId: Types.ObjectId } | null>();
    if (!section) throw badRequest("Section not found");
    if (input.projectId && String(section.projectId) !== input.projectId) throw badRequest("Section does not belong to the project");
  }
  const labelIds = [...(input.labelIds ?? [])];
  if (input.labelNames?.length) labelIds.push(...(await resolveLabelNames(userId, input.labelNames)));
  if (labelIds.length) {
    const owned = await Label.countDocuments({ _id: { $in: labelIds }, ownerId: userId });
    if (owned !== new Set(labelIds).size) throw badRequest("One or more labels do not exist");
  }
  const blockedByIds = input.blockedByIds?.length ? await validateBlockedBy(userId, null, input.blockedByIds) : [];
  if (input.assigneeId) {
    const assignee = await User.findById(input.assigneeId).select("_id").lean();
    if (!assignee) throw badRequest("Assignee not found");
    if (input.projectId) {
      const project = await Project.findById(input.projectId).select("ownerId memberIds").lean<{ ownerId: Types.ObjectId; memberIds: Types.ObjectId[] } | null>();
      const ok = project && (String(project.ownerId) === input.assigneeId || project.memberIds.some((m) => String(m) === input.assigneeId));
      if (!ok) throw badRequest("Assignee must be a project member");
    }
  }

  const last = await Task.findOne({ ownerId: userId, parentId: input.parentId ?? null }).sort({ order: -1 }).select("order").lean<{ order: number } | null>();
  const task = await Task.create({
    title: input.title,
    description: input.description ?? "",
    ownerId: userId,
    projectId: input.projectId ?? null,
    sectionId: input.sectionId ?? null,
    parentId: input.parentId ?? null,
    blockedByIds,
    priority: input.priority ?? 4,
    dueAt: input.dueAt ? new Date(input.dueAt) : null,
    recurrence: input.recurrence ?? null,
    labelIds,
    assigneeId: input.assigneeId ?? null,
    order: (last?.order ?? -1) + 1,
  });
  publish({ type: "task.created", entity: "task", entityId: String(task._id), actorId: userId, occurredAt: new Date().toISOString() });
  const [dto] = await hydrate([task.toObject() as TaskLean]);
  return dto;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  projectId?: string | null;
  sectionId?: string | null;
  blockedByIds?: string[];
  priority?: number;
  dueAt?: string | null;
  recurrence?: Recurrence | null;
  labelIds?: string[];
  assigneeId?: string | null;
}

export async function updateTask(userId: string, taskId: string, patch: UpdateTaskInput): Promise<TaskDTO> {
  const task = await getOwnedTask(userId, taskId);
  await connectDB();
  const $set: Record<string, unknown> = {};
  if (patch.title !== undefined) $set.title = patch.title;
  if (patch.description !== undefined) $set.description = patch.description;
  if (patch.priority !== undefined) $set.priority = patch.priority;
  if (patch.dueAt !== undefined) $set.dueAt = patch.dueAt ? new Date(patch.dueAt) : null;
  if (patch.recurrence !== undefined) $set.recurrence = patch.recurrence;
  if (patch.projectId !== undefined) {
    if (patch.projectId) await getVisibleProject(patch.projectId, userId);
    $set.projectId = patch.projectId;
    if (patch.sectionId === undefined) $set.sectionId = null;
  }
  if (patch.sectionId !== undefined) {
    if (patch.sectionId) {
      const section = await Section.findById(patch.sectionId).select("projectId").lean<{ projectId: Types.ObjectId } | null>();
      if (!section) throw badRequest("Section not found");
      const pid = patch.projectId ?? (task.projectId ? String(task.projectId) : null);
      if (pid && String(section.projectId) !== pid) throw badRequest("Section does not belong to the project");
    }
    $set.sectionId = patch.sectionId;
  }
  if (patch.labelIds !== undefined) {
    if (patch.labelIds.length) {
      const owned = await Label.countDocuments({ _id: { $in: patch.labelIds }, ownerId: userId });
      if (owned !== new Set(patch.labelIds).size) throw badRequest("One or more labels do not exist");
    }
    $set.labelIds = patch.labelIds;
  }
  if (patch.assigneeId !== undefined) $set.assigneeId = patch.assigneeId;
  if (patch.blockedByIds !== undefined) $set.blockedByIds = await validateBlockedBy(userId, taskId, patch.blockedByIds);

  const updated = await Task.findByIdAndUpdate(taskId, { $set }, { new: true }).select(TASK_FIELDS).lean<TaskLean>();
  publish({ type: "task.updated", entity: "task", entityId: taskId, actorId: userId, occurredAt: new Date().toISOString() });
  const [dto] = await hydrate([updated!]);
  return dto;
}

export async function deleteTask(userId: string, taskId: string): Promise<void> {
  await getOwnedTask(userId, taskId);
  await connectDB();
  const children = await Task.find({ parentId: taskId }).select("_id").lean<{ _id: Types.ObjectId }[]>();
  const ids = [taskId, ...children.map((c) => String(c._id))];
  await Comment.deleteMany({ taskId: { $in: ids } });
  // No dangling dependency ids: pull deleted tasks from dependents (issue #2).
  await Task.updateMany({ ownerId: userId, blockedByIds: { $in: ids } }, { $pull: { blockedByIds: { $in: ids } } });
  await Task.deleteMany({ _id: { $in: ids } });
  publish({ type: "task.deleted", entity: "task", entityId: taskId, actorId: userId, occurredAt: new Date().toISOString() });
}

export interface CompleteResult {
  completed: TaskDTO;
  nextOccurrence: TaskDTO | null;
  pointsAwarded: number;
  /** True when the task was completed despite incomplete blockers (issue #2). */
  forced: boolean;
  /** Dependents that became unblocked by this completion (issue #2). */
  unblocked: { id: string; title: string }[];
}

export async function completeTask(userId: string, taskId: string, opts: { force?: boolean } = {}): Promise<CompleteResult> {
  const task = await getOwnedTask(userId, taskId);
  if (task.completedAt) throw conflict("Task is already completed");
  await connectDB();

  // Blocked check (issue #2): refuse unless the owner forces it.
  let forced = false;
  if ((task.blockedByIds ?? []).length) {
    const blockerRows = await Task.find({ _id: { $in: task.blockedByIds } }).select("title completedAt").lean<{ _id: Types.ObjectId; title: string; completedAt: Date | null }[]>();
    const incomplete = blockerRows.filter((b) => !b.completedAt);
    if (incomplete.length) {
      if (!opts.force) {
        throw conflict(
          `Blocked by: ${incomplete.map((b) => b.title).join(", ")}`,
          { blockedBy: incomplete.map((b) => ({ id: String(b._id), title: b.title })) },
        );
      }
      forced = true;
    }
  }
  const now = new Date();
  const updated = await Task.findByIdAndUpdate(taskId, { $set: { completedAt: now } }, { new: true }).select(TASK_FIELDS).lean<TaskLean>();

  const isSubtask = Boolean(task.parentId);
  const points = pointsForCompletion(task.priority, isSubtask);
  await KarmaEvent.create({ userId, taskId, points, reason: isSubtask ? "subtask" : "complete", day: dayKey(now) });
  await User.findByIdAndUpdate(userId, { $inc: { karmaPoints: points } });

  let nextOccurrence: TaskDTO | null = null;
  if (task.recurrence && task.dueAt && !isSubtask) {
    const nextDue = advanceDate(new Date(task.dueAt), task.recurrence);
    const created = await Task.create({
      title: task.title,
      description: task.description,
      ownerId: userId,
      projectId: task.projectId,
      sectionId: task.sectionId,
      priority: task.priority,
      dueAt: nextDue,
      recurrence: task.recurrence,
      labelIds: task.labelIds,
      assigneeId: task.assigneeId,
      order: task.order,
    });
    const [dto] = await hydrate([created.toObject() as TaskLean]);
    nextOccurrence = dto;
  }

  // Dependents whose last incomplete blocker just completed (issue #2).
  const dependentRows = await Task.find({ ownerId: userId, blockedByIds: taskId, completedAt: null })
    .select("_id title blockedByIds")
    .lean<{ _id: Types.ObjectId; title: string; blockedByIds: Types.ObjectId[] }[]>();
  const unblocked: { id: string; title: string }[] = [];
  if (dependentRows.length) {
    const allBlockerIds = [...new Set(dependentRows.flatMap((d) => (d.blockedByIds ?? []).map(String)))];
    const states = await Task.find({ _id: { $in: allBlockerIds } }).select("completedAt").lean<{ _id: Types.ObjectId; completedAt: Date | null }[]>();
    const doneIds = new Set(states.filter((s) => s.completedAt).map((s) => String(s._id)));
    for (const d of dependentRows) {
      if ((d.blockedByIds ?? []).every((b) => doneIds.has(String(b)))) unblocked.push({ id: String(d._id), title: d.title });
    }
  }

  publish({ type: "task.completed", entity: "task", entityId: taskId, actorId: userId, occurredAt: now.toISOString(), payload: { points, forced } });
  const [dto] = await hydrate([updated!]);
  return { completed: dto, nextOccurrence, pointsAwarded: points, forced, unblocked };
}

export async function reopenTask(userId: string, taskId: string): Promise<TaskDTO> {
  const task = await getOwnedTask(userId, taskId);
  if (!task.completedAt) throw conflict("Task is not completed");
  await connectDB();
  const updated = await Task.findByIdAndUpdate(taskId, { $set: { completedAt: null } }, { new: true }).select(TASK_FIELDS).lean<TaskLean>();
  publish({ type: "task.reopened", entity: "task", entityId: taskId, actorId: userId, occurredAt: new Date().toISOString() });
  const [dto] = await hydrate([updated!]);
  return dto;
}

export async function rescheduleTask(userId: string, taskId: string, dueAtIso: string): Promise<TaskDTO> {
  const task = await getOwnedTask(userId, taskId);
  if (task.completedAt) throw conflict("Cannot reschedule a completed task");
  await connectDB();
  const updated = await Task.findByIdAndUpdate(taskId, { $set: { dueAt: new Date(dueAtIso) } }, { new: true }).select(TASK_FIELDS).lean<TaskLean>();
  publish({ type: "task.rescheduled", entity: "task", entityId: taskId, actorId: userId, occurredAt: new Date().toISOString() });
  const [dto] = await hydrate([updated!]);
  return dto;
}

export interface ListTasksParams {
  view?: string;
  projectId?: string;
  labelId?: string;
  priority?: number;
  q?: string;
  cursor?: string | null;
  limit?: number;
  includeSubtasks?: boolean;
}

export async function listTasks(userId: string, params: ListTasksParams) {
  await connectDB();
  const now = new Date();
  const filter: Record<string, unknown> = { ownerId: userId };
  const limit = clampLimit(params.limit ? String(params.limit) : null);

  if (params.view === "completed") {
    filter.completedAt = { $ne: null };
    const cursor = decodeCursor(params.cursor);
    if (cursor) {
      filter.$or = [
        { completedAt: { $lt: cursor.createdAt } },
        { completedAt: cursor.createdAt, _id: { $lt: cursor.id } },
      ];
    }
    const rows = await Task.find(filter).select(TASK_FIELDS).sort({ completedAt: -1, _id: -1 }).limit(limit + 1).lean<TaskLean[]>();
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = page[page.length - 1];
    return {
      tasks: await hydrate(page),
      nextCursor: hasMore && lastRow ? encodeCursor(lastRow.completedAt as Date, String(lastRow._id)) : null,
    };
  }

  filter.completedAt = null;
  if (!params.includeSubtasks) filter.parentId = null;

  switch (params.view) {
    case "inbox":
      filter.projectId = null;
      break;
    case "today":
      filter.dueAt = { $lte: endOfDay(now) };
      break;
    case "upcoming": {
      const horizon = new Date(now);
      horizon.setDate(horizon.getDate() + 7);
      filter.dueAt = { $gt: endOfDay(now), $lte: endOfDay(horizon) };
      break;
    }
    default:
      break;
  }
  if (params.projectId) {
    await getVisibleProject(params.projectId, userId);
    filter.projectId = params.projectId;
  }
  if (params.labelId) filter.labelIds = params.labelId;
  if (params.priority) filter.priority = params.priority;
  const q = sanitizeQuery(params.q);
  if (q.length >= 2) filter.title = { $regex: escapeRegex(q), $options: "i" };

  const rows = await Task.find(filter)
    .select(TASK_FIELDS)
    .sort({ dueAt: 1, priority: 1, order: 1, _id: 1 })
    .limit(limit + 1)
    .lean<TaskLean[]>();
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { tasks: await hydrate(page), nextCursor: null as string | null, hasMore };
}

export async function listSubtasks(userId: string, parentId: string): Promise<TaskDTO[]> {
  const parent = await getOwnedTask(userId, parentId);
  void parent;
  await connectDB();
  const rows = await Task.find({ ownerId: userId, parentId }).select(TASK_FIELDS).sort({ order: 1, _id: 1 }).lean<TaskLean[]>();
  return hydrate(rows);
}

export async function listComments(userId: string, taskId: string): Promise<CommentDTO[]> {
  await getOwnedTask(userId, taskId);
  await connectDB();
  const comments = await Comment.find({ taskId }).sort({ createdAt: 1, _id: 1 }).lean<{ _id: Types.ObjectId; authorId: Types.ObjectId; body: string; createdAt: Date }[]>();
  const authorIds = [...new Set(comments.map((c) => String(c.authorId)))];
  const authors = authorIds.length
    ? await User.find({ _id: { $in: authorIds } }).select("name color").lean<{ _id: Types.ObjectId; name: string; color: string }[]>()
    : [];
  const map = new Map(authors.map((a) => [String(a._id), a]));
  return comments.map((c) => ({
    id: String(c._id),
    taskId,
    authorId: String(c.authorId),
    authorName: map.get(String(c.authorId))?.name ?? "Unknown",
    authorColor: map.get(String(c.authorId))?.color ?? "#808080",
    body: c.body,
    createdAt: new Date(c.createdAt).toISOString(),
  }));
}

export async function createComment(userId: string, taskId: string, body: string): Promise<CommentDTO> {
  await getOwnedTask(userId, taskId);
  await connectDB();
  const comment = await Comment.create({ taskId, authorId: userId, body });
  publish({ type: "comment.created", entity: "comment", entityId: String(comment._id), actorId: userId, occurredAt: new Date().toISOString() });
  const author = await User.findById(userId).select("name color").lean<{ name: string; color: string } | null>();
  return {
    id: String(comment._id),
    taskId,
    authorId: userId,
    authorName: author?.name ?? "You",
    authorColor: author?.color ?? "#e44332",
    body: comment.body,
    createdAt: new Date(comment.createdAt).toISOString(),
  };
}

export { startOfDay, endOfDay };
