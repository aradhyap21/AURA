export type BloomLevel = 1 | 2 | 3 | 4 | 5 | 6;
export const BLOOM_NAMES: Record<BloomLevel, string> = {
  1: 'Remember', 2: 'Understand', 3: 'Apply', 4: 'Analyze', 5: 'Evaluate', 6: 'Create',
};

export type Confidence = 1 | 2 | 3 | 4 | 5;
export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  1: 'Guessing', 2: 'Unsure', 3: 'Fairly', 4: 'Sure', 5: 'Certain',
};

export type TopicStatus = 'not_tested' | 'weak' | 'in_progress' | 'strong';

export interface TopicProgress {
  level: BloomLevel;
  streakCorrect: number;
  streakWrong: number;
  unresolvedMisconception: boolean;
  answered: number;
  complete: boolean;
}

export const initialProgress = (): TopicProgress => ({
  level: 1, streakCorrect: 0, streakWrong: 0, unresolvedMisconception: false, answered: 0, complete: false,
});

export const isConfident = (c: Confidence): boolean => c >= 3;
export const isMisconception = (correct: boolean, c: Confidence): boolean => !correct && c >= 4;

export function applyMcqAnswer(p: TopicProgress, a: { correct: boolean; confidence: Confidence }): TopicProgress {
  const next: TopicProgress = { ...p, answered: p.answered + 1 };
  if (a.correct) {
    if (!isConfident(a.confidence)) {
      next.streakCorrect = 0;
      next.streakWrong = 0;
      return next;
    }
    next.streakCorrect = p.streakCorrect + 1;
    next.streakWrong = 0;
    next.unresolvedMisconception = false;
    if (next.streakCorrect === 2 && p.level <= 4) {
      next.level = (p.level + 1) as BloomLevel;
      next.streakCorrect = 0;
      next.streakWrong = 0;
    }
    return next;
  }
  next.streakWrong = p.streakWrong + 1;
  next.streakCorrect = 0;
  if (isMisconception(false, a.confidence)) next.unresolvedMisconception = true;
  if (next.streakWrong === 2) {
    if (p.level >= 2 && p.level <= 4) next.level = (p.level - 1) as BloomLevel;
    next.streakWrong = 0;
    next.streakCorrect = 0;
  }
  return next;
}

export const PASS_MARK = 0.7;

export function applyWrittenScore(p: TopicProgress, score: number): TopicProgress {
  if (p.level < 5) return p;
  const next: TopicProgress = { ...p, answered: p.answered + 1 };
  if (score >= PASS_MARK) {
    if (p.level === 5) next.level = 6;
    else next.complete = true;
  }
  return next;
}

export function placementLevel(results: { level: 1 | 2 | 3 | 4; correct: boolean; confidence: Confidence }[]): BloomLevel {
  let passes = 0;
  for (const r of results) {
    if (r.level === passes + 1 && r.correct && isConfident(r.confidence)) passes += 1;
    else break;
  }
  return Math.min(passes + 1, 5) as BloomLevel;
}

export function topicStatus(p: TopicProgress): TopicStatus {
  if (p.answered === 0) return 'not_tested';
  if (p.unresolvedMisconception || p.level <= 2) return 'weak';
  if (p.level === 3) return 'in_progress';
  return 'strong';
}
