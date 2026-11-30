import {
  ApiException,
  KubeConfig,
  KubernetesObjectApi,
  PatchStrategy,
  type KubernetesObject,
} from "@kubernetes/client-node";
import { OWNER_LABEL, RELEASE_NAME, SECRET_NAME, type Manifest } from "./manifests.js";

const FIELD_MANAGER = "crnpay-control-plane";

export interface Condition {
  type: string;
  status: string;
  message?: string;
}

export interface HelmRelease {
  metadata?: { generation?: number };
  spec?: { values?: unknown };
  status?: { observedGeneration?: number; conditions?: Condition[] };
}

export interface Cluster {
  ownedNamespace(owner: string): Promise<string | undefined>;
  namespaceOwner(name: string): Promise<string | null | undefined>;
  createNamespace(manifest: Manifest): Promise<"created" | "exists">;
  apply(manifest: Manifest): Promise<void>;
  readHelmRelease(namespace: string): Promise<HelmRelease | undefined>;
  readSecret(namespace: string): Promise<Record<string, string> | undefined>;
}

const isStatus = (error: unknown, code: number): boolean =>
  error instanceof ApiException && error.code === code;

async function orUndefined<T>(request: Promise<T>): Promise<T | undefined> {
  try {
    return await request;
  } catch (error) {
    if (isStatus(error, 404)) {
      return undefined;
    }
    throw error;
  }
}

export function kubeCluster(config: KubeConfig): Cluster {
  const api = KubernetesObjectApi.makeApiClient(config);

  return {
    async ownedNamespace(owner) {
      const list = await api.list(
        "v1",
        "Namespace",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        `${OWNER_LABEL}=${owner}`,
      );
      return list.items[0]?.metadata?.name;
    },
    async namespaceOwner(name) {
      const namespace = await orUndefined(
        api.read({ apiVersion: "v1", kind: "Namespace", metadata: { name } }),
      );
      return namespace && (namespace.metadata?.labels?.[OWNER_LABEL] ?? null);
    },
    async createNamespace(manifest) {
      try {
        await api.create(manifest, undefined, undefined, FIELD_MANAGER);
        return "created";
      } catch (error) {
        if (isStatus(error, 409)) {
          return "exists";
        }
        throw error;
      }
    },
    async apply(manifest) {
      await api.patch(
        manifest,
        undefined,
        undefined,
        FIELD_MANAGER,
        true,
        PatchStrategy.ServerSideApply,
      );
    },
    readHelmRelease(namespace) {
      return orUndefined(
        api.read<KubernetesObject & HelmRelease>({
          apiVersion: "helm.toolkit.fluxcd.io/v2",
          kind: "HelmRelease",
          metadata: { name: RELEASE_NAME, namespace },
        }),
      );
    },
    async readSecret(namespace) {
      const secret = await orUndefined(
        api.read<KubernetesObject & { data?: Record<string, string> }>({
          apiVersion: "v1",
          kind: "Secret",
          metadata: { name: SECRET_NAME, namespace },
        }),
      );
      return (
        secret &&
        Object.fromEntries(
          Object.entries(secret.data ?? {}).map(([key, value]) => [
            key,
            Buffer.from(value, "base64").toString(),
          ]),
        )
      );
    },
  };
}

export function defaultKubeConfig(): KubeConfig {
  const config = new KubeConfig();
  config.loadFromDefault();
  return config;
}
