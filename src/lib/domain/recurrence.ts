export type RecurrenceFreq = "daily" | "weekly" | "monthly" | "custom";

export interface Recurrence {
  freq: RecurrenceFreq;
  interval: number;
  weekday?: number; // 0=Sunday … 6=Saturday, for weekly
}

export function describeRecurrence(r: Recurrence | null | undefined): string {
  if (!r) return "";
  switch (r.freq) {
    case "daily":
      return r.interval > 1 ? `Every ${r.interval} days` : "Every day";
    case "weekly": {
      const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const day = r.weekday !== undefined ? days[r.weekday] : "";
      return `Every ${r.interval > 1 ? `${r.interval} weeks` : "week"}${day ? ` on ${day}` : ""}`;
    }
    case "monthly":
      return r.interval > 1 ? `Every ${r.interval} months` : "Every month";
    case "custom":
      return "Custom repeat";
  }
}

/** Advance a due date by one recurrence step. Monthly clamps the day (31 → last day of month). */
export function advanceDate(due: Date, r: Recurrence): Date {
  const d = new Date(due);
  switch (r.freq) {
    case "daily":
      d.setDate(d.getDate() + r.interval);
      break;
    case "weekly": {
      d.setDate(d.getDate() + 7 * r.interval);
      if (r.weekday !== undefined) {
        let diff = (r.weekday - d.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        d.setDate(d.getDate() + diff);
      }
      break;
    }
    case "monthly": {
      const day = d.getDate();
      d.setMonth(d.getMonth() + r.interval);
      if (d.getDate() !== day) d.setDate(0); // clamped overflow
      break;
    }
    case "custom":
      d.setDate(d.getDate() + r.interval);
      break;
  }
  return d;
}
