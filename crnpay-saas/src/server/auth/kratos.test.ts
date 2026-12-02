import { afterEach, describe, expect, it, vi } from "vitest";
import { kratosAuth } from "./kratos.js";

const auth = kratosAuth("http://kratos.test");

const respond = (status: number, body: unknown = {}) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json(body, { status }))),
  );

const input = (group: string, name: string, value: unknown = "", messages: unknown[] = []) => ({
  type: "input",
  group,
  attributes: { name, type: "text", value, node_type: "input" },
  messages,
  meta: {},
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("kratosAuth", () => {
  it("reads the session identity", async () => {
    respond(200, {
      id: "s1",
      active: true,
      authenticated_at: "2026-11-30T10:00:00Z",
      identity: { id: "i1", traits: { email: "a@b.c", name: "Alice", username: "Alice_TV" } },
    });

    expect(await auth.session("c=1")).toEqual({
      identityId: "i1",
      name: "Alice",
      username: "alice-tv",
      authenticatedAt: new Date("2026-11-30T10:00:00Z"),
    });
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.headers).toMatchObject({ cookie: "c=1" });
  });

  it("treats 401 as signed out", async () => {
    respond(401);
    expect(await auth.session("c=1")).toBeUndefined();
  });

  it("builds the login view from flow nodes", async () => {
    respond(200, {
      id: "f1",
      ui: {
        action: "http://crnpay.localhost/self-service/login?flow=f1",
        method: "POST",
        nodes: [
          input("default", "csrf_token", "csrf"),
          input("default", "identifier", "a@b.c"),
          input("password", "password"),
          input("password", "method", "password"),
          input("oidc", "provider", "github"),
          input("oidc", "provider", "twitch"),
        ],
        messages: [
          { id: 4000006, text: "invalid", type: "error" },
          { id: 1010003, text: "confirm", type: "info" },
        ],
      },
    });

    expect(await auth.loginFlow("f1", "c=1")).toEqual({
      action: "http://crnpay.localhost/self-service/login?flow=f1",
      csrfToken: "csrf",
      password: { identifier: "a@b.c" },
      providers: ["github", "twitch"],
      messages: [{ id: 4000006, text: "invalid" }],
    });
  });

  it("returns no flow when it expired", async () => {
    respond(410);
    expect(await auth.loginFlow("f1", "c=1")).toBeUndefined();
  });

  it("returns the logout url", async () => {
    respond(200, { logout_url: "http://crnpay.localhost/self-service/logout?token=t" });
    expect(await auth.logoutUrl("c=1")).toBe("http://crnpay.localhost/self-service/logout?token=t");
  });
});
