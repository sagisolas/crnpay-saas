import type { Cluster, Condition, HelmRelease } from "../instances/cluster.js";
import { OWNER_LABEL, RELEASE_NAME, SECRET_NAME, type Manifest } from "../instances/manifests.js";

export interface MemoryCluster extends Cluster {
  namespaces: Map<string, Record<string, string>>;
  applied: Map<string, Manifest>;
  setReleaseConditions(namespace: string, conditions: Condition[]): void;
}

const key = (manifest: Manifest): string =>
  `${manifest.kind}/${manifest.metadata.namespace ?? ""}/${manifest.metadata.name}`;

export function memoryCluster(): MemoryCluster {
  const namespaces = new Map<string, Record<string, string>>();
  const applied = new Map<string, Manifest>();
  const conditions = new Map<string, Condition[]>();

  return {
    namespaces,
    applied,
    setReleaseConditions(namespace, value) {
      conditions.set(namespace, value);
    },
    ownedNamespace(owner) {
      const owned = [...namespaces].find(([, labels]) => labels[OWNER_LABEL] === owner);
      return Promise.resolve(owned?.[0]);
    },
    namespaceOwner(name) {
      const labels = namespaces.get(name);
      return Promise.resolve(labels && (labels[OWNER_LABEL] ?? null));
    },
    createNamespace(manifest) {
      if (namespaces.has(manifest.metadata.name)) {
        return Promise.resolve("exists");
      }
      namespaces.set(manifest.metadata.name, manifest.metadata.labels ?? {});
      return Promise.resolve("created");
    },
    apply(manifest) {
      applied.set(key(manifest), manifest);
      return Promise.resolve();
    },
    readHelmRelease(namespace) {
      const manifest = applied.get(`HelmRelease/${namespace}/${RELEASE_NAME}`);
      if (!manifest) {
        return Promise.resolve(undefined);
      }
      const release: HelmRelease = {
        metadata: { generation: 1 },
        spec: manifest["spec"] as { values?: unknown },
        status: { observedGeneration: 1, conditions: conditions.get(namespace) ?? [] },
      };
      return Promise.resolve(release);
    },
    readSecret(namespace) {
      const data = applied.get(`Secret/${namespace}/${SECRET_NAME}`)?.["data"] as
        Record<string, string> | undefined;
      return Promise.resolve(
        data &&
          Object.fromEntries(
            Object.entries(data).map(([key, value]) => [
              key,
              Buffer.from(value, "base64").toString(),
            ]),
          ),
      );
    },
  };
}
