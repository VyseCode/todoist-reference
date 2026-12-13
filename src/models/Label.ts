import { models, model, type InferSchemaType, type Model } from "mongoose";
import { Schema } from "mongoose";

const labelSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, lowercase: true, maxlength: 40 },
    color: { type: String, default: "#808080" },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

labelSchema.index({ ownerId: 1, name: 1 }, { unique: true });

export type LabelDoc = InferSchemaType<typeof labelSchema>;
export const Label: Model<LabelDoc> =
  (models.Label as Model<LabelDoc>) ?? model<LabelDoc>("Label", labelSchema);
