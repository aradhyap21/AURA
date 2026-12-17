import { describe, expect, it } from 'vitest';
import { examCountdown, formatBytes, formatMinutes } from '@/lib/format';

describe('examCountdown', () => {
  const now = new Date('2026-12-16T22:00');
  it('counts days', () => {
    expect(examCountdown('2026-12-18', now)).toBe('Exam in 2 days');
    expect(examCountdown('2026-12-16', now)).toBe('Exam today');
    expect(examCountdown('2026-12-17', now)).toBe('Exam tomorrow');
    expect(examCountdown('2026-12-15', now)).toBe('Exam passed');
    expect(examCountdown(null, now)).toBeNull();
  });
});
describe('formatters', () => {
  it('minutes', () => { expect(formatMinutes(80)).toBe('1 h 20 min'); expect(formatMinutes(35)).toBe('35 min'); });
  it('bytes', () => { expect(formatBytes(500)).toBe('500 B'); expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB'); });
});
