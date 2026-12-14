"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import type { NotificationDTO } from "@/lib/domain/types";
import { formatReminderOffset } from "@/lib/domain/reminders";
import { cn } from "./ui/cn";
import { Button, EmptyState, Skeleton } from "./ui/primitives";
import { BellIcon, CalendarIcon, ClockIcon } from "./icons";

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenTask: (taskId: string) => void;
  onChanged: () => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
  onError: (err: unknown, fallback?: string) => void;
}

/**
 * Simulated in-app reminders panel (issue #1). Listing marks unread rows
 * read server-side ("marks read on open"); dismiss/snooze act on the row.
 * No push/email delivery exists — reminders are materialized in-app only.
 */
export function NotificationsPanel({ open, onClose, onOpenTask, onChanged, toast, onError }: Props) {
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<{ notifications: NotificationDTO[] }>("/api/notifications");
      setItems(data.notifications);
    } catch (err) {
      onError(err, "Failed to load notifications");
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [open, load]);

  const dismiss = async (n: NotificationDTO) => {
    try {
      await api.post(`/api/notifications/${n.id}/dismiss`);
      setItems((xs) => xs.filter((x) => x.id !== n.id));
      toast("Reminder dismissed");
      onChanged();
    } catch (err) {
      onError(err, "Failed to dismiss reminder");
    }
  };

  const snooze = async (n: NotificationDTO, window: "1h" | "tomorrow9am") => {
    try {
      const res = await api.post<{ notification: NotificationDTO }>(`/api/notifications/${n.id}/snooze`, { window });
      setItems((xs) => xs.map((x) => (x.id === n.id ? res.notification : x)));
      toast(window === "1h" ? "Snoozed for 1 hour" : "Snoozed until tomorrow 9am");
      onChanged();
    } catch (err) {
      onError(err, "Failed to snooze reminder");
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16" role="dialog" aria-modal="true" aria-label="Notifications">
      <button aria-label="Close notifications" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="anim-fade-in relative max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-lg bg-bg-panel shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-text-primary">
            <BellIcon size={18} /> Reminders
          </h2>
          <span className="text-xs text-text-muted">Simulated in-app only</span>
        </div>
        <div className="px-5 py-4">
          {loading ? (
            <div className="flex flex-col gap-2" aria-label="Loading notifications">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<BellIcon size={40} />}
              title="No reminders yet"
              description="Set a reminder on a task (e.g. 30m before due) and it will appear here when it's time. Try quick-add: “Call Sam tomorrow at 9am remind 30m”."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={cn(
                    "rounded-md border border-border-subtle p-3",
                    n.status === "snoozed" && "opacity-70",
                  )}
                >
                  <button onClick={() => onOpenTask(n.taskId)} className="block w-full text-left" aria-label={`Open task ${n.title}`}>
                    <span className="flex items-center gap-2 text-sm font-medium text-text-primary">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", n.status === "unread" ? "bg-accent" : "bg-bg-active")} />
                      <span className="min-w-0 flex-1 truncate">{n.title}</span>
                      {n.status === "snoozed" ? <span className="text-xs text-text-muted">snoozed</span> : null}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-4 text-xs text-text-muted">
                      <span className="inline-flex items-center gap-1">
                        <BellIcon size={12} /> {formatReminderOffset(n.offsetMinutes)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarIcon size={12} /> Due {new Date(n.dueAt).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </span>
                      {n.status === "snoozed" && n.snoozedUntil ? (
                        <span className="inline-flex items-center gap-1">
                          <ClockIcon size={12} /> Until {new Date(n.snoozedUntil).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}
                        </span>
                      ) : null}
                    </span>
                  </button>
                  <div className="mt-2 flex flex-wrap gap-1.5 pl-4">
                    <Button size="sm" variant="secondary" onClick={() => void snooze(n, "1h")}>
                      <ClockIcon size={13} /> Snooze 1h
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => void snooze(n, "tomorrow9am")}>
                      Tomorrow 9am
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void dismiss(n)}>
                      Dismiss
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
