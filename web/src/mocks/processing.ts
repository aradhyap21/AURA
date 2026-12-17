import type { SubjectFile } from '@/lib/api/types';
import { initialProgress } from '@/lib/learning/rules';
import type { UserState } from './db';
import { templateTopicsFor } from './seed';

type Stage = Pick<SubjectFile, 'stage' | 'progress' | 'detail' | 'error'>;
type StageInput = Pick<SubjectFile, 'kind' | 'pages' | 'createdAt' | 'name'>;

const CORRUPT_MESSAGE = "We couldn't open this file. It may be damaged or password-protected.";
const LEGACY_MESSAGE = 'This is an older .ppt/.doc file. Save it as .pptx/.docx and upload it again.';
const isLegacy = (f: StageInput) => /\.(ppt|doc)$/i.test(f.name) && /legacy/i.test(f.name);
const isScan = (f: StageInput) => f.kind === 'image' || (f.kind === 'pdf' && /scan/i.test(f.name));

/** Deterministic processing stage, derived only from elapsed seconds since upload. */
export function stageAt(file: StageInput, at: Date): Stage {
  const t = (at.getTime() - new Date(file.createdAt).getTime()) / 1000;
  const mk = (stage: SubjectFile['stage'], detail: string, progress: Stage['progress'] = null, error: string | null = null): Stage =>
    ({ stage, detail, progress, error });
  if (t < 2) return mk('queued', 'Waiting in line');
  if (t < 4) return mk('extracting', 'Extracting text');
  if (/corrupt/i.test(file.name)) return mk('failed', 'Failed', null, CORRUPT_MESSAGE);
  if (isLegacy(file)) return mk('failed', 'Failed', null, LEGACY_MESSAGE);
  if (isScan(file)) {
    const end = 0.1 * file.pages;
    const el = t - 4;
    if (el < end) {
      const done = Math.min(file.pages, Math.max(0, Math.floor(el / 0.1)));
      return mk('ocr', `Reading text from images (OCR) · ${done} of ${file.pages}`, { done, total: file.pages });
    }
    return mk('done', file.kind === 'image' ? 'Done · text read from image' : `${file.pages} pages · scanned pages read with OCR`);
  }
  if (file.kind === 'pptx') {
    const total = Math.ceil(file.pages / 3);
    const el = t - 4;
    if (el < 0.25 * total) {
      const done = Math.min(total, Math.max(0, Math.floor(el / 0.25)));
      return mk('diagrams', `Reading diagrams · ${done} of ${total}`, { done, total });
    }
    return mk('done', `${file.pages} slides · ${total} diagrams described`);
  }
  return mk('done', `${file.pages} ${file.pages === 1 ? 'page' : 'pages'}`);
}

export function subjectHasTopics(files: Pick<SubjectFile, 'role' | 'stage'>[]): boolean {
  return files.some((f) => f.role === 'material' && f.stage === 'done');
}

/** Advances in-flight files to their current stage; creates topics / bumps ranking. Returns true if state changed. */
export function syncFiles(s: UserState, at: Date): boolean {
  let changed = false;
  const bumped = new Set<string>();
  for (const f of s.files) {
    if (f.stage === 'done' || f.stage === 'failed') continue;
    const next = stageAt(f, at);
    if (next.stage === f.stage && next.detail === f.detail) continue;
    Object.assign(f, next);
    changed = true;
    if (next.stage !== 'done') continue;
    const hasTopics = s.topics.some((t) => t.subjectId === f.subjectId);
    if (hasTopics) bumped.add(f.subjectId);
    else if (subjectHasTopics(s.files.filter((x) => x.subjectId === f.subjectId))) {
      const subject = s.subjects.find((x) => x.id === f.subjectId);
      const c = templateTopicsFor(f.subjectId, subject?.name ?? '');
      s.topics.push(...c.topics); s.units.push(...c.units); s.sources.push(...c.sources);
      s.questions.push(...c.questions); s.written.push(...c.written); s.missing.push(...c.missing);
      for (const t of c.topics) s.progress[t.id] = initialProgress();
      bumped.add(f.subjectId);
    }
  }
  for (const id of bumped) s.rankingVersion[id] = (s.rankingVersion[id] ?? 0) + 1;
  return changed;
}
