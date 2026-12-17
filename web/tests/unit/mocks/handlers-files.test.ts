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
    expect(r.rejected[0].reason).toBe('This file has 410 pages/slides, but this subject only has room for 300 more (limit 300).');
  });
  it('says the subject is full only when it is full, otherwise how much room is left', async () => {
    const sub = await api.createSubject({ name: 'New', examDate: null, examType: null });
    expect((await raw(sub.id, [sized('a.pdf', 20 * MB)])).status).toBe(201); // 205 pages
    const room = await (await raw(sub.id, [sized('b.pdf', 20 * MB)])).json();
    expect(room.rejected[0].reason).toBe('This file has 205 pages/slides, but this subject only has room for 95 more (limit 300).');
    expect((await raw(sub.id, [sized('c.pdf', 9.2 * MB)])).status).toBe(201); // 95 pages: exactly full
    const full = await (await raw(sub.id, [sized('d.pdf', 20 * MB)])).json();
    expect(full.rejected[0].reason).toBe('This subject has reached 300 pages/slides.');
  });
  it('fails an old .ppt/.doc with "legacy" in its name with an honest message', async () => {
    const sub = await api.createSubject({ name: 'New', examDate: null, examType: null });
    await raw(sub.id, [sized('legacy-notes.doc', 1000), sized('legacy-deck.ppt', 1000), sized('fine.doc', 1000)]);
    advance(30);
    const files = await api.listFiles(sub.id);
    const msg = 'This is an older .ppt/.doc file. Save it as .pptx/.docx and upload it again.';
    expect(files.filter((f) => f.stage === 'failed').map((f) => f.error)).toEqual([msg, msg]);
    expect(files.find((f) => f.name === 'fine.doc')!.stage).toBe('done');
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

  it('accepts a 1 MB pdf on the seed subject', async () => {
    const res = await raw('sub_os', [sized('extra.pdf', MB)]);
    expect(res.status).toBe(201);
    expect((await res.json()).accepted).toHaveLength(1);
  });
  it('rejects the 31st file', async () => {
    const sub = await api.createSubject({ name: 'Many', examDate: null, examType: null });
    for (let i = 0; i < 30; i++) expect((await raw(sub.id, [sized(`n${i}.txt`, 10)])).status).toBe(201);
    const res = await raw(sub.id, [sized('n30.txt', 10)]);
    expect(res.status).toBe(207);
    expect((await res.json()).rejected[0].reason).toBe('A subject can hold up to 30 files.');
  });
  it('accepts exactly 50 MB and rejects 50 MB + 1', async () => {
    const sub = await api.createSubject({ name: 'Big', examDate: null, examType: null });
    expect((await raw(sub.id, [sized('a.png', 50 * MB)])).status).toBe(201);
    const res = await raw(sub.id, [sized('b.png', 50 * MB + 1)]);
    expect(res.status).toBe(207);
    expect((await res.json()).rejected[0].reason).toMatch(/over 50 MB/);
  });
  it('does not count failed files toward the page cap', async () => {
    const sub = await api.createSubject({ name: 'Cap', examDate: null, examType: null });
    await raw(sub.id, [sized('corrupt.pdf', 29 * MB)]); // ~297 pages, will fail
    advance(10);
    await api.listFiles(sub.id);
    expect((await raw(sub.id, [sized('ok.pdf', 20 * MB)])).status).toBe(201);
  });
  it('409s when retrying a file that has not failed', async () => {
    const files = await api.listFiles('sub_os');
    const e = await api.retryFile(files[0].id).catch((x) => x);
    expect(e.status).toBe(409);
    expect(e.message).toBe('Only failed files can be retried.');
  });
});
