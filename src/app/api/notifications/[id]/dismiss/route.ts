import { requireUser } from "@/lib/auth";
import { objectId } from "@/lib/domain/schemas";
import { dismissNotification } from "@/lib/services/notification-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const notification = await dismissNotification(user.id, id);
    return ok({ notification });
  } catch (err) {
    return errorResponse(err);
  }
}
