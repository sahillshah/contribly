import React, { useState } from "react";
import archive from "virtual:seasons";
export function Orgs({ a }) {
  const [year, set] = useState("2026"),
    [query, type] = useState(""),
    [limit, more] = useState(15),
    [only, toggle] = useState(false);
  const [season, loaded] = useState(null);
  const [attempt, retry] = useState(0);
  React.useEffect(() => {
    let active = true;
    archive[year]().then(module => {
      if (active) loaded({year, items:module.default});
    }).catch(() => { if (active) loaded({year, failed:true}); });
    return () => { active = false; };
  }, [year, attempt]);
  const q = query.toLowerCase().trim(),
    root = "https://summerofcode.withgoogle.com/programs/" + year + "/";
  const items = Object.entries(season?.year === year ? season.items || {} : {})
    .map(([slug, o]) => {
      const full = [o.name, ...o.tags].join(" ").toLowerCase().includes(q);
      const projects = full
        ? o.projects
        : o.projects.filter(([title, mentors, tags]) =>
            [title, ...mentors, ...tags].join(" ").toLowerCase().includes(q),
          );
      return { ...o, projects, slug, full, pinned: a.stars.includes(o.name) };
    })
    .filter((o) => (o.full || o.projects.length) && (!only || o.pinned))
    .sort(
      (x, y) =>
        Number(y.pinned) - Number(x.pinned) || x.name.localeCompare(y.name),
    );
  return (
    <>
      <div className="inline archive-tools">
        <select
          aria-label="Program year"
          className="btn"
          value={year}
          onChange={(e) => { set(e.target.value); more(15); }}
        >
          {Object.keys(archive)
            .reverse()
            .map((y) => (
              <option key={y}>{y}</option>
            ))}
        </select>
        <input
          aria-label="Search archive"
          type="search" placeholder="Search projects, mentors or tech"
          value={query}
          onChange={(e) => {
            type(e.target.value);
            more(15);
          }}
        />
        <button className="btn" aria-pressed={only} onClick={() => {toggle(!only);more(15);}}>
          {only ? "Show all" : "Shortlist"}
        </button>
      </div>
      {season?.year !== year ? <p role="status">Loading {year} organizations…</p> :
        season.failed ? <button className="btn" onClick={() => { loaded(null); retry(n => n + 1); }}>Archive unavailable · Retry</button> :
      <p>
        {items.length} organizations ·{" "}
        {items.reduce((n, o) => n + o.projects.length, 0)} projects · Google
        Summer of Code archive, December 2026. Mentor names refer to that year.
      </p>}
      {season?.year === year && !season.failed && !items.length && <section className="panel" role="status">
        <h3>{only && !q ? "No saved organizations for " + year : "No organizations match"}</h3>
        <p>{only ? "Browse all organizations and use Save to build your shortlist." : "Try a shorter search or choose another year."}</p>
        <button className="btn" onClick={()=>{type("");toggle(false);more(15);}}>Show all organizations</button>
      </section>}
      <div className="catalog">
      {items.slice(0, limit).map((o) => {
        const repo = String(o.source).match(
          /^https:\/\/github.com\/([\w-]+\/[\w.-]+)\/?$/i,
        )?.[1];
        return (
          <section className="panel" key={year + o.slug}>
            <div className="metric">
              <h3>{o.name}</h3>
              <button
                className="btn"
                aria-pressed={o.pinned}
                onClick={() =>
                  a.change("stars", (list) =>
                    o.pinned
                      ? list.filter((n) => n !== o.name)
                      : [...list, o.name],
                  )
                }
              >
                {o.pinned ? "★ Saved" : "☆ Save"}
              </button>
            </div>
            <p>{o.tags.join(" · ")}</p>
            <div className="actions wrap">
              <a
                className="btn"
                target="_blank"
                rel="noreferrer"
                href={root + "organizations/" + o.slug}
              >
                Official profile ↗
              </a>
              {/^https:\/\//.test(o.ideas) && (
                <a
                  className="btn"
                  href={o.ideas}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ideas ↗
                </a>
              )}
              {repo && (
                <button className="btn" onClick={() => a.explore(repo)}>
                  Explore {repo}
                </button>
              )}
            </div>
            <details open={!!q && !o.full}>
              <summary>{o.projects.length} projects</summary>
              {o.projects.map(([title, mentors, tags, id]) => (
                <div className="archive-project" key={id}>
                  <a
                    href={root + "projects/" + id}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {title} ↗
                  </a>
                  <p>Mentors · {mentors.join(", ") || "Unlisted"}</p>
                  <small>{tags.join(" · ")}</small>
                </div>
              ))}
            </details>
          </section>
        );
      })}
      </div>
      {limit < items.length && (
        <button className="btn" onClick={() => more(limit + 15)}>
          More organizations
        </button>
      )}
    </>
  );
}
