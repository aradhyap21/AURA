import { http, HttpResponse } from 'msw';
import type { FileRole, SubjectFile } from '@/lib/api/types';
import { LIMITS, checkFile, pageCapMessage, rejectionMessage } from '@/lib/learning/limits';
import { stageAt } from '../processing';
import { errorResponse, notFound, now, ownedSubject, withUser } from './context';

const KB = 1024;
function kindOf(name: string): SubjectFile['kind'] {
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  if (ext === 'pdf') return 'pdf';
  if (ext === 'ppt' || ext === 'pptx') return 'pptx';
  if (ext === 'doc' || ext === 'docx') return 'docx';
  if (ext === 'txt') return 'txt';
  return 'image';
}
/** Page heuristic: pdf ceil(KB/100), pptx ceil(KB/200), docx/txt ceil(KB/50), image 1; minimum 1. */
function pagesFor(kind: SubjectFile['kind'], size: number): number {
  const per = kind === 'pdf' ? 100 * KB : kind === 'pptx' ? 200 * KB : kind === 'image' ? Infinity : 50 * KB;
  return kind === 'image' ? 1 : Math.max(1, Math.ceil(size / per));
}
const ROLES: FileRole[] = ['material', 'past_paper', 'syllabus'];
let counter = 0;

export const fileHandlers = [
  http.get('*/api/subjects/:id/files', withUser((c) => {
    if (!ownedSubject(c, c.params.id)) return notFound();
    return HttpResponse.json(c.state.files.filter((f) => f.subjectId === c.params.id));
  })),

  http.post('*/api/subjects/:id/files', withUser(async (c) => {
    const sub = ownedSubject(c, c.params.id);
    if (!sub) return notFound();
    let form: FormData;
    try { form = await c.request.formData(); } catch { return errorResponse(400, 'invalid', 'Choose at least one file to upload.'); }
    const uploads = form.getAll('file').filter((v): v is File => typeof v !== 'string');
    const roles = form.getAll('role');
    if (uploads.length === 0) return errorResponse(400, 'invalid', 'Choose at least one file to upload.');
    const existing = c.state.files.filter((f) => f.subjectId === sub.id);
    let count = existing.length;
    let pages = existing.filter((f) => f.stage !== 'failed').reduce((n, f) => n + f.pages, 0); // failed files don't count toward the cap
    const accepted: SubjectFile[] = [];
    const rejected: { name: string; reason: string }[] = [];
    uploads.forEach((file, i) => {
      const rej = checkFile(file.name, file.size, count);
      if (rej) { rejected.push({ name: file.name, reason: rejectionMessage(rej) }); return; }
      const kind = kindOf(file.name);
      const p = pagesFor(kind, file.size);
      if (pages + p > LIMITS.pagesPerSubject) { rejected.push({ name: file.name, reason: pageCapMessage(p, pages) }); return; }
      const r = roles[i];
      const role = ROLES.includes(r as FileRole) ? (r as FileRole) : 'material';
      counter += 1;
      const rec: SubjectFile = {
        id: `file_${Math.random().toString(36).slice(2, 8)}_${counter}`, subjectId: sub.id, name: file.name, sizeBytes: file.size, role, kind,
        pages: p, stage: 'queued', progress: null, detail: 'Waiting in line', error: null, createdAt: now().toISOString(),
      };
      accepted.push(rec); count += 1; pages += p;
    });
    c.state.files.push(...accepted);
    c.save();
    return HttpResponse.json({ accepted, rejected }, { status: rejected.length ? 207 : 201 });
  })),

  http.post('*/api/files/:id/retry', withUser((c) => {
    const f = c.state.files.find((x) => x.id === c.params.id);
    if (!f) return notFound();
    if (f.stage !== 'failed') return errorResponse(409, 'invalid', 'Only failed files can be retried.');
    const dot = f.name.lastIndexOf('.');
    const stem = (dot > 0 ? f.name.slice(0, dot) : f.name).replace(/corrupt/gi, '').replace(/[\s_-]+$/, '').replace(/^[\s_-]+/, '');
    f.name = `${stem || 'document'}${dot > 0 ? f.name.slice(dot) : ''}`;
    f.createdAt = now().toISOString();
    Object.assign(f, stageAt(f, now()));
    c.save();
    return HttpResponse.json(f);
  })),

  http.delete('*/api/files/:id', withUser((c) => {
    if (!c.state.files.some((x) => x.id === c.params.id)) return notFound();
    c.state.files = c.state.files.filter((x) => x.id !== c.params.id);
    c.save();
    return new HttpResponse(null, { status: 204 });
  })),
];
