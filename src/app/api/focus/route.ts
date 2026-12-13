import { requireUser } from "@/lib/auth";
import { focusStartSchema } from "@/lib/domain/schemas";
import { getActiveFocus, startFocus } from "@/lib/services/focus-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireUser();
    return ok({ session: await getActiveFocus(user.id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = focusStartSchema.parse(await req.json().catch(() => null));
    const session = await startFocus(user.id, body.taskId ?? null, body.plannedMinutes);
    return ok({ session }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
