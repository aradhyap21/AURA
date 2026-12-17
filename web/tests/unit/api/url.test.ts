import { describe, expect, it } from 'vitest';
import { resolveApiUrl } from '@/lib/api/url';

describe('resolveApiUrl', () => {
  const base = 'http://localhost:8000/api';
  it('prefixes an API-relative path with the API origin', () => {
    expect(resolveApiUrl('/api/sources/s1/image?t=abc', base)).toBe('http://localhost:8000/api/sources/s1/image?t=abc');
  });
  it('leaves absolute, protocol-relative and data URLs alone', () => {
    expect(resolveApiUrl('https://cdn.example/x.png', base)).toBe('https://cdn.example/x.png');
    expect(resolveApiUrl('//cdn.example/x.png', base)).toBe('//cdn.example/x.png');
    expect(resolveApiUrl('data:image/png;base64,AA', base)).toBe('data:image/png;base64,AA');
  });
  it('is a no-op for a same-origin API (mock mode, reverse proxy)', () => {
    expect(resolveApiUrl('/api/sources/s1/image', '/api')).toBe('/api/sources/s1/image');
    expect(resolveApiUrl('/api/sources/s1/image', undefined)).toBe('/api/sources/s1/image');
  });
});
