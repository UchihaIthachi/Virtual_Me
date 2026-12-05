// POST /api/ask {message, history, persona, stream}
//   stream: true  -> NDJSON, one line per event, as soon as each sentence is ready:
//                    {"t":"sources","v":[...]}  {"t":"say","text","facialExpression","animation","gesture"?}  {"t":"done"}
//   stream absent -> {messages:[{text, facialExpression, animation}]}   (old clients)
//
// Answers come from the portfolio's chat (/api/chat), which only uses facts
// from the portfolio's own content (RAG). We ask it in "voice" mode so it
// replies as Harshana's personal assistant (talking about him in the third
// person: the avatar doesn't look like him), short and without markdown, then pick a facial
// expression and animation for the avatar. The browser speaks the text.
//
// Env (Netlify → Site configuration → Environment variables):
//   RAG_URL             portfolio address, default https://harshanalf.netlify.app
//   CHAT_PARTNER_TOKEN  optional; same value on both sites, so the portfolio
//                       rate-limits per visitor instead of per this site

const RAG_URL = (process.env.RAG_URL || "https://harshanalf.netlify.app").replace(/\/+$/, "");
const MAX_INPUT = 500;
const TIMEOUT_MS = 30000;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// markdown / links -> plain speakable text, max ~3 sentences
function speakable(text) {
  let t = String(text || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // [label](url) -> label
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  // sentence ends are . ! ? followed by a space (so "FIX 5.0" stays whole)
  const sentences = t.split(/(?<=[.!?])\s+/).filter(Boolean);
  t = sentences.slice(0, 3).join(" ").trim();
  return t.length > 420 ? `${t.slice(0, 417).replace(/\s+\S*$/, "")}...` : t;
}

// Mood from the question and reply: a face, how big the reaction is (size) and an
// optional small gesture. Keeps the avatar lively without another model call.
// Reactions are small by default; medium only when the visitor praised something.
// No full-body clips: `animation` stays "idle" (kept for older clients).
// See docs/AVATAR-PLAN.md section 7 and Frontend/src/lib/avatarEvents.js.
const PRAISE = /\b(congrat\w*|well done|great (job|work)|nice (job|work)|good (job|work)|awesome|amazing|impressive|brilliant|proud of)\b/;
function mood(question, answer) {
  const q = question.toLowerCase();
  const a = answer.toLowerCase();
  const m = (facialExpression, size, gesture) => ({ facialExpression, animation: "idle", size, ...(gesture ? { gesture } : {}) });
  if (/\b(hi|hello|hey|good (morning|evening|afternoon))\b/.test(q)) return m("smile", "small", "wave");
  if (/\b(sorry|can't|cannot|don't know|do not know|only answer|not sure|no information)\b/.test(a)) return m("embarrassed", "small", "shrug");
  if (PRAISE.test(q)) return m("smile", "medium", "nod");
  if (/\b(open to|available|looking for|hire|yes,|yes!)\b/.test(a)) return m("smile", "small", "nod");
  if (/\b(merged|certif|won|award|first|live in production|shipped|final stage|only engineer|solo)\b/.test(a)) return m("proud", "small", "nod");
  if (/\b(why|how come|what if)\b/.test(q)) return m("thinking", "small", "think");
  if (/\b(latency|gateway|fix|kafka|architecture|throughput|kubernetes|java|go\b|design)\b/.test(a)) return m("confident", "small", "lean");
  if (/\b(fun|hobby|hobbies|free time|enjoy)\b/.test(q)) return m("smile", "medium");
  if (/\?\s*$/.test(answer)) return m("curious", "small", "lean");
  return m("confident", "small", "nod");
}

const MAX_SENTENCES = 4;

// markdown / links -> plain speakable text for ONE sentence
const clean = (t) =>
  String(t || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();

function portfolioRequest(message, history, clientIp, ids, persona, signal) {
  const headers = { "content-type": "application/json" };
  if (ids.visitor) headers["x-visitor-id"] = ids.visitor;
  if (ids.session) headers["x-session-id"] = ids.session;
  if (process.env.CHAT_PARTNER_TOKEN) {
    headers["x-chat-partner"] = process.env.CHAT_PARTNER_TOKEN;
    headers["x-client-ip"] = clientIp;
  }
  return fetch(`${RAG_URL}/api/chat`, {
    method: "POST",
    signal,
    headers,
    body: JSON.stringify({ message, history, voice: persona === "me" ? true : "assistant", page: { path: "/virtual-me", label: persona === "me" ? "Virtual Me, Harshana's 3D twin" : "Harshana's 3D assistant" } }),
  });
}

function agentRequest(message, history, clientIp, ids, persona, signal) {
  const headers = { "content-type": "application/json" };
  if (ids.visitor) headers["x-visitor-id"] = ids.visitor;
  if (ids.session) headers["x-session-id"] = ids.session;
  if (process.env.CHAT_PARTNER_TOKEN) {
    headers["x-chat-partner"] = process.env.CHAT_PARTNER_TOKEN;
    headers["x-client-ip"] = clientIp;
  }
  return fetch(`${RAG_URL}/api/agent`, {
    method: "POST",
    signal,
    headers,
    body: JSON.stringify({ message, history, voice: persona === "me" ? true : "assistant" }),
  });
}

const AGENT_FIELDS = (b) => ({
  text: String(b.say || "").slice(0, 300),
  facialExpression: b.emotion || "default",
  animation: "idle", // emotions never play a full-body clip (docs/AVATAR-PLAN.md)
  size: ["small", "medium", "big"].includes(b.size) ? b.size : "small",
  ...(b.gesture ? { gesture: b.gesture } : {}),
  ...(b.show ? { show: b.show } : {}),
  provenance: b.provenance,
  sources: Array.isArray(b.sources) ? b.sources.slice(0, 3) : [],
});

/**
 * Stage 2: answers from the portfolio's agent (/api/agent) as validated beats
 * (say + emotion + gesture + optional panel). Returns null if the agent isn't
 * available (not deployed yet, busy, error before the first beat), so the
 * caller can fall back to the plain chat stream.
 */
async function streamFromAgent(message, history, clientIp, ids, persona, signal, send) {
  if (process.env.VM_AGENT === "0") return null;
  let res;
  try {
    res = await agentRequest(message, history, clientIp, ids, persona, signal);
  } catch {
    return null;
  }
  if (!res.ok || !res.body || !(res.headers.get("content-type") || "").includes("ndjson")) return null;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let beats = 0;
  let meta = {};
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let ev;
      try {
        ev = JSON.parse(line);
      } catch {
        continue;
      }
      if (ev.t === "sources") send({ t: "sources", v: Array.isArray(ev.v) ? ev.v.slice(0, 6) : [] });
      else if (ev.t === "beat" && ev.say) {
        send({ t: "say", ...AGENT_FIELDS(ev) });
        beats += 1;
      } else if (ev.t === "show" && ev.show) send({ t: "show", show: ev.show, provenance: ev.provenance || "portfolio_fact" });
      else if (ev.t === "done") meta = ev;
    }
  }
  return beats ? { fallback: !!meta.fallback, agent: true } : null;
}

/**
 * Streams the portfolio's answer sentence by sentence, so the browser can start
 * speaking the first sentence while the rest is still being written.
 */
function streamAnswer(message, history, clientIp, ids, persona, clientSignal) {
  const enc = new TextEncoder();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  clientSignal?.addEventListener?.("abort", () => ac.abort()); // visitor left: stop upstream too
  return new ReadableStream({
    async start(controller) {
      const send = (o) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      let said = 0;
      let raw = "";
      let first = true;
      const emit = (sentence) => {
        const text = clean(sentence);
        if (!text || said >= MAX_SENTENCES) return;
        const m = mood(message, text);
        // the gesture only on the first sentence; later ones just keep the face
        send({ t: "say", text, facialExpression: m.facialExpression, animation: m.animation, size: m.size, ...(first && m.gesture ? { gesture: m.gesture } : {}) });
        first = false;
        said += 1;
      };
      try {
        // Stage 2: the agent first (beats with emotion, gesture, panels, provenance)
        const viaAgent = await streamFromAgent(message, history, clientIp, ids, persona, ac.signal, send);
        if (viaAgent) {
          send({ t: "done", ...viaAgent });
          return;
        }
        const res = await portfolioRequest(message, history, clientIp, ids, persona, ac.signal);
        if (!res.ok || !res.body) throw new Error(`portfolio ${res.status}`);
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let fallback = false;
        while (said < MAX_SENTENCES) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            let ev;
            try {
              ev = JSON.parse(line);
            } catch {
              continue;
            }
            if (ev.t === "sources") send({ t: "sources", v: Array.isArray(ev.v) ? ev.v.slice(0, 6) : [] });
            else if (ev.t === "done") fallback = !!ev.fallback;
            else if (ev.t === "delta") {
              raw += ev.v;
              // sentence ends are . ! ? followed by a space (so "FIX 5.0" stays whole)
              const parts = raw.split(/(?<=[.!?])\s+/);
              raw = parts.pop();
              parts.forEach(emit);
            }
          }
        }
        if (said < MAX_SENTENCES && raw.trim()) emit(raw);
        if (said < MAX_SENTENCES) reader.cancel().catch(() => {});
        else ac.abort();
        if (!said) send({ t: "say", text: "Sorry, I didn't catch that. Could you ask again?", facialExpression: "embarrassed", animation: "idle", gesture: "shrug" });
        send({ t: "done", fallback });
      } catch (err) {
        if (!clientSignal?.aborted) {
          console.error("ask stream failed:", err?.message || err);
          if (!said) send({ t: "say", text: "Sorry, my brain is offline for a moment. Please try again in a bit.", facialExpression: "apologetic", animation: "idle", size: "small", gesture: "dip" });
          send({ t: "done", error: true });
        }
      } finally {
        clearTimeout(timer);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      ac.abort();
    },
  });
}

async function askPortfolio(message, history, clientIp, ids = {}, persona = "assistant") {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const headers = { "content-type": "application/json" };
    // the visitor's anonymous ids, so the portfolio's /insights links answers to visits
    if (ids.visitor) headers["x-visitor-id"] = ids.visitor;
    if (ids.session) headers["x-session-id"] = ids.session;
    if (process.env.CHAT_PARTNER_TOKEN) {
      headers["x-chat-partner"] = process.env.CHAT_PARTNER_TOKEN;
      headers["x-client-ip"] = clientIp;
    }
    const res = await fetch(`${RAG_URL}/api/chat`, {
      method: "POST",
      signal: ac.signal,
      headers,
      body: JSON.stringify({ message, history, voice: persona === "me" ? true : "assistant", page: { path: "/virtual-me", label: persona === "me" ? "Virtual Me, Harshana's 3D twin" : "Harshana's 3D assistant" } }),
    });
    if (!res.ok || !res.body) throw new Error(`portfolio ${res.status}`);
    // NDJSON stream: {t:"sources"} {t:"delta",v} ... {t:"done"}
    const text = await res.text();
    let answer = "";
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      try {
        const ev = JSON.parse(line);
        if (ev.t === "delta") answer += ev.v;
      } catch {
        /* skip a broken line */
      }
    }
    return answer;
  } finally {
    clearTimeout(timer);
  }
}

// "abc.netlify.app" or "deploy-preview-3--abc.netlify.app" -> "abc"
const siteFromHost = (h) => (h.endsWith(".netlify.app") ? h.slice(0, -".netlify.app".length).split("--").pop() : "");

export function allowedOrigin(oHost, host, siteName) {
  if (!oHost) return false;
  if (oHost === host) return true;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(oHost)) return true;
  const name = siteName || siteFromHost(host);
  if (!name) return false;
  return oHost === `${name}.netlify.app` || oHost.endsWith(`--${name}.netlify.app`);
}

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  // same site only (this site, its own deploy previews / branch deploys, local dev)
  const origin = req.headers.get("origin");
  if (origin) {
    let oHost = "";
    try {
      oHost = new URL(origin).host;
    } catch {
      /* bad origin */
    }
    const host = new URL(req.url).host;
    if (!allowedOrigin(oHost, host, context?.site?.name)) return json({ error: "Forbidden" }, 403);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const message = String(body?.message || "").trim().slice(0, MAX_INPUT);
  if (!message) {
    return json({ messages: [{ text: "Hi! I'm Harshana's assistant. Ask me about his work, trading systems, open source, or his life off the clock.", facialExpression: "smile", animation: "idle", size: "small", gesture: "wave" }] });
  }
  const history = Array.isArray(body?.history)
    ? body.history
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content.slice(0, 800) }))
    : [];

  try {
    const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "";
    const clean = (v) => String(v || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
    const ids = { visitor: clean(req.headers.get("x-visitor-id")), session: clean(req.headers.get("x-session-id")) };
    // "me" (Virtual Me, first person) only once it is switched on for this site (VITE_VIRTUAL_ME=1)
    const persona = body?.persona === "me" && process.env.VITE_VIRTUAL_ME === "1" ? "me" : "assistant";
    if (body?.stream === true) {
      return new Response(streamAnswer(message, history, ip, ids, persona, req.signal), {
        headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
      });
    }
    const raw = await askPortfolio(message, history, ip, ids, persona);
    const text = speakable(raw) || "Sorry, I didn't catch that. Could you ask again?";
    return json({ messages: [{ text, ...mood(message, text) }] });
  } catch (err) {
    console.error("ask failed:", err?.message || err);
    return json({ messages: [{ text: "Sorry, my brain is offline for a moment. Please try again in a bit.", facialExpression: "apologetic", animation: "idle", size: "small", gesture: "dip" }] });
  }
};

export const config = { path: "/api/ask" };
