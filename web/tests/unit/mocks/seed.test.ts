import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { seedUserState, templateTopicsFor, SEED_SUBJECT_ID } from '@/mocks/seed';
import { topicStatus } from '@/lib/learning/rules';

const s = seedUserState('u1', new Date('2026-12-16T10:00:00Z'));
const byTitle = (t: string) => s.topics.find((x) => x.title.startsWith(t))!;

describe('seed', () => {
  it('has 18 topics split 6/7/5', () => {
    expect(s.topics).toHaveLength(18);
    const n = (p: string) => s.topics.filter((t) => t.priority === p).length;
    expect([n('high'), n('medium'), n('low')]).toEqual([6, 7, 5]);
  });
  it('has full question pools and written prompts per topic', () => {
    for (const t of s.topics) {
      for (const l of [1, 2, 3, 4]) expect(s.questions.filter((q) => q.topicId === t.id && q.level === l).length).toBeGreaterThanOrEqual(3);
      expect(s.written.filter((w) => w.topicId === t.id).map((w) => w.level).sort()).toEqual([5, 6]);
      expect(t.notes.length).toBeGreaterThanOrEqual(4);
      expect(t.definitions).toHaveLength(2);
      expect(t.remediation.steps.length).toBeGreaterThan(0);
    }
    for (const q of s.questions) expect([0, 1, 2, 3]).toContain(q.correctIndex);
  });
  it('references only existing sources and image files', () => {
    const ids = new Set(s.sources.map((x) => x.id));
    for (const t of s.topics) for (const n of [...t.notes, ...t.definitions]) if (n.source) expect(ids.has(n.source.sourceId)).toBe(true);
    for (const q of s.questions) if (q.source) expect(ids.has(q.source.sourceId)).toBe(true);
    for (const src of s.sources) expect(fs.existsSync(path.join(process.cwd(), 'public', src.imageUrl))).toBe(true);
    expect(fs.readdirSync(path.join(process.cwd(), 'public/mock/slides')).length).toBeGreaterThanOrEqual(8);
  });
  it('matches the pre-set progress (exactly two weak topics)', () => {
    const st = (t: string) => topicStatus(s.progress[byTitle(t).id]);
    expect(st('CPU Scheduling')).toBe('weak');
    expect(s.progress[byTitle('CPU Scheduling').id]).toMatchObject({ level: 2, unresolvedMisconception: true });
    expect(s.progress[byTitle('Deadlocks').id].level).toBe(4);
    expect(s.progress[byTitle('Paging').id].answered).toBe(0);
    expect(s.progress[byTitle('Process Synchronization').id]).toMatchObject({ level: 1 });
    expect(s.progress[byTitle('File System Implementation').id].level).toBe(3);
    const weak = s.topics.filter((t) => topicStatus(s.progress[t.id]) === 'weak');
    expect(weak).toHaveLength(2);
  });
  it('has files, units, missing entry and the mockup question', () => {
    expect(s.files).toHaveLength(18);
    expect(s.files.filter((f) => f.stage === 'failed').map((f) => f.name)).toEqual(['Lab-manual-scan.pdf']);
    expect(s.units).toHaveLength(5);
    expect(s.missing[0].title).toBe('Disk scheduling (Unit 5)');
    const rr = s.questions.find((q) => q.text.startsWith('In Round Robin, what happens when the time quantum'))!;
    expect(rr.options[rr.correctIndex]).toMatch(/FCFS/);
    expect(rr.source?.label).toBe('L3 · s14');
  });
  it('templateTopicsFor gives fresh ids', () => {
    const t = templateTopicsFor('sub_x', 'Networks');
    expect(t.topics).toHaveLength(18);
    expect(t.topics.every((x) => x.subjectId === 'sub_x' && !s.topics.some((o) => o.id === x.id))).toBe(true);
    expect(SEED_SUBJECT_ID).toBe('sub_os');
  });
});
