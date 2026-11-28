import { randomBytes } from "node:crypto";
import { parseEnv } from "@sagisolas/crnpay/env";
import { z } from "zod";
import type { ApiKey } from "../setup/catalog.js";
import {
  apiKeyFieldId,
  draftOverrides,
  draftSchema,
  neededApiKeys,
  validateDraft,
  type Draft,
  type Issue,
} from "../setup/draft.js";
import { fill, type Strings } from "../ui/strings.js";
import { apiKeyWorks } from "./api-keys.js";
import type { Cluster, HelmRelease } from "./cluster.js";
import {
  helmReleaseManifest,
  namespaceManifest,
  secretManifest,
  type ChartRef,
  valuesSchema,
  type InstanceValues,
} from "./manifests.js";

export const DEV_OWNER_ID = "00000000-0000-4000-8000-000000000001";

export interface InstanceSettings {
  namespacePrefix: string;
  chartRef: ChartRef;
  instanceDomain: string;
  instanceScheme: string;
  instancePort?: number | undefined;
}

export const createSchema = draftSchema.extend({
  apiKeys: z.object({ etherscan: z.string().max(200), trongrid: z.string().max(200) }),
});

export type CreateInput = z.infer<typeof createSchema>;

export type InstanceStatus =
  { state: "deploying" } | { state: "ready"; url: string } | { state: "failed"; message: string };

interface Instance {
  values: InstanceValues;
  status: InstanceStatus;
}

const ENV_NAMES: Readonly<Record<ApiKey, string>> = {
  etherscan: "ETHERSCAN_API_KEY",
  trongrid: "TRONGRID_API_KEY",
};

async function apiKeyIssues(
  keys: readonly ApiKey[],
  values: Record<ApiKey, string>,
  t: Strings,
): Promise<Issue[]> {
  const results = await Promise.all(keys.map((key) => apiKeyWorks(key, values[key])));
  return keys
    .filter((_, index) => !results[index])
    .map((key) => ({ field: apiKeyFieldId(key), message: t.apiKeyRejected }));
}

function secretEnv(
  keys: readonly ApiKey[],
  values: Record<ApiKey, string>,
): Record<string, string> {
  const env = {
    ALERT_KEY: randomBytes(32).toString("hex"),
    ...Object.fromEntries(keys.map((key) => [ENV_NAMES[key], values[key]])),
  };
  parseEnv(env);
  return env;
}

async function subdomainTaken(
  cluster: Cluster,
  settings: InstanceSettings,
  owner: string,
  subdomain: string,
): Promise<boolean> {
  const namespaceOwner = await cluster.namespaceOwner(settings.namespacePrefix + subdomain);
  return namespaceOwner !== undefined && namespaceOwner !== owner;
}

export async function checkDraft(
  cluster: Cluster,
  settings: InstanceSettings,
  owner: string,
  draft: Draft,
  t: Strings,
): Promise<ReturnType<typeof validateDraft>> {
  const { config, issues } = validateDraft(draft, t);
  const subdomainValid = !issues.some((issue) => issue.field === "subdomain");
  if (subdomainValid && (await subdomainTaken(cluster, settings, owner, draft.subdomain))) {
    return { issues: [{ field: "subdomain", message: t.subdomainTaken }, ...issues] };
  }
  return config ? { config, issues } : { issues };
}

export async function createInstance(
  cluster: Cluster,
  settings: InstanceSettings,
  owner: string,
  input: CreateInput,
  t: Strings,
): Promise<Issue[]> {
  const keyValues = {
    etherscan: input.apiKeys.etherscan.trim(),
    trongrid: input.apiKeys.trongrid.trim(),
  };
  const draft: Draft = {
    ...input,
    apiKeys: { etherscan: keyValues.etherscan !== "", trongrid: keyValues.trongrid !== "" },
  };
  const { config, issues } = await checkDraft(cluster, settings, owner, draft, t);
  if (!config) {
    return issues;
  }
  const namespace = settings.namespacePrefix + draft.subdomain;
  const owned = await cluster.ownedNamespace(owner);
  if (owned && (await cluster.readHelmRelease(owned))) {
    return [{ field: "general", message: t.instanceExists }];
  }
  if (owned && owned !== namespace) {
    const subdomain = owned.slice(settings.namespacePrefix.length);
    return [{ field: "subdomain", message: fill(t.subdomainStarted, { subdomain }) }];
  }
  const keys = neededApiKeys(draft);
  const keyIssues = await apiKeyIssues(keys, keyValues, t);
  if (keyIssues.length > 0) {
    return keyIssues;
  }
  const created = await cluster.createNamespace(namespaceManifest(namespace, owner));
  if (created === "exists" && (await cluster.namespaceOwner(namespace)) !== owner) {
    return [{ field: "subdomain", message: t.subdomainTaken }];
  }
  await cluster.apply(secretManifest(namespace, secretEnv(keys, keyValues)));
  await cluster.apply(
    helmReleaseManifest(namespace, settings.chartRef, {
      hostname: `${draft.subdomain}.${settings.instanceDomain}`,
      ...draftOverrides(draft),
      secretRevision: 1,
    }),
  );
  return [];
}

function instanceUrl(settings: InstanceSettings, hostname: string): string {
  const port = settings.instancePort === undefined ? "" : `:${String(settings.instancePort)}`;
  return `${settings.instanceScheme}://${hostname}${port}`;
}

function releaseStatus(release: HelmRelease, url: string): InstanceStatus {
  const conditions = release.status?.conditions ?? [];
  const ready = conditions.find((condition) => condition.type === "Ready");
  const reconciling = conditions.some(
    (condition) => condition.type === "Reconciling" && condition.status === "True",
  );
  const current = release.status?.observedGeneration === release.metadata?.generation;
  if (!ready || !current || reconciling || ready.status === "Unknown") {
    return { state: "deploying" };
  }
  if (ready.status === "False") {
    return { state: "failed", message: ready.message ?? "" };
  }
  return { state: "ready", url };
}

export async function findInstance(
  cluster: Cluster,
  settings: InstanceSettings,
  owner: string,
): Promise<Instance | undefined> {
  const namespace = await cluster.ownedNamespace(owner);
  const release = namespace ? await cluster.readHelmRelease(namespace) : undefined;
  if (!release) {
    return undefined;
  }
  const values = valuesSchema.parse(release.spec?.values);
  return {
    values,
    status: releaseStatus(release, instanceUrl(settings, values.hostname)),
  };
}

export function instanceDraft(values: InstanceValues): Draft {
  return {
    subdomain: "",
    streamerName: values.streamerName,
    tokens: values.tokens.map((token) => ({
      id: token.id,
      value: token.address ?? token.zpub ?? "",
    })),
    apiKeys: { etherscan: true, trongrid: true },
  };
}
