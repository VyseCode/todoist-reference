import { models, model, type InferSchemaType, type Model } from "mongoose";
import { Schema } from "mongoose";

const focusSessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    taskId: { type: Schema.Types.ObjectId, ref: "Task", default: null },
    plannedMinutes: { type: Number, default: 25, min: 1, max: 240 },
    actualMinutes: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["active", "completed", "abandoned"], default: "active" },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

focusSessionSchema.index({ userId: 1, status: 1, startedAt: -1 });

export type FocusSessionDoc = InferSchemaType<typeof focusSessionSchema>;
export const FocusSession: Model<FocusSessionDoc> =
  (models.FocusSession as Model<FocusSessionDoc>) ?? model<FocusSessionDoc>("FocusSession", focusSessionSchema);
