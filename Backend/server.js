import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import fs from "fs";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
// importing from /lib avoids a known bug where "pdf-parse" tries to open a test file on startup
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import User from "./db.js";
import { buildIndex, searchIndex, overview } from "./retrieval.js";
import { generateReply, aiConfigured, AIError } from "./ai.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.join(__dirname, "../Frontend");
const UPLOADS_DIR = path.join(__dirname, "uploads"); // course PDFs go here

const PORT = process.env.PORT || 3000;

const MATERIAL_CHARS = 6000; // most PDF text sent with one question
const HISTORY_FOR_SEARCH = 2; // how many recent student messages are used to find the right parts

const app = express();

// CORS is only needed if you open the frontend with Live Server (port 5500)
app.use(cors({ origin: ["http://127.0.0.1:5500", "http://localhost:5500"] }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

// serve the frontend at / and at /Frontend (so the old redirects still work)
app.use(express.static(FRONTEND_DIR));
app.use("/Frontend", express.static(FRONTEND_DIR));

const LOGIN_PAGE = fs.existsSync(path.join(FRONTEND_DIR, "Form", "userForm.html"))
  ? "/Form/userForm.html"
  : "/userForm.html";

// --- Connect MongoDB, then start the server ---
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("Database connected successfully");
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Database error:", err.message);
    process.exit(1);
  });

// --- Routes ---

app.get("/", (req, res) => {
  res.redirect(LOGIN_PAGE);
});

// SIGNUP
app.post("/signup", async (req, res) => {
  try {
    const username = req.body.username?.trim();
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password;

    if (!username || !email || !password) {
      return res.status(400).json({ error: "All fields are required" });
    }
    if (username.length < 3 || username.length > 15) {
      return res.status(400).json({ error: "Username must be 3 to 15 characters" });
    }
    if (password.length < 8 || password.length > 64) {
      return res.status(400).json({ error: "Password must be 8 to 64 characters" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ error: "Email already exists" });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ username, email, password: hashedPassword });

    res.json({
      success: true,
      message: "Signup successful",
      userId: user._id,
      redirect: "/Frontend/chat.html",
    });
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// LOGIN
app.post("/login", async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    res.json({
      success: true,
      message: "Login successful",
      userId: user._id,
      redirect: "/Frontend/chat.html",
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// --- Course PDFs ---

// list of PDF file names in the uploads folder
function listCourseFiles() {
  if (!fs.existsSync(UPLOADS_DIR)) return [];
  return fs
    .readdirSync(UPLOADS_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"))
    .sort();
}

// each PDF is read and split into chunks once, then kept in memory.
const indexCache = {}; // filename -> { mtime, index }

async function getCourseIndex(filename) {
  if (!filename) return null;

  // only allow files that really are in the uploads folder
  if (!listCourseFiles().includes(filename)) return null;

  const filePath = path.join(UPLOADS_DIR, filename);

  try {
    const { mtimeMs } = await fs.promises.stat(filePath);
    const cached = indexCache[filename];
    if (cached && cached.mtime === mtimeMs) return cached.index;

    const data = await fs.promises.readFile(filePath);
    const parsed = await pdfParse(data);
    const index = buildIndex(parsed.text || "");

    console.log(`Loaded ${filename}: ${index.n} chunks`);
    indexCache[filename] = { mtime: mtimeMs, index };
    return index;
  } catch (err) {
    console.error("Error reading PDF:", filename, err.message);
    return null;
  }
}

app.get("/courses", (req, res) => {
  try {
    res.json(listCourseFiles());
  } catch (err) {
    console.error("Courses error:", err);
    res.status(500).json({ error: "Failed to list courses" });
  }
});

// --- Chat ---

const MODE_PROMPTS = {
  revision:
    "When answering, first provide a concise revision summary (3-6 bullet points) of the most relevant material, then give a clear explanation and 2-3 short self-test questions (with answers hidden).",
  topics:
    "List the main topics and subtopics covered in the provided material as short bullet points. If the material does not contain explicit topics, infer the likely topics based on the content.",
  explain:
    "Focus on explaining the user's question or topic in a clear, step-by-step manner with examples and short code snippets where appropriate.",
  general:
    "Answer the user's question using the provided material when relevant; otherwise use general knowledge. Keep a helpful academic tone.",
};

// the text of a message, whether it is a plain string or a list of parts
function messageText(message) {
  if (typeof message.content === "string") return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join(" ");
  }
  return "";
}

// the last couple of things the student asked, used to find the right parts of the PDF
// (two messages, so a follow-up like "explain more" still knows the topic)
function getSearchText(messages) {
  return messages
    .filter((m) => m.role === "user")
    .slice(-HISTORY_FOR_SEARCH)
    .map(messageText)
    .join(" ");
}

// builds the course material part of the AI's instructions
async function buildMaterialPrompt(course, modeKey, messages) {
  if (!course) {
    return "No course material provided. Answer using your general CS knowledge when appropriate.";
  }

  const index = await getCourseIndex(course);
  if (!index || index.n === 0) {
    return `The student selected the course material "${course}" but its text could not be read. Say so briefly, then answer using your general CS knowledge.`;
  }

  // topic lists need the big picture, so they get a sample spread across the whole PDF
  if (modeKey === "topics") {
    const sample = overview(index, { maxChars: MATERIAL_CHARS });
    return `The student selected the course material "${course}". Below are short excerpts taken from across the whole document, in order.\n\nExcerpts:\n${sample.join("\n---\n")}`;
  }

  // everything else gets the parts of the PDF that match the question
  const found = searchIndex(index, getSearchText(messages), { maxChars: MATERIAL_CHARS });
  if (found.length > 0) {
    return `The student selected the course material "${course}". Below are the parts of it that best match their question. Prefer them when answering. If the answer is not in them, say so, then answer using your general CS knowledge.\n\nExcerpts:\n${found.join("\n---\n")}`;
  }

  // nothing matched (for example "hi"), so give a small overview instead
  const sample = overview(index, { maxChars: Math.floor(MATERIAL_CHARS / 2) });
  return `The student selected the course material "${course}". No part of it matched their message closely, so here are short excerpts from across the document. Use them only if relevant.\n\nExcerpts:\n${sample.join("\n---\n")}`;
}

app.post("/chat", async (req, res) => {
  try {
    const { messages, course, mode } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "No messages provided" });
    }
    if (!aiConfigured()) {
      console.error("No AI key found in .env (GEMINI_API_KEY or MISTRAL_API_KEY)");
      return res.status(500).json({ error: "Server is not configured" });
    }

    const basePrompt = "You are a helpful computer science academic assistant.";

    // mode (falls back to general if it's not a known mode)
    const modeKey = String(mode || "general").toLowerCase();
    const modePrompt = MODE_PROMPTS[modeKey] || MODE_PROMPTS.general;

    const materialPrompt = await buildMaterialPrompt(course, modeKey, messages);

    const systemPrompt = [basePrompt, modePrompt, materialPrompt].join("\n\n");
    const { reply, provider, model } = await generateReply({ systemPrompt, messages });

    res.json({
      reply,
      meta: { course: course || null, mode: modeKey, provider, model },
    });
  } catch (err) {
    // errors from ai.js already have a message that is safe to show
    if (err instanceof AIError) {
      return res.status(err.status === 429 ? 429 : 502).json({ error: err.message });
    }
    console.error("Chat error:", err);
    res.status(500).json({ error: "Server error" });
  }
});