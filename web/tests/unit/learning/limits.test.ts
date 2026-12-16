import { describe, it, expect } from 'vitest';
import { checkFile, rejectionMessage, LIMITS } from '@/lib/learning/limits';

describe('checkFile', () => {
  it('rejects unsupported type', () => expect(checkFile('a.exe', 1, 0)).toBe('unsupported_type'));
  it('allows exactly 50 MB, case-insensitive', () => expect(checkFile('A.PDF', 50 * 1024 * 1024, 0)).toBeNull());
  it('rejects one byte over', () => expect(checkFile('a.pdf', 50 * 1024 * 1024 + 1, 0)).toBe('too_large'));
  it('rejects 31st file', () => expect(checkFile('a.pdf', 1, 30)).toBe('too_many_files'));
  it('has constants and messages', () => {
    expect(LIMITS.subjects).toBe(10);
    expect(rejectionMessage('ask_limit')).toBe("You've used today's 50 questions. Ask AURA resets at midnight.");
  });
});
