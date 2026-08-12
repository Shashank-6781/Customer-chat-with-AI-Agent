// Tool schemas the model can call, plus their implementations.
// Replace the bodies of the exported `handlers` with real calls to your
// knowledge base, CRM, ticketing system, etc. The schemas are what the
// model sees; the handlers are what actually runs on your server.

export const TOOLS = [
  {
    name: "search_knowledge_base",
    description:
      "Search the help center / knowledge base for articles relevant to the user's question. Call this before answering any policy, pricing, or how-to question.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Topic or keywords to search for" }
      },
      required: ["query"]
    }
  },
  {
    name: "look_up_account",
    description:
      "Look up a customer's account/order details by email or account ID. Only call after the user has provided identifying info.",
    input_schema: {
      type: "object",
      properties: {
        identifier: { type: "string", description: "Email address or account ID" }
      },
      required: ["identifier"]
    }
  },
  {
    name: "create_support_ticket",
    description:
      "File a ticket for a non-urgent issue that needs human follow-up later (bug report, feature request, etc).",
    input_schema: {
      type: "object",
      properties: {
        subject: { type: "string" },
        description: { type: "string" },
        priority: { type: "string", enum: ["low", "normal", "high"] }
      },
      required: ["subject", "description", "priority"]
    }
  },
  {
    name: "escalate_to_human",
    description:
      "Hand the conversation off to a human agent immediately. Use for billing disputes, security concerns, unresolved frustration, or explicit requests for a person.",
    input_schema: {
      type: "object",
      properties: {
        reason: { type: "string", description: "Short reason for the handoff, shown to the human agent" }
      },
      required: ["reason"]
    }
  }
];

// --- Replace these with real integrations -------------------------------

async function searchKnowledgeBase({ query }) {
  // TODO: replace with a real search — e.g. a vector DB / RAG lookup over
  // your help center, or a call to your CMS's search API.
  const MOCK_ARTICLES = [
    { title: "Refund policy", body: "Refunds are available within 14 days of purchase for annual plans." },
    { title: "Resetting your password", body: "Use 'Forgot password' on the login screen; the reset link expires in 30 minutes." }
  ];
  const q = query.toLowerCase();
  const hits = MOCK_ARTICLES.filter(a => a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q));
  return { results: hits };
}

async function lookUpAccount({ identifier }) {
  // TODO: replace with a real lookup against your database / CRM.
  return { found: false, message: `No account lookup wired up yet for "${identifier}" — connect this to your user database.` };
}

async function createSupportTicket({ subject, description, priority }) {
  // TODO: replace with a real call to Zendesk / Intercom / Linear / etc.
  const ticketId = "TKT-" + Math.floor(10000 + Math.random() * 89999);
  return { ticket_id: ticketId, status: "open", subject, priority };
}

async function escalateToHuman({ reason }, context) {
  // TODO: replace with a real handoff — e.g. push to a live-chat queue,
  // notify a Slack channel, or create a high-priority ticket.
  return { handoff: true, reason, session_id: context.sessionId };
}

// --------------------------------------------------------------------------

export const handlers = {
  search_knowledge_base: searchKnowledgeBase,
  look_up_account: lookUpAccount,
  create_support_ticket: createSupportTicket,
  escalate_to_human: escalateToHuman
};
