import type { Recurrence } from "./recurrence";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  color: string;
  theme: "light" | "dark";
  karmaPoints: number;
  karmaLevel: string;
  karmaNext: string | null;
  karmaProgress: number;
  streak: number;
  createdAt: string;
}

export interface ProjectDTO {
  id: string;
  name: string;
  color: string;
  ownerId: string;
  memberIds: string[];
  isInbox: boolean;
  openCount: number;
}

export interface SectionDTO {
  id: string;
  projectId: string;
  name: string;
  order: number;
}

export interface LabelDTO {
  id: string;
  name: string;
  color: string;
}

export interface TaskDTO {
  id: string;
  title: string;
  description: string;
  projectId: string | null;
  sectionId: string | null;
  parentId: string | null;
  priority: number;
  dueAt: string | null;
  /** Simulated reminder offsets in minutes before dueAt (issue #1). */
  reminderOffsetsMinutes: number[];
  recurrence: Recurrence | null;
  labelIds: string[];
  labels: LabelDTO[];
  assigneeId: string | null;
  assignee: { id: string; name: string; color: string } | null;
  completedAt: string | null;
  subtaskTotal: number;
  subtaskDone: number;
  commentCount: number;
  createdAt: string;
}

export interface CommentDTO {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  authorColor: string;
  body: string;
  createdAt: string;
}

export interface BootstrapData {
  user: PublicUser;
  projects: ProjectDTO[];
  sections: SectionDTO[];
  labels: LabelDTO[];
  members: { id: string; name: string; email: string; color: string }[];
  /** Unread simulated reminder count (issue #1); materialized on bootstrap. */
  unreadNotifications: number;
}

/** Simulated in-app reminder notification (issue #1). */
export interface NotificationDTO {
  id: string;
  taskId: string;
  title: string;
  offsetMinutes: number;
  dueAt: string;
  remindAt: string;
  status: "unread" | "read" | "dismissed" | "snoozed";
  snoozedUntil: string | null;
  readAt: string | null;
  createdAt: string;
}
