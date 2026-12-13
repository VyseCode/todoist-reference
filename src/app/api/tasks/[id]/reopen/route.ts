import { requireUser } from "@/lib/auth";
import { objectId } from "@/lib/domain/schemas";
import { reopenTask } from "@/lib/services/task-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    return ok({ task: await reopenTask(user.id, id) });
  } catch (err) {
    return errorResponse(err);
  }
}
