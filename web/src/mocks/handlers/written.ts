import { http, HttpResponse } from 'msw';
import type { WrittenQuestion, WrittenResult } from '@/lib/api/types';
import { PASS_MARK, applyWrittenScore, initialProgress } from '@/lib/learning/rules';
import { markWritten, syncPlanSteps } from '../quiz';
import { errorResponse, notFound, withUser } from './context';

type StoredWritten = { id: string; topicId: string; itemId: string; result?: WrittenResult };

export const writtenHandlers = [
  http.post('*/api/topics/:id/written', withUser((c) => {
    const topic = c.state.topics.find((t) => t.id === c.params.id);
    if (!topic) return notFound();
    const progress = c.state.progress[topic.id] ?? initialProgress();
    if (progress.level < 5) return errorResponse(409, 'invalid', 'Reach the Evaluate level first. Written questions unlock there.');
    const bank = c.state.written.filter((w) => w.topicId === topic.id);
    const item = bank.find((w) => w.level === progress.level) ?? bank[0];
    if (!item) return notFound();
    const id = `wr_${c.state.writtenSessions.length + 1}_${Math.random().toString(36).slice(2, 8)}`;
    c.state.writtenSessions.push({ id, topicId: topic.id, itemId: item.id });
    c.save();
    const body: WrittenQuestion = { id, topicId: topic.id, level: item.level, prompt: item.prompt, hint: item.hint };
    return HttpResponse.json(body, { status: 201 });
  })),

  http.get('*/api/written/:id', withUser((c) => {
    const ws = c.state.writtenSessions.find((w) => w.id === c.params.id) as StoredWritten | undefined;
    const item = ws && c.state.written.find((w) => w.id === ws.itemId);
    if (!ws || !item) return notFound();
    const body: WrittenQuestion = { id: ws.id, topicId: ws.topicId, level: item.level, prompt: item.prompt, hint: item.hint, result: ws.result ?? null };
    return HttpResponse.json(body);
  })),

  http.post('*/api/written/:id/answer', withUser(async (c) => {
    const ws = c.state.writtenSessions.find((w) => w.id === c.params.id) as StoredWritten | undefined;
    if (!ws) return notFound();
    if (ws.result) return HttpResponse.json(ws.result); // idempotent: a repeat submit changes nothing
    const b = (await c.request.json().catch(() => ({}))) as { text?: unknown };
    const text = typeof b.text === 'string' ? b.text : '';
    const item = c.state.written.find((w) => w.id === ws.itemId);
    if (!item) return notFound();
    const { score, feedback } = markWritten(text, item.modelAnswerKeywords);
    const current = c.state.progress[ws.topicId] ?? initialProgress();
    // Only apply the score when the topic is still at the level this question was asked at; otherwise report the result only.
    let progress = current;
    if (item.level === current.level) {
      progress = applyWrittenScore(current, score);
      c.state.progress[ws.topicId] = progress;
      syncPlanSteps(c.state, ws.topicId, progress);
    }
    ws.result = { score, passed: score >= PASS_MARK, feedback, progress };
    c.save();
    return HttpResponse.json(ws.result);
  })),
];
