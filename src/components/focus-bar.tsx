"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import type { BootstrapData } from "@/lib/domain/types";
import { Button } from "./ui/primitives";
import { PauseIcon, PlayIcon, TimerIcon } from "./icons";

interface FocusSession {
  id: string;
  taskId: string | null;
  taskTitle: string | null;
  plannedMinutes: number;
  startedAt: string;
}

interface Props {
  boot: BootstrapData;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
  onError: (err: unknown, fallback?: string) => void;
  onChanged: () => void;
}

/**
 * Creative enhancement: Focus mode. A Pomodoro-style timer linked to a task.
 * The clock is simulated client-side (no server ticking); completing logs
 * real minutes + karma server-side.
 */
export function FocusBar({ boot, toast, onError, onChanged }: Props) {
  const [session, setSession] = useState<FocusSession | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(true);
  const [starting, setStarting] = useState(false);
  const intervalRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ session: FocusSession | null }>("/api/focus");
      setSession(data.session);
      if (data.session) {
        const started = new Date(data.session.startedAt).getTime();
        setElapsed(Math.max(0, Math.floor((Date.now() - started) / 1000)));
      }
    } catch {
      setSession(null);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (!session || !running) return;
    intervalRef.current = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [session, running]);

  const start = async () => {
    setStarting(true);
    try {
      const data = await api.post<{ session: FocusSession }>("/api/focus", { plannedMinutes: 25 });
      setSession(data.session);
      setElapsed(0);
      setRunning(true);
      toast("Focus started — 25 minutes on the clock");
    } catch (err) {
      onError(err, "Failed to start focus");
    } finally {
      setStarting(false);
    }
  };

  const finish = async () => {
    if (!session) return;
    const minutes = Math.max(1, Math.round(elapsed / 60));
    try {
      const res = await api.post<{ pointsAwarded: number }>(`/api/focus/${session.id}/complete`, { actualMinutes: minutes });
      toast(`Focus complete: ${minutes} min logged (+${res.pointsAwarded} karma)`);
      setSession(null);
      onChanged();
    } catch (err) {
      onError(err, "Failed to complete focus session");
    }
  };

  const abandon = async () => {
    if (!session) return;
    try {
      await api.post(`/api/focus/${session.id}/abandon`);
      toast("Focus session abandoned", "info");
      setSession(null);
    } catch (err) {
      onError(err, "Failed to abandon focus session");
    }
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  const plannedSeconds = (session?.plannedMinutes ?? 25) * 60;
  const pct = session ? Math.min(100, Math.round((elapsed / plannedSeconds) * 100)) : 0;

  if (!session) {
    return (
      <div className="flex items-center justify-between border-b border-border-subtle bg-bg-rail px-4 py-2 sm:px-6">
        <p className="flex items-center gap-2 text-[13px] text-text-secondary">
          <TimerIcon size={16} />
          <span className="hidden sm:inline">Focus mode: pick a task and work in a timed sprint.</span>
          <span className="sm:hidden">Focus mode</span>
        </p>
        <Button size="sm" variant="secondary" onClick={() => void start()} loading={starting}>
          <PlayIcon size={13} /> Start 25-min focus
        </Button>
      </div>
    );
  }

  return (
    <div className="border-b border-border-subtle bg-accent/10 px-4 py-2.5 sm:px-6" role="timer" aria-label="Focus timer">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 text-sm font-semibold text-text-primary tabular-nums">
          <TimerIcon size={18} /> {mm}:{ss}
          <span className="text-xs font-normal text-text-muted">/ {session.plannedMinutes}:00</span>
        </span>
        <span className="min-w-0 flex-1 truncate text-sm text-text-secondary">
          {session.taskTitle ? `Focusing on “${session.taskTitle}”` : `Focusing as ${boot.user.name}`}
        </span>
        <Button size="sm" variant="secondary" onClick={() => setRunning((r) => !r)}>
          {running ? <PauseIcon size={13} /> : <PlayIcon size={13} />} {running ? "Pause" : "Resume"}
        </Button>
        <Button size="sm" onClick={() => void finish()}>Complete session</Button>
        <Button size="sm" variant="ghost" onClick={() => void abandon()}>Abandon</Button>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-bg-active" aria-hidden>
        <div className="h-full bg-accent transition-all duration-1000" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
