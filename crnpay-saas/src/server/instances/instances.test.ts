import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryCluster, type MemoryCluster } from "../test-support/memory-cluster.js";
import { fill, stringsFor } from "../ui/strings.js";
import {
  checkDraft,
  createInstance,
  findInstance,
  regenerateAlertKey,
  updateInstance,
  type CreateInput,
  type InstanceSettings,
} from "./instances.js";
import { OWNER_LABEL } from "./manifests.js";

const t = stringsFor("en");
const OWNER = "owner-1";
const EVM_ADDRESS = "0x1111111111111111111111111111111111111111";
const ZPUB =
  "zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs";

const settings: InstanceSettings = {
  namespacePrefix: "user-",
  chartRef: { name: "crnpay-chart", namespace: "platform" },
  instanceDomain: "crnpay.localhost",
  instanceScheme: "http",
  instanceValues: { gateway: { name: "gateway", namespace: "infra", sectionName: "sub-domains" } },
};

const input = (overrides: Partial<CreateInput> = {}): CreateInput => ({
  subdomain: "alice",
  streamerName: "Alice",
  tokens: [
    { id: "eth", value: EVM_ADDRESS },
    { id: "btc", value: ZPUB },
  ],
  apiKeys: { etherscan: "etherscan-key", trongrid: "" },
  ...overrides,
});

const decode = (value: string): string => Buffer.from(value, "base64").toString();

let cluster: MemoryCluster;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  cluster = memoryCluster();
  fetchMock = vi.fn(() => Promise.resolve(Response.json({ result: "0x10" })));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createInstance", () => {
  it("creates the namespace, secret and release", async () => {
    expect(await createInstance(cluster, settings, OWNER, input(), t)).toEqual([]);

    expect(cluster.namespaces.get("user-alice")).toEqual({
      [OWNER_LABEL]: OWNER,
      "crnpay/crnpay-user-instance": "true",
      "pod-security.kubernetes.io/enforce": "restricted",
    });
    const secret = cluster.applied.get("Secret/user-alice/crnpay-env");
    const data = secret?.["data"] as Record<string, string>;
    expect(decode(data["ETHERSCAN_API_KEY"] ?? "")).toBe("etherscan-key");
    expect(decode(data["ALERT_KEY"] ?? "")).toMatch(/^[0-9a-f]{64}$/);
    expect(data).not.toHaveProperty("TRONGRID_API_KEY");

    const release = cluster.applied.get("HelmRelease/user-alice/crnpay");
    expect(release?.["spec"]).toMatchObject({
      chartRef: { kind: "OCIRepository", name: "crnpay-chart", namespace: "platform" },
      values: {
        domain: "alice.crnpay.localhost",
        gateway: { name: "gateway", namespace: "infra", sectionName: "sub-domains" },
        streamerName: "Alice",
        tokens: [
          { id: "eth", address: EVM_ADDRESS },
          { id: "btc", zpub: ZPUB },
        ],
        secretRevision: 1,
      },
    });
  });

  it("returns draft issues without touching the cluster", async () => {
    const issues = await createInstance(cluster, settings, OWNER, input({ subdomain: "x" }), t);

    expect(issues.map((issue) => issue.field)).toEqual(["subdomain"]);
    expect(cluster.namespaces.size).toBe(0);
  });

  it("rejects an API key the provider refuses", async () => {
    fetchMock.mockResolvedValue(Response.json({ status: "0", result: "Invalid API Key" }));

    const issues = await createInstance(cluster, settings, OWNER, input(), t);

    expect(issues).toEqual([{ field: "etherscanKey", message: t.apiKeyRejected }]);
    expect(cluster.namespaces.size).toBe(0);
  });

  it("reports a subdomain owned by someone else as taken", async () => {
    cluster.namespaces.set("user-alice", { [OWNER_LABEL]: "someone-else" });

    const issues = await createInstance(cluster, settings, OWNER, input(), t);

    expect(issues).toEqual([{ field: "subdomain", message: t.subdomainTaken }]);
    expect(cluster.applied.size).toBe(0);
  });

  it("continues a create that failed halfway", async () => {
    cluster.namespaces.set("user-alice", { [OWNER_LABEL]: OWNER });

    expect(await createInstance(cluster, settings, OWNER, input(), t)).toEqual([]);
    expect(cluster.applied.size).toBe(2);
  });

  it("points a half-created instance at its reserved subdomain", async () => {
    cluster.namespaces.set("user-bob", { [OWNER_LABEL]: OWNER });

    const issues = await createInstance(cluster, settings, OWNER, input(), t);

    expect(issues).toEqual([
      { field: "subdomain", message: fill(t.subdomainStarted, { subdomain: "bob" }) },
    ]);
  });

  it("refuses to create over an existing instance", async () => {
    await createInstance(cluster, settings, OWNER, input(), t);
    const secret = cluster.applied.get("Secret/user-alice/crnpay-env");

    const issues = await createInstance(cluster, settings, OWNER, input(), t);

    expect(issues).toEqual([{ field: "general", message: t.instanceExists }]);
    expect(cluster.applied.get("Secret/user-alice/crnpay-env")).toBe(secret);
  });
});

describe("checkDraft", () => {
  const taken = async (subdomain: string): Promise<boolean> => {
    const { issues } = await checkDraft(
      cluster,
      settings,
      OWNER,
      { ...input({ subdomain }), apiKeys: { etherscan: true, trongrid: false } },
      t,
    );
    return issues.some((issue) => issue.message === t.subdomainTaken);
  };

  it("reports only another owner's namespace as taken", async () => {
    cluster.namespaces.set("user-alice", { [OWNER_LABEL]: "someone-else" });
    cluster.namespaces.set("user-bob", { [OWNER_LABEL]: OWNER });
    cluster.namespaces.set("user-dave", {});

    expect(await taken("alice")).toBe(true);
    expect(await taken("dave")).toBe(true);
    expect(await taken("bob")).toBe(false);
    expect(await taken("carol")).toBe(false);
  });
});

describe("findInstance", () => {
  beforeEach(async () => {
    await createInstance(cluster, settings, OWNER, input(), t);
  });

  it("is deploying until the release reports Ready", async () => {
    expect((await findInstance(cluster, settings, OWNER))?.status).toEqual({ state: "deploying" });
  });

  it("is ready with the page url", async () => {
    cluster.setReleaseConditions("user-alice", [{ type: "Ready", status: "True" }]);

    expect((await findInstance(cluster, settings, OWNER))?.status).toEqual({
      state: "ready",
      url: "http://alice.crnpay.localhost",
    });
    expect(
      (await findInstance(cluster, { ...settings, instancePort: 8080 }, OWNER))?.status,
    ).toEqual({
      state: "ready",
      url: "http://alice.crnpay.localhost:8080",
    });
  });

  it("reports the failure message", async () => {
    cluster.setReleaseConditions("user-alice", [
      { type: "Ready", status: "False", message: "install failed" },
    ]);

    expect((await findInstance(cluster, settings, OWNER))?.status).toEqual({
      state: "failed",
      message: "install failed",
    });
  });

  it("is undefined for another owner", async () => {
    expect(await findInstance(cluster, settings, "someone-else")).toBeUndefined();
  });
});

describe("updateInstance", () => {
  const secretData = () =>
    cluster.applied.get("Secret/user-alice/crnpay-env")?.["data"] as Record<string, string>;
  const releaseValues = () =>
    (cluster.applied.get("HelmRelease/user-alice/crnpay")?.["spec"] as { values: unknown }).values;

  beforeEach(async () => {
    await createInstance(cluster, settings, OWNER, input(), t);
    fetchMock.mockClear();
  });

  it("applies new values and keeps the saved keys", async () => {
    const secret = secretData();

    const issues = await updateInstance(
      cluster,
      settings,
      OWNER,
      input({
        subdomain: "ignored",
        streamerName: "Alice TV",
        apiKeys: { etherscan: "", trongrid: "" },
      }),
      t,
    );

    expect(issues).toEqual([]);
    expect(secretData()).toBe(secret);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(releaseValues()).toMatchObject({
      domain: "alice.crnpay.localhost",
      streamerName: "Alice TV",
      secretRevision: 1,
    });
  });

  it("applies the current platform values", async () => {
    const image = { repository: "registry.example/crnpay" };

    await updateInstance(
      cluster,
      { ...settings, instanceValues: { image } },
      OWNER,
      input({ apiKeys: { etherscan: "", trongrid: "" } }),
      t,
    );

    expect(releaseValues()).toMatchObject({ image, domain: "alice.crnpay.localhost" });
    expect(releaseValues()).not.toHaveProperty("gateway");
  });

  it("replaces a key and bumps the secret revision", async () => {
    const alertKey = decode(secretData()["ALERT_KEY"] ?? "");

    await updateInstance(
      cluster,
      settings,
      OWNER,
      input({ apiKeys: { etherscan: "new-key", trongrid: "" } }),
      t,
    );

    expect(decode(secretData()["ETHERSCAN_API_KEY"] ?? "")).toBe("new-key");
    expect(decode(secretData()["ALERT_KEY"] ?? "")).toBe(alertKey);
    expect(releaseValues()).toMatchObject({ secretRevision: 2 });
  });

  it("requires a key that was never saved", async () => {
    const issues = await updateInstance(
      cluster,
      settings,
      OWNER,
      input({
        tokens: [{ id: "usdt-tron", value: "TQrY8tryqsYVCYS3MFbtffiPp2ccyn4STm" }],
        apiKeys: { etherscan: "", trongrid: "" },
      }),
      t,
    );

    expect(issues.map((issue) => issue.field)).toContain("trongridKey");
  });

  it("reports a missing instance", async () => {
    expect(await updateInstance(cluster, settings, "someone-else", input(), t)).toEqual([
      { field: "general", message: t.instanceMissing },
    ]);
  });
});

describe("regenerateAlertKey", () => {
  it("rewrites the alert key and bumps the secret revision", async () => {
    await createInstance(cluster, settings, OWNER, input(), t);
    const before = (await findInstance(cluster, settings, OWNER))?.alertKey;

    expect(await regenerateAlertKey(cluster, settings, OWNER)).toBe(true);

    const after = await findInstance(cluster, settings, OWNER);
    expect(after?.alertKey).toMatch(/^[0-9a-f]{64}$/);
    expect(after?.alertKey).not.toBe(before);
    expect(after?.values.secretRevision).toBe(2);
    expect(after?.savedKeys).toEqual({ etherscan: true, trongrid: false });
  });

  it("does nothing without an instance", async () => {
    expect(await regenerateAlertKey(cluster, settings, OWNER)).toBe(false);
  });
});
