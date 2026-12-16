// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { api, setTokenGetter } from '@/lib/api/client';
import { advance, setupMockApi } from './_server';

setupMockApi();
const as = (u: string) => setTokenGetter(async () => `demo.${u}`);

describe('two-user isolation', () => {
  it("user B gets 404 on user A's subject, topic, quiz and plan", async () => {
    as('A');
    const sub = await api.createSubject({ name: 'Private', examDate: null, examType: null });
    const form = new FormData();
    form.append('file', new File([new Uint8Array(1000)], 'n.pdf')); form.append('role', 'material');
    await fetch(`http://localhost/api/subjects/${sub.id}/files`, { method: 'POST', headers: { Authorization: 'Bearer demo.A' }, body: form });
    advance(30);
    const topic = (await api.listTopics(sub.id)).topics[0];
    const quiz = await api.startQuiz(topic.id, 'quiz');
    const plan = await api.createPlan(sub.id, 60);

    as('B');
    for (const call of [
      () => api.getSubject(sub.id), () => api.listTopics(sub.id), () => api.getTopic(topic.id),
      () => api.getQuiz(quiz.id), () => api.startQuiz(topic.id, 'quiz'), () => api.getPlan(sub.id),
      () => api.updatePlan(plan.id, { steps: [], order: plan.steps.map((s) => s.id) }),
    ]) {
      const e = await call().catch((x) => x);
      expect(e.status).toBe(404);
    }
  });
  it("deleting A's subject does not touch B's", async () => {
    as('A');
    await api.deleteSubject('sub_os');
    expect(await api.listSubjects()).toHaveLength(0);
    as('B');
    expect(await api.listSubjects()).toHaveLength(1);
    expect((await api.listTopics('sub_os')).topics.length).toBe(18);
  });
});
