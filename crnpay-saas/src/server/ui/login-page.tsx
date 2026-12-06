import { Banner } from "@sagisolas/crnpay/ui/banner";
import { Button } from "@sagisolas/crnpay/ui/button";
import { Field } from "@sagisolas/crnpay/ui/field";
import { useI18n } from "@sagisolas/crnpay/ui/i18n";
import { LocaleSwitch } from "@sagisolas/crnpay/ui/locale-switch";
import type { LoginMessage, LoginView } from "../auth/kratos.js";
import { Shell } from "./shell.js";
import { fill, stringsFor, type Strings } from "./strings.js";

const INVALID_CREDENTIALS = 4000006;
const MISSING_PROPERTY = 4000002;

const PROVIDER_NAMES: Record<string, string> = { github: "GitHub", twitch: "Twitch" };

interface LoginPageProps {
  flow: LoginView | undefined;
  messages?: LoginMessage[];
}

function messageText(message: LoginMessage, t: Strings): string {
  if (message.id === INVALID_CREDENTIALS) {
    return t.loginInvalid;
  }
  return message.id === MISSING_PROPERTY ? t.emailUnverified : message.text;
}

export function LoginPage({ flow, messages = [] }: LoginPageProps) {
  const { locale } = useI18n();
  const t = stringsFor(locale);
  const flowMessages = flow?.messages ?? messages;
  const errors =
    flow || flowMessages.length > 0
      ? flowMessages.map((message) => messageText(message, t))
      : [t.loginFailed];
  const banner = errors.length > 0 && <Banner tone="error">{errors.join(" ")}</Banner>;

  return (
    <Shell title={t.loginTitle} lang={locale} page="login">
      <main class="login">
        <header class="topbar">
          <div class="streamer">
            <h1>{t.loginTitle}</h1>
          </div>
          <LocaleSwitch />
        </header>

        <section class="panel">
          {!flow?.password && banner}

          {!flow && (
            <a class="button button-primary" href="/login">
              {t.tryAgain}
            </a>
          )}

          {flow && flow.providers.length > 0 && (
            <form method="post" action={flow.action}>
              <input type="hidden" name="csrf_token" value={flow.csrfToken} />
              <input type="hidden" name="method" value="oidc" />
              {flow.providers.map((provider) => (
                <Button
                  variant="primary"
                  type="submit"
                  name="provider"
                  value={provider}
                  data-provider={provider}
                >
                  {fill(t.continueWith, { provider: PROVIDER_NAMES[provider] ?? provider })}
                </Button>
              ))}
            </form>
          )}

          {flow && flow.providers.length > 0 && flow.password && (
            <p class="login-divider">{t.or}</p>
          )}

          {flow?.password && (
            <form method="post" action={flow.action}>
              <input type="hidden" name="csrf_token" value={flow.csrfToken} />
              <Field id="identifier" label={t.email} hint="">
                <input
                  class="input"
                  id="identifier"
                  name="identifier"
                  type="email"
                  autocomplete="username"
                  required
                  value={flow.password.identifier}
                />
              </Field>
              <Field id="password" label={t.password} hint="">
                <input
                  class="input"
                  id="password"
                  name="password"
                  type="password"
                  autocomplete="current-password"
                  required
                />
              </Field>
              {banner}
              <Button variant="primary" type="submit" name="method" value="password">
                {t.signIn}
              </Button>
            </form>
          )}
        </section>
      </main>
    </Shell>
  );
}
