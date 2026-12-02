import { Banner } from "@sagisolas/crnpay/ui/banner";
import { Button } from "@sagisolas/crnpay/ui/button";
import { Field } from "@sagisolas/crnpay/ui/field";
import { useI18n } from "@sagisolas/crnpay/ui/i18n";
import { tokenIcon } from "@sagisolas/crnpay/ui/icons";
import { LocaleSwitch } from "@sagisolas/crnpay/ui/locale-switch";
import type { Instance } from "../instances/instances.js";
import type { CatalogToken } from "../setup/catalog.js";
import { apiKeyFieldId, tokenFieldId, type Draft } from "../setup/draft.js";
import { Shell } from "./shell.js";
import { fill, stringsFor, type Strings } from "./strings.js";

const SAVED_KEY_PLACEHOLDER = "••••••••••••••••";

const STATUS_TONES = { deploying: "caution", ready: "final", failed: "error" } as const;

interface InstancePageProps {
  tokens: readonly CatalogToken[];
  instanceDomain: string;
  draft: Draft;
  instance: Instance | undefined;
  previewHtml: string;
}

function PageLink({ instance, t }: { instance: Instance; t: Strings }) {
  const testUrl = `${instance.url}/?key=${instance.alertKey}`;
  return (
    <section class="link-block">
      <div class="label">{t.donationPage}</div>
      <div class="link-row">
        <a class="link-url" href={instance.url} title={instance.url} target="_blank" rel="noopener">
          {instance.url}
        </a>
        <a class="button button-secondary" href={instance.url} target="_blank" rel="noopener">
          {t.openPage}
        </a>
        <a class="button button-secondary" href={testUrl} target="_blank" rel="noopener">
          {t.openTestMode}
        </a>
      </div>
      <div class="hint">{t.donationPageHint}</div>
    </section>
  );
}

function AlertLink({ instance, t }: { instance: Instance; t: Strings }) {
  const alertsUrl = `${instance.url}/alerts?key=${instance.alertKey}`;
  return (
    <section class="link-block">
      <div class="label">{t.alertPage}</div>
      <div class="link-row">
        <a
          class="link-url"
          id="alert-url"
          href={alertsUrl}
          title={alertsUrl}
          target="_blank"
          rel="noopener"
        >
          {alertsUrl}
        </a>
        <Button variant="secondary" type="button" id="copy-alert" data-copied={t.copied}>
          {t.copy}
        </Button>
        <Button variant="secondary" type="button" id="regenerate-alert">
          {t.regenerate}
        </Button>
      </div>
      <div class="hint">{t.alertPageHint}</div>
    </section>
  );
}

function Status({ instance, t }: { instance: Instance; t: Strings }) {
  const { status } = instance;
  return (
    <div
      class={`banner banner-${STATUS_TONES[status.state]}`}
      id="status"
      data-state={status.state}
      role="status"
    >
      <span data-when="deploying">{t.statusDeploying}</span>
      <span data-when="ready">{t.statusReady}</span>
      <span data-when="failed">
        {t.statusFailed}{" "}
        <span id="status-message">{status.state === "failed" ? status.message : ""}</span>
      </span>
    </div>
  );
}

function ConfirmDialog({
  id,
  text,
  confirm,
  t,
}: {
  id: string;
  text: string;
  confirm: string;
  t: Strings;
}) {
  return (
    <dialog id={id} class="confirm-dialog">
      <form method="dialog">
        <p>{text}</p>
        <div class="confirm-actions">
          <Button variant="secondary" type="submit" value="cancel">
            {t.cancel}
          </Button>
          <Button variant="secondary" type="submit" value="confirm">
            {confirm}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export function InstancePage({
  tokens,
  instanceDomain,
  draft,
  instance,
  previewHtml,
}: InstancePageProps) {
  const { locale } = useI18n();
  const t = stringsFor(locale);
  const tokenValues = new Map(draft.tokens.map((token) => [token.id, token.value]));
  const apiKeys = [
    { key: "etherscan", label: t.etherscanKey },
    { key: "trongrid", label: t.trongridKey },
  ] as const;

  return (
    <Shell title={instance ? t.homeTitle : t.setupTitle} lang={locale} page="instance">
      <main class="instance">
        <header class="topbar">
          <div class="streamer">
            <h1>{instance ? t.homeTitle : t.setupTitle}</h1>
            <p>{instance ? t.settingsTagline : t.setupTagline}</p>
          </div>
          <div class="topbar-actions">
            <LocaleSwitch />
            <form method="post" action="/logout">
              <button
                type="submit"
                class="button button-secondary icon-button"
                aria-label={t.signOut}
                title={t.signOut}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="m16 17 5-5-5-5" />
                  <path d="M21 12H9" />
                </svg>
              </button>
            </form>
          </div>
        </header>

        <section class="panel">
          <form
            id="instance-form"
            novalidate
            data-mode={instance ? "update" : "create"}
            data-request-failed={t.requestFailed}
          >
            <div class="instance-row">
              <Field id="subdomain" label={t.subdomain} hint={t.subdomainHint}>
                <div class="amount-wrap">
                  <input
                    class="input input-subdomain"
                    id="subdomain"
                    name="subdomain"
                    value={draft.subdomain}
                    disabled={instance !== undefined}
                    autocomplete="off"
                    autocapitalize="none"
                    spellcheck={false}
                    aria-describedby="subdomain-hint subdomain-error"
                  />
                  <span class="unit">.{instanceDomain}</span>
                </div>
              </Field>

              <Field id="streamerName" label={t.streamerName} hint={t.streamerNameHint}>
                <input
                  class="input"
                  id="streamerName"
                  name="streamerName"
                  value={draft.streamerName}
                  autocomplete="off"
                  aria-describedby="streamerName-hint streamerName-error"
                />
              </Field>
            </div>

            <div class="field" id="tokens">
              <div class="label" id="tokens-label">
                {t.tokens}
              </div>
              <div class="token-layout">
                <div class="token-tabs" role="tablist" aria-labelledby="tokens-label">
                  {tokens.map((token, index) => (
                    <button
                      type="button"
                      role="tab"
                      class="token-tab"
                      id={`tab-${token.id}`}
                      data-tab={token.id}
                      aria-controls={`panel-${token.id}`}
                      aria-selected={index === 0 ? "true" : "false"}
                      tabindex={index === 0 ? 0 : -1}
                    >
                      <img src={tokenIcon(token) ?? ""} alt="" width="20" height="20" />
                      {token.symbol}
                      <em>{token.networkName}</em>
                      <span class="token-tab-check" aria-hidden="true">
                        ✓
                      </span>
                    </button>
                  ))}
                </div>
                {tokens.map((token, index) => {
                  const id = tokenFieldId(token.id, token.secretField);
                  const isZpub = token.secretField === "zpub";
                  const value = tokenValues.get(token.id);
                  return (
                    <section
                      class="token-panel"
                      role="tabpanel"
                      id={`panel-${token.id}`}
                      aria-labelledby={`tab-${token.id}`}
                      data-api-key-for={token.apiKey ?? undefined}
                      hidden={index !== 0}
                    >
                      <label class="token-toggle">
                        <input
                          type="checkbox"
                          name="tokens"
                          value={token.id}
                          checked={value !== undefined}
                        />
                        {fill(t.accept, { symbol: token.symbol, network: token.networkName })}
                      </label>
                      <div class="token-detail">
                        <Field
                          id={id}
                          label={isZpub ? t.zpub : t.address}
                          hint={isZpub ? t.zpubHint : ""}
                        >
                          <input
                            class="input input-mono"
                            id={id}
                            data-token-value={token.id}
                            value={value ?? ""}
                            disabled={value === undefined}
                            autocomplete="off"
                            spellcheck={false}
                            aria-describedby={`${id}-hint ${id}-error`}
                          />
                        </Field>
                      </div>
                    </section>
                  );
                })}
              </div>
              <div class="hint">
                <span class="error" id="tokens-error" />
              </div>
            </div>

            {apiKeys.map(({ key, label }) => {
              const id = apiKeyFieldId(key);
              const saved = instance?.savedKeys[key] ?? false;
              return (
                <div data-api-key={key} hidden>
                  <Field id={id} label={label} hint={saved ? t.apiKeySavedHint : t.apiKeyHint}>
                    <input
                      class="input input-mono"
                      id={id}
                      name={id}
                      placeholder={saved ? SAVED_KEY_PLACEHOLDER : undefined}
                      data-saved={saved ? "" : undefined}
                      autocomplete="off"
                      spellcheck={false}
                      aria-describedby={`${id}-hint ${id}-error`}
                    />
                  </Field>
                </div>
              );
            })}

            <Banner tone="error" id="form-error" hidden />
            <div class="form-actions">
              {instance && <Status instance={instance} t={t} />}
              <Button variant="primary" type="submit">
                {instance ? t.apply : t.create}
              </Button>
            </div>
          </form>
        </section>

        <aside class="preview" aria-label={t.previewLabel}>
          <div class="preview-frame">
            <iframe
              id="preview"
              title={t.previewLabel}
              sandbox="allow-same-origin"
              tabindex={-1}
              srcdoc={previewHtml}
            />
          </div>
          {instance && <PageLink instance={instance} t={t} />}
          {instance && <AlertLink instance={instance} t={t} />}
        </aside>

        {instance && (
          <>
            <ConfirmDialog id="apply-dialog" text={t.applyConfirm} confirm={t.confirmApply} t={t} />
            <ConfirmDialog
              id="regenerate-dialog"
              text={t.regenerateConfirm}
              confirm={t.confirmRegenerate}
              t={t}
            />
          </>
        )}
      </main>
    </Shell>
  );
}
