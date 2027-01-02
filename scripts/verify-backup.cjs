// Integrity check for accidental corruption. No DB connection or restore.
const fs = require("node:fs");
const { createHash } = require("node:crypto");

function digest(file) {
  const fd = fs.openSync(file, "r");
  try {
    const info = fs.fstatSync(fd);
    if (!info.isFile() || !info.size) throw Error("Expected a nonempty backup");
    const hash = createHash("sha256");
    const buffer = Buffer.alloc(65536);
    for (;;) {
      const bytes = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (!bytes) break;
      hash.update(buffer.subarray(0, bytes));
    }
    return hash.digest("hex");
  } finally { fs.closeSync(fd); }
}

function verify(file) {
  const sidecar = file + ".sha256";
  if (fs.statSync(sidecar).size > 66) throw Error("Invalid checksum");
  const expected = fs.readFileSync(sidecar, "utf8").trim();
  if (!/^[0-9a-f]{64}$/.test(expected) || digest(file) !== expected)
    throw Error("Backup integrity check failed");
}
if (require.main === module) {
  try {
    verify(process.argv[2]);
    console.log("Backup checksum matches. A restore drill is still required.");
  } catch {
    console.error("Cannot verify backup. Check the archive and its .sha256 file before restoring.");
    process.exitCode = 1;
  }
}
module.exports = { digest, verify };
