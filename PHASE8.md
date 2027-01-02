# Phase 8 operations

## Validate before merging

Run the client production build and npm test at the repository root after installing dependencies with npm run setup. The browser test uses a local static server with mocked API responses. It covers guest saves, tracker persistence on desktop, rate limits, archive loading and signed-in sync failure. It never calls a production account.

    python -m pip install playwright
    python -m playwright install chromium
    python scripts/browser_smoke.py

## Release

Once Render reports the main commit as live, use PowerShell in the checkout.

    git fetch origin
    node scripts/check-release.cjs https://contribly-ag2s.onrender.com (git rev-parse origin/main)

The check expects the combined client and API, connected database, exact short release identifier, JS content type, auth enabled and latency fields. Confirm a real sign-in, save and reload separately. If a check fails, compare the deployed commit with the expected commit and review the logs. For a confirmed regression, use the previous known-good deployment in Render, repeat the check with its commit and revert the offending change on a new Git branch. Check deployment settings before the next release. Code rollback does not revert database writes. No production changes happen through this checker.

GET /api/status reports nearest-rank p95Ms per group over the latest 256 completed calls in this process. Samples reset on restart. API groups include server time. githubApi and groqApi measure outbound calls through the instrumented clients. Concurrent calls can overlap, so accumulated upstreamMs can exceed elapsed ms. Search logs by the X-Request-Id shown on server errors. Five consecutive provider failures open that provider's circuit for 30 seconds. Rate limits use their own handling.

## Optional database backup

Use managed snapshots if configured. Otherwise install MongoDB Database Tools with config support on a trusted always-on host. Use an encrypted private destination outside Git with enough space and access limited to the backup account. Create a private YAML config outside Git with a uri field for a dedicated read-only connection. Use the same database name in the URI and the explicit database setting. Keep credentials out of commands, logs and screenshots.

Set these environment variables for the backup account before running node scripts/backup.cjs.

- CONTRIBLY_BACKUP_DIR points to an existing private directory using an absolute path.
- CONTRIBLY_DUMP_CONFIG points to the private YAML file using an absolute path.
- CONTRIBLY_BACKUP_DB names the application database.

Check that the first dump succeeds and contains the required collections. Schedule node with the absolute script path in Windows Task Scheduler after testing. Monitor exit codes and archive age, retain independent encrypted copies and configure retention separately. No automatic deletion is included. This is a logical dump of one database and can reflect concurrent writes. It does not back up browser-only guest data, environment settings or deployment configuration.

For a restore drill use an isolated disposable MongoDB instance with no production connectivity. Run mongorestore with --gzip and --archive pointing to the backup and the isolated destination URI. Verify collection counts, indexes and sample workspace versions against the expected dataset. Do not restore over production. Record the restore date and duration. A successful dump by itself does not prove recoverability.

[MongoDB dump reference](https://www.mongodb.com/docs/database-tools/mongodump/) · [Restore reference](https://www.mongodb.com/docs/database-tools/mongorestore/)

## Session controls and recovery checks

Keep NODE_ENV set to production. SESSION_HOURS is optional and accepts one integer from 1 through 8. The default is eight hours from login. Requests do not extend it. Settings lets users end other established sessions on the current server. Deleting cloud data ends existing sessions for the account on that server. Local browser copies and GitHub authorization remain. Session storage is per process. Multiple replicas need shared session storage for deployment-wide revocation.

New backups include a matching .archive.gz.sha256 file. Keep both files together on private encrypted storage. Verify the archive before an isolated restore drill.

~~~powershell
node scripts/verify-backup.cjs "D:\PrivateBackups\replace-with-archive-name.archive.gz"
if ($LASTEXITCODE -ne 0) { throw "Do not restore this archive" }
~~~

The check detects accidental changes against the saved checksum. It cannot establish authenticity if both files were replaced. Older backups without checksums need independent verification. Use the isolated restore instructions above. Backup scheduling and encryption remain operator-managed.

Weekly Dependabot configuration covers client and server npm dependencies and GitHub Actions. Review proposed changes and CI results before merging. Check the repository's Dependabot settings and job logs after merging this configuration.
