const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const { seedCollegeInfo, seedAdmin } = require("./config/seed");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");

const authRoutes = require("./routes/authRoutes");
const chatRoutes = require("./routes/chatRoutes");
const adminRoutes = require("./routes/adminRoutes");

const app = express();

const allowedOrigins = (
  process.env.CLIENT_URL || "http://localhost:5173"
)
  .split(",")
  .map((o) => o.trim());

app.use(
  cors({
    origin: allowedOrigins,
  })
);

app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/admin", adminRoutes);

app.use(notFound);
app.use(errorHandler);

// Export Express app for Vercel
module.exports = app;

// Start local server only when running directly
if (require.main === module) {
  async function start() {
    if (!process.env.JWT_SECRET) {
      console.error(
        "JWT_SECRET is missing. Copy server/.env.example to server/.env and fill it in."
      );
      process.exit(1);
    }

    if (!process.env.OPENAI_API_KEY) {
      console.warn(
        "Warning: OPENAI_API_KEY is not set. Login works, but chat answers will fail."
      );
    }

    try {
      await connectDB();
      await seedCollegeInfo();
      await seedAdmin();

      const port = process.env.PORT || 5000;

      app.listen(port, () => {
        console.log(`Server running on http://localhost:${port}`);
      });
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
  }

  start();
}
