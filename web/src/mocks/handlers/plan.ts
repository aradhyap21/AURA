import { http, HttpResponse } from 'msw';
import type { Plan, PlanStep } from '@/lib/api/types';
import { buildPlan } from '@/lib/learning/plan';
import { initialProgress, topicStatus } from '@/lib/learning/rules';
import { errorResponse, notFound, now, ownedSubject, withUser } from './context';

export const planHandlers = [
  http.get('*/api/subjects/:id/plan', withUser((c) => {
    if (!ownedSubject(c, c.params.id)) return notFound();
    const plan = c.state.plans.find((p) => p.subjectId === c.params.id);
    return plan ? HttpResponse.json(plan) : new HttpResponse(null, { status: 204 });
  })),

  http.post('*/api/subjects/:id/plan', withUser(async (c) => {
    const sub = ownedSubject(c, c.params.id);
    if (!sub) return notFound();
    const b = (await c.request.json().catch(() => ({}))) as { minutes?: unknown };
    if (typeof b.minutes !== 'number' || !Number.isFinite(b.minutes)) return errorResponse(400, 'invalid', 'Tell us how many minutes you have.');
    const minutes = Math.round(b.minutes); // whole minutes, halves round up
    const topics = c.state.topics.filter((t) => t.subjectId === sub.id);
    const drafts = buildPlan(topics.map((t) => {
      const p = c.state.progress[t.id] ?? initialProgress();
      return { id: t.id, title: t.title, priority: t.priority, status: topicStatus(p), hasMisconception: p.unresolvedMisconception };
    }), minutes);
    const id = `plan_${sub.id}_${Math.random().toString(36).slice(2, 8)}`;
    const steps: PlanStep[] = drafts.map((d, i) => ({
      id: `${id}_s${i + 1}`, topicId: d.topicId, title: topics.find((t) => t.id === d.topicId)!.title,
      minutes: d.minutes, label: d.label, done: false,
    }));
    const plan: Plan = { id, subjectId: sub.id, minutes: Math.min(480, Math.max(15, minutes)), createdAt: now().toISOString(), steps };
    c.state.plans = [...c.state.plans.filter((p) => p.subjectId !== sub.id), plan];
    c.save();
    return HttpResponse.json(plan, { status: 201 });
  })),

  http.patch('*/api/plans/:id', withUser(async (c) => {
    const plan = c.state.plans.find((p) => p.id === c.params.id);
    if (!plan) return notFound();
    const b = (await c.request.json().catch(() => null)) as { steps?: { id: string; done: boolean }[]; order?: string[] } | null;
    const ids = plan.steps.map((s) => s.id);
    const order = b?.order;
    const steps = b?.steps ?? [];
    const bad = errorResponse(400, 'invalid', 'The plan changed. Reload and try again.');
    if (!Array.isArray(order) || order.length !== ids.length || new Set(order).size !== ids.length || !order.every((x) => ids.includes(x))) return bad;
    if (!Array.isArray(steps) || !steps.every((s) => ids.includes(s.id) && typeof s.done === 'boolean')) return bad;
    for (const s of steps) plan.steps.find((x) => x.id === s.id)!.done = s.done;
    plan.steps = order.map((id) => plan.steps.find((s) => s.id === id)!);
    c.save();
    return HttpResponse.json(plan);
  })),
];
