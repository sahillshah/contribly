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
export function ageDays(x, now = Date.now()) {
  const updated = Date.parse(x.updatedAt);
  return Number.isFinite(updated) ? Math.max(0, Math.floor((now - updated) / 86400000)) : null;
}

export function personal(x, examples) {
  const nearest = examples
    .filter((y) => x.id !== y.id)
    .map((y) => similarity(x, y))
    .sort((a, b) => b - a)
    .slice(0, 3);
  const overlap = nearest.reduce((a, b) => a + b, 0) / Math.max(1, nearest.length);
  // Guest search has no developer skills. Keep real zero-fit scores for analyzed profiles.
  const fit = x.guest || x.snapshot ? x.quality?.score : x.score;
  const days = ageDays(x);
  const penalty = days >= 90 ? 15 : days >= 30 ? 7 : 0;
  const score = (fit ?? x.quality?.score ?? 0) * .65 + overlap * 35 - penalty;
  const cap = x.matchedFor && !x.guest && x.ranking?.reason ? (fit ?? 100) : 100;
  return Math.max(0, Math.min(score, cap));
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
