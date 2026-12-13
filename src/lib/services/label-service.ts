import { Types } from "mongoose";
import { connectDB } from "../db";
import { Label } from "@/models/Label";
import { Task } from "@/models/Task";
import { conflict, notFound } from "../errors";
import { publish } from "../events";
import type { LabelDTO } from "../domain/types";

type LabelLean = { _id: Types.ObjectId; name: string; color: string };

const toDTO = (l: LabelLean): LabelDTO => ({ id: String(l._id), name: l.name, color: l.color });

export async function listLabels(userId: string): Promise<LabelDTO[]> {
  await connectDB();
  const labels = await Label.find({ ownerId: userId }).sort({ name: 1 }).lean<LabelLean[]>();
  return labels.map(toDTO);
}

export async function createLabel(userId: string, name: string, color: string): Promise<LabelDTO> {
  await connectDB();
  const existing = await Label.findOne({ ownerId: userId, name }).select("_id").lean();
  if (existing) throw conflict("A label with this name already exists");
  const label = await Label.create({ ownerId: userId, name, color });
  publish({ type: "label.created", entity: "label", entityId: String(label._id), actorId: userId, occurredAt: new Date().toISOString() });
  return toDTO(label.toObject() as LabelLean);
}

export async function getOwnedLabel(userId: string, labelId: string): Promise<LabelLean> {
  await connectDB();
  const label = await Label.findOne({ _id: labelId, ownerId: userId }).lean<LabelLean | null>();
  if (!label) throw notFound("Label not found");
  return label;
}

export async function updateLabel(userId: string, labelId: string, patch: { name?: string; color?: string }): Promise<LabelDTO> {
  await getOwnedLabel(userId, labelId);
  await connectDB();
  if (patch.name) {
    const dup = await Label.findOne({ ownerId: userId, name: patch.name, _id: { $ne: labelId } }).select("_id").lean();
    if (dup) throw conflict("A label with this name already exists");
  }
  const updated = await Label.findByIdAndUpdate(labelId, { $set: patch }, { new: true }).lean<LabelLean>();
  return toDTO(updated!);
}

export async function deleteLabel(userId: string, labelId: string): Promise<void> {
  await getOwnedLabel(userId, labelId);
  await connectDB();
  await Task.updateMany({ ownerId: userId }, { $pull: { labelIds: labelId } });
  await Label.findByIdAndDelete(labelId);
  publish({ type: "label.deleted", entity: "label", entityId: labelId, actorId: userId, occurredAt: new Date().toISOString() });
}

/** Resolve label names to ids, creating missing labels (used by NL quick-add). */
export async function resolveLabelNames(userId: string, names: string[]): Promise<string[]> {
  if (!names.length) return [];
  await connectDB();
  const ids: string[] = [];
  for (const name of names) {
    const existing = await Label.findOne({ ownerId: userId, name }).select("_id").lean<{ _id: Types.ObjectId } | null>();
    if (existing) ids.push(String(existing._id));
    else {
      const created = await Label.create({ ownerId: userId, name, color: "#808080" });
      ids.push(String(created._id));
    }
  }
  return ids;
}
