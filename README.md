# Customer Support Agent — Starter Kit

A production-shaped starting point for a customer-facing AI support agent:
a website chat widget backed by a small server that calls the Claude API,
with tool use for knowledge-base lookups, account lookups, ticket filing,
and human escalation.

## What's in here

```
demo-live-preview.html   Self-contained working demo (open it directly — see below)
server/                  Backend: runs the agent loop, calls Claude, executes tools
  server.js
  lib/systemPrompt.js    Agent persona, tone, and rules — edit this first
  lib/tools.js           Tool schemas + mock implementations — wire these to real systems
  package.json
  .env.example
widget/                  Frontend: embeddable chat widget for your website
  chat-widget.js         Vanilla JS, no build step, no framework dependency
  chat-widget.css         Theme (override CSS variables to reskin)
  demo.html              Example page embedding the widget
```

## 1. Try it now

Open `demo-live-preview.html` — it's a fully working version of this agent
(fictional "Northwind Cloud" support bot) with mock data and real tool-calling
logic, running entirely client-side. Click the chat bubble and try things like:

- "What's your refund policy?"
- "I'm jane@example.com, how much storage am I using?"
- "I want to talk to a human"

This file is for exploring the agent's behavior, not for shipping — it's not
wired to a real backend or real data.

## 2. How the real thing is structured

```
 Browser (your website)          Your server                Claude API
┌─────────────────────┐        ┌──────────────────┐        ┌────────────┐
│  chat-widget.js      │ POST   │  server.js         │  API   │            │
│  floating chat UI     │ ─────▶ │  agent loop:        │ ─────▶ │  Claude     │
│  (no API key here)    │        │  - holds convo state│        │  (model +   │
│                      │ ◀───── │  - calls Claude      │ ◀───── │   tools)    │
└─────────────────────┘  reply │  - executes tools    │  reply └────────────┘
                                │  - loops until done  │
                                └─────────┬───────────┘
                                          │
                                ┌─────────▼───────────┐
                                │ Your systems:         │
                                │ knowledge base, CRM,   │
                                │ ticketing, live-chat    │
                                │ queue for handoff       │
                                └─────────────────────┘
```

**Why a server in the middle, instead of calling Claude straight from the
browser:** your API key must never be shipped to client-side code. The
server also decides which tools exist, executes them against your real
systems, and enforces limits (message length, rate limiting, session
lifetime) that shouldn't live in the browser.

### The agent loop

1. User sends a message → server appends it to that session's conversation.
2. Server calls Claude with the full conversation, the system prompt, and
   the tool definitions.
3. If Claude's response requests a tool call, the server executes it
   (locally, against your real KB/CRM/ticketing system) and sends the
   result back to Claude.
4. Repeat step 3 until Claude responds with plain text instead of a tool
   call, then that text goes back to the widget.
5. A cap (`MAX_TOOL_ITERATIONS`) prevents infinite loops — if it's hit, the
   conversation auto-escalates to a human instead of failing silently.

### Escalation, not failure

The agent has an explicit `escalate_to_human` tool, and the system prompt
tells it when to use it (billing disputes, security concerns, unresolved
frustration, explicit requests for a person, or if it's stuck). When that
tool fires, `server.js` marks the session `escalated`, and the widget shows
a banner. Wire `escalateToHuman` in `lib/tools.js` to whatever you actually
use for handoff — a live-chat queue, a Slack alert, a high-priority ticket.

**Design principle:** don't try to make the agent handle everything. A
support agent that hands off cleanly at the right moments earns more trust
than one that confidently improvises past its limits.

## 3. Run it for real

### Backend

```bash
cd server
cp .env.example .env      # add your ANTHROPIC_API_KEY
npm install
npm start                 # listens on :8787 by default
```

### Frontend

Open `widget/demo.html` in a browser (with the backend running), or copy
`widget/chat-widget.js` and `widget/chat-widget.css` onto your own site and
add the script tag shown in `demo.html`, pointed at your deployed backend's
`/api/chat` URL.

## 4. What to customize before shipping

- **`server/lib/systemPrompt.js`** — replace `[YOUR PRODUCT NAME]` and tune
  the tone/rules. Be specific about scope and escalation triggers; vague
  prompts produce inconsistent behavior.
- **`server/lib/tools.js`** — each handler currently returns mock data.
  Replace `searchKnowledgeBase` with a real search over your help center
  (a vector-search/RAG lookup works well here), `lookUpAccount` with your
  user database, `createSupportTicket` and `escalateToHuman` with your
  actual ticketing/live-chat systems.
- **Session storage** — the starter keeps conversations in memory
  (`Map` in `server.js`), which resets on restart and won't work across
  multiple server instances. Swap in Redis or a DB table keyed by
  `sessionId` before going to production.
- **Auth & rate limiting** — add per-IP or per-session rate limiting, and
  consider requiring a lightweight auth token per session if abuse is a
  concern.
- **`ALLOWED_ORIGINS`** in `.env` — lock this down to your real domain(s)
  before deploying; it's wide open by default in dev.
- **Model choice** — `claude-sonnet-5` is a solid default (good tool use,
  fast, inexpensive). Move to a larger model if you see it struggling with
  nuanced multi-step requests, or a smaller/faster one for very high
  volume, simple triage. Check the current model lineup at
  https://docs.claude.com before deploying.
- **Streaming** — this starter uses request/response, not streaming, to
  keep the tool-use loop simple and easy to debug. If perceived latency
  matters, upgrade `server.js` to stream the final text response via
  server-sent events once the tool loop resolves.
- **Logging & analytics** — log conversations (with PII handling you're
  comfortable with) so you can see what people actually ask and where the
  agent struggles or escalates most.

## 5. Guardrails already built in

- Tools, not memory, for anything factual (pricing, policy, account data) —
  reduces hallucinated answers.
- Explicit escalation path with a hard iteration cap as a backstop.
- System prompt tells the agent never to ask for passwords, full card
  numbers, or 2FA codes.
- Message length capped server-side (4000 chars) to control cost/abuse.
- CORS restricted via `ALLOWED_ORIGINS` (once you configure it).

None of this replaces a legal/compliance review if you're in a regulated
industry (finance, health, etc.) — treat it as a solid technical baseline,
not a substitute for that review.
