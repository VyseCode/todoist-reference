import { requireUser } from "@/lib/auth";
import { createSectionSchema, objectId } from "@/lib/domain/schemas";
import { createSection, getVisibleProject, listSections } from "@/lib/services/project-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    await getVisibleProject(id, user.id);
    return ok({ sections: await listSections(id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    objectId.parse(id);
    const body = createSectionSchema.parse(await req.json().catch(() => null));
    const section = await createSection(user.id, id, body.name);
    return ok({ section }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
