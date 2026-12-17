import { beforeEach, describe, expect, it } from 'vitest';
import { loadState, saveState, resetState, setStorage } from '@/mocks/db';

function mem() {
  const m = new Map<string, string>();
  return { m, storage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } };
}
let h: ReturnType<typeof mem>;
beforeEach(() => { h = mem(); setStorage(h.storage); });

describe('db', () => {
  it('seeds once and persists mutations', () => {
    const a = loadState('u1');
    a.ask.count = 7;
    saveState(a);
    expect(loadState('u1').ask.count).toBe(7);
    expect(h.m.has('aura-mock:u1')).toBe(true);
  });
  it('keeps users independent', () => {
    const a = loadState('u1'); a.ask.count = 3; saveState(a);
    expect(loadState('u2').ask.count).toBe(0);
  });
  it('re-seeds on version mismatch and on reset', () => {
    const a = loadState('u1'); a.ask.count = 3; saveState(a);
    h.m.set('aura-mock:u1', JSON.stringify({ version: 0, state: a }));
    expect(loadState('u1').ask.count).toBe(0);
    const b = loadState('u1'); b.ask.count = 5; saveState(b);
    resetState('u1');
    expect(loadState('u1').ask.count).toBe(0);
  });
});
