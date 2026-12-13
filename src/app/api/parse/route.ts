import { requireUser } from "@/lib/auth";
import { parseSchema } from "@/lib/domain/schemas";
import { parseQuickAdd } from "@/lib/domain/nlparse";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    await requireUser();
    const body = parseSchema.parse(await req.json().catch(() => null));
    return ok(parseQuickAdd(body.text));
  } catch (err) {
    return errorResponse(err);
  }
}
