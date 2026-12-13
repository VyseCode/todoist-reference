import { requireUser } from "@/lib/auth";
import { createProjectSchema } from "@/lib/domain/schemas";
import { createProject, listProjects } from "@/lib/services/project-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireUser();
    return ok({ projects: await listProjects(user.id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = createProjectSchema.parse(await req.json().catch(() => null));
    const project = await createProject(user.id, body.name, body.color);
    return ok({ project }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
