"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import type { BootstrapData, PublicUser } from "@/lib/domain/types";
import { Button, Input } from "./ui/primitives";
import { Modal } from "./ui/overlays";
import { cn } from "./ui/cn";
import { FlameIcon } from "./icons";

interface Stats {
  open: number;
  completed: number;
  overdue: number;
  today: number;
  completionRate: number;
  focusMinutes: number;
  focusSessions: number;
  streak: number;
  activeDays: number;
}

interface Props {
  open: boolean;
  boot: BootstrapData;
  onClose: () => void;
  onUserUpdated: (u: PublicUser) => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
  onError: (err: unknown, fallback?: string) => void;
}

export function SettingsDialog(props: Props) {
  return <SettingsDialogInner key={props.open ? "open" : "closed"} {...props} />;
}

function SettingsDialogInner({ open, boot, onClose, onUserUpdated, toast, onError }: Props) {
  const [name, setName] = useState(boot.user.name);
  const [theme, setTheme] = useState<"light" | "dark">(boot.user.theme);
  const [stats, setStats] = useState<Stats | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get<Stats>("/api/stats");
        if (!cancelled) setStats(data);
      } catch {
        if (!cancelled) setStats(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, boot.user]);

  const save = async () => {
    setBusy(true);
    try {
      const res = await api.patch<{ user: PublicUser }>("/api/auth/me", { name: name.trim(), theme });
      onUserUpdated(res.user);
      toast("Settings saved");
      onClose();
    } catch (err) {
      onError(err, "Failed to save settings");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Settings" wide>
      <div className="flex flex-col gap-6">
        <section aria-label="Profile">
          <h3 className="mb-3 text-sm font-semibold text-text-primary">Profile</h3>
          <div className="flex flex-col gap-3">
            <Input label="Display name" name="settings-name" value={name} onChange={(e) => setName(e.target.value)} />
            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-text-secondary">Theme</span>
              <div className="flex gap-2" role="radiogroup" aria-label="Theme">
                {(["light", "dark"] as const).map((t) => (
                  <button
                    key={t}
                    role="radio"
                    aria-checked={theme === t}
                    onClick={() => setTheme(t)}
                    className={cn(
                      "h-9 flex-1 rounded-md border text-sm font-medium capitalize transition-colors",
                      theme === t ? "border-accent bg-accent/10 text-accent" : "border-border-subtle bg-bg-input text-text-secondary hover:bg-bg-hover",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-text-muted">Theme preference is stored on your profile (simulated sync).</p>
            </div>
          </div>
        </section>

        <section aria-label="Productivity stats">
          <h3 className="mb-3 text-sm font-semibold text-text-primary">Productivity</h3>
          {stats ? (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                ["Open tasks", String(stats.open)],
                ["Completed", String(stats.completed)],
                ["Overdue", String(stats.overdue)],
                ["Due today", String(stats.today)],
                ["Completion rate", `${stats.completionRate}%`],
                ["Active days", String(stats.activeDays)],
                ["Focus minutes", String(stats.focusMinutes)],
                ["Focus sessions", String(stats.focusSessions)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-md border border-border-subtle bg-bg-hover px-3 py-2.5">
                  <dt className="text-xs text-text-muted">{k}</dt>
                  <dd className="text-lg font-semibold text-text-primary">{v}</dd>
                </div>
              ))}
              <div className="rounded-md border border-border-subtle bg-bg-hover px-3 py-2.5">
                <dt className="text-xs text-text-muted">Streak</dt>
                <dd className="flex items-center gap-1 text-lg font-semibold text-text-primary">
                  <FlameIcon size={18} /> {stats.streak} days
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-text-muted">Loading stats…</p>
          )}
          <p className="mt-3 text-[13px] text-text-secondary">
            Karma level: <strong className="text-text-primary">{boot.user.karmaLevel}</strong> · {boot.user.karmaPoints} points
            {boot.user.karmaNext ? ` · next level: ${boot.user.karmaNext}` : " · top level reached"}
          </p>
        </section>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} loading={busy}>Save settings</Button>
        </div>
      </div>
    </Modal>
  );
}
