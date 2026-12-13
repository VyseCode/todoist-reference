import { requireUser } from "@/lib/auth";
import { objectId, updateLabelSchema } from "@/lib/domain/schemas";
import { deleteLabel, updateLabel } from "@/lib/services/label-service";
import { errorResponse, ok } from "@/lib/errors";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = updateLabelSchema.parse(await req.json().catch(() => null));
    return ok({ label: await updateLabel(user.id, id, body) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    await deleteLabel(user.id, id);
    return ok({ deleted: true });
  } catch (err) {
    return errorResponse(err);
  }
}
