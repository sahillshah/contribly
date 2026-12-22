const test = require("node:test");
const assert = require("node:assert/strict");
const { similar, summarize } = require("../routes/signals");
const { assess } = require("../routes/work");
const { signed } = require("../services/infra");
test("merge metrics separate empty samples, dormant repositories and archived repositories", () => {
  const d = summarize(
    { pushed_at: "2021-03-01" },
    [{ merged_at: "yes" }, {}],
    [],
    Date.parse("2025-01-01"),
  );
  assert.equal(d.rate, 50);
  assert.equal(d.activity, "Dormant");
  assert.equal(d.activityScore, null);
  const absent = summarize({ archived: true }, null, []);
  assert.equal(absent.rate, null);
  assert.equal(absent.activity, "Archived");
});
test("matching fixes must share meaningful words", () => {
  const rows = similar("fix panel resize when hidden", [
    { title: "Fix header" },
    { title: "panel resize" },
    { title: "hidden icon" },
  ]);
  assert.deepEqual(
    rows.map((x) => x.overlap),
    [2, 1],
  );
});
test("repeated claims count as one commenter, with a separate policy signal", () => {
  const c = { body: "Please assign me", user: { login: "blue" } };
  const x = assess(
    { state: "open" },
    [c, c],
    [],
    "You must be assigned before starting work.",
  );
  assert.equal(x.people, 1);
  assert.equal(x.assignment, "Likely required");
});
test("signed webhook rejects altered or unsigned input", () => {
  const body = Buffer.from('{"ok":true}');
  const sig =
    "sha256=" +
    require("crypto")
      .createHmac("sha256", "fixture")
      .update(body)
      .digest("hex");
  assert.equal(signed(body, sig, "fixture"), true);
  assert.equal(signed(Buffer.from("changed"), sig, "fixture"), false);
  assert.equal(signed(body, "", "fixture"), false);
});
test("integration endpoints accept only a known category and valid GitHub identifiers", async (t) => {
  const app = require("../server");
  const s = app.listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => s.close());
  const root = "http://127.0.0.1:" + s.address().port + "/api/";
  for (const p of [
    "signals/opportunities/unknown",
    "signals/open/user/name/bad",
    "signals/portfolio/bad!",
  ])
    assert.equal((await fetch(root + p)).status, 400);
  assert.equal((await fetch(root + "auth/team")).status, 401);
  assert.equal((await fetch(root + "status")).status, 200);
});
