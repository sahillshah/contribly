const test = require("node:test");
const assert = require("node:assert/strict");
const { parse } = require("../services/calendar");

test("calendar preserves original markup and sorts days", () => {
  const cell = (n, t) =>
    '<td data-date="2026-01-0' + n +
    '" id="day' + n + '" data-level="1"><tool-tip for="day' + n +
    '">' + t + " on January";
  assert.deepEqual(
    parse(cell(2, "1 contribution") + cell(1, "No contributions"), 2026)
      .map((day) => day.count),
    [0, 1],
  );
  assert.throws(() => parse("", 2026), /No calendar/);
});

test("calendar parses day and tooltip attributes in any order", () => {
  const html = `
    <td id="day2" data-level="2" data-date="2026-12-31"></td>
    <td data-date="2026-12-30" id="day1" data-level="0"></td>
    <tool-tip id="tip2" for="day2">1,234 contributions on December 31st.</tool-tip>
    <tool-tip for="day1">No contributions on December 30th.</tool-tip>
  `;
  assert.deepEqual(parse(html, 2026), [
    { date: "2026-12-30", level: 0, count: 0 },
    { date: "2026-12-31", level: 2, count: 1234 },
  ]);
});

test("calendar rejects a day with missing tooltip rather than hiding it", () => {
  const html = `
    <td data-date="2026-12-30" id="day1" data-level="0"></td>
    <td id="day2" data-level="1" data-date="2026-12-31"></td>
    <tool-tip for="day1">No contributions on December 30th.</tool-tip>
  `;
  assert.throws(() => parse(html, 2026), /No calendar/);
});

test("calendar ignores dates outside the selected year", () => {
  const html = `
    <td id="next" data-date="2027-01-01" data-level="1"></td>
    <td data-date="2026-12-31" id="day" data-level="1"></td>
    <tool-tip for="day">1 contribution on December 31st.</tool-tip>
  `;
  assert.deepEqual(parse(html, 2026), [
    { date: "2026-12-31", level: 1, count: 1 },
  ]);
});
