import type { Confidence } from '@/lib/learning/rules';
import type {
  AnswerResult, ApiErrorCode, FileRole, Plan, QuizSession, Remediation, Source, Subject, SubjectFile,
  TopicDetail, TopicsResponse, Usage, WrittenQuestion, WrittenResult,
} from './types';

const GENERIC_MESSAGE = 'Something went wrong. Try again.';

export class ApiError extends Error {
  constructor(public status: number, public code: ApiErrorCode, message: string, public detail?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

let getToken: () => Promise<string | null> = async () => null;
export function setTokenGetter(fn: () => Promise<string | null>): void {
  getToken = fn;
}

const baseUrl = () => process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api';

interface Opts { method?: string; json?: unknown; form?: FormData; signal?: AbortSignal }

async function send(path: string, opts: Opts = {}): Promise<Response> {
  const headers = new Headers();
  const token = await getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form; // browser sets the multipart boundary
  else if (opts.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(opts.json);
  }
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, { method: opts.method ?? 'GET', headers, body, signal: opts.signal });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'server', GENERIC_MESSAGE);
  }
  if (!res.ok) {
    let parsed: { code?: ApiErrorCode; message?: string; detail?: string } | null = null;
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }
    if (parsed && typeof parsed.code === 'string' && typeof parsed.message === 'string') {
      throw new ApiError(res.status, parsed.code, parsed.message, parsed.detail);
    }
    if (res.status === 413) throw new ApiError(413, 'invalid', 'This file is too large to upload. Try a smaller file.');
    throw new ApiError(res.status, 'server', GENERIC_MESSAGE);
  }
  return res;
}

async function request<T>(path: string, opts: Opts = {}): Promise<T> {
  const res = await send(path, opts);
  if (res.status === 204) return undefined as T;
  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError(res.status, 'server', GENERIC_MESSAGE);
  }
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, json?: unknown) => request<T>(path, { method: 'POST', json });

export const api = {
  usage: () => get<Usage>('/me/usage'),

  listSubjects: () => get<Subject[]>('/subjects'),
  getSubject: (id: string) => get<Subject>(`/subjects/${id}`),
  createSubject: (b: { name: string; examDate: string | null; examType: string | null }) => post<Subject>('/subjects', b),
  updateSubject: (id: string, b: Partial<{ name: string; examDate: string | null; examType: string | null }>) =>
    request<Subject>(`/subjects/${id}`, { method: 'PATCH', json: b }),
  deleteSubject: (id: string) => request<void>(`/subjects/${id}`, { method: 'DELETE' }),

  listFiles: (subjectId: string) => get<SubjectFile[]>(`/subjects/${subjectId}/files`),
  uploadFiles: (subjectId: string, items: { file: File; role: FileRole }[]) => {
    const form = new FormData();
    for (const { file, role } of items) {
      form.append('file', file);
      form.append('role', role);
    }
    return request<{ accepted: SubjectFile[]; rejected: { name: string; reason: string }[] }>(
      `/subjects/${subjectId}/files`, { method: 'POST', form },
    );
  },
  retryFile: (fileId: string) => post<SubjectFile>(`/files/${fileId}/retry`),
  deleteFile: (fileId: string) => request<void>(`/files/${fileId}`, { method: 'DELETE' }),

  listTopics: (subjectId: string) => get<TopicsResponse>(`/subjects/${subjectId}/topics`),
  getTopic: (topicId: string) => get<TopicDetail>(`/topics/${topicId}`),
  getSource: (sourceId: string) => get<Source>(`/sources/${sourceId}`),

  startQuiz: (topicId: string, mode: 'quiz' | 'placement') => post<QuizSession>(`/topics/${topicId}/quizzes`, { mode }),
  getQuiz: (quizId: string) => get<QuizSession>(`/quizzes/${quizId}`),
  answer: (quizId: string, b: { questionId: string; optionIndex: number; confidence: Confidence }) =>
    post<AnswerResult>(`/quizzes/${quizId}/answers`, b),
  activeQuiz: async (topicId: string) =>
    (await request<QuizSession | undefined>(`/topics/${topicId}/quizzes/active`)) ?? null,

  startWritten: (topicId: string) => post<WrittenQuestion>(`/topics/${topicId}/written`),
  getWritten: (writtenId: string) => get<WrittenQuestion>(`/written/${writtenId}`),
  submitWritten: (writtenId: string, text: string) => post<WrittenResult>(`/written/${writtenId}/answer`, { text }),

  remediation: (topicId: string) => get<Remediation>(`/topics/${topicId}/remediation`),

  getPlan: async (subjectId: string) => (await request<Plan | undefined>(`/subjects/${subjectId}/plan`)) ?? null,
  createPlan: (subjectId: string, minutes: number) => post<Plan>(`/subjects/${subjectId}/plan`, { minutes }),
  updatePlan: (planId: string, b: { steps: { id: string; done: boolean }[]; order: string[] }) =>
    request<Plan>(`/plans/${planId}`, { method: 'PATCH', json: b }),

  async ask(
    topicId: string,
    b: { question: string; strict: boolean },
    onChunk: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<{ source: 'document' | 'general' }> {
    const res = await send(`/topics/${topicId}/ask`, { method: 'POST', json: b, signal });
    const source = res.headers.get('x-aura-source') === 'general' ? 'general' : 'document';
    if (!res.body) return { source };
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        if (text) onChunk(text);
      }
      const tail = decoder.decode();
      if (tail) onChunk(tail);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      throw new ApiError(0, 'server', GENERIC_MESSAGE);
    }
    return { source };
  },

  deleteAccount: () => request<void>('/me', { method: 'DELETE' }),
};
