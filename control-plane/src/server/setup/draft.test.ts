import { describe, expect, it } from "vitest";
import { stringsFor } from "../ui/strings.js";
import { validateDraft, type Draft } from "./draft.js";

const t = stringsFor("en");
const EVM_ADDRESS = "0x1111111111111111111111111111111111111111";
const ZPUB =
  "zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs";

const draft = (overrides: Partial<Draft> = {}): Draft => ({
  subdomain: "alice",
  streamerName: "Alice",
  tokens: [
    { id: "eth", value: EVM_ADDRESS },
    { id: "btc", value: ZPUB },
  ],
  apiKeys: { etherscan: true, trongrid: false },
  ...overrides,
});

const fields = (value: Draft) => validateDraft(value, t).issues.map((issue) => issue.field);

describe("validateDraft", () => {
  it("returns the parsed config for a valid draft", () => {
    const result = validateDraft(draft(), t);

    expect(result.issues).toEqual([]);
    expect(result.config?.tokens.map((token) => token.id)).toEqual(["eth", "btc"]);
  });

  it.each(["al", "-alice", "alice-", "Alice", "a".repeat(31), "al_ce"])(
    "rejects subdomain %j",
    (subdomain) => {
      expect(fields(draft({ subdomain }))).toEqual(["subdomain"]);
    },
  );

  it("rejects reserved subdomains", () => {
    expect(validateDraft(draft({ subdomain: "admin" }), t).issues).toEqual([
      { field: "subdomain", message: t.subdomainReserved },
    ]);
  });

  it("requires at least one token", () => {
    expect(fields(draft({ tokens: [] }))).toEqual(["tokens"]);
  });

  it("rejects unknown tokens", () => {
    expect(fields(draft({ tokens: [{ id: "doge", value: "x" }] }))).toEqual(["tokens"]);
  });

  it("maps crnpay issues to token fields", () => {
    const result = fields(
      draft({
        tokens: [
          { id: "eth", value: "0x123" },
          { id: "btc", value: "zpub-nope" },
        ],
      }),
    );

    expect(result).toEqual(["token-eth-address", "token-btc-zpub"]);
  });

  it("maps a blank streamer name", () => {
    expect(fields(draft({ streamerName: "  " }))).toEqual(["streamerName"]);
  });

  it("requires the api key of each picked chain", () => {
    const result = fields(
      draft({
        tokens: [
          { id: "eth", value: EVM_ADDRESS },
          { id: "usdt-tron", value: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t" },
        ],
        apiKeys: { etherscan: false, trongrid: false },
      }),
    );

    expect(result).toEqual(["etherscanKey", "trongridKey"]);
  });
});
