import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  FileCodeIcon,
  GitBranchIcon,
  MessageSquareIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StarIcon,
  TerminalIcon,
} from "./Icons";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000";

const EXPERIENCE_TRACKS = [
  {
    id: "all",
    label: "All Levels",
    desc: "Balanced mix across all complexities",
  },
  {
    id: "beginner",
    label: "Beginner",
    desc: "Starter-friendly & well-scoped issues",
  },
  {
    id: "intermediate",
    label: "Intermediate",
    desc: "Real bugs, features & mid-size PRs",
  },
  {
    id: "advanced",
    label: "Advanced",
    desc: "Complex bugs, perf, security & core architecture",
  },
];

const DISCOVERY_MODES = [
  {
    id: "popular",
    label: "Big Projects (1k+ ★)",
    hint: "High-star production repositories across GitHub",
  },
  {
    id: "gsoc",
    label: "GSoC Organizations",
    hint: "Active recurring Google Summer of Code orgs",
  },
  {
    id: "latest",
    label: "All GitHub",
    hint: "Top reacted open issues across every repo",
  },
];

const LANGUAGE_OPTIONS = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "cpp", label: "C++" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
];

const QUICK_ORGS = [
  "vercel",
  "facebook",
  "oppia",
  "RocketChat",
  "django",
  "kubernetes",
];

const LANGUAGE_ALIASES = {
  js: "javascript",
  ts: "typescript",
  py: "python",
  "c++": "cpp",
  golang: "go",
  cs: "c#",
  csharp: "c#",
};

const formatLabel = (value) => {
  if (!value) return "";
  return String(value)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const normalizeLanguageInput = (raw = "") => {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  if (!cleaned) return "";
  return LANGUAGE_ALIASES[cleaned] || cleaned;
};

const formatLanguageLabel = (value = "") => {
  const found = LANGUAGE_OPTIONS.find((opt) => opt.value === value);
  if (found) return found.label;
  const upperMap = {
    "c#": "C#",
    cpp: "C++",
    php: "PHP",
    html: "HTML",
    css: "CSS",
    sql: "SQL",
  };
  return upperMap[value] || formatLabel(value);
};

const getScoreColor = (score) => {
  if (score >= 75) return "#10b981";
  if (score >= 55) return "#38bdf8";
  if (score >= 40) return "#f59e0b";
  return "#f43f5e";
};

const formatCount = (num) => {
  const n = Number(num) || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
};

const inferExperienceLevel = (skillProficiency = []) => {
  if (!Array.isArray(skillProficiency) || skillProficiency.length === 0) {
    return null;
  }

  const topSkills = skillProficiency.slice(0, 5);
  const hasAdvanced = topSkills.some(
    (s) => String(s.level || s.proficiency).toLowerCase() === "advanced"
  );
  const avgScore =
    topSkills.reduce((sum, s) => sum + (Number(s.score) || 0), 0) /
    topSkills.length;

  if (hasAdvanced || avgScore >= 72) return "advanced";
  if (
    topSkills.some(
      (s) => String(s.level || s.proficiency).toLowerCase() === "intermediate"
    ) ||
    avgScore >= 45
  ) {
    return "intermediate";
  }
  return "beginner";
};

/* =========================================================
   ISSUES DISCOVERY COMPONENT
========================================================= */

function Issues({
  skills = [],
  skillProficiency = [],
  defaultLanguage = "javascript",
}) {
  const [mode, setMode] = useState("popular");
  const [experienceLevel, setExperienceLevel] = useState("all");
  const [autoDetectedLevel, setAutoDetectedLevel] = useState(null);
  const [language, setLanguage] = useState("javascript");
  const [isAutoLanguage, setIsAutoLanguage] = useState(false);
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [customLang, setCustomLang] = useState("");
  const [target, setTarget] = useState("");
  const [claimableOnly, setClaimableOnly] = useState(true);
  const [difficultyFilter, setDifficultyFilter] = useState("all");

  const [issues, setIssues] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const hasProfile =
    (Array.isArray(skillProficiency) && skillProficiency.length > 0) ||
    (Array.isArray(skills) && skills.length > 0);

  // Auto-sync stack language only after a GitHub profile is analyzed
  useEffect(() => {
    if (!hasProfile) {
      setIsAutoLanguage(false);
      return;
    }
    const normalized = normalizeLanguageInput(defaultLanguage);
    if (normalized) {
      setLanguage(normalized);
      setIsAutoLanguage(true);
    }
  }, [defaultLanguage, hasProfile]);

  // Clear profile-required warning once profile loads
  useEffect(() => {
    if (hasProfile) {
      setError("");
    }
  }, [hasProfile]);

  // Auto-calibrate experience track when developer profile is analyzed
  useEffect(() => {
    const inferred = inferExperienceLevel(skillProficiency);
    if (inferred) {
      setAutoDetectedLevel(inferred);
      setExperienceLevel(inferred);
    }
  }, [skillProficiency]);

  const matchPayload = useMemo(() => {
    if (Array.isArray(skillProficiency) && skillProficiency.length > 0) {
      return skillProficiency.slice(0, 15).map((item) => ({
        skill: item.skill,
        proficiency: item.proficiency || item.level || "beginner",
        score: Number(item.score) || 35,
      }));
    }
    return skills.slice(0, 15);
  }, [skills, skillProficiency]);

  const activeLangLabel = formatLanguageLabel(language);

  const scrollToProfileAnalyzer = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const requireProfile = () => {
    setError(
      "Analyze a GitHub username above first to unlock skill-matched issues."
    );
    scrollToProfileAnalyzer();
  };

  const handleSelectTrack = (track) => {
    setExperienceLevel(track.id);
    setDifficultyFilter("all");
  };

  const fetchIssues = async ({
    targetPage = 1,
    append = false,
    overrideTarget,
    overrideMode,
    overrideExp,
    overrideLanguage,
    overrideClaimable,
  } = {}) => {
    if (!hasProfile) {
      requireProfile();
      return;
    }

    const activeTarget =
      overrideTarget !== undefined ? overrideTarget : target;
    const activeMode = overrideMode || mode;
    const activeExp = overrideExp || experienceLevel;
    const activeLang =
      overrideLanguage !== undefined ? overrideLanguage : language;
    const activeClaimable =
      overrideClaimable !== undefined ? overrideClaimable : claimableOnly;

    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setHasSearched(true);
    }
    setError("");

    try {
      const params = new URLSearchParams({
        mode: activeMode,
        experienceLevel: activeExp,
        language: activeLang,
        label: "all",
        target: activeTarget.trim(),
        unassignedOnly: String(activeClaimable),
        noLinkedPr: String(activeClaimable),
        skills: JSON.stringify(matchPayload),
        page: String(targetPage),
        perPage: "15",
      });

      const response = await fetch(
        `${API_BASE_URL}/api/github/issues?${params.toString()}`
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to load matching open-source issues."
        );
      }

      const incoming = result.data?.issues || [];

      if (append) {
        setIssues((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          const uniqueNew = incoming.filter((item) => !seen.has(item.id));
          return [...prev, ...uniqueNew];
        });
      } else {
        setIssues(incoming);
      }

      setPage(targetPage);
      setHasMore(Boolean(result.data?.hasMore));
    } catch (err) {
      console.error("Issue Discovery Error:", err);
      setError(
        err.message || "Something went wrong while searching for issues."
      );
      if (!append) {
        setIssues([]);
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const handleSearch = (e) => {
    if (e) e.preventDefault();
    if (!hasProfile) return requireProfile();
    fetchIssues({ targetPage: 1, append: false });
  };

  const handleToggleClaimable = () => {
    const nextValue = !claimableOnly;
    setClaimableOnly(nextValue);
    if (hasSearched && hasProfile) {
      fetchIssues({
        targetPage: 1,
        append: false,
        overrideClaimable: nextValue,
      });
    }
  };

  const handleSelectLanguage = (nextLang) => {
    setLanguage(nextLang);
    setIsAutoLanguage(false);
    setShowLangPicker(false);
    if (hasSearched && hasProfile) {
      fetchIssues({
        targetPage: 1,
        append: false,
        overrideLanguage: nextLang,
      });
    }
  };

  const handleCustomLanguageSubmit = (e) => {
    e.preventDefault();
    const normalized = normalizeLanguageInput(customLang);
    if (!normalized) return;
    setCustomLang("");
    handleSelectLanguage(normalized);
  };

  const handleQuickOrg = (orgName) => {
    if (!hasProfile) return requireProfile();
    setTarget(orgName);
    fetchIssues({ targetPage: 1, append: false, overrideTarget: orgName });
  };

  const visibleIssues = useMemo(() => {
    if (difficultyFilter === "all") return issues;
    return issues.filter(
      (issue) =>
        String(issue.difficulty?.level || "").toLowerCase() === difficultyFilter
    );
  }, [issues, difficultyFilter]);

  return (
    <section className="issues-section" id="issues">
      <div className="section-container">
        <div className="section-top">
          <div>
            <span className="eyebrow">
              <SparklesIcon size={13} />
              OPEN-SOURCE DISCOVERY ENGINE
            </span>
            <h2 className="section-title">
              Issues calibrated to your level.
            </h2>
            <p className="section-desc">
              Built for every developer — from first-time contributors to
              senior engineers shipping complex fixes in 1,000+ star projects
              and GSoC organizations.
            </p>
          </div>
        </div>

        {/* EXPERIENCE TRACK SELECTOR (BEGINNER -> ADVANCED) */}
        <div className="track-selector-bar">
          <div className="track-selector-header">
            <span className="card-kicker">DEVELOPER TRACK</span>
            {autoDetectedLevel && (
              <span className="auto-track-badge">
                Auto-calibrated from your profile:{" "}
                {formatLabel(autoDetectedLevel)}
              </span>
            )}
          </div>
          <div className="track-grid">
            {EXPERIENCE_TRACKS.map((track) => (
              <button
                key={track.id}
                type="button"
                className={`track-btn ${
                  experienceLevel === track.id ? "active" : ""
                }`}
                onClick={() => handleSelectTrack(track)}
              >
                <strong>{track.label}</strong>
                <span>{track.desc}</span>
              </button>
            ))}
          </div>
        </div>

        {/* DISCOVERY SCOPE TABS */}
        <div className="mode-tabs-bar">
          {DISCOVERY_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`mode-tab-btn ${
                mode === m.id && !target.trim() ? "active" : ""
              }`}
              onClick={() => {
                setMode(m.id);
                setTarget("");
              }}
            >
              <strong>{m.label}</strong>
              <span>{m.hint}</span>
            </button>
          ))}
        </div>

        {/* STREAMLINED FILTER TOOLBAR */}
        <form className="filter-toolbar" onSubmit={handleSearch}>
          <div className="filter-controls">
            <div className="filter-group target-input-group">
              <label htmlFor="target-input">Org/Repo</label>
              <input
                id="target-input"
                type="text"
                className="filter-text-input"
                placeholder="Optional: e.g. vercel or facebook/react"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>

            <button
              type="button"
              className={`claimable-toggle ${claimableOnly ? "active" : ""}`}
              onClick={handleToggleClaimable}
              disabled={loading}
              aria-pressed={claimableOnly}
              title={
                claimableOnly
                  ? "Showing only unassigned issues with no linked PR — click to include assigned issues"
                  : "Showing all open issues including assigned ones — click to restrict to unassigned & no PR"
              }
            >
              <ShieldCheckIcon size={14} />
              Unassigned & No PR
            </button>

            <button
              type="button"
              className={`claimable-toggle ${showLangPicker ? "active" : ""}`}
              onClick={() => setShowLangPicker((open) => !open)}
              disabled={loading}
              aria-expanded={showLangPicker}
              title="Override auto-detected stack language"
            >
              <FileCodeIcon size={14} />
              Stack: {activeLangLabel}
              {isAutoLanguage && hasProfile ? " (Auto)" : ""}
            </button>
          </div>

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? (
              <>
                <span className="inline-spinner" />
                Scanning...
              </>
            ) : !hasProfile ? (
              <>
                <SparklesIcon size={15} />
                Analyze Profile First
              </>
            ) : (
              <>
                <SearchIcon size={15} />
                {hasSearched ? "Search Issues" : "Find Matching Issues"}
              </>
            )}
          </button>
        </form>

        {/* COLLAPSIBLE STACK OVERRIDE DRAWER */}
        {showLangPicker && (
          <div
            className="active-skills-strip"
            style={{
              marginTop: 10,
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <span>Override stack:</span>
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`sample-chip ${
                    language === opt.value ? "active-chip" : ""
                  }`}
                  onClick={() => handleSelectLanguage(opt.value)}
                  disabled={loading}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleCustomLanguageSubmit}
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <input
                type="text"
                className="filter-text-input"
                style={{
                  width: 205,
                  height: 32,
                  padding: "0 10px",
                  fontSize: 13,
                }}
                placeholder="Custom (e.g. kotlin, dart, c#)"
                value={customLang}
                onChange={(e) => setCustomLang(e.target.value)}
                disabled={loading}
              />
              <button
                type="submit"
                className="sample-chip active-chip"
                disabled={loading || !customLang.trim()}
              >
                Apply
              </button>
            </form>
          </div>
        )}

        {/* QUICK TARGET ORGS & DIFFICULTY FILTER */}
        <div className="subfilter-row">
          <div className="quick-orgs-strip">
            <span>Quick target org:</span>
            {QUICK_ORGS.map((org) => (
              <button
                key={org}
                type="button"
                className={`sample-chip ${
                  target.toLowerCase() === org.toLowerCase() ? "active-chip" : ""
                }`}
                onClick={() => handleQuickOrg(org)}
                disabled={loading}
              >
                {org}
              </button>
            ))}
            {target && (
              <button
                type="button"
                className="clear-target-btn"
                onClick={() => setTarget("")}
              >
                Clear org
              </button>
            )}
          </div>

          <div
            className="filter-pills"
            role="group"
            aria-label="Difficulty filter"
          >
            {["all", "easy", "medium", "hard"].map((level) => (
              <button
                key={level}
                type="button"
                className={`filter-pill ${
                  difficultyFilter === level ? "active" : ""
                }`}
                onClick={() => setDifficultyFilter(level)}
              >
                {formatLabel(level)}
              </button>
            ))}
          </div>
        </div>

        {/* ACTIVE MATCHING SKILLS STRIP */}
        {matchPayload.length > 0 && (
          <div className="active-skills-strip">
            <span>Matching against:</span>
            {matchPayload.slice(0, 10).map((item, idx) => {
              const name = typeof item === "string" ? item : item.skill;
              const level = typeof item === "string" ? null : item.proficiency;
              return (
                <span className="active-skill-pill" key={`${name}-${idx}`}>
                  {formatLabel(name)}
                  {level && <small>{level}</small>}
                </span>
              );
            })}
          </div>
        )}

        {/* LOADING SKELETONS */}
        {loading && (
          <div>
            {[1, 2, 3].map((n) => (
              <div className="skeleton-card" key={n}>
                <div className="skeleton-line lg" />
                <div className="skeleton-line md" />
                <div className="skeleton-line sm" />
              </div>
            ))}
          </div>
        )}

        {/* ERROR */}
        {error && !loading && (
          <div
            className="error-banner"
            style={{ maxWidth: "100%", justifyContent: "space-between" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <AlertTriangleIcon size={16} />
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={hasProfile ? handleSearch : scrollToProfileAnalyzer}
            >
              {hasProfile ? "Retry" : "Analyze Profile"}
            </button>
          </div>
        )}

        {/* RESULTS */}
        {!loading && !error && visibleIssues.length > 0 && (
          <div>
            <div className="results-meta-bar">
              <span>
                Showing <strong>{visibleIssues.length}</strong> ranked{" "}
                <strong>{formatLabel(experienceLevel)}</strong> opportunit
                {visibleIssues.length === 1 ? "y" : "ies"}
                {target.trim()
                  ? ` in ${target.trim()}`
                  : mode === "gsoc"
                  ? ` across GSoC ${activeLangLabel} orgs`
                  : mode === "popular"
                  ? ` across 1k+ star ${activeLangLabel} repos`
                  : ` in ${activeLangLabel}`}
                {claimableOnly ? " (unassigned only)" : " (incl. assigned)"}
              </span>
              <span>Sorted by Level-Calibrated Contribly Score</span>
            </div>

            <div className="issues-list">
              {visibleIssues.map((issue) => (
                <IssueCard issue={issue} key={issue.id} />
              ))}
            </div>

            {hasMore && (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="btn-secondary load-more-btn"
                  disabled={loadingMore}
                  onClick={() =>
                    fetchIssues({ targetPage: page + 1, append: true })
                  }
                >
                  {loadingMore ? (
                    <>
                      <span className="inline-spinner" />
                      Loading next batch...
                    </>
                  ) : (
                    "Load More Issues (Next Repos / Page)"
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* EMPTY AFTER SEARCH */}
        {!loading && !error && hasSearched && visibleIssues.length === 0 && (
          <div className="empty-panel">
            <div className="empty-panel-icon">
              <SearchIcon size={20} />
            </div>
            <h3>No issues match these filters</h3>
            <p>
              Try turning off the Unassigned filter, overriding your stack
              language, or selecting another track above.
            </p>
            {claimableOnly && (
              <button
                type="button"
                className="btn-secondary"
                style={{ marginTop: 14 }}
                onClick={handleToggleClaimable}
              >
                Include Assigned Issues & Retry
              </button>
            )}
          </div>
        )}

        {/* INITIAL STATE */}
        {!loading && !error && !hasSearched && (
          <div className="empty-panel">
            <div className="empty-panel-icon">
              <SparklesIcon size={20} />
            </div>
            {!hasProfile ? (
              <>
                <h3>Analyze your GitHub profile to unlock matching</h3>
                <p>
                  Enter your GitHub username above so Contribly can audit your
                  actual stack, calibrate your level, and rank real issues by
                  Skill Fit instead of generic keyword search.
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ marginTop: 14 }}
                  onClick={scrollToProfileAnalyzer}
                >
                  Go to Profile Analyzer
                </button>
              </>
            ) : (
              <>
                <h3>Pick your track & discover real issues</h3>
                <p>
                  Choose <strong>Beginner</strong>,{" "}
                  <strong>Intermediate</strong>, or <strong>Advanced</strong>{" "}
                  above — Contribly adapts both the search query and ranking
                  weights to match your engineering level.
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* =========================================================
   ANIMATED CIRCULAR SCORE RING
========================================================= */

function ContributionScoreRing({ score }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safeScore / 100) * circumference;
  const strokeColor = getScoreColor(safeScore);

  return (
    <div className="score-ring-wrap">
      <div className="score-ring-container">
        <svg className="score-ring-svg" width="74" height="74">
          <circle className="score-ring-bg" cx="37" cy="37" r={radius} />
          <circle
            className="score-ring-fg"
            cx="37"
            cy="37"
            r={radius}
            stroke={strokeColor}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="score-ring-value" style={{ color: strokeColor }}>
          {safeScore}
        </span>
      </div>
      <span className="score-ring-label">Fit Score</span>
    </div>
  );
}

/* =========================================================
   ISSUE CARD
========================================================= */

function IssueCard({ issue }) {
  const [activeTab, setActiveTab] = useState(null);
  const [understanding, setUnderstanding] = useState(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const isDrawerOpen = Boolean(activeTab);

  const repositoryName = issue.repository?.name || "Unknown repository";
  const repositoryUrl = issue.repository?.url || "";
  const repoStars = issue.repositoryHealth?.repository?.stars;
  const labels = Array.isArray(issue.labels) ? issue.labels : [];

  const qualityScore = Number(issue.quality?.score) || 0;
  const repoHealthScore = Number(issue.repositoryHealth?.score) || 0;
  const skillMatchScore = Number(issue.skillMatch?.score) || 0;
  const difficultyScore = Number(issue.difficulty?.score) || 0;
  const levelFitScore =
    issue.difficultyFitScore !== undefined
      ? Number(issue.difficultyFitScore)
      : 100 - difficultyScore;
  const contributionScore = Number(issue.contributionScore) || 0;

  const difficultyLevel = String(
    issue.difficulty?.level || "medium"
  ).toLowerCase();

  const matchedSkills = issue.skillMatch?.matchedSkills || [];
  const missingSkills = issue.skillMatch?.missingSkills || [];
  const explanation = issue.scoreExplanation;

  useEffect(() => {
    if (!isDrawerOpen || understanding) return;

    const controller = new AbortController();

    const loadUnderstanding = async () => {
      setIntelLoading(true);
      setIntelError("");

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/github/issues/understand`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              title: issue.title,
              description: issue.description || "",
              labels: issue.labels || [],
              repository: issue.repository || {},
              url: issue.url || "",
            }),
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Failed to analyze repository context."
          );
        }

        setUnderstanding(result.data);
      } catch (err) {
        if (err.name === "AbortError") return;
        console.error("Issue Understanding Error:", err);
        setIntelError(
          err.message || "Could not load repository context for this issue."
        );
      } finally {
        if (!controller.signal.aborted) {
          setIntelLoading(false);
        }
      }
    };

    loadUnderstanding();

    return () => {
      controller.abort();
      setIntelLoading(false);
    };
  }, [isDrawerOpen, understanding, retryCount, issue]);

  const toggleTab = (tabName) => {
    setActiveTab((current) => (current === tabName ? null : tabName));
  };

  return (
    <article className="issue-card">
      <div className="issue-card-header">
        <div className="issue-card-left">
          <div className="issue-repo-row">
            {repositoryUrl ? (
              <a
                href={repositoryUrl}
                target="_blank"
                rel="noreferrer"
                className="repo-pill-link"
              >
                <GitBranchIcon size={13} />
                {repositoryName}
              </a>
            ) : (
              <span className="repo-pill-link">
                <GitBranchIcon size={13} />
                {repositoryName}
              </span>
            )}

            {issue.isGsocOrg && (
              <span className="gsoc-org-badge">GSoC Org</span>
            )}

            {issue.isUnassigned === true && (
              <span className="open-claim-badge">Unassigned</span>
            )}

            {issue.isUnassigned === false && (
              <span
                className="warning-chip"
                title="This issue already has an assignee on GitHub"
              >
                <AlertTriangleIcon size={11} />
                Assigned
              </span>
            )}

            {repoStars !== undefined && (
              <span className="repo-stars-pill">
                <StarIcon size={11} />
                {formatCount(repoStars)}
              </span>
            )}

            {issue.repositoryHealth?.repository?.license && (
              <span className="repo-stars-pill">
                {issue.repositoryHealth.repository.license}
              </span>
            )}
          </div>

          <a
            className="issue-card-title"
            href={issue.url}
            target="_blank"
            rel="noreferrer"
          >
            {issue.title}
          </a>

          {issue.description && (
            <p className="issue-card-excerpt">
              {issue.description.replace(/\s+/g, " ").trim().length > 240
                ? `${issue.description
                    .replace(/\s+/g, " ")
                    .trim()
                    .slice(0, 240)}...`
                : issue.description.replace(/\s+/g, " ").trim()}
            </p>
          )}
        </div>

        <ContributionScoreRing score={contributionScore} />
      </div>

      {/* MATCHED / MISSING SKILLS & GITHUB LABELS */}
      {(matchedSkills.length > 0 ||
        missingSkills.length > 0 ||
        labels.length > 0) && (
        <div className="issue-tags-row">
          {matchedSkills.map((skill) => (
            <span className="match-chip matched" key={`match-${skill}`}>
              <CheckIcon size={11} />
              {formatLabel(skill)}
            </span>
          ))}
          {missingSkills.slice(0, 3).map((skill) => (
            <span className="match-chip missing" key={`miss-${skill}`}>
              Learn: {formatLabel(skill)}
            </span>
          ))}
          {labels.slice(0, 4).map((lbl) => (
            <span className="gh-label-chip" key={`lbl-${lbl}`}>
              {lbl}
            </span>
          ))}
        </div>
      )}

      {/* 4-FACTOR SCORE BREAKDOWN */}
      <div className="score-metrics-grid">
        <MiniMetric label="Skill Match" score={skillMatchScore} />
        <MiniMetric label="Issue Quality" score={qualityScore} />
        <MiniMetric label="Repo Health" score={repoHealthScore} />
        <MiniMetric label="Level Fit" score={levelFitScore} />
      </div>

      {/* WHY THIS ISSUE */}
      {explanation && (
        <div className="why-box">
          <div className="why-header">
            <SparklesIcon size={14} />
            <span>
              {typeof explanation === "string"
                ? explanation
                : explanation.summary || "Recommended contribution match"}
            </span>
          </div>

          {Array.isArray(explanation.reasons) &&
            explanation.reasons.length > 0 && (
              <ul className="why-reasons">
                {explanation.reasons.slice(0, 4).map((reason, idx) => (
                  <li key={idx}>
                    <CheckIcon size={12} />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            )}

          {Array.isArray(explanation.warnings) &&
            explanation.warnings.length > 0 && (
              <div className="why-warnings">
                {explanation.warnings.slice(0, 3).map((warning, idx) => (
                  <span className="warning-chip" key={idx}>
                    <AlertTriangleIcon size={11} />
                    {warning}
                  </span>
                ))}
              </div>
            )}
        </div>
      )}

      {/* FOOTER ACTIONS */}
      <div className="issue-card-footer">
        <div className="issue-meta-strip">
          <span className={`diff-badge diff-${difficultyLevel}`}>
            {difficultyLevel}
          </span>
          <span>
            <MessageSquareIcon size={13} />
            {issue.comments || 0} comments
          </span>
          {issue.difficulty?.estimatedTime && (
            <span>
              <ClockIcon size={13} />
              ~{Math.round(issue.difficulty.estimatedTime.averageMinutes)} min
            </span>
          )}
        </div>

        <div className="issue-btn-group">
          <button
            type="button"
            className={`action-btn ${activeTab === "intel" ? "active" : ""}`}
            onClick={() => toggleTab("intel")}
          >
            <FileCodeIcon size={14} />
            Codebase Context
          </button>

          <button
            type="button"
            className={`action-btn ${
              activeTab === "workspace" ? "active" : ""
            }`}
            onClick={() => toggleTab("workspace")}
          >
            <TerminalIcon size={14} />
            Contribution Workspace
          </button>

          <a
            href={issue.url}
            target="_blank"
            rel="noreferrer"
            className="action-btn-primary"
          >
            GitHub
            <ArrowUpRightIcon size={14} />
          </a>
        </div>
      </div>

      {/* UNIFIED DRAWER */}
      {activeTab && (
        <div className="issue-drawer">
          <div className="drawer-tabs">
            <div className="drawer-tab-group">
              <button
                type="button"
                className={`drawer-tab ${
                  activeTab === "intel" ? "active" : ""
                }`}
                onClick={() => setActiveTab("intel")}
              >
                <FileCodeIcon size={14} />
                Issue Intelligence
              </button>
              <button
                type="button"
                className={`drawer-tab ${
                  activeTab === "workspace" ? "active" : ""
                }`}
                onClick={() => setActiveTab("workspace")}
              >
                <TerminalIcon size={14} />
                Setup Workspace
              </button>
            </div>

            <button
              type="button"
              className="drawer-close-btn"
              onClick={() => setActiveTab(null)}
            >
              Close
            </button>
          </div>

          <div className="drawer-body">
            {activeTab === "intel" ? (
              <IssueIntelligencePanel
                understanding={understanding}
                loading={intelLoading}
                error={intelError}
                onRetry={() => setRetryCount((c) => c + 1)}
              />
            ) : (
              <ContributionWorkspacePanel
                issue={issue}
                setupPlan={understanding?.setupPlan}
                loading={intelLoading}
              />
            )}
          </div>
        </div>
      )}
    </article>
  );
}

/* =========================================================
   ISSUE INTELLIGENCE TAB
========================================================= */

function IssueIntelligencePanel({ understanding, loading, error, onRetry }) {
  if (loading) {
    return (
      <div className="skeleton-card" style={{ marginBottom: 0 }}>
        <div className="skeleton-line lg" />
        <div className="skeleton-line md" />
        <div className="skeleton-line sm" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="error-banner"
        style={{
          marginTop: 0,
          maxWidth: "100%",
          justifyContent: "space-between",
        }}
      >
        <span>{error}</span>
        <button type="button" className="btn-secondary" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }

  if (!understanding) return null;

  const relevantFiles = understanding.relevantFileDetails || [];
  const repoCtx = understanding.repositoryContext;

  return (
    <div>
      <div className="intel-top-badges">
        <span className="type-pill">
          {formatLabel(understanding.problemType || "general")}
        </span>
        {(understanding.technologies || []).slice(0, 6).map((tech) => (
          <span className="gh-label-chip" key={tech}>
            {tech}
          </span>
        ))}
      </div>

      <div className="intel-grid">
        <div>
          <div className="intel-block">
            <span className="card-kicker">PROBLEM BRIEF</span>
            <h4>What needs to be solved</h4>
            <p>{understanding.summary}</p>
          </div>

          <div className="intel-block">
            <span className="card-kicker">EXECUTION PLAN</span>
            <h4>What needs to change</h4>
            <ul className="intel-list">
              {(understanding.whatNeedsToChange || []).map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="intel-block">
            <span className="card-kicker">START HERE</span>
            <h4>First steps</h4>
            <div className="step-list">
              {(understanding.firstSteps || []).map((step, idx) => (
                <div className="step-row" key={idx}>
                  <span className="step-num">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <p>{step}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="intel-block">
            <span className="card-kicker">CODEBASE MAP</span>
            <h4>Likely files to inspect ({relevantFiles.length})</h4>

            {relevantFiles.length > 0 ? (
              <div className="file-card-list">
                {relevantFiles.slice(0, 8).map((file, idx) => (
                  <div className="file-card" key={file.path || idx}>
                    <div className="file-card-top">
                      <code className="file-path">{file.path}</code>
                      <span
                        className={`strength-badge strength-${
                          file.strength || "possible"
                        }`}
                      >
                        {file.strength || "possible"}
                      </span>
                    </div>
                    <div className="file-meta-row">
                      <span>{file.category || "Implementation"}</span>
                      {Array.isArray(file.matchedKeywords) &&
                        file.matchedKeywords.length > 0 && (
                          <span>
                            Keywords:{" "}
                            {file.matchedKeywords.slice(0, 3).join(", ")}
                          </span>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p>
                No direct filename keyword matches found in the repository tree
                — check the repository README and search for key terms.
              </p>
            )}
          </div>

          {repoCtx?.available && (
            <div className="intel-block">
              <span className="card-kicker">REPOSITORY SNAPSHOT</span>
              <h4>Codebase metadata</h4>
              <div className="repo-stats-mini">
                <div className="repo-stat-mini-box">
                  <span>Files</span>
                  <strong>{formatCount(repoCtx.fileCount)}</strong>
                </div>
                <div className="repo-stat-mini-box">
                  <span>Stars</span>
                  <strong>{formatCount(repoCtx.stars)}</strong>
                </div>
                <div className="repo-stat-mini-box">
                  <span>Branch</span>
                  <strong>{repoCtx.defaultBranch || "main"}</strong>
                </div>
              </div>
              {understanding.contextExplanation && (
                <p>{understanding.contextExplanation}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   DYNAMIC CONTRIBUTION WORKSPACE TAB
========================================================= */

function ContributionWorkspacePanel({ issue, setupPlan, loading }) {
  const storageKey = `contribly_ws_${issue.id}`;

  const [completedSteps, setCompletedSteps] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(completedSteps));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, completedSteps]);

  const repoWebUrl = (issue.repository?.url || "").replace(
    "https://api.github.com/repos/",
    "https://github.com/"
  );

  const steps = useMemo(() => {
    if (Array.isArray(setupPlan?.steps) && setupPlan.steps.length > 0) {
      return setupPlan.steps;
    }

    return [
      {
        id: "fork",
        title: "Fork the repository",
        description:
          "Create your own fork on GitHub so you can push a branch and open a Pull Request.",
        command: repoWebUrl ? `${repoWebUrl}/fork` : "",
      },
      {
        id: "clone",
        title: "Clone your fork locally",
        description: "Download your forked repository to your machine.",
        command: repoWebUrl ? `git clone ${repoWebUrl}.git` : "",
      },
      {
        id: "branch",
        title: "Create a feature branch",
        description: "Keep your fix isolated from the default branch.",
        command: "git checkout -b contribly/fix-issue",
      },
      {
        id: "install",
        title: "Install dependencies",
        description: "Install required packages before making changes.",
        command: "npm install",
      },
      {
        id: "run",
        title: "Run locally & verify",
        description: "Make sure the project boots cleanly before editing code.",
        command: "npm run dev",
      },
      {
        id: "pr",
        title: "Implement fix & open PR",
        description:
          "Make the smallest clean change, run tests, and link this issue in your Pull Request.",
        command: "",
      },
    ];
  }, [setupPlan, repoWebUrl]);

  const toggleStep = (stepId) => {
    setCompletedSteps((current) =>
      current.includes(stepId)
        ? current.filter((id) => id !== stepId)
        : [...current, stepId]
    );
  };

  const handleCopy = async (stepId, command) => {
    if (!command) return;
    try {
      await navigator.clipboard.writeText(command);
      setCopiedId(stepId);
      setTimeout(() => {
        setCopiedId((curr) => (curr === stepId ? null : curr));
      }, 1800);
    } catch (err) {
      console.error("Clipboard copy failed:", err);
    }
  };

  const validDoneCount = steps.filter((s) =>
    completedSteps.includes(s.id)
  ).length;
  const progress =
    steps.length > 0 ? Math.round((validDoneCount / steps.length) * 100) : 0;

  return (
    <div>
      <div className="workspace-top">
        <div>
          <span className="card-kicker">
            INTERACTIVE CHECKLIST
            {setupPlan?.packageManager
              ? ` · DETECTED ${setupPlan.packageManager.toUpperCase()}`
              : ""}
          </span>
          <h4>
            Contribute to {issue.repository?.name || "this repository"}
          </h4>
          <p>
            {loading
              ? "Detecting package manager, environment templates, and test scripts..."
              : "Progress is automatically saved in your browser so you can pick up anytime."}
          </p>
        </div>

        <div className="workspace-progress-box">
          <div className="workspace-progress-head">
            <strong>{progress}%</strong>
            <span>
              {validDoneCount}/{steps.length} done
            </span>
          </div>
          <div className="workspace-bar">
            <div
              className="workspace-bar-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      <div className="workspace-steps-list">
        {steps.map((step, idx) => {
          const isDone = completedSteps.includes(step.id);
          const isCopied = copiedId === step.id;
          const isLinkCommand =
            typeof step.command === "string" &&
            (step.command.startsWith("http") ||
              step.command.startsWith("Open issue:"));

          return (
            <div className={`ws-step ${isDone ? "done" : ""}`} key={step.id}>
              <button
                type="button"
                className="ws-check-btn"
                onClick={() => toggleStep(step.id)}
                aria-label={`Toggle step ${step.title}`}
              >
                {isDone ? (
                  <CheckIcon size={14} />
                ) : (
                  String(idx + 1).padStart(2, "0")
                )}
              </button>

              <div className="ws-step-body">
                <div className="ws-step-title-row">
                  <h5>{step.title}</h5>
                </div>
                <p>{step.description}</p>

                {step.command && !isLinkCommand && (
                  <div className="terminal-cmd">
                    <span className="terminal-prompt">$</span>
                    <code className="terminal-code">{step.command}</code>
                    <button
                      type="button"
                      className={`copy-btn ${isCopied ? "copied" : ""}`}
                      onClick={() => handleCopy(step.id, step.command)}
                    >
                      {isCopied ? (
                        <>
                          <CheckIcon size={12} />
                          Copied
                        </>
                      ) : (
                        <>
                          <CopyIcon size={12} />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="ws-footer-banner">
        <div>
          <strong>
            {progress === 100
              ? "Setup complete — you are ready to ship your PR."
              : "Complete the local baseline before writing code."}
          </strong>
          <p>
            Switch to the Issue Intelligence tab anytime to review relevant
            source files.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          {repoWebUrl && (
            <a
              href={repoWebUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
            >
              Open Repo
              <ArrowUpRightIcon size={14} />
            </a>
          )}
          {issue.url && (
            <a
              href={issue.url}
              target="_blank"
              rel="noreferrer"
              className="action-btn-primary"
              style={{ height: 40 }}
            >
              Open Issue
              <ArrowUpRightIcon size={14} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   MINI SCORE METRIC
========================================================= */

function MiniMetric({ label, score }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const fillColor = getScoreColor(safeScore);

  return (
    <div>
      <div className="mini-metric-top">
        <span>{label}</span>
        <strong>{safeScore}</strong>
      </div>
      <div className="mini-bar">
        <div
          className="mini-bar-fill"
          style={{ width: `${safeScore}%`, backgroundColor: fillColor }}
        />
      </div>
    </div>
  );
}

export default Issues;