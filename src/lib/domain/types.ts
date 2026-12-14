import type { Recurrence } from "./recurrence";
import type { BlockerRef } from "./dependencies";

export type { BlockerRef };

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
  /** Blocked-by dependency ids (issue #2). */
  blockedByIds: string[];
  /** Hydrated blockers with completion state (issue #2). */
  blockers: BlockerRef[];
  blockedByCount: number;
  /** Blockers not yet completed; >0 means this task is blocked. */
  blockedIncompleteCount: number;
  priority: number;
  dueAt: string | null;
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
  /** Lightweight owner task list for the dependency picker (issue #2). */
  dependencyTasks: { id: string; title: string; completedAt: string | null }[];
}
