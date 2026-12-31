import { decide, notice } from "./Feedback";
import React, { useState, useEffect } from "react";
import { api } from "./data";
export const stages = [
  "Saved",
  "Requested",
  "Working",
  "PR submitted",
  "Merged",
  "Closed",
];
export function Track({ item: x, board, update }) {
  const record = board[x.id];
  const [msg, set] = useState("");
  function patch(change) {
    update((old) => ({
      ...old,
      [x.id]: { issue: x, stage: stages[0], ...old[x.id], ...change },
    }));
  }
  async function sync() {
    const link = record.pr
      ?.trim()
      .match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/pull\/(\d+)\/?$/);
    if (!link || link[1].toLowerCase() !== x.repo.toLowerCase())
      return set("Use a GitHub PR link from " + x.repo);
    set("Checking pull request…");
    try {
      const result = await api("work/" + x.repo + "/pulls/" + link[2]);
      patch({ stage: result.state });
      set(result.title + " · " + result.state);
    } catch (e) {
      set(e.message);
    }
  }
  if (!record)
    return (
      <button className="outline" onClick={() => patch({})}>
        + Add to contribution tracker
      </button>
    );
  return (
    <div className="track">
      <h3>Contribution tracker</h3>
      <label className="field">
        Stage
        <select
          value={record.stage}
          onChange={(e) => patch({ stage: e.target.value })}
        >
          {stages.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Personal notes
        <textarea
          value={record.notes || ""}
          maxLength={2000}
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </label>
      {!x.sample && (
        <>
          <label className="field">
            Pull request URL
            <input
              placeholder={"https://github.com/" + x.repo + "/pull/123"}
              value={record.pr || ""}
              onChange={(e) => patch({ pr: e.target.value })}
            />
          </label>
          <button className="outline" onClick={sync}>
            Sync PR status
          </button>
          <p role="status">{msg}</p>
        </>
      )}
      <button
        onClick={async () => {
          if (await decide("Remove from tracker?", x.title + " and its tracking notes will be removed. The GitHub issue stays unchanged.", "Remove entry")) {
            update((old) => {
              const next = { ...old };
              delete next[x.id];
              return next;
            });
            notice("Removed from tracker.");
          }
        }}
      >
        Remove from tracker
      </button>
    </div>
  );
}
export function CheckIssue({ item: x }) {
  const [status, set] = useState(null),
    [busy, wait] = useState(false),
    [error, err] = useState("");
  const [watch, monitor] = useState(false);
  useEffect(() => {
    if (!watch) return;
    const timer = setInterval(() => {
      if (!document.hidden && !busy) check();
    }, 125000);
    return () => clearInterval(timer);
  }, [watch, busy]);
  async function check() {
    wait(true);
    err("");
    try {
      set(await api("work/" + x.repo + "/issues/" + x.num));
    } catch (e) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button className="outline" disabled={busy} onClick={check}>
        {busy ? "Checking…" : "Check availability & interest"}
      </button>
      {error && <p>{error}</p>}
      {status && (
        <div className="track">
          <h3>{status.status}</h3>
          <label className="check">
            <input
              type="checkbox"
              checked={watch}
              onChange={(e) => monitor(e.target.checked)}
            />
            Recheck while visible every 125 seconds
          </label>
          <p>Assignees · {status.assignees.join(", ") || "None"}</p>
          <p>
            Possible interest · {status.people ?? "Unknown"} distinct commenters
          </p>
          <p>Assignment · {status.assignment}</p>
          <p>Possible assignment requests · {status.claims ?? "Unknown"}</p>
          <p>
            Open PR reference ·{" "}
            {status.pr == null ? "Unknown" : status.pr ? "Found" : "None seen"}
          </p>
          <p>
            {status.policy ||
              "Assignment policy unclear. Ask before starting work."}
          </p>
          <p>
            Checks up to 100 comments and timeline events each. Verify on
            GitHub. Checked {new Date(status.checked).toLocaleTimeString()}.
          </p>
        </div>
      )}
    </>
  );
}
