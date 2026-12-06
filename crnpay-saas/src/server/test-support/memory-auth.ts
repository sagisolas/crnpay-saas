import type { Auth, LoginMessage, LoginView, Session } from "../auth/kratos.js";

export const SESSION_COOKIE = "ory_kratos_session=test";

export interface MemoryAuth extends Auth {
  signedIn: Session;
  flows: Map<string, LoginView>;
  registrations: Map<string, LoginMessage[]>;
}

export function memoryAuth(): MemoryAuth {
  const memory: MemoryAuth = {
    signedIn: {
      identityId: "00000000-0000-4000-8000-000000000001",
      name: "Alice",
      username: "alice",
      authenticatedAt: new Date(),
    },
    flows: new Map(),
    registrations: new Map(),
    session(cookie) {
      return Promise.resolve(cookie === SESSION_COOKIE ? memory.signedIn : undefined);
    },
    loginFlow(id) {
      return Promise.resolve(memory.flows.get(id));
    },
    registrationMessages(id) {
      return Promise.resolve(memory.registrations.get(id));
    },
    logoutUrl(cookie) {
      return Promise.resolve(
        cookie === SESSION_COOKIE ? "/self-service/logout?token=t" : undefined,
      );
    },
  };
  return memory;
}
