import { Banner } from "@sagisolas/crnpay/ui/banner";
import { Button } from "@sagisolas/crnpay/ui/button";
import { Field } from "@sagisolas/crnpay/ui/field";
import { useI18n } from "@sagisolas/crnpay/ui/i18n";
import { tokenIcon } from "@sagisolas/crnpay/ui/icons";
import { LocaleSwitch } from "@sagisolas/crnpay/ui/locale-switch";
import type { CatalogToken } from "../setup/catalog.js";
import { apiKeyFieldId, tokenFieldId } from "../setup/draft.js";
import { Shell } from "./shell.js";
import { fill, stringsFor } from "./strings.js";

interface SetupPageProps {
  tokens: readonly CatalogToken[];
  instanceDomain: string;
  subdomain: string;
  streamerName: string;
  previewHtml: string;
}

export function SetupPage({
  tokens,
  instanceDomain,
  subdomain,
  streamerName,
  previewHtml,
}: SetupPageProps) {
  const { locale } = useI18n();
  const t = stringsFor(locale);
  const apiKeys = [
    { key: "etherscan", label: t.etherscanKey },
    { key: "trongrid", label: t.trongridKey },
  ] as const;

  return (
    <Shell title={t.setupTitle} lang={locale} page="setup">
      <main class="setup">
        <header class="topbar">
          <div class="streamer">
            <h1>{t.setupTitle}</h1>
            <p>{t.setupTagline}</p>
          </div>
          <LocaleSwitch />
        </header>

        <section class="panel">
          <form id="setup-form" novalidate data-request-failed={t.requestFailed}>
            <div class="setup-row">
              <Field id="subdomain" label={t.subdomain} hint={t.subdomainHint}>
                <div class="amount-wrap">
                  <input
                    class="input input-subdomain"
                    id="subdomain"
                    name="subdomain"
                    value={subdomain}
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
                  value={streamerName}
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
                        <input type="checkbox" name="tokens" value={token.id} />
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
                            disabled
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
              return (
                <div data-api-key={key} hidden>
                  <Field id={id} label={label} hint={t.apiKeyHint}>
                    <input
                      class="input input-mono"
                      id={id}
                      name={id}
                      type="password"
                      autocomplete="off"
                      aria-describedby={`${id}-hint ${id}-error`}
                    />
                  </Field>
                </div>
              );
            })}

            <Banner tone="error" id="form-error" hidden />
            <Button variant="primary" type="submit">
              {t.create}
            </Button>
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
        </aside>
      </main>
    </Shell>
  );
}
