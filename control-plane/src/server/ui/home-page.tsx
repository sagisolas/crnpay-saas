import { Button } from "@sagisolas/crnpay/ui/button";
import { useI18n } from "@sagisolas/crnpay/ui/i18n";
import type { InstanceStatus } from "../instances/instances.js";
import { Shell } from "./shell.js";
import { stringsFor } from "./strings.js";

interface HomePageProps {
  status: InstanceStatus;
  previewHtml: string;
}

export function HomePage({ status, previewHtml }: HomePageProps) {
  const { locale } = useI18n();
  const t = stringsFor(locale);

  return (
    <Shell title={t.homeTitle} lang={locale} page="home">
      <main class="home">
        <form class="home-signout" method="post" action="/logout">
          <Button variant="secondary" type="submit">
            {t.signOut}
          </Button>
        </form>
        <div class="home-status" id="status" data-state={status.state} role="status">
          <span data-when="deploying">{t.statusDeploying}</span>
          <span data-when="failed">
            {t.statusFailed}{" "}
            <span id="status-message">{status.state === "failed" ? status.message : ""}</span>
          </span>
          <a
            data-when="ready"
            id="status-link"
            class="button button-primary"
            href={status.state === "ready" ? status.url : undefined}
            target="_blank"
            rel="noopener"
          >
            {t.openPage}
          </a>
        </div>
        <iframe
          class="home-preview"
          title={t.homeTitle}
          sandbox="allow-same-origin"
          tabindex={-1}
          srcdoc={previewHtml}
        />
      </main>
    </Shell>
  );
}
