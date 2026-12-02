import { z } from "zod";
import catalogJson from "@sagisolas/crnpay/config.default.json" with { type: "json" };

export type SecretField = "address" | "zpub";
export type ApiKey = "etherscan" | "trongrid";

export interface CatalogToken {
  id: string;
  symbol: string;
  network: string;
  networkName: string;
  decimals: number;
  minimum: string;
  secretField: SecretField;
  apiKey: ApiKey | null;
}

const rawTokens = z
  .array(
    z.object({
      id: z.string(),
      symbol: z.string(),
      network: z.string(),
      networkName: z.string(),
      chain: z.string(),
      decimals: z.number(),
      minimum: z.string(),
    }),
  )
  .parse(catalogJson.tokens);

const API_KEYS: Readonly<Record<string, ApiKey>> = { evm: "etherscan", tron: "trongrid" };
const SUPPORTED_CHAINS = new Set(["evm", "tron", "bitcoin"]);

export const catalogDefaults: unknown = catalogJson;

export const catalog: readonly CatalogToken[] = rawTokens
  .filter((token) => SUPPORTED_CHAINS.has(token.chain))
  .map((token) => ({
    id: token.id,
    symbol: token.symbol,
    network: token.network,
    networkName: token.networkName,
    decimals: token.decimals,
    minimum: token.minimum,
    secretField: token.chain === "bitcoin" ? "zpub" : "address",
    apiKey: API_KEYS[token.chain] ?? null,
  }));

const byId = new Map(catalog.map((token) => [token.id, token]));

export function catalogToken(id: string): CatalogToken | undefined {
  return byId.get(id);
}
