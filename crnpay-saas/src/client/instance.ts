import "./styles/instance.css";

interface Issue {
  field: string;
  message: string;
}

interface PreviewResponse {
  html: string;
  issues: Issue[];
}

type Status =
  { state: "deploying" } | { state: "ready"; url: string } | { state: "failed"; message: string };

const PREVIEW_DELAY_MS = 300;
const PREVIEW_WIDTH = 1280;
const SUFFIX_GAP_PX = 24;
const STATUS_POLL_MS = 3000;
const STATUS_TONES = { deploying: "caution", ready: "final", failed: "error" } as const;
const COPIED_MS = 2000;

const form = document.querySelector<HTMLFormElement>("#instance-form");
const isUpdate = form?.dataset["mode"] === "update";
const statusBanner = document.querySelector<HTMLElement>("#status");
const preview = document.querySelector<HTMLIFrameElement>("#preview");
const frame = document.querySelector<HTMLElement>(".preview-frame");
const formError = document.querySelector<HTMLElement>("#form-error");

const touched = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let lastHtml = "";
let latestRequest = 0;

const inputValue = (selector: string): string =>
  form?.querySelector<HTMLInputElement>(selector)?.value ?? "";

const apiKeyPresent = (selector: string): boolean => {
  const input = form?.querySelector<HTMLInputElement>(selector);
  return (input?.value.trim() ?? "") !== "" || input?.hasAttribute("data-saved") === true;
};

const checkedTokens = (): HTMLInputElement[] =>
  Array.from(form?.querySelectorAll<HTMLInputElement>('input[name="tokens"]:checked') ?? []);

function readForm() {
  return {
    subdomain: inputValue("#subdomain").trim().toLowerCase(),
    streamerName: inputValue("#streamerName"),
    tokens: checkedTokens().map((input) => ({
      id: input.value,
      value: inputValue(`[data-token-value="${input.value}"]`),
    })),
    apiKeys: {
      etherscan: inputValue("#etherscanKey"),
      trongrid: inputValue("#trongridKey"),
    },
  };
}

function readDraft() {
  const { apiKeys, ...draft } = readForm();
  return {
    ...draft,
    apiKeys: {
      etherscan: apiKeys.etherscan.trim() !== "" || apiKeyPresent("#etherscanKey"),
      trongrid: apiKeys.trongrid.trim() !== "" || apiKeyPresent("#trongridKey"),
    },
  };
}

function syncVisibility(): void {
  const checked = new Set(checkedTokens().map((input) => input.value));
  const neededKeys = new Set(
    checkedTokens().map(
      (input) => input.closest<HTMLElement>("[data-api-key-for]")?.dataset["apiKeyFor"],
    ),
  );
  form?.querySelectorAll<HTMLInputElement>("[data-token-value]").forEach((input) => {
    input.disabled = !checked.has(input.dataset["tokenValue"] ?? "");
  });
  form?.querySelectorAll<HTMLElement>("[data-api-key]").forEach((field) => {
    field.hidden = !neededKeys.has(field.dataset["apiKey"]);
  });
  tabs().forEach((tab) => {
    tab.toggleAttribute("data-enabled", checked.has(tab.dataset["tab"] ?? ""));
  });
}

const tabs = (): HTMLButtonElement[] =>
  Array.from(form?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);

function selectTab(selected: HTMLButtonElement): void {
  for (const tab of tabs()) {
    const isSelected = tab === selected;
    tab.setAttribute("aria-selected", String(isSelected));
    tab.tabIndex = isSelected ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
    if (panel) {
      panel.hidden = !isSelected;
    }
  }
}

const TAB_KEYS: Readonly<Record<string, (index: number, count: number) => number>> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowDown: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  ArrowUp: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
};

function onTabKey(event: KeyboardEvent): void {
  const move = TAB_KEYS[event.key];
  const all = tabs();
  const index = all.findIndex((tab) => tab === event.target);
  const next = move && index >= 0 ? all[move(index, all.length)] : undefined;
  if (!next) {
    return;
  }
  event.preventDefault();
  selectTab(next);
  next.focus();
}

function showIssues(issues: Issue[]): void {
  form?.querySelectorAll<HTMLElement>(".error").forEach((element) => {
    element.textContent = "";
  });
  form?.querySelectorAll("[aria-invalid], [data-invalid]").forEach((element) => {
    element.removeAttribute("aria-invalid");
    element.removeAttribute("data-invalid");
  });
  const banner: string[] = [];
  for (const issue of issues) {
    const error = document.getElementById(`${issue.field}-error`);
    if (!error) {
      banner.push(issue.message);
      continue;
    }
    if (!touched.has(issue.field)) {
      continue;
    }
    error.textContent = issue.message;
    document.getElementById(issue.field)?.setAttribute("aria-invalid", "true");
    const panel = error.closest<HTMLElement>('[role="tabpanel"]');
    if (panel) {
      document
        .getElementById(panel.getAttribute("aria-labelledby") ?? "")
        ?.toggleAttribute("data-invalid", true);
    }
  }
  if (formError) {
    formError.textContent = banner.join(" ");
    formError.hidden = banner.length === 0;
  }
}

function showRequestFailed(): void {
  if (formError) {
    formError.textContent = form?.dataset["requestFailed"] ?? "";
    formError.hidden = false;
  }
}

async function fetchPreview(): Promise<PreviewResponse | undefined> {
  try {
    const response = await fetch("/preview", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(readDraft()),
    });
    if (response.status === 401) {
      latestRequest++;
      window.location.assign("/login");
      return undefined;
    }
    return response.ok ? ((await response.json()) as PreviewResponse) : undefined;
  } catch {
    return undefined;
  }
}

async function refresh(): Promise<void> {
  const request = ++latestRequest;
  const result = await fetchPreview();
  if (request !== latestRequest) {
    return;
  }
  if (!result) {
    showRequestFailed();
    return;
  }
  const { html, issues } = result;
  if (html !== lastHtml) {
    updatePreview(html);
    lastHtml = html;
  }
  showIssues(issues);
}

function updatePreview(html: string): void {
  const target = preview?.contentDocument;
  if (!preview || !target || target.URL !== "about:srcdoc") {
    if (preview) {
      preview.srcdoc = html;
    }
    return;
  }
  const next = new DOMParser().parseFromString(html, "text/html");
  target.documentElement.lang = next.documentElement.lang;
  target.body.replaceChildren(
    ...Array.from(next.body.childNodes, (node) => target.importNode(node, true)),
  );
}

function fieldOf(target: EventTarget | null): string | undefined {
  if (!(target instanceof HTMLInputElement)) {
    return undefined;
  }
  return target.name === "tokens" ? "tokens" : target.id;
}

function onInput(event: Event): void {
  const field = fieldOf(event.target);
  if (field) {
    touched.add(field);
  }
  syncVisibility();
  clearTimeout(timer);
  timer = setTimeout(() => {
    void refresh();
  }, PREVIEW_DELAY_MS);
}

function fitSubdomain(): void {
  const input = form?.querySelector<HTMLInputElement>("#subdomain");
  const suffix = input?.parentElement?.querySelector<HTMLElement>(".unit");
  if (input && suffix) {
    input.style.paddingRight = `${String(suffix.offsetWidth + SUFFIX_GAP_PX)}px`;
  }
}

function fitPreview(): void {
  if (frame) {
    frame.style.setProperty("--preview-scale", String(frame.clientWidth / PREVIEW_WIDTH));
  }
}

form?.addEventListener("input", onInput);
form?.querySelector<HTMLElement>('[role="tablist"]')?.addEventListener("click", (event) => {
  const tab =
    event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>('[role="tab"]')
      : null;
  if (tab) {
    selectTab(tab);
  }
});
form?.querySelector<HTMLElement>('[role="tablist"]')?.addEventListener("keydown", onTabKey);
function confirmed(dialog: HTMLDialogElement | null): Promise<boolean> {
  if (!dialog) {
    return Promise.resolve(true);
  }
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => {
        resolve(dialog.returnValue === "confirm");
      },
      { once: true },
    );
  });
}

async function submit(): Promise<void> {
  if (isUpdate && !(await confirmed(document.querySelector("#apply-dialog")))) {
    return;
  }
  const button = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (button) {
    button.disabled = true;
  }
  try {
    const response = await fetch(isUpdate ? "/instance" : "/instances", {
      method: isUpdate ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(readForm()),
    });
    if (response.ok) {
      window.location.replace("/");
      return;
    }
    if (response.status === 401) {
      window.location.assign("/login");
      return;
    }
    if (response.status !== 422) {
      showRequestFailed();
      return;
    }
    const { issues } = (await response.json()) as { issues: Issue[] };
    issues.forEach((issue) => touched.add(issue.field));
    showIssues(issues);
  } catch {
    showRequestFailed();
  } finally {
    if (button) {
      button.disabled = false;
    }
  }
}

function showStatus(status: Status): void {
  if (!statusBanner) {
    return;
  }
  statusBanner.dataset["state"] = status.state;
  statusBanner.className = `banner banner-${STATUS_TONES[status.state]}`;
  const message = statusBanner.querySelector<HTMLElement>("#status-message");
  if (status.state === "failed" && message) {
    message.textContent = status.message;
  }
}

async function pollStatus(): Promise<void> {
  const response = await fetch("/status");
  if (response.status === 401 || response.status === 404) {
    window.location.assign("/");
    return;
  }
  if (response.ok) {
    showStatus((await response.json()) as Status);
  }
}

function scheduleStatus(): void {
  if (!statusBanner || statusBanner.dataset["state"] === "ready") {
    return;
  }
  setTimeout(() => {
    pollStatus()
      .catch((error: unknown) => {
        console.warn("status check failed", error);
      })
      .finally(scheduleStatus);
  }, STATUS_POLL_MS);
}

async function copyAlertLink(button: HTMLButtonElement): Promise<void> {
  const link = document.querySelector<HTMLAnchorElement>("#alert-url");
  if (!link) {
    return;
  }
  try {
    await navigator.clipboard.writeText(link.href);
  } catch {
    showRequestFailed();
    return;
  }
  const label = button.textContent;
  button.textContent = button.dataset["copied"] ?? label;
  setTimeout(() => {
    button.textContent = label;
  }, COPIED_MS);
}

async function regenerateAlertKey(): Promise<void> {
  if (!(await confirmed(document.querySelector("#regenerate-dialog")))) {
    return;
  }
  try {
    const response = await fetch("/instance/alert-key", { method: "POST" });
    if (response.status === 401) {
      window.location.assign("/login");
      return;
    }
    if (!response.ok) {
      showRequestFailed();
      return;
    }
    window.location.reload();
  } catch {
    showRequestFailed();
  }
}

const copyButton = document.querySelector<HTMLButtonElement>("#copy-alert");
copyButton?.addEventListener("click", () => {
  void copyAlertLink(copyButton);
});
document.querySelector("#regenerate-alert")?.addEventListener("click", () => {
  void regenerateAlertKey();
});
scheduleStatus();

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  void submit();
});
if (frame) {
  new ResizeObserver(fitPreview).observe(frame);
}
const subdomainSuffix = form?.querySelector<HTMLElement>("#subdomain + .unit");
if (subdomainSuffix) {
  new ResizeObserver(fitSubdomain).observe(subdomainSuffix);
}
syncVisibility();
