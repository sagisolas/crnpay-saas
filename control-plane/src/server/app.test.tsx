import { mergeConfig, parseConfig } from "@sagisolas/crnpay/config";
import catalog from "@sagisolas/crnpay/config.default.json" with { type: "json" };
import { formatAmount } from "@sagisolas/crnpay/shared/amount";
import { DonatePage } from "@sagisolas/crnpay/ui/donate-page";
import { createI18n, I18nProvider } from "@sagisolas/crnpay/ui/i18n";
import { tokenIcon } from "@sagisolas/crnpay/ui/icons";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

describe("app", () => {
  it("reports health", async () => {
    const res = await createApp().request("/health");
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("serves crnpay assets", async () => {
    const res = await createApp().request("/assets/donate.css");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/css");
  });
});

describe("crnpay ui", () => {
  it("renders the donation page from a merged config", async () => {
    const config = parseConfig(
      mergeConfig(catalog, {
        streamerName: "alice",
        tokens: [{ id: "usdt-tron", address: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t" }],
      }),
    );
    const tokens = config.tokens.map((token) => ({
      id: token.id,
      symbol: token.symbol,
      networkName: token.networkName,
      decimals: token.decimals,
      minimum: formatAmount(token.minimum, token.decimals),
      icon: tokenIcon(token),
    }));
    const app = new Hono().get("/", (c) =>
      c.html(
        <I18nProvider value={createI18n("en")}>
          <DonatePage streamerName={config.streamerName} tokens={tokens} testMode={false} />
        </I18nProvider>,
      ),
    );

    const html = await (await app.request("/")).text();

    expect(html).toContain("<h1>alice</h1>");
    expect(html).toContain("USDT");
  });
});
