const test = require("node:test");
const assert = require("node:assert/strict");
const { assess } = require("../routes/work");

const policy = (guide) => assess({ state: "open" }, [], [], guide).assignment;

test("prohibiting work without assignment is a requirement", () => {
  for (const guide of [
    "Do not start work without being assigned.",
    "Never submit a PR without assignment.",
    "You must be assigned before starting work.",
  ]) assert.equal(policy(guide), "Likely required", guide);
});

test("explicit permission and negated requirements remain optional", () => {
  for (const guide of [
    "You can contribute without being assigned.",
    "Assignment is not required.",
    "No assignment is necessary.",
  ]) assert.equal(policy(guide), "May be optional", guide);
});

test("avoid guessing when instructions are ambiguous or unrelated", () => {
  assert.equal(policy("Ask about assignment."), "Check guidelines");
  assert.equal(policy("Run the tests."), "Unknown");
  assert.equal(policy("You do not need a fork but must be assigned."), "Likely required");
});
