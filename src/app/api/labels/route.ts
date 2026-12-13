import { requireUser } from "@/lib/auth";
import { createLabelSchema } from "@/lib/domain/schemas";
import { createLabel, listLabels } from "@/lib/services/label-service";
import { errorResponse, ok } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireUser();
    return ok({ labels: await listLabels(user.id) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = createLabelSchema.parse(await req.json().catch(() => null));
    return ok({ label: await createLabel(user.id, body.name, body.color) }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
