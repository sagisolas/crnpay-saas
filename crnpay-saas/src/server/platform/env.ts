import { z } from "zod";

const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
    INSTANCE_DOMAIN: z.string().min(1).default("crnpay.localhost"),
    INSTANCE_SCHEME: z.enum(["http", "https"]).default("https"),
    INSTANCE_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    INSTANCE_GATEWAY_NAME: z.string().min(1).default("gateway"),
    INSTANCE_GATEWAY_NAMESPACE: z.string().min(1).default("infra"),
    INSTANCE_GATEWAY_SECTION: z.string().min(1).default("sub-domains"),
    NAMESPACE_PREFIX: z.string().min(1).default("user-"),
    CHART_REF_NAME: z.string().min(1).default("crnpay-chart"),
    CHART_REF_NAMESPACE: z.string().min(1).default("platform"),
    KRATOS_PUBLIC_URL: z.url().optional(),
    DEV_AUTH: z.stringbool().default(false),
  })
  .refine((env) => env.DEV_AUTH || env.KRATOS_PUBLIC_URL !== undefined, {
    error: "Required unless DEV_AUTH is true",
    path: ["KRATOS_PUBLIC_URL"],
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  return envSchema.parse(source);
}
