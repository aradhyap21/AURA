import { describe, it, expect } from 'vitest';
import {
  applyMcqAnswer, applyWrittenScore, placementLevel, topicStatus, initialProgress,
  type TopicProgress, type Confidence, type BloomLevel,
} from '@/lib/learning/rules';

const at = (level: BloomLevel, extra: Partial<TopicProgress> = {}): TopicProgress => ({ ...initialProgress(), level, ...extra });
const ans = (p: TopicProgress, correct: boolean, confidence: Confidence) => applyMcqAnswer(p, { correct, confidence });

describe('applyMcqAnswer', () => {
  it('two confident correct answers raise the level', () => {
    const p = ans(ans(at(2), true, 4), true, 4);
    expect(p.level).toBe(3);
    expect(p.streakCorrect).toBe(0);
    expect(p.streakWrong).toBe(0);
    expect(p.answered).toBe(2);
  });
  it('an unconfident correct answer breaks the streak', () => {
    const p = ans(ans(at(2), true, 2), true, 4);
    expect(p.level).toBe(2);
  });
  it('confident wrong sets misconception, status weak even at level 4', () => {
    const p = ans(at(4), false, 5);
    expect(p.unresolvedMisconception).toBe(true);
    expect(topicStatus(p)).toBe('weak');
  });
  it('a later confident correct clears misconception', () => {
    const p = ans(ans(at(4), false, 5), true, 3);
    expect(p.unresolvedMisconception).toBe(false);
  });
  it('two wrongs at level 1 stay at 1', () => {
    expect(ans(ans(at(1), false, 1), false, 1).level).toBe(1);
  });
  it('two wrongs at level 3 drop to 2', () => {
    const p = ans(ans(at(3), false, 1), false, 1);
    expect(p.level).toBe(2);
    expect(p.streakWrong).toBe(0);
  });
  it('level 4 reaches 5 through MCQs', () => {
    expect(ans(ans(at(4), true, 3), true, 3).level).toBe(5);
  });
  it('MCQ never changes level >= 5', () => {
    expect(ans(ans(at(5), true, 5), true, 5).level).toBe(5);
    expect(ans(ans(at(5), false, 1), false, 1).level).toBe(5);
  });
});

describe('applyWrittenScore', () => {
  it('5 with 0.7 -> 6', () => expect(applyWrittenScore(at(5), 0.7).level).toBe(6));
  it('6 with 0.9 -> complete', () => expect(applyWrittenScore(at(6), 0.9).complete).toBe(true));
  it('5 with 0.69 stays 5', () => {
    const p = applyWrittenScore(at(5), 0.69);
    expect(p.level).toBe(5);
    expect(p.answered).toBe(1);
  });
  it('level 3 unchanged', () => expect(applyWrittenScore(at(3), 1.0).level).toBe(3));
});

describe('placementLevel', () => {
  it('miss at Apply gives 3', () => {
    expect(placementLevel([
      { level: 1, correct: true, confidence: 4 }, { level: 2, correct: true, confidence: 3 },
      { level: 3, correct: false, confidence: 4 }, { level: 4, correct: true, confidence: 5 },
    ])).toBe(3);
  });
  it('all passed gives 5', () => {
    expect(placementLevel([1, 2, 3, 4].map((level) => ({ level: level as 1 | 2 | 3 | 4, correct: true, confidence: 4 as Confidence })))).toBe(5);
  });
  it('correct but low confidence gives 1', () => {
    expect(placementLevel([{ level: 1, correct: true, confidence: 2 }])).toBe(1);
  });
});

describe('topicStatus', () => {
  it('initial is not_tested', () => expect(topicStatus(initialProgress())).toBe('not_tested'));
  it('level mapping', () => {
    expect(topicStatus(at(2, { answered: 1 }))).toBe('weak');
    expect(topicStatus(at(3, { answered: 1 }))).toBe('in_progress');
    expect(topicStatus(at(4, { answered: 1 }))).toBe('strong');
  });
});
