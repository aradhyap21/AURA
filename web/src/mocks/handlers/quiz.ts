import { http, HttpResponse } from 'msw';
import type { Remediation } from '@/lib/api/types';
import { initialProgress } from '@/lib/learning/rules';
import { MockApiError, activeSession, startSession, submitAnswer, viewSession, type StoredSession } from '../quiz';
import { errorResponse, notFound, withUser, type Ctx } from './context';

const topicOf = (c: Ctx, id: string) => c.state.topics.find((t) => t.id === id) ?? null;

export function run(fn: () => Response): Response {
  try { return fn(); } catch (e) {
    if (e instanceof MockApiError) return errorResponse(e.status, e.code, e.message);
    throw e;
  }
}

export const quizHandlers = [
  http.post('*/api/topics/:id/quizzes', withUser(async (c) => {
    if (!topicOf(c, c.params.id)) return notFound();
    const b = (await c.request.json().catch(() => ({}))) as { mode?: unknown };
    if (b.mode !== 'quiz' && b.mode !== 'placement') return errorResponse(400, 'invalid', 'Choose a quiz or a placement test.');
    return run(() => {
      const existing = activeSession(c.state, c.params.id);
      if (existing && existing.mode !== b.mode) return errorResponse(409, 'invalid', 'You have a quiz in progress for this topic. Resume it first.');
      const q = startSession(c.state, c.params.id, b.mode as 'quiz' | 'placement') as StoredSession;
      c.save();
      return HttpResponse.json(viewSession(q), { status: existing ? 200 : 201 });
    });
  })),

  http.get('*/api/topics/:id/quizzes/active', withUser((c) => {
    if (!topicOf(c, c.params.id)) return notFound();
    const q = activeSession(c.state, c.params.id);
    return q ? HttpResponse.json(viewSession(q)) : new HttpResponse(null, { status: 204 });
  })),

  http.get('*/api/quizzes/:id', withUser((c) => {
    const q = c.state.quizzes.find((x) => x.id === c.params.id) as StoredSession | undefined;
    return q ? HttpResponse.json(viewSession(q)) : notFound();
  })),

  http.post('*/api/quizzes/:id/answers', withUser(async (c) => {
    const b = (await c.request.json().catch(() => null)) as { questionId?: string; optionIndex?: number; confidence?: number } | null;
    if (!b || typeof b.questionId !== 'string') return errorResponse(400, 'invalid', 'Choose an answer and how sure you are.');
    return run(() => {
      const r = submitAnswer(c.state, c.params.id, b as Parameters<typeof submitAnswer>[2]);
      c.save();
      return HttpResponse.json(r);
    });
  })),

  http.get('*/api/topics/:id/remediation', withUser((c) => {
    const rec = topicOf(c, c.params.id);
    if (!rec) return notFound();
    const progress = c.state.progress[rec.id] ?? initialProgress();
    let misconception: string | null = null;
    if (progress.unresolvedMisconception) {
      misconception = rec.remediation.misconception;
      for (const q of [...c.state.quizzes].reverse().filter((x) => x.topicId === rec.id)) {
        const a = [...q.answers].reverse().find((x) => x.misconception);
        const text = a && c.state.questions.find((x) => x.id === a.questionId)?.text;
        if (text) { misconception = text; break; }
      }
    }
    const body: Remediation = { topicId: rec.id, ...rec.remediation, misconception, requizLevel: progress.level };
    return HttpResponse.json(body);
  })),
];
