import { requireUser } from "@/lib/auth";
import { objectId } from "@/lib/domain/schemas";
import { abandonFocus } from "@/lib/services/focus-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    return ok(await abandonFocus(user.id, id));
  } catch (err) {
    return errorResponse(err);
  }
}
