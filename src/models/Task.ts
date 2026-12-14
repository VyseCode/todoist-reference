import { models, model, type InferSchemaType, type Model } from "mongoose";
import { Schema } from "mongoose";

const recurrenceSchema = new Schema(
  {
    freq: { type: String, enum: ["daily", "weekly", "monthly", "custom"], required: true },
    interval: { type: Number, default: 1, min: 1, max: 365 },
    weekday: { type: Number, min: 0, max: 6 },
  },
  { _id: false },
);

const taskSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 500 },
    description: { type: String, default: "", maxlength: 5000 },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", default: null, index: true },
    sectionId: { type: Schema.Types.ObjectId, ref: "Section", default: null },
    parentId: { type: Schema.Types.ObjectId, ref: "Task", default: null, index: true },
    // Blocked-by dependencies (issue #2): same-owner tasks that must complete first.
    blockedByIds: { type: [{ type: Schema.Types.ObjectId, ref: "Task" }], default: [] },
    priority: { type: Number, enum: [1, 2, 3, 4], default: 4 },
    dueAt: { type: Date, default: null, index: true },
    recurrence: { type: recurrenceSchema, default: null },
    labelIds: { type: [{ type: Schema.Types.ObjectId, ref: "Label" }], default: [] },
    assigneeId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    completedAt: { type: Date, default: null, index: true },
    order: { type: Number, default: 0 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

taskSchema.index({ ownerId: 1, completedAt: 1, dueAt: 1, _id: -1 });
taskSchema.index({ ownerId: 1, projectId: 1, completedAt: 1, order: 1 });
taskSchema.index({ ownerId: 1, dueAt: 1, completedAt: 1 });
taskSchema.index({ title: "text" });

export type TaskDoc = InferSchemaType<typeof taskSchema>;
export const Task: Model<TaskDoc> =
  (models.Task as Model<TaskDoc>) ?? model<TaskDoc>("Task", taskSchema);
