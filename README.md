# Contribly

Find a GitHub issue that fits your skills, check whether someone is already working on it, and track your contribution through pull request review.

**[Try Contribly](https://contribly-puce.vercel.app/)** · [Run locally](#run-locally) · [Configuration](docs/setup.md) · [Contribute](#contribute)

![Discover in dark mode, with a list of issues alongside the selected issue’s quality score, availability check and description](docs/images/discover.png)

## From issue to pull request

1. **Find a starting point.** Open **Discover** and filter by language, difficulty, organization or repository. Try typing a language into the filter. Choose **Analyze profile** to rank issues using a public GitHub username.
2. **Check the discussion.** Open **Overview → Check availability & interest**. Look for assignments, linked pull requests and comments from other contributors. Read the original thread and the repository’s contribution guide before starting.
3. **Understand the change.** Use **Files** to locate relevant code and **Plan** to keep notes. When an AI provider is configured, **Assistant** can suggest reproduction steps, draft a question for the maintainer or review a public diff.
4. **Track your work.** Select **Start working**, then open **Tracker**. After you create a pull request on GitHub, paste its URL into your plan and sync its status.

Starting work adds an issue to your own tracker. It does not assign the issue, post a comment or submit a pull request on GitHub.

> **Reading the feed**
>
> A feed labeled *Snapshot* contains bundled examples. Use **Refresh** for a GitHub search. Fit and difficulty scores are estimates. Check the original issue for current requirements and maintainer feedback.

## Explore projects

**Compare** puts up to three repositories side by side. **GSoC** lets you search the 2024–2026 Google Summer of Code archives by organization, technology, project or mentor. Save a shortlist and check the current program before applying.

<details>
<summary>View the GSoC archive and navigation in light mode</summary>

![GSoC archive showing the season selector, project search, organization cards and shortlist controls](docs/images/gsoc.png)

</details>

| Where | What you can do |
| --- | --- |
| Home | Resume a contribution, review your feed and watch repositories. |
| Team | Share a board with invited GitHub users and track public issues together. |
| Notifications | Follow searches and linked pull requests. Scheduled checks require a running server. |
| Analytics and Portfolio | Review public activity, skill estimates and merged pull requests. |
| Settings | Export workspace data, manage sync and switch themes. |

Press **Ctrl + K** to open the command palette.

## Run locally

Use **Node.js 24** with npm and Git. Run these commands from a terminal.

```sh
git clone https://github.com/sahillshah/contribly.git
cd contribly
npm run setup
npm start
```

Open **[localhost:5000](http://localhost:5000)**. The setup script installs dependencies for both the server and client from their lockfiles, then builds the React app. On Windows, you can also double-click `Start-Contribly.cmd` after cloning.

**Guest mode works without a database, API keys or GitHub sign-in.** Public GitHub searches need network access and are subject to GitHub’s rate limits. If you want account sync, team boards or an AI assistant, follow the [setup guide](docs/setup.md).

### Workspace and privacy

- Guest data stays in the current browser. Signing in opens a separate workspace. Review guest tasks on Home before copying them into your account.
- Signing out leaves browser data on the device. Export important work in Settings before clearing local data or loading a cloud copy.
- Public profile analysis and GitHub sign-in are separate. You can analyze a public username without signing in.
- When using Groq, your prompt and the context you include go to that provider. Use public material only. Check source links and generated suggestions before acting on them.

[Read the privacy policy](https://contribly-puce.vercel.app/privacy)

## Contribute

The [React and Vite client](client/src) calls the [Express API](server/routes). [Server services](server/services) handle GitHub requests, ranking, caching and model access. MongoDB supports persistent account features.

1. Fork the repository and create a branch for one change.
2. Run `npm start` in one terminal. For live UI edits, run `npm run dev --prefix client` in another. Use the combined app on port 5000 for OAuth testing.
3. Build the client and run the server tests from the repository root.

   ```sh
   npm run build --prefix client
   npm test
   ```

4. Open a pull request with the problem, your change and how you tested it. For UI changes, include desktop and mobile screenshots with personal data removed.

[Browser tests and release checks](PHASE8.md) · [Deployment and integrations](docs/setup.md) · [Third-party notices](Third-Party-Notices.txt)
