import { serve } from "@hono/node-server";
import { z } from "zod";
import { createApp } from "./app.js";
import { kratosAuth } from "./auth/kratos.js";
import { defaultKubeConfig, kubeCluster } from "./instances/cluster.js";
import { parseEnv } from "./platform/env.js";
import { createLogger } from "./platform/logger.js";

function main(): void {
  const env = parseEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL);
  const app = createApp({
    auth: kratosAuth(env.KRATOS_PUBLIC_URL),
    cluster: kubeCluster(defaultKubeConfig()),
    settings: {
      namespacePrefix: env.NAMESPACE_PREFIX,
      chartRef: { name: env.CHART_REF_NAME, namespace: env.CHART_REF_NAMESPACE },
      instanceDomain: env.INSTANCE_DOMAIN,
      instanceScheme: env.INSTANCE_SCHEME,
      instancePort: env.INSTANCE_PORT,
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
