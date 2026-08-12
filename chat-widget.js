/**
 * Embeddable support chat widget.
 *
 * Usage (drop into any page):
 *   <link rel="stylesheet" href="chat-widget.css">
 *   <script src="chat-widget.js"
 *           data-api-url="https://your-api.example.com/api/chat"
 *           data-agent-name="Support"
 *           data-greeting="Hi! How can I help today?"
 *           defer></script>
 *
 * The widget keeps conversation state in memory only (no localStorage),
 * and sends a random per-page-load sessionId with every request so the
 * backend can maintain conversation history server-side.
 */
(function () {
  const scriptTag = document.currentScript;
  const API_URL = scriptTag.dataset.apiUrl || "/api/chat";
  const AGENT_NAME = scriptTag.dataset.agentName || "Support";
  const GREETING = scriptTag.dataset.greeting || "Hi! How can I help today?";

  const sessionId = "sess_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  let busy = false;

  // --- Build DOM ---------------------------------------------------------
  const launcher = el("button", { id: "sa-launcher", "aria-label": "Open support chat" });
  launcher.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`;

  const panel = el("div", { id: "sa-panel" });
  panel.innerHTML = `
    <div class="sa-header">
      <div>
        <div class="sa-name">${escapeHtml(AGENT_NAME)}</div>
        <div class="sa-status">Usually replies in a minute</div>
      </div>
      <button class="sa-close" aria-label="Close chat">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>
    <div class="sa-messages"></div>
    <div class="sa-composer">
      <textarea rows="1" placeholder="Type a message…"></textarea>
      <button aria-label="Send">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
      </button>
    </div>
  `;

  document.body.appendChild(launcher);
  document.body.appendChild(panel);

  const messagesEl = panel.querySelector(".sa-messages");
  const inputEl = panel.querySelector("textarea");
  const sendBtn = panel.querySelector(".sa-composer button");
  const closeBtn = panel.querySelector(".sa-close");

  // --- Behavior ------------------------------------------------------------
  launcher.addEventListener("click", () => {
    panel.classList.add("sa-open");
    if (!messagesEl.children.length) addBubble("bot", GREETING);
    inputEl.focus();
  });
  closeBtn.addEventListener("click", () => panel.classList.remove("sa-open"));

  sendBtn.addEventListener("click", sendMessage);
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  async function sendMessage() {
    const text = inputEl.value.trim();
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    inputEl.value = "";
    addBubble("user", text);
    const typingRow = showTyping();

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: text })
      });
      const data = await res.json();
      typingRow.remove();
      if (!res.ok) throw new Error(data.error || "request_failed");
      addBubble("bot", data.text || "…");
      if (data.escalated) addBubble("system", "You've been connected to the escalation queue — a human agent will follow up shortly.");
    } catch (err) {
      typingRow.remove();
      addBubble("error", "Something went wrong. Please try again.");
      console.error("[support-widget]", err);
    }

    busy = false;
    sendBtn.disabled = false;
    inputEl.focus();
  }

  function addBubble(role, text) {
    const row = el("div", { class: `sa-row sa-${role}` });
    const bubble = el("div", { class: "sa-bubble" });
    bubble.textContent = text;
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return row;
  }

  function showTyping() {
    const row = el("div", { class: "sa-row sa-bot" });
    const bubble = el("div", { class: "sa-bubble sa-typing" });
    bubble.innerHTML = "<span></span><span></span><span></span>";
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return row;
  }

  function el(tag, attrs) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    return e;
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
})();
