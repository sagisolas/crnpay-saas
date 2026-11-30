import "./styles/home.css";

type Status =
  { state: "deploying" } | { state: "ready"; url: string } | { state: "failed"; message: string };

const POLL_MS = 3000;

const banner = document.querySelector<HTMLElement>("#status");
const message = document.querySelector<HTMLElement>("#status-message");
const link = document.querySelector<HTMLAnchorElement>("#status-link");

function show(status: Status): void {
  if (!banner) {
    return;
  }
  banner.dataset["state"] = status.state;
  if (status.state === "failed" && message) {
    message.textContent = status.message;
  }
  if (status.state === "ready" && link) {
    link.href = status.url;
  }
}

async function poll(): Promise<void> {
  const response = await fetch("/status");
  if (response.status === 401 || response.status === 404) {
    window.location.assign("/");
    return;
  }
  if (response.ok) {
    show((await response.json()) as Status);
  }
}

function schedule(): void {
  if (banner?.dataset["state"] === "ready") {
    return;
  }
  setTimeout(() => {
    poll()
      .catch((error: unknown) => {
        console.warn("status check failed", error);
      })
      .finally(schedule);
  }, POLL_MS);
}

schedule();
