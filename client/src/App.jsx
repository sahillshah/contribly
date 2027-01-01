import { Recommend } from "./Recommend";
import { IssueFilters } from "./IssueFilters";
import { useCloud } from "./cloud";
import { personal, ageDays } from "./ranking";
import { offline } from "./preview";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  Compass,
  Columns2,
  ListCollapse,
  LayoutDashboard,
  FolderGit2,
  GraduationCap,

  GitPullRequest,
  Bookmark,
  BookOpen,
  ChartNoAxesColumn,
  Settings,
  Bell,
  Search,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ArrowRight,
  ArrowUpRight,
  SlidersHorizontal,
  RefreshCw,
  Kanban,
  Plus,
  Github,
  UserRound,
  Inbox,
  Check,
  X,
  SquareStack,
  ArrowDownWideNarrow,
  Sun,
  Moon,
  Menu,
  Command,
  Radio,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import { api, normalize, base } from "./data";
import snapshot from "./snapshot.json";
import { Mark, Row, Detail, Dialog, languages } from "./Core";
import { AccountLogin, Views } from "./Views";
import "./style.css";
import "./premium.css";
import Orbit from "./Orbit";
import "./motion.css";
import "./interface.css";
import "./sidebar.css";
const fullRail = () => matchMedia("(min-width: 1051px)").matches;
const singleColumn = () => !fullRail() || (innerWidth < 1290 && Boolean(document.querySelector(".shell.mobile")));
import { Palette, Extra, Guide } from "./Extra";
import { Scale, BriefcaseBusiness, Users, Award } from "lucide-react";
function Ridge() {
  return (
    <div className="ridge" aria-hidden="true">
      <svg viewBox="0 0 256 72" preserveAspectRatio="none">
        <path d="M0 52L42 29 65 40 93 24 112 34 135 28 167 45 196 32 215 38 256 16V72H0" fill="#475149"/>
        <path d="M0 27L18 35 50 18 74 33 92 25 124 44 142 39 169 52 201 41 231 27 256 34V72H0" fill="#2b3630"/>
        <g fill="none" stroke="#a8b49b" strokeWidth=".65">
          {Array.from({length:12},(_,i)=><path key={i} opacity={.62-i*.044}
            transform={`translate(0 ${i*2.65})`}
            d="M-3 26Q14 38 24 32L50 18 74 33 92 25Q119 45 124 44L142 39 169 52 201 41 231 27 259 35"/>)}
        </g>
        <path fill="#151b18" d="M0 40Q35 43 70 55T145 57Q193 55 223 44T256 42V72H0"/>
        <path stroke="#f7e9cc" strokeWidth=".9" d="M50 18V4M105 11q4 0 6 3q2-4 6-4m4-4q3 0 4 2q2-3 4-3" fill="none"/>
        <path fill="#ff794f" d="M50 4l13 3-13 4Z"/>
      </svg>
    </div>
  );
}

const groups = [
  [
    "",
    ["Home", LayoutDashboard],
    ["Discover", Compass],
    ["Explore", FolderGit2],
    ["Compare", Scale],
    ["Opportunities", BriefcaseBusiness],
    ["GSoC", GraduationCap],
  ],
  [
    "Workspace",
    ["My work", SquareStack],
    ["Tracker", Kanban],
    ["Team", Users],
    ["Saved", Bookmark],
  ],
  [
    "Insights",
    ["Portfolio", Award],
    ["Analytics", ChartNoAxesColumn],
    ["Learn", BookOpen],
    ["Notifications", Bell],
  ],
];
const paths = [
  ...groups.flatMap((g) => g.slice(1).map((p) => p[0])),
  "Settings",
];
const current = () =>
  location.hash.startsWith("#Portfolio/")
    ? "Portfolio"
    : paths.find((n) => encodeURIComponent(n) === location.hash.slice(1)) ||
      "Discover";
const clean = {
  level: "All",
  language: "All",
  target: "",
  scope: "latest",
  experience: "all",
  unassigned: true,
};
const empty = {
  history: {},
  saved: {},
  board: {},
  watches: [],
  seen: [],
  done: {},
  stars: [],
  alerts: [],
};
function stored(key, value) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? value;
  } catch {
    return value;
  }
}
function matchesIssue(x, query) {
  return [
    x.repo,
    x.title,
    x.lang,
    x.tag,
    x.level,
    "#" + x.num,
    ...(x.labels || []),
    ...(x.skillMatch?.detectedSkills || x.skills || []),
  ]
    .join(" ")
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}

// Render only bundled public data until the account and storage key are known.
function PublicPreview({ query, search, focused, failed, retry }) {
  const [slow, markSlow] = useState(false);
  useEffect(() => {
    markSlow(false);
    if (failed) return;
    const timer = setTimeout(() => markSlow(true), 2500);
    return () => clearTimeout(timer);
  }, [failed]);
  const issues = snapshot.filter((issue) => matchesIssue(issue, query));
  return (
    <div className={"shell preview" + (stored("studio-dark", false) ? " dark" : "")}>
      <header>
        <b className="wordmark"><Stamp />Contribly</b>
        <label className="search">
          <Search />
          <input aria-label="Search issues" placeholder="Search issues..."
            value={query} onChange={(e) => search(e.target.value)}
            onFocus={() => { focused.current = true; }}
            onBlur={() => { focused.current = false; }} />
        </label>
      </header>
      <article>
        <section className="sky">
          <Orbit dark={stored("studio-dark", false)} />
          <h1>Discover <em>issues</em><span>.</span></h1>
          <p role="status" className="session-state">
            {!failed && <span aria-hidden="true" />}
            {failed ? "Couldn’t connect. You can still browse the snapshot." :
              slow ? "Connecting to Contribly… This can take a minute. Browse the snapshot while you wait." :
              "Checking your session…"}
          </p>
          {failed && <button className="btn" onClick={retry}>Retry connection</button>}
        </section>
        <div className="listhead">Snapshot · 21 Dec 2026</div>
        <div className="feed">
          {issues.map((x) => (
            <div key={x.id} className="issue">
              <a className="open" href={x.url} target="_blank" rel="noopener noreferrer">
                <Mark repo={x.repo} />
                <div className="words">
                  <div className="meta">{x.repo} #{x.num}</div>
                  <strong>{x.title}</strong>
                </div>
                <ArrowUpRight aria-hidden="true" />
              </a>
            </div>
          ))}
          {!issues.length && <p>No matching issues in this snapshot.</p>}
        </div>
      </article>
    </div>
  );
}

function Stamp() {
  return <svg className="stamp" viewBox="0 0 38 36" aria-hidden="true">
    <path fill="currentColor" fillRule="evenodd" d="M1 32 16 4h7L8 32zm11 0L27 4h7l-9 17h-7l-6 11zM23 32l6-11 7 11z"/>
  </svg>;
}
function Root() {
  const [initialQuery, search] = useState("");
  const focused = useRef(false);
  const [auth, login] = useState(null),
    [cap, caps] = useState({}),
    [warning, set] = useState("");
  const [attempt, request] = useState(0);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    api("auth/me").then(data => {
      if (active) login(data);
    }).catch(() => { if (active) fail(true); });
    api("studio/capabilities").then(data => {
      if (active) caps(data);
    }).catch(() => { if (active) set("Some server features are unavailable."); });
    return () => { active = false; };
  }, [attempt]);
  return auth ? (
    <App
      key={auth.user?.id || "guest"}
      auth={auth}
      initialQuery={initialQuery}
      focusSearch={focused.current}
      cap={{
        ...cap,
        ai: cap.ai && (cap.provider !== "Groq" || !!auth.user),
        askPath: cap.provider === "Groq" ? "auth/ask" : "studio/ask",
      }}
      warning={warning}
    />
  ) : (
    <PublicPreview query={initialQuery} search={search} focused={focused} failed={failed}
      retry={() => {fail(false);set("");caps({});request(n=>n+1);}} />
  );
}
function App({ auth, cap, warning, initialQuery, focusSearch }) {
  const key = "studio3:" + (auth.user?.id || "guest");
  const [db, write] = useState(() => ({ ...empty, ...stored(key, empty) })),
    [page, pageSet] = useState(current),
    [dark, theme] = useState(() => stored("studio-dark", false)),

    [compact, setCompact] = useState(() => stored("feed-compact", false)),
    [wide, setWide] = useState(false),
    [mobile, menu] = useState(false),
    [modal, pop] = useState(""),
    [selected, select] = useState(null),
    [filter, setFilter] = useState(clean),
    [draft, edit] = useState(clean),
    [query, search] = useState(initialQuery),
    [sort, order] = useState("Curated"),
    [feed, results] = useState(snapshot),
    [busy, wait] = useState(""),
    [error, err] = useState(warning),
    [profile, identify] = useState(null),
    [name, type] = useState(auth.user?.login || ""),
    [source, sourceSet] = useState("Snapshot · 21 Dec 2026"),
    [more, next] = useState(0),
    [target, locate] = useState({ repo: "", path: "" }),
    [stack, stackSet] = useState("TypeScript"),
    [auto, setAuto] = useState(() => !offline && stored("discovery-auto", true)),
    [checking, setChecking] = useState(false),
    [notice, setNotice] = useState(""),
    [pendingFeed, offer] = useState(null),
    [age, setAge] = useState(0),
    [savedScope, setSavedScope] = useState("All"),
    [scope, scopeSet] = useState("All issues");
  useEffect(() => {
    try { localStorage.setItem("feed-compact", JSON.stringify(compact)); } catch {}
  }, [compact]);
  const cloud = useCloud(auth, cap, db, write, empty);
  const view = useRef(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = view.current?.animate?.([{ opacity: 0.8, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }],
      { duration: 145, easing: "ease-out" });
    return () => animation?.cancel();
  }, [page]);
  const carry = useRef("");
  const searchBox = useRef();
  useEffect(() => {
    if (!mobile) return;
    const rail = document.querySelector(".shell aside");
    const trigger = document.activeElement;
    const desktop = matchMedia("(min-width: 1051px)");
    const arrange = () => {
      const active = rail.querySelector("[aria-current]");
      const currentGroup = active?.closest("details") || rail.querySelector("details");
      rail.querySelectorAll(".rail-section").forEach(group => {
        if (desktop.matches) group.removeAttribute("name");
        else group.setAttribute("name", "site-sections");
        group.open = desktop.matches || group === currentGroup;
      });
    };
    arrange();
    desktop.addEventListener("change", arrange);
    if (!desktop.matches) rail.querySelector("[aria-current]")?.focus({preventScroll:true});
    return () => {
      desktop.removeEventListener("change", arrange);
      if (rail.contains(document.activeElement) || document.activeElement === document.body)
        trigger?.focus({preventScroll:true});
    };
  }, [mobile]);
  useEffect(() => {
    if (focusSearch && current() === "Discover") searchBox.current?.focus();
    const q = new URLSearchParams(location.search);
    const link = q
      .get("issue")
      ?.match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/issues\/(\d+)\/?$/);
    if (link && !link[1].includes("..")) {
      deepLink.current = true;
      wait("Loading GitHub issue…");
      api("signals/open/" + link[1] + "/" + link[2])
        .then((x) => {
          results([x]);
          sourceSet("GitHub · " + x.repo);
          select(x);
          if (singleColumn()) pop("detail");
        })
        .catch((e) => err(e.message))
        .finally(() => wait(""));
    } else if (/^[\w-]+\/[\w.-]+$/.test(q.get("repo") || ""))
      explore(q.get("repo"));
  }, []);

  useEffect(() => {
    if (warning) err(warning);
  }, [warning]);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(db));
    } catch {
      err("Local storage full. Export your workspace in Settings.");
    }
  }, [db]);
  useEffect(() => {
    try {
      localStorage.setItem("studio-dark", JSON.stringify(dark));
    } catch {}
  }, [dark]);
  useEffect(() => {
    function hash() {
      pageSet(current());
      pop("");
      if (!fullRail()) menu(false);
      search(current() === "Discover" ? carry.current : "");
      carry.current = "";
      err("");
      window.scrollTo(0, 0);
    }
    function keys(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!document.querySelector("dialog[open]")) {
          pop("command");
        }
      }
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) menu(false);
    }
    addEventListener("hashchange", hash);
    addEventListener("keydown", keys);
    return () => {
      removeEventListener("hashchange", hash);
      removeEventListener("keydown", keys);
    };
  }, []);
  function nav(n) {
    location.hash = encodeURIComponent(n);
    pageSet(n);
    if (!fullRail()) menu(false);
    pop("");
    search("");
    err("");
    window.scrollTo(0, 0);
  }
  function change(field, v) {
    write((old) => ({
      ...old,
      [field]: typeof v === "function" ? v(old[field]) : v,
    }));
  }
  function updateBoard(v) {
    const at = new Date().toISOString();
    change("board", old => {
      const next = typeof v === "function" ? v(old) : v;
      if (next === old) return old;
      const patched = {...next};
      for (const [id, record] of Object.entries(next)) {
        if (record.stage === old[id]?.stage) continue;
        const history = Array.isArray(old[id]?.stageLog) ? old[id].stageLog : [];
        patched[id] = {...record, stageLog: [...history, {stage:record.stage, at}].slice(-12)};
      }
      return patched;
    });
  }
  function save(x) {
    change("saved", (old) => {
      const o = { ...old };
      if (o[x.id]) delete o[x.id];
      else o[x.id] = x;
      return o;
    });
  }
  function open(x) {
    select(x);
    document.querySelector(".desktop")?.scrollTo(0, 0);
    if (singleColumn() || !["Discover", "Saved"].includes(page))
      pop("detail");
  }
  function explore(repo, path = "") {
    locate({ repo, path });
    nav("Explore");
  }
  function personalize() {
    if (!fullRail()) menu(false);
    pop("profile");
  }
  useEffect(() => {
    document.title = "Contribly · " + (page === "Discover" ? "Discover issues" : page);
  }, [page]);
  const generation = useRef(0);
  const lastAttempt = useRef(0);
  const interacted = useRef(Boolean(initialQuery));
  const deepLink = useRef(false);
  useEffect(() => {
    if (!auto || offline || page !== "Discover" || deepLink.current || pendingFeed || busy || modal) return;
    function check() {
      if (document.hidden || !navigator.onLine || Date.now() - lastAttempt.current < 600000) return;
      refresh(filter, profile, 1, "background");
    }
    check();
    const timer = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [auto, page, pendingFeed, busy, modal, filter, profile, stack, feed]);
  function invalidate() {
    generation.current++;
    setChecking(false);
    setNotice("");
    offer(null);
  }
  function toggleAuto() {
    if (auto && (checking || pendingFeed)) invalidate();
    lastAttempt.current = 0;
    try { localStorage.setItem("discovery-auto", JSON.stringify(!auto)); } catch {}
    setAuto(!auto);
  }
  async function refresh(f = filter, person = profile, n = 1, mode = "search") {
    const background = mode === "background";
    invalidate();
    const id = generation.current;
    lastAttempt.current = Date.now();
    if (background) setChecking(true);
    else {
      deepLink.current = false;
      wait("Fetching issues from GitHub…");
      err("");
    }
    try {
      const language = f.language || "All";
      const params = new URLSearchParams({
        language,
        mode: f.scope,
        experienceLevel: f.experience,
        target: f.target.trim(),
        label: "all",
        unassignedOnly: f.unassigned,
        noLinkedPr: f.unassigned,
        skills: JSON.stringify(person?.skills || []),
        page: n,
        perPage: 15,
      });
      const data = await api("github/issues?" + params);
      if (id !== generation.current) return;
      const incoming = data.issues.map((x) => ({
        ...normalize(
          x,
          x.repositoryHealth?.repository?.language ||
            (language === "All" ? "Unspecified" : language),
        ),
        guest: !person,
        matchedFor: person?.analysis?.profile?.username,
      }));
      if ((background || mode === "manual") && !incoming.length) {
        setNotice("No new results. Keeping the current list.");
        return;
      }
      const stamp = Date.parse(data.fetchedAt);
      const label = "GitHub · " + [f.target, language === "All" ? "All languages" : language].filter(Boolean).join(" · ") +
        (Number.isFinite(stamp) ? " · " + new Date(stamp).toLocaleString([], {
          month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
        }) : "");
      const apply = () => {
        results((old) => n === 1 ? incoming :
          [...new Map([...old, ...incoming].map((x) => [x.id, x])).values()]);
        next(data.hasMore ? n + 1 : 0);
        if (n === 1) {
          sourceSet(label);
          if (mode === "search") {
            select(null);
            order(person ? "Best fit" : f.scope === "latest" ? "Newest" : "Quality");
            setFilter(f);
            search("");
            setAge(0);
            scopeSet("All issues");
          } else {
            order((old) => old === "Curated" ? "Newest" : old);
          }
        }
        offer(null);
      };
      if (background && (interacted.current || feed !== snapshot || document.hidden)) {
        const changed = incoming.some((x, i) =>
          x.id !== feed[i]?.id || x.updatedAt !== feed[i]?.updatedAt ||
          x.isUnassigned !== feed[i]?.isUnassigned || x.score !== feed[i]?.score);
        if (changed || incoming.length < Math.min(15, feed.length) || feed === snapshot)
          offer({ apply, label, count: feed === snapshot ? null :
            incoming.filter(item => !feed.some(prev => prev.id === item.id)).length });
        else sourceSet(label);
      } else apply();
      write((old) => {
        // Background reads must not turn a clean workspace into local edits.
        if (background && !old.watches.length) return old;
        const found = incoming.filter(
          (x) =>
            !old.seen.includes(x.id) &&
            old.watches.some((w) =>
              [x.repo, x.lang, x.title, x.tag]
                .join(" ")
                .toLowerCase()
                .includes(w.toLowerCase()),
            ),
        );
        if (background && !found.length) return old;
        return {
          ...old,
          seen: [...new Set([...incoming.map((x) => x.id), ...old.seen])].slice(
            0,
            500,
          ),
          alerts: [...found, ...old.alerts].slice(0, 25),
        };
      });
    } catch (e) {
      if (id !== generation.current) return;
      if (background) setNotice((e.retryAt ? e.message : "GitHub unavailable.") + " Keeping the current list.");
      else if (current() === "Discover") err(e.message + " Previous results retained.");
    } finally {
      if (id === generation.current) {
        if (background) setChecking(false);
        else wait("");
      }
    }
  }
  async function analyze(e) {
    e.preventDefault();
    pop("");
    nav("Discover");
    invalidate();
    wait("Analyzing public GitHub activity…");
    try {
      const { analysis: a } = await api(
        "developers/github/" +
          encodeURIComponent(name.trim()) +
          (profile?.analysis.profile.username.toLowerCase() ===
          name.trim().toLowerCase()
            ? "?refresh=true"
            : ""),
      );
      const skill = (a.skillProficiency || []).slice(0, 15).map((i) => ({
        skill: i.skill,
        proficiency: i.proficiency || i.level,
        score: i.score ?? 35,
      }));
      const top = skill.slice(0, 5),
        avg = top.reduce((s, i) => s + Number(i.score), 0) / (top.length || 1);
      const has = (level) =>
        top.some((t) => t.proficiency?.toLowerCase() === level);
      const experience =
        has("advanced") || avg >= 72
          ? "advanced"
          : has("intermediate") || avg >= 45
            ? "intermediate"
            : top.length
              ? "beginner"
              : "all";
      const language =
        languages.find(
          (s) =>
            s.toLowerCase() ===
            a.languageAnalysis?.[0]?.language?.replace("cpp", "c++"),
        ) || stack;
      const person = {
        analysis: a,
        skills: skill.length ? skill : a.skills || [],
        language,
      };
      identify(person);
      const day = new Date().toISOString().slice(0, 10),
        login = a.profile.username;
      const scores = Object.fromEntries(
        (a.skillProficiency || []).map((r) => [r.skill, Number(r.score)]),
      );
      if (Object.keys(scores).length)
        change("history", (old) => ({
          ...old,
          [login]: [
            ...(Array.isArray(old[login]) ? old[login] : []).filter(
              (r) => r.date !== day,
            ),
            { date: day, scores },
          ].slice(-365),
        }));
      stackSet(language);
      if (profile && profile.analysis.profile.username !== a.profile.username) {
        results(snapshot);
        sourceSet("Snapshot · 21 Dec 2026");
        setFilter(clean);
        next(0);
        select(null);
      }
      await refresh({ ...clean, language, experience }, person);
    } catch (e) {
      err(e.message);
      wait("");
    }
  }
  const isSaved = page === "Saved",
    pool = isSaved ? Object.values(db.saved) : feed;
  const examples = useMemo(() => Object.values({
    ...db.saved,
    ...Object.fromEntries(
      Object.values(db.board).map((r) => [r.issue.id, r.issue]),
    ),
  }), [db.saved, db.board]);
  const list = useMemo(() => {
  const list = pool.filter(
    (x) =>
      (isSaved ||
        scope === "All issues" ||
        (scope === "Easy" ? x.level === "easy" : x.isUnassigned)) &&
      (isSaved || filter.level === "All" || filter.level === x.level) &&
      (isSaved ||
        filter.language === "All" ||
        !x.snapshot ||
        x.lang?.toLowerCase() === filter.language.toLowerCase()) &&
      (!isSaved || savedScope === "All" ||
        (savedScope === "Tracked" ? Boolean(db.board[x.id]) : !db.board[x.id])) &&
      (isSaved || !age || (ageDays(x) ?? Infinity) < age) &&
      matchesIssue(x, query),
  );
  if (sort === "For you") {
    const scores = new Map(list.map((x) => [x.id, personal(x, examples)]));
    list.sort((x, y) => scores.get(y.id) - scores.get(x.id));
  } else if (sort !== "Curated")
    list.sort((x, y) =>
      sort === "Newest"
        ? Date.parse(y.updatedAt) - Date.parse(x.updatedAt)
        : sort === "Discussion"
          ? y.comments - x.comments
          : sort === "Best fit"
            ? (y.score ?? 0) - (x.score ?? 0)
            : y.quality.score - x.quality.score,
    );
  return list;
  }, [pool, isSaved, scope, filter, savedScope, db.board, age, query, sort, examples]);
  const position = Math.max(0, list.findIndex((x) => x.id === selected?.id));
  const focus = list[position];
  function stepIssue(delta) {
    const nextIssue = list[position + delta];
    if (!nextIssue) return;
    open(nextIssue);
    document.querySelectorAll(".left .feed .issue")[position + delta]
      ?.scrollIntoView({ block: "nearest" });
  }
  const a = {
    ...db,
    cloud,
    change,
    write,
    profile,
    auth,
    cap,
    nav,
    open,
    explore,
    pop,
    focus,
    save,
    update: updateBoard,
    stack,
    stackSet,
    target,
    locate,
    feed,
    examples,
    personalize,
    refresh,
    filter,
    clean,
    err,
    busy,
    dark,
    theme,
    identify,
  };
  const counts = {
    Saved: Object.keys(db.saved).length,
    Tracker: Object.keys(db.board).length,
    Notifications: db.alerts.length,
  };
  return (
    <div
      className={
        "shell " +
        (dark ? "dark " : "") +

        (mobile ? "mobile" : "")
      }
    >
      <aside id="site-navigation" aria-label="Navigation">
        <div className="rail-top">
        <button className="brand" onClick={() => nav("Home")}>
          <Stamp />
          Contribly
        </button>
          <button className="rail-close" aria-label="Close navigation" onClick={() => menu(false)}><X /></button>
        </div>
        <Ridge />
        <div className="rail-links">
        {groups.map(([heading, ...links]) => (
          <details key={heading} className="rail-section" open>
            <summary>{heading || "Navigate"}<ChevronDown aria-hidden="true" /></summary>
            <div className="navgroup">
              {links.map(([title, Icon]) => (
                <button
                  key={title}
                  aria-current={page === title ? "page" : undefined}
                  className={page === title ? "selected" : ""}
                  onClick={() => nav(title)}
                >
                  <Icon />
                  <span>{title}</span>
                  {counts[title] > 0 && <em>{counts[title]}</em>}
                </button>
              ))}
            </div>
          </details>
        ))}
        </div>
        <footer>
          <button
            onClick={() => nav("Settings")}
            aria-current={page === "Settings" ? "page" : undefined}
            className={page === "Settings" ? "selected" : ""}
          >
            <Settings />
            Settings
          </button>
          <button className="account" onClick={personalize}>
            <span className="avatar">
              {auth.user?.login?.[0]?.toUpperCase() || <UserRound />}
            </span>
            <span>
              {auth.user?.login || "Guest workspace"}
              <small>
                {profile
                  ? "@" + profile.analysis.profile.username
                  : "Analyze profile"}
              </small>
            </span>
            <ChevronRight />
          </button>
        </footer>
      </aside>
      <main>
        <header>
          <button className="wordmark" onClick={() => nav("Home")}>
            <Stamp />Contribly
          </button>
          <nav className="mastnav" aria-label="Main">
            {["Home", "Discover", "Explore", "Tracker", "Saved"].map((name) => (
              <button key={name} aria-current={page === name ? "page" : undefined}
                onClick={() => nav(name)}>{name}</button>
            ))}
          </nav>
          <button className="directory" aria-controls="site-navigation" aria-label="Toggle navigation"
            aria-expanded={mobile} onClick={() => menu(!mobile)}>
            <Menu /><span>Menu</span>
          </button>
          {!offline && (
            <button className="trail-account"
              aria-label={auth.user ? "Account settings for " + auth.user.login :
                auth.enabled && !base ? "Sign in with GitHub" : "Account settings"}
              onClick={() => auth.user || !auth.enabled || base ? nav("Settings") : pop("signin")}>
              {auth.user ? <img className="trail-photo" alt="" referrerPolicy="no-referrer"
                src={"https://avatars.githubusercontent.com/u/" + auth.user.id + "?s=64"}
                onError={e => {e.currentTarget.hidden=true;}}/> : <Github />}
              <span>{auth.user ? "@" + auth.user.login : auth.enabled && !base ? "Sign in" : "Account"}</span>
            </button>
          )}
          <label className="search">
            <Search />
            <input
              ref={searchBox}
              aria-label="Search issues"
              value={query}
              placeholder={["Discover","Saved"].includes(page) ? "Search issues..." : "Search issues · Enter"}
              onKeyDown={e => {
                if (e.key === "Enter" && !["Discover", "Saved"].includes(page)) {
                  const term = query;
                  nav("Discover");
                  search(term);
                  carry.current = term;
                }
              }}
              onChange={(e) => { interacted.current = true; search(e.target.value); }}
            />
            {query ? (
              <button aria-label="Clear search" onClick={() => search("")}>
                <X />
              </button>
            ) : (
              <button aria-label="Commands" onClick={() => pop("command")}>
                <kbd>Ctrl K</kbd>
              </button>
            )}
          </label>
          <button
            className="icon"
            aria-label="Change theme"
            onClick={() => theme(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="icon notify"
            aria-label="View notifications"
            onClick={() => nav("Notifications")}
          >
            <Bell />
            {db.alerts.length > 0 && <i />}
          </button>
        </header>
        <article ref={view} data-view={page}
          onPointerDownCapture={() => { interacted.current = true; }}
          onKeyDownCapture={() => { interacted.current = true; }}>
          {cloud.enabled && cloud.problem && (
            <div className="sync-warning" role="status">
              {cloud.problem} <button className="outline" onClick={() => nav("Settings")}>Sync settings</button>
            </div>
          )}
          {page === "Discover" ? (
            <section className="sky">
              <Orbit dark={dark} />
              <h1>Discover <em>issues</em><span aria-hidden="true">.</span></h1>
              <p>{profile
                ? "Showing opportunities for @" + profile.analysis.profile.username
                : "Find open-source work that fits your skills."}</p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={!!busy}
                  onClick={personalize}
                >
                  <Github />
                  {profile
                    ? "@" + profile.analysis.profile.username
                    : "Analyze profile"}
                </button>
                <button className="tour" onClick={() => pop("guide")}>
                  How it works <ArrowRight />
                </button>
              </div>
            </section>
          ) : (
            <div className="heading chapter">
              <div>
                <div className="chapter-index">
                  {groups.find((group) => group.slice(1).some(([name]) => name === page))?.[0] || (page === "Settings" ? "Account" : "Contribly")}
                  <span aria-hidden="true"> / </span>{String(paths.indexOf(page) + 1).padStart(2, "0")}
                </div>
                <h1>
                  {page === "Discover"
                    ? "Discover issues"
                    : isSaved
                      ? "Saved issues"
                      : page === "Home"
                        ? auth.user ? "Welcome back, @" + auth.user.login : "Your workspace"
                        : page}
                </h1>
                <p>
                  {
                    {
                      Discover: "Find open-source work that fits your skills.",
                      Home: auth.user ? "Your contribution workspace" : "Guest workspace · Saved on this browser",
                      Explore: "Read a public codebase before choosing a task.",
                      Compare:
                        "Compare project activity and recent review outcomes.",
                      Team: "Share a contribution board with invited GitHub users.",
                      Portfolio:
                        "Share a public record of merged pull requests.",
                      Opportunities:
                        "Browse current public calls for contributors.",
                      GSoC: "Research organizations and shortlist your favorites.",
                      Tracker:
                        "Move contributions from first contact to merge.",
                      Saved: "Your bookmarked opportunities.",
                      Analytics: "Activity from your profile and tracker.",
                      Learn: "Practice skills that appear in your issues.",
                      Notifications: "Watch issues and check pull requests.",
                      Settings:
                        "Manage your account, integrations and workspace.",
                      "My work": "Resume your current contributions.",
                    }[page]
                  }
                </p>
              </div>
              <svg className="contours" viewBox="0 0 340 130" aria-hidden="true">
                {Array.from({ length: 25 }, (_, i) => (
                  <path key={i} d="M-60 121 Q60 147 82 92 T167 53 C229 81 220 -30 298 22 S378 72 420 29"
                    transform={`translate(${i * 2 - 20} ${i * 7 - 83})`} />
                ))}
                <path className="trail-line" d="M0 94 Q52 51 118 82 T233 40 L286 17"/>
                <circle cx="233" cy="40" r="6" />
              </svg>
              {["Home", "Learn"].includes(page) && <button
                className="primary"
                disabled={!!busy}
                onClick={personalize}
              >
                <Github />
                {profile
                  ? "@" + profile.analysis.profile.username
                  : "Analyze profile"}
              </button>}
            </div>
          )}
          {(busy || error) && (
            <div role="status">
              {busy || error}
              {!busy && (
                <button
                  className="icon"
                  aria-label="Dismiss"
                  onClick={() => err("")}
                >
                  <X />
                </button>
              )}
            </div>
          )}
          {isSaved || page === "Discover" ? (
            <div className={"split" + (compact ? " dense" : "") + (wide ? " reading" : "")}>
              <div className="left">
                <div className="feedbar">
                  {isSaved && (
                    <div className="segments" role="group" aria-label="Bookmark filters">
                      {["All", "Tracked", "Untracked"].map((label) => (
                        <button key={label} aria-pressed={savedScope === label}
                          onClick={() => setSavedScope(label)}>{label}</button>
                      ))}
                    </div>
                  )}
                  {!isSaved && <strong>Issue feed</strong>}
                  {!isSaved && (
                    <div className="segments" role="group" aria-label="Quick filters">
                      {["All issues", "Easy", "Unassigned"].map((label) => (
                        <button key={label} aria-pressed={scope === label}
                          onClick={() => {
                            if (label === "Easy") setFilter((old) => ({ ...old, level: "All" }));
                            scopeSet(label);
                          }}>{label}</button>
                      ))}
                    </div>
                  )}
                  <button className="icon" aria-label="Compact list" title="Compact list"
                    aria-pressed={compact} onClick={() => setCompact(!compact)}><ListCollapse /></button>
                  <button className="icon widen" aria-label="Wide detail panel" title="Wide detail panel"
                    aria-pressed={wide} onClick={() => setWide(!wide)}><Columns2 /></button>
                </div>
                <div className="controls">
                  {!isSaved && (
                    <button
                      className="btn"
                      onClick={() => {
                        edit(filter);
                        pop("filter");
                      }}
                    >
                      <SlidersHorizontal />
                      Filters
                      {filter.level !== "All" ? " · " + filter.level : ""}
                    </button>
                  )}
                  {!isSaved && (
                    <select title="Filter loaded issues by update date" aria-label="Last updated" className="btn age-filter" value={age}
                      onChange={(e) => setAge(Number(e.target.value))}>
                      <option value={0}>Any time</option>
                      <option value={7}>Past week</option>
                      <option value={30}>Past 30 days</option>
                      <option value={90}>Past 90 days</option>
                    </select>
                  )}
                  <label className="btn chooser">
                    <ArrowDownWideNarrow />
                    {sort}
                    <ChevronDown />
                    <select
                      aria-label="Sort results"
                      value={sort}
                      onChange={(e) => order(e.target.value)}
                    >
                      {[
                        "Curated",
                        ...(examples.length || sort === "For you"
                          ? ["For you"]
                          : []),
                        "Newest",
                        "Discussion",
                        "Quality",
                        ...(profile ? ["Best fit"] : []),
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  {!isSaved && (
                    <button
                      className="btn live"
                      disabled={!!busy}
                      onClick={() => refresh(filter, profile, 1, "manual")}
                    >
                      <RefreshCw />
                      Refresh
                    </button>
                  )}
                </div>
                {!isSaved && !offline && (
                  <div className="sync-strip">
                    <label><input type="checkbox" checked={auto} disabled={!!busy}
                      onChange={toggleAuto} /> Auto · 10 min</label>
                    {pendingFeed ? (
                      <button title={pendingFeed.label} disabled={!!busy}
                        onClick={pendingFeed.apply}>{pendingFeed.count > 0
                          ? "Show " + pendingFeed.count + " new " + (pendingFeed.count === 1 ? "issue" : "issues") + " · page 1"
                          : pendingFeed.count === null ? "Show GitHub results" : "Show updated page 1"}</button>
                    ) : <span aria-live="polite">{checking ? "Checking GitHub…" : notice}</span>}
                  </div>
                )}
                <div className="listhead">
                  <b aria-live="polite">{list.length} {list.length === 1 ? "issue" : "issues"}</b>
                  <span>{isSaved ? "Bookmarks" : source}</span>
                </div>
                {profile && cap.ai && list.length > 0 && (
                  <Recommend
                    key={
                      list
                        .slice(0, 12)
                        .map((x) => x.id)
                        .join(",") + profile.analysis.profile.username
                    }
                    cap={cap}
                    profile={profile}
                    list={list}
                    open={open}
                  />
                )}
                {sort === "For you" && (
                  <p>
                    Based on fit or quality and similarity to saved or tracked issues. Updates older than 30 days rank lower.
                  </p>
                )}
                {busy && <div className="skeleton" />}
                <div className="feed">
                  {list.map((x, index) => (
                    <Row key={x.id} x={x} a={a} index={index} />
                  ))}
                  {!list.length && (
                    <div className="empty">
                      <Inbox />
                      <h3>
                        {isSaved ? "No saved matches" : "No matching issues"}
                      </h3>
                      <p>
                        {isSaved
                          ? pool.length ? "Try another filter or clear your search." : "Save issues with the bookmark icon."
                          : "Try a different keyword or filter."}
                      </p>
                      {isSaved && pool.length > 0 ? (
                        <button className="btn" onClick={() => { search(""); setSavedScope("All"); }}>
                          Show all bookmarks
                        </button>
                      ) : <button
                        className="btn"
                        onClick={() => {
                          nav("Discover");
                          setFilter(clean);
                          scopeSet("All issues");
                          setAge(0);
                          invalidate();
                          results(snapshot);
                          sourceSet("Snapshot · 21 Dec 2026");
                          next(0);
                          order("Curated");
                        }}
                      >
                        Browse snapshot
                      </button>}
                    </div>
                  )}
                </div>
                {!isSaved && !!more && (
                  <button
                    className="btn"
                    disabled={!!busy}
                    onClick={() => refresh(filter, profile, more)}
                  >
                    Load more
                  </button>
                )}
              </div>
              <div className="desktop">
                {focus && <div className="reader-title">
                  <b>Issue details</b>
                  <span>{position + 1} / {list.length}</span>
                  <button className="icon" aria-label="Previous issue" disabled={!position}
                    onClick={() => stepIssue(-1)}><ChevronLeft /></button>
                  <button className="icon" aria-label="Next issue" disabled={position + 1 >= list.length}
                    onClick={() => stepIssue(1)}><ChevronRight /></button>
                  <button className="icon" aria-label={db.saved[focus.id] ? "Remove bookmark" : "Bookmark selected issue"}
                    onClick={() => save(focus)}><Bookmark fill={db.saved[focus.id] ? "currentColor" : "none"} /></button>
                </div>}
                {focus && <Detail key={focus.id} x={focus} a={a} />}
              </div>
            </div>
          ) : (
            <Extra key={page} page={page} a={a}>
              <Views page={page} a={a} />
            </Extra>
          )}
        </article>
      </main>
      <nav className="dock" aria-label="Mobile workspace">
        {groups.flatMap((g) => g.slice(1))
          .filter(([title]) => ["Home", "Discover", "Tracker", "Saved"].includes(title))
          .map(([title, Icon]) => (
            <button key={title} aria-current={page === title ? "page" : undefined}
              onClick={() => nav(title)}><Icon />{title}</button>
          ))}
        <button onClick={() => menu(!mobile)} aria-controls="site-navigation" aria-expanded={mobile}><Menu />More</button>
      </nav>
      {modal && (
        <Dialog key={modal} label={modal} labelId={modal === "filter" ? "filter-title" : undefined} close={() => pop("")}>
          {modal === "command" ? (
            <Palette a={a} paths={paths} />
          ) : modal === "signin" ? (
            <AccountLogin auth={auth} />
          ) : modal === "guide" ? (
            <Guide a={a} />
          ) : modal === "detail" ? (
            <Detail x={selected} a={a} />
          ) : modal === "profile" ? (
            <>
            <form className="form" onSubmit={analyze}>
              <Github />
              <h2>Analyze a public profile</h2>
              <p>
                Use your public repositories and commits to rank live issues.
                Any public username works. No sign-in required.
              </p>
              <label>
                GitHub username
                <input
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => type(e.target.value)}
                  pattern={String.raw`[a-zA-Z0-9\-]{1,39}`}
                  placeholder="sahillshah"
                />
              </label>
              <button className="primary" disabled={!!busy}>
                Analyze and find issues <ArrowRight />
              </button>
              {profile && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => nav("Analytics")}
                >
                  See profile analysis
                </button>
              )}
            </form>
            {auth.enabled && !auth.user && !base && <AccountLogin auth={auth} />}
            </>
          ) : (
            <IssueFilters initial={draft} defaults={clean} busy={busy} snapshot={source.startsWith("Snapshot")}
              submit={values => { pop(""); refresh(values); }}
              local={values => {
                invalidate();
                scopeSet("All issues");
                setFilter({ ...filter, level: values.level,
                  language: source.startsWith("Snapshot") ? values.language : filter.language });
                pop("");
              }}/>
          )}
        </Dialog>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Root />);

if (!offline && import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
