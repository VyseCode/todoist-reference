import { requireUser } from "@/lib/auth";
import { objectId, updateProjectSchema } from "@/lib/domain/schemas";
import { deleteProject, getVisibleProject, updateProject } from "@/lib/services/project-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const p = await getVisibleProject(id, user.id);
    return ok({
      project: {
        id: String(p._id),
        name: p.name,
        color: p.color,
        ownerId: String(p.ownerId),
        memberIds: p.memberIds.map(String),
        isInbox: p.isInbox,
        openCount: 0,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = updateProjectSchema.parse(await req.json().catch(() => null));
    return ok({ project: await updateProject(user.id, id, body) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    await deleteProject(user.id, id);
    return ok({ deleted: true });
  } catch (err) {
    return errorResponse(err);
  }
}
