"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n/LanguageProvider";

// Carbon Chain AI: a floating button and chat panel. The browser only talks to this app's own
// /api/chat; the server forwards it to the chatbot backend. Nothing here decides what may be
// asked: the backend does, and its refusals are shown exactly as received.
const MAX_CHARS = 1000;
const HISTORY_TURNS = 12;
const TIMEOUT_MS = 45_000;
const CLIENT = { app: "carbon-chain-web", platform: "web", version: "1.0.0" };
const REPLY_TYPES = ["answer", "refusal", "clarification"];

// The app's own wording for each failure. The server's error text is never shown.
const ERRORS = {
  rejected: "This message could not be sent. Try rephrasing it or making it shorter.",
  "rate-limited": "Too many messages in a short time. Please wait a moment and try again.",
  server: "Carbon Chain AI is having trouble right now. Please try again.",
  offline: "Could not reach Carbon Chain AI. Check your internet connection and try again.",
  timeout: "Carbon Chain AI took too long to reply. Please try again.",
  "bad-response": "Carbon Chain AI sent a reply the app could not read. Please try again.",
};

const newConversationId = () => {
  const random = globalThis.crypto?.randomUUID?.().replace(/-/g, "") ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `c_${random.slice(0, 24)}`;
};

// Sends one message. Resolves { reply, type }; rejects with { kind, retryAfter }.
async function ask({ message, history, conversationId }) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, TIMEOUT_MS);
  try {
    let response;
    try {
      response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history, conversationId, client: CLIENT }),
        signal: controller.signal,
      });
    } catch {
      throw { kind: timedOut ? "timeout" : "offline" };
    }
    if (response.status === 429) {
      const seconds = Number.parseInt(response.headers.get("Retry-After") ?? "", 10);
      throw { kind: "rate-limited", retryAfter: Number.isFinite(seconds) && seconds > 0 ? seconds : null };
    }
    if ([400, 413, 422].includes(response.status)) throw { kind: "rejected" };
    if (!response.ok) throw { kind: "server" };
    let json;
    try {
      json = await response.json();
    } catch {
      throw { kind: timedOut ? "timeout" : "bad-response" };
    }
    if (!json || typeof json !== "object" || typeof json.reply !== "string" || json.reply.trim() === "") throw { kind: "bad-response" };
    return { reply: json.reply, type: REPLY_TYPES.includes(json.type) ? json.type : "answer" };
  } finally {
    clearTimeout(timer);
  }
}

// The Carbon Chain AI icon (public/chatbot-icon.png).
function ChatIcon({ className = "size-6" }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/chatbot-icon.png" alt="" width="192" height="192" draggable="false" className={`${className} rounded-full`} />;
}

export default function ChatWidget() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]); // { id, role, content, type?, sent: delivered }
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // { kind, retryText }
  const [wait, setWait] = useState(0); // seconds left after a 429
  const conversationId = useRef(null);
  const nextId = useRef(1);
  const busyRef = useRef(false);
  const button = useRef(null);
  const box = useRef(null);
  const end = useRef(null);
  const lastReply = useRef(null);

  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);

  // Show the start of a new answer (a long one is not cut off at the top); otherwise stay at the bottom.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (last?.role === "assistant" && !busy && !error) lastReply.current?.scrollIntoView?.({ block: "start" });
    else end.current?.scrollIntoView?.({ block: "end" });
  }, [messages, busy, error, open]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  async function send(message) {
    const clean = message.trim();
    if (!clean || clean.length > MAX_CHARS || busyRef.current || wait > 0) return;
    busyRef.current = true; // a double tap or Enter twice never sends two
    setBusy(true);
    setError(null);
    conversationId.current ??= newConversationId();
    // Only turns that were delivered, oldest first, at most 12.
    const history = messages.filter((m) => m.sent).slice(-HISTORY_TURNS).map(({ role, content }) => ({ role, content }));
    const id = nextId.current++;
    setMessages((list) => [...list.filter((m) => m.sent), { id, role: "user", content: clean, sent: false }]);
    setText("");
    try {
      const { reply, type } = await ask({ message: clean, history, conversationId: conversationId.current });
      setMessages((list) => [
        ...list.map((m) => (m.id === id ? { ...m, sent: true } : m)),
        { id: nextId.current++, role: "assistant", content: reply, type, sent: true },
      ]);
    } catch (failure) {
      const kind = failure?.kind in ERRORS ? failure.kind : "server";
      setError({ kind, retryText: kind === "rejected" ? null : clean });
      if (kind === "rate-limited") setWait(failure.retryAfter ?? 5);
      if (kind === "rejected") setText(clean); // keep what was typed so it can be changed
      setMessages((list) => list.filter((m) => m.id !== id || kind !== "rejected"));
    } finally {
      busyRef.current = false;
      setBusy(false);
      box.current?.focus();
    }
  }

  const reset = () => {
    if (busyRef.current) return;
    setMessages([]);
    setError(null);
    setText("");
    conversationId.current = null;
    box.current?.focus();
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(text);
    }
  };

  const canSend = text.trim().length > 0 && !busy && wait === 0;

  return (
    <div className="print:hidden">
      {open && (
        <section
          role="dialog"
          aria-label={t("Carbon Chain AI")}
          onKeyDown={(e) => e.key === "Escape" && close()}
          className="chat-panel flex flex-col overflow-hidden rounded-3xl border border-[#D5E2D8] bg-surface shadow-soft"
        >
          <header className="flex items-center gap-2 bg-forest px-4 py-3 text-white">
            <ChatIcon className="size-7 flex-none" />
            <h2 className="font-heading flex-none text-base font-extrabold">{t("Carbon Chain AI")}</h2>
            <button type="button" onClick={reset} disabled={busy || messages.length === 0}
              className="ml-auto min-h-9 min-w-0 cursor-pointer truncate rounded-full px-2 text-[13px] font-semibold text-white underline-offset-2 hover:underline focus-visible:outline-3 focus-visible:outline-leaf disabled:cursor-default disabled:opacity-50">
              {t("New conversation")}
            </button>
            <button type="button" onClick={close} aria-label={t("Close chat")}
              className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-full text-xl leading-none hover:bg-white/15 focus-visible:outline-3 focus-visible:outline-leaf">
              <span aria-hidden="true">×</span>
            </button>
          </header>

          <div role="log" aria-live="polite" aria-label={t("Conversation")} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-background px-4 py-4">
            {messages.length === 0 && (
              <p className="rounded-2xl bg-surface px-3.5 py-3 text-sm leading-relaxed text-muted">
                {t("Ask me about your carbon footprint, emissions, sustainability and Net Zero.")}
              </p>
            )}
            {messages.map((m, i) => (
              <div key={m.id} ref={i === messages.length - 1 ? lastReply : null} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                {/* Plain text only: React escapes it, and line breaks are kept. */}
                <p className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap ${m.role === "user" ? "bg-primary text-white" : "bg-surface text-text shadow-soft"}`}>
                  {m.content}
                </p>
              </div>
            ))}
            {busy && <p role="status" className="text-sm text-muted">{t("Thinking…")}</p>}
            {error && (
              <div role="alert" className="flex flex-col items-start gap-2 rounded-2xl bg-[#FBEDEA] px-3.5 py-3 text-[13px] font-semibold text-[#9B2C1F]">
                <span>{t(ERRORS[error.kind])}</span>
                {error.retryText && (
                  <button type="button" onClick={() => send(error.retryText)} disabled={busy || wait > 0}
                    className="min-h-9 cursor-pointer rounded-full border-[1.5px] border-[#9B2C1F] px-4 text-[13px] font-semibold focus-visible:outline-3 focus-visible:outline-leaf disabled:cursor-default disabled:opacity-50">
                    {wait > 0 ? t("Try again in {n} s", { n: wait }) : t("Try again")}
                  </button>
                )}
              </div>
            )}
            <div ref={end} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex flex-col gap-1.5 border-t border-[#D5E2D8] bg-surface p-3">
            <div className="flex items-end gap-2">
              <textarea ref={box} rows={2} maxLength={MAX_CHARS} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown}
                aria-label={t("Your message")} placeholder={t("Type your question")} autoComplete="off"
                className="max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-2xl border-[1.5px] border-[#D5E2D8] bg-surface px-3.5 py-2.5 text-sm text-forest outline-none placeholder:text-muted/60 focus:border-primary focus:ring-4 focus:ring-leaf/30" />
              <button type="submit" disabled={!canSend} aria-label={t("Send message")}
                className="flex size-12 flex-none cursor-pointer items-center justify-center rounded-full bg-forest text-white transition hover:shadow-lift focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-leaf disabled:cursor-default disabled:opacity-40 disabled:shadow-none">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg>
              </button>
            </div>
            <span className="text-right text-xs text-muted tabular-nums">{text.length} / {MAX_CHARS}</span>
          </form>
        </section>
      )}

      <button ref={button} type="button" onClick={() => (open ? close() : setOpen(true))} aria-expanded={open} aria-label={t("Chat with Carbon Chain AI")}
        className="chat-fab flex size-14 cursor-pointer items-center justify-center rounded-full bg-forest text-white shadow-lift transition hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-leaf">
        {open ? <span className="text-3xl leading-none" aria-hidden="true">×</span> : <ChatIcon className="size-full" />}
      </button>
    </div>
  );
}
