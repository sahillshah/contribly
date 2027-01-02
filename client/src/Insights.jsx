import React, { useEffect, useState } from "react";
import { api } from "./data";
export function Insights({ a, user }) {
  const current = new Date().getUTCFullYear();
  const [year, pick] = useState(current),
    [days, set] = useState([]),
    [msg, say] = useState(""),
    [chosen, choose] = useState("");
  useEffect(() => {
    let active = true;
    set([]);
    say("Reading GitHub calendar…");
    api("studio/calendar/" + encodeURIComponent(user) + "/" + year)
      .then((data) => {
        if (active) {
          set(data);
          say("");
        }
      })
      .catch((e) => {
        if (active) say(e.message);
      });
    return () => {
      active = false;
    };
  }, [year, user]);
  const history = a.history?.[user] || [],
    skills = [...new Set(history.flatMap((r) => Object.keys(r.scores)))],
    skill = skills.includes(chosen) ? chosen : skills[0];
  const series = history.filter((r) => Number.isFinite(r.scores[skill]));
  return (
    <>
      <section className="panel">
        <div className="metric">
          <h3>@{user} · Public contributions</h3>
          <select
            className="btn"
            aria-label="Calendar year"
            value={year}
            onChange={(e) => pick(+e.target.value)}
          >
            {Array.from({ length: current - 2007 }, (_, i) => (
              <option key={i}>{current - i}</option>
            ))}
          </select>
        </div>
        {msg && <p>{msg}</p>}
        {!!days.length && (
          <>
            <p>
              {days.reduce((n, d) => n + d.count, 0)} contributions ·{" "}
              {days.length} days returned by GitHub
            </p>
            <div className="calendar">
              <div className="heat">
                {Array.from(
                  { length: new Date(days[0].date).getUTCDay() },
                  (_, i) => (
                    <i key={i} />
                  ),
                )}
                {days.map((d) => (
                  <i
                    key={d.date}
                    title={d.date + " · " + d.count}
                    style={{
                      background: d.level
                        ? "rgba(243,95,28," + (0.16 + 0.21 * d.level) + ")"
                        : "var(--line)",
                    }}
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </section>
      <section className="panel">
        <div className="metric">
          <h3>Skill history</h3>
          {skill && (
            <select
              aria-label="Skill history"
              className="btn"
              value={skill}
              onChange={(e) => choose(e.target.value)}
            >
              {skills.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
        </div>
        {series.length < 2 && (
          <p>
            Analyze this profile on another day to see change. One observation
            per UTC day.
          </p>
        )}
        {series.length > 1 && (
          <svg
            viewBox="0 0 500 110"
            width="100%"
            role="img"
            aria-label={skill + " scores by observation"}
          >
            <polyline
              fill="none"
              stroke="#f46c2c"
              strokeWidth="2.5"
              points={series
                .map((r, i) =>
                  [
                    5 + (i * 490) / (series.length - 1),
                    105 - r.scores[skill],
                  ].join(","),
                )
                .join(" ")}
            />
            {series.map((r, i) => (
              <circle
                fill="#f46c2c"
                key={r.date}
                cx={5 + (i * 490) / (series.length - 1)}
                cy={105 - r.scores[skill]}
                r={3}
              >
                <title>{r.date + " · " + r.scores[skill]}</title>
              </circle>
            ))}
          </svg>
        )}
        {series.slice(-4).map((r) => (
          <div key={r.date} className="metric">
            {r.date}
            <b>{r.scores[skill]}/100</b>
          </div>
        ))}
      </section>
    </>
  );
}
export function Alerts({ a }) {
  const ready = !!(a.auth.user && a.cap.db),
    [sub, set] = useState(null),
    [msg, say] = useState("");
  useEffect(() => {
    if (ready)
      api("auth/alerts?account=" + a.auth.user.id)
        .then(set)
        .catch((e) => say(e.message));
  }, [ready]);
  async function enableEmail() {
    try {
      const { destination } = await api("auth/email?account=" + a.auth.user.id, { consent: "email" });
      const url = new URL(destination);
      if (url.origin !== "https://github.com" || url.pathname !== "/login/oauth/authorize" ||
          url.username || url.password) throw Error();
      location.assign(url.href);
    } catch {
      say("Could not start email authorization. Check your sign-in and try again.");
    }
  }
  async function change(
    enabled,
    email,
    weekly = sub.weekly,
    discord = sub.discord,
  ) {
    try {
      await api("auth/alerts?account=" + a.auth.user.id, { enabled, email, weekly, discord });
      set(await api("auth/alerts?account=" + a.auth.user.id));
      say("Preferences saved.");
    } catch (e) {
      say(e.message);
    }
  }
  return (
    <section className="panel">
      <h3>Background checks</h3>
      <p>
        Live searches check your watchlist. Enable cloud sync in Settings to
        keep the server copy current. When enabled, the server checks cloud PRs
        and watches every 15 minutes, even with this tab closed. Search terms go
        to GitHub.
      </p>
      {!ready && (
        <button className="btn" onClick={() => a.nav("Settings")}>
          Set up GitHub login and MongoDB
        </button>
      )}
      {sub && (
        <>
          <div className="actions wrap">
            <button className="btn" onClick={() => change(!sub.enabled, false)}>
              {sub.enabled ? "Stop checks" : "Enable background checks"}
            </button>
            {sub.email && (
              <button className="btn" onClick={() => change(true, false)}>Stop email</button>
            )}
            {sub.enabled && sub.available && !sub.email && (
              <div>
                <p>GitHub will let Contribly read your email addresses. We save your verified primary address for alerts until you stop email. <a href="/privacy">Privacy policy</a></p>
                <button className="btn" type="button" onClick={enableEmail}>
                  Enable email alerts with GitHub
                </button>
              </div>
            )}
          </div>
          {sub.email && (
            <button
              className="btn"
              onClick={() => change(true, true, !sub.weekly)}
            >
              {sub.weekly
                ? "Disable weekly summary"
                : "Enable weekly email summary"}
            </button>
          )}
          {sub.enabled && sub.canDiscord && (
            <button
              className="btn"
              onClick={() => change(true, sub.email, sub.weekly, !sub.discord)}
            >
              {sub.discord
                ? "Stop Discord"
                : "Send alerts to configured Discord channel"}
            </button>
          )}
          {!sub.available && (
            <p>
              Email delivery is unavailable on this server.
            </p>
          )}
          <p>
            {sub.status} {sub.last && new Date(sub.last).toLocaleString()}
          </p>
        </>
      )}
      <p role="status">{msg}</p>
    </section>
  );
}
