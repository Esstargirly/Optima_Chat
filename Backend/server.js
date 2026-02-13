import express from "express";
import cors from "cors";
//import fs from "fs";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import fetch from "node-fetch";
import dotenv from "dotenv";
import path from "path";
import User from "./db.js";
import Course from "./courses.js";
import { loadPDFs, getCoursePDFText } from "./pdfCache.js";

dotenv.config();

const app = express();
app.use(cors({ origin: ["http://127.0.0.1:5500"], allowedHeaders: "*" }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));
app.use(express.static("Frontend"));

// --- Connect MongoDB ---
mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
      console.log("Database connected successfully");
      await loadPDFs(); // load all PDFs into memory
  })
  .catch(err => console.log("Database error:", err));
// mongoose.connect(process.env.MONGO_URI)
//   .then(() => console.log("Database connected successfully"))
//   .catch(err => console.log("Database error:", err));

// --- Schemas ---
const chatSchema = new mongoose.Schema({
  userId: mongoose.Schema.Types.ObjectId,
  course: String,
  messages: Array,
  timestamp: { type: Date, default: Date.now }
});

const Chat = mongoose.model("Chat", chatSchema);

// --- Routes ---

// Serve frontend
app.get("/", (req, res) => {
  res.sendFile(path.resolve("Frontend/userForm.html"));
});

// SIGNUP
app.post("/signup", async (req, res) => {
  try {
    const { username, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ error: "Email already exists" });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ username, email, password: hashedPassword });

    await user.save();

    res.json({ success: true, message: "Signup successful", userId: user._id, redirect: "/Frontend/chat.html" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// LOGIN
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ error: "User not found" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: "Invalid password" });

    res.json({ success: true, message: "Login successful", userId: user._id, redirect: "/Frontend/chat.html" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// CHAT API
app.post("/chat", async (req, res) => {
    try {
        const { userId, messages } = req.body;

        if (!messages || !Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({ error: "Messages array is required" });
        }

        // Extract course name from system message for DB logging
        const systemMessage = messages.find(m => m.role === "system");
        const systemText = systemMessage?.content?.[0]?.text || systemMessage?.content || "";
        const course = String(systemText).match(/Current course: (\w+)/)?.[1] || "unknown";

        // Call Mistral AI API
        const API_URL = "https://api.mistral.ai/v1/chat/completions";

        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${process.env.apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "mistral-small-latest",
                messages
            })
        });

        const data = await response.json();
        if (!response.ok) return res.status(500).json({ error: data.error?.message });

        const reply = data.choices[0].message.content;

        // Save chat to MongoDB
        if (userId) {
            await Chat.create({ userId, course, messages, timestamp: new Date() });
        }

        res.json({ reply });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

app.listen(3000, () => console.log("Server running on http://localhost:3000"));