import { redirectTo, sameOrigin } from "@/lib/guard";
import { destroySession } from "@/lib/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Origen no permitido", { status: 403 });
  await destroySession();
  return redirectTo("/");
}
