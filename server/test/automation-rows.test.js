const test = require("node:test");
const assert = require("node:assert/strict");
const { scan } = require("../services/automation");

test("a malformed saved PR row does not stop valid background checks", async () => {
  const valid = {
    issue: { id: 2, repo: "example/lib" },
    pr: "https://github.com/example/lib/pull/8",
    stage: "Working",
  };
  const db = {
    board: {
      empty: null,
      invalid: { pr: 42 },
      missingIssue: { pr: "https://github.com/example/lib/pull/7" },
      valid,
    },
  };
  const paths = [];
  const api = {
    get: async (path) => {
      paths.push(path);
      return { data: { merged: true } };
    },
  };
  const result = await scan(db, api);
  assert.deepEqual(paths, ["/repos/example/lib/pulls/8"]);
  assert.equal(valid.stage, "Merged");
  assert.equal(result.news.length, 1);
  assert.ok(result.warnings.includes("PR"));
});
