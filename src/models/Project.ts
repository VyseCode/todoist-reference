import { models, model, type InferSchemaType, type Model } from "mongoose";
import { Schema } from "mongoose";

const projectSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    color: { type: String, default: "#246fe0" },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    memberIds: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    isInbox: { type: Boolean, default: false },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

projectSchema.index({ ownerId: 1, name: 1 });

export type ProjectDoc = InferSchemaType<typeof projectSchema>;
export const Project: Model<ProjectDoc> =
  (models.Project as Model<ProjectDoc>) ?? model<ProjectDoc>("Project", projectSchema);
