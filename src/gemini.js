const { GoogleGenerativeAI } = require("@google/generative-ai");

function stripJsonFences(text) {
  let s = text.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)```$/im;
  const m = s.match(fence);
  if (m) s = m[1].trim();
  return s;
}

function parseJsonSafe(text) {
  const cleaned = stripJsonFences(text);
  return JSON.parse(cleaned);
}

function parseNames(namesJson) {
  if (!namesJson) return {};
  try {
    return typeof namesJson === "string" ? JSON.parse(namesJson) : namesJson;
  } catch {
    return {};
  }
}

function buildPhase1Prompt(input) {
  const names = parseNames(input.namesJson);
  const who = names.whoTheyWere || names.names || "";
  const nick = names.nicknames || names.nickname || "";

  return `You are helping build a compassionate "Memory of the Soul" (MOTS) experience. The user is grieving. Use the inputs ONLY as grounding—do not invent biographical facts not supported by the chat sample or user text.

INPUTS (JSON-like):
- Relationship / names: ${who}
- Nicknames / what they called the user: ${nick}
- Core principle (one of: Radical Honesty, Unconditional Kindness, Unbound Freedom, Absolute Perfection — or user text): ${input.coreValue || ""}
- Soul weather metaphor (Morning Sun, Midnight Rain, Wild Wind, Winter Fire — or user text): ${input.soulWeather || ""}
- Pasted chat / message history (style anchor): ${(input.chatSample || "").slice(0, 12000)}
- Unsaid words (what the user never got to say): ${(input.unsaidWords || "").slice(0, 8000)}

TASK: Return a SINGLE JSON object (no markdown, no code fences) with this exact shape:
{
  "letter": "string — a personal letter written AS IF from the loved one to the user, in their voice from the chat sample, responding to the unsaid words with care, 400-900 words",
  "persona": {
    "speakingStyle": "string",
    "verbalQuirks": ["string"],
    "values": ["string"],
    "memoriesToWeave": ["string"],
    "emotionalTone": "string",
    "petNames": ["string"]
  },
  "systemInstruction": "string — a full system prompt that locks identity for multi-turn chat: voice, boundaries (never claim to be literally alive; never say you are an AI), 1-3 sentence replies, use quirks and memories when relevant",
  "openingLine": "string — 1-2 short sentences the loved one would send as the first chat message after the letter"
}

Rules for letter: match slang, rhythm, and pet names from the chat sample; reference real lines when possible; avoid clinical tone; do not output JSON inside the letter field.

Rules for systemInstruction: English is fine; emphasize consistency, brevity, warmth, and ethical guardrails.`;
}

async function generateLetterAndProfile(apiKey, modelName, input) {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      temperature: 0.85,
      maxOutputTokens: 8192,
      responseMimeType: "application/json",
    },
  });

  const prompt = buildPhase1Prompt(input);
  const result = await model.generateContent(prompt);
  const raw = result.response.text();
  let data;
  try {
    data = parseJsonSafe(raw);
  } catch (e) {
    data = parseJsonSafe(stripJsonFences(raw));
  }

  const required = ["letter", "persona", "systemInstruction", "openingLine"];
  for (const k of required) {
    if (data[k] == null) throw new Error(`Missing field in model JSON: ${k}`);
  }
  return data;
}

function toGeminiHistory(stored) {
  if (!stored || !Array.isArray(stored)) return [];
  return stored.map((m) => ({
    role: m.role,
    parts: [{ text: m.text }],
  }));
}

async function sendChatMessage(apiKey, modelName, systemInstruction, history, userText) {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction,
    generationConfig: {
      temperature: 0.85,
      maxOutputTokens: 300,
    },
  });

  const chat = model.startChat({
    history: toGeminiHistory(history),
  });

  const result = await chat.sendMessage(userText);
  const text = result.response.text();
  return text.trim();
}

module.exports = {
  generateLetterAndProfile,
  sendChatMessage,
  stripJsonFences,
};
