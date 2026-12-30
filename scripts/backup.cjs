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
  const fd = fs.openSync(temp, "wx", 0o600);
  try {
    try {
      const result = run("mongodump", ["--config=" + config, "--db=" + db, "--gzip", "--archive"],
        {stdio:["ignore",fd,"ignore"], timeout: 1800000});
      if (result.status !== 0 || !fs.fstatSync(fd).size)
        throw Error("Dump failed or empty. Check tools, configuration, network and permissions.");
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    fs.renameSync(temp, name);
    return name;
  } catch (e) {
    fs.rmSync(temp,{force:true});
    throw e;
  }
}
if (require.main === module) console.log("Backup written", path.basename(backup(process.env)));
module.exports = backup;
