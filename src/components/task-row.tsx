"use client";

import type { TaskDTO } from "@/lib/domain/types";
import { describeRecurrence } from "@/lib/domain/recurrence";
import { cn } from "./ui/cn";
import { Avatar } from "./ui/primitives";
import { BlockedIcon, CalendarIcon, CheckIcon, CommentIcon, FlagIcon, RepeatIcon } from "./icons";

export function priorityColor(p: number): string {
  return `var(--p${p})`;
}

export function formatDue(dueAt: string | null, completed: boolean): { text: string; tone: "overdue" | "today" | "future" | "done" } {
  if (!dueAt) return { text: "", tone: "future" };
  const d = new Date(dueAt);
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(d) - startOf(now)) / 86400000);
  const time = d.getHours() * 60 + d.getMinutes() > 0 ? ` ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
  if (completed) return { text: d.toLocaleDateString([], { month: "short", day: "numeric" }) + time, tone: "done" };
  if (diffDays < 0) return { text: `${d.toLocaleDateString([], { month: "short", day: "numeric" })}${time}`, tone: "overdue" };
  if (diffDays === 0) return { text: `Today${time}`, tone: "today" };
  if (diffDays === 1) return { text: `Tomorrow${time}`, tone: "future" };
  return { text: `${d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}${time}`, tone: "future" };
}

interface Props {
  task: TaskDTO;
  onComplete: (task: TaskDTO) => void;
  onReopen?: (task: TaskDTO) => void;
  onOpen: (task: TaskDTO) => void;
  compact?: boolean;
}

export function TaskRow({ task, onComplete, onReopen, onOpen, compact }: Props) {
  const completed = Boolean(task.completedAt);
  const due = formatDue(task.dueAt, completed);
  const pColor = priorityColor(task.priority);

  return (
    <div
      className={cn(
        "group flex items-start gap-3 border-b border-border-subtle px-2 transition-colors hover:bg-bg-hover",
        compact ? "py-1.5" : "py-2.5",
      )}
    >
      <button
        aria-label={completed ? `Reopen ${task.title}` : `Complete ${task.title}`}
        onClick={() => (completed && onReopen ? onReopen(task) : onComplete(task))}
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all hover:scale-110 focus-visible:outline-2 focus-visible:outline-accent"
        style={{
          borderColor: completed ? "var(--success)" : pColor,
          background: completed ? "var(--success)" : "transparent",
          color: "#fff",
        }}
      >
        {completed ? <CheckIcon size={12} /> : null}
      </button>

      <button onClick={() => onOpen(task)} className="min-w-0 flex-1 text-left" aria-label={`Open ${task.title}`}>
        <span className={cn("block truncate text-sm", completed ? "text-text-muted line-through" : "text-text-primary")}>
          {task.title}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
          {due.text ? (
            <span
              className={cn("inline-flex items-center gap-1", due.tone === "overdue" && "font-medium text-danger", due.tone === "today" && "font-medium text-success", due.tone === "future" && "text-text-muted", due.tone === "done" && "text-text-muted")}
            >
              <CalendarIcon size={12} /> {due.text}
            </span>
          ) : null}
          {task.recurrence ? (
            <span className="inline-flex items-center gap-1 text-text-muted">
              <RepeatIcon size={12} /> {describeRecurrence(task.recurrence)}
            </span>
          ) : null}
          {!completed && task.blockedIncompleteCount > 0 ? (
            <span
              className="inline-flex items-center gap-1 font-medium text-p2"
              aria-label={`Blocked by ${task.blockedIncompleteCount} incomplete task${task.blockedIncompleteCount === 1 ? "" : "s"}`}
            >
              <BlockedIcon size={12} /> Blocked · {task.blockedIncompleteCount} waiting
            </span>
          ) : null}
          {task.labels.map((l) => (
            <span key={l.id} className="font-medium" style={{ color: l.color }}>
              @{l.name}
            </span>
          ))}
          {task.subtaskTotal > 0 ? (
            <span className="text-text-muted">
              {task.subtaskDone}/{task.subtaskTotal}
            </span>
          ) : null}
        </span>
      </button>

      <span className="flex shrink-0 items-center gap-1.5 pt-0.5">
        {task.commentCount > 0 ? (
          <span className="inline-flex items-center gap-1 text-xs text-text-muted">
            <CommentIcon size={14} /> {task.commentCount}
          </span>
        ) : null}
        {task.assignee ? <Avatar name={task.assignee.name} color={task.assignee.color} size={20} /> : null}
        {task.priority < 4 ? (
          <span style={{ color: pColor }} aria-label={`Priority ${task.priority}`}>
            <FlagIcon size={14} />
          </span>
        ) : null}
      </span>
    </div>
  );
}
