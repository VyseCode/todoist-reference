import { requireUser } from "@/lib/auth";
import { getBootstrap } from "@/lib/services/bootstrap-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireUser();
    const data = await getBootstrap(user.id);
    return ok(data);
  } catch (err) {
    return errorResponse(err);
  }
}
