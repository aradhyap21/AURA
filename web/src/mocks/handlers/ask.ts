import { http, HttpResponse } from 'msw';
import { LIMITS, rejectionMessage } from '@/lib/learning/limits';
import { errorResponse, notFound, now, withUser } from './context';

export const ASK_CHUNK_MS = 40;
const STOP = new Set(['the', 'and', 'for', 'with', 'of', 'in', 'to', 'a', 'an', 'vs']);
const plain = (html: string) => html.replace(/<[^>]+>/g, '');
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Splits text into 6–10 word-aligned chunks. */
export function chunkText(text: string): string[] {
  const words = text.split(/(?<=\s)/);
  const n = Math.min(10, Math.max(6, Math.ceil(words.length / 6)), words.length);
  const size = Math.ceil(words.length / n);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += size) out.push(words.slice(i, i + size).join(''));
  return out;
}

export const askHandlers = [
  http.post('*/api/topics/:id/ask', withUser(async (c) => {
    const topic = c.state.topics.find((t) => t.id === c.params.id);
    if (!topic) return notFound();
    const b = (await c.request.json().catch(() => ({}))) as { question?: unknown; strict?: unknown };
    const question = typeof b.question === 'string' ? b.question.trim() : '';
    if (!question) return errorResponse(400, 'invalid', 'Type a question first.');
    const today = now().toISOString().slice(0, 10);
    if (c.state.ask.date !== today) c.state.ask = { date: today, count: 0 };
    if (c.state.ask.count >= LIMITS.askPerDay) {
      return errorResponse(429, 'limit_reached', rejectionMessage('ask_limit'), 'ask_limit');
    }
    c.state.ask.count += 1;
    c.save();

    const q = question.toLowerCase();
    const words = topic.title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
    const general = b.strict !== true && !words.some((w) => q.includes(w));
    const points = topic.notes.slice(0, 2).map((n) => plain(n.html));
    const body = general
      ? `This goes beyond your documents, so here is a general answer. ${points.join(' ')} Check it against your own notes before relying on it.`
      : `From your notes on ${topic.title}: ${points.join(' ')} See the source slides linked on this page for the full detail.`;
    const chunks = chunkText(body);
    const enc = new TextEncoder();
    let i = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(ctrl) {
        if (i >= chunks.length) { ctrl.close(); return; }
        if (i > 0) await sleep(ASK_CHUNK_MS);
        ctrl.enqueue(enc.encode(chunks[i++]));
      },
    });
    return new HttpResponse(stream, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'x-aura-source': general ? 'general' : 'document' },
    });
  })),
];
