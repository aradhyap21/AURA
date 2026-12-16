import { setupServer } from 'msw/node';
import { beforeAll, afterAll, afterEach, beforeEach } from 'vitest';
import { setStorage } from '@/mocks/db';
import { setNow } from '@/mocks/handlers/context';
import { handlers } from '@/mocks/handlers';
import { setTokenGetter } from '@/lib/api/client';

export const BASE = new Date('2026-06-01T10:00:00.000Z');
export let clock = BASE.getTime();
export const advance = (sec: number) => { clock = BASE.getTime() + sec * 1000; };

/** Wires msw/node, fresh in-memory storage, a controllable clock and a demo token per test. */
export function setupMockApi(userId = 'u1') {
  const server = setupServer(...handlers);
  beforeAll(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost/api';
    server.listen({ onUnhandledRequest: 'error' });
  });
  beforeEach(() => {
    const m = new Map<string, string>();
    setStorage({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) });
    clock = BASE.getTime();
    setNow(() => new Date(clock));
    setTokenGetter(async () => `demo.${userId}`);
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return server;
}
