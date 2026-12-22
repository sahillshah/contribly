// Content-based nearest neighbours from the local workspace.
function features(x) {
  return new Set(
    [
      x.repo,
      x.lang,
      x.level,
      ...(x.labels || []),
      ...((x.title || "").match(/[\w+#]{4,}/g) || []),
    ]
      .filter(Boolean)
      .map((t) => String(t).toLowerCase()),
  );
}
function similarity(x, y) {
  const left = features(x),
    right = features(y);
  return (
    [...left].filter((t) => right.has(t)).length /
    Math.sqrt(left.size * right.size || 1)
  );
}
export function personal(x, examples) {
  const nearest = examples
    .filter((y) => x.id !== y.id)
    .map((y) => similarity(x, y))
    .sort((a, b) => b - a)
    .slice(0, 3);
  return (
    (nearest.reduce((a, b) => a + b, 0) / Math.max(1, nearest.length)) * 60 +
    (x.score || x.quality?.score || 0) * 0.4
  );
}
export function forecast(x, board) {
  const matches = Object.values(board)
    .filter(
      (r) =>
        r.issue.id !== x.id && r.pr && ["Merged", "Closed"].includes(r.stage),
    )
    .map((r) => ({ weight: similarity(x, r.issue), won: r.stage === "Merged" }))
    .filter((r) => r.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 20);
  if (matches.length < 5) return null;
  const total = matches.reduce((a, r) => a + r.weight, 0);
  return {
    n: matches.length,
    percent: Math.round(
      (100 * (1 + matches.reduce((a, r) => a + r.weight * Number(r.won), 0))) /
        (2 + total),
    ),
  };
}
