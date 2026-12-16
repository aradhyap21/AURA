import type { TopicStatus } from './rules';

export type Priority = 'high' | 'medium' | 'low';
export interface PlanInputTopic {
  id: string; title: string; priority: Priority; status: TopicStatus; hasMisconception: boolean;
}
export interface PlanStepDraft { topicId: string; minutes: number; label: string; }

const RANK: Record<string, number> = {
  'weak-high': 0, 'not_tested-high': 1, 'weak-medium': 2, 'in_progress-high': 3,
  'not_tested-medium': 4, 'in_progress-medium': 5, 'weak-low': 6, 'not_tested-low': 7, 'in_progress-low': 8,
};

function stepFor(t: PlanInputTopic): { minutes: number; label: string } {
  if (t.status === 'weak') return { minutes: 35, label: t.hasMisconception ? 'fix misconception' : 'revise + re-quiz' };
  if (t.status === 'not_tested') return { minutes: 40, label: 'read notes, then quiz' };
  return { minutes: 25, label: 'quiz to Analyze' };
}

export function buildPlan(topics: PlanInputTopic[], minutes: number): PlanStepDraft[] {
  let remaining = Math.min(480, Math.max(15, minutes));
  const ordered = topics
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.status !== 'strong')
    .sort((a, b) => RANK[`${a.t.status}-${a.t.priority}`] - RANK[`${b.t.status}-${b.t.priority}`] || a.i - b.i)
    .map(({ t }) => t);

  const steps: PlanStepDraft[] = [];
  for (const t of ordered) {
    const s = stepFor(t);
    if (remaining >= s.minutes) {
      steps.push({ topicId: t.id, minutes: s.minutes, label: s.label });
      remaining -= s.minutes;
    } else {
      if (remaining >= 15) steps.push({ topicId: t.id, minutes: remaining, label: s.label });
      break;
    }
  }
  return steps;
}
