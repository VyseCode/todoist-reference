"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import type { BootstrapData, PublicUser } from "@/lib/domain/types";
import type { View } from "@/lib/domain/view";
import { cn } from "./ui/cn";
import { Avatar, IconButton } from "./ui/primitives";
import { Menu, MenuItem } from "./ui/overlays";
import {
  ActivityIcon, BellIcon, ChartIcon, ChevronDownIcon, CompletedIcon, FlagIcon, FlameIcon,
  HashIcon, InboxIcon, KeyboardIcon, LogoMark, LogoutIcon, PlusIcon, SearchIcon,
  SettingsIcon, TagIcon, TodayIcon, UpcomingIcon,
} from "./icons";

interface Props {
  boot: BootstrapData;
  view: View;
  onNavigate: (v: View) => void;
  onOpenSettings: () => void;
  onNewProject: () => void;
  onEditProject: (id: string) => void;
  onNewLabel: () => void;
  onEditLabel: (id: string) => void;
  onShowShortcuts: () => void;
  onOpenNotifications: () => void;
  onUserUpdated: (u: PublicUser) => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
  onError: (err: unknown, fallback?: string) => void;
}

function NavRow({
  active,
  onClick,
  icon,
  label,
  count,
  kbd,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count?: number;
  kbd?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors",
        active ? "bg-bg-active font-semibold text-text-primary" : "text-text-secondary hover:bg-bg-hover hover:text-text-primary",
      )}
    >
      <span className={active ? "text-accent" : "text-text-muted group-hover:text-text-secondary"}>{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && count > 0 ? <span className="text-xs text-text-muted">{count}</span> : null}
      {kbd ? <span className="text-[10px] text-text-muted opacity-0 group-hover:opacity-100">{kbd}</span> : null}
    </button>
  );
}

export function Sidebar(props: Props) {
  const { boot, view } = props;
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [labelsOpen, setLabelsOpen] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(true);

  const isActive = (kind: View["kind"], id?: string) =>
    view.kind === kind && (id === undefined || ("id" in view && String(view.id) === id));

  const logout = async () => {
    try {
      await api.post("/api/auth/logout");
      router.push("/login");
    } catch (err) {
      props.onError(err, "Failed to log out");
    }
  };

  const submitSearch = () => {
    const q = query.trim();
    if (q.length >= 2) props.onNavigate({ kind: "search", q });
  };

  const user = boot.user;

  return (
    <aside className="flex h-full w-[280px] flex-col bg-bg-rail" aria-label="Sidebar">
      <div className="flex items-center gap-2 px-4 pt-4 pb-2">
        <LogoMark size={26} />
        <span className="flex-1 text-[17px] font-bold tracking-tight text-text-primary">Donezo</span>
        <button
          onClick={props.onOpenNotifications}
          aria-label={boot.unreadNotifications > 0 ? `Notifications, ${boot.unreadNotifications} unread` : "Notifications"}
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
        >
          <BellIcon size={18} />
          {boot.unreadNotifications > 0 ? (
            <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
              {boot.unreadNotifications > 9 ? "9+" : boot.unreadNotifications}
            </span>
          ) : null}
        </button>
      </div>

      <div className="px-3 pb-2">
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-text-muted">
            <SearchIcon size={16} />
          </span>
          <input
            id="global-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitSearch();
            }}
            placeholder="Search tasks…"
            aria-label="Search tasks"
            className="h-9 w-full rounded-md border border-transparent bg-bg-hover pr-3 pl-8 text-sm text-text-primary placeholder:text-text-muted focus:border-border-strong focus:bg-bg-input focus:outline-none"
          />
        </div>
      </div>

      <nav className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-3" aria-label="Main">
        <div className="flex flex-col gap-0.5">
          <NavRow active={isActive("inbox")} onClick={() => props.onNavigate({ kind: "inbox" })} icon={<InboxIcon size={18} />} label="Inbox" kbd="1" />
          <NavRow active={isActive("today")} onClick={() => props.onNavigate({ kind: "today" })} icon={<TodayIcon size={18} />} label="Today" kbd="2" />
          <NavRow active={isActive("upcoming")} onClick={() => props.onNavigate({ kind: "upcoming" })} icon={<UpcomingIcon size={18} />} label="Upcoming" kbd="3" />
          <NavRow active={isActive("completed")} onClick={() => props.onNavigate({ kind: "completed" })} icon={<CompletedIcon size={18} />} label="Completed" />
          <NavRow active={isActive("weekly")} onClick={() => props.onNavigate({ kind: "weekly" })} icon={<ChartIcon size={18} />} label="Weekly review" />
          <NavRow active={isActive("activity")} onClick={() => props.onNavigate({ kind: "activity" })} icon={<ActivityIcon size={18} />} label="Activity" />
        </div>

        {/* Karma card */}
        <div className="mt-4 rounded-lg border border-border-subtle bg-bg-panel p-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-text-primary">{user.karmaLevel}</span>
            <span className="flex items-center gap-1 text-[13px] font-medium text-p2">
              <FlameIcon size={15} /> {user.streak} day{user.streak === 1 ? "" : "s"}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-active" role="progressbar" aria-valuenow={Math.round(user.karmaProgress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Karma progress">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.round(user.karmaProgress * 100)}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-text-muted">
            {user.karmaPoints} points{user.karmaNext ? ` · next: ${user.karmaNext}` : " · max level"}
          </p>
        </div>

        {/* Projects */}
        <div className="mt-5">
          <div className="flex items-center justify-between px-2.5">
            <button onClick={() => setProjectsOpen((o) => !o)} aria-expanded={projectsOpen} className="flex items-center gap-1 text-[13px] font-semibold text-text-secondary hover:text-text-primary">
              <span className={cn("transition-transform", !projectsOpen && "-rotate-90")}><ChevronDownIcon size={14} /></span>
              My projects
            </button>
            <IconButton label="Add project" onClick={props.onNewProject} className="h-6 w-6">
              <PlusIcon size={15} />
            </IconButton>
          </div>
          {projectsOpen ? (
            <div className="mt-1 flex flex-col gap-0.5">
              {boot.projects.map((p) => (
                <div key={p.id} className="group flex items-center">
                  <button
                    onClick={() => props.onNavigate({ kind: "project", id: p.id })}
                    aria-current={isActive("project", p.id) ? "page" : undefined}
                    className={cn(
                      "flex h-8 flex-1 items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors",
                      isActive("project", p.id) ? "bg-bg-active font-semibold text-text-primary" : "text-text-secondary hover:bg-bg-hover hover:text-text-primary",
                    )}
                  >
                    <HashIcon size={16} />
                    <span className="flex-1 truncate" style={{ color: p.color }}>{p.name}</span>
                    {p.openCount > 0 ? <span className="text-xs text-text-muted">{p.openCount}</span> : null}
                  </button>
                  <button
                    aria-label={`Edit project ${p.name}`}
                    onClick={() => props.onEditProject(p.id)}
                    className="mr-1 hidden h-6 w-6 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary group-hover:inline-flex"
                  >
                    <SettingsIcon size={13} />
                  </button>
                </div>
              ))}
              {boot.projects.length === 0 ? <p className="px-2.5 py-1 text-[13px] text-text-muted">No projects yet</p> : null}
            </div>
          ) : null}
        </div>

        {/* Filters */}
        <div className="mt-4">
          <button onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} className="flex items-center gap-1 px-2.5 text-[13px] font-semibold text-text-secondary hover:text-text-primary">
            <span className={cn("transition-transform", !filtersOpen && "-rotate-90")}><ChevronDownIcon size={14} /></span>
            Filters
          </button>
          {filtersOpen ? (
            <div className="mt-1 flex flex-col gap-0.5">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  onClick={() => props.onNavigate({ kind: "priority", id: n })}
                  aria-current={isActive("priority", String(n)) ? "page" : undefined}
                  className={cn(
                    "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors",
                    isActive("priority", String(n)) ? "bg-bg-active font-semibold text-text-primary" : "text-text-secondary hover:bg-bg-hover hover:text-text-primary",
                  )}
                >
                  <FlagIcon size={15} />
                  <span style={{ color: `var(--p${n})` }}>Priority {n}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Labels */}
        <div className="mt-4">
          <div className="flex items-center justify-between px-2.5">
            <button onClick={() => setLabelsOpen((o) => !o)} aria-expanded={labelsOpen} className="flex items-center gap-1 text-[13px] font-semibold text-text-secondary hover:text-text-primary">
              <span className={cn("transition-transform", !labelsOpen && "-rotate-90")}><ChevronDownIcon size={14} /></span>
              Labels
            </button>
            <IconButton label="Add label" onClick={props.onNewLabel} className="h-6 w-6">
              <PlusIcon size={15} />
            </IconButton>
          </div>
          {labelsOpen ? (
            <div className="mt-1 flex flex-col gap-0.5">
              {boot.labels.map((l) => (
                <div key={l.id} className="group flex items-center">
                  <button
                    onClick={() => props.onNavigate({ kind: "label", id: l.id })}
                    aria-current={isActive("label", l.id) ? "page" : undefined}
                    className={cn(
                      "flex h-8 flex-1 items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors",
                      isActive("label", l.id) ? "bg-bg-active font-semibold text-text-primary" : "text-text-secondary hover:bg-bg-hover hover:text-text-primary",
                    )}
                  >
                    <TagIcon size={15} />
                    <span className="flex-1 truncate" style={{ color: l.color }}>{l.name}</span>
                  </button>
                  <button
                    aria-label={`Edit label ${l.name}`}
                    onClick={() => props.onEditLabel(l.id)}
                    className="mr-1 hidden h-6 w-6 items-center justify-center rounded text-text-muted hover:bg-bg-hover hover:text-text-primary group-hover:inline-flex"
                  >
                    <SettingsIcon size={13} />
                  </button>
                </div>
              ))}
              {boot.labels.length === 0 ? <p className="px-2.5 py-1 text-[13px] text-text-muted">No labels yet</p> : null}
            </div>
          ) : null}
        </div>
      </nav>

      {/* User row */}
      <div className="border-t border-border-subtle px-3 py-2.5">
        <Menu
          open={userMenuOpen}
          onClose={() => setUserMenuOpen(false)}
          align="left"
          anchor={
            <button
              onClick={() => setUserMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-bg-hover"
            >
              <Avatar name={user.name} color={user.color} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-text-primary">{user.name}</span>
                <span className="block truncate text-xs text-text-muted">{user.email}</span>
              </span>
              <ChevronDownIcon size={16} />
            </button>
          }
        >
          <MenuItem onClick={() => { setUserMenuOpen(false); props.onOpenSettings(); }}>
            <SettingsIcon size={16} /> Settings
          </MenuItem>
          <MenuItem onClick={() => { setUserMenuOpen(false); props.onShowShortcuts(); }}>
            <KeyboardIcon size={16} /> Keyboard shortcuts
          </MenuItem>
          <MenuItem danger onClick={() => void logout()}>
            <LogoutIcon size={16} /> Log out
          </MenuItem>
        </Menu>
      </div>
    </aside>
  );
}
