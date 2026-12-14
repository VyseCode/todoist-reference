import { requireUser } from "@/lib/auth";
import { completeTaskSchema, objectId } from "@/lib/domain/schemas";
import { completeTask } from "@/lib/services/task-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    // Body is optional for backwards compatibility: {} or { force: true }.
    const raw = await req.json().catch(() => ({}));
    const body = completeTaskSchema.parse(raw ?? {});
    const result = await completeTask(user.id, id, { force: body.force ?? false });
    return ok(result);
  } catch (err) {
    return errorResponse(err);
  }
}
