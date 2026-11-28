import { mergeConfig, parseConfig, type Config } from "@sagisolas/crnpay/config";
import { z } from "zod";
import type { Strings } from "../ui/strings.js";
import { catalogDefaults, catalogToken, type ApiKey } from "./catalog.js";

export const draftSchema = z.object({
  subdomain: z.string().max(64),
  streamerName: z.string().max(200),
  tokens: z.array(z.object({ id: z.string().max(64), value: z.string().max(400) })).max(32),
  apiKeys: z.object({ etherscan: z.boolean(), trongrid: z.boolean() }),
});

export type Draft = z.infer<typeof draftSchema>;

export interface Issue {
  field: string;
  message: string;
}

const SUBDOMAIN = /^[a-z0-9][a-z0-9-]{2,28}[a-z0-9]$/;
const RESERVED_SUBDOMAINS = new Set([
  "admin",
  "auth",
  "login",
  "logout",
  "staging",
  "status",
  "support",
  "help",
  "docs",
  "mail",
  "root",
  "dashboard",
]);

export const tokenFieldId = (id: string, field: string): string => `token-${id}-${field}`;
export const apiKeyFieldId = (key: ApiKey): string => `${key}Key`;

function subdomainIssues(subdomain: string, t: Strings): Issue[] {
  if (!SUBDOMAIN.test(subdomain)) {
    return [{ field: "subdomain", message: t.subdomainInvalid }];
  }
  if (RESERVED_SUBDOMAINS.has(subdomain)) {
    return [{ field: "subdomain", message: t.subdomainReserved }];
  }
  return [];
}

export function neededApiKeys(draft: Draft): ApiKey[] {
  const needed = new Set(draft.tokens.map((token) => catalogToken(token.id)?.apiKey));
  return (["etherscan", "trongrid"] as const).filter((key) => needed.has(key));
}

export function draftOverrides(draft: Draft) {
  return {
    streamerName: draft.streamerName,
    tokens: draft.tokens.map((token) => ({
      id: token.id,
      [catalogToken(token.id)?.secretField ?? "address"]: token.value.trim(),
    })),
  };
}

function apiKeyIssues(draft: Draft, t: Strings): Issue[] {
  return neededApiKeys(draft)
    .filter((key) => !draft.apiKeys[key])
    .map((key) => ({ field: apiKeyFieldId(key), message: t.apiKeyRequired }));
}

function issueField(path: PropertyKey[], draft: Draft): string {
  const [head, index, field] = path;
  if (head === "streamerName") {
    return "streamerName";
  }
  const token = typeof index === "number" ? draft.tokens[index] : undefined;
  if (head === "tokens" && token && typeof field === "string") {
    return tokenFieldId(token.id, field);
  }
  return head === "tokens" ? "tokens" : "general";
}

function configIssues(draft: Draft, t: Strings): { config?: Config; issues: Issue[] } {
  if (draft.tokens.length === 0) {
    return { issues: [{ field: "tokens", message: t.tokensRequired }] };
  }
  const unknown = draft.tokens.filter((token) => !catalogToken(token.id));
  if (unknown.length > 0) {
    return { issues: [{ field: "tokens", message: t.unknownToken }] };
  }
  try {
    return { config: parseConfig(mergeConfig(catalogDefaults, draftOverrides(draft))), issues: [] };
  } catch (error) {
    if (!(error instanceof z.ZodError)) {
      throw error;
    }
    return {
      issues: error.issues.map((issue) => ({
        field: issueField(issue.path, draft),
        message: issue.message,
      })),
    };
  }
}

export function validateDraft(draft: Draft, t: Strings): { config?: Config; issues: Issue[] } {
  const { config, issues } = configIssues(draft, t);
  const all = [...subdomainIssues(draft.subdomain, t), ...issues, ...apiKeyIssues(draft, t)];
  return config && all.length === 0 ? { config, issues: all } : { issues: all };
}
