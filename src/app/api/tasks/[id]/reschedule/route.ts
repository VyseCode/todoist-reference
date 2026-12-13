import { requireUser } from "@/lib/auth";
import { objectId, rescheduleSchema } from "@/lib/domain/schemas";
import { rescheduleTask } from "@/lib/services/task-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = rescheduleSchema.parse(await req.json().catch(() => null));
    return ok({ task: await rescheduleTask(user.id, id, body.dueAt) });
  } catch (err) {
    return errorResponse(err);
  }
}
