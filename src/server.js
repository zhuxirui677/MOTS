require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const { PrismaClient } = require("@prisma/client");
const { generateLetterAndProfile, sendChatMessage } = require("./gemini");

const prisma = new PrismaClient();
const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";

app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "../public")));

function requireEnv() {
  if (!process.env.GEMINI_API_KEY) {
    console.warn("Warning: GEMINI_API_KEY is not set. Generation will fail.");
  }
}

/** POST /api/sessions — create empty session */
app.post("/api/sessions", async (_req, res) => {
  try {
    const s = await prisma.session.create({ data: {} });
    return res.json({ id: s.id });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Could not create session" });
  }
});

/** PUT /api/sessions/:id/survey — save survey fields */
app.put("/api/sessions/:id/survey", async (req, res) => {
  const { id } = req.params;
  const {
    namesJson,
    coreValue,
    soulWeather,
    chatSample,
    unsaidWords,
  } = req.body;

  try {
    const s = await prisma.session.update({
      where: { id },
      data: {
        namesJson: namesJson != null ? String(namesJson) : undefined,
        coreValue: coreValue != null ? String(coreValue) : undefined,
        soulWeather: soulWeather != null ? String(soulWeather) : undefined,
        chatSample: chatSample != null ? String(chatSample) : undefined,
        unsaidWords: unsaidWords != null ? String(unsaidWords) : undefined,
        status: "draft",
      },
    });
    return res.json({ ok: true, id: s.id });
  } catch (e) {
    console.error(e);
    return res.status(404).json({ error: "Session not found or update failed" });
  }
});

/** POST /api/sessions/:id/generate — async letter + profile */
app.post("/api/sessions/:id/generate", async (req, res) => {
  const { id } = req.params;
  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: "GEMINI_API_KEY not configured" });
  }

  let session;
  try {
    session = await prisma.session.findUnique({ where: { id } });
  } catch (e) {
    return res.status(500).json({ error: "Database error" });
  }
  if (!session) return res.status(404).json({ error: "Session not found" });

  await prisma.session.update({
    where: { id },
    data: { status: "generating", errorMessage: null },
  });

  res.json({ status: "generating", id });

  (async () => {
    try {
      const input = {
        namesJson: session.namesJson,
        coreValue: session.coreValue,
        soulWeather: session.soulWeather,
        chatSample: session.chatSample,
        unsaidWords: session.unsaidWords,
      };
      const out = await generateLetterAndProfile(
        process.env.GEMINI_API_KEY,
        GEMINI_MODEL,
        input
      );

      const historySeed = [
        {
          role: "user",
          text: "[The user has just entered the chat after reading your letter.]",
        },
        { role: "model", text: out.openingLine },
      ];

      await prisma.session.update({
        where: { id },
        data: {
          letterText: out.letter,
          personaJson: out.persona,
          systemPrompt: out.systemInstruction,
          openingLine: out.openingLine,
          chatMessages: historySeed,
          status: "ready",
          errorMessage: null,
        },
      });
    } catch (err) {
      console.error("generate failed", err);
      await prisma.session.update({
        where: { id },
        data: {
          status: "error",
          errorMessage: String(err.message || err).slice(0, 2000),
        },
      });
    }
  })();
});

/** GET /api/sessions/:id — poll status + letter when ready */
app.get("/api/sessions/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const s = await prisma.session.findUnique({ where: { id } });
    if (!s) return res.status(404).json({ error: "Not found" });
    return res.json({
      id: s.id,
      status: s.status,
      letterText: s.letterText,
      errorMessage: s.errorMessage,
      openingLine: s.openingLine,
      hasChat: Array.isArray(s.chatMessages) && s.chatMessages.length > 0,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Server error" });
  }
});

/** POST /api/sessions/:id/messages — user message */
app.post("/api/sessions/:id/messages", async (req, res) => {
  const { id } = req.params;
  const text = (req.body && req.body.text != null ? String(req.body.text) : "").trim();
  if (!text) return res.status(400).json({ error: "text required" });
  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: "GEMINI_API_KEY not configured" });
  }

  let session;
  try {
    session = await prisma.session.findUnique({ where: { id } });
  } catch (e) {
    return res.status(500).json({ error: "Database error" });
  }
  if (!session) return res.status(404).json({ error: "Session not found" });
  if (session.status !== "ready" || !session.systemPrompt) {
    return res.status(400).json({ error: "Letter not ready yet" });
  }

  let messages = Array.isArray(session.chatMessages) ? [...session.chatMessages] : [];
  if (messages.length === 0 && session.openingLine) {
    messages = [
      { role: "user", text: "[The user has just entered the chat after reading your letter.]" },
      { role: "model", text: session.openingLine },
    ];
  }

  const historyForSend = messages.map((m) => ({
    role: m.role,
    text: m.text,
  }));

  try {
    const reply = await sendChatMessage(
      process.env.GEMINI_API_KEY,
      GEMINI_MODEL,
      session.systemPrompt,
      historyForSend,
      text
    );

    messages.push({ role: "user", text });
    messages.push({ role: "model", text: reply });

    await prisma.session.update({
      where: { id },
      data: { chatMessages: messages },
    });

    return res.json({ reply, messages });
  } catch (err) {
    console.error("chat error", err);
    return res.status(500).json({ error: String(err.message || err) });
  }
});

/** GET /api/sessions/:id/messages — full transcript */
app.get("/api/sessions/:id/messages", async (req, res) => {
  const { id } = req.params;
  try {
    const s = await prisma.session.findUnique({ where: { id } });
    if (!s) return res.status(404).json({ error: "Not found" });
    return res.json({ messages: s.chatMessages || [] });
  } catch (e) {
    return res.status(500).json({ error: "Server error" });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

requireEnv();
app.listen(PORT, () => {
  console.log(`MOTS server http://localhost:${PORT}`);
});
