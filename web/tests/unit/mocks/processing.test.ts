import { describe, expect, it } from 'vitest';
import { stageAt } from '@/mocks/processing';

const t0 = '2026-01-01T00:00:00.000Z';
const at = (s: number) => new Date(new Date(t0).getTime() + s * 1000);
const pptx = { kind: 'pptx' as const, pages: 30, createdAt: t0, name: 'L1.pptx' };

describe('stageAt', () => {
  it('walks a pptx through its stages', () => {
    expect(stageAt(pptx, at(1)).stage).toBe('queued');
    expect(stageAt(pptx, at(3)).stage).toBe('extracting');
    const d = stageAt(pptx, at(5));
    expect(d.stage).toBe('diagrams');
    expect(d.progress).toEqual({ done: 4, total: 10 });
    expect(stageAt(pptx, at(20)).stage).toBe('done');
  });
  it('fails corrupt files at 4s', () => {
    const f = { kind: 'pdf' as const, pages: 5, createdAt: t0, name: 'corrupt.pdf' };
    expect(stageAt(f, at(3)).stage).toBe('extracting');
    const r = stageAt(f, at(5));
    expect(r.stage).toBe('failed');
    expect(r.error).toMatch(/couldn't open/);
  });
  it('runs OCR for scans and images', () => {
    const f = { kind: 'pdf' as const, pages: 50, createdAt: t0, name: 'my scan.pdf' };
    expect(stageAt(f, at(6)).stage).toBe('ocr');
    expect(stageAt(f, at(10)).stage).toBe('done');
    expect(stageAt({ ...f, kind: 'image', pages: 1, name: 'a.png' }, at(4.05)).stage).toBe('ocr');
  });
});
