import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { OWNER_LABEL } from "./instances/manifests.js";
import { memoryAuth, SESSION_COOKIE, type MemoryAuth } from "./test-support/memory-auth.js";
import { memoryCluster, type MemoryCluster } from "./test-support/memory-cluster.js";

let auth: MemoryAuth;
let cluster: MemoryCluster;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  auth = memoryAuth();
  cluster = memoryCluster();
  app = createApp({
    auth,
    cluster,
    settings: {
      namespacePrefix: "user-",
      chartRef: { name: "crnpay-chart", namespace: "platform" },
      instanceDomain: "crnpay.localhost",
      instanceScheme: "http",
      instanceValues: {},
    },
  });
});

const request = (
  path: string,
  {
    headers = {},
    ...init
  }: Omit<RequestInit, "headers"> & { headers?: Record<string, string> } = {},
) =>
  app.request(path, {
    ...init,
    headers: { cookie: SESSION_COOKIE, "accept-language": "en", ...headers },
  });

const postPreview = (body: unknown) =>
  request("/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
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

  it("renders the page in setup mode without an instance", async () => {
    const res = await request("/");
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(html).toContain('data-mode="create"');
    expect(html).not.toContain('id="alert-url"');
    expect(html).toContain(".crnpay.localhost");
    expect(html).toContain('sandbox="allow-same-origin"');
    expect(html).toContain('value="Alice"');
    expect(html).toContain('value="alice"');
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
    cluster.namespaces.set("user-taken", { [OWNER_LABEL]: "someone-else" });

    const res = await postPreview({
      subdomain: "taken",
      streamerName: "Bob",
      tokens: [],
      apiKeys: { etherscan: false, trongrid: false },
    });
    const body = (await res.json()) as { issues: { field: string }[] };

    expect(body.issues.map((issue) => issue.field)).toEqual(["subdomain", "tokens"]);
  });

  it("creates an instance and switches the page to settings mode", async () => {
    const create = await request("/instances", {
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
    expect(cluster.namespaces.get("user-mine")?.[OWNER_LABEL]).toBe(auth.signedIn.identityId);

    const html = await (await request("/")).text();
    expect(html).toContain('data-mode="update"');
    expect(html).toContain('data-state="deploying"');
    expect(html).toMatch(/id="subdomain" name="subdomain" value="mine" disabled/);
    expect(html).toMatch(/alerts\?key=[0-9a-f]{64}/);
    expect(await (await request("/status")).json()).toEqual({ state: "deploying" });

    const update = await request("/instance", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        subdomain: "mine",
        streamerName: "Me again",
        tokens: [],
        apiKeys: { etherscan: "", trongrid: "" },
      }),
    });
    expect(update.status).toBe(422);

    const valid = await request("/instance", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        subdomain: "ignored",
        streamerName: "Me again",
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
    expect(valid.status).toBe(200);
    expect(await (await request("/")).text()).toContain('value="Me again"');

    const regenerate = await request("/instance/alert-key", { method: "POST" });
    expect(regenerate.status).toBe(200);
  });

  it("sends a signed-out page request to login", async () => {
    const res = await app.request("/", { headers: { accept: "text/html" } });
    expect(res.headers.get("location")).toBe("/login");
  });

  it("rejects a signed-out api request", async () => {
    const res = await app.request("/status");
    expect(res.status).toBe(401);
  });

  it("starts a login flow", async () => {
    const res = await app.request("/login");
    expect(res.headers.get("location")).toBe("/self-service/login/browser");
  });

  it("sends a signed-in user from login to the page", async () => {
    const res = await request("/login");
    expect(res.headers.get("location")).toBe("/");
  });

  it("restarts an unknown login flow", async () => {
    const res = await app.request("/login?flow=gone");
    expect(res.headers.get("location")).toBe("/self-service/login/browser");
  });

  it("renders a login flow", async () => {
    auth.flows.set("f1", {
      action: "/self-service/login?flow=f1",
      csrfToken: "csrf",
      password: { identifier: "a@b.c" },
      providers: ["github"],
      messages: [{ id: 4000006, text: "invalid" }],
    });

    const html = await (
      await app.request("/login?flow=f1", { headers: { "accept-language": "en" } })
    ).text();

    expect(html).toContain('action="/self-service/login?flow=f1"');
    expect(html).toContain('value="csrf"');
    expect(html).toContain("Continue with GitHub");
    expect(html).toContain('value="a@b.c"');
    expect(html).toContain("Wrong email or password.");
  });

  it("shows registration errors", async () => {
    auth.registrations.set("r1", [{ id: 4000002, text: "Property email is missing." }]);

    const res = await app.request("/registration?flow=r1", {
      headers: { "accept-language": "en" },
    });
    const html = await res.text();

    expect(html).toContain("Verify your email on Twitch, then try again.");
    expect(html).toContain('href="/login"');
  });

  it("restarts an unknown registration flow", async () => {
    const res = await app.request("/registration?flow=gone");
    expect(res.headers.get("location")).toBe("/self-service/login/browser");
  });

  it("shows a sign-in error", async () => {
    const res = await app.request("/login?id=err", { headers: { "accept-language": "en" } });
    expect(await res.text()).toContain("Sign-in didn’t work.");
  });

  it("sends a signed-out sign-out to login", async () => {
    const res = await app.request("/logout", { method: "POST" });
    expect(res.headers.get("location")).toBe("/login");
  });

  it("signs out through kratos", async () => {
    const res = await request("/logout", { method: "POST" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/self-service/logout?token=t");
  });

  it("rejects a malformed draft", async () => {
    const res = await postPreview({ subdomain: 1 });
    expect(res.status).toBe(400);
  });
});
