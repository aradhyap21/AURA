import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, setTokenGetter } from '@/lib/api/client';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  setTokenGetter(async () => 't1');
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('listSubjects calls /api/subjects with the bearer token', async () => {
    fetchMock.mockResolvedValue(json([]));
    expect(await api.listSubjects()).toEqual([]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/subjects');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer t1');
  });

  it('turns a 429 error body into ApiError', async () => {
    fetchMock.mockResolvedValue(json({ code: 'limit_reached', message: 'x' }, 429));
    const err = await api.listSubjects().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(429);
    expect(err.code).toBe('limit_reached');
    expect(err.message).toBe('x');
  });

  it('turns an unparsable non-2xx body into a server ApiError', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 502 }));
    const err = await api.listSubjects().catch((e) => e);
    expect(err).toMatchObject({ status: 502, code: 'server', message: 'Something went wrong. Try again.' });
  });

  it('turns a network failure into a server ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed'));
    const err = await api.listSubjects().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe('server');
  });

  it('parses a 207 body as success', async () => {
    const body = { accepted: [], rejected: [{ name: 'a.exe', reason: 'no' }] };
    fetchMock.mockResolvedValue(json(body, 207));
    const f = new File(['x'], 'a.exe');
    expect(await api.uploadFiles('s1', [{ file: f, role: 'material' }])).toEqual(body);
  });

  it('uploadFiles sends FormData with files and roles in order', async () => {
    fetchMock.mockResolvedValue(json({ accepted: [], rejected: [] }, 201));
    const a = new File(['a'], 'a.pdf');
    const b = new File(['b'], 'b.pdf');
    await api.uploadFiles('s1', [{ file: a, role: 'material' }, { file: b, role: 'past_paper' }]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/subjects/s1/files');
    expect(init.method).toBe('POST');
    const fd = init.body as FormData;
    expect(fd).toBeInstanceOf(FormData);
    expect((fd.getAll('file') as File[]).map((f) => f.name)).toEqual(['a.pdf', 'b.pdf']);
    expect(fd.getAll('role')).toEqual(['material', 'past_paper']);
    expect(new Headers(init.headers).has('Content-Type')).toBe(false);
  });

  it('activeQuiz returns null on 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await api.activeQuiz('t1')).toBeNull();
  });

  it('getPlan returns null on 204 and void methods resolve', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await api.getPlan('s1')).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(api.deleteSubject('s1')).resolves.toBeUndefined();
  });

  it('sends JSON bodies with a content type', async () => {
    fetchMock.mockResolvedValue(json({ id: 's1' }, 201));
    await api.createSubject({ name: 'OS', examDate: null, examType: null });
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ name: 'OS', examDate: null, examType: null });
  });

  it('ask streams chunks and resolves the source header', async () => {
    const enc = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('Hel'));
        c.enqueue(enc.encode('lo'));
        c.close();
      },
    });
    fetchMock.mockResolvedValue(new Response(stream, { status: 200, headers: { 'x-aura-source': 'document' } }));
    const onChunk = vi.fn();
    const ctrl = new AbortController();
    const res = await api.ask('t1', { question: 'q', strict: true }, onChunk, ctrl.signal);
    expect(onChunk.mock.calls.map((c) => c[0])).toEqual(['Hel', 'lo']);
    expect(res).toEqual({ source: 'document' });
    expect(fetchMock.mock.calls[0][1].signal).toBe(ctrl.signal);
  });

  it('ask defaults source to document and surfaces errors', async () => {
    fetchMock.mockResolvedValueOnce(new Response(new ReadableStream({ start: (c) => c.close() }), { status: 200 }));
    expect(await api.ask('t1', { question: 'q', strict: false }, () => {})).toEqual({ source: 'document' });
    fetchMock.mockResolvedValueOnce(json({ code: 'limit_reached', message: 'cap' }, 429));
    await expect(api.ask('t1', { question: 'q', strict: false }, () => {})).rejects.toMatchObject({ code: 'limit_reached' });
  });
});
