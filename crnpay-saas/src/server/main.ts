import { serve } from "@hono/node-server";
import { z } from "zod";
import { createApp } from "./app.js";
import { devAuth } from "./auth/dev-auth.js";
import { kratosAuth, type Auth } from "./auth/kratos.js";
import { defaultKubeConfig, kubeCluster } from "./instances/cluster.js";
import { parseEnv, type Env } from "./platform/env.js";
import { createLogger } from "./platform/logger.js";

function authFor(env: Env, logger: ReturnType<typeof createLogger>): Auth {
  if (env.DEV_AUTH) {
    logger.warn("DEV_AUTH is on: every request is signed in as the dev account");
    return devAuth();
  }
  return kratosAuth(env.KRATOS_PUBLIC_URL ?? "");
}

function main(): void {
  const env = parseEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL);
  const app = createApp({
    auth: authFor(env, logger),
    cluster: kubeCluster(defaultKubeConfig()),
    settings: {
      namespacePrefix: env.NAMESPACE_PREFIX,
      chartRef: { name: env.CHART_REF_NAME, namespace: env.CHART_REF_NAMESPACE },
      instanceDomain: env.INSTANCE_DOMAIN,
      instanceScheme: env.INSTANCE_SCHEME,
      instancePort: env.INSTANCE_PORT,
      gateway: {
        name: env.INSTANCE_GATEWAY_NAME,
        namespace: env.INSTANCE_GATEWAY_NAMESPACE,
        sectionName: env.INSTANCE_GATEWAY_SECTION,
      },
    },
  });

  const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
    logger.info({ port: info.port }, "server started");
  });

  const shutdown = (signal: NodeJS.Signals): void => {
    logger.info({ signal }, "shutting down");
    server.close(() => process.exit(0));
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

try {
  main();
} catch (error: unknown) {
  const logger = createLogger("fatal");
  if (error instanceof z.ZodError) {
    logger.fatal({ issues: z.prettifyError(error) }, "invalid environment");
  } else {
    logger.fatal({ err: error }, "startup failed");
  }
  process.exit(1);
}
