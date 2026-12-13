import { loginSchema } from "@/lib/domain/schemas";
import { loginUser } from "@/lib/services/auth-service";
import { setSessionCookie } from "@/lib/auth";
import { errorResponse, ok } from "@/lib/errors";

export async function POST(req: Request) {
  try {
    const body = loginSchema.parse(await req.json().catch(() => null));
    const user = await loginUser(body.email, body.password);
    await setSessionCookie({ id: user.id, email: user.email });
    return ok({ user });
  } catch (err) {
    return errorResponse(err);
  }
}
