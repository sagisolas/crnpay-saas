import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serveStatic } from "@hono/node-server/serve-static";
import { createI18n, I18nProvider } from "@sagisolas/crnpay/ui/i18n";
import { resolveLocale } from "@sagisolas/crnpay/ui/locale";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { catalog } from "./setup/catalog.js";
import { draftSchema, validateDraft, type Draft } from "./setup/draft.js";
import { renderPreview } from "./setup/preview.js";
import { SetupPage } from "./ui/setup-page.js";
import { stringsFor } from "./ui/strings.js";

const MAX_BODY_BYTES = 16 * 1024;

const require = createRequire(import.meta.url);
const crnpayPublicDir = dirname(require.resolve("@sagisolas/crnpay/public/donate.css"));
const ownPublicDir = fileURLToPath(new URL("../../dist/public", import.meta.url));

const emptyDraft: Draft = {
  subdomain: "",
  streamerName: "",
  tokens: [],
  apiKeys: { etherscan: false, trongrid: false },
};

interface AppDeps {
  instanceDomain: string;
}

export function createApp({ instanceDomain }: AppDeps) {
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
  app.use(
    "/cp/*",
    serveStatic({
      root: ownPublicDir,
      rewriteRequestPath: (path) => path.replace(/^\/cp/, ""),
    }),
  );

  app.get("/setup", async (c) => {
    const locale = resolveLocale(c);
    const previewHtml = await renderPreview(emptyDraft, locale);
    return c.html(
      <I18nProvider value={createI18n(locale)}>
        <SetupPage tokens={catalog} instanceDomain={instanceDomain} previewHtml={previewHtml} />
      </I18nProvider>,
    );
  });

  app.post("/preview", bodyLimit({ maxSize: MAX_BODY_BYTES }), async (c) => {
    const parsed = draftSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid draft" }, 400);
    }
    const locale = resolveLocale(c);
    const { issues } = validateDraft(parsed.data, stringsFor(locale));
    return c.json({ html: await renderPreview(parsed.data, locale), issues });
  });

  return app;
}
