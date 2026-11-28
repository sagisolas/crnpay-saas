import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

const app = createApp({ instanceDomain: "crnpay.localhost" });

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

  it("rejects a malformed draft", async () => {
    const res = await postPreview({ subdomain: 1 });
    expect(res.status).toBe(400);
  });
});
