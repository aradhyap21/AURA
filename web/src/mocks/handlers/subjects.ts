import { http, HttpResponse } from 'msw';
import type { Subject } from '@/lib/api/types';
import { LIMITS, rejectionMessage } from '@/lib/learning/limits';
import { initialProgress, topicStatus } from '@/lib/learning/rules';
import type { UserState } from '../db';
import { errorResponse, notFound, now, ownedSubject, withUser } from './context';

export function viewSubject(s: UserState, sub: UserState['subjects'][number]): Subject {
  const counts = { strong: 0, weak: 0, inProgress: 0, notTested: 0, topics: 0 };
  for (const t of s.topics.filter((x) => x.subjectId === sub.id)) {
    counts.topics += 1;
    const st = topicStatus(s.progress[t.id] ?? initialProgress());
    if (st === 'strong') counts.strong += 1;
    else if (st === 'weak') counts.weak += 1;
    else if (st === 'in_progress') counts.inProgress += 1;
    else counts.notTested += 1;
  }
  const files = s.files.filter((f) => f.subjectId === sub.id);
  const nextAction = counts.weak > 0 ? `${counts.weak} weak topic${counts.weak === 1 ? '' : 's'}`
    : counts.notTested > 0 ? `${counts.notTested} topic${counts.notTested === 1 ? '' : 's'} not tested` : null;
  return {
    ...sub, counts, nextAction,
    files: {
      total: files.length,
      processing: files.filter((f) => f.stage !== 'done' && f.stage !== 'failed').length,
      failed: files.filter((f) => f.stage === 'failed').length,
      pages: files.reduce((n, f) => n + f.pages, 0),
    },
  };
}

export function removeSubject(s: UserState, id: string): void {
  const topicIds = new Set(s.topics.filter((t) => t.subjectId === id).map((t) => t.id));
  const sourceIds = new Set(s.topics.filter((t) => t.subjectId === id).flatMap((t) => t.sources.map((r) => r.sourceId)));
  s.subjects = s.subjects.filter((x) => x.id !== id);
  s.files = s.files.filter((f) => f.subjectId !== id);
  s.topics = s.topics.filter((t) => t.subjectId !== id);
  s.units = s.units.filter((u) => u.subjectId !== id);
  s.missing = s.missing.filter((m) => m.subjectId !== id);
  s.sources = s.sources.filter((x) => !sourceIds.has(x.id));
  s.questions = s.questions.filter((q) => !topicIds.has(q.topicId));
  s.written = s.written.filter((w) => !topicIds.has(w.topicId));
  s.quizzes = s.quizzes.filter((q) => !topicIds.has(q.topicId));
  s.writtenSessions = s.writtenSessions.filter((w) => !topicIds.has(w.topicId));
  s.plans = s.plans.filter((p) => p.subjectId !== id);
  for (const t of topicIds) delete s.progress[t];
  delete s.rankingVersion[id];
}

interface SubjectBody { name?: unknown; examDate?: unknown; examType?: unknown }
const strOrNull = (v: unknown) => (typeof v === 'string' && v ? v : null);
let counter = 0;

export const subjectHandlers = [
  http.get('*/api/subjects', withUser((c) => {
    const list = c.state.subjects.map((x) => viewSubject(c.state, x));
    list.sort((a, b) => {
      if (a.examDate === b.examDate) return 0;
      if (a.examDate === null) return 1;
      if (b.examDate === null) return -1;
      return a.examDate.localeCompare(b.examDate);
    });
    return HttpResponse.json(list);
  })),

  http.post('*/api/subjects', withUser(async (c) => {
    const b = (await c.request.json().catch(() => ({}))) as SubjectBody;
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (!name) return errorResponse(400, 'invalid', 'Give your subject a name.');
    if (c.state.subjects.length >= LIMITS.subjects) {
      return errorResponse(429, 'limit_reached', rejectionMessage('too_many_subjects'), 'too_many_subjects');
    }
    counter += 1;
    const sub = {
      id: `sub_${Math.random().toString(36).slice(2, 8)}${counter}`, name, examDate: strOrNull(b.examDate), examType: strOrNull(b.examType),
      createdAt: now().toISOString(),
    };
    c.state.subjects.push(sub);
    c.state.rankingVersion[sub.id] = 0;
    c.save();
    return HttpResponse.json(viewSubject(c.state, sub), { status: 201 });
  })),

  http.get('*/api/subjects/:id', withUser((c) => {
    const sub = ownedSubject(c, c.params.id);
    return sub ? HttpResponse.json(viewSubject(c.state, sub)) : notFound();
  })),

  http.patch('*/api/subjects/:id', withUser(async (c) => {
    const sub = ownedSubject(c, c.params.id);
    if (!sub) return notFound();
    const b = (await c.request.json().catch(() => ({}))) as SubjectBody;
    if ('name' in b) {
      const name = typeof b.name === 'string' ? b.name.trim() : '';
      if (!name) return errorResponse(400, 'invalid', 'Give your subject a name.');
      sub.name = name;
    }
    if ('examDate' in b) sub.examDate = strOrNull(b.examDate);
    if ('examType' in b) sub.examType = strOrNull(b.examType);
    c.save();
    return HttpResponse.json(viewSubject(c.state, sub));
  })),

  http.delete('*/api/subjects/:id', withUser((c) => {
    if (!ownedSubject(c, c.params.id)) return notFound();
    removeSubject(c.state, c.params.id);
    c.save();
    return new HttpResponse(null, { status: 204 });
  })),
];
