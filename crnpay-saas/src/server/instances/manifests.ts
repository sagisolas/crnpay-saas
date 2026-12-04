import { z } from "zod";

export const OWNER_LABEL = "crnpay/owner";
const ROUTED_LABEL = "crnpay/crnpay-user-instance";
export const SECRET_NAME = "crnpay-env";
export const RELEASE_NAME = "crnpay";

export interface Manifest {
  apiVersion: string;
  kind: string;
  metadata: {
    name: string;
    namespace?: string;
    labels?: Record<string, string>;
    ownerReferences?: OwnerReference[];
  };
  [field: string]: unknown;
}

interface OwnerReference {
  apiVersion: string;
  kind: string;
  name: string;
  uid: string;
}

export interface ParentNamespace {
  name: string;
  uid: string;
}

export interface ChartRef {
  name: string;
  namespace: string;
}

export const valuesSchema = z.object({
  domain: z.string(),
  streamerName: z.string(),
  tokens: z.array(
    z.object({ id: z.string(), address: z.string().optional(), zpub: z.string().optional() }),
  ),
  secretRevision: z.number(),
});

export type InstanceValues = z.infer<typeof valuesSchema>;

export function namespaceManifest(name: string, owner: string): Manifest {
  return {
    apiVersion: "v1",
    kind: "Namespace",
    metadata: {
      name,
      labels: {
        [OWNER_LABEL]: owner,
        [ROUTED_LABEL]: "true",
        "pod-security.kubernetes.io/enforce": "restricted",
      },
    },
  };
}

export function ownedByNamespace(manifest: Manifest, parent: ParentNamespace): Manifest {
  return {
    ...manifest,
    metadata: {
      ...manifest.metadata,
      ownerReferences: [{ apiVersion: "v1", kind: "Namespace", ...parent }],
    },
  };
}

export function secretManifest(namespace: string, env: Readonly<Record<string, string>>): Manifest {
  return {
    apiVersion: "v1",
    kind: "Secret",
    metadata: { name: SECRET_NAME, namespace },
    type: "Opaque",
    data: Object.fromEntries(
      Object.entries(env).map(([key, value]) => [key, Buffer.from(value).toString("base64")]),
    ),
  };
}

export function helmReleaseManifest(
  namespace: string,
  chartRef: ChartRef,
  values: InstanceValues,
  platformValues: Readonly<Record<string, unknown>>,
): Manifest {
  return {
    apiVersion: "helm.toolkit.fluxcd.io/v2",
    kind: "HelmRelease",
    metadata: { name: RELEASE_NAME, namespace },
    spec: {
      interval: "10m",
      maxHistory: 3,
      chartRef: { kind: "OCIRepository", ...chartRef },
      install: { remediation: { retries: 0 } },
      upgrade: { remediation: { retries: 0 } },
      values: { ...platformValues, ...values },
    },
  };
}
