const dns = require("dns");

// Use reliable DNS servers for MongoDB/cloud connections.
dns.setServers(["9.9.9.9", "1.1.1.1"]);

const path = require("path");

// Load environment variables from server/.env.
require("dotenv").config({
    path: path.join(__dirname, ".env"),
});

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const { seedCollegeInfo, seedAdmin } = require("./config/seed");
const {
    notFound,
    errorHandler,
} = require("./middleware/errorMiddleware");

const authRoutes = require("./routes/authRoutes");
const chatRoutes = require("./routes/chatRoutes");
const adminRoutes = require("./routes/adminRoutes");

const app = express();

// CORS: only the configured frontend origin(s) may call the API from a browser.
const allowedOrigins = (
        process.env.CLIENT_URL || "http://localhost:5173"
    )
    .split(",")
    .map((o) => o.trim());

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "100kb" }));

// Health-check endpoint used to verify that the backend is running.
app.get("/api/health", (req, res) =>
    res.json({
        status: "ok",
    })
);

// API routes.
app.use("/api/auth", authRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/admin", adminRoutes);

// 404 and error handlers.
app.use(notFound);
app.use(errorHandler);

async function start() {
    // Refuse to start with missing critical configuration.
    if (!process.env.JWT_SECRET) {
        console.error(
            "JWT_SECRET is missing. Copy server/.env.example to server/.env and fill it in."
        );
        process.exit(1);
    }

    // Gemini API configuration.
    // The project now uses Gemini instead of OpenAI.
    if (!process.env.GEMINI_API_KEY) {
        console.warn(
            "Warning: GEMINI_API_KEY is not set. Login works, but chat answers will fail until you add it."
        );
    }

    try {
        // Connect to MongoDB before starting the API server.
        await connectDB();

        // Seed college information only when the collection is empty.
        await seedCollegeInfo();

        // Seed admin user only when the collection is empty.
        await seedAdmin();
        // Seed admin only when ADMIN_EMAIL / ADMIN_PASSWORD are set.
        await seedAdmin();
    } catch (err) {
        console.error(err.message);
        process.exit(1);
    }

    // Render provides PORT automatically.
    // Local development falls back to port 5000.
    const port = process.env.PORT || 5000;

    app.listen(port, () =>
        console.log(`Server running on http://localhost:${port}`)
    );
}

// Start the application.
start();