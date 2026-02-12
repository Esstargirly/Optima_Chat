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
// app.post("/chat", async (req, res) => {
//   try {
//     const { userId, messages } = req.body;
//     if (!userId) return res.status(400).json({ error: "User ID required" });

//     const systemMessage = messages.find(m => m.role === "system")?.content[0].text || "";
//     const userMessage = messages.find(m => m.role === "user")?.content[0].text || "";
//     const course = systemMessage.match(/Current course: (\w+)/)?.[1] || "unknown";

//     // --- Call Mistral AI API ---
//     const API_URL = "https://api.mistral.ai/v1/chat/completions";
//     const response = await fetch(API_URL, {
//       method: "POST",
//       headers: {
//         "Authorization": `Bearer ${process.env.apiKey}`,
//         "Content-Type": "application/json"
//       },
//       body: JSON.stringify({
//         model: "mistral-small-latest",
//         messages
//       })
//     });

//     const data = await response.json();
//     if (!response.ok) return res.status(500).json({ error: data.error?.message });

//     const reply = data.choices[0].message.content;

//     // --- Save chat to MongoDB ---
//     await Chat.create({ userId, course, messages, timestamp: new Date() });

//     res.json({ reply });

//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ error: "Server error" });
//   }
// });
//chat route
app.post("/chat", async (req, res) => {
    try {
        const { userId, courseId, mode, topic, question } = req.body;

        const chatMode = mode || "general";

        // Fetch course text if courseId is provided
        let fullText = "";
        if (courseId) {
            const course = await Course.findById(courseId);
            if (course) {
                fullText = getCoursePDFText(courseId); // cached PDF text
            }
        }

        // if (!userId || !courseId || !mode) {
        //     return res.status(400).json({ error: "userId, courseId, and mode are required" });
        // }

        // // Fetch course from DB
        // const course = await Course.findById(courseId);
        // if (!course) return res.status(404).json({ error: "Course not found" });
        // const fullText = getCoursePDFText(courseId);

        // Prepare system prompt for AI based on mode
        let systemPrompt = "";

        // if (chatMode === "topics") {
        //     systemPrompt = `
        //         You are a helpful academic assistant.
        //         List all topics covered in this course using the course material provided:
        //         ${fullText}
        //     `;
        // } else if (chatMode === "revision") {
        //     systemPrompt = `
        //         You are a helpful academic assistant.
        //         Summarize the key points from this course material for revision purposes:
        //         ${fullText}
        //     `;
        // } else if (chatMode === "explain") {
        //     systemPrompt = `
        //          You are a helpful computer science tutor.
        //         Explain the topic "${topic}" using the course material provided:
        //         ${fullText}

        //         If the material does not contain enough information, answer using your general CS knowledge.
        //     `;
        // } 
        // else {
        //     systemPrompt = `
        //         You are a helpful computer science tutor.
        //         Answer the student's question using the course material provided:
        //         ${fullText}

        //         If the material does not cover the question, answer using your general computer science knowledge.
        //         Explain clearly and concisely in a student-friendly way.
        //     `;
        // }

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
                messages: [
                    { role: "system", content: systemPrompt },
                    // { role: "user", content: question || topic || "Please answer." }
                ]
            })
        });

        const data = await response.json();
        if (!response.ok) return res.status(500).json({ error: data.error?.message });

        const aiReply = data.choices[0].message.content;

        // Save chat in DB
        await Chat.create({
            userId,
            course: courseId,
            messages: [
                { role: "user", content: question || topic || mode },
                { role: "assistant", content: aiReply }
            ]
        });

        //Return AI reply
        res.json({ reply: aiReply });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

app.listen(3000, () => console.log("Server running on http://localhost:3000"));