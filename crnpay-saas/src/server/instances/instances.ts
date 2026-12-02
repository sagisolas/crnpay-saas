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

export interface InstanceSettings {
  namespacePrefix: string;
  chartRef: ChartRef;
  instanceDomain: string;
  instanceScheme: string;
  instancePort?: number | undefined;
  instanceValues: Readonly<Record<string, unknown>>;
}

export const createSchema = draftSchema.extend({
  apiKeys: z.object({ etherscan: z.string().max(200), trongrid: z.string().max(200) }),
});

export type CreateInput = z.infer<typeof createSchema>;

export type InstanceStatus =
  { state: "deploying" } | { state: "ready"; url: string } | { state: "failed"; message: string };

export interface Instance {
  subdomain: string;
  values: InstanceValues;
  status: InstanceStatus;
  url: string;
  alertKey: string;
  savedKeys: Record<ApiKey, boolean>;
}

interface OwnedInstance {
  namespace: string;
  values: InstanceValues;
  release: HelmRelease;
  env: Record<string, string>;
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

const newAlertKey = (): string => randomBytes(32).toString("hex");

const trimmedKeys = (input: CreateInput): Record<ApiKey, string> => ({
  etherscan: input.apiKeys.etherscan.trim(),
  trongrid: input.apiKeys.trongrid.trim(),
});

const savedKeys = (env: Readonly<Record<string, string>>): Record<ApiKey, boolean> => ({
  etherscan: ENV_NAMES.etherscan in env,
  trongrid: ENV_NAMES.trongrid in env,
});

function secretEnv(
  base: Readonly<Record<string, string>>,
  keys: readonly ApiKey[],
  values: Record<ApiKey, string>,
): Record<string, string> {
  const env = {
    ...base,
    ...Object.fromEntries(keys.map((key) => [ENV_NAMES[key], values[key]])),
  };
  parseEnv(env);
  return env;
}

async function ownedInstance(cluster: Cluster, owner: string): Promise<OwnedInstance | undefined> {
  const namespace = await cluster.ownedNamespace(owner);
  if (!namespace) {
    return undefined;
  }
  const [release, env] = await Promise.all([
    cluster.readHelmRelease(namespace),
    cluster.readSecret(namespace),
  ]);
  if (!release) {
    return undefined;
  }
  return { namespace, release, values: valuesSchema.parse(release.spec?.values), env: env ?? {} };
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
  const keyValues = trimmedKeys(input);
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
  await cluster.apply(
    secretManifest(namespace, secretEnv({ ALERT_KEY: newAlertKey() }, keys, keyValues)),
  );
  await cluster.apply(
    helmReleaseManifest(
      namespace,
      settings.chartRef,
      {
        domain: `${draft.subdomain}.${settings.instanceDomain}`,
        ...draftOverrides(draft),
        secretRevision: 1,
      },
      settings.instanceValues,
    ),
  );
  return [];
}

function instanceUrl(settings: InstanceSettings, domain: string): string {
  const port = settings.instancePort === undefined ? "" : `:${String(settings.instancePort)}`;
  return `${settings.instanceScheme}://${domain}${port}`;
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

export async function updateInstance(
  cluster: Cluster,
  settings: InstanceSettings,
  owner: string,
  input: CreateInput,
  t: Strings,
): Promise<Issue[]> {
  const owned = await ownedInstance(cluster, owner);
  if (!owned) {
    return [{ field: "general", message: t.instanceMissing }];
  }
  const keyValues = trimmedKeys(input);
  const saved = savedKeys(owned.env);
  const draft: Draft = {
    ...input,
    subdomain: owned.namespace.slice(settings.namespacePrefix.length),
    apiKeys: {
      etherscan: keyValues.etherscan !== "" || saved.etherscan,
      trongrid: keyValues.trongrid !== "" || saved.trongrid,
    },
  };
  const { config, issues } = validateDraft(draft, t);
  if (!config) {
    return issues;
  }
  const newKeys = neededApiKeys(draft).filter((key) => keyValues[key] !== "");
  const keyIssues = await apiKeyIssues(newKeys, keyValues, t);
  if (keyIssues.length > 0) {
    return keyIssues;
  }
  if (newKeys.length > 0) {
    await cluster.apply(
      secretManifest(
        owned.namespace,
        secretEnv({ ALERT_KEY: newAlertKey(), ...owned.env }, newKeys, keyValues),
      ),
    );
  }
  await cluster.apply(
    helmReleaseManifest(
      owned.namespace,
      settings.chartRef,
      {
        domain: owned.values.domain,
        ...draftOverrides(draft),
        secretRevision: owned.values.secretRevision + (newKeys.length > 0 ? 1 : 0),
      },
      settings.instanceValues,
    ),
  );
  return [];
}

export async function regenerateAlertKey(
  cluster: Cluster,
  settings: InstanceSettings,
  owner: string,
): Promise<boolean> {
  const owned = await ownedInstance(cluster, owner);
  if (!owned) {
    return false;
  }
  await cluster.apply(secretManifest(owned.namespace, { ...owned.env, ALERT_KEY: newAlertKey() }));
  await cluster.apply(
    helmReleaseManifest(
      owned.namespace,
      settings.chartRef,
      {
        ...owned.values,
        secretRevision: owned.values.secretRevision + 1,
      },
      settings.instanceValues,
    ),
  );
  return true;
}

export async function findInstance(
  cluster: Cluster,
  settings: InstanceSettings,
  owner: string,
): Promise<Instance | undefined> {
  const owned = await ownedInstance(cluster, owner);
  if (!owned) {
    return undefined;
  }
  const url = instanceUrl(settings, owned.values.domain);
  return {
    subdomain: owned.namespace.slice(settings.namespacePrefix.length),
    values: owned.values,
    status: releaseStatus(owned.release, url),
    url,
    alertKey: owned.env["ALERT_KEY"] ?? "",
    savedKeys: savedKeys(owned.env),
  };
}

export function instanceDraft(instance: Instance): Draft {
  return {
    subdomain: instance.subdomain,
    streamerName: instance.values.streamerName,
    tokens: instance.values.tokens.map((token) => ({
      id: token.id,
      value: token.address ?? token.zpub ?? "",
    })),
    apiKeys: instance.savedKeys,
  };
}
