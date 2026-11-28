import { createRequire } from "node:module";
import { dirname } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";

const require = createRequire(import.meta.url);
const crnpayPublicDir = dirname(require.resolve("@sagisolas/crnpay/public/donate.css"));

export function createApp() {
  const app = new Hono();
  app.use(secureHeaders());
  app.get("/health", (c) => c.json({ status: "ok" }));
  app.use(
    "/assets/*",
    serveStatic({
      root: crnpayPublicDir,
      rewriteRequestPath: (path) => path.replace(/^\/assets/, ""),
    }),
  );
  return app;
}
