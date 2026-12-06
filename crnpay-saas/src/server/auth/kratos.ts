export interface Session {
  identityId: string;
  name: string;
  username: string;
  authenticatedAt: Date;
}

export interface LoginMessage {
  id: number;
  text: string;
}

export interface LoginView {
  action: string;
  csrfToken: string;
  password?: { identifier: string };
  providers: string[];
  messages: LoginMessage[];
}

export interface Auth {
  session(cookie: string | undefined): Promise<Session | undefined>;
  loginFlow(id: string, cookie: string | undefined): Promise<LoginView | undefined>;
  registrationMessages(id: string, cookie: string | undefined): Promise<LoginMessage[] | undefined>;
  logoutUrl(cookie: string | undefined): Promise<string | undefined>;
}

const TIMEOUT_MS = 5000;

interface KratosSession {
  active: boolean;
  authenticated_at: string;
  identity: { id: string; traits: { name?: string; username?: string } };
}

interface KratosMessage {
  id: number;
  text: string;
  type: string;
}

interface Node {
  group: string;
  attributes: { name?: string; value?: unknown };
  messages: KratosMessage[];
}

interface Flow {
  ui: { action: string; nodes: Node[]; messages?: KratosMessage[] };
}

interface Logout {
  logout_url: string;
}

const stringValue = (node: Node | undefined): string =>
  typeof node?.attributes.value === "string" ? node.attributes.value : "";

const errorMessages = ({ ui }: Flow): LoginMessage[] =>
  [...(ui.messages ?? []), ...ui.nodes.flatMap((node) => node.messages)]
    .filter((message) => message.type === "error")
    .map(({ id, text }) => ({ id, text }));

function loginView(flow: Flow): LoginView {
  const { nodes } = flow.ui;
  const named = (name: string) => nodes.find((node) => node.attributes.name === name);
  const hasPassword = nodes.some((node) => node.group === "password");
  return {
    action: flow.ui.action,
    csrfToken: stringValue(named("csrf_token")),
    ...(hasPassword && { password: { identifier: stringValue(named("identifier")) } }),
    providers: nodes
      .filter((node) => node.group === "oidc" && node.attributes.name === "provider")
      .map(stringValue),
    messages: errorMessages(flow),
  };
}

export function kratosAuth(publicUrl: string): Auth {
  const get = (path: string, cookie: string | undefined) =>
    fetch(new URL(path, publicUrl), {
      headers: { accept: "application/json", ...(cookie && { cookie }) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  return {
    async session(cookie) {
      if (!cookie) {
        return undefined;
      }
      const response = await get("/sessions/whoami", cookie);
      if (response.status === 401 || response.status === 403) {
        return undefined;
      }
      if (!response.ok) {
        throw new Error(`kratos whoami failed: ${String(response.status)}`);
      }
      const session = (await response.json()) as KratosSession;
      if (!session.active) {
        return undefined;
      }
      return {
        identityId: session.identity.id,
        name: session.identity.traits.name ?? "",
        username: session.identity.traits.username?.toLowerCase().replaceAll("_", "-") ?? "",
        authenticatedAt: new Date(session.authenticated_at),
      };
    },

    async loginFlow(id, cookie) {
      const response = await get(`/self-service/login/flows?id=${encodeURIComponent(id)}`, cookie);
      if (response.status === 404 || response.status === 410) {
        return undefined;
      }
      if (!response.ok) {
        throw new Error(`kratos login flow failed: ${String(response.status)}`);
      }
      return loginView((await response.json()) as Flow);
    },

    async registrationMessages(id, cookie) {
      const response = await get(
        `/self-service/registration/flows?id=${encodeURIComponent(id)}`,
        cookie,
      );
      if (response.status === 404 || response.status === 410) {
        return undefined;
      }
      if (!response.ok) {
        throw new Error(`kratos registration flow failed: ${String(response.status)}`);
      }
      return errorMessages((await response.json()) as Flow);
    },

    async logoutUrl(cookie) {
      if (!cookie) {
        return undefined;
      }
      const response = await get("/self-service/logout/browser", cookie);
      if (response.status === 401) {
        return undefined;
      }
      if (!response.ok) {
        throw new Error(`kratos logout failed: ${String(response.status)}`);
      }
      return ((await response.json()) as Logout).logout_url;
    },
  };
}
