import { describe, expect, it } from 'vitest';
import { safeNext } from '@/lib/auth/safeNext';

describe('safeNext', () => {
  it.each(['//evil.com', '/\\evil.com', 'https://x.com', '/%09/evil.com', '/\t/evil.com', 'javascript:alert(1)', '', null])('rejects %j', (v) => {
    expect(safeNext(v as string | null)).toBe('/app');
  });
  it('keeps path, search and hash', () => {
    expect(safeNext('/app/settings?x=1#y')).toBe('/app/settings?x=1#y');
  });
});
