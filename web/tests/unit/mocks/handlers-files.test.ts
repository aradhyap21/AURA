// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api/client';
import { advance, BASE, setupMockApi } from './_server';

setupMockApi();
const sized = (name: string, size: number) => new File([new Uint8Array(size)], name);
const MB = 1024 * 1024;
const raw = async (subjectId: string, items: File[]) => {
  const form = new FormData();
  for (const f of items) { form.append('file', f); form.append('role', 'material'); }
  return fetch(`http://localhost/api/subjects/${subjectId}/files`, { method: 'POST', headers: { Authorization: 'Bearer demo.u1' }, body: form });
};

describe('files handlers', () => {
  it('returns 207 with friendly rejections and still accepts the good file', async () => {
    const sub = await api.createSubject({ name: 'New', examDate: null, examType: null });
    const res = await raw(sub.id, [sized('ok.pdf', MB), sized('bad.exe', 10), sized('big.pdf', 51 * MB)]);
    expect(res.status).toBe(207);
    const body = await res.json();
    expect(body.accepted).toHaveLength(1);
    expect(body.accepted[0].pages).toBe(11);
    expect(body.rejected).toEqual([
      { name: 'bad.exe', reason: "AURA can't read this file type yet. Use PDF, PowerPoint, Word, text or JPG/PNG." },
      { name: 'big.pdf', reason: 'This file is over 50 MB. Try splitting it or exporting a smaller PDF.' },
    ]);
  });
  it('returns 201 when all files are accepted', async () => {
    const sub = await api.createSubject({ name: 'New', examDate: null, examType: null });
    expect((await raw(sub.id, [sized('a.txt', 100)])).status).toBe(201);
  });
  it('rejects uploads over the page cap', async () => {
    const sub = await api.createSubject({ name: 'New', examDate: null, examType: null });
    const r = await (await raw(sub.id, [sized('huge.pdf', 40 * MB)])).json();
    expect(r.rejected[0].reason).toBe('This subject has reached 300 pages/slides.');
  });
  it('creates topics only once a material file is done', async () => {
    const sub = await api.createSubject({ name: 'New', examDate: null, examType: null });
    await raw(sub.id, [sized('notes.pdf', MB)]);
    expect((await api.listTopics(sub.id)).topics).toHaveLength(0);
    expect((await api.getSubject(sub.id)).files.processing).toBe(1);
    advance(30);
    const t = await api.listTopics(sub.id);
    expect(t.topics).toHaveLength(18);
    expect(t.rankingVersion).toBe(1);
    expect((await api.listFiles(sub.id))[0].stage).toBe('done');
    expect(t.topics[0].priority).toBe('high');
  });
  it('bumps rankingVersion when a later file finishes', async () => {
    const sub = await api.createSubject({ name: 'New', examDate: null, examType: null });
    await raw(sub.id, [sized('notes.pdf', MB)]);
    advance(30);
    const before = (await api.listTopics(sub.id)).rankingVersion;
    await raw(sub.id, [sized('extra.pdf', MB)]);
    expect((await api.listTopics(sub.id)).rankingVersion).toBe(before);
    advance(60);
    expect((await api.listTopics(sub.id)).rankingVersion).toBe(before + 1);
  });
  it('retries a failed corrupt file', async () => {
    const sub = await api.createSubject({ name: 'New', examDate: null, examType: null });
    const { accepted } = await (await raw(sub.id, [sized('corrupt.pdf', MB)])).json();
    advance(10);
    expect((await api.listFiles(sub.id))[0].stage).toBe('failed');
    const retried = await api.retryFile(accepted[0].id);
    expect(retried.stage).toBe('queued');
    expect(retried.name).not.toMatch(/corrupt/);
    advance(40);
    expect((await api.listFiles(sub.id))[0].stage).toBe('done');
    void BASE;
  });
  it('hides other users data: unknown ids are 404', async () => {
    const e = await api.retryFile('nope').catch((x) => x);
    expect(e.status).toBe(404);
  });
});
