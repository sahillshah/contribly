// Designed for Task Scheduler or cron on a private, persistent host.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");

function privatePath(value) {
  if (!value || !path.isAbsolute(value)) throw Error("Expected absolute backup and config paths");
  const actual = fs.realpathSync(value);
  const rel = path.relative(fs.realpathSync(path.join(__dirname, "..")), actual);
  if (!path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep))
    throw Error("Keep backup data and credentials outside the checkout");
  return actual;
}
function backup(env, run = spawnSync) {
  const dir = privatePath(env.CONTRIBLY_BACKUP_DIR);
  const config = privatePath(env.CONTRIBLY_DUMP_CONFIG);
  const db = env.CONTRIBLY_BACKUP_DB;
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(db || "")) throw Error("Set CONTRIBLY_BACKUP_DB explicitly");
  const name = path.join(dir, "contribly-" + Date.now() + "-" + randomUUID() + ".archive.gz");
  const temp = name + ".partial";
  const sidecar = name + ".sha256";
  let created = false;
  const fd = fs.openSync(temp, "wx", 0o600);
  try {
    try {
      const result = run("mongodump", ["--config=" + config, "--db=" + db, "--gzip", "--archive"],
        {stdio:["ignore",fd,"ignore"], timeout: 1800000});
      if (result.status !== 0 || !fs.fstatSync(fd).size)
        throw Error("Dump failed or empty. Check tools, configuration, network and permissions.");
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    const checksum = require("./verify-backup.cjs").digest(temp);
    const handle = fs.openSync(sidecar, "wx", 0o600);
    created = true;
    try {
      fs.writeFileSync(handle, checksum + "\n");
      fs.fsyncSync(handle);
    } finally { fs.closeSync(handle); }
    fs.renameSync(temp, name);
    return name;
  } catch (e) {
    if (created) fs.rmSync(sidecar, { force: true });
    fs.rmSync(temp,{force:true});
    throw e;
  }
}
if (require.main === module) {
  try { console.log("Backup and checksum written", path.basename(backup(process.env))); }
  catch {
    console.error("Backup failed. Check private paths, database configuration and mongodump.");
    process.exitCode = 1;
  }
}
module.exports = backup;
