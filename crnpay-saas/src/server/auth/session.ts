import { createMiddleware } from "hono/factory";
import type { Auth, Session } from "./kratos.js";

export interface SessionEnv {
  Variables: { session: Session };
}

export function requireSession(auth: Auth) {
  return createMiddleware<SessionEnv>(async (c, next) => {
    const session = await auth.session(c.req.header("cookie"));
    if (session) {
      c.set("session", session);
      await next();
      return;
    }
    const wantsPage = c.req.method === "GET" && c.req.header("accept")?.includes("text/html");
    return wantsPage ? c.redirect("/login") : c.json({ error: "signed out" }, 401);
  });
}
