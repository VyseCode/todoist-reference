"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import type { BootstrapData, CommentDTO, TaskDTO } from "@/lib/domain/types";
import type { Recurrence } from "@/lib/domain/recurrence";
import { describeRecurrence } from "@/lib/domain/recurrence";
import { cn } from "./ui/cn";
import { Avatar, Button, IconButton, Skeleton } from "./ui/primitives";
import {
  BlockedIcon, CalendarIcon, CheckIcon, CloseIcon, CommentIcon, FlagIcon, PlayIcon, PlusIcon,
  RepeatIcon, TagIcon, TrashIcon,
} from "./icons";
import { priorityColor } from "./task-row";

interface Props {
  boot: BootstrapData;
  taskId: string;
  onClose: () => void;
  onChanged: () => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
  onError: (err: unknown, fallback?: string) => void;
}

const REPEAT_OPTIONS: { label: string; value: Recurrence | null }[] = [
  { label: "Does not repeat", value: null },
  { label: "Every day", value: { freq: "daily", interval: 1 } },
  { label: "Every week", value: { freq: "weekly", interval: 1 } },
  { label: "Every Monday", value: { freq: "weekly", interval: 1, weekday: 1 } },
  { label: "Every month", value: { freq: "monthly", interval: 1 } },
  { label: "Every 2 weeks", value: { freq: "weekly", interval: 2 } },
];

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TaskDetailPanel({ boot, taskId, onClose, onChanged, toast, onError }: Props) {
  const [task, setTask] = useState<TaskDTO | null>(null);
  const [subtasks, setSubtasks] = useState<TaskDTO[]>([]);
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueLocal, setDueLocal] = useState("");
  const [newSubtask, setNewSubtask] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [taskRes, subRes, commentRes] = await Promise.all([
        api.get<{ task: TaskDTO }>(`/api/tasks/${taskId}`),
        api.get<{ tasks: TaskDTO[] }>(`/api/tasks/${taskId}/subtasks`),
        api.get<{ comments: CommentDTO[] }>(`/api/tasks/${taskId}/comments`),
      ]);
      // GET single task returns lean shape; enrich labels from list endpoint cache via subtasks call is enough for panel
      setTask(taskRes.task);
      setTitle(taskRes.task.title);
      setDescription(taskRes.task.description);
      setDueLocal(toLocalInput(taskRes.task.dueAt));
      setSubtasks(subRes.tasks);
      setComments(commentRes.comments);
    } catch (err) {
      onError(err, "Failed to load task");
      onClose();
    } finally {
      setLoading(false);
    }
  }, [taskId, onError, onClose]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const patch = async (body: Record<string, unknown>, successMsg?: string) => {
    setSaving(true);
    try {
      const res = await api.patch<{ task: TaskDTO }>(`/api/tasks/${taskId}`, body);
      setTask(res.task);
      if (successMsg) toast(successMsg);
      onChanged();
      return res.task;
    } catch (err) {
      onError(err, "Failed to save task");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const saveTitle = () => {
    if (task && title.trim() && title.trim() !== task.title) void patch({ title: title.trim() }, "Task updated");
  };

  const saveDescription = () => {
    if (task && description !== task.description) void patch({ description }, "Description saved");
  };

  const saveDue = (value: string) => {
    setDueLocal(value);
    const iso = value ? new Date(value).toISOString() : null;
    void patch({ dueAt: iso }, "Due date updated");
  };

  const toggleLabel = (labelId: string) => {
    if (!task) return;
    const has = task.labelIds.includes(labelId);
    const next = has ? task.labelIds.filter((x) => x !== labelId) : [...task.labelIds, labelId];
    void patch({ labelIds: next });
  };

  const toggleBlocker = (blockerId: string) => {
    if (!task) return;
    const current = task.blockedByIds ?? [];
    const next = current.includes(blockerId) ? current.filter((x) => x !== blockerId) : [...current, blockerId];
    void patch({ blockedByIds: next }, next.length ? "Blocked-by updated" : "Dependencies cleared");
  };

  const addSubtask = async () => {
    const t = newSubtask.trim();
    if (!t) return;
    try {
      const res = await api.post<{ task: TaskDTO }>(`/api/tasks/${taskId}/subtasks`, { title: t });
      setSubtasks((s) => [...s, res.task]);
      setNewSubtask("");
      onChanged();
    } catch (err) {
      onError(err, "Failed to add subtask");
    }
  };

  const completeSubtask = async (sub: TaskDTO) => {
    try {
      const res = await api.post<{ pointsAwarded: number }>(`/api/tasks/${sub.id}/complete`);
      setSubtasks((s) => s.map((x) => (x.id === sub.id ? { ...x, completedAt: new Date().toISOString() } : x)));
      toast(`Subtask done (+${res.pointsAwarded} karma)`);
      onChanged();
    } catch (err) {
      onError(err, "Failed to complete subtask");
    }
  };

  const addComment = async () => {
    const body = commentBody.trim();
    if (!body) return;
    try {
      const res = await api.post<{ comment: CommentDTO }>(`/api/tasks/${taskId}/comments`, { body });
      setComments((c) => [...c, res.comment]);
      setCommentBody("");
    } catch (err) {
      onError(err, "Failed to post comment");
    }
  };

  const removeTask = async () => {
    try {
      await api.del(`/api/tasks/${taskId}`);
      toast("Task deleted");
      onChanged();
      onClose();
    } catch (err) {
      onError(err, "Failed to delete task");
    }
  };

  const startFocus = async () => {
    try {
      await api.post("/api/focus", { taskId, plannedMinutes: 25 });
      toast("Focus session started — see the timer bar");
      onChanged();
    } catch (err) {
      onError(err, "Failed to start focus");
    }
  };

  const projectSections = task?.projectId ? boot.sections.filter((s) => s.projectId === task.projectId) : [];

  return (
    <div className="fixed inset-0 z-40 lg:absolute lg:inset-y-0 lg:right-0 lg:left-auto lg:w-[420px]" role="dialog" aria-label="Task details">
      <button aria-label="Close task details" className="absolute inset-0 bg-black/30 lg:hidden" onClick={onClose} />
      <div className="anim-slide-in scroll-thin absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col overflow-y-auto border-l border-border-subtle bg-bg-panel shadow-[var(--shadow-modal)]">
        <div className="sticky top-0 flex items-center justify-between border-b border-border-subtle bg-bg-panel px-4 py-2.5">
          <span className="text-[13px] font-medium text-text-muted">Task details</span>
          <div className="flex items-center gap-1">
            <IconButton label="Start focus session" onClick={() => void startFocus()}>
              <PlayIcon size={16} />
            </IconButton>
            <IconButton label="Delete task" onClick={() => void removeTask()}>
              <TrashIcon size={16} />
            </IconButton>
            <IconButton label="Close" onClick={onClose}>
              <CloseIcon size={18} />
            </IconButton>
          </div>
        </div>

        {loading || !task ? (
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : (
          <div className="flex flex-col gap-5 p-4">
            <div>
              <label htmlFor="task-title" className="sr-only">Task title</label>
              <textarea
                id="task-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={saveTitle}
                rows={2}
                className="w-full resize-none rounded-md border border-transparent bg-transparent px-1 py-1 text-[17px] leading-snug font-semibold text-text-primary hover:border-border-subtle focus:border-accent focus:outline-none"
              />
              <label htmlFor="task-description" className="sr-only">Description</label>
              <textarea
                id="task-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={saveDescription}
                placeholder="Description"
                rows={3}
                className="mt-1 w-full resize-none rounded-md border border-transparent bg-transparent px-1 py-1 text-sm text-text-secondary placeholder:text-text-muted hover:border-border-subtle focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-project" className="mb-1 block text-xs font-medium text-text-muted">Project</label>
                <select
                  id="task-project"
                  value={task.projectId ?? ""}
                  onChange={(e) => void patch({ projectId: e.target.value || null }, "Project updated")}
                  className="h-9 w-full rounded-md border border-border-subtle bg-bg-input px-2 text-sm focus:border-accent focus:outline-none"
                >
                  <option value="">Inbox</option>
                  {boot.projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="task-section" className="mb-1 block text-xs font-medium text-text-muted">Section</label>
                <select
                  id="task-section"
                  value={task.sectionId ?? ""}
                  onChange={(e) => void patch({ sectionId: e.target.value || null }, "Section updated")}
                  className="h-9 w-full rounded-md border border-border-subtle bg-bg-input px-2 text-sm focus:border-accent focus:outline-none"
                >
                  <option value="">No section</option>
                  {projectSections.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="task-due" className="mb-1 flex items-center gap-1.5 text-xs font-medium text-text-muted">
                <CalendarIcon size={13} /> Due date &amp; time
              </label>
              <input
                id="task-due"
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => saveDue(e.target.value)}
                className="h-9 w-full rounded-md border border-border-subtle bg-bg-input px-2 text-sm focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="task-repeat" className="mb-1 flex items-center gap-1.5 text-xs font-medium text-text-muted">
                <RepeatIcon size={13} /> Repeat
              </label>
              <select
                id="task-repeat"
                value={task.recurrence ? describeRecurrence(task.recurrence) : "Does not repeat"}
                onChange={(e) => {
                  const opt = REPEAT_OPTIONS.find((o) => o.label === e.target.value);
                  void patch({ recurrence: opt?.value ?? null }, "Repeat updated");
                }}
                className="h-9 w-full rounded-md border border-border-subtle bg-bg-input px-2 text-sm focus:border-accent focus:outline-none"
              >
                {REPEAT_OPTIONS.map((o) => (
                  <option key={o.label} value={o.label}>{o.label}</option>
                ))}
              </select>
              {task.recurrence ? <p className="mt-1 text-xs text-text-muted">Completing this task schedules the next occurrence automatically.</p> : null}
            </div>

            <div>
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-text-muted">
                <FlagIcon size={13} /> Priority
              </span>
              <div className="flex gap-1.5" role="radiogroup" aria-label="Priority">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    role="radio"
                    aria-checked={task.priority === n}
                    onClick={() => void patch({ priority: n }, `Priority ${n}`)}
                    className={cn(
                      "flex h-9 flex-1 items-center justify-center gap-1 rounded-md border text-sm font-medium transition-colors",
                      task.priority === n ? "border-transparent text-white" : "border-border-subtle bg-bg-input hover:bg-bg-hover",
                    )}
                    style={task.priority === n ? { background: priorityColor(n) } : { color: priorityColor(n) }}
                  >
                    <FlagIcon size={13} /> P{n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-text-muted">
                <TagIcon size={13} /> Labels
              </span>
              <div className="flex flex-wrap gap-1.5">
                {boot.labels.map((l) => {
                  const active = task.labelIds.includes(l.id);
                  return (
                    <button
                      key={l.id}
                      onClick={() => toggleLabel(l.id)}
                      aria-pressed={active}
                      className={cn(
                        "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                        active ? "border-transparent text-white" : "border-border-subtle bg-bg-input hover:bg-bg-hover",
                      )}
                      style={active ? { background: l.color } : { color: l.color }}
                    >
                      {active ? <CheckIcon size={12} /> : null} @{l.name}
                    </button>
                  );
                })}
                {boot.labels.length === 0 ? <span className="text-xs text-text-muted">No labels yet — add one from the sidebar.</span> : null}
              </div>
            </div>

            <div>
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-text-muted">
                <BlockedIcon size={13} /> Blocked by
              </span>
              {task.blockers.length ? (
                <ul className="mb-2 flex flex-col gap-1">
                  {task.blockers.map((b) => (
                    <li key={b.id} className="flex items-center gap-2 text-sm">
                      <span className={cn("flex-1 truncate", b.completed ? "text-text-muted line-through" : "text-text-primary")}>{b.title}</span>
                      <span className={cn("text-xs", b.completed ? "text-success" : "font-medium text-p2")}>{b.completed ? "done" : "waiting"}</span>
                      <button
                        onClick={() => toggleBlocker(b.id)}
                        aria-label={`Remove blocker ${b.title}`}
                        className="text-xs text-text-muted hover:text-danger"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <select
                id="task-blocker"
                value=""
                onChange={(e) => {
                  if (e.target.value) toggleBlocker(e.target.value);
                }}
                aria-label="Add a blocking task"
                className="h-9 w-full rounded-md border border-border-subtle bg-bg-input px-2 text-sm focus:border-accent focus:outline-none"
              >
                <option value="">Add a blocking task…</option>
                {boot.dependencyTasks
                  .filter((t) => t.id !== task.id && !(task.blockedByIds ?? []).includes(t.id))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}{t.completedAt ? " (done)" : ""}
                    </option>
                  ))}
              </select>
              {task.blockedIncompleteCount > 0 ? (
                <p className="mt-1 text-xs text-text-muted">
                  This task is blocked until {task.blockedIncompleteCount} blocker{task.blockedIncompleteCount === 1 ? "" : "s"} complete
                  {task.blockedIncompleteCount === 1 ? "s" : ""}. Completing it anyway asks for confirmation.
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="task-assignee" className="mb-1 block text-xs font-medium text-text-muted">Assignee</label>
              <select
                id="task-assignee"
                value={task.assigneeId ?? ""}
                onChange={(e) => void patch({ assigneeId: e.target.value || null }, "Assignee updated")}
                className="h-9 w-full rounded-md border border-border-subtle bg-bg-input px-2 text-sm focus:border-accent focus:outline-none"
              >
                <option value="">Unassigned</option>
                {boot.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            <div>
              <h3 className="mb-2 text-[13px] font-semibold text-text-primary">
                Subtasks {subtasks.length ? <span className="font-normal text-text-muted">({subtasks.filter((s) => s.completedAt).length}/{subtasks.length})</span> : null}
              </h3>
              <ul className="flex flex-col">
                {subtasks.map((s) => (
                  <li key={s.id} className="flex items-center gap-2.5 border-b border-border-subtle py-2">
                    <button
                      aria-label={`Complete subtask ${s.title}`}
                      onClick={() => void completeSubtask(s)}
                      disabled={Boolean(s.completedAt)}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-white disabled:opacity-100"
                      style={{
                        borderColor: s.completedAt ? "var(--success)" : priorityColor(s.priority),
                        background: s.completedAt ? "var(--success)" : "transparent",
                      }}
                    >
                      {s.completedAt ? <CheckIcon size={11} /> : null}
                    </button>
                    <span className={cn("flex-1 truncate text-sm", s.completedAt ? "text-text-muted line-through" : "text-text-primary")}>{s.title}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-center gap-2">
                <input
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void addSubtask();
                  }}
                  placeholder="Add a subtask…"
                  aria-label="New subtask title"
                  className="h-9 flex-1 rounded-md border border-border-subtle bg-bg-input px-3 text-sm focus:border-accent focus:outline-none"
                />
                <Button size="sm" variant="secondary" onClick={() => void addSubtask()} disabled={!newSubtask.trim()}>
                  <PlusIcon size={14} /> Add
                </Button>
              </div>
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-text-primary">
                <CommentIcon size={15} /> Comments
              </h3>
              <ul className="flex flex-col gap-3">
                {comments.map((c) => (
                  <li key={c.id} className="flex gap-2.5">
                    <Avatar name={c.authorName} color={c.authorColor} size={28} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px]">
                        <span className="font-semibold text-text-primary">{c.authorName}</span>{" "}
                        <span className="text-text-muted">{new Date(c.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                      </p>
                      <p className="text-sm whitespace-pre-wrap text-text-secondary">{c.body}</p>
                    </div>
                  </li>
                ))}
                {comments.length === 0 ? <li className="text-sm text-text-muted">No comments yet.</li> : null}
              </ul>
              <div className="mt-3 flex items-start gap-2">
                <Avatar name={boot.user.name} color={boot.user.color} size={28} />
                <div className="flex-1">
                  <label htmlFor="comment-body" className="sr-only">Add a comment</label>
                  <textarea
                    id="comment-body"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Add a comment…"
                    rows={2}
                    className="w-full resize-none rounded-md border border-border-subtle bg-bg-input px-3 py-2 text-sm focus:border-accent focus:outline-none"
                  />
                  <div className="mt-1.5 flex justify-end">
                    <Button size="sm" onClick={() => void addComment()} disabled={!commentBody.trim() || saving}>
                      Comment
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
