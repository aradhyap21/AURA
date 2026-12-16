import { afterEach, beforeEach, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { FormData as NodeFormData } from 'undici';

/**
 * jsdom's FormData/File cannot be serialised by Node's fetch (used by msw/node), so swap in Node's
 * own FormData for the duration of each test. Returns a File factory compatible with it.
 */
export function setupNodeFormData() {
  beforeEach(() => { vi.stubGlobal('FormData', NodeFormData); });
  afterEach(() => { vi.unstubAllGlobals(); });
  return (name: string, content = 'hello') => new NodeFile([content], name) as unknown as File;
}

