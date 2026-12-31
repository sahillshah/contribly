import React, { useState, useEffect } from "react";
import { api } from "./data";
import { Team } from "./Team";
export function Palette({ a, paths }) {
  const [q, set] = useState(""),
    [index, choose] = useState(0);
  useEffect(() => {
    document.querySelector("dialog .quick button.active")?.scrollIntoView({block:"nearest"});
  }, [index]);
  const commands = [
    ...paths.map((name) => [name, () => a.nav(name)]),
    ["Analyze profile", a.personalize],
    [
      "Switch theme",
      () => {
        a.theme(!a.dark);
        a.pop("");
      },
    ],
    ["Quick start", () => a.pop("guide")],
    ...a.feed.map((x) => [
      x.repo + " · " + x.title,
      () => {
        a.pop("");
        a.open(x);
      },
    ]),
  ]
    .filter(([name]) => name.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 9);
  return (
    <div className="quick">
      <h3>Jump to</h3>
      <input
        autoFocus
        aria-label="Command"
        placeholder="Page, action or issue…"
        value={q}
        onChange={(e) => {
          set(e.target.value);
          choose(0);
        }}
        onKeyDown={(e) => {
          if (!commands.length) return;
          if (e.key === "Enter") commands[index]?.[1]();
          if (["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            choose(
              (index + commands.length + (e.key === "ArrowDown" ? 1 : -1)) %
                commands.length,
            );
          }
        }}
      />
      {commands.map(([name, fn], i) => (
        <button
          key={name + i}
          className={index === i ? "active" : ""}
          onClick={fn}
        >
          {name}
        </button>
      ))}
      {!commands.length && <p>No matching commands</p>}
    </div>
  );
}
export function Guide({ a }) {
  const [i, set] = useState(0);
  const steps = [
    [
      "Choose your stack",
      "Analyze your GitHub profile to personalize recommendations or browse the sample feed.",
      "Analyze profile",
      a.personalize,
    ],
    [
      "Check availability",
      "Select an issue and check assignment requests. Insights compares recent PRs and looks for similar fixes.",
      "Browse issues",
      () => a.nav("Discover"),
    ],
    [
      "Plan your contribution",
      "Use Start working to keep notes and link your pull request. Your tracker keeps each step together.",
      "Open tracker",
      () => a.nav("Tracker"),
    ],
  ];
  const [title, body, label, fn] = steps[i];
  return (
    <div className="quick">
      <small>GETTING STARTED · {i + 1} / 3</small>
      <progress max="3" value={i + 1} />
      <h2>{title}</h2>
      <p>{body}</p>
      <div className="actions">
        <button className="primary" onClick={fn}>
          {label}
        </button>
        <button
          className="btn"
          onClick={() => (i === 2 ? a.pop("") : set(i + 1))}
        >
          {i === 2 ? "Finish" : "Next"}
        </button>
      </div>
    </div>
  );
}
function Data({ path, children }) {
  const [state, set] = useState({}),
    [count, retry] = useState(0);
  useEffect(() => {
    let active = true;
    set({});
    api(path)
      .then((data) => {
        if (active) set({ data });
      })
      .catch((e) => {
        if (active) set({ error: e.message });
      });
    return () => {
      active = false;
    };
  }, [path, count]);
  if (state.error)
    return (
      <div className="signal request-failure" role="alert">
        <p>{state.error}</p>
        <button className="btn" onClick={() => retry(count + 1)}>
          Retry
        </button>
      </div>
    );
  return state.data ? (
    children(state.data)
  ) : (
    <div className="skeleton" role="status" aria-label="Loading results" />
  );
}
function Results({ items }) {
  return items.length ? (
    items.map((i) => (
      <div key={i.url} className="signal">
        <small>
          {i.repo} #{i.number} {i.updated?.slice(0, 10)}
        </small>
        <a href={i.url} target="_blank" rel="noreferrer">
          {i.title} ↗
        </a>
      </div>
    ))
  ) : (
    <p>No matching public records found.</p>
  );
}
function Metrics({ d, compact }) {
  return (
    <div className="signal">
      {!compact && <h3>{d.repo}</h3>}
      <p>
        {d.activity} ·{" "}
        {d.days === null
          ? "Push date unavailable"
          : d.days + " days since last push"}
      </p>
      {[
        [
          "PR merge rate",
          d.rate,
          d.merged + " of " + (d.sample ?? 0) + " recently updated closed PRs",
        ],
        [
          "Maintainer reply rate",
          d.activityScore,
          d.replies + " of " + d.threads + " sampled issues",
        ],
      ].map(([label, value, text]) => (
        <div key={label}>
          <div className="metric">
            {label}
            <b>{value == null ? "Unavailable" : value + "%"}</b>
          </div>
          <div className="gauge">
            <i style={{ width: (value ?? 0) + "%" }} />
          </div>
          <small>{text}</small>
        </div>
      ))}
      <p>
        Median first team reply ·{" "}
        {d.median == null ? "Insufficient replies" : d.median + " h"}
      </p>
    </div>
  );
}
export function Signals({ x }) {
  const minutes = x.difficulty?.estimatedTime?.averageMinutes;
  return (
    <>
      <p>
        Estimated effort ·{" "}
        {minutes ? minutes + " min (heuristic)" : "No estimate available"}
      </p>
      <Data path={"signals/issue/" + x.repo + "/" + x.num}>
        {(d) => (
          <>
            <Metrics d={d} />
            <h4>Related fixes and merged PRs</h4>
            <Results items={d.related} />
          </>
        )}
      </Data>
    </>
  );
}
function Compare() {
  const [names, set] = useState(["vitejs/vite", "vercel/next.js"]);
  const [list, run] = useState([]);
  const [error, report] = useState("");
  function submit(e) {
    e.preventDefault();
    const repos = names.flatMap(n => n.split(",")).map(n => n.trim()
      .replace(/^https?:\/\/github\.com\//i,"").replace(/\/$/,"").replace(/\.git$/i,"")).filter(Boolean);
    if (repos.length < 2 || repos.length > 3) return report("Choose two or three repositories.");
    if (repos.some(n => !/^[\w-]+\/[\w.-]+$/.test(n) || n.includes("..")))
      return report("Use owner/repository or paste a GitHub repository URL.");
    if (new Set(repos.map(n => n.toLowerCase())).size !== repos.length)
      return report("Choose different repositories to compare.");
    set(repos);
    report("");
    run(repos);
  }
  return (
    <>
      <form className="compare-form panel" onSubmit={submit}>
        <div className="repo-fields">
          {names.map((name,i) => <label key={i}>Repository {i+1}
            <input value={name} placeholder="owner/repository" maxLength={500}
              onChange={e => {set(names.map((n,k)=>k===i?e.target.value:n));report("");run([]);}}/>
          </label>)}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="actions wrap">
          <button type="button" className="btn" onClick={()=>{
            set(names.length===2 ? [...names,""] : names.slice(0,2));report("");run([]);
          }}>{names.length===2 ? "+ Add repository" : "Remove third repository"}</button>
          <button className="primary">Compare</button>
        </div>
      </form>
      <details className="sample-info"><summary>How these metrics work</summary>
        <p>Reply rates sample up to eight issues and 50 comments per thread. Projects with no pushes for 180 days are marked dormant.</p>
      </details>
      <div className="cards">
        {list.map((s) => (
          <section key={s} className="panel">
            <div className="repo-caption">{s}</div>
            {/^[\w-]+\/[\w.-]+$/.test(s) && !s.includes("..") ? (
              <Data path={"signals/repo/" + s}>{(d) => <Metrics d={d} compact />}</Data>
            ) : (
              <p>Use owner/repository for {s}.</p>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
function Portfolio({ a }) {
  const [user, select] = useState(
      location.hash.split("/")[1] ||
        a.profile?.analysis.profile.username ||
        a.auth.user?.login ||
        "",
    ),
    [value, type] = useState(user),
    [msg, say] = useState("");
  return (
    <>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          select(value);
          history.replaceState(null, "", "#Portfolio/" + value);
          say("");
        }}
      >
        <input
          aria-label="Portfolio username"
          required
          pattern={"[a-zA-Z0-9\\x2d]{1,39}"}
          placeholder="GitHub username"
          value={value}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary">View portfolio</button>
      </form>
      {/^[\w-]{1,39}$/.test(user) && (
        <section className="panel">
          <div className="metric">
            <h2>@{user}</h2>
            <button
              className="btn"
              onClick={async () => {
                const url = location.href.split("#")[0] + "#Portfolio/" + user;
                try {
                  await navigator.clipboard.writeText(url);
                  say("Link copied");
                } catch {
                  say(url);
                }
              }}
            >
              Copy profile link
            </button>
          </div>
          {msg && <p role="status">{msg}</p>}
          <p>Public merged PRs · up to 30 from GitHub</p>
          <Data key={user} path={"signals/portfolio/" + user}>
            {(list) => <Results items={list} />}
          </Data>
        </section>
      )}
    </>
  );
}
function Opportunities() {
  const [kind, set] = useState("mentoring");
  return (
    <section className="panel">
      <div className="actions wrap">
        {Object.entries({
          mentoring: "Good first issues",
          hacktoberfest: "Hacktoberfest",
          bounties: "Bounties",
          internships: "Internships",
        }).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={k === kind}
            className={k === kind ? "primary" : "btn"}
            onClick={() => set(k)}
          >
            {v}
          </button>
        ))}
      </div>
      <p>
        Open GitHub issues matching labels or titles. Verify eligibility, dates
        and payment terms with each project.
      </p>
      <Data key={kind} path={"signals/opportunities/" + kind}>
        {(list) => <Results items={list} />}
      </Data>
    </section>
  );
}
export function Drafts({ a, x, ctx }) {
  const [body, set] = useState(""),
    [msg, say] = useState("");
  const prompts = [
    "Draft a concise request to work on this issue.",
    "Draft a PR description with placeholders for changes and test results.",
    "Suggest a probable cause, concepts, implementation steps, test cases and unknowns.",
  ];
  async function draft(i) {
    const fallback = [
      "Hi! I’d like to work on #" +
        x.num +
        ". Is it available, and should I wait for assignment before starting?",
      "## Summary\nRelated to #" +
        x.num +
        " · " +
        x.title +
        "\n\n## Changes\n- [Describe changes]\n\n## Tests\n- [Commands and results]",
      "1. Reproduce " +
        x.title +
        "\n2. Check the Files tab for likely source paths.\n3. Add a regression test before making changes.\n4. Verify the original case and one edge case.",
    ][i];
    set(fallback);
    say("");
    if (a.cap.ai) {
      say("Preparing a model draft…");
      try {
        set(
          await api(a.cap.askPath, {
            question: prompts[i],
            context: JSON.stringify({
              issue: x.title,
              summary: x.description?.slice(0, 3000),
              files: ctx?.relevantFileDetails
                ?.slice(0, 6)
                .map((f) => String(f.path || f.name || "").slice(0, 180)),
            }),
          }),
        );
        say("Review before sharing.");
      } catch (e) {
        say(e.message);
      }
    }
  }
  return (
    <>
      <h4>Contribution drafts</h4>
      <div className="actions wrap draft-buttons">
        {["Ask maintainer", "PR description", "Test plan"].map((s, i) => (
          <button key={s} className="btn" onClick={() => draft(i)}>
            {s}
          </button>
        ))}
      </div>
      {body && (
        <>
          <textarea
            aria-label="Draft"
            value={body}
            onChange={(e) => set(e.target.value)}
          />
          <button
            className="btn"
            onClick={() =>
              navigator.clipboard
                .writeText(body)
                .then(() => say("Copied"))
                .catch(() => say("Select and copy the text manually."))
            }
          >
            Copy draft
          </button>
        </>
      )}
      {msg && <p role="status">{msg}</p>}
    </>
  );
}
export function Extra({ a, page, children }) {
  if (page === "Compare") return <Compare />;
  if (page === "Portfolio") return <Portfolio a={a} />;
  if (page === "Opportunities") return <Opportunities />;
  if (page === "Team") return <Team a={a} />;
  return children;
}
export function Milestones({ a, gsoc = false }) {
  const tasks = gsoc
    ? [
        "Shortlist two organizations and read their guidelines",
        "Build one project locally and reproduce an issue",
        "Discuss scope with a maintainer",
        "Draft a proposal with milestones and risks",
        "Request feedback and verify the current deadline",
      ]
    : [
        "Reproduce a beginner issue and write a test",
        "Submit a small documentation or bug fix",
        "Respond to review and update your PR",
        "Implement a feature with tests",
        "Review another contributor’s pull request",
      ];
  const id = gsoc ? "gsoc-" : "roadmap-";
  const n = tasks.filter((_, i) => a.done[id + i]).length;
  return (
    <details className="panel">
      <summary>
        {gsoc ? "GSoC preparation" : "Contribution roadmap"} · {n}/
        {tasks.length}
      </summary>
      <progress value={n} max={tasks.length} />
      {tasks.map((task, i) => (
        <label key={task} className="check">
          <input
            type="checkbox"
            checked={!!a.done[id + i]}
            onChange={() =>
              a.change("done", (prev) => ({ ...prev, [id + i]: !prev[id + i] }))
            }
          />
          {task}
        </label>
      ))}
    </details>
  );
}
export function Monitor() {
  return (
    <section className="panel">
      <h3>Service status</h3>
      <Data path="status">
        {(d) => (
          <p>
            GitHub core quota · {d.remaining ?? "Unknown"} remaining{" "}
            {d.reset
              ? "until " + new Date(d.reset * 1000).toLocaleTimeString()
              : ""}
            <br />
            Since startup · {d.requests} requests · {d.meanMs} ms mean ·{" "}
            {d.failures} server errors
            <br />
            Cache · {d.redis ? "Redis + local" : "Local"}
          </p>
        )}
      </Data>
    </section>
  );
}
