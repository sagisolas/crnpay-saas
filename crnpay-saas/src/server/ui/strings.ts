import type { Locale } from "@sagisolas/crnpay/ui/i18n";

const en = {
  setupTitle: "Set up your page",
  setupTagline: "Pick where donations arrive. The preview shows what your viewers will see.",
  subdomain: "Page address",
  subdomainHint: "Can’t be changed later",
  streamerName: "Name on the page",
  streamerNameHint: "Shown as the page heading",
  tokens: "Accept donations in",
  accept: "Accept {symbol} on {network}",
  address: "Receiving address",
  zpub: "Extended public key (zpub)",
  zpubHint:
    "Each donation gets its own address derived from it. Spending keys never leave your wallet.",
  etherscanKey: "Etherscan API key",
  trongridKey: "TronGrid API key",
  apiKeyHint: "Free key from the provider. Used only by your page to watch payments.",
  create: "Create page",
  previewLabel: "Preview of your donation page",
  subdomainInvalid:
    "Use 4–30 lowercase letters, digits or dashes, not starting or ending with a dash.",
  subdomainReserved: "This address is reserved. Pick another one.",
  tokensRequired: "Pick at least one way to donate.",
  unknownToken: "This option isn’t available anymore.",
  apiKeyRequired: "Required for the options you picked.",
  previewName: "Your name",
  subdomainTaken: "This address is taken. Pick another one.",
  instanceExists: "You already have a page.",
  subdomainStarted: "You already reserved “{subdomain}”. Use it to finish setting up.",
  apiKeyRejected: "The provider didn’t accept this key.",
  requestFailed: "Something went wrong. Try again in a moment.",
  homeTitle: "Your donation page",
  statusDeploying: "Your page is being deployed…",
  statusFailed: "Deployment failed. Please try again later.",
  openPage: "Open",
  loginTitle: "Sign in",
  continueWith: "Continue with {provider}",
  email: "Email",
  password: "Password",
  signIn: "Sign in",
  signOut: "Sign out",
  loginInvalid: "Wrong email or password.",
  loginFailed: "Sign-in didn’t work. Try again.",
  tryAgain: "Try again",
  settingsTagline: "Change how your page looks and where donations arrive.",
  apply: "Apply changes",
  applyConfirm: "Apply these changes to your live page? It will restart if an API key changed.",
  cancel: "Cancel",
  statusReady: "Your page is live.",
  confirmApply: "Apply",
  confirmRegenerate: "Regenerate",
  donationPage: "Donation page",
  donationPageHint: "Share this link with viewers. Test mode adds a fake Test Token to try alerts.",
  openTestMode: "Test mode",
  alertPage: "Alert page for OBS",
  alertPageHint: "Add it as a browser source in OBS. Anyone with this link sees your alerts.",
  copy: "Copy",
  copied: "Copied",
  regenerate: "Regenerate",
  regenerateConfirm:
    "Generate a new key? The current Alert page and test mode links stop working, so update OBS afterwards.",
  apiKeySavedHint: "A key is saved. Type a new one to replace it, or leave empty to keep it.",
  instanceMissing: "Your page wasn’t found. Reload and try again.",
} as const;

export type Strings = Record<keyof typeof en, string>;

const ru: Strings = {
  setupTitle: "Настройте страницу",
  setupTagline: "Выберите, куда приходят донаты. Превью показывает, что увидят зрители.",
  subdomain: "Адрес страницы",
  subdomainHint: "Изменить потом нельзя",
  streamerName: "Имя на странице",
  streamerNameHint: "Показывается в заголовке",
  tokens: "Принимать донаты в",
  accept: "Принимать {symbol} в сети {network}",
  address: "Адрес для получения",
  zpub: "Расширенный публичный ключ (zpub)",
  zpubHint:
    "Для каждого доната из него выводится свой адрес. Ключи для трат не покидают ваш кошелёк.",
  etherscanKey: "API-ключ Etherscan",
  trongridKey: "API-ключ TronGrid",
  apiKeyHint: "Бесплатный ключ провайдера. Нужен только вашей странице для отслеживания платежей.",
  create: "Создать страницу",
  previewLabel: "Превью страницы донатов",
  subdomainInvalid:
    "Используйте 4–30 строчных латинских букв, цифр или дефисов, без дефиса в начале и конце.",
  subdomainReserved: "Этот адрес зарезервирован. Выберите другой.",
  tokensRequired: "Выберите хотя бы один способ доната.",
  unknownToken: "Этот вариант больше недоступен.",
  apiKeyRequired: "Нужен для выбранных вариантов.",
  previewName: "Ваше имя",
  subdomainTaken: "Этот адрес занят. Выберите другой.",
  instanceExists: "У вас уже есть страница.",
  subdomainStarted:
    "Вы уже заняли адрес «{subdomain}». Используйте его, чтобы завершить настройку.",
  apiKeyRejected: "Провайдер не принял этот ключ.",
  requestFailed: "Что-то пошло не так. Попробуйте ещё раз чуть позже.",
  homeTitle: "Ваша страница донатов",
  statusDeploying: "Страница разворачивается…",
  statusFailed: "Развёртывание не удалось. Попробуйте позже.",
  openPage: "Открыть",
  loginTitle: "Вход",
  continueWith: "Продолжить через {provider}",
  email: "Почта",
  password: "Пароль",
  signIn: "Войти",
  signOut: "Выйти",
  loginInvalid: "Неверная почта или пароль.",
  loginFailed: "Не удалось войти. Попробуйте ещё раз.",
  tryAgain: "Попробовать снова",
  settingsTagline: "Измените вид страницы и куда приходят донаты.",
  apply: "Применить изменения",
  applyConfirm: "Применить изменения к живой странице? Если сменился API-ключ, она перезапустится.",
  cancel: "Отмена",
  statusReady: "Страница работает.",
  confirmApply: "Применить",
  confirmRegenerate: "Сменить",
  donationPage: "Страница донатов",
  donationPageHint:
    "Поделитесь ссылкой со зрителями. Тестовый режим добавляет фейковый Test Token для проверки алертов.",
  openTestMode: "Тест",
  alertPage: "Страница алертов для OBS",
  alertPageHint:
    "Добавьте её в OBS как источник «Браузер». Любой, у кого есть ссылка, видит ваши алерты.",
  copy: "Копировать",
  copied: "Скопировано",
  regenerate: "Сменить",
  regenerateConfirm:
    "Сгенерировать новый ключ? Текущие ссылки на алерты и тестовый режим перестанут работать — обновите их в OBS.",
  apiKeySavedHint: "Ключ сохранён. Введите новый, чтобы заменить, или оставьте поле пустым.",
  instanceMissing: "Страница не найдена. Обновите и попробуйте снова.",
};

const dictionaries: Record<Locale, Strings> = { en, ru };

export function stringsFor(locale: Locale): Strings {
  return dictionaries[locale];
}

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
