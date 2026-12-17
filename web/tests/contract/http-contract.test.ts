// @vitest-environment node
/**
 * Contract probe: drives every `api` client method against a live backend and checks each response's
 * key set against web/src/lib/api/types.ts. Runs only when AURA_BACKEND_URL is set, e.g.
 *   AURA_BACKEND_URL=http://localhost:8000 npm run test:contract
 * The backend must run with ALLOW_DEMO_AUTH=true and SEED_DEMO_SUBJECT=true.
 */
import { crc32 } from 'node:zlib';
import { describe, expect, it, beforeAll } from 'vitest';
import { api, ApiError, setTokenGetter } from '@/lib/api/client';
import { resolveApiUrl } from '@/lib/api/url';
import type {
  AnswerRecord, AnswerResult, Plan, PlanStep, QuizQuestion, QuizSession, Remediation, Source, Subject,
  SubjectFile, TopicDetail, TopicSummary, TopicsResponse, Unit, Usage, WrittenQuestion, WrittenResult,
} from '@/lib/api/types';
import type { TopicProgress } from '@/lib/learning/rules';

const BACKEND = process.env.AURA_BACKEND_URL;

// ---- tiny runtime shape checkers (a key-set comparison plus primitive types) ----
type Check = (v: unknown, path: string) => void;
const fail = (path: string, msg: string): never => { throw new Error(`${path}: ${msg}`); };
const str: Check = (v, p) => { if (typeof v !== 'string') fail(p, `expected string, got ${JSON.stringify(v)}`); };
const num: Check = (v, p) => { if (typeof v !== 'number' || Number.isNaN(v)) fail(p, `expected number, got ${JSON.stringify(v)}`); };
const bool: Check = (v, p) => { if (typeof v !== 'boolean') fail(p, `expected boolean, got ${JSON.stringify(v)}`); };
const lit = (...vals: unknown[]): Check => (v, p) => { if (!vals.includes(v)) fail(p, `expected one of ${JSON.stringify(vals)}, got ${JSON.stringify(v)}`); };
const nullable = (c: Check): Check => (v, p) => { if (v !== null) c(v, p); };
const arr = (c: Check): Check => (v, p) => {
  if (!Array.isArray(v)) fail(p, 'expected array');
  (v as unknown[]).forEach((x, i) => c(x, `${p}[${i}]`));
};
const tuple = (n: number, c: Check): Check => (v, p) => { arr(c)(v, p); if ((v as unknown[]).length !== n) fail(p, `expected ${n} items`); };
/** `Spec<T>` forces a check for every key of T at compile time; the runtime check forbids extra keys. */
type Spec<T> = { [K in keyof Required<T>]: Check };
const obj = <T>(spec: Spec<T>, optional: (keyof T)[] = []): Check => (v, p) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(p, `expected object, got ${JSON.stringify(v)}`);
  const rec = v as Record<string, unknown>;
  const want = Object.keys(spec);
  const got = Object.keys(rec);
  const missing = want.filter((k) => !got.includes(k) && !(optional as string[]).includes(k));
  const extra = got.filter((k) => !want.includes(k));
  if (missing.length || extra.length) fail(p, `key mismatch, missing [${missing}] extra [${extra}]`);
  for (const k of want) if (k in rec) (spec as Record<string, Check>)[k](rec[k], `${p}.${k}`);
};
const validate = (c: Check, v: unknown, name: string) => c(v, name);

const bloom = lit(1, 2, 3, 4, 5, 6);
const confidence = lit(1, 2, 3, 4, 5);
const progress = obj<TopicProgress>({
  level: bloom, streakCorrect: num, streakWrong: num, unresolvedMisconception: bool, answered: num, complete: bool,
});
const sourceRef = nullable(obj<{ sourceId: string; label: string }>({ sourceId: str, label: str }));
const subjectFile = obj<SubjectFile>({
  id: str, subjectId: str, name: str, sizeBytes: num, role: lit('material', 'past_paper', 'syllabus'),
  kind: lit('pdf', 'pptx', 'docx', 'txt', 'image'), pages: num,
  stage: lit('queued', 'extracting', 'ocr', 'diagrams', 'done', 'failed'),
  progress: nullable(obj<{ done: number; total: number }>({ done: num, total: num })),
  detail: str, error: nullable(str), createdAt: str,
});
const subject = obj<Subject>({
  id: str, name: str, examDate: nullable(str), examType: nullable(str), createdAt: str,
  counts: obj<Subject['counts']>({ strong: num, weak: num, inProgress: num, notTested: num, topics: num }),
  files: obj<Subject['files']>({ total: num, processing: num, failed: num, pages: num }),
  nextAction: nullable(str),
});
const topicStatus = lit('not_tested', 'weak', 'in_progress', 'strong');
const topicSummaryFields: Spec<TopicSummary> = {
  id: str, subjectId: str, title: str, priority: lit('high', 'medium', 'low'), unitId: nullable(str),
  fileCount: num, pastPaperCount: num, progress, status: topicStatus,
};
const topicsResponse = obj<TopicsResponse>({
  topics: arr(obj<TopicSummary>(topicSummaryFields)),
  units: arr(obj<Unit>({ id: str, name: str, order: num })),
  missingSyllabusTopics: arr(obj<{ unitId: string; title: string }>({ unitId: str, title: str })),
  rankingVersion: num,
});
const topicDetail = obj<TopicDetail>({
  ...topicSummaryFields,
  notes: arr(obj<TopicDetail['notes'][number]>({ html: str, source: sourceRef })),
  definitions: arr(obj<TopicDetail['definitions'][number]>({ term: str, text: str, source: sourceRef })),
  howItsAsked: nullable(str),
  pastPaperQuestions: arr(obj<TopicDetail['pastPaperQuestions'][number]>({ paper: str, year: nullable(str), text: str, marks: nullable(num) })),
  sources: arr(obj<{ sourceId: string; label: string }>({ sourceId: str, label: str })),
});
const source = obj<Source>({ id: str, fileName: str, locator: str, imageUrl: str, caption: nullable(str) });
const question = obj<QuizQuestion>({ id: str, level: bloom, text: str, options: tuple(4, str) });
const record = obj<AnswerRecord>({ questionId: str, optionIndex: num, confidence, correct: bool, misconception: bool });
const quizSession = obj<QuizSession>({
  id: str, topicId: str, mode: lit('quiz', 'placement'), total: num, index: num, current: nullable(question),
  answers: arr(record), progress, finished: bool,
  summary: nullable(obj<NonNullable<QuizSession['summary']>>({ startLevel: bloom, endLevel: bloom, misconceptions: num, writtenAvailable: bool })),
});
const answerResult = obj<AnswerResult>({
  record, correctIndex: num, explanation: str, source: sourceRef, progress, levelChanged: nullable(lit('up', 'down')), session: quizSession,
});
const writtenResult = obj<WrittenResult>({ score: num, passed: bool, feedback: str, progress });
const writtenQuestion = obj<WrittenQuestion>(
  { id: str, topicId: str, level: lit(5, 6), prompt: str, hint: str, result: nullable(writtenResult) }, ['result'],
);
const remediation = obj<Remediation>({
  topicId: str, severity: lit('critical', 'weak', 'moderate'), explanation: str, misconception: nullable(str),
  steps: arr(obj<Remediation['steps'][number]>({ id: str, title: str, description: str })), requizLevel: bloom,
});
const plan = obj<Plan>({
  id: str, subjectId: str, minutes: num, createdAt: str,
  steps: arr(obj<PlanStep>({ id: str, topicId: str, title: str, minutes: num, label: str, done: bool })),
});
const usage = obj<Usage>({
  subjects: num, askToday: num,
  limits: obj<Usage['limits']>({ subjects: num, filesPerSubject: num, pagesPerSubject: num, fileSizeBytes: num, askPerDay: num }),
});

// ---- fixtures ----
/** Minimal stored (uncompressed) zip, enough for a valid .docx. */
function zip(entries: Record<string, string>): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (n: number) => [n & 255, (n >> 8) & 255];
  const u32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  for (const [name, text] of Object.entries(entries)) {
    const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const common = [...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nm.length), ...u16(0)];
    const local = Uint8Array.from([0x50, 0x4b, 3, 4, ...common, ...nm, ...data]);
    central.push(Uint8Array.from([0x50, 0x4b, 1, 2, ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nm]));
    chunks.push(local);
    offset += local.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const n = Object.keys(entries).length;
  const end = Uint8Array.from([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(n), ...u16(n), ...u32(cdSize), ...u32(offset), 0, 0]);
  const all = [...chunks, ...central, end];
  const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
  let pos = 0;
  for (const c of all) { out.set(c, pos); pos += c.length; }
  return out;
}
const docx = (paras: string[]) => zip({
  '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/document.xml': `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.map((t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`,
});

const TXT = [
  'Process Scheduling', 'A scheduler decides which process runs on the CPU next. Round robin gives each process a fixed time quantum. Shortest job first minimises average waiting time but can starve long jobs.',
  'Deadlocks', 'A deadlock happens when processes wait on each other forever. The four Coffman conditions are mutual exclusion, hold and wait, no preemption and circular wait. Breaking any one prevents deadlock.',
  'Memory Management', 'Paging splits memory into fixed size frames. A page table maps virtual pages to physical frames. A TLB caches recent translations to speed up access.',
].join('\n\n');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T>, ok: (v: T) => boolean, what: string, ms = 60_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (ok(v)) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(500);
  }
}
const errOf = async (p: Promise<unknown>) => (await p.then(() => null, (e) => e)) as ApiError | null;

describe.skipIf(!BACKEND)('http contract against the live backend', () => {
  const userId = `contract-${Math.random().toString(36).slice(2, 10)}`;
  let seeded: Subject;
  let created: Subject;
  let topic: TopicSummary;

  beforeAll(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = `${BACKEND!.replace(/\/$/, '')}/api`;
    setTokenGetter(async () => `demo.${userId}`);
  });

  it('usage, subjects', async () => {
    validate(usage, await api.usage(), 'usage');
    const list = await api.listSubjects();
    validate(arr(subject), list, 'subjects');
    seeded = list.find((s) => s.name === 'Operating Systems')!;
    expect(seeded, 'seeded Operating Systems subject').toBeTruthy();
    validate(subject, await api.getSubject(seeded.id), 'subject');
    created = await api.createSubject({ name: 'Contract probe', examDate: '2027-01-15', examType: 'Final' });
    validate(subject, created, 'createSubject');
    const upd = await api.updateSubject(created.id, { name: 'Contract probe 2' });
    validate(subject, upd, 'updateSubject');
    expect(upd.name).toBe('Contract probe 2');
    const e = await errOf(api.createSubject({ name: '  ', examDate: null, examType: null }));
    expect(e).toMatchObject({ status: 400, code: 'invalid' });
    const nf = await errOf(api.getSubject('nope'));
    expect(nf).toMatchObject({ status: 404, code: 'not_found' });
  });

  it('uploads .txt and .docx and polls to done', async () => {
    const txt = new File([TXT], 'scheduling.txt', { type: 'text/plain' });
    const dx = new File([docx(['Virtual memory', 'Virtual memory lets a process use more memory than is physically installed by swapping pages to disk.']) as BlobPart], 'virtual.docx');
    const bad = new File(['x'], 'malware.exe');
    const res = await api.uploadFiles(created.id, [{ file: txt, role: 'material' }, { file: dx, role: 'material' }, { file: bad, role: 'material' }]);
    validate(obj<typeof res>({ accepted: arr(subjectFile), rejected: arr(obj<{ name: string; reason: string }>({ name: str, reason: str })) }), res, 'upload');
    expect(res.accepted).toHaveLength(2);
    expect(res.rejected).toEqual([expect.objectContaining({ name: 'malware.exe' })]);
    const files = await until(() => api.listFiles(created.id), (fs) => fs.length === 2 && fs.every((f) => f.stage === 'done' || f.stage === 'failed'), 'files done');
    validate(arr(subjectFile), files, 'files');
    expect(files.map((f) => f.stage)).toEqual(['done', 'done']);
    expect(await api.retryFile(files[0].id).catch((e) => e)).toMatchObject({ status: 409, code: 'invalid', message: 'Only failed files can be retried.' });
    const broken = await api.uploadFiles(created.id, [{ file: new File(['not a pdf at all'.repeat(50)], 'broken.pdf'), role: 'material' }]);
    const failed = await until(() => api.listFiles(created.id), (fs) => fs.some((f) => f.id === broken.accepted[0].id && f.stage === 'failed'), 'broken fails');
    const retried = await api.retryFile(failed.find((f) => f.stage === 'failed')!.id);
    validate(subjectFile, retried, 'retryFile');
    await until(() => api.listFiles(created.id), (fs) => fs.every((f) => f.stage === 'done' || f.stage === 'failed'), 'retry done');
    await api.deleteFile(retried.id);
    const t = await api.listTopics(created.id);
    validate(topicsResponse, t, 'uploaded topics');
    expect(t.topics.length).toBeGreaterThan(0);
    await api.deleteFile(files[1].id);
    expect(await api.listFiles(created.id)).toHaveLength(1);
  });

  it('topics, topic, source and image', async () => {
    const t = await api.listTopics(seeded.id);
    validate(topicsResponse, t, 'topics');
    expect(t.topics.length).toBeGreaterThan(5);
    topic = t.topics.find((x) => x.title.includes('Paging')) ?? t.topics[0];
    const detail = await api.getTopic(topic.id);
    validate(topicDetail, detail, 'topic');
    const ref = detail.sources[0] ?? detail.notes.find((n) => n.source)?.source;
    expect(ref, 'topic has a source').toBeTruthy();
    const src = await api.getSource(ref!.sourceId);
    validate(source, src, 'source');
    const url = resolveApiUrl(src.imageUrl);
    expect(url.startsWith(BACKEND!.replace(/\/$/, ''))).toBe(true);
    const img = await fetch(url);
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type') ?? '').toMatch(/^image\//);
    expect((await img.arrayBuffer()).byteLength).toBeGreaterThan(0);
  });

  it('quiz to the end, then the 409 mode conflict', async () => {
    let s = await api.startQuiz(topic.id, 'quiz');
    validate(quizSession, s, 'startQuiz');
    expect(s.mode).toBe('quiz');
    expect((await api.startQuiz(topic.id, 'quiz')).id).toBe(s.id); // same mode resumes
    const conflict = await errOf(api.startQuiz(topic.id, 'placement'));
    expect(conflict).toMatchObject({ status: 409, code: 'invalid' });
    validate(quizSession, await api.getQuiz(s.id), 'getQuiz');
    const active = await api.activeQuiz(topic.id);
    expect(active?.id).toBe(s.id);
    validate(quizSession, active, 'activeQuiz');
    let guard = 0;
    while (!s.finished && guard++ < 40) {
      const q = s.current!;
      const r = await api.answer(s.id, { questionId: q.id, optionIndex: 0, confidence: 3 });
      validate(answerResult, r, 'answer');
      s = r.session;
    }
    expect(s.finished).toBe(true);
    expect(s.current).toBeNull();
    validate(quizSession, s, 'finished quiz');
    expect(s.summary).not.toBeNull();
    expect(await api.activeQuiz(topic.id)).toBeNull();
    const bad = await errOf(api.answer(s.id, { questionId: 'nope', optionIndex: 0, confidence: 3 }));
    expect(bad).toMatchObject({ status: 400, code: 'invalid' });
  });

  it('placement, written (409 below level 5), remediation', async () => {
    const t = (await api.listTopics(seeded.id)).topics.filter((x) => x.id !== topic.id);
    const fresh = t.find((x) => x.status === 'not_tested') ?? t[0];
    let p = await api.startQuiz(fresh.id, 'placement');
    validate(quizSession, p, 'placement');
    expect(p.mode).toBe('placement');
    const conflict = await errOf(api.startQuiz(fresh.id, 'quiz'));
    expect(conflict).toMatchObject({ status: 409, code: 'invalid' });
    let guard = 0;
    while (!p.finished && guard++ < 20) {
      p = (await api.answer(p.id, { questionId: p.current!.id, optionIndex: 1, confidence: 2 })).session;
    }
    expect(p.finished).toBe(true);
    const w = await errOf(api.startWritten(fresh.id));
    expect(w).toMatchObject({ status: 409, code: 'invalid' });
    validate(remediation, await api.remediation(fresh.id), 'remediation');
  });

  it('written question once a topic reaches level 5, and its answer', async () => {
    // Learn correct options as we go (an answered question reveals correctIndex), then climb a level-4 topic.
    const all = (await api.listTopics(seeded.id)).topics;
    const target = all.find((x) => x.progress.level === 4 && x.id !== topic.id) ?? all.find((x) => x.progress.level >= 4)!;
    const known = new Map<string, number>();
    let level = target.progress.level as number;
    for (let round = 0; round < 12 && level < 5; round++) {
      let s = await api.startQuiz(target.id, 'quiz');
      while (!s.finished && level < 5) {
        const q = s.current!;
        const r = await api.answer(s.id, { questionId: q.id, optionIndex: known.get(q.id) ?? 0, confidence: 5 });
        known.set(q.id, r.correctIndex);
        level = r.progress.level;
        s = r.session;
      }
    }
    expect(level, 'topic reached level 5 through quiz answers').toBeGreaterThanOrEqual(5);
    const wq = await api.startWritten(target.id);
    validate(writtenQuestion, wq, 'startWritten');
    validate(writtenQuestion, await api.getWritten(wq.id), 'getWritten');
    const res = await api.submitWritten(wq.id, 'A deadlock needs mutual exclusion, hold and wait, no preemption and circular wait. Detection builds a wait-for graph and looks for cycles; recovery kills or rolls back processes.');
    validate(writtenResult, res, 'submitWritten');
    const after = await api.getWritten(wq.id);
    validate(writtenQuestion, after, 'getWritten after');
    expect(after.result).toEqual(res);
  });

  it('plan create, patch, get', async () => {
    expect(await api.getPlan(seeded.id)).toBeNull();
    const p = await api.createPlan(seeded.id, 120);
    validate(plan, p, 'createPlan');
    expect(p.steps.length).toBeGreaterThan(0);
    const order = [...p.steps.map((s) => s.id)].reverse();
    const patched = await api.updatePlan(p.id, { steps: p.steps.map((s, i) => ({ id: s.id, done: i === 0 })), order });
    validate(plan, patched, 'updatePlan');
    expect(patched.steps.map((s) => s.id)).toEqual(order);
    const got = await api.getPlan(seeded.id);
    validate(plan, got, 'getPlan');
    expect(got!.id).toBe(p.id);
    const bad = await errOf(api.updatePlan(p.id, { steps: [], order: ['x'] }));
    expect(bad).toMatchObject({ status: 400, code: 'invalid' });
  });

  it('ask streams text and reports the source', async () => {
    let text = '';
    const r = await api.ask(topic.id, { question: 'What is a page table?', strict: true }, (c) => { text += c; });
    expect(r.source).toBe('document');
    expect(text.length).toBeGreaterThan(0);
    const e = await errOf(api.ask(topic.id, { question: '  ', strict: false }, () => {}));
    expect(e).toMatchObject({ status: 400, code: 'invalid' });
    validate(usage, await api.usage(), 'usage after ask');
    expect((await api.usage()).askToday).toBeGreaterThanOrEqual(1);
  });

  it('unauthorised without a token', async () => {
    setTokenGetter(async () => null);
    expect(await errOf(api.usage())).toMatchObject({ status: 401, code: 'unauthorized' });
    setTokenGetter(async () => `demo.${userId}`);
  });

  it('deletes a subject and the account', async () => {
    await api.deleteSubject(created.id);
    expect(await errOf(api.getSubject(created.id))).toMatchObject({ status: 404 });
    await api.deleteAccount();
    const u = await api.usage(); // the demo subject is re-seeded for a "new" user
    expect(u.subjects).toBe(1);
  });
});
