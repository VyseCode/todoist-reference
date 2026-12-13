import { registerSchema } from "@/lib/domain/schemas";
import { registerUser } from "@/lib/services/auth-service";
import { setSessionCookie } from "@/lib/auth";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const body = registerSchema.parse(await req.json().catch(() => null));
    const user = await registerUser(body.name, body.email, body.password);
    await setSessionCookie({ id: user.id, email: user.email });
    return ok({ user }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
