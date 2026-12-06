import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serveStatic } from "@hono/node-server/serve-static";
import { createI18n, I18nProvider } from "@sagisolas/crnpay/ui/i18n";
import { resolveLocale } from "@sagisolas/crnpay/ui/locale";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import type { Auth } from "./auth/kratos.js";
import { requireSession, type SessionEnv } from "./auth/session.js";
import type { Cluster } from "./instances/cluster.js";
import {
  checkDraft,
  createInstance,
  createSchema,
  findInstance,
  instanceDraft,
  type InstanceSettings,
  regenerateAlertKey,
  updateInstance,
} from "./instances/instances.js";
import { catalog } from "./setup/catalog.js";
import { draftSchema, type Draft } from "./setup/draft.js";
import { renderPreview } from "./setup/preview.js";
import { LoginPage } from "./ui/login-page.js";
import { InstancePage } from "./ui/instance-page.js";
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

const LOGIN_FLOW_URL = "/self-service/login/browser";

interface AppDeps {
  auth: Auth;
  cluster: Cluster;
  settings: InstanceSettings;
}

export function createApp({ auth, cluster, settings }: AppDeps) {
  const app = new Hono<SessionEnv>();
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

  app.get("/login", async (c) => {
    const flowId = c.req.query("flow");
    const isError = c.req.query("id") !== undefined;
    if (!flowId && !isError) {
      const signedIn = await auth.session(c.req.header("cookie"));
      return c.redirect(signedIn ? "/" : LOGIN_FLOW_URL);
    }
    const flow = flowId ? await auth.loginFlow(flowId, c.req.header("cookie")) : undefined;
    if (flowId && !flow) {
      return c.redirect(LOGIN_FLOW_URL);
    }
    return c.html(
      <I18nProvider value={createI18n(resolveLocale(c))}>
        <LoginPage flow={flow} />
      </I18nProvider>,
    );
  });

  app.get("/registration", async (c) => {
    const flowId = c.req.query("flow");
    const messages = flowId
      ? await auth.registrationMessages(flowId, c.req.header("cookie"))
      : undefined;
    if (!messages) {
      return c.redirect(LOGIN_FLOW_URL);
    }
    return c.html(
      <I18nProvider value={createI18n(resolveLocale(c))}>
        <LoginPage flow={undefined} messages={messages} />
      </I18nProvider>,
    );
  });

  app.post("/logout", async (c) => {
    const url = await auth.logoutUrl(c.req.header("cookie"));
    return c.redirect(url ?? "/login", 303);
  });

  app.use(requireSession(auth));

  app.get("/", async (c) => {
    const { identityId: owner, name, username } = c.var.session;
    const instance = await findInstance(cluster, settings, owner);
    const draft = instance
      ? instanceDraft(instance)
      : { ...emptyDraft, subdomain: username, streamerName: name };
    const locale = resolveLocale(c);
    const previewHtml = await renderPreview(draft, locale);
    return c.html(
      <I18nProvider value={createI18n(locale)}>
        <InstancePage
          tokens={catalog}
          instanceDomain={settings.instanceDomain}
          draft={draft}
          instance={instance}
          previewHtml={previewHtml}
        />
      </I18nProvider>,
    );
  });

  app.get("/status", async (c) => {
    const owner = c.var.session.identityId;
    const instance = await findInstance(cluster, settings, owner);
    return instance ? c.json(instance.status) : c.json({ error: "no instance" }, 404);
  });

  app.post("/preview", bodyLimit({ maxSize: MAX_BODY_BYTES }), async (c) => {
    const parsed = draftSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid draft" }, 400);
    }
    const owner = c.var.session.identityId;
    const locale = resolveLocale(c);
    const t = stringsFor(locale);
    const { issues } = await checkDraft(cluster, settings, owner, parsed.data, t);
    return c.json({ html: await renderPreview(parsed.data, locale), issues });
  });

  app.post("/instances", bodyLimit({ maxSize: MAX_BODY_BYTES }), async (c) => {
    const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid draft" }, 400);
    }
    const owner = c.var.session.identityId;
    const t = stringsFor(resolveLocale(c));
    const issues = await createInstance(cluster, settings, owner, parsed.data, t);
    return issues.length > 0 ? c.json({ issues }, 422) : c.json({}, 201);
  });

  app.put("/instance", bodyLimit({ maxSize: MAX_BODY_BYTES }), async (c) => {
    const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "invalid draft" }, 400);
    }
    const owner = c.var.session.identityId;
    const t = stringsFor(resolveLocale(c));
    const issues = await updateInstance(cluster, settings, owner, parsed.data, t);
    return issues.length > 0 ? c.json({ issues }, 422) : c.json({});
  });

  app.post("/instance/alert-key", async (c) => {
    const owner = c.var.session.identityId;
    const regenerated = await regenerateAlertKey(cluster, settings, owner);
    return regenerated ? c.json({}) : c.json({ error: "no instance" }, 404);
  });

  return app;
}
