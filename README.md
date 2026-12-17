# Contribly

**Proof-of-Work GitHub Profile Analyzer & Adaptive Open-Source Issue Discovery Engine.**

Contribly audits a developer's real GitHub activity—original repositories, dependency graphs, and commit history—to build a verified skill profile, then ranks unassigned open-source issues across production repositories and GSoC organizations calibrated to the developer's experience level (Beginner to Advanced).

> **Live Demo:** [https://contribly-puce.vercel.app](https://contribly-puce.vercel.app)  
> **Backend API:** [https://contribly-ag2s.onrender.com](https://contribly-ag2s.onrender.com)  
> _Note: The backend runs on Render's Free web service tier, which spins down after 15 minutes of inactivity and takes about one minute to spin back up on the next HTTP request._

---

## Why Contribly?

Finding a worthwhile open-source issue usually fails in three ways:
1. **Noise over signal:** Default GitHub search surfaces stale repos, bot-generated issues, fake-star anomalies, and issues that already have open PRs.
2. **One-size-fits-all recommendations:** Most tools only show `good first issue` typo fixes, offering little value to intermediate or senior developers looking for real bugs, performance, or architectural work.
3. **Cold-start friction:** Even after finding an issue, contributors spend hours figuring out which files to inspect and how to bootstrap the local environment.

Contribly solves all three in a single workflow: **Audit -> Rank -> Map Codebase -> Ship PR.**

---

## Core Features

### 1. Proof-of-Work Developer Profile
- **Fork-Filtered Repository Audit:** Ignores forked repositories and analyzes original codebases, language proportions, and parsed `package.json` dependency graphs.
- **Verified Skill Proficiency Matrix:** Scores detected skills across `Beginner`, `Intermediate`, and `Advanced` tiers using repository frequency, confidence metrics, and file-level commit signals.
- **Contribution Depth Metrics:** Tracks analyzed commits, pull requests, authored issues, and active repositories into a composite engineering activity score.

### 2. Adaptive Issue Discovery Engine (Beginner -> Advanced)
- **Auto-Calibrated Experience Tracks:** Automatically sets the discovery track (`Beginner`, `Intermediate`, `Advanced`, or `All Levels`) from the analyzed profile, with manual override anytime.
- **Multi-Scope Discovery:**
  - **Big Projects (1k+ ★):** Queries active, well-forked production codebases while filtering out non-code resource lists (`awesome-*`, roadmaps) and fake-star anomalies.
  - **GSoC Organizations:** Curated recurring Google Summer of Code organizations across JavaScript, TypeScript, Python, Java, C++, Go, and Rust.
  - **Custom Org / Repo Targeting:** Score open issues directly inside any target organization or repository (e.g., `oppia`, `vercel`, or `facebook/react`).
- **Claimable-First Filtering:** Filters down to unassigned issues with no linked Pull Requests (`no:assignee -linked:pr`) and strips automated bot noise and non-English spam.

### 3. Codebase Context & Issue Intelligence
- Fetches repository metadata, README structure, and source tree in parallel to classify the issue type, summarize required changes, and rank likely files to inspect (`strong`, `medium`, `possible` match strength).

### 4. Interactive Contribution Workspace
- Detects repository tooling to generate a step-by-step **Fork -> Clone -> Branch -> Install -> Test -> PR** checklist with one-click copyable terminal commands and `localStorage` progress persistence.

---

## Ranking Algorithm

Every candidate issue receives a **Contribly Fit Score (0–100)** calculated across four weighted signals:

| Factor | Weight | What It Measures |
| :--- | :---: | :--- |
| **Skill Match** | **30%** | Overlap between issue context/tech stack and developer's verified proficiency tiers |
| **Issue Quality** | **30%** | Clarity, structured description, reproduction context, and low bot/noise signals |
| **Repository Health** | **25%** | Maintainer activity, stars/forks ratio, license availability, and recent commits |
| **Level Fit** | **15%** | Adaptive match between issue complexity and selected developer track (`Beginner` favors low complexity; `Intermediate` targets mid-scope; `Advanced` boosts complex/core issues) |

---

## Architecture & Tech Stack

```text
React (Vite) Client  ──▶  Express 5 REST API  ──▶  GitHub REST API v3
- Bento Dashboard          • Helmet & Rate Limit     • Throttled Concurrency
- SVG Score Rings          • Node-Cache (TTL)        • Secondary Limit Guard
- LocalStorage Sync        • MongoDB (Mongoose)      • Parallel Repo Tree Fetch
```

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite, Custom Dark CSS Design System, Custom Zero-Dependency SVG Icons |
| **Backend** | Node.js, Express 5, Axios, `node-cache`, `helmet`, `express-rate-limit`, `cors` |
| **Database** | MongoDB Atlas, Mongoose 9 |

### Project Structure

```text
contribly/
├── client/
│   ├── index.html
│   └── src/
│       ├── App.jsx            # Hero search, Bento profile dashboard, skill & language analytics
│       ├── Issues.jsx         # Adaptive tracks, multi-scope discovery, SVG score rings, drawer UI
│       ├── Icons.jsx          # Custom zero-dependency SVG icon library
│       ├── App.css            # Design tokens & responsive layout system
│       └── index.css          # Global reset & typography (Plus Jakarta Sans + JetBrains Mono)
│
└── server/
    ├── server.js              # Express app, Helmet, CORS, rate limiting, health check
    ├── .env.example           # Environment variable template
    ├── config/                # MongoDB connection setup
    ├── models/                # Mongoose Developer schema
    ├── routes/                # developerRoutes.js, githubRoutes.js
    ├── controllers/           # developerController.js, githubController.js
    └── services/
        ├── githubClient.js                  # Authenticated Axios client & concurrency limiter
        ├── cacheService.js                  # In-memory TTL caching layer
        ├── githubProfileService.js          # Repo audit, fork filtering & skill extraction
        ├── githubContributionService.js     # Commit, PR & issue depth analysis
        ├── skillProficiencyService.js       # Multi-signal proficiency scoring
        ├── githubService.js                 # Multi-scope search, noise filtering & ranking
        ├── repositoryHealthService.js       # Repository vitality scoring
        ├── issueQualityService.js           # Description quality & bot detection
        ├── issueDifficultyService.js        # Complexity & time estimation
        ├── skillMatchingService.js          # Proficiency-weighted skill matching
        ├── contributionExplanationService.js# Human-readable match reasoning & warnings
        └── issueUnderstandingService.js     # File-tree mapping & dynamic setup plan generator
```

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server & uptime health check |
| `GET` | `/api/developers/github/:username` | Analyzes a GitHub user, computes skill graph & saves/updates profile |
| `POST` | `/api/developers/profile` | Creates a manual developer skill profile |
| `GET` | `/api/github/issues` | Discovers & ranks issues (`mode`, `experienceLevel`, `language`, `label`, `target`, `skills`, `unassignedOnly`, `noLinkedPr`, `page`, `perPage`) |
| `POST` | `/api/github/issues/understand` | Fetches repository context, maps relevant source files & builds setup commands |

---

## Local Setup

### Prerequisites
- **Node.js** `v20.19+` *(required by Mongoose 9; Express 5 requires Node.js 18+)*
- **MongoDB** (Atlas cluster or local instance)
- **GitHub Personal Access Token** *(GitHub recommends a **fine-grained** token—public repositories receive read-only access with no extra permissions needed; classic tokens also work. Authentication raises the REST API primary rate limit from 60 to 5,000 requests/hour.)*

### 1. Clone the repository

```bash
git clone [https://github.com/sahillshah/contribly.git](https://github.com/sahillshah/contribly.git)
cd contribly
```

### 2. Configure and start the backend

```bash
cd server
npm install
```

Create `server/.env` (refer to `server/.env.example`):

```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/contribly?retryWrites=true&w=majority&authSource=admin
GITHUB_TOKEN=your_github_personal_access_token
CLIENT_URL=http://localhost:5173
```

Start the server:

```bash
npm run dev
```

### 3. Configure and start the frontend

Open a second terminal:

```bash
cd client
npm install
npm run dev
```

*(Optional: For production or custom backend URLs, create `client/.env` with `VITE_API_URL=https://contribly-ag2s.onrender.com` without a trailing slash or `/api`. Locally, the frontend falls back to `http://localhost:5000`.)*

Open **http://localhost:5173** in your browser.

---

## Deployment Notes

- **Backend (Render):**
  - Root Directory: `server`
  - Build Command: `npm install`
  - Start Command: `npm start`
  - Environment Variables: `MONGODB_URI`, `GITHUB_TOKEN`, and `CLIENT_URL` (`https://contribly-puce.vercel.app`, no trailing slash)
  - After updating variables, choose **Save, rebuild, and deploy** (not **Save only**) so the running service picks up the new values.
- **Frontend (Vercel):**
  - Root Directory: `client`
  - Framework Preset: `Vite`
  - Environment Variable: `VITE_API_URL` set to `https://contribly-ag2s.onrender.com` (no trailing slash or `/api`), with **Type** set to **`Config`** (not `Secret`, because `VITE_` prefixes expose values to the browser and a saved `Secret` cannot be converted to `Config` in place).
  - Trigger a **Redeploy** after any environment variable change—updates only apply to new deployments.

---

## Author

Built by **Sahil Shah** — [GitHub](https://github.com/sahillshah)
