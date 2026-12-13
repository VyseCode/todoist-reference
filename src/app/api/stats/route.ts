import { requireUser } from "@/lib/auth";
import { getActivity, getStats, getWeeklyReview } from "@/lib/services/stats-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const kind = url.searchParams.get("kind");
    if (kind === "weekly") return ok(await getWeeklyReview(user.id));
    if (kind === "activity") return ok({ activity: await getActivity(user.id) });
    return ok(await getStats(user.id));
  } catch (err) {
    return errorResponse(err);
  }
}
