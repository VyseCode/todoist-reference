export type View =
  | { kind: "inbox" }
  | { kind: "today" }
  | { kind: "upcoming" }
  | { kind: "completed" }
  | { kind: "weekly" }
  | { kind: "activity" }
  | { kind: "project"; id: string }
  | { kind: "label"; id: string }
  | { kind: "priority"; id: number }
  | { kind: "search"; q: string };

export function viewTitle(view: View, projectName?: string, labelName?: string): string {
  switch (view.kind) {
    case "inbox": return "Inbox";
    case "today": return "Today";
    case "upcoming": return "Upcoming";
    case "completed": return "Completed";
    case "weekly": return "Weekly review";
    case "activity": return "Activity";
    case "project": return projectName ?? "Project";
    case "label": return labelName ? `@${labelName}` : "Label";
    case "priority": return `Priority ${view.id}`;
    case "search": return `Search: ${view.q}`;
  }
}
