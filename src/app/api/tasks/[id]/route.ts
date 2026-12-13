import { requireUser } from "@/lib/auth";
import { objectId, updateTaskSchema } from "@/lib/domain/schemas";
import { deleteTask, getTaskDTO, updateTask } from "@/lib/services/task-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const task = await getTaskDTO(user.id, id);
    return ok({ task });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = updateTaskSchema.parse(await req.json().catch(() => null));
    return ok({ task: await updateTask(user.id, id, body) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    await deleteTask(user.id, id);
    return ok({ deleted: true });
  } catch (err) {
    return errorResponse(err);
  }
}
