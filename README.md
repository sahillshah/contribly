# Contribly Premium

A standalone full-stack release candidate based on sahillshah/contribly at 8850c3d and the v2 redesign. Keep the original repo and v2 intact until this build has been reviewed. This package has no unpublished edits from your laptop, credentials, installed modules or Git history.

## Windows setup

1. Stop the older local Contribly process with Ctrl+C if it is using port 5000.
2. Extract the entire ZIP to a new folder. Use Node.js 24 with npm.
3. Double-click Start-Contribly.cmd in the folder containing package.json. The first start downloads locked dependencies with npm ci and builds React. Leave the window open. If the browser does not open, visit http://localhost:5000.
4. Press Ctrl+C to stop the server. After changing client code, rebuild with npm.cmd run build --prefix client.

Alternatively, in PowerShell in the extracted root run

```powershell
npm.cmd run setup
npm.cmd test
npm.cmd start
```

To edit with live reload, start the server and use npm.cmd run dev --prefix client in another terminal. Vite proxies /api to port 5000. Use the combined Express app on port 5000 for account features.

## First session

- Discover opens 12 public GitHub issues captured on December 21, 2026. Each short title and summary is an editorial paraphrase. The GitHub button opens the original issue. The snapshot stays available without GitHub and does not imply current availability. Refresh searches GitHub and may reuse results for ten minutes.
- Choose Analyze profile and enter a username. Profile analysis reads public activity, excludes forked repositories and estimates skills. First requests can take time. Retry a profile search to force a new analysis. Analytics reads the yearly public contribution calendar and records daily skill estimates when you analyze a profile. GitHub HTML changes or unavailable public data can interrupt calendar loading. Selecting a different profile does not create a different account.
- On a selected issue, use Check availability before starting work. This inspects the current issue, up to 100 comments and 100 timeline entries, and common contribution documents. The result can be cached for two minutes. Comments and PR references are clues only. Confirm with a maintainer. This app never posts, claims or submits work on GitHub.
- Files suggests source paths. Explore browses public repositories and reports the median response time in a sample of up to eight recently updated threads, using at most 50 comments per thread. Files over 120 KB open on GitHub. Plan tracks five steps, notes, project setup suggestions and a PR link. Review commands against the source project before running them.
- Start working adds a card to My work and Tracker. Change its stage by dragging or using the menu. Paste a PR link from the same repository and use Sync PR status to check its current state on demand. Home counts are based on your tracker.
- Saved keeps bookmarks. Learn builds practice tasks from detected technologies and missing skills. Notifications checks new searches and supports optional scheduled checks. GSoC searches annual organizations, public project titles, technologies and mentor names.
- Settings controls theme, export, cloud data and local workspace removal. Your local browser stores work, bookmarks, notes and alerts by GitHub ID or guest. Local records remain after logout. Use a private device. Guest records remain separate after login. The offline review HTML has independent storage.

## Live services

The application starts without a database or a login. Public GitHub endpoints are subject to request quotas. To configure services locally, copy server/.env.example to server/.env, set only the needed variables, then restart. Never send credentials in chat, put them in the client, or commit this file.

- GITHUB_TOKEN should be restricted to public read access. Without it, analysis samples up to two repositories for dependency and commit evidence. The profile can summarize more repositories by language. Transient upstream failures can reduce evidence. Search checks repository health for up to five distinct repositories without a token or twelve with a token.
- MONGODB_URI enables public developer profile snapshots and authenticated workspace copies. /api/health reports database status. Public browsing can work while the database is offline.
- For optional GitHub OAuth, register an OAuth app with homepage http://localhost:5000 and callback http://localhost:5000/api/auth/callback. Configure APP_ORIGIN=http://localhost:5000, GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET on the server. The server uses a one-time state value and PKCE, retrieves the GitHub identity and retains the session in memory for up to eight hours. Restart signs users out. Sign-in prefills your username.
- With login and MongoDB connected, use Settings to upload a workspace or load it on another device. Manual and automatic sync are version checked and limited to 750 KB. Loading replaces local state after confirmation. Export first. Deleting the cloud workspace is separate from clearing local records and does not remove public profile analysis records.
- For the optional local assistant, leave GROQ_API_KEY empty and run Ollama on the Express host at 127.0.0.1 port 11434. Set OLLAMA_MODEL to an installed model name shown by ollama list. Restart Express. The issue and question are sent to this local model. Review generated guidance. Keep this feature disabled on a public server unless access controls and compute limits are configured.

## Scoring

Snapshot and guest cards show issue quality. Personalized fit weighs skill overlap 40%, issue quality 20%, repository health 15%, difficulty fit 20% and unassigned status 5%. Caps are 39 for no detected overlap, 59 for a missing essential skill and 60 for unclear requirements. These scores are heuristics rather than success probabilities. Response time is reported separately. Inferred technology signals and difficulty can be wrong.

## Integration and release

The release commit is based on 8850c3d. See GITHUB.md for integration with your existing checkout. The included GitHub Actions workflow runs setup and tests. For a single Express deployment use the project root, build with npm run setup, start with npm start, and set APP_ORIGIN and CLIENT_URL to your HTTPS origin with a matching GitHub callback. Leave VITE_API_URL unset for same-origin use. If keeping separate Vercel and Render hosts, VITE_API_URL must point to the new backend origin and CLIENT_URL to the client. Use one origin for account and cloud features.

Before a public rollout verify your own OAuth callback, cloud upload and restore across two devices, provider quotas, data retention and session behavior. Multi-instance deployments need shared session storage. 
## Release features

- Settings → Enable auto sync uploads bookmarks, tracker data, notes, alerts, skill history and shortlists after edits and checks for updates every minute while open. On conflicting changes, pause auto sync, export local JSON, then use Load from cloud to replace this device's state. Reapply any local changes manually. Keep one active tab per workspace.
- Notifications → Enable background checks requires sign-in and MongoDB. Sync the workspace first. Every 15 minutes the running Express process checks up to ten linked PRs and five watches per account, rotating larger lists. Checks use up to five recently created unassigned issues per term. Use owner/repo, a supported language or title keywords. The inbox holds 25 results. Linked PR status replaces manual stages. Quotas, server sleep and provider errors can delay or miss changes. Use one always-on instance. Stopping auto sync alone does not disable scheduled checks.
- For optional mail set SMTP_HOST, SMTP_PORT (465 for TLS or 587 for STARTTLS), SMTP_FROM, SMTP_USER and SMTP_PASS. Restart and sign in again. The GitHub app requests user:email when mail is configured. Turning on email stores the verified primary address for digests of new matches and PR transitions. Turning it off clears the stored subscription address. Failed messages are reported in Notifications and are not retried.
- Discover → For you uses nearest-neighbor similarity to bookmarks and tracked issues combined with fit or quality. After analyzing a profile with AI configured, the match button compares up to 12 results. Assistant → Review diff accepts up to 5,500 characters. Never include private code or secrets. Experimental merge estimates use up to 20 similar tracker outcomes, require at least five, and use a smoothed similarity-weighted rate. Manual stages affect the estimate. No predictive accuracy has been established.
- Archive data came from https://summerofcode.withgoogle.com/api/program/2026/organizations/ and https://summerofcode.withgoogle.com/api/archive/programs/2026/projects/ and equivalent 2025 and 2024 endpoints. Run python scripts/archive.py from the root to refresh and rebuild. Repeated organizations count once per season. Past mentors may no longer be available. The Discover GSoC shortlist filter uses the separate curated GitHub mapping.
- render.yaml is a single-service deployment template. Set HTTPS origin variables without a trailing slash, complete the provider callback, and add optional mail variables privately. No hosted resources are created by unpacking the ZIP.
- Run npm test to exercise the server, model adapter and workspace logic. For an isolated MongoDB test, start an empty disposable local MongoDB on port 27027 and run node server/checks/mongo.cjs. It uses the contribly_checks database and mocked GitHub responses. Run npm run build --prefix client -- --mode standalone for an inline-compatible preview build.

## Premium setup and limits

- Open Insights on an issue to inspect the last 50 recently updated closed PRs, related merged titles and completed issue matches. A title overlap is a lead. Competition counts distinct commenters expressing interest and can include false positives. Assignment cues use contribution-guide wording. Availability supports optional visible-tab polling every 125 seconds. Review the original thread before starting. Dormancy uses a 180-day push threshold.
- Use Compare with up to three repositories. Opportunities lists public GitHub search matches. Check bounty legitimacy and event eligibility independently. Portfolio lists up to 30 public merged PRs by username, including personal projects. GraphQL runs when a token is configured with a REST fallback. A portfolio link depends on a reachable running app. Team boards use numeric GitHub IDs, have up to 20 members and 100 cards each, and share issue URLs, stages and last editor with members. Refresh to pull updates. Only grant access to trusted collaborators. Deleting cloud data deletes your boards, leaves others and removes subscriptions. Your prior username can remain on shared cards.
- Ctrl+K opens the command palette. Quick start walks through discovery. Home controls dashboard widgets. Learn and GSoC have separate milestones. Assistant includes editable local templates. Model drafts use Groq or optional local Ollama. PWA caching covers visited UI assets, never API responses. Reload once online to prime the cache.
- Configure REDIS_URL for a dedicated Redis instance. BullMQ handles scheduled scans and Redis caches repository signals. Other cache entries stay in process. Monitor aggregate process statistics and the last observed core API quota in Settings. Check server logs for errors. A single always-on server is assumed. REDIS_URL is optional. For owned GitHub repos set GITHUB_WEBHOOK_SECRET and register /api/hooks/github with application/json and the same secret. Issue comments, issues and PR events invalidate related caches and request an alert scan at most once a minute. Other projects rely on polling. Webhooks require repository administration.
- To opt into weekly tracker totals in Notifications, configure verified email first. Changing alert preferences restarts the seven-day interval. For optional Discord delivery set DISCORD_OWNER_ID to the one authorized numeric GitHub account and DISCORD_WEBHOOK_URL to a channel webhook on discord.com. Enable delivery in that account. Only enable for a trusted channel. No test message is sent.
- Chrome developer mode can load extensions/chrome unpacked. Click the action on a public GitHub issue or repository. For VS Code copy extensions/vscode into a folder named contribly-local.contribly-open-1.0.0 inside the user .vscode/extensions directory and restart. Run Contribly: Open GitHub issue or repository from the command palette. Both extensions target localhost port 5000 and are provided as source.
- The optional GitHub Actions secret RENDER_DEPLOY_HOOK enables deployment on a successful main push. Do not configure multiple automatic deploy triggers. No deployment is triggered by the import script.

## Groq cloud assistant

1. Create a key at https://console.groq.com/keys and keep it private. Add GROQ_API_KEY to server/.env for local use. For deployment, set the same variable privately in the Express host's environment. Never put it in a VITE variable, commit it or send it in chat.
2. Groq takes precedence over Ollama. Serve the UI and API on one origin, set APP_ORIGIN to that exact origin and register its /api/auth/callback with GitHub OAuth. Use HTTPS in production. Restart Express and sign in again.
3. Open Discover, choose an issue, then Assistant. Ask a short question and verify a useful response. Settings shows configuration only. Requests use openai/gpt-oss-120b through Groq. The service sends the submitted question, issue content, file hints, skill summaries or pasted code relevant to each action to Groq. Use public material only. Secret detection is partial.
4. The app limits requests to 3 per signed-in user per minute, 8 per server per minute, and 90 per server per UTC day. These in-memory counters reset on restart. Provider limits can be lower. Use a free account without paid billing for a free-only setup. Check actual quotas at https://console.groq.com/settings/organization/limits. Use shared limits and sessions before scaling across servers.
