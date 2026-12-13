import { Types } from "mongoose";
import { connectDB } from "../db";
import { Project } from "@/models/Project";
import { Section } from "@/models/Section";
import { Task } from "@/models/Task";
import { User } from "@/models/User";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { publish } from "../events";
import type { ProjectDTO, SectionDTO } from "../domain/types";

type ProjectLean = {
  _id: Types.ObjectId;
  name: string;
  color: string;
  ownerId: Types.ObjectId;
  memberIds: Types.ObjectId[];
  isInbox: boolean;
};

export function canAccessProject(p: ProjectLean, userId: string): boolean {
  return String(p.ownerId) === userId || p.memberIds.some((m) => String(m) === userId);
}

export async function getVisibleProject(projectId: string, userId: string): Promise<ProjectLean> {
  await connectDB();
  const project = await Project.findById(projectId).lean<ProjectLean | null>();
  if (!project || !canAccessProject(project, userId)) throw notFound("Project not found");
  return project;
}

export async function listProjects(userId: string): Promise<ProjectDTO[]> {
  await connectDB();
  const projects = await Project.find({
    $or: [{ ownerId: userId }, { memberIds: userId }],
  })
    .select("name color ownerId memberIds isInbox")
    .sort({ createdAt: 1, _id: 1 })
    .lean<ProjectLean[]>();

  const counts = await Task.aggregate([
    {
      $match: {
        projectId: { $in: projects.map((p) => p._id) },
        completedAt: null,
        parentId: null,
      },
    },
    { $group: { _id: "$projectId", n: { $sum: 1 } } },
  ]);

  const countMap = new Map(counts.map((c: { _id: Types.ObjectId; n: number }) => [String(c._id), c.n]));
  return projects.map((p) => ({
    id: String(p._id),
    name: p.name,
    color: p.color,
    ownerId: String(p.ownerId),
    memberIds: p.memberIds.map(String),
    isInbox: p.isInbox,
    openCount: countMap.get(String(p._id)) ?? 0,
  }));
}

export async function createProject(userId: string, name: string, color: string): Promise<ProjectDTO> {
  await connectDB();
  const project = await Project.create({ name, color, ownerId: userId });
  publish({ type: "project.created", entity: "project", entityId: String(project._id), actorId: userId, occurredAt: new Date().toISOString() });
  return {
    id: String(project._id),
    name: project.name,
    color: project.color,
    ownerId: String(project.ownerId),
    memberIds: [],
    isInbox: false,
    openCount: 0,
  };
}

export async function updateProject(userId: string, projectId: string, patch: { name?: string; color?: string }) {
  const project = await getVisibleProject(projectId, userId);
  if (String(project.ownerId) !== userId) throw forbidden("Only the project owner can edit this project");
  await connectDB();
  const updated = await Project.findByIdAndUpdate(projectId, { $set: patch }, { new: true }).lean<ProjectLean>();
  publish({ type: "project.updated", entity: "project", entityId: projectId, actorId: userId, occurredAt: new Date().toISOString() });
  return {
    id: String(updated!._id),
    name: updated!.name,
    color: updated!.color,
    ownerId: String(updated!.ownerId),
    memberIds: updated!.memberIds.map(String),
    isInbox: updated!.isInbox,
    openCount: 0,
  };
}

export async function deleteProject(userId: string, projectId: string): Promise<void> {
  const project = await getVisibleProject(projectId, userId);
  if (String(project.ownerId) !== userId) throw forbidden("Only the project owner can delete this project");
  await connectDB();
  const taskIds = await Task.find({ projectId }).select("_id").lean<{ _id: Types.ObjectId }[]>();
  const ids = taskIds.map((t) => t._id);
  await Task.deleteMany({ projectId });
  if (ids.length) {
    const { Comment } = await import("@/models/Comment");
    await Comment.deleteMany({ taskId: { $in: ids } });
  }
  await Section.deleteMany({ projectId });
  await Project.findByIdAndDelete(projectId);
  publish({ type: "project.deleted", entity: "project", entityId: projectId, actorId: userId, occurredAt: new Date().toISOString() });
}

export async function addProjectMember(userId: string, projectId: string, email: string) {
  const project = await getVisibleProject(projectId, userId);
  if (String(project.ownerId) !== userId) throw forbidden("Only the project owner can add members");
  await connectDB();
  const member = await User.findOne({ email }).select("_id name email color").lean<{ _id: Types.ObjectId; name: string; email: string; color: string } | null>();
  if (!member) throw badRequest("No Donezo user with that email (simulated invite)");
  if (String(member._id) === userId) throw badRequest("You are already the project owner");
  if (project.memberIds.some((m) => String(m) === String(member._id))) throw conflict("User is already a member");
  await Project.findByIdAndUpdate(projectId, { $addToSet: { memberIds: member._id } });
  publish({ type: "project.member_added", entity: "project", entityId: projectId, actorId: userId, occurredAt: new Date().toISOString(), payload: { memberId: String(member._id) } });
  return { id: String(member._id), name: member.name, email: member.email, color: member.color };
}

export async function listSections(projectId: string): Promise<SectionDTO[]> {
  await connectDB();
  const sections = await Section.find({ projectId }).sort({ order: 1, _id: 1 }).lean<{ _id: Types.ObjectId; projectId: Types.ObjectId; name: string; order: number }[]>();
  return sections.map((s) => ({ id: String(s._id), projectId: String(s.projectId), name: s.name, order: s.order }));
}

export async function createSection(userId: string, projectId: string, name: string): Promise<SectionDTO> {
  const project = await getVisibleProject(projectId, userId);
  if (!canAccessProject(project, userId)) throw notFound("Project not found");
  await connectDB();
  const dup = await Section.findOne({ projectId, name }).select("_id").lean();
  if (dup) throw conflict("A section with this name already exists in the project");
  const last = await Section.findOne({ projectId }).sort({ order: -1 }).select("order").lean<{ order: number } | null>();
  const section = await Section.create({ projectId, name, order: (last?.order ?? -1) + 1 });
  publish({ type: "section.created", entity: "section", entityId: String(section._id), actorId: userId, occurredAt: new Date().toISOString() });
  return { id: String(section._id), projectId: String(section.projectId), name: section.name, order: section.order };
}

export async function updateSection(userId: string, sectionId: string, patch: { name?: string; order?: number }) {
  await connectDB();
  const section = await Section.findById(sectionId).lean<{ _id: Types.ObjectId; projectId: Types.ObjectId; name: string; order: number } | null>();
  if (!section) throw notFound("Section not found");
  await getVisibleProject(String(section.projectId), userId);
  if (patch.name) {
    const dup = await Section.findOne({ projectId: section.projectId, name: patch.name, _id: { $ne: sectionId } }).select("_id").lean();
    if (dup) throw conflict("A section with this name already exists in the project");
  }
  const updated = await Section.findByIdAndUpdate(sectionId, { $set: patch }, { new: true }).lean<{ _id: Types.ObjectId; projectId: Types.ObjectId; name: string; order: number }>();
  return { id: String(updated!._id), projectId: String(updated!.projectId), name: updated!.name, order: updated!.order };
}

export async function deleteSection(userId: string, sectionId: string): Promise<void> {
  await connectDB();
  const section = await Section.findById(sectionId).lean<{ projectId: Types.ObjectId } | null>();
  if (!section) throw notFound("Section not found");
  await getVisibleProject(String(section.projectId), userId);
  await Task.updateMany({ sectionId }, { $set: { sectionId: null } });
  await Section.findByIdAndDelete(sectionId);
}
