import type { SrsRecord } from '../types/irish';
import type { SentenceGradeStatus } from './grading';

export const SRS_LADDER_DAYS = [1, 3, 7, 14, 30] as const;
export const DAY_MS = 24 * 60 * 60 * 1000;

export interface SentenceReviewOutcome {
  itemId: string;
  status: SentenceGradeStatus | 'skipped';
  revealedCount: number;
  totalTokens: number;
}

export interface PassageReviewOutcome {
  itemId: string;
  correctCount: number;
  totalQuestions: number;
  uniqueLookups: number;
  skipped?: boolean;
}

function nextFullLadderInterval(previousIntervalDays: number): number {
  for (const step of SRS_LADDER_DAYS) {
    if (step > previousIntervalDays) {
      return step;
    }
  }
  return SRS_LADDER_DAYS[SRS_LADDER_DAYS.length - 1];
}

function nextModestInterval(previousIntervalDays: number): number {
  return previousIntervalDays < 1 ? 1 : 2;
}

/**
 * Schedules the next review for a Sentence based on hints revealed and grade status:
 * - >50% words revealed, incorrect, or skipped -> reset (0d) and re-queue soon
 * - Correct + 0 hints -> advance full ladder (1d -> 3d -> 7d -> 14d -> 30d)
 * - Correct + 1–2 hints (or fada_warning) -> modest progression (1d -> 2d)
 * - Correct + >2 hints (when still <=50% of a long sentence) -> hold at 1d
 */
export function scheduleSentenceReview(
  existing: SrsRecord | undefined,
  outcome: SentenceReviewOutcome,
  now: number = Date.now()
): SrsRecord {
  const prevInterval = existing?.intervalDays ?? 0;
  const prevReviews = existing?.reviewCount ?? 0;
  const prevCorrect = existing?.correctCount ?? 0;

  const revealRatio =
    outcome.totalTokens > 0 ? outcome.revealedCount / outcome.totalTokens : 1;

  const shouldReset =
    outcome.status === 'incorrect' ||
    outcome.status === 'skipped' ||
    revealRatio > 0.5;

  if (shouldReset) {
    return {
      itemId: outcome.itemId,
      itemType: 'sentence',
      intervalDays: 0,
      dueAt: now,
      reviewCount: prevReviews + 1,
      correctCount: prevCorrect,
      lastReviewedAt: now,
    };
  }

  let intervalDays: number;
  if (outcome.status === 'correct' && outcome.revealedCount === 0) {
    intervalDays = nextFullLadderInterval(prevInterval);
  } else if (outcome.revealedCount <= 2 || outcome.status === 'fada_warning') {
    intervalDays = nextModestInterval(prevInterval);
  } else {
    intervalDays = 1;
  }

  return {
    itemId: outcome.itemId,
    itemType: 'sentence',
    intervalDays,
    dueAt: now + intervalDays * DAY_MS,
    reviewCount: prevReviews + 1,
    correctCount: prevCorrect + 1,
    lastReviewedAt: now,
  };
}

/**
 * Schedules the next review for a Reading Passage based on comprehension accuracy & lookups:
 * - All questions correct + 0–1 lookups -> advance full ladder (1d -> 3d -> 7d -> 14d -> 30d)
 * - >=70% questions correct -> modest progression (1d -> 2d)
 * - <70% correct (or skipped) -> reset (0d) and re-queue soon
 */
export function schedulePassageReview(
  existing: SrsRecord | undefined,
  outcome: PassageReviewOutcome,
  now: number = Date.now()
): SrsRecord {
  const prevInterval = existing?.intervalDays ?? 0;
  const prevReviews = existing?.reviewCount ?? 0;
  const prevCorrect = existing?.correctCount ?? 0;

  const accuracy =
    outcome.totalQuestions > 0 ? outcome.correctCount / outcome.totalQuestions : 0;

  if (outcome.skipped || outcome.totalQuestions <= 0 || accuracy < 0.7) {
    return {
      itemId: outcome.itemId,
      itemType: 'passage',
      intervalDays: 0,
      dueAt: now,
      reviewCount: prevReviews + 1,
      correctCount: prevCorrect,
      lastReviewedAt: now,
    };
  }

  const allCorrect = outcome.correctCount === outcome.totalQuestions;
  const intervalDays =
    allCorrect && outcome.uniqueLookups <= 1
      ? nextFullLadderInterval(prevInterval)
      : nextModestInterval(prevInterval);

  return {
    itemId: outcome.itemId,
    itemType: 'passage',
    intervalDays,
    dueAt: now + intervalDays * DAY_MS,
    reviewCount: prevReviews + 1,
    correctCount: prevCorrect + 1,
    lastReviewedAt: now,
  };
}

export function isItemDue(
  record: SrsRecord | undefined,
  now: number = Date.now()
): boolean {
  if (!record) return false;
  return record.dueAt <= now;
}

export function isItemMastered(record: SrsRecord | undefined): boolean {
  if (!record) return false;
  return record.intervalDays >= 7;
}

/**
 * Orders practice items (sentences or reading passages) by SRS priority:
 * 1. Due items (existing SRS record with dueAt <= now, oldest due first)
 * 2. Unseen items (no SRS record yet, preserving deck order)
 * 3. Review items (existing SRS record with dueAt > now, soonest due first)
 */
export function buildPracticeQueue<T extends { id: string }>(
  items: readonly T[],
  srsMap: Readonly<Record<string, SrsRecord>>,
  now: number = Date.now()
): T[] {
  const due: Array<{ item: T; dueAt: number; index: number }> = [];
  const unseen: T[] = [];
  const upcoming: Array<{ item: T; dueAt: number; index: number }> = [];

  items.forEach((item, index) => {
    const record = srsMap[item.id];
    if (!record) {
      unseen.push(item);
    } else if (record.dueAt <= now) {
      due.push({ item, dueAt: record.dueAt, index });
    } else {
      upcoming.push({ item, dueAt: record.dueAt, index });
    }
  });

  due.sort((a, b) => a.dueAt - b.dueAt || a.index - b.index);
  upcoming.sort((a, b) => a.dueAt - b.dueAt || a.index - b.index);

  return [
    ...due.map((entry) => entry.item),
    ...unseen,
    ...upcoming.map((entry) => entry.item),
  ];
}

export interface QueueCounts {
  total: number;
  due: number;
  unseen: number;
  actionable: number; // due + unseen
  mastered: number;
}

export function getQueueCounts<T extends { id: string }>(
  items: readonly T[],
  srsMap: Readonly<Record<string, SrsRecord>>,
  now: number = Date.now()
): QueueCounts {
  let due = 0;
  let unseen = 0;
  let mastered = 0;

  for (const item of items) {
    const record = srsMap[item.id];
    if (!record) {
      unseen += 1;
    } else {
      if (record.dueAt <= now) {
        due += 1;
      }
      if (isItemMastered(record)) {
        mastered += 1;
      }
    }
  }

  return {
    total: items.length,
    due,
    unseen,
    actionable: due + unseen,
    mastered,
  };
}
