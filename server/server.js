const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

// Load environment variables FIRST
dotenv.config();

const connectDB = require("./config/db");

const githubRoutes = require("./routes/githubRoutes");
const developerRoutes = require("./routes/developerRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

connectDB();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Contribly API is running 🚀",
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Server is healthy",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/github", githubRoutes);

app.use("/api/developers", developerRoutes);

app.listen(PORT, () => {
  console.log(
    `🚀 Contribly server running on http://localhost:${PORT}`
  );
});