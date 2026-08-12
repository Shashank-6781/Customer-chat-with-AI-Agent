import "dotenv/config";
import express from "express";
import cors from "cors";
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "./lib/systemPrompt.js";
import { TOOLS, handlers } from "./lib/tools.js";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MODEL = "claude-sonnet-5"; // good default for support: fast, cheap, strong tool use.
                                  // check https://docs.claude.com for the current recommended model.
const MAX_TOOL_ITERATIONS = 5;
const MAX_TOKENS = 1024;

// --- In-memory session store -------------------------------------------
// Fine for local dev / low traffic. For production, swap this for Redis
// or a DB table keyed by sessionId, with a TTL (e.g. 24h) so idle
// conversations get cleaned up.
const sessions = new Map();

function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, { messages: [], escalated: false, createdAt: Date.now() });
  }
  return sessions.get(sessionId);
}

// --- Agent loop -----------------------------------------------------------

async function runAgentTurn(session, userMessage) {
  session.messages.push({ role: "user", content: userMessage });

  for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM_PROMPT,
      tools: TOOLS,
      messages: session.messages
    });

    session.messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "tool_use") {
      const toolUses = response.content.filter((b) => b.type === "tool_use");
      const toolResults = [];

      for (const block of toolUses) {
        if (block.name === "escalate_to_human") session.escalated = true;

        const handler = handlers[block.name];
        let result;
        try {
          result = handler
            ? await handler(block.input, { sessionId: session.id })
            : { error: `no handler for ${block.name}` };
        } catch (err) {
          console.error(`Tool ${block.name} failed:`, err);
          result = { error: "tool_execution_failed" };
        }

        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: JSON.stringify(result)
        });
      }

      session.messages.push({ role: "user", content: toolResults });
      continue; // let the model see the tool results and respond
    }

    // No more tool calls — this is the model's reply to the user.
    const textBlock = response.content.find((b) => b.type === "text");
    return { text: textBlock ? textBlock.text : "", escalated: session.escalated };
  }

  // Hit the iteration cap without a final answer — fail safe to a human.
  session.escalated = true;
  return {
    text: "I want to make sure this gets handled correctly — I'm connecting you with a human agent.",
    escalated: true
  };
}

// --- HTTP layer ----------------------------------------------------------

const app = express();
app.use(express.json());

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : true // open in dev; lock this down for prod
  })
);

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.post("/api/chat", async (req, res) => {
  const { sessionId, message } = req.body || {};

  if (!sessionId || typeof sessionId !== "string") {
    return res.status(400).json({ error: "sessionId is required" });
  }
  if (!message || typeof message !== "string" || message.length > 4000) {
    return res.status(400).json({ error: "message is required and must be under 4000 characters" });
  }

  const session = getSession(sessionId);
  session.id = sessionId;

  try {
    const result = await runAgentTurn(session, message);
    res.json(result);
  } catch (err) {
    console.error("Agent turn failed:", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// Periodic cleanup of stale sessions (24h)
setInterval(() => {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [id, s] of sessions) if (s.createdAt < cutoff) sessions.delete(id);
}, 60 * 60 * 1000);

const port = process.env.PORT || 8787;
app.listen(port, () => console.log(`Support agent server listening on :${port}`));
