import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { DEV_OWNER_ID } from "./instances/instances.js";
import { OWNER_LABEL } from "./instances/manifests.js";
import { memoryCluster, type MemoryCluster } from "./test-support/memory-cluster.js";

let cluster: MemoryCluster;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  cluster = memoryCluster();
  app = createApp({
    cluster,
    settings: {
      namespacePrefix: "streamer-",
      chartRef: { name: "crnpay-chart", namespace: "platform" },
      instanceDomain: "crnpay.localhost",
      instanceScheme: "http",
    },
  });
});

const postPreview = (body: unknown) =>
  app.request("/preview", {
    method: "POST",
    headers: { "content-type": "application/json", "accept-language": "en" },
    body: JSON.stringify(body),
  });

describe("app", () => {
  it("reports health", async () => {
    const res = await app.request("/health");
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("serves crnpay assets", async () => {
    const res = await app.request("/assets/donate.css");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/css");
  });

  it("renders the setup page with a preview", async () => {
    const res = await app.request("/setup", { headers: { "accept-language": "en" } });
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(html).toContain('id="setup-form"');
    expect(html).toContain(".crnpay.localhost");
    expect(html).toContain('sandbox="allow-same-origin"');
  });

  it("returns preview html and issues for a draft", async () => {
    const res = await postPreview({
      subdomain: "x",
      streamerName: "Bob",
      tokens: [{ id: "eth", value: "" }],
      apiKeys: { etherscan: false, trongrid: false },
    });
    const body = (await res.json()) as { html: string; issues: { field: string }[] };

    expect(res.status).toBe(200);
    expect(body.html).toContain("<h1>Bob</h1>");
    expect(body.issues.map((issue) => issue.field)).toEqual([
      "subdomain",
      "token-eth-address",
      "etherscanKey",
    ]);
  });

  it("reports a subdomain taken by someone else", async () => {
    cluster.namespaces.set("streamer-taken", { [OWNER_LABEL]: "someone-else" });

    const res = await postPreview({
      subdomain: "taken",
      streamerName: "Bob",
      tokens: [],
      apiKeys: { etherscan: false, trongrid: false },
    });
    const body = (await res.json()) as { issues: { field: string }[] };

    expect(body.issues.map((issue) => issue.field)).toEqual(["subdomain", "tokens"]);
  });

  it("redirects home to setup without an instance", async () => {
    const res = await app.request("/");
    expect(res.headers.get("location")).toBe("/setup");
  });

  it("creates an instance and shows it on home", async () => {
    const create = await app.request("/instances", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        subdomain: "mine",
        streamerName: "Me",
        tokens: [
          {
            id: "btc",
            value:
              "zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs",
          },
        ],
        apiKeys: { etherscan: "", trongrid: "" },
      }),
    });
    expect(create.status).toBe(201);
    expect(cluster.namespaces.get("streamer-mine")?.[OWNER_LABEL]).toBe(DEV_OWNER_ID);

    const home = await app.request("/", { headers: { "accept-language": "en" } });
    expect(await home.text()).toContain('data-state="deploying"');
    expect((await app.request("/setup")).headers.get("location")).toBe("/");
    expect(await (await app.request("/status")).json()).toEqual({ state: "deploying" });
  });

  it("rejects a malformed draft", async () => {
    const res = await postPreview({ subdomain: 1 });
    expect(res.status).toBe(400);
  });
});
