import { describe, expect, it } from "vitest";
import { renderPreview } from "./preview.js";

const draft = {
  subdomain: "alice",
  streamerName: "Alice",
  tokens: [{ id: "btc", value: "" }],
  apiKeys: { etherscan: false, trongrid: false },
};

describe("renderPreview", () => {
  it("renders the crnpay donation page with the picked tokens", async () => {
    const html = await renderPreview(draft, "en");

    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<h1>Alice</h1>");
    expect(html).toContain('value="btc"');
    expect(html).not.toContain('value="eth"');
  });

  it("falls back to a placeholder name", async () => {
    const html = await renderPreview({ ...draft, streamerName: " " }, "ru");

    expect(html).toContain("<h1>Ваше имя</h1>");
  });
});
