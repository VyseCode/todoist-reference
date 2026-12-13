import { requireUser } from "@/lib/auth";
import { objectId } from "@/lib/domain/schemas";
import { completeTask } from "@/lib/services/task-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const result = await completeTask(user.id, id);
    return ok(result);
  } catch (err) {
    return errorResponse(err);
  }
}
