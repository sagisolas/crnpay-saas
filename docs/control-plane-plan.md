# Control plane UI plan

Status: design settled 2026-11-28 (grilling session). Not built yet. Amends `CLAUDE.md`, see [Changes to CLAUDE.md](#changes-to-claudemd).

## User flow

```
login ──► setup (no instance yet) ──► home
                                        │  settings
                                        └──────────► setup page in settings mode ──► home
```

- **Login:** our own page. One button per provider ("Continue with GitHub", "Continue with Twitch"). On `local` and `staging` also a password form for pre-seeded test identities. Each button submits the Kratos login flow with `provider=<name>`. The first social sign-in registers the user, so there is no separate registration page.
- **Setup and settings:** one page. The form is on the left, the live donation page preview on the right, and the preview moves below the form under about 900 px (no tabs). In setup mode the fields are empty and the button says "Create instance". In settings mode the fields are filled and the button says "Save".
- **Home:** the donation page preview at full size, with control-plane UI drawn over it:
  - A profile icon menu with the avatar and name, the Alert page link, the test mode link, a rotate `ALERT_KEY` button and sign out.
  - A Settings button.
  - An "Open live page" link to the real subdomain.
  - A status banner (see [Status](#status)).
- **Routing:** `/` sends a signed-out user to login, a user without an instance to setup, and everyone else to home.

## Reusing crnpay UI

- crnpay is published as `@sagisolas/crnpay` to GitHub Packages by `.github/workflows/package.yml` on every `v*` tag, with the version taken from the tag. It contains the compiled `dist` (with `.d.ts` files) and `config.default.json`.
- The control plane depends on it by version. That version is the one crnpay pin: package `1.0.2` matches image `1.0.2`.
- `file:` and registry installs give a single `hono` copy, which the JSX context needs. `link:` would not.
- crnpay's `exports`:
  - `./config` and `./env`: `parseConfig`, `mergeConfig`, `parseEnv`
  - `./ui/*`: `DonatePage`, `Layout`, `Button`, `I18nProvider`, `tokenIcon` and the rest
  - `./shared/*`: `formatAmount`, the dictionaries
  - `./public/*`: the built `donate.css` and fonts
  - `./config.default.json`
- The built `./public/*` is exported instead of the source CSS, because the source CSS imports `@fontsource/*`, which are crnpay devDependencies.
- The control plane serves `crnpay/public` at `/assets/*`, because `Layout` and the CSS hard-code those paths. Its own assets live under `/cp/*`.
- `better-sqlite3` comes along as a crnpay dependency, but its build is declined (`allowBuilds: false`) and no exported module loads it.
- i18n: crnpay's `createI18n` and locales are reused, with extra strings for control-plane UI. The preview renders in the viewer's locale (`?lang`).
- The login page and the overlay use crnpay's `Layout`, `Button`, `LocaleSwitch` and `base.css`.

## Preview

- The server renders crnpay's `DonatePage` from a draft or saved config, merged with the pinned catalog.
- It is shown in `<iframe sandbox="allow-same-origin" srcdoc="…">` with `pointer-events: none`:
  - No `allow-scripts`, so `donate.js` never runs. No `allow-forms`, so nothing is submitted.
  - CSS from the control plane and crnpay can't clash.
  - The parent script sets the iframe's height from `contentDocument.scrollHeight`, so the page scrolls as a whole.
- On the setup page, form input is debounced (about 300 ms) and sent to `POST /preview`. It returns:
  - the rendered HTML
  - zod issues per field
  - whether the subdomain is free
- On home, the config comes from the `HelmRelease` `values`, read from the cluster on each page load.
- Real testing uses the "Open live page" link and the test mode link (`/?key=…`).

## Setup form

| Field | Notes |
|---|---|
| Subdomain | Setup only and can never be changed. Lowercase `[a-z0-9-]`, 4–30 characters, not starting or ending with `-`. A reserved list (`admin`, `auth`, `login`, `staging`, `status`, `support`, …). Names of 3 characters or fewer stay reserved for internal tools. |
| `streamerName` | Prefilled from the identity's name. |
| Tokens | Checkboxes from the pinned catalog. Each selected Token has an `address` or `zpub` field, depending on the Token. None are selected at first, and at least one is required. Catalog overrides such as `minimum` are not shown. |
| Etherscan key | Shown only when an EVM Token is selected. |
| TronGrid key | Shown only when a Tron Token is selected. |

API key behaviour:

- Write-only. A key that is set shows "set ✓ ••••abcd" with an empty input. An empty input keeps the current key, and a new value replaces it.
- A new key gets one test call. A failure or timeout is a field error that blocks the save:
  - Etherscan V2: `module=proxy&action=eth_blockNumber`, `chainid=1`.
  - TronGrid: `/wallet/getnowblock` with the `TRON-PRO-API-KEY` header.
- Unselecting every EVM or Tron Token does not delete the key from the Secret.

## Validation

1. **In the browser, while typing:** through `POST /preview`.
2. **On the server, on submit:** validated again before anything is written.

Both steps use crnpay's own pure functions from the pinned tag:

- `mergeConfig(defaults, overrides)` and `parseConfig(raw)` from `platform/config.ts`. `parseConfig` throws a `ZodError`, whose `.issues` become field errors.
- `parseEnv` from `platform/env.ts`, for the Secret's contents.
- The control plane checks the "an EVM Token needs `ETHERSCAN_API_KEY`, a Tron Token needs `TRONGRID_API_KEY`" rule itself, because in crnpay it lives in `main.ts`. If it drifts, the instance fails to start and shows `Ready=False`.

There is **no `validate-config` entrypoint and no pre-upgrade Job**. `values.schema.json` in the chart stays.

## State: no database in the control plane

| Data | Where it lives |
|---|---|
| Users and sessions | Ory Kratos |
| Instance config | `HelmRelease` `values` (the source of truth) |
| User → instance | Label `crnpay/owner=<Kratos identity id>` on the namespace, looked up with a label selector |
| `ALERT_KEY` | The `crnpay-env` Secret, read back by the control plane (only this key) |
| API keys | The `crnpay-env` Secret, never read back |
| Re-auth draft | The browser's `sessionStorage` |

- **`HelmRelease` values:** only what the Streamer entered: `streamerName`, `tokens: [{ id, address | zpub }]`, an optional `image.tag`, and `secretRevision`. The instance merges them with its own catalog at startup.
- **`secretRevision`:** a counter the control plane bumps whenever it changes the Secret. The chart copies it into a pod template annotation, so helm-controller's upgrade restarts the pod. Secret values never go into the values.
- **RBAC:** in addition to what's already planned, the control plane needs `get` on Secrets in `streamer-*` (for `ALERT_KEY`), and `list` on namespaces with a label selector.

## Creating and saving

1. Validate (see above), and test any new API keys.
2. Server-side apply, in order: the namespace `streamer-<subdomain>` (with the owner label), the `crnpay-env` Secret, then the `HelmRelease`. Every step is idempotent, so on any failure the user just submits again.
3. **One instance per account:** checked with a label lookup before creating anything. A race between two submits is an accepted risk.
4. **Subdomain taken:** creating the namespace fails because it already exists, and the form shows "taken". `POST /preview` also reports this while the user types.
5. Redirect to home.

## Status

- The banner shows only `HelmRelease` states: "Deploying…" while it is reconciling, nothing when it is `Ready=True`, and the error message when it is `Ready=False`.
- The home page polls `GET /status` every 3 s until the release is Ready, then shows the links.
- Whether Sablier has put the instance to sleep is not shown.

## Rotating `ALERT_KEY`

1. A confirmation dialog: "old Alert and test mode links stop working".
2. Generate a new key, rewrite the Secret and bump `secretRevision`.
3. No re-auth is needed.

## Identity: Ory Kratos

Kratos is a headless identity service: one Go binary using about 50 MB of RAM, with all screens built by us. A Node auth library (Better Auth) was considered and rejected, because it would put a database into the control plane.

- **Deployment:** Ory's official Helm chart, in the same namespace as the control plane: `platform`, and `staging-platform` for staging, so staging has its own Kratos and identities.
  - One replica, SQLite on a `local-path` PVC, and a Litestream sidecar backing up to S3.
  - The config file and identity schema live in git. Provider client secrets are SOPS-encrypted.
  - The admin API is reachable only from the control plane, enforced by a NetworkPolicy.
- **Same origin:** Traefik routes Kratos's public paths (`/self-service/*`, `/sessions/*` and the OIDC callbacks) on the control-plane host. So there is no CORS, and the session cookie is host-only.
- **Sign-in methods:**

  | Environment | Methods |
  |---|---|
  | `production` | GitHub and Twitch (generic OIDC). No passwords and no email. |
  | `staging` | GitHub, Twitch, and passwords for pre-seeded test identities only (no self-registration with a password). |
  | `local` | Passwords for pre-seeded test identities. No OAuth apps needed. |

  Verification and recovery are off, so no SMTP is needed. Passkeys may come later.
- **Sessions:** the Kratos session cookie, checked with `/sessions/whoami` on every request, with no cache. Signing out revokes the session on the server.
- **Account linking:** none. When an email already exists under another provider, the user sees "You already have an account, sign in with GitHub". Linking may come later as a profile-menu item.

### Re-auth before address changes

1. When a save changes any `address` or `zpub`, the client stores the draft in `sessionStorage`.
2. The server starts a Kratos login flow with `refresh=true`.
3. On return, the client sends the draft again on its own.
4. The server accepts the address change only if the session's `authenticated_at` is less than 5 minutes old.

Saves that change nothing but `streamerName` or keys, and creating the instance for the first time, need no re-auth.

**What it protects against:** a stolen control-plane session. **What it doesn't:** a taken-over browser, because GitHub or Twitch usually let the user straight through when they're already signed in there. Step-up to a passkey is a possible later upgrade.

## Code layout

- `control-plane/` is its own pnpm package in this repo, next to `helm-charts/` and `k8s/`.
- Stack: TypeScript, Hono with server-rendered JSX, zod, pino, and `@kubernetes/client-node`, the same as crnpay.
- The client is one small vanilla TypeScript bundle built with esbuild, with no framework. It handles the form → `POST /preview` updates, the iframe height, the `/status` polling and the re-auth draft.

## Changes to the crnpay repo

- Publish as `@sagisolas/crnpay` to GitHub Packages on `v*` tags (`package.yml`), with `exports` as listed in [Reusing crnpay UI](#reusing-crnpay-ui) and `declaration: true` in the build.
- **No `validate-config` entrypoint.**

## Changes to CLAUDE.md

These are to be applied to `CLAUDE.md` later. It hasn't been edited yet.

- **Accounts and identity:**
  - Sign-in goes through Ory Kratos with GitHub and Twitch, not Twitch only.
  - The subdomain is chosen at setup, not taken from the Twitch login.
  - The ≤3-character rule for internal tools becomes the subdomain's 4–30 character limit plus a reserved list.
  - Re-auth uses Kratos `refresh=true` plus `authenticated_at`, instead of OAuth `max_age=0`.
- **Security:**
  - Remove the audit log (deferred).
  - `ALERT_KEY` lives only in the Secret, not in a control-plane DB.
  - Control plane RBAC adds `get` on Secrets and `list` on namespaces.
- **Reconciliation:** the control plane has no database. Add `secretRevision` to the values.
- **Validation:** remove step 3 (the `validate-config` Job). The control plane uses crnpay's `mergeConfig`, `parseConfig` and `parseEnv`.
- **Platform:**
  - Control-plane Postgres and CloudNativePG are removed.
  - Kratos (with SQLite and Litestream) is added in `platform` and `staging-platform`.
  - Backups: replace "Postgres: CloudNativePG's built-in backups" with Kratos SQLite through Litestream.
- **Environments:** each environment has its own Kratos and OAuth apps. `local` and staging use pre-seeded password identities.
- **Changes to the crnpay repo:** remove the `validate-config` entrypoint, and publish `@sagisolas/crnpay` to GitHub Packages with the UI, config and public-asset exports.
- **Milestone 3:** drop "add the `validate-config` entrypoint" and the pre-upgrade Job. Change *done when* to: a bad config is rejected by the control plane's validation, and `Ready=False` covers chart and Kubernetes errors.
- **Milestone 5:**
  - Replace "Twitch sign-in" with Kratos (GitHub, Twitch, and passwords on `local` and staging).
  - Replace "CloudNativePG, the audit log" with "Kratos with SQLite and Litestream".
  - Add the preview with crnpay's UI.
- **Milestone 6:** remove the CloudNativePG backups, and add the Kratos Litestream backup.
- **Architecture diagram:** replace `Postgres (CNPG)` with `Kratos (SQLite)` in `ns: platform`.
