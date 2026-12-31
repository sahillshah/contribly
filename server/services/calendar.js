const axios = require("axios");
function parse(raw, year) {
  const html = raw.replaceAll('\\"', '"');
  const attributes = (tag) =>
    Object.fromEntries(
      [...tag.matchAll(/(?:^|\s)([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
    );
  const counts = new Map(
    [
      ...html.matchAll(
        /<tool-tip\b([^>]*)>\s*(No|[\d,]+) contributions? on/gi,
      ),
    ].map((m) => [
      attributes(m[1]).for,
      m[2] === "No" ? 0 : Number(m[2].replaceAll(",", "")),
    ]),
  );
  const days = [...html.matchAll(/<td\b([^>]*)>/gi)]
    .map((m) => attributes(m[1]))
    .filter((a) => a["data-date"]?.startsWith(year + "-"))
    .map((a) => ({
      date: a["data-date"],
      level: /^\d$/.test(a["data-level"] ?? "") ? Number(a["data-level"]) : NaN,
      count: a.id ? counts.get(a.id) : undefined,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (
    !days.length ||
    days.some((d) => !Number.isFinite(d.count) || !Number.isFinite(d.level))
  )
    throw Error("No calendar");
  return days;
}
async function calendar(user, year) {
  const end = [
    year + "-12-31",
    new Date().toISOString().slice(0, 10),
  ].sort()[0];
  const { data } = await axios.get(
    "https://github.com/users/" +
      user +
      "/contributions?from=" +
      year +
      "-01-01&to=" +
      end,
    { adapter: "fetch", timeout: 15000, headers: { "Accept-Language": "en" } },
  );
  return parse(data, year);
}
module.exports = { parse, calendar };
