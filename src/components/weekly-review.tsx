"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { EmptyState, Skeleton } from "./ui/primitives";
import { ChartIcon, FlameIcon, TimerIcon } from "./icons";

interface DayRow {
  day: string;
  completions: number;
  points: number;
  focusMinutes: number;
}

interface WeeklyData {
  series: DayRow[];
  totalCompletions: number;
  totalPoints: number;
  totalFocusMinutes: number;
  bestDay: { day: string; completions: number } | null;
  streak: number;
}

/** Creative enhancement: weekly review dashboard with a 14-day completion chart. */
export function WeeklyReview({ onError }: { toast: (m: string, k?: "success" | "error" | "info") => void; onError: (e: unknown, f?: string) => void }) {
  const [data, setData] = useState<WeeklyData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get<WeeklyData>("/api/stats?kind=weekly");
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) onError(err, "Failed to load weekly review");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onError]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[800px] px-6 pt-6">
        <Skeleton className="mb-4 h-9 w-52" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!data || data.totalCompletions === 0) {
    return (
      <div className="mx-auto max-w-[800px] px-6 pt-6">
        <h1 className="mb-2 text-[28px] font-bold">Weekly review</h1>
        <EmptyState
          icon={<ChartIcon size={40} />}
          title="No completions in the last 14 days"
          description="Finish a few tasks and your trends, best day, and focus minutes will show up here."
        />
      </div>
    );
  }

  const max = Math.max(1, ...data.series.map((d) => d.completions));

  return (
    <div className="mx-auto w-full max-w-[800px] px-4 pt-6 pb-16 sm:px-6">
      <h1 className="text-[28px] font-bold text-text-primary">Weekly review</h1>
      <p className="mt-0.5 mb-6 text-sm text-text-muted">Last 14 days</p>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border-subtle bg-bg-panel p-4">
          <p className="text-2xl font-bold text-text-primary">{data.totalCompletions}</p>
          <p className="text-xs text-text-muted">Tasks completed</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-bg-panel p-4">
          <p className="text-2xl font-bold text-text-primary">{data.totalPoints}</p>
          <p className="text-xs text-text-muted">Karma earned</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-bg-panel p-4">
          <p className="flex items-center gap-1.5 text-2xl font-bold text-text-primary">
            <FlameIcon size={20} /> {data.streak}
          </p>
          <p className="text-xs text-text-muted">Day streak</p>
        </div>
        <div className="rounded-lg border border-border-subtle bg-bg-panel p-4">
          <p className="flex items-center gap-1.5 text-2xl font-bold text-text-primary">
            <TimerIcon size={20} /> {data.totalFocusMinutes}m
          </p>
          <p className="text-xs text-text-muted">Focus minutes</p>
        </div>
      </div>

      <section aria-label="Completions per day" className="rounded-lg border border-border-subtle bg-bg-panel p-4">
        <h2 className="mb-3 text-sm font-semibold text-text-primary">Completions per day</h2>
        <div className="flex h-40 items-end gap-1.5" role="img" aria-label={`Bar chart of completions over 14 days. Best day: ${data.bestDay?.day} with ${data.bestDay?.completions} completions.`}>
          {data.series.map((d) => {
            const h = Math.max(3, Math.round((d.completions / max) * 100));
            const label = new Date(`${d.day}T12:00:00`).toLocaleDateString([], { weekday: "narrow" });
            return (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={`${d.day}: ${d.completions} completions, ${d.points} pts`}>
                <span className="text-[10px] text-text-muted">{d.completions || ""}</span>
                <div className="w-full rounded-t bg-accent/80" style={{ height: `${h}%`, minHeight: 3 }} />
                <span className="text-[10px] text-text-muted">{label}</span>
              </div>
            );
          })}
        </div>
        {data.bestDay ? (
          <p className="mt-3 text-[13px] text-text-secondary">
            Best day: <strong className="text-text-primary">{new Date(`${data.bestDay.day}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</strong> with {data.bestDay.completions} completions.
          </p>
        ) : null}
      </section>
    </div>
  );
}
