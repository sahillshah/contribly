const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config({ path: require("node:path").join(__dirname, ".env") });

const connectDB = require("./config/db");
const githubRoutes = require("./routes/githubRoutes");
const developerRoutes = require("./routes/developerRoutes");

const app = express();
const portArg = process.argv.indexOf("--port");
const PORT =
  portArg > 0 ? Number(process.argv[portArg + 1]) : process.env.PORT || 5000;

app.set("trust proxy", 1);
app.use(
  helmet(
    process.env.NODE_ENV === "production"
      ? {}
      : {
          contentSecurityPolicy: {
            directives: { "upgrade-insecure-requests": null },
          },
        },
  ),
);

const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.APP_ORIGIN,
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:3000",
].filter(Boolean);

app.use(
  "/api",
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);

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

app.use("/api", apiLimiter);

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
      timestamp: new Date().toISOString(),
    });
});

app.use("/api/studio",require("./routes/studio"));
app.use("/api/signals",require("./routes/signals"));
app.use("/api/github", githubRoutes);
app.use("/api/work", require("./routes/work"));
app.use("/api/auth", require("./routes/auth"));
app.use(express.static(require("node:path").join(__dirname, "../client/dist")));
app.use("/api/developers", developerRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use((err, req, res, next) => {
  require("./services/infra").log("request-failed",{code:err.code||"unexpected"});

  const statusCode = err.statusCode || err.response?.status || 500;
  res.status(statusCode).json({
    success: false,
    message:
      process.env.NODE_ENV === "production" && statusCode === 500
        ? "Internal server error"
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
