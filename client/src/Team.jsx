import React, { useState, useEffect } from "react";
import { api } from "./data";
export function Team({ a }) {
  const [teams, set] = useState([]),
    [msg, say] = useState(""),
    [name, type] = useState("");
  const ready = a.auth.user && a.cap.db;
  async function run(body) {
    try {
      set(await api("auth/team", body));
      say("");
    } catch (e) {
      say(e.message);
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
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          run({ name, action: "create" });
          type("");
        }}
      >
        <input
          required
          placeholder="Team name"
          maxLength={50}
          value={name}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary">Create board</button>
        <button type="button" className="btn" onClick={() => run()}>
          Refresh
        </button>
      </form>
      <p>{msg}</p>
      {teams.map((t) => {
        const owner = t.owner === String(a.auth.user.id);
        const act = (action, extra = {}) =>
          run({ action, id: t._id, ...extra });
        return (
          <section key={t._id} className="panel">
            <h3>{t.name}</h3>
            <p>Members · {t.members.map((m) => "@" + m.login).join(", ")}</p>
            {owner && (
              <form
                className="inline"
                onSubmit={(e) => {
                  e.preventDefault();
                  act("invite", { login: e.target.login.value });
                  e.target.reset();
                }}
              >
                <input placeholder="GitHub username" name="login" required />
                <button className="btn">Grant access</button>
              </form>
            )}
            <form
              className="inline"
              onSubmit={(e) => {
                e.preventDefault();
                act("add", { url: e.target.link.value });
                e.target.reset();
              }}
            >
              <input
                name="link"
                required
                type="url"
                placeholder="Public GitHub issue URL"
              />
              <button className="btn">Add issue</button>
            </form>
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
                <select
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
                  onClick={() => act("remove", { card: c._id })}
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              className="btn"
              onClick={() => {
                if (
                  confirm(
                    owner ? "Delete this team board?" : "Leave this team?",
                  )
                )
                  act(owner ? "delete" : "leave");
              }}
            >
              {owner ? "Delete board" : "Leave team"}
            </button>
          </section>
        );
      })}
    </>
  );
}
