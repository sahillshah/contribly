const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

if (require.main === module) dotenv.config({ path: require("node:path").join(__dirname, ".env") });

const connectDB = require("./config/db");
const githubRoutes = require("./routes/githubRoutes");
const developerRoutes = require("./routes/developerRoutes");

const app = express();
const portArg = process.argv.indexOf("--port");
const PORT =
  portArg > 0 ? Number(process.argv[portArg + 1]) : process.env.PORT || 5000;

app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "img-src": ["'self'", "data:", "https://avatars.githubusercontent.com"],
        ...(process.env.NODE_ENV === "production" ? {} : { "upgrade-insecure-requests": null }),
      },
    },
  }),
);

const { allowed } = require("./config/origins").origins(process.env);

app.use(
  "/api",
  cors({
    origin: (origin, callback) => {
      if (!origin || allowed.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);

app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
require("./services/infra").install(app);
app.use("/api/auth/workspace",express.json({limit:"1mb"}));
app.use(express.json({ limit: "180kb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests, please try again in a few minutes.",
  },
});



app.get("/api", (req, res) => {
  res.json({
    success: true,
    message: "Contribly API is running",
  });
});

app.get("/api/health", (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  res
    .status(
      isDbConnected || !(process.env.MONGODB_URI || process.env.MONGO_URI)
        ? 200
        : 503,
    )
    .json({
      success:
        isDbConnected || !(process.env.MONGODB_URI || process.env.MONGO_URI),
      status: isDbConnected ? "healthy" : "degraded",
      database: isDbConnected ? "connected" : "disconnected",
      release: /^[a-f0-9]{40}$/i.test(process.env.RENDER_GIT_COMMIT || "")
        ? process.env.RENDER_GIT_COMMIT.slice(0, 8) : null,
      timestamp: new Date().toISOString(),
    });
});

app.use("/api", apiLimiter);
app.use("/api/studio",require("./routes/studio"));
app.use("/api/signals",require("./routes/signals"));
app.use("/api/github", githubRoutes);
app.use("/api/work", require("./routes/work"));
app.use("/api/auth", require("./routes/auth"));
app.get("/privacy", (req, res) =>
  res.sendFile(require("node:path").join(__dirname, "../client/public/privacy.html")),
);
app.use(express.static(require("node:path").join(__dirname, "../client/dist"), {
  setHeaders(res, file) {
    const hashed = /-[a-zA-Z0-9_-]{8,}\.(js|css|woff2|png|webp|svg)$/.test(file);
    res.set("Cache-Control", hashed ? "public, max-age=31536000, immutable" : "no-cache");
  },
}));
app.use("/api/developers", developerRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.path}`,
  });
});

app.use((err, req, res, next) => {
  require("./services/infra").log("request-failed", { method: req.method });

  const code = err.statusCode || err.response?.status;
  const statusCode = Number.isInteger(code) && code >= 400 && code <= 599 ? code : 500;
  res.status(statusCode).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? (statusCode >= 500 ? "Internal server error" : "Request could not be processed")
        : err.message || "Something went wrong",
  });
});

const startServer = async () => {
  if (process.env.MONGODB_URI || process.env.MONGO_URI) await connectDB();
  app.listen(PORT, () => {
    console.log(`🚀 Contribly server running on http://localhost:${PORT}`);
  });
};

if (require.main === module) startServer();
module.exports = app;
