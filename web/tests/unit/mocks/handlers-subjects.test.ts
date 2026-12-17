import { describe, expect, it } from 'vitest';
import { api, ApiError, setTokenGetter } from '@/lib/api/client';
import { setupMockApi } from './_server';

setupMockApi();

describe('subjects handlers', () => {
  it('rejects requests with no token', async () => {
    setTokenGetter(async () => null);
    const e = await api.listSubjects().catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(401);
  });
  it('lists the seeded subject with weak topics', async () => {
    const list = await api.listSubjects();
    expect(list).toHaveLength(1);
    expect(list[0].counts.weak).toBeGreaterThanOrEqual(2);
    expect(list[0].nextAction).toMatch(/weak topics/);
    expect((await api.usage()).subjects).toBe(1);
  });
  it('requires a name', async () => {
    const e = await api.createSubject({ name: ' ', examDate: null, examType: null }).catch((x) => x);
    expect(e.status).toBe(400);
    expect(e.message).toBe('Give your subject a name.');
  });
  it('caps subjects at 10', async () => {
    for (let i = 0; i < 9; i++) await api.createSubject({ name: `S${i}`, examDate: null, examType: null });
    const e = await api.createSubject({ name: 'one too many', examDate: null, examType: null }).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(429);
    expect(e.code).toBe('limit_reached');
  });
  it('deletes with cascade', async () => {
    await api.deleteSubject('sub_os');
    expect(await api.listSubjects()).toHaveLength(0);
    const e = await api.listTopics('sub_os').catch((x) => x);
    expect(e.status).toBe(404);
    const t = await api.getTopic('top_paging').catch((x) => x);
    expect(t.status).toBe(404);
  });
  it('sorts by exam date, nulls last', async () => {
    const a = await api.createSubject({ name: 'No date', examDate: null, examType: null });
    const list = await api.listSubjects();
    expect(list[0].id).toBe('sub_os');
    expect(list[1].id).toBe(a.id);
  });
});
