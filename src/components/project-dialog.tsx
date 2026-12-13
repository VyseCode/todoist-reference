"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import type { BootstrapData } from "@/lib/domain/types";
import { PROJECT_COLORS } from "@/lib/domain/colors";
import { Button, Input } from "./ui/primitives";
import { Modal } from "./ui/overlays";
import { cn } from "./ui/cn";
import { HashIcon, TrashIcon, UsersIcon } from "./icons";

interface Props {
  open: boolean;
  boot: BootstrapData;
  projectId?: string;
  onClose: () => void;
  onChanged: () => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
  onError: (err: unknown, fallback?: string) => void;
}

export function ProjectDialog(props: Props) {
  // Remount per open/project so local state initializes from props without effects.
  const key = `${props.open ? "open" : "closed"}:${props.projectId ?? "new"}`;
  return <ProjectDialogInner key={key} {...props} />;
}

function ProjectDialogInner({ open, boot, projectId, onClose, onChanged, toast, onError }: Props) {
  const existing = projectId ? boot.projects.find((p) => p.id === projectId) : undefined;
  const [name, setName] = useState(existing?.name ?? "");
  const [color, setColor] = useState<string>(existing?.color ?? PROJECT_COLORS[7]);
  const [memberEmail, setMemberEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const save = async () => {
    if (!name.trim()) {
      setError("Project name is required");
      return;
    }
    setBusy(true);
    try {
      if (existing) {
        await api.patch(`/api/projects/${existing.id}`, { name: name.trim(), color });
        toast("Project updated");
      } else {
        await api.post("/api/projects", { name: name.trim(), color });
        toast("Project created");
      }
      onChanged();
      onClose();
    } catch (err) {
      onError(err, "Failed to save project");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    setBusy(true);
    try {
      await api.del(`/api/projects/${existing.id}`);
      toast("Project deleted");
      onChanged();
      onClose();
    } catch (err) {
      onError(err, "Failed to delete project");
    } finally {
      setBusy(false);
    }
  };

  const addMember = async () => {
    if (!existing || !memberEmail.trim()) return;
    setBusy(true);
    try {
      const res = await api.post<{ member: { name: string } }>(`/api/projects/${existing.id}/members`, { email: memberEmail.trim() });
      toast(`${res.member.name} added to the project (simulated invite)`);
      setMemberEmail("");
      onChanged();
    } catch (err) {
      onError(err, "Failed to add member");
    } finally {
      setBusy(false);
    }
  };

  const memberNames = existing
    ? boot.members.filter((m) => existing.memberIds.includes(m.id) || m.id === existing.ownerId)
    : [];

  return (
    <Modal open={open} onClose={onClose} title={existing ? "Edit project" : "New project"}>
      <div className="flex flex-col gap-4">
        <Input label="Name" name="project-name" value={name} onChange={(e) => setName(e.target.value)} error={error} placeholder="e.g. Home renovation" autoFocus />
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-text-secondary">Color</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Project color">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                role="radio"
                aria-checked={color === c}
                aria-label={`Color ${c}`}
                onClick={() => setColor(c)}
                className={cn("h-7 w-7 rounded-full transition-transform hover:scale-110", color === c && "ring-2 ring-text-primary ring-offset-2 ring-offset-bg-panel")}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>

        {existing ? (
          <div>
            <span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-text-secondary">
              <UsersIcon size={15} /> Members (simulated)
            </span>
            <ul className="mb-2 flex flex-col gap-1">
              {memberNames.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-sm text-text-primary">
                  <HashIcon size={13} /> {m.name} <span className="text-xs text-text-muted">{m.email}</span>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <input
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="teammate@example.test"
                aria-label="Member email"
                className="h-9 flex-1 rounded-md border border-border-subtle bg-bg-input px-3 text-sm focus:border-accent focus:outline-none"
              />
              <Button size="sm" variant="secondary" onClick={() => void addMember()} disabled={!memberEmail.trim() || busy}>
                Add member
              </Button>
            </div>
            <p className="mt-1 text-xs text-text-muted">Invites are simulated: add any registered Donezo user by email.</p>
          </div>
        ) : null}

        <div className="flex items-center justify-between pt-1">
          {existing ? (
            <Button variant="danger" size="sm" onClick={() => void remove()} loading={busy}>
              <TrashIcon size={14} /> Delete project
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={() => void save()} loading={busy}>{existing ? "Save changes" : "Add project"}</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
