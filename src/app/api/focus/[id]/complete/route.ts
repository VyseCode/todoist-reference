import { requireUser } from "@/lib/auth";
import { focusCompleteSchema, objectId } from "@/lib/domain/schemas";
import { completeFocus } from "@/lib/services/focus-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = focusCompleteSchema.parse(await req.json().catch(() => null));
    return ok(await completeFocus(user.id, id, body.actualMinutes));
  } catch (err) {
    return errorResponse(err);
  }
}
