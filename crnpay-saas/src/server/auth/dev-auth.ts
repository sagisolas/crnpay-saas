import type { Auth, Session } from "./kratos.js";

const DEV_SESSION: Session = {
  identityId: "00000000-0000-4000-8000-000000000001",
  name: "Developer",
  username: "devel",
  authenticatedAt: new Date(),
};

export function devAuth(): Auth {
  return {
    session: () => Promise.resolve({ ...DEV_SESSION, authenticatedAt: new Date() }),
    loginFlow: () => Promise.resolve(undefined),
    registrationMessages: () => Promise.resolve(undefined),
    logoutUrl: () => Promise.resolve("/"),
  };
}
