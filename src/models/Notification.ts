import { models, model, type InferSchemaType, type Model } from "mongoose";
import { Schema } from "mongoose";

/**
 * Simulated in-app reminder delivery record (issue #1).
 * One row per (task, offset, due instant) — `dedupeKey` is unique so
 * materialization on every app open is idempotent. No push/email is sent;
 * the row simply surfaces in the notifications panel.
 */
const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    taskId: { type: Schema.Types.ObjectId, ref: "Task", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 500 },
    offsetMinutes: { type: Number, required: true, min: 0, max: 10080 },
    dueAt: { type: Date, required: true },
    remindAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ["unread", "read", "dismissed", "snoozed"],
      default: "unread",
      index: true,
    },
    snoozedUntil: { type: Date, default: null },
    readAt: { type: Date, default: null },
    dismissedAt: { type: Date, default: null },
    dedupeKey: { type: String, required: true, unique: true },
  },
  { timestamps: true, strict: true },
);

notificationSchema.index({ userId: 1, status: 1, remindAt: -1 });

export type NotificationDoc = InferSchemaType<typeof notificationSchema>;
export const Notification: Model<NotificationDoc> =
  (models.Notification as Model<NotificationDoc>) ?? model<NotificationDoc>("Notification", notificationSchema);
