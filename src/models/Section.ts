import { models, model, type InferSchemaType, type Model } from "mongoose";
import { Schema } from "mongoose";

const sectionSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    order: { type: Number, default: 0 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

sectionSchema.index({ projectId: 1, order: 1 });

export type SectionDoc = InferSchemaType<typeof sectionSchema>;
export const Section: Model<SectionDoc> =
  (models.Section as Model<SectionDoc>) ?? model<SectionDoc>("Section", sectionSchema);
