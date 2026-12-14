import { Types } from "mongoose";
import { connectDB } from "../db";
import { Notification } from "@/models/Notification";
import { Task } from "@/models/Task";
import { badRequest, notFound } from "../errors";
import { publish } from "../events";
import { dueReminders, notificationKey, snoozeUntil, type SnoozeWindow } from "../domain/reminders";
import type { NotificationDTO } from "../domain/types";

type NotificationLean = {
  _id: Types.ObjectId;
  taskId: Types.ObjectId;
  title: string;
  offsetMinutes: number;
  dueAt: Date;
  remindAt: Date;
  status: "unread" | "read" | "dismissed" | "snoozed";
  snoozedUntil: Date | null;
  readAt: Date | null;
  createdAt: Date;
};

const NOTIFICATION_FIELDS = "taskId title offsetMinutes dueAt remindAt status snoozedUntil readAt createdAt";

function toDTO(n: NotificationLean): NotificationDTO {
  return {
    id: String(n._id),
    taskId: String(n.taskId),
    title: n.title,
    offsetMinutes: n.offsetMinutes,
    dueAt: new Date(n.dueAt).toISOString(),
    remindAt: new Date(n.remindAt).toISOString(),
    status: n.status,
    snoozedUntil: n.snoozedUntil ? new Date(n.snoozedUntil).toISOString() : null,
    readAt: n.readAt ? new Date(n.readAt).toISOString() : null,
    createdAt: new Date(n.createdAt).toISOString(),
  };
}

/**
 * Materialize due reminders for the user (issue #1). Evaluated on bootstrap
 * and task-list requests — no background worker. Idempotent: the unique
 * `dedupeKey` (task + offset + due instant) guarantees exactly one
 * notification per offset no matter how often the app is opened.
 * Returns how many notifications were newly created.
 */
export async function materializeDueReminders(userId: string, now = new Date()): Promise<number> {
  await connectDB();
  const tasks = await Task.find({
    ownerId: userId,
    completedAt: null,
    dueAt: { $ne: null },
    reminderOffsetsMinutes: { $exists: true, $not: { $size: 0 } },
  })
    .select("_id title dueAt reminderOffsetsMinutes completedAt")
    .lean<{ _id: Types.ObjectId; title: string; dueAt: Date; reminderOffsetsMinutes: number[]; completedAt: Date | null }[]>();

  let created = 0;
  for (const task of tasks) {
    for (const due of dueReminders(task, now)) {
      const dedupeKey = notificationKey(String(task._id), due.offsetMinutes, task.dueAt);
      const existing = await Notification.findOne({ dedupeKey }).select("_id").lean();
      if (existing) continue;
      try {
        await Notification.create({
          userId,
          taskId: task._id,
          title: task.title,
          offsetMinutes: due.offsetMinutes,
          dueAt: task.dueAt,
          remindAt: due.remindAt,
          status: "unread",
          dedupeKey,
        });
        created += 1;
        publish({
          type: "notification.created",
          entity: "notification",
          entityId: dedupeKey,
          actorId: userId,
          occurredAt: now.toISOString(),
          payload: { taskId: String(task._id), offsetMinutes: due.offsetMinutes },
        });
      } catch (err) {
        // Unique-key race with a concurrent materialization: already exists.
        if ((err as { code?: number })?.code !== 11000) throw err;
      }
    }
  }
  return created;
}

/**
 * Cancel pending reminders for a task — on complete/reschedule/delete.
 * Covers unread, snoozed AND read rows: a reminder the user already saw
 * must not linger in the panel once its task completes or moves.
 */
export async function cancelPendingReminders(userId: string, taskId: string): Promise<void> {
  await connectDB();
  await Notification.updateMany(
    { userId, taskId, status: { $in: ["unread", "read", "snoozed"] } },
    { $set: { status: "dismissed", dismissedAt: new Date() } },
  );
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  await connectDB();
  return Notification.countDocuments({ userId, status: "unread" });
}

/**
 * List notifications for the panel. Snoozed rows whose snooze has elapsed
 * resurface as unread. `markReadOnOpen` flips unread → read (the panel
 * marks read on open, per issue #1) while still returning them this once.
 */
export async function listNotifications(userId: string, markReadOnOpen = true): Promise<NotificationDTO[]> {
  await connectDB();
  const now = new Date();
  await Notification.updateMany(
    { userId, status: "snoozed", snoozedUntil: { $lte: now } },
    { $set: { status: "unread", snoozedUntil: null } },
  );
  const rows = await Notification.find({ userId, status: { $in: ["unread", "read", "snoozed"] } })
    .select(NOTIFICATION_FIELDS)
    .sort({ remindAt: -1, _id: -1 })
    .limit(50)
    .lean<NotificationLean[]>();
  if (markReadOnOpen) {
    const unreadIds = rows.filter((r) => r.status === "unread").map((r) => r._id);
    if (unreadIds.length) {
      await Notification.updateMany(
        { _id: { $in: unreadIds }, userId, status: "unread" },
        { $set: { status: "read", readAt: now } },
      );
      for (const r of rows) {
        if (r.status === "unread") {
          r.status = "read";
          r.readAt = now;
        }
      }
    }
  }
  return rows.map(toDTO);
}

async function getOwnedNotification(userId: string, notificationId: string): Promise<NotificationLean> {
  await connectDB();
  const row = await Notification.findOne({ _id: notificationId, userId }).select(NOTIFICATION_FIELDS).lean<NotificationLean | null>();
  if (!row) throw notFound("Notification not found");
  return row;
}

export async function dismissNotification(userId: string, notificationId: string): Promise<NotificationDTO> {
  const row = await getOwnedNotification(userId, notificationId);
  if (row.status === "dismissed") throw badRequest("Notification is already dismissed");
  const now = new Date();
  const updated = await Notification.findByIdAndUpdate(
    notificationId,
    { $set: { status: "dismissed", dismissedAt: now, snoozedUntil: null } },
    { new: true },
  ).select(NOTIFICATION_FIELDS).lean<NotificationLean>();
  publish({ type: "notification.dismissed", entity: "notification", entityId: notificationId, actorId: userId, occurredAt: now.toISOString() });
  return toDTO(updated!);
}

export async function snoozeNotification(userId: string, notificationId: string, window: SnoozeWindow): Promise<NotificationDTO> {
  const row = await getOwnedNotification(userId, notificationId);
  if (row.status === "dismissed") throw badRequest("Cannot snooze a dismissed notification");
  const now = new Date();
  const until = snoozeUntil(window, now);
  const updated = await Notification.findByIdAndUpdate(
    notificationId,
    { $set: { status: "snoozed", snoozedUntil: until } },
    { new: true },
  ).select(NOTIFICATION_FIELDS).lean<NotificationLean>();
  publish({ type: "notification.snoozed", entity: "notification", entityId: notificationId, actorId: userId, occurredAt: now.toISOString(), payload: { until: until.toISOString() } });
  return toDTO(updated!);
}
