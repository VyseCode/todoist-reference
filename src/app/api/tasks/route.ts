import { requireUser } from "@/lib/auth";
import { createTaskSchema, objectId } from "@/lib/domain/schemas";
import { createTask, listTasks } from "@/lib/services/task-service";
import { clampLimit } from "@/lib/pagination";
import { errorResponse, ok } from "@/lib/errors";
import { z } from "zod";

const listQuery = z.object({
  view: z.enum(["inbox", "today", "upcoming", "completed"]).optional(),
  projectId: objectId.optional(),
  labelId: objectId.optional(),
  priority: z.coerce.number().int().min(1).max(4).optional(),
  q: z.string().max(100).optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(10000).optional(),
  includeSubtasks: z.enum(["true", "false"]).optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const query = listQuery.parse(Object.fromEntries(url.searchParams));
    const result = await listTasks(user.id, {
      view: query.view,
      projectId: query.projectId,
      labelId: query.labelId,
      priority: query.priority,
      q: query.q,
      cursor: query.cursor ?? null,
      limit: clampLimit(query.limit ? String(query.limit) : null),
      includeSubtasks: query.includeSubtasks === "true",
    });
    return ok({ tasks: result.tasks }, 200, { nextCursor: result.nextCursor });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = createTaskSchema.parse(await req.json().catch(() => null));
    const task = await createTask(user.id, body);
    return ok({ task }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
