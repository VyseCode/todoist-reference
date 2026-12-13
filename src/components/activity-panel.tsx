"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { EmptyState, Skeleton } from "./ui/primitives";
import { ActivityIcon, CheckIcon, TimerIcon } from "./icons";

interface ActivityItem {
  id: string;
  type: "complete" | "focus";
  points: number;
  taskTitle: string;
  occurredAt: string;
}

export function ActivityPanel() {
  const [items, setItems] = useState<ActivityItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get<{ activity: ActivityItem[] }>("/api/stats?kind=activity");
        if (!cancelled) setItems(data.activity);
      } catch {
        if (!cancelled) setItems([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-[800px] px-4 pt-6 pb-16 sm:px-6">
      <h1 className="text-[28px] font-bold text-text-primary">Activity</h1>
      <p className="mt-0.5 mb-6 text-sm text-text-muted">Your recent completions and focus sessions</p>

      {items === null ? (
        <div>
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="mb-2 h-12 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ActivityIcon size={40} />}
          title="No activity yet"
          description="Complete a task or finish a focus session and it will appear here."
        />
      ) : (
        <ul className="flex flex-col">
          {items.map((a) => (
            <li key={a.id} className="flex items-center gap-3 border-b border-border-subtle py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bg-hover text-text-secondary">
                {a.type === "focus" ? <TimerIcon size={16} /> : <CheckIcon size={16} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-text-primary">
                  {a.type === "focus" ? "Focus session" : "Completed"} “{a.taskTitle}”
                </span>
                <span className="text-xs text-text-muted">
                  {new Date(a.occurredAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </span>
              </span>
              <span className="text-sm font-medium text-success">+{a.points}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
