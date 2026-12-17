# Irida

[Open Irida](https://irida.dmitry-weiner.workers.dev) · [Русская версия](README.ru.md) · [Project status (in Russian)](PLAN.md) · [Security model (in Russian)](SECURITY.md)

Irida is a mobile-first web app for one-to-one text conversations. Sign in with Google, share a contact link, and start chatting. The interface follows your browser's language preferences and supports English, Russian, and Hebrew with right-to-left layout. English is the fallback. You can change the language in **Profile**.

**Encryption is off by default.** The server can read ordinary messages. For a protected conversation, both participants should exchange public keys over a trusted channel and verify the fingerprints. Irida's encryption protocol is experimental and has not been independently audited.

## Install Irida

Open [Irida](https://irida.dmitry-weiner.workers.dev) in a browser and choose **Install Irida** on the sign-in screen or in **Profile**. The button opens the browser's installation prompt when available. Otherwise, it shows instructions for your device.

| Device | Manual installation |
| --- | --- |
| iPhone or iPad | In Safari, tap **Share → Add to Home Screen**. Enable **Open as Web App** if shown, then tap **Add**. |
| Android | In Chrome, open **⋮ → Add to Home screen** and choose **Install** or **Create shortcut**. |
| Desktop | In Chrome or Edge, select the install icon in the address bar. In Safari on macOS, choose **File → Add to Dock**. |

Irida needs an internet connection for messaging. If the installed app asks for your keys, link it from the browser where you first set up encryption or restore an encrypted backup.

## Start a protected chat

1. In **Profile**, share your contact link. Open the link in the other browser and add the contact.
2. Each participant selects **Share public key** and sends their card over a separate trusted channel.
3. Open the chat, tap the lock, and paste or scan the other person's public key. Compare the fingerprint with them before confirming.
4. Confirmation enables encryption for this chat on this device. The other person controls their own setting. Turning the lock off hides encrypted history and sends new messages as plain text.

To link a device, sign in to the same Google account and select **Profile → Receive keys** on the new device. On the linked device, scan that QR code under **Send keys to my device**. Only scan a code displayed on your own device. The code expires after two minutes.

Download an encrypted backup from **Profile** and protect it with a long, separate passphrase. Refresh it after adding contacts or rotating keys. Clearing site data removes local keys. Google sign-in alone cannot recover encrypted messages. Long-term keys allow access to past messages, so the protocol does not provide forward secrecy.

## Reply to a message

On desktop, **Enter** sends the message and keeps focus in the input. **Shift+Enter** inserts a line break.

Tap or click a message and choose **Reply**. Check the preview above the input, then send your response. Use **×** or **Esc** to cancel the reply and keep your draft. Select a quote to jump to the original. A new message in the open chat brings you back to the latest messages.

A reply stores the original message ID. If the original is hidden or deleted, its text stays out of the preview. The lock above the input shows whether your new message will be encrypted. If you have an older version open, reload it to read encrypted replies.

## Run locally

Use Node.js 24.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:8787 in two browser profiles. Choose distinct test names for two people, or use the same name in another profile to simulate a second device. Local sign-in by name requires HTTP loopback and the explicit `LOCAL_TEST=yes` flag set by the development command. Keep the development server off public tunnels.

React, TypeScript, and Vite serve the UI from the same origin as the Cloudflare Workers API. D1 stores accounts, sessions, contacts, and message history. Durable Objects notify clients of updates over WebSockets. Clients fetch history in batches of 40 messages.

## Test

```sh
npm run verify
npm run browser:install
npm run test:e2e
```

The verification command runs cryptography tests, type checks, the client build, and a Worker deployment dry run. Playwright starts a local Worker with an isolated D1 database under `.wrangler/test`. The QR test uses a simulated camera stream from a second browser.

To run the local tests in WebKit and check the published site in both browsers, use the following commands.

```sh
npx playwright install chromium webkit
npm run test:e2e -- --browser=webkit
npm run smoke
```

The smoke test checks the published sign-in screen, access controls, manifest, icon, and service worker. It does not sign in to a Google account.

## Deploy to Cloudflare

The existing deployment uses the `irida` database in [wrangler.jsonc](wrangler.jsonc). From an authenticated environment, run `npm run deploy` to build the client, apply remote migrations, and deploy the Worker.

For a separate deployment, follow these steps.

1. Check your accounts with `gh api user --jq .login` and `npx wrangler whoami`. If needed, run `gh auth login` and `npx wrangler login`.
2. Run `npx wrangler d1 create irida` and replace `database_id` in `wrangler.jsonc` with the returned UUID. Confirm the target account and database before applying migrations.
3. For a new checkout without a Git remote, `npm run repo` creates a private GitHub repository under the active account. It stops if `origin` already exists.
4. Run `npm run deploy`. Sign-in stays disabled until Google OAuth is configured.
5. Create a **Web application** client in [Google Cloud](https://console.cloud.google.com/auth/clients). Register the exact callback URL `https://YOUR_HOST/api/callback`. For public registration, select an external audience and publish the app. Irida requests the [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) scopes `openid` and `profile`.
6. Set the credentials with `npx wrangler secret put GOOGLE_ID` and `npx wrangler secret put GOOGLE_SECRET`. Test sign-in with two accounts on the final domain.
7. For Web Push, use `wrangler secret put` to set `VAPID_PUBLIC`, `VAPID_PRIVATE`, and `VAPID_SUBJECT`. Use base64url-encoded P-256 keys and a contact URI such as `mailto:admin@example.org`. Notifications show only the app name.

The Google setup and smoke scripts target the existing Irida domain. For that deployment, the exact callback is `https://irida.dmitry-weiner.workers.dev/api/callback`. Save the downloaded OAuth client JSON as `.env.google.json` in the project root and run `npm run google`. The script validates the callback, uploads the credentials to Cloudflare Secrets, and checks the redirect with PKCE.

Keep credentials, D1 dumps, and key backups out of Git. For local Google sign-in, set the credentials in the ignored `.dev.vars` file and register the corresponding localhost callback.

## Deploy with GitHub Actions

Pushes and pull requests run checks. Production deployment is manual. Open **Actions → Irida → Run workflow** and select **main**. The workflow applies migrations and publishes the Worker after tests pass.

This repository already has both secrets in the `production` environment. For another repository, set `CLOUDFLARE_ACCOUNT_ID` and create a dedicated [Cloudflare account API token](https://dash.cloudflare.com/?to=/:account/api-tokens) with **Workers Scripts → Write** and **D1 → Write** for the deployment account. See the [Cloudflare GitHub Actions guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/). To set or rotate the token, run the command below from the repository and enter the token at the prompt.

```sh
gh secret set CLOUDFLARE_API_TOKEN --env production
```
