import { decide, notice } from "./Feedback";
import React, { useState, useEffect } from "react";
import { api } from "./data";
export function Team({ a }) {
  const [teams, set] = useState([]),
    [msg, say] = useState(""),
    [name, type] = useState("");
  const ready = a.auth.user && a.cap.db;
  const [pending, lock] = useState(false);
  const [loaded, markLoaded] = useState(false);
  async function run(body) {
    if (pending) return false;
    lock(true);
    say("");
    try {
      set(await api("auth/team?account=" + a.auth.user.id, body));
      markLoaded(true);
      if (body) notice(({create:"Board created.", invite:"Access granted.", revoke:"Access revoked.", add:"Issue added.",
        stage:"Stage updated.", remove:"Issue removed.", delete:"Board deleted.", leave:"You left the team."})[body.action]);
      return true;
    } catch (e) {
      say(e.message);
      return false;
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (ready) run();
  }, [ready]);
  if (!ready)
    return (
      <section className="panel">
        <h3>Shared team boards</h3>
        <p>
          Sign in with GitHub and connect MongoDB to share issue links and
          stages. Your personal notes remain private.
        </p>
        <button className="btn" onClick={() => a.nav("Settings")}>
          Open settings
        </button>
      </section>
    );
  return (
    <>
      <fieldset className="board-tools" aria-label="Team boards" disabled={pending}>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          run({ name, action: "create" }).then(ok => { if (ok) type(""); });
        }}
      >
        <input
          required
          aria-label="Team name" placeholder="New board name"
          maxLength={50}
          value={name}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary">Create board</button>
        <button type="button" className="btn" onClick={() => run()}>
          Refresh
        </button>
      </form>
      {msg && <p className="board-error" role="alert">{msg}</p>}
      {!loaded && !msg && <p role="status">Loading boards…</p>}
      {loaded && !teams.length && <p>Create a board to share issues with your teammates. Personal notes stay private.</p>}
      {teams.map((t) => {
        const owner = t.owner === String(a.auth.user.id);
        const act = (action, extra = {}) =>
          run({ action, id: t._id, ...extra });
        return (
          <section key={t._id} className="panel board-panel">
            <div className="board-label">{owner ? "Owner" : "Member"} · {t.cards.length} {t.cards.length === 1 ? "issue" : "issues"}</div>
            <h3>{t.name}</h3>
            <ul className="crew" aria-label="Board members">
              {t.members.map(m => <li key={m.id}>
                @{m.login}
                {owner && m.id !== t.owner && (
                  <button type="button" className="revoke-member" disabled={pending}
                    aria-label={"Revoke access for @" + m.login}
                    onClick={async () => {
                      if (await decide("Revoke access for @" + m.login + "?",
                        "They will lose access to “" + t.name + "”. Their existing cards will stay on the board.",
                        "Revoke access"))
                        act("revoke", { memberId: m.id });
                    }}>Revoke</button>
                )}
              </li>)}
            </ul>
            <div className="team-forms">
            {owner && (
              <form
                className="inline"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  act("invite", { login: form.elements.namedItem("login").value }).then(ok => { if (ok) form.reset(); });
                }}
              >
                <label>Invite a member
                  <input aria-label="GitHub username" placeholder="GitHub username" name="login" required /></label>
                <button className="btn">Grant access</button>
              </form>
            )}
            <form
              className="inline"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                  act("add", { url: form.elements.namedItem("link").value }).then(ok => { if (ok) form.reset(); });
              }}
            >
              <label>Add a GitHub issue
              <input
                name="link"
                required
                type="url"
                aria-label="Public GitHub issue URL" placeholder="https://github.com/owner/repo/issues/42"
              /></label>
              <button className="btn">Add issue</button>
            </form>
            </div>
            {!t.cards.length && <p className="team-empty">No issues yet. Paste a public issue link above to start tracking it here.</p>}
            {t.cards.map((c) => (
              <div className="metric" key={c._id}>
                <a
                  className="reference"
                  href={c.url}
                  rel="noreferrer"
                  target="_blank"
                >
                  {c.url.slice(19)}
                </a>
                <span>@{c.by}</span>
                <select aria-label={"Stage for " + c.url.slice(19)}
                  className="btn"
                  value={c.stage}
                  onChange={(e) =>
                    act("stage", { card: c._id, stage: e.target.value })
                  }
                >
                  {["Open", "Working", "In review", "Done"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button
                  className="btn"
                  onClick={async () => {
                    if (await decide("Remove this issue?", "Remove " + c.url.slice(19) + " from “" + t.name + "” for everyone. The GitHub issue stays unchanged.", "Remove issue"))
                      act("remove", { card: c._id });
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              className="btn board-danger risk-action"
              onClick={async () => {
                if (await decide(owner ? "Delete “" + t.name + "”?" : "Leave “" + t.name + "”?",
                  owner ? "Everyone will lose access to this board and its cards. GitHub issues stay unchanged. This can’t be undone."
                    : "You’ll lose access to this board. The owner can invite you again.",
                  owner ? "Delete board" : "Leave team"))
                  act(owner ? "delete" : "leave");
              }}
            >
              {owner ? "Delete board" : "Leave team"}
            </button>
          </section>
        );
      })}
      </fieldset>
    </>
  );
}
