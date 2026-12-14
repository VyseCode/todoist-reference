"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiClientError } from "@/lib/api-client";
import type { BootstrapData, TaskDTO } from "@/lib/domain/types";
import type { View } from "@/lib/domain/view";
import { viewTitle } from "@/lib/domain/view";
import type { ParsedQuickAdd } from "@/lib/domain/nlparse";
import { QuickAdd } from "./quick-add";
import { TaskRow } from "./task-row";
import { Button, EmptyState, Skeleton } from "./ui/primitives";
import { CalendarIcon, ChevronDownIcon, ClockIcon, InboxIcon, SparkleIcon, TodayIcon } from "./icons";

interface Props {
  boot: BootstrapData;
  view: View;
  onSelectTask: (id: string) => void;
  onChanged: () => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
  onError: (err: unknown, fallback?: string) => void;
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(d) - startOf(now)) / 86400000);
  const base = d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  if (diff === 0) return `Today — ${d.toLocaleDateString([], { month: "long", day: "numeric" })}`;
  if (diff === 1) return `Tomorrow — ${d.toLocaleDateString([], { month: "long", day: "numeric" })}`;
  return base;
}

export function TaskListView({ boot, view, onSelectTask, onChanged, toast, onError }: Props) {
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [showAddSection, setShowAddSection] = useState<string | null>(null);
  const [sectionName, setSectionName] = useState("");

  const project = view.kind === "project" ? boot.projects.find((p) => p.id === view.id) : undefined;
  const label = view.kind === "label" ? boot.labels.find((l) => l.id === view.id) : undefined;
  const title = viewTitle(view, project?.name, label?.name);
  const subtitle =
    view.kind === "today"
      ? new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })
      : view.kind === "upcoming"
        ? "Next 7 days"
        : view.kind === "completed"
          ? "Your finished tasks"
          : view.kind === "search"
            ? `${tasks.length} result${tasks.length === 1 ? "" : "s"}`
            : undefined;

  const buildPath = useCallback(
    (cursor?: string | null) => {
      const params = new URLSearchParams();
      if (view.kind === "inbox") params.set("view", "inbox");
      else if (view.kind === "today") params.set("view", "today");
      else if (view.kind === "upcoming") params.set("view", "upcoming");
      else if (view.kind === "completed") params.set("view", "completed");
      else if (view.kind === "project") params.set("projectId", view.id);
      else if (view.kind === "label") params.set("labelId", view.id);
      else if (view.kind === "priority") params.set("priority", String(view.id));
      else if (view.kind === "search") params.set("q", view.q);
      params.set("limit", "100");
      if (cursor) params.set("cursor", cursor);
      return `/api/tasks?${params.toString()}`;
    },
    [view],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<{ tasks: TaskDTO[] }>(buildPath());
      // api-client strips meta; refetch raw for cursor on completed view
      setTasks(data.tasks);
      setNextCursor(null);
      if (view.kind === "completed") {
        const res = await fetch(buildPath(), { credentials: "same-origin" });
        const json = (await res.json()) as { meta?: { nextCursor?: string | null } };
        setNextCursor(json.meta?.nextCursor ?? null);
      }
    } catch (err) {
      onError(err, "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, [buildPath, onError, view.kind]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const loadMore = async () => {
    if (!nextCursor) return;
    try {
      const res = await fetch(buildPath(nextCursor), { credentials: "same-origin" });
      const json = (await res.json()) as { data?: { tasks: TaskDTO[] }; meta?: { nextCursor?: string | null } };
      if (json.data) setTasks((t) => [...t, ...json.data!.tasks]);
      setNextCursor(json.meta?.nextCursor ?? null);
    } catch (err) {
      onError(err, "Failed to load more tasks");
    }
  };

  const complete = async (task: TaskDTO, force = false) => {
    try {
      const result = await api.post<{
        completed: TaskDTO;
        nextOccurrence: TaskDTO | null;
        pointsAwarded: number;
        forced?: boolean;
        unblocked?: { id: string; title: string }[];
      }>(`/api/tasks/${task.id}/complete`, force ? { force: true } : {});
      setTasks((t) => t.filter((x) => x.id !== task.id));
      if (result.nextOccurrence) {
        toast(`Completed (+${result.pointsAwarded} karma). Next occurrence scheduled.`);
        setTasks((t) => [result.nextOccurrence!, ...t]);
      } else {
        toast(`Completed (+${result.pointsAwarded} karma)${result.forced ? " (forced past blockers)" : ""}`);
      }
      if (result.unblocked?.length) {
        toast(`Now unblocked: ${result.unblocked.map((u) => u.title).join(", ")}`, "info");
      }
      onChanged();
    } catch (err) {
      // Blocked tasks (issue #2): confirm, then force-complete on request.
      if (err instanceof ApiClientError && err.status === 409 && /blocked by/i.test(err.message)) {
        if (window.confirm(`${err.message}\n\nComplete anyway?`)) {
          await complete(task, true);
          return;
        }
        toast("Left blocked — complete the blocking task first.", "info");
        return;
      }
      onError(err, "Failed to complete task");
    }
  };

  const reopen = async (task: TaskDTO) => {
    try {
      await api.post(`/api/tasks/${task.id}/reopen`);
      setTasks((t) => t.filter((x) => x.id !== task.id));
      toast("Task reopened");
      onChanged();
    } catch (err) {
      onError(err, "Failed to reopen task");
    }
  };

  const createFromQuickAdd = async (parsed: ParsedQuickAdd, raw: string) => {
    try {
      const task = await api.post<{ task: TaskDTO }>("/api/tasks", {
        title: parsed.title || raw,
        priority: parsed.priority,
        dueAt: parsed.dueAt,
        recurrence: parsed.recurrence,
        labelNames: parsed.labels,
        projectId: view.kind === "project" ? view.id : null,
      });
      setTasks((t) => [...t, task.task]);
      toast("Task added");
      onChanged();
    } catch (err) {
      onError(err, "Failed to add task");
    }
  };

  const addSection = async (projectId: string) => {
    const name = sectionName.trim();
    if (!name) return;
    try {
      await api.post(`/api/projects/${projectId}/sections`, { name });
      setSectionName("");
      setShowAddSection(null);
      toast("Section added");
      onChanged();
    } catch (err) {
      onError(err, "Failed to add section");
    }
  };

  const reschedule = async (task: TaskDTO, when: "tomorrow" | "monday") => {
    const d = new Date();
    if (when === "tomorrow") d.setDate(d.getDate() + 1);
    else {
      let diff = (1 - d.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      d.setDate(d.getDate() + diff);
    }
    d.setHours(9, 0, 0, 0);
    try {
      const updated = await api.post<{ task: TaskDTO }>(`/api/tasks/${task.id}/reschedule`, { dueAt: d.toISOString() });
      setTasks((t) => t.map((x) => (x.id === task.id ? updated.task : x)));
      toast("Task rescheduled");
    } catch (err) {
      onError(err, "Failed to reschedule task");
    }
  };

  const overdueTasks = useMemo(() => {
    if (view.kind !== "today") return [];
    const now = new Date();
    return tasks.filter((t) => t.dueAt && new Date(t.dueAt) < new Date(now.toDateString()));
  }, [tasks, view.kind]);

  const grouped = useMemo(() => {
    if (view.kind === "project") {
      const sections = boot.sections.filter((s) => s.projectId === view.id);
      const groups: { key: string; label: string; tasks: TaskDTO[] }[] = [];
      const noSection = tasks.filter((t) => !t.sectionId);
      if (noSection.length) groups.push({ key: "none", label: "", tasks: noSection });
      for (const s of sections) {
        const st = tasks.filter((t) => t.sectionId === s.id);
        if (st.length) groups.push({ key: s.id, label: s.name, tasks: st });
      }
      return groups;
    }
    if (view.kind === "upcoming" || view.kind === "today") {
      const map = new Map<string, TaskDTO[]>();
      for (const t of tasks) {
        const key = t.dueAt ? new Date(t.dueAt).toDateString() : "nodate";
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(t);
      }
      return [...map.entries()].map(([key, ts]) => ({
        key,
        label: key === "nodate" ? "No date" : dayLabel(ts[0].dueAt!),
        tasks: ts,
      }));
    }
    return [{ key: "all", label: "", tasks }];
  }, [tasks, view, boot.sections]);

  const showQuickAdd = view.kind !== "completed";

  return (
    <div className="mx-auto w-full max-w-[800px] px-4 pt-6 pb-16 sm:px-6">
      <header className="mb-5">
        <h1 className="text-[28px] leading-tight font-bold text-text-primary">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-text-muted">{subtitle}</p> : null}
      </header>

      {showQuickAdd ? <QuickAdd onCreate={createFromQuickAdd} /> : null}

      {/* Creative: smart overdue reschedule suggestions */}
      {view.kind === "today" && overdueTasks.length > 0 ? (
        <section aria-label="Overdue reschedule suggestions" className="anim-fade-in mb-6 rounded-lg border border-p2/40 bg-p2/10 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <SparkleIcon size={16} /> Smart reschedule
          </h2>
          <p className="mt-1 text-[13px] text-text-secondary">
            {overdueTasks.length} overdue task{overdueTasks.length === 1 ? "" : "s"}. Move them with one click:
          </p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {overdueTasks.slice(0, 5).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-text-primary">{t.title}</span>
                <Button size="sm" variant="secondary" onClick={() => void reschedule(t, "tomorrow")}>
                  <ClockIcon size={13} /> Tomorrow 9am
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void reschedule(t, "monday")}>
                  <CalendarIcon size={13} /> Next Monday
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {loading ? (
        <div aria-label="Loading tasks">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="mb-1 h-11 w-full" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={view.kind === "today" ? <TodayIcon size={40} /> : view.kind === "completed" ? <InboxIcon size={40} /> : <InboxIcon size={40} />}
          title={view.kind === "completed" ? "No completed tasks yet" : "All clear"}
          description={
            view.kind === "completed"
              ? "Tasks you finish will appear here with your karma history."
              : "Nothing here right now. Add a task above — try “Water plants tomorrow p2 @home”."
          }
        />
      ) : (
        <div>
          {grouped.map((g) => (
            <section key={g.key} className="mb-4" aria-label={g.label || "Tasks"}>
              {g.label ? (
                <h2 className="mt-4 mb-1 flex items-center gap-1 px-2 text-[13px] font-semibold tracking-wide text-text-secondary uppercase">
                  {g.label}
                </h2>
              ) : null}
              {g.tasks.map((t) => (
                <TaskRow key={t.id} task={t} onComplete={(x) => void complete(x)} onReopen={(x) => void reopen(x)} onOpen={(x) => onSelectTask(x.id)} />
              ))}
            </section>
          ))}

          {view.kind === "project" ? (
            showAddSection === view.id ? (
              <div className="mt-3 flex items-center gap-2 px-2">
                <input
                  autoFocus
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void addSection(view.id);
                    if (e.key === "Escape") setShowAddSection(null);
                  }}
                  placeholder="Section name"
                  aria-label="Section name"
                  className="h-9 flex-1 rounded-md border border-border-subtle bg-bg-input px-3 text-sm focus:border-accent focus:outline-none"
                />
                <Button size="sm" onClick={() => void addSection(view.id)}>Add section</Button>
                <Button size="sm" variant="ghost" onClick={() => setShowAddSection(null)}>Cancel</Button>
              </div>
            ) : (
              <button
                onClick={() => setShowAddSection(view.id)}
                className="mt-2 flex items-center gap-1 px-2 text-sm font-medium text-accent hover:underline"
              >
                <ChevronDownIcon size={14} className="rotate-[-90deg]" /> Add section
              </button>
            )
          ) : null}

          {nextCursor ? (
            <div className="mt-4 text-center">
              <Button variant="secondary" onClick={() => void loadMore()}>Load more</Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
