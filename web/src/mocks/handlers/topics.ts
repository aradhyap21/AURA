import { http, HttpResponse } from 'msw';
import type { TopicDetail, TopicsResponse, TopicSummary } from '@/lib/api/types';
import { initialProgress, topicStatus } from '@/lib/learning/rules';
import type { UserState } from '../db';
import { notFound, ownedSubject, withUser } from './context';

const ORDER = { high: 0, medium: 1, low: 2 } as const;

export function topicDetail(s: UserState, id: string): TopicDetail | null {
  const rec = s.topics.find((t) => t.id === id);
  if (!rec) return null;
  const { remediation: _r, ...rest } = rec;
  void _r;
  const progress = s.progress[id] ?? initialProgress();
  return { ...rest, progress, status: topicStatus(progress) };
}

export const topicHandlers = [
  http.get('*/api/subjects/:id/topics', withUser((c) => {
    const sub = ownedSubject(c, c.params.id);
    if (!sub) return notFound();
    const topics = c.state.topics
      .filter((t) => t.subjectId === sub.id)
      .map((t, i) => ({ t, i }))
      .sort((a, b) => ORDER[a.t.priority] - ORDER[b.t.priority] || a.i - b.i)
      .map(({ t }): TopicSummary => {
        const progress = c.state.progress[t.id] ?? initialProgress();
        return {
          id: t.id, subjectId: t.subjectId, title: t.title, priority: t.priority, unitId: t.unitId,
          fileCount: t.fileCount, pastPaperCount: t.pastPaperCount, progress, status: topicStatus(progress),
        };
      });
    const body: TopicsResponse = {
      topics,
      units: c.state.units.filter((u) => u.subjectId === sub.id).map(({ subjectId: _s, ...u }) => (void _s, u)),
      missingSyllabusTopics: c.state.missing.filter((m) => m.subjectId === sub.id).map(({ unitId, title }) => ({ unitId, title })),
      rankingVersion: c.state.rankingVersion[sub.id] ?? 0,
    };
    return HttpResponse.json(body);
  })),

  http.get('*/api/topics/:id', withUser((c) => {
    const d = topicDetail(c.state, c.params.id);
    return d ? HttpResponse.json(d) : notFound();
  })),

  http.get('*/api/sources/:id', withUser((c) => {
    const src = c.state.sources.find((x) => x.id === c.params.id);
    return src ? HttpResponse.json(src) : notFound();
  })),
];
