import { z } from "zod";
import type { ApiKey } from "../setup/catalog.js";

const TIMEOUT_MS = 5000;

const etherscanBlock = z.object({ result: z.string().startsWith("0x") });
const tronBlock = z.object({ blockID: z.string() });

function request(key: ApiKey, value: string): Promise<Response> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  if (key === "etherscan") {
    const params = new URLSearchParams({
      chainid: "1",
      module: "proxy",
      action: "eth_blockNumber",
      apikey: value,
    });
    return fetch(`https://api.etherscan.io/v2/api?${params.toString()}`, { signal });
  }
  return fetch("https://api.trongrid.io/wallet/getnowblock", {
    method: "POST",
    headers: { "TRON-PRO-API-KEY": value },
    signal,
  });
}

export async function apiKeyWorks(key: ApiKey, value: string): Promise<boolean> {
  try {
    const response = await request(key, value);
    if (!response.ok) {
      return false;
    }
    const schema = key === "etherscan" ? etherscanBlock : tronBlock;
    return schema.safeParse(await response.json()).success;
  } catch {
    return false;
  }
}
