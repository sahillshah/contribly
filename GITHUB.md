# Connect Premium to sahillshah/contribly

The ZIP includes the application and a Git bundle. Extract the entire archive outside the original repository. Keep the bundle beside Connect-GitHub.cmd and Connect-GitHub.cjs. These three files are distribution tools, separate from the application commit.

1. Install Git and Node.js 24. Double-click Connect-GitHub.cmd in the extracted folder. Paste the path of your original local Git checkout, such as the folder returned by git rev-parse --show-toplevel. A folder from GitHub's Download ZIP has no Git metadata. Press Enter instead to clone the public repository into an unused sibling folder.
2. The importer verifies origin and the bundle parent, fetches a local release commit and creates a separate worktree named contribly-premium-work on feature/contribly-premium. Your original checkout, branch and local work stay in place. The new directory shares the original repository's origin. No GitHub password or token is required for a local import. Publishing requires your own authenticated account with write access.
3. Open contribly-premium-work in VS Code. Keep any existing local edits in the old folder and review them separately. The release starts from 8850c3d. Only changes committed in that base are inherited. If main has moved, fetch origin and merge the latest origin/main in the premium worktree before publishing. Resolve any conflicts there. Carefully reapply relevant uncommitted changes and tests from the original folder. No .env file is copied. Configure the new server/.env locally.
4. Double-click Start-Contribly.cmd. Run npm.cmd test in the premium folder. The release untracks previously committed server/node_modules. npm ci regenerates dependencies without adding them to Git.
5. After review, from the new folder run the following commands in PowerShell.

    git status
    git remote -v
    git log -1 --oneline
    git push -u origin feature/contribly-premium

Open https://github.com/sahillshah/contribly/compare/main...feature/contribly-premium and review the pull request. Check the deployment preview and tests before merging. Never force push over main. Existing Vercel and Render projects might redeploy on merge. For the included same-origin setup use the project root with npm run setup and npm start. If retaining split hosts, see README.md for limitations.

If the branch already exists, run git worktree list and open its existing folder. The importer deliberately refuses to replace a branch or directory. Run git worktree remove only when you have saved all work and no longer need a worktree.
