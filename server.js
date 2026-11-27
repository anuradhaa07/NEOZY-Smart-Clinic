
const express = require("express");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(express.json());

// Frontend files serve karna
app.use(express.static(__dirname));

// Test route
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "NEOZY Backend is running!"
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`NEOZY server running at http://localhost:${PORT}`);
});
