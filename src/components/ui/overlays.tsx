"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "./cn";
import { CloseIcon } from "../icons";

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input,button,select,textarea")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close dialog" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        ref={ref}
        className={cn(
          "anim-fade-in relative max-h-[90vh] w-full overflow-y-auto rounded-lg bg-bg-panel shadow-[var(--shadow-modal)]",
          wide ? "max-w-2xl" : "max-w-md",
        )}
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
          <h2 className="text-base font-semibold text-text-primary">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-text-secondary hover:bg-bg-hover hover:text-text-primary"
          >
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function Menu({
  open,
  onClose,
  anchor,
  children,
  align = "left",
}: {
  open: boolean;
  onClose: () => void;
  anchor: ReactNode;
  children: ReactNode;
  align?: "left" | "right";
}) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <div ref={wrapRef} className="relative inline-flex">
      {anchor}
      {open ? (
        <div
          role="menu"
          className={cn(
            "anim-fade-in absolute top-full z-40 mt-1 min-w-44 rounded-md bg-bg-panel py-1 shadow-[var(--shadow-menu)]",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function MenuItem({
  onClick,
  danger,
  children,
}: {
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors",
        danger ? "text-danger hover:bg-danger/10" : "text-text-primary hover:bg-bg-hover",
      )}
    >
      {children}
    </button>
  );
}

export interface ToastItem {
  id: number;
  kind: "success" | "error" | "info";
  message: string;
}

export function Toasts({ toasts }: { toasts: ToastItem[] }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cn(
            "anim-fade-in pointer-events-auto rounded-md px-4 py-2.5 text-sm font-medium text-white shadow-[var(--shadow-menu)]",
            t.kind === "error" ? "bg-danger" : t.kind === "success" ? "bg-success" : "bg-text-primary",
          )}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
