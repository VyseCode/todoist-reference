import { requireUser } from "@/lib/auth";
import { objectId, snoozeNotificationSchema } from "@/lib/domain/schemas";
import { snoozeNotification } from "@/lib/services/notification-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = snoozeNotificationSchema.parse(await req.json().catch(() => null));
    const notification = await snoozeNotification(user.id, id, body.window);
    return ok({ notification });
  } catch (err) {
    return errorResponse(err);
  }
}
