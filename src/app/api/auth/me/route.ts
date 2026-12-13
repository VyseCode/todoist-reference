import { getSessionUser } from "@/lib/auth";
import { getUserById, updateMe } from "@/lib/services/auth-service";
import { updateMeSchema } from "@/lib/domain/schemas";
import { errorResponse, ok } from "@/lib/errors";

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) return ok({ user: null });
    const user = await getUserById(session.id);
    return ok({ user });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSessionUser();
    if (!session) return ok({ user: null });
    const body = updateMeSchema.parse(await req.json().catch(() => null));
    const user = await updateMe(session.id, body);
    return ok({ user });
  } catch (err) {
    return errorResponse(err);
  }
}
