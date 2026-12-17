import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '@/lib/api/client';
import { useUploader } from '@/components/upload/useUploader';

const file = (name: string) => new File(['x'], name);
const wrapper = ({ children }: { children: React.ReactNode }) =>
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
const accepted = (name: string) => ({ id: name, subjectId: 's', name, sizeBytes: 1, role: 'material', kind: 'pdf', pages: 1, stage: 'queued', progress: null, detail: '', error: null, createdAt: '' });

afterEach(() => vi.restoreAllMocks());

describe('useUploader', () => {
  it('sends one file per request; a failing file does not fail the others and can be retried', async () => {
    let failB = true;
    const spy = vi.spyOn(api, 'uploadFiles').mockImplementation(async (_id, items) => {
      expect(items).toHaveLength(1);
      const name = items[0].file.name;
      if (name === 'b.pdf' && failB) throw new ApiError(413, 'invalid', 'This file is too large to upload. Try a smaller file.');
      return { accepted: [accepted(name) as never], rejected: [] };
    });
    const { result } = renderHook(() => useUploader('s'), { wrapper });
    act(() => result.current.add([file('a.pdf'), file('b.pdf'), file('c.pdf')]));
    await act(async () => { await result.current.send(); });
    expect(spy).toHaveBeenCalledTimes(3);
    expect(result.current.pending.map((p) => [p.file.name, p.status, p.error])).toEqual([
      ['b.pdf', 'failed', 'This file is too large to upload. Try a smaller file.'],
    ]);
    failB = false;
    const key = result.current.pending[0].key;
    await act(async () => { await result.current.retry(key); });
    expect(spy).toHaveBeenCalledTimes(4);
    expect(result.current.pending).toEqual([]);
  });

  it('keeps a network failure on that file only', async () => {
    vi.spyOn(api, 'uploadFiles').mockImplementation(async (_id, items) => {
      if (items[0].file.name === 'b.pdf') throw new ApiError(0, 'server', 'Something went wrong. Try again.');
      return { accepted: [accepted(items[0].file.name) as never], rejected: [] };
    });
    const { result } = renderHook(() => useUploader('s'), { wrapper });
    act(() => result.current.add([file('a.pdf'), file('b.pdf'), file('c.pdf')]));
    await act(async () => { await result.current.send(); });
    expect(result.current.pending).toHaveLength(1);
    expect(result.current.pending[0]).toMatchObject({ status: 'failed', error: 'Something went wrong. Try again.' });
  });

  it('a quick second Send never uploads a file twice, and the 2-in-flight cap holds across both', async () => {
    const sent: string[] = [];
    let inFlight = 0, max = 0;
    vi.spyOn(api, 'uploadFiles').mockImplementation(async (_id, items) => {
      sent.push(items[0].file.name);
      inFlight += 1; max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight -= 1;
      return { accepted: [accepted(items[0].file.name) as never], rejected: [] };
    });
    const { result } = renderHook(() => useUploader('s'), { wrapper });
    act(() => result.current.add(['a', 'b', 'c', 'd'].map((n) => file(`${n}.pdf`))));
    // Two Sends in the same tick: the second sees the same (stale) pending list as the first.
    await act(async () => { await Promise.all([result.current.send(), result.current.send()]); });
    await waitFor(() => expect(result.current.uploading).toBe(false));
    expect([...sent].sort()).toEqual(['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf']);
    expect(max).toBeLessThanOrEqual(2);
    expect(result.current.pending).toEqual([]);
  });

  it('files added during an upload go out on the next Send without resending the first batch', async () => {
    const sent: string[] = [];
    vi.spyOn(api, 'uploadFiles').mockImplementation(async (_id, items) => {
      sent.push(items[0].file.name);
      await new Promise((r) => setTimeout(r, 15));
      return { accepted: [accepted(items[0].file.name) as never], rejected: [] };
    });
    const { result } = renderHook(() => useUploader('s'), { wrapper });
    act(() => result.current.add([file('a.pdf'), file('b.pdf'), file('c.pdf')]));
    let first!: Promise<void>;
    act(() => { first = result.current.send(); });
    act(() => result.current.add([file('d.pdf')]));
    await act(async () => { await Promise.all([first, result.current.send()]); });
    await waitFor(() => expect(result.current.uploading).toBe(false));
    expect([...sent].sort()).toEqual(['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf']);
    expect(result.current.pending).toEqual([]);
  });

  it('has at most 2 requests in flight and collects rejections per file', async () => {
    let inFlight = 0, max = 0;
    vi.spyOn(api, 'uploadFiles').mockImplementation(async (_id, items) => {
      inFlight += 1; max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight -= 1;
      const name = items[0].file.name;
      return name === 'd.pdf' ? { accepted: [], rejected: [{ name, reason: 'nope' }] } : { accepted: [accepted(name) as never], rejected: [] };
    });
    const { result } = renderHook(() => useUploader('s'), { wrapper });
    act(() => result.current.add(['a', 'b', 'c', 'd', 'e'].map((n) => file(`${n}.pdf`))));
    await act(async () => { await result.current.send(); });
    await waitFor(() => expect(result.current.uploading).toBe(false));
    expect(max).toBe(2);
    expect(result.current.rejected).toEqual([{ name: 'd.pdf', reason: 'nope' }]);
    expect(result.current.pending).toEqual([]);
  });
});
