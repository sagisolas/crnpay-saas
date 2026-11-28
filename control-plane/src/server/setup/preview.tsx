import { DonatePage, type DonateToken } from "@sagisolas/crnpay/ui/donate-page";
import { createI18n, I18nProvider, type Locale } from "@sagisolas/crnpay/ui/i18n";
import { tokenIcon } from "@sagisolas/crnpay/ui/icons";
import { stringsFor } from "../ui/strings.js";
import { catalogToken, type CatalogToken } from "./catalog.js";
import type { Draft } from "./draft.js";

function toDonateToken(token: CatalogToken): DonateToken {
  return {
    id: token.id,
    symbol: token.symbol,
    networkName: token.networkName,
    decimals: token.decimals,
    minimum: token.minimum,
    icon: tokenIcon(token),
  };
}

export async function renderPreview(draft: Draft, locale: Locale): Promise<string> {
  const tokens = draft.tokens
    .map((token) => catalogToken(token.id))
    .filter((token) => token !== undefined)
    .map(toDonateToken);
  const streamerName = draft.streamerName.trim() || stringsFor(locale).previewName;
  const page = (
    <I18nProvider value={createI18n(locale)}>
      <DonatePage streamerName={streamerName} tokens={tokens} testMode={false} />
    </I18nProvider>
  );
  return `<!doctype html>${await page}`;
}
