import { models, model, type InferSchemaType, type Model } from "mongoose";
import { Schema } from "mongoose";

const karmaEventSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    taskId: { type: Schema.Types.ObjectId, ref: "Task", default: null },
    points: { type: Number, required: true },
    reason: { type: String, enum: ["complete", "subtask", "focus"], default: "complete" },
    day: { type: String, required: true, index: true }, // YYYY-MM-DD (UTC)
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

karmaEventSchema.index({ userId: 1, createdAt: -1, _id: -1 });

export type KarmaEventDoc = InferSchemaType<typeof karmaEventSchema>;
export const KarmaEvent: Model<KarmaEventDoc> =
  (models.KarmaEvent as Model<KarmaEventDoc>) ?? model<KarmaEventDoc>("KarmaEvent", karmaEventSchema);
