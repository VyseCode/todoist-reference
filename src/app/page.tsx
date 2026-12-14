"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiClientError } from "@/lib/api-client";
import type { BootstrapData, PublicUser } from "@/lib/domain/types";
import { Sidebar } from "@/components/sidebar";
import { TaskListView } from "@/components/task-list-view";
import { TaskDetailPanel } from "@/components/task-detail-panel";
import { FocusBar } from "@/components/focus-bar";
import { WeeklyReview } from "@/components/weekly-review";
import { ActivityPanel } from "@/components/activity-panel";
import { SettingsDialog } from "@/components/settings-dialog";
import { ProjectDialog } from "@/components/project-dialog";
import { LabelDialog } from "@/components/label-dialog";
import { ShortcutsHelp } from "@/components/shortcuts-help";
import { NotificationsPanel } from "@/components/notifications-panel";
import { Toasts, type ToastItem } from "@/components/ui/overlays";
import { Skeleton } from "@/components/ui/primitives";
import { MenuIcon } from "@/components/icons";
import type { View } from "@/lib/domain/view";

export default function HomePage() {
  const router = useRouter();
  const [boot, setBoot] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>({ kind: "inbox" });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectDialog, setProjectDialog] = useState<{ open: boolean; projectId?: string }>({ open: false });
  const [labelDialog, setLabelDialog] = useState<{ open: boolean; labelId?: string }>({ open: false });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const toastId = useRef(0);

  const toast = useCallback((message: string, kind: ToastItem["kind"] = "success") => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, kind, message }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const handleError = useCallback(
    (err: unknown, fallback = "Something went wrong") => {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push("/login");
        return;
      }
      toast(err instanceof Error ? err.message : fallback, "error");
    },
    [router, toast],
  );

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await api.get<BootstrapData>("/api/bootstrap");
      setBoot(data);
      document.documentElement.dataset.theme = data.user.theme;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) router.push("/login");
      else handleError(err, "Failed to load your workspace");
    } finally {
      setLoading(false);
    }
  }, [handleError, router]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadBootstrap(), 0);
    return () => window.clearTimeout(t);
  }, [loadBootstrap]);

  const refresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
    void loadBootstrap();
  }, [loadBootstrap]);

  const updateUser = useCallback((user: PublicUser) => {
    setBoot((b) => (b ? { ...b, user } : b));
    document.documentElement.dataset.theme = user.theme;
  }, []);

  // Keyboard-first navigation (creative enhancement)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable;
      if (e.key === "Escape") {
        setSelectedTaskId(null);
        setShortcutsOpen(false);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "q") {
        e.preventDefault();
        document.getElementById("quick-add-input")?.focus();
      } else if (e.key === "/") {
        e.preventDefault();
        document.getElementById("global-search")?.focus();
      } else if (e.key === "1") setView({ kind: "inbox" });
      else if (e.key === "2") setView({ kind: "today" });
      else if (e.key === "3") setView({ kind: "upcoming" });
      else if (e.key === "?") setShortcutsOpen(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  if (loading || !boot) {
    return (
      <div className="flex h-screen">
        <div className="hidden w-[280px] shrink-0 flex-col gap-3 bg-bg-rail p-4 md:flex">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-9 w-full" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="flex-1 p-6">
          <Skeleton className="mb-4 h-9 w-48" />
          <Skeleton className="mb-6 h-11 w-full max-w-xl" />
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="mb-2 h-11 w-full max-w-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-bg-app">
      {/* Mobile sidebar drawer */}
      {sidebarOpen ? (
        <button aria-label="Close sidebar" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      ) : null}
      <div
        className={
          "fixed inset-y-0 left-0 z-40 w-[280px] shrink-0 transition-transform lg:static lg:translate-x-0 " +
          (sidebarOpen ? "translate-x-0" : "-translate-x-full")
        }
      >
        <Sidebar
          boot={boot}
          view={view}
          onNavigate={(v) => {
            setView(v);
            setSidebarOpen(false);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onNewProject={() => setProjectDialog({ open: true })}
          onEditProject={(id) => setProjectDialog({ open: true, projectId: id })}
          onNewLabel={() => setLabelDialog({ open: true })}
          onEditLabel={(id) => setLabelDialog({ open: true, labelId: id })}
          onShowShortcuts={() => setShortcutsOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onUserUpdated={updateUser}
          toast={toast}
          onError={handleError}
        />
      </div>

      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-border-subtle px-3 py-2 lg:hidden">
          <button
            aria-label="Open sidebar"
            onClick={() => setSidebarOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-text-secondary hover:bg-bg-hover"
          >
            <MenuIcon size={20} />
          </button>
          <span className="text-sm font-semibold">Donezo</span>
        </div>

        <FocusBar boot={boot} toast={toast} onError={handleError} onChanged={refresh} />

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          {view.kind === "weekly" ? (
            <WeeklyReview toast={toast} onError={handleError} />
          ) : view.kind === "activity" ? (
            <ActivityPanel />
          ) : (
            <TaskListView
              key={`${view.kind}-${"id" in view ? String(view.id) : ""}-${refreshKey}`}
              boot={boot}
              view={view}
              onSelectTask={setSelectedTaskId}
              onChanged={refresh}
              toast={toast}
              onError={handleError}
            />
          )}
        </div>

        {selectedTaskId ? (
          <TaskDetailPanel
            key={selectedTaskId}
            boot={boot}
            taskId={selectedTaskId}
            onClose={() => setSelectedTaskId(null)}
            onChanged={refresh}
            toast={toast}
            onError={handleError}
          />
        ) : null}
      </main>

      <SettingsDialog
        open={settingsOpen}
        boot={boot}
        onClose={() => setSettingsOpen(false)}
        onUserUpdated={updateUser}
        toast={toast}
        onError={handleError}
      />
      <ProjectDialog
        open={projectDialog.open}
        boot={boot}
        projectId={projectDialog.projectId}
        onClose={() => setProjectDialog({ open: false })}
        onChanged={refresh}
        toast={toast}
        onError={handleError}
      />
      <LabelDialog
        open={labelDialog.open}
        boot={boot}
        labelId={labelDialog.labelId}
        onClose={() => setLabelDialog({ open: false })}
        onChanged={refresh}
        toast={toast}
        onError={handleError}
      />
      <ShortcutsHelp open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <NotificationsPanel
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        onOpenTask={(taskId) => {
          setNotificationsOpen(false);
          setSelectedTaskId(taskId);
        }}
        onChanged={refresh}
        toast={toast}
        onError={handleError}
      />
      <Toasts toasts={toasts} />
    </div>
  );
}
