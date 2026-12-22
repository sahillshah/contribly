const axios = require("axios");
function parse(raw, year) {
  const html = raw.replaceAll('\\"', '"');
  const counts = new Map(
    [
      ...html.matchAll(
        /<tool-tip[^>]* for="([^"]+)"[^>]*>\s*(No|[\d,]+) contributions? on/gi,
      ),
    ].map((m) => [m[1], m[2] === "No" ? 0 : Number(m[2].replaceAll(",", ""))]),
  );
  const days = [
    ...html.matchAll(
      /data-date="([\d-]+)"[^>]*id="([^"]+)"[^>]*data-level="(\d)"/g,
    ),
  ]
    .filter((m) => m[1].startsWith(year + "-"))
    .map((m) => ({ date: m[1], level: +m[3], count: counts.get(m[2]) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!days.length || days.some((d) => !Number.isFinite(d.count)))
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
