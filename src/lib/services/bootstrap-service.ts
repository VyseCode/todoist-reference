import { connectDB } from "../db";
import { User } from "@/models/User";
import { getUserById } from "./auth-service";
import { listProjects, listSections } from "./project-service";
import { listLabels } from "./label-service";
import { listDependencyTasks } from "./task-service";
import { unauthorized } from "../errors";
import type { BootstrapData } from "../domain/types";

export async function getBootstrap(userId: string): Promise<BootstrapData> {
  await connectDB();
  const user = await getUserById(userId);
  if (!user) throw unauthorized();
  const [projects, labels, dependencyTasks] = await Promise.all([
    listProjects(userId),
    listLabels(userId),
    listDependencyTasks(userId),
  ]);

  const sectionLists = await Promise.all(projects.map((p) => listSections(p.id)));
  const sections = sectionLists.flat();

  const memberIds = new Set<string>();
  for (const p of projects) p.memberIds.forEach((m) => memberIds.add(m));
  memberIds.add(userId);
  const members = memberIds.size
    ? await User.find({ _id: { $in: [...memberIds] } }).select("name email color").lean<{ _id: unknown; name: string; email: string; color: string }[]>()
    : [];

  return {
    user,
    projects,
    sections,
    labels,
    members: members.map((m) => ({ id: String(m._id), name: m.name, email: m.email, color: m.color })),
    dependencyTasks,
  };
}
