"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Square } from "lucide-react";
import { UsageMeter } from "@/components/common/UsageMeter";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api/client";
import { useUsage } from "@/lib/api/hooks";
import { LIMITS, rejectionMessage } from "@/lib/learning/limits";
import { cn } from "@/lib/utils";

interface Msg { role: "user" | "aura"; text: string; source?: "document" | "general" }

const key = (topicId: string) => `aura-ask-${topicId}`;
function load(topicId: string): Msg[] {
  try {
    const raw = window.sessionStorage.getItem(key(topicId));
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

export function AskAura({ topicId }: { topicId: string }) {
  const qc = useQueryClient();
  const usage = useUsage();
  const [msgs, setMsgs] = useState<Msg[]>(() => load(topicId));
  const [text, setText] = useState("");
  const [strict, setStrict] = useState(true);
  const [streaming, setStreaming] = useState(false);
  const [limited, setLimited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    try { window.sessionStorage.setItem(key(topicId), JSON.stringify(msgs)); } catch { /* ignore */ }
  }, [msgs, topicId]);
  useEffect(() => () => {
    abort.current?.abort();
    try {
      const all = JSON.parse(window.sessionStorage.getItem(key(topicId)) ?? "[]") as Msg[];
      if (all.length && all[all.length - 1].role === "aura" && !all[all.length - 1].text) {
        window.sessionStorage.setItem(key(topicId), JSON.stringify(all.slice(0, -1)));
      }
    } catch { /* ignore */ }
  }, [topicId]);

  const used = usage.data?.askToday ?? 0;
  const atLimit = limited || used >= LIMITS.askPerDay;

  async function send() {
    const question = text.trim();
    if (!question || busy.current) return;
    busy.current = true;
    setError(null);
    setStatus("AURA is answering…");
    setText("");
    const ctrl = new AbortController();
    abort.current = ctrl;
    setStreaming(true);
    setMsgs((m) => [...m, { role: "user", text: question }, { role: "aura", text: "" }]);
    const patch = (fn: (m: Msg) => Msg) => setMsgs((all) => all.map((m, i) => (i === all.length - 1 ? fn(m) : m)));
    try {
      const { source } = await api.ask(topicId, { question, strict }, (c) => patch((m) => ({ ...m, text: m.text + c })), ctrl.signal);
      patch((m) => ({ ...m, source }));
      setStatus("Answer complete");
    } catch (e) {
      setStatus("");
      if ((e as { name?: string } | null)?.name === "AbortError") {
        setMsgs((all) => (all[all.length - 1]?.role === "aura" && !all[all.length - 1].text ? all.slice(0, -1) : all));
      } else if (e instanceof ApiError && e.status === 429) {
        setLimited(true);
        setText(question);
        setMsgs((all) => all.slice(0, -2));
      } else {
        setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
        setMsgs((all) => (all[all.length - 1]?.text ? all : all.slice(0, -1)));
      }
    } finally {
      busy.current = false;
      setStreaming(false);
      void qc.invalidateQueries({ queryKey: ["usage"] });
      setTimeout(() => box.current?.focus(), 0);
    }
  }

  return (
    <section aria-label="Ask AURA" className="space-y-4">
      <p role="status" aria-live="polite" className="sr-only">{status}</p>
      <div role="log" aria-label="Conversation" className="flex min-h-40 flex-col gap-3">
        {msgs.length === 0 && <p className="text-ink">Ask a question about this topic. AURA answers from your notes.</p>}
        {msgs.map((m, i) => (
          <div key={i} className={cn("max-w-[85%] rounded-2xl border border-line p-3 text-ink", m.role === "user" ? "self-end bg-chip" : "self-start bg-card")}>
            {m.role === "aura" && m.source && (
              <p className="mb-1 text-xs font-semibold">{m.source === "document" ? "From your notes" : "General knowledge"}</p>
            )}
            <p className="whitespace-pre-wrap">{m.text || (m.role === "aura" && streaming ? "…" : "")}</p>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="rounded-xl border border-bad bg-bad-bg p-3 text-sm text-ink">{error}</p>}
      {atLimit ? (
        <p role="alert" className="rounded-xl border border-hot bg-hot-bg p-3 text-ink">{rejectionMessage("ask_limit")}</p>
      ) : (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={strict} onChange={(e) => setStrict(e.target.checked)} className="size-4 accent-[var(--accent)]" />
            Only answer from my notes
          </label>
          <div className="flex items-end gap-2">
            <Textarea
              ref={box} aria-label="Your question" value={text} disabled={streaming} placeholder="Ask about this topic…" rows={2}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
            />
            {streaming ? (
              <Button type="button" variant="outline" onClick={() => abort.current?.abort()}><Square className="size-4" aria-hidden />Stop</Button>
            ) : (
              <Button type="button" onClick={() => void send()} disabled={!text.trim()}>Send</Button>
            )}
          </div>
        </div>
      )}
      <UsageMeter used={used} limit={LIMITS.askPerDay} label="today" />
    </section>
  );
}
