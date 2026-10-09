// All the talking to the AI happens in this file.
// To change AI provider or model, change your .env, not the code.
import fetch from "node-fetch";

const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// an error with a message that is safe to show to students
export class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

// read the settings when needed, because .env is loaded after the imports run
function getConfig() {
  const geminiKey = process.env.GEMINI_API_KEY;
  const mistralKey = process.env.MISTRAL_API_KEY || process.env.apiKey;

  // AI_PROVIDER in .env can be "gemini" or "mistral".
  // If it's not set, Gemini is used when a Gemini key exists.
  let provider = (process.env.AI_PROVIDER || "").toLowerCase();
  if (provider !== "gemini" && provider !== "mistral") {
    provider = geminiKey ? "gemini" : "mistral";
  }

  return {
    provider,
    geminiKey,
    mistralKey,
    geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash",
    mistralModel: process.env.MISTRAL_MODEL || "mistral-small-latest",
  };
}

export function aiConfigured() {
  const c = getConfig();
  return c.provider === "gemini" ? Boolean(c.geminiKey) : Boolean(c.mistralKey);
}

export function aiInfo() {
  const c = getConfig();
  return {
    provider: c.provider,
    model: c.provider === "gemini" ? c.geminiModel : c.mistralModel,
  };
}

// turns "rate limit" and similar failures into a message students can read
function friendlyError(status, detail) {
  if (status === 429) {
    return new AIError("The AI is busy right now. Please wait a few seconds and try again.", 429);
  }
  if (status === 401 || status === 403) {
    console.error("The AI key was rejected. Check the key in your .env file.");
    return new AIError("The AI service is not set up correctly.", 502);
  }
  if (status === 404) {
    console.error("Model not found. Check GEMINI_MODEL / MISTRAL_MODEL in your .env file.");
    return new AIError("The AI service is not set up correctly.", 502);
  }
  return new AIError(detail || "AI service error", 502);
}

/* ---------------- Gemini ---------------- */

// the chat page sends messages in one format, Gemini wants another
function toGeminiParts(content) {
  if (typeof content === "string") return [{ text: content }];

  const parts = [];
  for (const part of content || []) {
    if (part.type === "text" && part.text) {
      parts.push({ text: part.text });
    } else if (part.type === "image_url") {
      const url = part.image_url?.url || "";
      const match = url.match(/^data:(.+?);base64,(.+)$/);
      if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    }
  }
  return parts;
}

export function toGeminiContents(messages) {
  return messages
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: toGeminiParts(m.content),
    }))
    .filter((m) => m.parts.length > 0);
}

async function callGemini(config, systemPrompt, messages) {
  const response = await fetch(`${GEMINI_BASE}/${config.geminiModel}:generateContent`, {
    method: "POST",
    headers: {
      "x-goog-api-key": config.geminiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: toGeminiContents(messages),
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error("Gemini error:", response.status, data.error?.message || data);
    throw friendlyError(response.status, data.error?.message);
  }

  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
    .join("");

  if (!text) {
    // usually the answer was blocked by Google's safety filters
    console.error("Gemini returned no text:", data.promptFeedback || candidate?.finishReason);
    throw new AIError("The AI couldn't answer that. Try rewording your question.", 502);
  }

  return text;
}

/* ---------------- Mistral ---------------- */

async function callMistral(config, systemPrompt, messages) {
  const response = await fetch(MISTRAL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.mistralKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.mistralModel,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error("Mistral error:", response.status, data.error?.message || data.message || data);
    throw friendlyError(response.status, data.error?.message || data.message);
  }

  return data.choices?.[0]?.message?.content ?? "";
}

/* ---------------- the one function the server uses ---------------- */

export async function generateReply({ systemPrompt, messages }) {
  const config = getConfig();
  const reply =
    config.provider === "gemini"
      ? await callGemini(config, systemPrompt, messages)
      : await callMistral(config, systemPrompt, messages);
  return { reply, ...aiInfo() };
}