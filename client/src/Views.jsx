import { Milestones, Monitor } from "./Extra";
const Orgs = React.lazy(() =>
  import("./Archive").then((m) => ({ default: m.Orgs })),
);
import { Insights, Alerts } from "./Insights";
import React, { useState, useEffect } from "react";
import { api, base } from "./data";
import { Row, External, Mark, Level, languages } from "./Core";
import { stages } from "./Workspace";
import {
  Folder,
  File,
  Star,
  ArrowRight,
  ChevronRight,
  Check,
  BookOpen,
  ArrowUpRight,
  RefreshCw,
  Github,
  Download,
  Plus,
  X,
} from "lucide-react";
function Explore({ a }) {
  const { repo, path } = a.target;
  const [text, input] = useState(repo),
    [data, set] = useState(null),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let ignore = false;
    if (!repo) return;
    wait(true);
    set(null);
    err("");
    api("studio/repo/" + repo + "?path=" + encodeURIComponent(path))
      .then((v) => {
        if (!ignore) set(v);
      })
      .catch((e) => {
        if (!ignore) err(e.message);
      })
      .finally(() => {
        if (!ignore) wait(false);
      });
    return () => {
      ignore = true;
    };
  }, [repo, path]);
  const repos = new Map();
  for (const issue of [...Object.values(a.saved), ...a.feed]) {
    if (!repos.has(issue.repo)) repos.set(issue.repo, new Map());
    repos.get(issue.repo).set(issue.id, issue);
  }
  function submit(e) {
    e.preventDefault();
    const r = text
      .trim()
      .replace(/^https?:\/\/github\.com\//i, "")
      .replace(/\/$/, "")
      .replace(/\.git$/, "");
    if (!/^[\w-]+\/[\w.-]+$/.test(r)) {
      err("Enter a GitHub URL or owner/repository.");
      return;
    }
    input(r);
    a.explore(r);
  }
  return (
    <>
      <form className="inline" onSubmit={submit}>
        <input
          placeholder="owner/repository or GitHub URL"
          required
          aria-label="Repository"
          value={text}
          onChange={(e) => input(e.target.value)}
        />
        <button className="primary">
          Explore <ArrowRight />
        </button>
      </form>
      {!repo && repos.size > 0 && (
        <section className="repo-index">
          <h3>From your bookmarks and feed</h3>
          {[...repos].map(([name, issues]) => (
            <button key={name} onClick={() => { input(name); a.explore(name); }}>
              <Mark repo={name} />
              <span>{name}</span>
              <small>{issues.size} {issues.size === 1 ? "issue" : "issues"}</small>
              <ArrowRight />
            </button>
          ))}
        </section>
      )}
      {repo && <button className="btn" onClick={() => {
        input(""); err(""); wait(false); a.locate({ repo: "", path: "" });
      }}>All repositories</button>}
      {repo && (
        <div className="panel">
          <div className="actions wrap">
            <button onClick={() => a.explore(repo)}>
              <Mark repo={repo} />
              {repo}
            </button>
            {path &&
              path.split("/").map((s, i) => (
                <button
                  key={i}
                  onClick={() =>
                    a.explore(
                      repo,
                      path
                        .split("/")
                        .slice(0, i + 1)
                        .join("/"),
                    )
                  }
                >
                  <ChevronRight />
                  {s}
                </button>
              ))}
            <External url={"https://github.com/" + repo}>GitHub</External>
          </div>
          {data?.name && (
            <>
              <p>{data.description}</p>
              <p>
                {data.stars?.toLocaleString()} stars · {data.language} ·{" "}
                {data.branch}
              </p>
              {data.stats && (
                <div className="note">
                  <b>Maintainer response sample</b>
                  <p>
                    {data.stats.replies} of {data.stats.threads} sampled threads
                    had a visible maintainer reply.{" "}
                    {data.stats.median != null
                      ? "Median first response · " +
                        data.stats.median +
                        " hours."
                      : "Too little evidence to estimate response time."}
                  </p>
                  <small>
                    Up to eight recently updated issues and the first 50
                    comments per issue. This sample can favor active
                    discussions.
                  </small>
                </div>
              )}
            </>
          )}
          {data?.files?.map((f) => (
            <button
              className="tree"
              key={f.path}
              onClick={() => a.explore(repo, f.path)}
            >
              {f.type === "dir" ? <Folder /> : <File />}
              {f.name}
            </button>
          ))}
          {data?.file && (
            <>
              <External url={data.url}>Open file</External>
              <pre>{data.text}</pre>
            </>
          )}
          {busy && <p>Reading GitHub…</p>}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function Board({ a, rows }) {
  const [drag, set] = useState(null);
  const [layout, setLayout] = useState(() => {
    try {
      return localStorage.getItem("tracker-view") || (window.innerWidth < 760 ? "List" : "Board");
    } catch { return "List"; }
  });
  const [query, setQuery] = useState("");
  const visible = rows.filter(({ issue, notes, stage }) =>
    [issue.repo, issue.title, "#" + issue.num, notes, stage].join(" ")
      .toLowerCase().includes(query.trim().toLowerCase()));
  function stagePicker(x, stage) {
    return (
      <select aria-label={"Stage for " + x.repo + " #" + x.num} value={stage}
        onChange={(e) => move(x.id, e.target.value)}>
        {stages.map((name) => <option key={name}>{name}</option>)}
      </select>
    );
  }
  function move(id, stage) {
    if (a.board[id])
      a.update((old) => ({ ...old, [id]: { ...old[id], stage } }));
  }
  return (
    <>
      <div className="tracker-tools">
        <div className="segments" role="group" aria-label="Tracker view">
          {["Board", "List"].map((name) => (
            <button key={name} aria-pressed={layout === name} onClick={() => {
              setLayout(name);
              try { localStorage.setItem("tracker-view", name); } catch {}
            }}>{name}</button>
          ))}
        </div>
        <span aria-live="polite">{visible.length} of {rows.length}</span>
        <input type="search" placeholder="Search tasks and notes" aria-label="Search tracker"
          value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {!rows.length ? <Start a={a} /> : !visible.length ? (
        <button className="btn" onClick={() => setQuery("")}>No matches · Clear search</button>
      ) : layout === "List" ? (
        <div className="task-list">
          {visible.map(({ issue: x, stage, notes, steps }) => (
            <div className="task-entry" key={x.id}>
              <button onClick={() => a.open(x)}>
                <Mark repo={x.repo} />
                <span><small>{x.repo} #{x.num}</small><strong>{x.title}</strong>
                  {notes && <small>{notes.slice(0, 90)}</small>}
                </span>
              </button>
              <span>{Object.values(steps || {}).filter(Boolean).length}/5 steps</span>
              {stagePicker(x, stage)}
            </div>
          ))}
        </div>
      ) : (
      <div className="board">
        {stages.map((s) => {
          const entries = visible.filter((r) => r.stage === s);
          return (
            <section
              key={s}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(drag, s);
                set(null);
              }}
            >
              <div className="metric">
                <h4>{s}</h4>
                {entries.length}
              </div>
              {entries.map(({ issue: x, notes }) => (
                <div
                  key={x.id}
                  className="tile"
                  draggable
                  onDragStart={() => set(x.id)}
                  onDragEnd={() => set(null)}
                >
                  <button onClick={() => a.open(x)}>
                    <Mark repo={x.repo} />
                    {x.repo} #{x.num}
                  </button>
                  <strong>{x.title}</strong>
                  <p>{notes?.slice(0, 80)}</p>
                  {stagePicker(x, s)}
                </div>
              ))}
              {!entries.length && <div className="slot">Drop here</div>}
            </section>
          );
        })}
      </div>
      )}
    </>
  );
}
function Start({ a }) {
  return (
    <div className="panel">
      <h3>Pick an issue to get started</h3>
      <p>Choose Start working on an issue to add it to your tracker.</p>
      <button className="primary" onClick={() => a.nav("Discover")}>
        Discover issues <ArrowRight />
      </button>
    </div>
  );
}
function Stats({ data }) {
  return (
    <div className="stats">
      {Object.entries(data).map(([s, n]) => (
        <div key={s}>
          <p>{s}</p>
          <h1>{n}</h1>
        </div>
      ))}
    </div>
  );
}
function Analytics({ a }) {
  const profile = a.profile?.analysis,
    depth = profile?.contributionDepth,
    sum = depth?.summary;
  if (!profile)
    return (
      <div className="panel">
        <h2>See your contribution history</h2>
        <p>
          Analyze a public GitHub username to see skill estimates, repository
          activity and your public GitHub calendar.
        </p>
        <button className="primary" onClick={a.personalize}>
          Choose profile
        </button>
      </div>
    );
  return (
    <>
      <Stats
        data={{
          Repositories: profile.repositories?.analyzed,
          Commits: sum?.commitsAnalyzed,
          "Pull requests": sum?.pullRequestsAnalyzed,
          Issues: sum?.issuesAnalyzed,
        }}
      />
      <Insights a={a} user={profile.profile.username} />
      <div className="cards">
        {[
          ["Skill estimates", profile.skillProficiency],
          ["Language distribution", profile.languageAnalysis],
        ].map(([label, arr]) => (
          <div className="panel" key={label}>
            <h3>{label}</h3>
            {arr?.slice(0, 12).map((r) => (
              <div key={r.skill}>
                <div className="metric">
                  {r.skill} ·{" "}
                  {r.level || r.proficiency || r.repositories + " repos"}
                  <b>{r.score ?? r.percentage}/100</b>
                </div>
                <progress max="100" value={r.score ?? r.percentage} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="panel">
        <h3>Recent pull requests</h3>
        {depth?.pullRequests?.map((r) => (
          <External key={r.url} url={r.url} cls="tree">
            {r.title} · {r.state}
          </External>
        ))}
      </div>
    </>
  );
}
function Learn({ a, rows }) {
  const pool = [
    ...rows.map((r) => r.issue),
    ...Object.values(a.saved),
    ...a.feed,
  ];
  const map = new Map();
  for (const x of pool) {
    for (const s of x.skillMatch?.missingSkills || x.skills || [])
      if (!map.has(s)) map.set(s, x);
  }
  return (
    <>
      <div className="note">
        {a.profile
          ? "Topics inferred from skill gaps in live results and technologies in saved snapshots."
          : "Starter practice from issue keywords. Analyze a profile for personalized skill gaps."}
      </div>
      {[...map].slice(0, 10).map(([skill, x], i) => (
        <div className="panel" key={skill}>
          <div className="metric">
            <h3>
              {i + 1}. {skill}
            </h3>
            <button className="btn" onClick={() => a.open(x)}>
              {x.repo} #{x.num} <ArrowRight />
            </button>
          </div>
          <p>{x.title}</p>
          {[
            "Read the relevant " +
              skill +
              " docs and explain the expected behavior.",
            "Create a minimal example for this issue.",
            "Write a test and verify your change locally.",
          ].map((task, n) => {
            let key = x.id + skill + n;
            return (
              <label className="check" key={key}>
                <input
                  type="checkbox"
                  checked={!!a.done[key]}
                  onChange={() =>
                    a.change("done", (old) => ({ ...old, [key]: !old[key] }))
                  }
                />
                {task}
              </label>
            );
          })}
        </div>
      ))}
      {!map.size && (
        <p>
          No missing skills detected. Save a different issue to explore more
          topics.
        </p>
      )}
    </>
  );
}
function Notices({ a }) {
  const [keyword, type] = useState("");
  return (
    <>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          if (keyword.trim())
            a.change("watches", (w) => [...new Set([...w, keyword.trim()])]);
          type("");
        }}
      >
        <input
          required
          maxLength="50"
          placeholder="Watch a repository, language or keyword"
          value={keyword}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary">
          <Plus />
          Watch
        </button>
      </form>
      <div className="actions wrap">
        {a.watches.map((w) => (
          <button
            key={w}
            className="btn"
            onClick={() =>
              a.change("watches", (all) => all.filter((x) => x !== w))
            }
          >
            {w} <X />
          </button>
        ))}
      </div>
      <p>
        Alerts appear when new matches arrive during a live search or refresh.
      </p>
      <div className="metric">
        <h3>New matches · {a.alerts.length}</h3>
        <button className="btn" onClick={() => a.change("alerts", [])}>
          Clear inbox
        </button>
      </div>
      <Alerts a={a} />
      {a.alerts.map((x) => (
        <Row key={x.id} a={a} x={x} />
      ))}
      <button className="btn" onClick={() => a.nav("Discover")}>
        Go to discovery <ArrowRight />
      </button>
    </>
  );
}
function Settings({ a }) {
  const [msg, set] = useState("");
  const version = a.cloud.version.current;
  const payload = JSON.stringify(
    Object.fromEntries(
      [
        "saved",
        "board",
        "watches",
        "seen",
        "done",
        "stars",
        "alerts",
        "history",
      ].map((k) => [k, a[k]]),
    ),
  );
  async function sync(download) {
    try {
      const remote = await api(
        "auth/workspace",
        download ? undefined : { version, payload },
      );
      if (download) {
        if (!remote.payload) return set("No cloud copy yet.");
        if (
          !confirm(
            "Replace your current workspace with the cloud version from " +
              new Date(remote.updatedAt).toLocaleString() +
              "?",
          )
        )
          return;
        a.write({ history: {}, ...JSON.parse(remote.payload) });
      }
      a.cloud.accept(remote.version, download ? remote.payload : payload);
      set(download ? "Cloud workspace loaded." : "Workspace uploaded.");
    } catch (e) {
      set(e.message);
    }
  }
  return (
    <>
      <div className="panel">
        <h3>Contribly account</h3>
        <a href="/privacy">Privacy and data controls</a>
        {a.auth.user ? (
          <>
            <p>
              Signed in as @{a.auth.user.login}. Your guest workspace stays
              separate.
            </p>
            <button
              className="btn"
              onClick={async () => {
                try {
                  await api("auth/logout", {});
                  location.reload();
                } catch (e) {
                  a.err(e.message);
                }
              }}
            >
              Sign out
            </button>
          </>
        ) : a.auth.enabled && !base ? (
          <AccountLogin />
        ) : (
          <p>
            Sign-in requires a same-origin deployment with APP_ORIGIN,
            GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET configured on the server.
            Public searches work without login.
          </p>
        )}
        <div className="metric">
          GitHub API
          <b>{a.cap.token ? "Server token configured" : "Public requests"}</b>
        </div>
        <div className="metric">
          MongoDB<b>{a.cap.db ? "Connected" : "Offline"}</b>
        </div>
        <div className="metric">
          AI assistant
          <b>{a.cap.provider ? a.cap.provider + " configured" : "Disabled"}</b>
        </div>
        <p>
          {a.cap.provider === "Groq"
            ? a.auth.user
              ? "Open a public issue and select Assistant. Questions, drafts and code reviews use Groq."
              : "Sign in with GitHub to use Groq."
            : "Set GROQ_API_KEY on the server for cloud AI or OLLAMA_MODEL for a local model. Restart the server."}
        </p>
      </div>
      <div className="panel">
        <h3>Workspace data</h3>
        <p>
          Notes, checklists and bookmarks are saved in this browser. A cloud
          copy includes these fields. Shared computers retain browser data after
          logout.
        </p>
        <div className="actions wrap">
          <button
            className="btn"
            onClick={() => {
              const link = document.createElement("a");
              link.download = "contribly-workspace.json";
              link.href = URL.createObjectURL(
                new Blob([payload], { type: "application/json" }),
              );
              link.click();
              setTimeout(() => URL.revokeObjectURL(link.href), 1000);
            }}
          >
            <Download />
            Export JSON
          </button>
          {a.auth.user && a.cap.db && (
            <>
              <button
                className="btn"
                onClick={() => a.cloud.enable(!a.cloud.enabled)}
              >
                {a.cloud.enabled ? "Pause auto sync" : "Enable auto sync"}
              </button>
              <span role="status">{a.cloud.status}</span>
              {!a.cloud.enabled && (
                <>
                  <button className="btn" onClick={() => sync(false)}>
                    Upload workspace
                  </button>
                  <button className="btn" onClick={() => sync(true)}>
                    Load from cloud
                  </button>
                </>
              )}
              <button
                className="btn"
                onClick={async () => {
                  if (
                    confirm(
                      "Delete your cloud workspace, owned team boards and subscriptions, leave all teams and sign out?",
                    )
                  ) {
                    const r = await fetch("/api/auth/workspace", {
                      method: "DELETE",
                    });
                    if (r.ok) {
                      a.cloud.enable(false);
                      localStorage.removeItem("base:" + a.auth.user.id);
                      localStorage.removeItem("version:" + a.auth.user.id);
                      location.reload();
                    } else set("Could not remove workspace.");
                  }
                }}
              >
                Delete cloud copy
              </button>
            </>
          )}
          <button
            className="btn"
            onClick={() => {
              if (
                confirm(
                  "Clear this browser workspace, including notes and saved issues?",
                )
              ) {
                a.cloud.enable(false);
                localStorage.removeItem("base:" + a.auth.user?.id);
                localStorage.removeItem("version:" + a.auth.user?.id);
                localStorage.removeItem(
                  "studio3:" + (a.auth.user?.id || "guest"),
                );
                location.reload();
              }
            }}
          >
            Clear local data
          </button>
        </div>
        <p>{msg}</p>
      </div>
      <div className="panel">
        <h3>Appearance</h3>
        <button className="btn" onClick={() => a.theme(!a.dark)}>
          Switch to {a.dark ? "light" : "dark"} theme
        </button>
      </div>
    </>
  );
}
export function Views({ a, page }) {
  const [prefs, setPrefs] = useState(() => {
    try {
      return (
        JSON.parse(localStorage.getItem("home-layout")) || {
          stats: true,
          feed: true,
        }
      );
    } catch {
      return { stats: true, feed: true };
    }
  });
  const rows = Object.values(a.board),
    active = rows.filter((x) => !["Merged", "Closed"].includes(x.stage));
  const resume = active.find((item) => item.stage === "Working") || active[0];
  const candidate = resume?.issue || Object.values(a.saved).find((x) => !a.board[x.id]);
  if (page === "Explore") return <Explore a={a} />;
  if (page === "GSoC")
    return (
      <React.Suspense fallback={<p>Opening archive…</p>}>
        <Milestones a={a} gsoc />
        <Orgs a={a} />
      </React.Suspense>
    );
  if (page === "Tracker") return <Board a={a} rows={rows} />;
  if (page === "Learn")
    return (
      <>
        <Milestones a={a} />
        <Learn a={a} rows={rows} />
      </>
    );
  if (page === "Notifications") return <Notices a={a} />;
  if (page === "Settings")
    return (
      <>
        <Settings a={a} />
        <Monitor />
      </>
    );
  if (page === "Analytics") return <Analytics a={a} />;
  return (
    <>
      {page === "Home" && (
        <section className="next-task">
          <div>
            <div className="eyeline">{resume ? resume.stage : candidate ? "From your saved issues" : "First contribution"}</div>
            <h2>{candidate?.title || "Find an issue you can take on"}</h2>
            <p>{candidate ? candidate.repo + " #" + candidate.num : "Bookmark a task, track your work and follow your pull request here."}</p>
          </div>
          <button className="primary" onClick={() => candidate ? a.open(candidate) : a.nav("Discover")}>
            {candidate ? "Open issue" : "Explore issues"} <ArrowRight />
          </button>
        </section>
      )}
      {page === "Home" && (
        <details className="panel home-options">
          <summary>Customize home</summary>
          {Object.keys(prefs).map((k) => (
            <label key={k} className="check">
              <input
                type="checkbox"
                checked={prefs[k]}
                onChange={() => {
                  const p = { ...prefs, [k]: !prefs[k] };
                  setPrefs(p);
                  localStorage.setItem("home-layout", JSON.stringify(p));
                }}
              />
              {k === "feed" ? "Issue feed" : "Contribution counts"}
            </label>
          ))}
        </details>
      )}
      {page === "Home" && prefs.stats && (
        <Stats
          data={{
            Saved: Object.keys(a.saved).length,
            Active: active.length,
            "PR submitted": rows.filter((r) => r.stage === "PR submitted")
              .length,
            Merged: rows.filter((r) => r.stage === "Merged").length,
          }}
        />
      )}
      <div className="metric">
        <h3>{active.length || page !== "Home" ? "Active contributions" : "No active contributions yet"}</h3>
        <button className="btn" onClick={() => a.nav("Tracker")}>
          Tracker <ArrowRight />
        </button>
      </div>
      {!active.length && page !== "Home" && <Start a={a} />}
      {active.map((r) => (
        <div className="panel" key={r.issue.id}>
          <Row x={r.issue} a={a} />
          <p>
            {r.stage} · {Object.values(r.steps || {}).filter(Boolean).length}/5
            steps complete
          </p>
          <progress
            value={Object.values(r.steps || {}).filter(Boolean).length}
            max="5"
          />
          <p>{r.notes}</p>
        </div>
      ))}
      {page === "Home" && prefs.feed && (
        <>
          <h3>From your feed</h3>
          {a.feed.slice(0, 3).map((x) => (
            <Row key={x.id} x={x} a={a} />
          ))}
        </>
      )}
    </>
  );
}
export function AccountLogin() {
  return (
    <section className="account-login">
      <strong>Sync your Contribly workspace</strong>
      <p>Contribly is independent of GitHub. Sign in on github.com using OAuth to share your username and account ID. We never receive your password. Email access is optional.</p>
      <div className="actions wrap">
        <a className="primary" href="/api/auth/login"><Github /> Sign in with GitHub</a>
        <a href="/privacy">Privacy policy</a>
      </div>
    </section>
  );
}
