import { requireUser } from "@/lib/auth";
import { listNotifications, materializeDueReminders } from "@/lib/services/notification-service";
import { errorResponse, ok } from "@/lib/errors";

/** Simulated in-app reminders (issue #1). Listing materializes due reminders first. */
export async function GET() {
  try {
    const user = await requireUser();
    await materializeDueReminders(user.id);
    const notifications = await listNotifications(user.id);
    return ok({ notifications });
  } catch (err) {
    return errorResponse(err);
  }
}
