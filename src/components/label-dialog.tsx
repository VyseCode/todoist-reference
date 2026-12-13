"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import type { BootstrapData } from "@/lib/domain/types";
import { PROJECT_COLORS } from "@/lib/domain/colors";
import { Button, Input } from "./ui/primitives";
import { Modal } from "./ui/overlays";
import { cn } from "./ui/cn";
import { TrashIcon } from "./icons";

interface Props {
  open: boolean;
  boot: BootstrapData;
  labelId?: string;
  onClose: () => void;
  onChanged: () => void;
  toast: (msg: string, kind?: "success" | "error" | "info") => void;
  onError: (err: unknown, fallback?: string) => void;
}

export function LabelDialog(props: Props) {
  const key = `${props.open ? "open" : "closed"}:${props.labelId ?? "new"}`;
  return <LabelDialogInner key={key} {...props} />;
}

function LabelDialogInner({ open, boot, labelId, onClose, onChanged, toast, onError }: Props) {
  const existing = labelId ? boot.labels.find((l) => l.id === labelId) : undefined;
  const [name, setName] = useState(existing?.name ?? "");
  const [color, setColor] = useState<string>(existing?.color ?? "#808080");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const save = async () => {
    if (!name.trim()) {
      setError("Label name is required");
      return;
    }
    setBusy(true);
    try {
      if (existing) {
        await api.patch(`/api/labels/${existing.id}`, { name: name.trim().toLowerCase(), color });
        toast("Label updated");
      } else {
        await api.post("/api/labels", { name: name.trim().toLowerCase(), color });
        toast("Label created");
      }
      onChanged();
      onClose();
    } catch (err) {
      onError(err, "Failed to save label");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    setBusy(true);
    try {
      await api.del(`/api/labels/${existing.id}`);
      toast("Label deleted");
      onChanged();
      onClose();
    } catch (err) {
      onError(err, "Failed to delete label");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={existing ? "Edit label" : "New label"}>
      <div className="flex flex-col gap-4">
        <Input label="Name" name="label-name" value={name} onChange={(e) => setName(e.target.value)} error={error} placeholder="e.g. errands" hint="Labels are lowercase; use @name when quick-adding tasks." autoFocus />
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-text-secondary">Color</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Label color">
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
        <div className="flex items-center justify-between pt-1">
          {existing ? (
            <Button variant="danger" size="sm" onClick={() => void remove()} loading={busy}>
              <TrashIcon size={14} /> Delete label
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={() => void save()} loading={busy}>{existing ? "Save changes" : "Add label"}</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
