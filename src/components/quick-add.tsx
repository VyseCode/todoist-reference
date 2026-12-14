"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import type { ParsedQuickAdd } from "@/lib/domain/nlparse";
import { describeRecurrence } from "@/lib/domain/recurrence";
import { cn } from "./ui/cn";
import { Badge } from "./ui/primitives";
import { BellIcon, CalendarIcon, FlagIcon, PlusIcon, RepeatIcon, SparkleIcon, TagIcon } from "./icons";
import { priorityColor } from "./task-row";

interface Props {
  onCreate: (parsed: ParsedQuickAdd, raw: string) => Promise<void>;
  placeholder?: string;
  autoFocusKey?: number;
}

/**
 * Creative enhancement: keyboard-first quick-add with live NL parsing preview.
 * Typing "Call Sam tomorrow at 9am p1 @work every Monday" shows structured
 * chips before you press Enter.
 */
export function QuickAdd({ onCreate, placeholder = "Add a task… try “Call Sam tomorrow at 9am p1 @work”", autoFocusKey }: Props) {
  const [value, setValue] = useState("");
  const [parsed, setParsed] = useState<ParsedQuickAdd | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounce = useRef<number | null>(null);

  useEffect(() => {
    if (autoFocusKey) inputRef.current?.focus();
  }, [autoFocusKey]);

  const scheduleParse = (text: string) => {
    if (debounce.current) window.clearTimeout(debounce.current);
    if (text.trim().length < 3) {
      setParsed(null);
      return;
    }
    debounce.current = window.setTimeout(async () => {
      try {
        const result = await api.post<ParsedQuickAdd>("/api/parse", { text });
        setParsed(result);
      } catch {
        setParsed(null);
      }
    }, 180);
  };

  const submit = async () => {
    const raw = value.trim();
    if (!raw || busy) return;
    setBusy(true);
    try {
      const finalParsed = parsed ?? (await api.post<ParsedQuickAdd>("/api/parse", { text: raw }));
      await onCreate(finalParsed, raw);
      setValue("");
      setParsed(null);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="mb-5">
      <div
        className={cn(
          "flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-input px-3 transition-shadow focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20",
          busy && "opacity-60",
        )}
      >
        <span className="text-accent">
          <PlusIcon size={18} />
        </span>
        <input
          ref={inputRef}
          id="quick-add-input"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            scheduleParse(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void submit();
          }}
          placeholder={placeholder}
          aria-label="Add a task"
          className="h-11 flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
        />
        <span className="hidden items-center gap-1 text-[11px] text-text-muted sm:flex">
          <SparkleIcon size={13} /> NL parsing on
        </span>
      </div>

      {parsed && value.trim() ? (
        <div className="anim-fade-in mt-2 flex flex-wrap items-center gap-1.5 px-1" aria-live="polite">
          <span className="text-xs text-text-muted">Will create:</span>
          <span className="max-w-56 truncate text-xs font-medium text-text-primary">“{parsed.title}”</span>
          {parsed.dueAt ? (
            <Badge color="var(--p3)">
              <CalendarIcon size={11} /> {new Date(parsed.dueAt).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </Badge>
          ) : null}
          {parsed.priority < 4 ? (
            <Badge color={priorityColor(parsed.priority)}>
              <FlagIcon size={11} /> P{parsed.priority}
            </Badge>
          ) : null}
          {parsed.recurrence ? (
            <Badge color="var(--text-secondary)">
              <RepeatIcon size={11} /> {describeRecurrence(parsed.recurrence)}
            </Badge>
          ) : null}
          {parsed.labels.map((l) => (
            <Badge key={l} color="var(--text-secondary)">
              <TagIcon size={11} /> @{l}
            </Badge>
          ))}
          {(parsed.reminderOffsetsMinutes ?? []).map((m) => (
            <Badge key={m} color="var(--text-secondary)">
              <BellIcon size={11} /> remind {m === 0 ? "at due" : m < 60 ? `${m}m` : m < 1440 ? `${m / 60}h` : `${m / 1440}d`}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}
