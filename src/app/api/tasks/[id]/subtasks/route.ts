import { requireUser } from "@/lib/auth";
import { createTaskSchema, objectId } from "@/lib/domain/schemas";
import { createTask, listSubtasks } from "@/lib/services/task-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    return ok({ tasks: await listSubtasks(user.id, id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = createTaskSchema.parse(await req.json().catch(() => null));
    const task = await createTask(user.id, { ...body, parentId: id });
    return ok({ task }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
