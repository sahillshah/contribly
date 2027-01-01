# Running Contribly with optional services

[Back to the README](../README.md)

Start with the [local setup](../README.md#run-locally). Enable only the services you need. Copy [the example environment file](../server/.env.example) to `server/.env` if you do not already have one. Restart Express after changing it. Keep credentials out of client code, screenshots and Git.

## GitHub and workspace sync

| Goal | Server configuration |
| --- | --- |
| Increase GitHub API quota | Set `GITHUB_TOKEN` with only the public read access needed. |
| Store profile snapshots | Set `MONGODB_URI`. Check [local health](http://localhost:5000/api/health) for the database status. |
| Sign in | Set `APP_ORIGIN`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. |
| Sync work, share boards and schedule checks | Configure both OAuth and MongoDB. |

For local sign-in, use a separate GitHub OAuth app with these values.

| Field | Value |
| --- | --- |
| Homepage URL | `http://localhost:5000` |
| Authorization callback URL | `http://localhost:5000/api/auth/callback` |
| Server `APP_ORIGIN` | `http://localhost:5000` |

Open the combined app on port 5000. Sessions are held in memory for up to eight hours. Restarting the server signs users out. Email access is requested separately for optional notifications.

In **Settings**, export a local copy before enabling auto sync or loading a cloud workspace. Sync uses version checks and a 750 KB payload limit. If versions conflict, pause sync, export local JSON, load the cloud copy and manually reapply any local changes. Keep one active tab per workspace.

Deleting cloud data also deletes boards you own, removes subscriptions and leaves shared teams. It is separate from clearing local browser data. Shared cards can retain your previous username.

## Assistant

- **Groq** — set `GROQ_API_KEY` on the server and configure GitHub sign-in. Groq takes precedence when both providers are configured. Requests are limited to three per signed-in user per minute, eight per server per minute and 90 per server per UTC day. Counters reset on restart. Provider quotas also apply.
- **Ollama** — leave `GROQ_API_KEY` empty. Run Ollama at `127.0.0.1:11434` on the Express host and set `OLLAMA_MODEL` to an installed model shown by `ollama list`. Keep local inference private unless you have configured access and resource limits.

Open an issue and select **Assistant**. Try asking “What would be the smallest reproducible example?” Where available, opt into public source excerpts to check suggestions against specific lines. Depending on the action, the model may receive issue text, file hints, excerpts, skill summaries or pasted diffs. Secret filtering is partial. Never submit credentials or private code.

## Deployment

### One Express service

Build from the repository root with `npm run setup` and start with `npm start`. See [render.yaml](../render.yaml). Set `NODE_ENV=production`, use the public HTTPS origin for both `APP_ORIGIN` and `CLIENT_URL`, and leave `VITE_API_URL` unset. Use origins without trailing slashes. Register the public origin followed by `/api/auth/callback` in the production OAuth app.

### Vercel frontend with a Render API

The hosted project uses Vercel’s `client` root and the [Vercel rewrites](../client/vercel.json) to serve API requests under the frontend origin. **If you fork the project, replace the API destination with your own backend before deploying.** Review the hosted-domain checks in [data.js](../client/src/data.js) and [Views.jsx](../client/src/Views.jsx).

For same-origin proxying, leave `VITE_API_URL` unset. Set `APP_ORIGIN` and `CLIENT_URL` to the public frontend origin and register that origin’s `/api/auth/callback` with GitHub. Check sign-in, refresh, logout and cloud restore with a test account after deployment.

The [checks workflow](../.github/workflows/checks.yml) can call a configured `RENDER_DEPLOY_HOOK` after a successful push to main. Use one deployment trigger. Review [release checks, monitoring and backups](../PHASE8.md) before rollout.

## Background jobs and integrations

- **Notifications** — sync your workspace and enable background checks separately. A running Express process checks linked pull requests and watches every 15 minutes. Server sleep, API limits and upstream failures can delay results. Pausing auto sync does not turn off scheduled checks.
- **Email** — configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER` and `SMTP_PASS`. Opt into delivery with a verified address in Notifications. Weekly tracker summaries require email delivery.
- **Discord** — configure `DISCORD_OWNER_ID` with the authorized numeric GitHub account ID and `DISCORD_WEBHOOK_URL` with the trusted channel webhook. Enable delivery from that account.
- **Redis** — set `REDIS_URL` for BullMQ jobs and repository signal caching. Sessions and other in-memory state still assume one server instance.
- **GitHub webhooks** — for repositories you administer, configure `GITHUB_WEBHOOK_SECRET` and send JSON events to `/api/hooks/github` with the same secret. Issues, comments and pull requests trigger cache updates.
- **Local shortcuts** — load [the Chrome extension](../extensions/chrome) unpacked or install [the VS Code extension](../extensions/vscode) locally. Both open public GitHub links in Contribly on port 5000.

## Archive data

The GSoC archive uses Google’s public [organization](https://summerofcode.withgoogle.com/api/program/2026/organizations/) and [project](https://summerofcode.withgoogle.com/api/archive/programs/2026/projects/) data for 2026 and equivalent endpoints for 2024 and 2025. Mentor names refer to that season. Run `python scripts/archive.py` from the root, review the generated data and rebuild the client. The Discover shortlist filter uses a separate curated repository mapping.
