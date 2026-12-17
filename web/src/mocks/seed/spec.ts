import type { Priority } from '@/lib/learning/plan';
import type { TopicProgress } from '@/lib/learning/rules';

/** Keys into SOURCE_DEFS (see sources.ts). */
export type SourceKey = string;

/** [level, question, options (A-D), correct index, explanation, source] */
export type McqSpec = [1 | 2 | 3 | 4, string, [string, string, string, string], number, string, SourceKey | null];
/** [level, prompt, hint, model-answer keywords] */
export type WrittenSpec = [5 | 6, string, string, string[]];

export interface TopicSpec {
  slug: string;
  title: string;
  priority: Priority;
  unit: 1 | 2 | 3 | 4 | 5;
  fileCount: number;
  notes: [html: string, source: SourceKey | null][];
  defs: [term: string, text: string, source: SourceKey | null][];
  howItsAsked?: string;
  past?: [paper: string, year: string | null, text: string, marks: number | null][];
  mcq: McqSpec[];
  written: [WrittenSpec, WrittenSpec];
  remediation: {
    severity: 'critical' | 'weak' | 'moderate';
    explanation: string;
    misconception: string | null;
    requizLevel: 1 | 2 | 3 | 4;
    steps: [title: string, description: string][];
  };
  /** Pre-set progress for the seed user; omitted means not tested. */
  progress?: Partial<TopicProgress>;
}
