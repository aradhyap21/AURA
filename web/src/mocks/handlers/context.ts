import { HttpResponse, type HttpResponseResolver, type PathParams } from 'msw';
import type { ApiErrorCode } from '@/lib/api/types';
import { loadState, saveState, type UserState } from '../db';
import { syncFiles } from '../processing';

let clock: () => Date = () => new Date();
export const now = (): Date => clock();
export function setNow(fn: (() => Date) | null): void { clock = fn ?? (() => new Date()); }

export function userIdFromRequest(req: Request): string | null {
  const h = req.headers.get('authorization');
  const m = h?.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const token = m[1].trim();
  if (token.startsWith('demo.') && token.length > 5) return token.slice(5);
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))) as { sub?: unknown };
    return typeof json.sub === 'string' && json.sub ? json.sub : null;
  } catch {
    return null;
  }
}

export const errorResponse = (status: number, code: ApiErrorCode, message: string, detail?: string) =>
  HttpResponse.json(detail ? { code, message, detail } : { code, message }, { status });
export const notFound = () => errorResponse(404, 'not_found', 'We could not find that.');

export interface Ctx {
  request: Request;
  params: Record<string, string>;
  userId: string;
  state: UserState;
  save: () => void;
}

// Requests of one user run one at a time (like a database transaction), so two parallel uploads never overwrite each other's state.
const queues = new Map<string, Promise<void>>();

export function withUser(fn: (c: Ctx) => Response | Promise<Response>): HttpResponseResolver<PathParams> {
  return async ({ request, params }) => {
    const userId = userIdFromRequest(request);
    if (!userId) return errorResponse(401, 'unauthorized', 'Please sign in to continue.');
    const prev = queues.get(userId) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((r) => { release = r; });
    queues.set(userId, prev.then(() => mine));
    await prev;
    try {
      const state = loadState(userId);
      if (syncFiles(state, now())) saveState(state);
      const p: Record<string, string> = {};
      for (const [k, v] of Object.entries(params)) p[k] = Array.isArray(v) ? v[0] : (v as string);
      return await fn({ request, params: p, userId, state, save: () => saveState(state) });
    } finally {
      release();
    }
  };
}

export function ownedSubject(c: Ctx, id: string) {
  return c.state.subjects.find((s) => s.id === id) ?? null;
}
