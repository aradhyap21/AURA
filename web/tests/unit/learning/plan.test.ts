import { describe, it, expect } from 'vitest';
import { buildPlan, type PlanInputTopic } from '@/lib/learning/plan';

const t = (id: string, priority: PlanInputTopic['priority'], status: PlanInputTopic['status'], hasMisconception = false): PlanInputTopic =>
  ({ id, title: id, priority, status, hasMisconception });
const topics = [
  t('strong-high', 'high', 'strong'),
  t('nt-high', 'high', 'not_tested'),
  t('weak-high', 'high', 'weak', true),
  t('weak-med', 'medium', 'weak'),
];

describe('buildPlan', () => {
  it('orders by rank and drops strong; 120 min', () => {
    const plan = buildPlan(topics, 120);
    expect(plan).toEqual([
      { topicId: 'weak-high', minutes: 35, label: 'fix misconception' },
      { topicId: 'nt-high', minutes: 40, label: 'read notes, then quiz' },
      { topicId: 'weak-med', minutes: 35, label: 'revise + re-quiz' },
    ]);
    expect(plan.reduce((s, x) => s + x.minutes, 0)).toBe(110);
  });
  it('125 min still 3 steps', () => expect(buildPlan(topics, 125)).toHaveLength(3));
  it('30 min gives one trimmed step', () => {
    expect(buildPlan(topics, 30)).toEqual([{ topicId: 'weak-high', minutes: 30, label: 'fix misconception' }]);
  });
  it('clamps 5 to 15', () => {
    expect(buildPlan(topics, 5)).toEqual([{ topicId: 'weak-high', minutes: 15, label: 'fix misconception' }]);
  });
  it('in_progress step', () => {
    expect(buildPlan([t('x', 'low', 'in_progress')], 60)).toEqual([{ topicId: 'x', minutes: 25, label: 'quiz to Analyze' }]);
  });
});
