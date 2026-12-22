const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jobs = require("../services/automation");
const { githubApi } = require("../services/githubClient");
require("../routes/auth");
async function run() {
  const id = require("node:crypto").randomUUID();
  const lib = mongoose.model("Workspace");
  await mongoose.connect("mongodb://127.0.0.1:27027/contribly_checks");
  try {
    await lib.create({
      _id: id,
      version: 1,
      payload: JSON.stringify({
        board: {
          1: {
            issue: { id: 1, repo: "example/lib" },
            pr: "https://github.com/example/lib/pull/8",
            stage: "Working",
          },
        },
      }),
    });
    await jobs.prefs.create({ _id: id });
    githubApi.get = async () => ({ data: { merged: true } });
    const tick = jobs.start(lib);
    await tick();
    await tick();
    const row = await lib.findById(id);
    assert.equal(row.version, 2);
    assert.equal(JSON.parse(row.payload).board[1].stage, "Merged");
    assert.equal((await jobs.prefs.findById(id)).status, "Up to date");
    assert.equal(
      (
        await lib.updateOne(
          { _id: id, version: 1 },
          { $set: { payload: "stale" } },
        )
      ).modifiedCount,
      0,
    );
    console.log(
      "MongoDB worker, workspace, idempotency and stale write check passed",
    );
  } finally {
    await jobs.prefs.deleteOne({ _id: id });
    await lib.deleteOne({ _id: id });
    await mongoose.disconnect();
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
