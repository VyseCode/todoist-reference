import { requireUser } from "@/lib/auth";
import { objectId, updateSectionSchema } from "@/lib/domain/schemas";
import { deleteSection, updateSection } from "@/lib/services/project-service";
import { errorResponse, ok } from "@/lib/errors";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = updateSectionSchema.parse(await req.json().catch(() => null));
    return ok({ section: await updateSection(user.id, id, body) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    await deleteSection(user.id, id);
    return ok({ deleted: true });
  } catch (err) {
    return errorResponse(err);
  }
}
