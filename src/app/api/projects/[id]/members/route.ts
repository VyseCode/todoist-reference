import { requireUser } from "@/lib/auth";
import { addMemberSchema, objectId } from "@/lib/domain/schemas";
import { addProjectMember } from "@/lib/services/project-service";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = addMemberSchema.parse(await req.json().catch(() => null));
    const member = await addProjectMember(user.id, id, body.email);
    return ok({ member }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
