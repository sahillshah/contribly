import { useState } from "react";
import "./App.css";
import Issues from "./Issues";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  FolderCodeIcon,
  GitBranchIcon,
  GitCommitIcon,
  GitPullRequestIcon,
  LayersIcon,
  MapPinIcon,
  MessageSquareIcon,
  RefreshIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StarIcon,
} from "./Icons";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000";

const SAMPLE_USERS = ["sahillshah", "gaearon", "sindresorhus", "tj"];

const LANGUAGE_COLORS = [
  "#38bdf8",
  "#10b981",
  "#f59e0b",
  "#a78bfa",
  "#f43f5e",
  "#2dd4bf",
  "#fb923c",
];

const formatLabel = (value) => {
  if (!value) return "";
  return String(value)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const normalizeLevel = (level) => {
  const val = String(level || "").toLowerCase();
  if (val === "advanced" || val === "intermediate" || val === "beginner") {
    return val;
  }
  return "unknown";
};

function App() {
  const [username, setUsername] = useState("");
  const [developer, setDeveloper] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const analyzeProfile = async (overrideUsername) => {
    const targetUsername = (
      typeof overrideUsername === "string" ? overrideUsername : username
    )
      .trim()
      .replace(/^@/, "");

    if (!targetUsername) {
      setError("Please enter a GitHub username.");
      return;
    }

    if (typeof overrideUsername === "string") {
      setUsername(targetUsername);
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/developers/github/${encodeURIComponent(
          targetUsername
        )}`
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to analyze GitHub profile."
        );
      }

      setDeveloper(result.data);
    } catch (err) {
      console.error("Profile Analysis Error:", err);
      setError(
        err.message || "Something went wrong while analyzing this profile."
      );
      setDeveloper(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    analyzeProfile();
  };

  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const analysis = developer?.analysis || {};
  const devDoc = developer?.developer || {};
  const analysisProfile = analysis.profile || {};

  const displayName =
    analysisProfile.name ||
    devDoc.username ||
    analysisProfile.username ||
    username;

  const displayHandle =
    analysisProfile.username ||
    devDoc.githubUsername ||
    username;

  const avatarUrl = devDoc.avatarUrl || analysisProfile.avatar || "";
  const githubUrl = devDoc.githubUrl || analysisProfile.profileUrl || "";
  const bio = devDoc.bio || analysisProfile.bio || "";
  const location = devDoc.location || analysisProfile.location || "";
  const publicRepos =
    devDoc.publicRepositories ?? analysisProfile.publicRepositories ?? 0;
  const followers = devDoc.followers ?? analysisProfile.followers ?? 0;
  const totalStars = analysis.repositories?.totalStars ?? 0;
  const forksExcluded = analysis.repositories?.forksExcluded ?? 0;

  const skills = Array.isArray(analysis.skills) ? analysis.skills : [];
  const technologies = Array.isArray(analysis.technologies)
    ? analysis.technologies
    : [];
  const repositories = Array.isArray(analysis.repositoryAnalysis)
    ? analysis.repositoryAnalysis
    : [];
  const languages = Array.isArray(analysis.languageAnalysis)
    ? analysis.languageAnalysis
    : [];
  const skillProficiency = Array.isArray(analysis.skillProficiency)
    ? analysis.skillProficiency
    : [];
  const skillConfidence = Array.isArray(analysis.skillConfidence)
    ? analysis.skillConfidence
    : [];

  const depthSummary =
    analysis.contributionDepth?.summary || analysis.contributionDepth || {};

  const primaryLanguage =
    languages[0]?.language || languages[0]?.skill || "javascript";

  // Build unified skill list prioritizing proficiency rows, falling back to confidence
  const skillMatrix =
    skillProficiency.length > 0
      ? skillProficiency
      : skillConfidence.map((item) => ({
          skill: item.skill,
          level: item.level || "beginner",
          score: item.confidence || 0,
          confidence: item.confidence || 0,
          repositoryCount: item.repositoryCount || 0,
          contributionCount: 0,
        }));

  return (
    <div className="app">
      {/* ================= NAVBAR ================= */}
      <nav className="navbar">
        <div className="nav-container">
          <a href="#top" className="brand">
            <span className="brand-mark">C</span>
            <span>Contribly</span>
          </a>

          <div className="nav-links">
            {developer && (
              <>
                <a href="#profile">Overview</a>
                <a href="#skills">Skills</a>
                <a href="#repositories">Repos</a>
              </>
            )}
            <a href="#issues">Issue Discovery</a>
            <a
              href="https://github.com/sahillshah/contribly"
              target="_blank"
              rel="noreferrer"
            >
              GitHub <ArrowUpRightIcon size={14} />
            </a>
            {developer && (
              <div className="nav-user-pill">
                {avatarUrl && (
                  <img
                    src={avatarUrl}
                    alt={displayHandle}
                    className="nav-avatar"
                  />
                )}
                <span>@{displayHandle}</span>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* ================= HERO ================= */}
      <main id="top">
        <section className="hero">
          <div className="hero-content">
            <div className="hero-badge">
              <span className="pulse-dot" />
              Proof-of-Work Open-Source Contribution Engine
            </div>

            <h1 className="hero-title">
              Ship meaningful{" "}
              <span className="hero-gradient-text">open-source</span>{" "}
              code faster.
            </h1>

            <p className="hero-subtitle">
              Contribly audits your real GitHub commits and dependencies,
              ranks high-signal open-source issues against your verified
              proficiency, and maps exact repository files to edit.
            </p>

            <form className="search-shell" onSubmit={handleSubmit}>
              <div className="search-input-wrap">
                <span className="search-prefix">github.com/</span>
                <input
                  type="text"
                  placeholder="enter-username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  disabled={loading}
                  aria-label="GitHub username"
                />
              </div>

              <button
                type="submit"
                className="search-btn"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <span className="inline-spinner" />
                    Scanning...
                  </>
                ) : (
                  <>
                    Analyze Profile
                    <ArrowRightIcon size={16} />
                  </>
                )}
              </button>
            </form>

            <div className="sample-bar">
              <span>Quick try:</span>
              {SAMPLE_USERS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  className="sample-chip"
                  disabled={loading}
                  onClick={() => analyzeProfile(sample)}
                >
                  @{sample}
                </button>
              ))}
            </div>

            {error && (
              <div className="error-banner" role="alert">
                <AlertTriangleIcon size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="hero-pillars">
              <div className="pillar-item">
                <div className="pillar-icon">
                  <ShieldCheckIcon size={17} />
                </div>
                <div>
                  <strong>Verified Skill Graph</strong>
                  <span>
                    Extracts real stack proficiency from commits &
                    package.json, filtering out forks.
                  </span>
                </div>
              </div>

              <div className="pillar-item">
                <div className="pillar-icon">
                  <SparklesIcon size={17} />
                </div>
                <div>
                  <strong>Zero-Noise Ranking</strong>
                  <span>
                    Filters bot spam and scores issues on quality, repo
                    health, difficulty, and fit.
                  </span>
                </div>
              </div>

              <div className="pillar-item">
                <div className="pillar-icon">
                  <LayersIcon size={17} />
                </div>
                <div>
                  <strong>Codebase Context</strong>
                  <span>
                    Pinpoints matching source files and auto-builds setup
                    commands for your PR.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================= LOADING SKELETON ================= */}
        {loading && (
          <section className="skeleton-wrap">
            <div className="section-container">
              <div className="skeleton-card">
                <div className="skeleton-line lg" />
                <div className="skeleton-line md" />
                <div className="skeleton-line sm" />
              </div>
              <div className="skeleton-grid">
                <div className="skeleton-card">
                  <div className="skeleton-line lg" />
                  <div className="skeleton-line md" />
                  <div className="skeleton-line md" />
                  <div className="skeleton-line sm" />
                </div>
                <div className="skeleton-card">
                  <div className="skeleton-line lg" />
                  <div className="skeleton-line md" />
                  <div className="skeleton-line md" />
                  <div className="skeleton-line sm" />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================= PROFILE BENTO DASHBOARD ================= */}
        {developer && !loading && (
          <section className="dashboard-section" id="profile">
            <div className="section-container">
              <div className="section-top">
                <div>
                  <span className="eyebrow">
                    <ShieldCheckIcon size={13} />
                    DEVELOPER INTELLIGENCE
                  </span>
                  <h2 className="section-title">Proof-of-Work Profile</h2>
                  <p className="section-desc">
                    Computed from original repositories, dependency graphs,
                    and recent commit diffs.
                  </p>
                </div>

                <div className="header-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => analyzeProfile(displayHandle)}
                  >
                    <RefreshIcon size={14} />
                    Refresh
                  </button>
                  {githubUrl && (
                    <a
                      href={githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary"
                    >
                      GitHub Profile
                      <ArrowUpRightIcon size={14} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => scrollToSection("issues")}
                  >
                    Explore Matched Issues
                    <ArrowRightIcon size={15} />
                  </button>
                </div>
              </div>

              {/* PROFILE BANNER */}
              <div className="profile-banner">
                <div className="profile-left">
                  <div className="avatar-ring">
                    {avatarUrl ? (
                      <img
                        className="profile-avatar"
                        src={avatarUrl}
                        alt={displayName}
                      />
                    ) : (
                      <div className="profile-avatar-fallback">
                        {(displayName || "D").charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="profile-meta-block">
                    <div className="profile-name-row">
                      <h3>{displayName}</h3>
                      <span className="verified-pill">
                        <ShieldCheckIcon size={12} />
                        {formatLabel(
                          depthSummary.contributionLevel || "active"
                        )}{" "}
                        Contributor
                      </span>
                    </div>

                    <span className="profile-handle">@{displayHandle}</span>

                    {bio && <p className="profile-bio">{bio}</p>}

                    <div className="profile-submeta">
                      {location && (
                        <span>
                          <MapPinIcon size={13} />
                          {location}
                        </span>
                      )}
                      {forksExcluded > 0 && (
                        <span>
                          <GitBranchIcon size={13} />
                          {forksExcluded} forked repo
                          {forksExcluded > 1 ? "s" : ""} filtered out
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="profile-kpi-strip">
                  <div className="kpi-tile">
                    <span className="kpi-value">{publicRepos}</span>
                    <span className="kpi-label">Public Repos</span>
                  </div>
                  <div className="kpi-tile">
                    <span className="kpi-value">{skills.length}</span>
                    <span className="kpi-label">Skills</span>
                  </div>
                  <div className="kpi-tile">
                    <span className="kpi-value">{totalStars}</span>
                    <span className="kpi-label">Total Stars</span>
                  </div>
                  <div className="kpi-tile">
                    <span className="kpi-value">{followers}</span>
                    <span className="kpi-label">Followers</span>
                  </div>
                </div>
              </div>

              {/* SKILL PROFICIENCY MATRIX + CONTRIBUTION DEPTH */}
              <div className="bento-grid-2" id="skills">
                <div className="bento-card">
                  <div className="card-header">
                    <div>
                      <span className="card-kicker">SKILL PROFICIENCY</span>
                      <h3 className="card-title">Verified Skill Matrix</h3>
                    </div>
                    <span className="pill-counter">{skillMatrix.length}</span>
                  </div>

                  {skillMatrix.length > 0 ? (
                    <div className="proficiency-list">
                      {skillMatrix.slice(0, 7).map((item, idx) => {
                        const level = normalizeLevel(
                          item.level || item.proficiency
                        );
                        const score = Math.min(
                          100,
                          Math.max(0, Number(item.score) || 0)
                        );
                        const reposCount = Number(item.repositoryCount) || 0;
                        const commitsCount =
                          Number(item.contributionCount) || 0;

                        return (
                          <div
                            className="proficiency-row"
                            key={`${item.skill}-${idx}`}
                          >
                            <div className="proficiency-header">
                              <div className="proficiency-name-group">
                                <span className="proficiency-skill-name">
                                  {formatLabel(item.skill)}
                                </span>
                                <span className={`level-badge level-${level}`}>
                                  {level}
                                </span>
                              </div>
                              <span className="proficiency-score-mono">
                                {score}/100
                              </span>
                            </div>

                            <div className="meter-track">
                              <div
                                className={`meter-fill level-${level}`}
                                style={{ width: `${score}%` }}
                              />
                            </div>

                            <div className="proficiency-meta-line">
                              <span>
                                {reposCount} repo{reposCount === 1 ? "" : "s"}
                              </span>
                              {commitsCount > 0 && (
                                <span>
                                  {commitsCount} file-level commit signal
                                  {commitsCount === 1 ? "" : "s"}
                                </span>
                              )}
                              {item.confidence !== undefined && (
                                <span>Confidence: {item.confidence}%</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="empty-panel">
                      <p>
                        No verified skill signals detected from public
                        repositories yet.
                      </p>
                    </div>
                  )}
                </div>

                {/* CONTRIBUTION DEPTH CARD */}
                <div className="bento-card">
                  <div className="card-header">
                    <div>
                      <span className="card-kicker">ACTIVITY SIGNALS</span>
                      <h3 className="card-title">Contribution Depth</h3>
                    </div>
                    <span className="pill-counter">
                      {formatLabel(depthSummary.contributionLevel || "early")}
                    </span>
                  </div>

                  <div className="depth-hero">
                    <div className="depth-score-box">
                      <strong>
                        {Number(depthSummary.contributionScore) || 0}
                      </strong>
                      <small>/ 100</small>
                      <span>Composite engineering activity score</span>
                    </div>
                  </div>

                  <div className="depth-stats-grid">
                    <div className="depth-stat-card">
                      <div className="depth-stat-top">
                        <span>Commits Analyzed</span>
                        <GitCommitIcon size={15} />
                      </div>
                      <strong>
                        {Number(depthSummary.commitsAnalyzed) || 0}
                      </strong>
                    </div>

                    <div className="depth-stat-card">
                      <div className="depth-stat-top">
                        <span>Pull Requests</span>
                        <GitPullRequestIcon size={15} />
                      </div>
                      <strong>
                        {Number(depthSummary.pullRequestsAnalyzed) || 0}
                      </strong>
                    </div>

                    <div className="depth-stat-card">
                      <div className="depth-stat-top">
                        <span>Issues Authored</span>
                        <MessageSquareIcon size={15} />
                      </div>
                      <strong>
                        {Number(depthSummary.issuesAnalyzed) || 0}
                      </strong>
                    </div>

                    <div className="depth-stat-card">
                      <div className="depth-stat-top">
                        <span>Active Repos</span>
                        <FolderCodeIcon size={15} />
                      </div>
                      <strong>
                        {Number(depthSummary.repositoriesWithContributions) ||
                          0}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* LANGUAGES & TECHNOLOGIES */}
              {(languages.length > 0 || technologies.length > 0) && (
                <div className="bento-grid-equal">
                  {languages.length > 0 && (
                    <div className="bento-card">
                      <div className="card-header">
                        <div>
                          <span className="card-kicker">CODE FOOTPRINT</span>
                          <h3 className="card-title">Language Distribution</h3>
                        </div>
                        <span className="pill-counter">{languages.length}</span>
                      </div>

                      <div className="lang-stacked-bar">
                        {languages.slice(0, 7).map((lang, idx) => {
                          const pct = Number(lang.percentage) || 0;
                          if (pct <= 0) return null;
                          return (
                            <div
                              key={lang.language || lang.skill || idx}
                              className="lang-segment"
                              style={{
                                width: `${pct}%`,
                                backgroundColor:
                                  LANGUAGE_COLORS[idx % LANGUAGE_COLORS.length],
                              }}
                              title={`${formatLabel(
                                lang.language || lang.skill
                              )}: ${pct}%`}
                            />
                          );
                        })}
                      </div>

                      <div className="lang-legend">
                        {languages.slice(0, 8).map((lang, idx) => (
                          <div
                            className="lang-legend-item"
                            key={lang.language || lang.skill || idx}
                          >
                            <div className="lang-legend-left">
                              <span
                                className="lang-dot"
                                style={{
                                  backgroundColor:
                                    LANGUAGE_COLORS[
                                      idx % LANGUAGE_COLORS.length
                                    ],
                                }}
                              />
                              <span>
                                {formatLabel(lang.language || lang.skill)}
                              </span>
                            </div>
                            <strong>{lang.percentage ?? 0}%</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="bento-card">
                    <div className="card-header">
                      <div>
                        <span className="card-kicker">DEPENDENCY GRAPH</span>
                        <h3 className="card-title">
                          Frameworks & Tools Detected
                        </h3>
                      </div>
                      <span className="pill-counter">
                        {technologies.length || skills.length}
                      </span>
                    </div>

                    {technologies.length > 0 || skills.length > 0 ? (
                      <div className="tag-cloud">
                        {(technologies.length > 0 ? technologies : skills).map(
                          (tech, idx) => {
                            const label =
                              typeof tech === "string"
                                ? tech
                                : tech.name || tech.technology || tech.skill;
                            return (
                              <span
                                className="tech-pill"
                                key={`${label}-${idx}`}
                              >
                                {formatLabel(label)}
                              </span>
                            );
                          }
                        )}
                      </div>
                    ) : (
                      <p className="section-desc">
                        No package dependencies detected yet.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* REPOSITORIES */}
              {repositories.length > 0 && (
                <div className="repositories-section" id="repositories">
                  <div className="section-top">
                    <div>
                      <span className="eyebrow">REPOSITORIES</span>
                      <h2 className="section-title">Inspected Codebases</h2>
                    </div>
                    <span className="pill-counter">
                      Showing {Math.min(repositories.length, 9)} of{" "}
                      {repositories.length}
                    </span>
                  </div>

                  <div className="repo-grid">
                    {repositories.slice(0, 9).map((repo, idx) => (
                      <div
                        className="repo-card"
                        key={repo.fullName || repo.name || idx}
                      >
                        <div>
                          <div className="repo-card-top">
                            <span className="repo-lang-badge">
                              <FolderCodeIcon size={12} />
                              {repo.language
                                ? formatLabel(repo.language)
                                : "Multi-stack"}
                            </span>
                            {repo.url && (
                              <a
                                href={repo.url}
                                target="_blank"
                                rel="noreferrer"
                                className="repo-link-icon"
                                aria-label={`Open ${repo.name} on GitHub`}
                              >
                                <ArrowUpRightIcon size={16} />
                              </a>
                            )}
                          </div>

                          <h4 className="repo-title" style={{ marginTop: 14 }}>
                            {repo.name || repo.fullName}
                          </h4>

                          {Array.isArray(repo.technologies) &&
                            repo.technologies.length > 0 && (
                              <div
                                className="repo-tech-row"
                                style={{ marginTop: 10 }}
                              >
                                {repo.technologies.slice(0, 4).map((tech) => (
                                  <span className="repo-tech-mini" key={tech}>
                                    {tech}
                                  </span>
                                ))}
                              </div>
                            )}
                        </div>

                        <div className="repo-stats-row">
                          <div className="repo-stats-left">
                            <span>
                              <StarIcon size={12} />
                              {repo.stars ?? 0}
                            </span>
                            <span>
                              <GitBranchIcon size={12} />
                              {repo.forks ?? 0}
                            </span>
                          </div>
                          <span>
                            {repo.packageJsonFound
                              ? "package.json parsed"
                              : "metadata"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* NEXT STEP CTA */}
              <div className="cta-banner">
                <div>
                  <span className="eyebrow">READY TO CONTRIBUTE</span>
                  <h3>Your skill graph is locked in.</h3>
                  <p>
                    Contribly will now match your verified proficiency levels
                    against live GitHub issues and pinpoint the exact files to
                    edit.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => scrollToSection("issues")}
                >
                  Find Matching Issues
                  <ArrowRightIcon size={16} />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ================= ISSUE DISCOVERY ================= */}
        <Issues
          skills={skills}
          skillProficiency={skillProficiency}
          defaultLanguage={primaryLanguage}
        />
      </main>

      {/* ================= FOOTER ================= */}
      <footer className="footer">
        <div className="footer-container">
          <div className="brand">
            <span className="brand-mark">C</span>
            <span>Contribly</span>
          </div>
          <p>
            Proof-of-work open-source discovery & contribution intelligence.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;