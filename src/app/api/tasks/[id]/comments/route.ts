import { requireUser } from "@/lib/auth";
import { createCommentSchema, objectId } from "@/lib/domain/schemas";
import { createComment, listComments } from "@/lib/services/task-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    return ok({ comments: await listComments(user.id, id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = createCommentSchema.parse(await req.json().catch(() => null));
    return ok({ comment: await createComment(user.id, id, body.body) }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
