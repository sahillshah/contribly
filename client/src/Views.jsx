import "./workspace-polish.css";
import "./signin.css";
import { decide, notice } from "./Feedback";
import { Milestones, Monitor } from "./Extra";
const Orgs = React.lazy(() =>
  import("./Archive").then((m) => ({ default: m.Orgs })),
);
import { Insights, Alerts } from "./Insights";
import React, { useState, useEffect } from "react";
import { api, base, proxySite } from "./data";
import { Row, External, Mark, Level, languages } from "./Core";
import { personal } from "./ranking";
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
  Fingerprint, LockKeyhole, Mail, Moon, Sun,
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
  const term = text.trim().replace(/^https?:\/\/github\.com\//i, "").toLowerCase();
  const matches = [...repos].filter(([name]) => name.toLowerCase().includes(term));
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
      <form className="inline repo-search" onSubmit={submit}>
        <input
          type="search" placeholder="Filter by name or paste a GitHub URL"
          required
          aria-label="Repository"
          value={text}
          onChange={(e) => {input(e.target.value); err("");}}
        />
        <button className="primary">
          Explore <ArrowRight />
        </button>
      </form>
      {!repo && repos.size > 0 && (
        <section className="repo-index">
          <h3>From your bookmarks and feed</h3>
          {!matches.length && <p role="status">No matches in your feed. Enter owner/repository and select Explore to open a public project.</p>}
          {matches.map(([name, issues]) => (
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
  const [filter, setFilter] = useState("");
  const visible = rows.filter(({ issue, notes, stage }) =>
    (!filter || filter === stage) &&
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
        <select disabled={!rows.length} aria-label="Filter by stage" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="">All stages</option>
          {stages.map(stage=><option key={stage}>{stage}</option>)}
        </select>
        <span aria-live="polite">{visible.length} of {rows.length} {rows.length === 1 ? "task" : "tasks"}</span>
        <input type="search" placeholder="Search tasks and notes" aria-label="Search tracker"
          value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {!rows.length ? <Start a={a} /> : !visible.length ? (
        <button className="btn" onClick={() => {setQuery("");setFilter("");}}>No matches · Clear filters</button>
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
      <div className="board" role="region" aria-label="Task stages" tabIndex={0}>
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
              {!entries.length && <div className="slot">{filter && filter !== s ? "Move to " + s : "Drop here"}</div>}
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
          <h1>{n ?? "—"}</h1>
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
            {!arr?.length && <p>No data in this sample.</p>}
            {arr?.slice(0, 12).map((r) => (
              <div key={r.skill}>
                <div className="metric">
                  {r.skill} ·{" "}
                  {r.level || r.proficiency || r.repositories + " repos"}
                  <b>{r.percentage != null ? r.percentage+"%" : r.score != null ? r.score+"/100" : "—"}</b>
                </div>
                <progress aria-label={r.skill} max="100" value={r.score ?? r.percentage ?? 0} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="panel">
        <h3>Recent pull requests</h3>
        {!depth?.pullRequests?.length && <p>No pull requests in this sample.</p>}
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
      <div className="catalog">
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
      </div>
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
          const term = keyword.trim();
          if (!term) return notice("Enter a keyword, language or repository.");
          if (a.watches.some(w=>w.toLowerCase()===term.toLowerCase()))
            return notice("Already watching “" + term + "”.");
          a.change("watches", w => [...w, term]);
          notice("Watching “" + term + "”.");
          type("");
        }}
      >
        <input
          required
          maxLength="50"
          aria-label="Watch a repository, language or keyword" placeholder="Repo, language or keyword"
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
            aria-label={"Stop watching "+w}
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
        <button className="btn" disabled={!a.alerts.length} onClick={async () => {
          if (await decide("Clear inbox?", "Remove all current alerts. Your watchlist will stay active.", "Clear inbox")) {
            a.change("alerts", []);
            notice("Inbox cleared.");
          }
        }}>
          Clear inbox
        </button>
      </div>
      {!a.alerts.length && <p role="status">{a.watches.length?"No new matches yet. Refresh Discover to check your watches.":"Add a watch above to start receiving matches."}</p>}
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
        "auth/workspace?account=" + a.auth.user.id,
        download ? undefined : { version, payload },
      );
      if (download) {
        if (!remote.payload) return set("No cloud copy yet.");
        if (
          !await decide("Load cloud workspace?",
            "The copy from " + new Date(remote.updatedAt).toLocaleString() +
            " will replace this browser’s workspace. Export your local edits first if you want to keep them.", "Replace local copy")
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
    <div className="preferences account-settings">
      <div className="panel">
        <h3>Account</h3>
        {(a.auth.user || !a.auth.enabled || base) && <a href="/privacy">Privacy and data controls</a>}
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
            <button className="btn" onClick={async () => {
              if (!await decide("Sign out other sessions?",
                "Ends other sessions for this account on this server. Browser copies stay on those devices.",
                "Sign out others")) return;
              try {
                await api("auth/logout-others?account=" + a.auth.user.id, {});
                notice("Other sessions on this server ended. You’re still signed in here.");
              } catch (e) { a.err(e.message); }
            }}>Sign out other sessions</button>
          </>
        ) : a.auth.enabled && !base ? (
          <AccountLogin auth={a.auth} />
        ) : (
          <p>
            Sign-in requires a same-origin deployment with APP_ORIGIN,
            GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET configured on the server.
            Public searches work without login.
          </p>
        )}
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
                className="btn risk-action"
                onClick={async () => {
                  if (
                    await decide("Delete cloud data?",
                      "This permanently deletes your cloud workspace, boards you own and subscriptions. You’ll leave shared teams and all your sessions on this server will end.", "Delete cloud data")
                  ) {
                    const r = await fetch("/api/auth/workspace?account=" + a.auth.user.id, {
                      method: "DELETE",
                    }).catch(() => null);
                    if (r?.ok) {
                      a.cloud.enable(false);
                      localStorage.removeItem("base:" + a.auth.user.id);
                      localStorage.removeItem("version:" + a.auth.user.id);
                      location.reload();
                    } else set("Could not remove workspace.");
                  }
                }}
              >
                Delete cloud data
              </button>
            </>
          )}
          <button
            className="btn risk-action"
            onClick={async () => {
              if (await decide("Clear this browser’s data?",
                "Saved issues, notes and tracker entries will be removed from this browser. Cloud sync will be paused.", "Clear local data")) {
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
        {msg && <p role="status">{msg}</p>}
      </div>
      <div className="panel">
        <h3>Connections</h3>
        <div className="connection-list">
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
        <h3>Appearance</h3>
        <button className="btn" onClick={() => a.theme(!a.dark)}>
          {a.dark ? <Sun /> : <Moon />} Switch to {a.dark ? "light" : "dark"} theme
        </button>
      </div>
    </div>
  );
}
function Activity({ rows, open }) {
  const changes = rows.flatMap(({issue,stageLog}) =>
    (Array.isArray(stageLog) ? stageLog : []).filter(e => e && stages.includes(e.stage) && Number.isFinite(Date.parse(e.at)))
      .map(event => ({...event,issue})))
    .sort((x,y) => Date.parse(y.at) - Date.parse(x.at)).slice(0,5);
  if (!changes.length) return null;
  return (
    <section className="trail-log">
      <h3>Recent progress</h3>
      {changes.map(({issue,at,stage}, i) => (
        <button key={i} onClick={() => open(issue)}>
          <time dateTime={at} title={new Date(at).toLocaleString()}>
            {new Date(at).toLocaleDateString([], {day:"numeric", month:"short"})}
          </time>
          <span>{issue.repo} #{issue.num}</span>
          <strong>{stage}</strong>
        </button>
      ))}
    </section>
  );
}

function Suggestions({a}) {
  const picks = React.useMemo(() => a.feed
    .filter(x => !a.board[x.id] && !a.saved[x.id])
    .map(x => ({x, score:personal(x,a.examples)}))
    .sort((l,r) => r.score - l.score).slice(0,3),
    [a.feed,a.examples,a.board,a.saved]);
  return (
    <section className="trail-picks">
      <h3>{a.examples.length ? "Based on your workspace" : "From your feed"}</h3>
      {!picks.length && <button className="btn" onClick={() => a.nav("Discover")}>Find more issues <ArrowRight /></button>}
      {picks.map(({x}) => {
        const sameRepo = a.examples.some(y => y.repo === x.repo);
        const sameLang = x.lang && a.examples.some(y => y.lang === x.lang);
        return <div key={x.id}>
          <small>{[x.snapshot ? "Snapshot" : "GitHub", sameRepo ? "Repo in your workspace" :
            sameLang ? x.lang + " in your workspace" : "Ranked by fit and freshness"].join(" · ")}</small>
          <Row x={x} a={a} />
        </div>;
      })}
    </section>
  );
}

function GuestTasks({a}) {
  const [guest] = useState(() => {
    try { return JSON.parse(localStorage.getItem("studio3:guest"))?.board || {}; }
    catch { return {}; }
  });
  const [chosen, choose] = useState({});
  const available = Object.entries(guest).filter(([id,r]) =>
    /^\d+$/.test(id) && String(r?.issue?.id) === id && stages.includes(r.stage) &&
    typeof r.issue.title === "string" && typeof r.issue.repo === "string" &&
    /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+\/?$/.test(r.issue.url) && !a.board[id]);
  if (!available.length) return null;
  const selected = available.filter(([id]) => chosen[id]);
  function copy() {
    a.write(old => {
      const board = {...old.board};
      for (const [id,r] of selected) {
        if (!board[id]) board[id] = {issue:r.issue, stage:r.stage,
          steps:Object.fromEntries([0,1,2,3,4].map(i => [i,Boolean(r.steps?.[i])]))};
      }
      return {...old,board};
    });
    choose({});
  }
  return <details className="guest-copy">
    <summary>Review guest tasks on this browser ({available.length})</summary>
    <p>Choose your own issues to copy into @{a.auth.user.login}. Stage and checklist are included. Notes and PR links stay in Guest. Existing entries stay unchanged.</p>
    {a.cloud.enabled && <p>Cloud sync is on. Copied tasks may sync to your account.</p>}
    {available.map(([id,r]) => <label key={id}>
      <input type="checkbox" checked={!!chosen[id]} onChange={() => choose({...chosen,[id]:!chosen[id]})}/>
      {r.issue.repo} #{r.issue.num} · {r.issue.title}
    </label>)}
    <button className="primary" disabled={!selected.length} onClick={copy}>Copy selected ({selected.length})</button>
  </details>;
}

function PublicActivity({user}) {
  const [days,set] = useState(null);
  const [retry,refresh] = useState(0);
  useEffect(() => {
    let active = true;
    set(null);
    const now = new Date();
    const year = now.getUTCFullYear();
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - 105 - now.getUTCDay());
    const years = [...new Set([start.getUTCFullYear(),year])];
    Promise.all(years.map(y => api("studio/calendar/" + encodeURIComponent(user) + "/" + y)))
      .then(parts => {
        if (!active) return;
        const lookup = new Map(parts.flat().map(d => [d.date,d]));
        const cells = [];
        for (let d = start; d <= now; d.setUTCDate(d.getUTCDate()+1))
          cells.push(lookup.get(d.toISOString().slice(0,10)) || null);
        set(cells.some(Boolean) ? cells : []);
      }).catch(() => { if (active) set([]); });
    return () => {active=false;};
  },[user,retry]);
  return <section className="public-chart">
    <h3>GitHub activity</h3>
    {!days ? <div className="loading-chart" role="status">Loading contributions…</div> :
      !days.length ? <button className="btn" onClick={() => refresh(retry+1)}>Calendar unavailable · Retry</button> :
      <>
        <p>{days.reduce((n,d) => n+(d?.count || 0),0)} contributions · 16 weeks</p>
        <div className="trail-grid">{days.map((d,i) => <i key={i}
          title={d ? d.date + " · " + d.count : "Unavailable"}
          style={{background:d ? d.level ? "rgba(241,87,24," + (.16+.21*d.level) + ")" : "var(--line)" : "transparent"}} />)}</div>
        <small>{days.includes(null) ? "Partial data · " : ""}Sun–Sat · Darker tiles show more activity</small>
      </>}
  </section>;
}

function Watchlist({a}) {
  const [repo,type] = useState("");
  const watched = a.watches.filter(w => /^[\w-]+\/[\w.-]+$/.test(w));
  return <section className="trail-watch">
    <h3>Repository watchlist</h3>
    <form onSubmit={e => {
      e.preventDefault();
      if (!a.watches.some(w => w.toLowerCase() === repo.toLowerCase()))
        a.change("watches",old => [...old,repo]);
      type("");
    }}>
      <input aria-label="Repository to watch" required maxLength={140}
        pattern={String.raw`[a-zA-Z0-9_\-]+\/[a-zA-Z0-9_.\-]+`} title="Use owner/repository"
        value={repo} onChange={e=>type(e.target.value.trim())} placeholder="owner/repository" />
      <button className="btn">Watch</button>
    </form>
    <p>Open a repo for its latest issues. Watches also match live searches.</p>
    {watched.map(w => <div key={w}>
      <button onClick={() => {a.nav("Discover");a.refresh({...a.clean,target:w,unassigned:false});}}>{w} <ArrowRight /></button>
      <button aria-label={"Remove "+w} onClick={() => a.change("watches",old=>old.filter(x=>x!==w))}>×</button>
    </div>)}
  </section>;
}

function Home({a,rows,recent,candidate,prefs,setPrefs}) {
  const user = a.auth.user?.login;
  const scores = a.history?.[user]?.at(-1)?.scores || {};
  const skills = Object.keys(scores).sort((x,y)=>scores[y]-scores[x]).slice(0,5);
  const counts = [["Saved",Object.keys(a.saved).length],["Active",recent.length],
    ["PR submitted",rows.filter(r=>r.stage==="PR submitted").length],
    ["Merged",rows.filter(r=>r.stage==="Merged").length]];
  return <>
    {user && <GuestTasks a={a}/>}
    <div className="trail-summary">
      {prefs.stats && counts.map(([label,n]) => <button key={label} onClick={()=>a.nav(label==="Saved"?"Saved":"Tracker")}><b>{n}</b>{label}</button>)}
      <details><summary>Customize home</summary>
        {Object.keys(prefs).map(k => <label key={k}><input type="checkbox" checked={prefs[k]} onChange={()=>{
          const next={...prefs,[k]:!prefs[k]};setPrefs(next);
          try {localStorage.setItem("home-layout",JSON.stringify(next));} catch {}
        }}/>{k==="feed"?"Issue feed":"Contribution counts"}</label>)}
      </details>
    </div>
    <div className="trail-home">
      <div>
        <section className="next-task">
          <div>
            <div className="eyeline">{recent.length?"Continue working":candidate?"Saved for later":"Get started"}</div>
            <h2>{candidate?.title || "Choose your next issue"}</h2>
            <p>{candidate ? candidate.repo+" #"+candidate.num : "Start working on an issue to track it here."}</p>
          </div>
          <button className="primary" onClick={()=>candidate?a.open(candidate):a.nav("Discover")}>{candidate?"Open issue":"Discover"} <ArrowRight/></button>
        </section>
        {recent.length>0 && <section className="trail-work">
          <div className="metric"><h3>Active contributions</h3><button onClick={()=>a.nav("Tracker")}>Tracker <ArrowRight /></button></div>
          {recent.slice(0,4).map(({issue,stage,steps})=>{
            const n = Object.values(steps||{}).filter(Boolean).length;
            return <button key={issue.id} onClick={()=>a.open(issue)}>
              <span>{issue.repo} #{issue.num}<strong>{stage}</strong></span>
              <progress value={n} max="5"/>{n}/5
            </button>;
          })}
        </section>}
        {prefs.feed && <Suggestions a={a}/>}
      </div>
      <div className="trail-side">
        {user && <PublicActivity user={user}/>}
        {skills.length>0 && <section><h3>Top skills</h3><ul className="crew">{skills.map(skill=><li key={skill}>{skill}</li>)}</ul></section>}
        <Watchlist a={a}/>
        <Activity rows={rows} open={a.open}/>
      </div>
    </div>
  </>;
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
  const recent = [...active].sort((x,y) =>
    (Date.parse(y.stageLog?.at?.(-1)?.at) || 0) - (Date.parse(x.stageLog?.at?.(-1)?.at) || 0));
  const resume = recent.find(item => item.stage === "Working") || recent[0];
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
  if (page === "Home") return <Home {...{a,rows,recent,candidate,prefs,setPrefs}}/>;
  return (
    <>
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

    </>
  );
}
export function AccountLogin({auth}) {
  // Start OAuth on the same host that will receive the callback and state cookie.
  const origin = auth?.loginOrigin || (proxySite ? "https://contribly-ag2s.onrender.com" : location.origin);
  const separate = origin !== location.origin;
  return (
    <section className="signin">
      <div className="signin-sky" aria-hidden="true" />
      <div className="signin-copy">
        <h2>Sync your <em>workspace</em><span>.</span></h2>
        <p>Sign in to sync saved issues, notes and progress across devices. Your guest workspace stays separate.</p>
        {separate && <p className="signin-host">Your workspace opens on <b>{new URL(origin).hostname}</b>. Guest tasks stay on this site.</p>}
        <ul>
          <li><Fingerprint />GitHub shares your username and account ID.</li>
          <li><LockKeyhole />Your password stays with GitHub.</li>
          <li><Mail />Sharing your email is optional.</li>
        </ul>
        <a className="primary signin-go" href={origin + "/api/auth/login"}><Github /> Sign in with GitHub <ArrowUpRight /></a>
        <p className="signin-note">You’ll authorize Contribly on github.com via OAuth. Contribly is independent of GitHub.</p>
        <a className="signin-privacy" href="/privacy">Privacy policy</a>
      </div>
    </section>
  );
}
