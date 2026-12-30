import { describe, expect, it } from 'vitest';
import type { SrsRecord } from '../types/irish';
import {
  DAY_MS,
  buildPracticeQueue,
  schedulePassageReview,
  scheduleSentenceReview,
} from './srs';

const NOW = 1_700_000_000_000;

describe('scheduleSentenceReview', () => {
  it('advances along the full ladder (1d -> 3d -> 7d -> 14d -> 30d) on correct + 0 hints', () => {
    let rec: SrsRecord | undefined;
    const expectedSteps = [1, 3, 7, 14, 30, 30];

    for (const expectedDays of expectedSteps) {
      rec = scheduleSentenceReview(
        rec,
        {
          itemId: 's-1',
          status: 'correct',
          revealedCount: 0,
          totalTokens: 6,
        },
        NOW
      );
      expect(rec.intervalDays).toBe(expectedDays);
      expect(rec.dueAt).toBe(NOW + expectedDays * DAY_MS);
    }
  });

  it('uses modest progression (1d -> 2d) for 1–2 hints (<=50% revealed) or fada_warning', () => {
    const first = scheduleSentenceReview(
      undefined,
      {
        itemId: 's-2',
        status: 'correct',
        revealedCount: 2,
        totalTokens: 6,
      },
      NOW
    );
    expect(first.intervalDays).toBe(1);

    const second = scheduleSentenceReview(
      first,
      {
        itemId: 's-2',
        status: 'fada_warning',
        revealedCount: 0,
        totalTokens: 6,
      },
      NOW
    );
    expect(second.intervalDays).toBe(2);
  });

  it('resets and re-queues immediately when >50% words are revealed, incorrect, or skipped', () => {
    const existing: SrsRecord = {
      itemId: 's-3',
      itemType: 'sentence',
      intervalDays: 14,
      dueAt: NOW + 14 * DAY_MS,
      reviewCount: 4,
      correctCount: 4,
      lastReviewedAt: NOW - DAY_MS,
    };

    const tooManyHints = scheduleSentenceReview(
      existing,
      {
        itemId: 's-3',
        status: 'correct',
        revealedCount: 4,
        totalTokens: 6, // 4/6 = 66.7% > 50%
      },
      NOW
    );
    expect(tooManyHints.intervalDays).toBe(0);
    expect(tooManyHints.dueAt).toBe(NOW);

    const wrong = scheduleSentenceReview(
      existing,
      {
        itemId: 's-3',
        status: 'incorrect',
        revealedCount: 0,
        totalTokens: 6,
      },
      NOW
    );
    expect(wrong.intervalDays).toBe(0);
    expect(wrong.dueAt).toBe(NOW);

    const skipped = scheduleSentenceReview(
      existing,
      {
        itemId: 's-3',
        status: 'skipped',
        revealedCount: 0,
        totalTokens: 6,
      },
      NOW
    );
    expect(skipped.intervalDays).toBe(0);
    expect(skipped.dueAt).toBe(NOW);
  });
});

describe('schedulePassageReview', () => {
  it('advances full ladder (1d -> 3d -> 7d -> 14d -> 30d) when all questions are correct with 0–1 lookups', () => {
    let rec: SrsRecord | undefined;
    for (const step of [1, 3, 7, 14, 30]) {
      rec = schedulePassageReview(
        rec,
        {
          itemId: 'p-1',
          correctCount: 4,
          totalQuestions: 4,
          uniqueLookups: 1,
        },
        NOW
      );
      expect(rec.intervalDays).toBe(step);
    }
  });

  it('uses modest progression (1d -> 2d) when >=70% correct or 100% correct with 2+ lookups', () => {
    const partial = schedulePassageReview(
      undefined,
      {
        itemId: 'p-2',
        correctCount: 3,
        totalQuestions: 4, // 75% >= 70%
        uniqueLookups: 0,
      },
      NOW
    );
    expect(partial.intervalDays).toBe(1);

    const manyLookups = schedulePassageReview(
      partial,
      {
        itemId: 'p-2',
        correctCount: 4,
        totalQuestions: 4,
        uniqueLookups: 4, // >1 lookups
      },
      NOW
    );
    expect(manyLookups.intervalDays).toBe(2);
  });

  it('resets interval to 0 when <70% of passage questions are answered correctly', () => {
    const existing: SrsRecord = {
      itemId: 'p-3',
      itemType: 'passage',
      intervalDays: 7,
      dueAt: NOW + 7 * DAY_MS,
      reviewCount: 3,
      correctCount: 3,
      lastReviewedAt: NOW - DAY_MS,
    };

    const failed = schedulePassageReview(
      existing,
      {
        itemId: 'p-3',
        correctCount: 2,
        totalQuestions: 3, // 66.7% < 70%
        uniqueLookups: 0,
      },
      NOW
    );
    expect(failed.intervalDays).toBe(0);
    expect(failed.dueAt).toBe(NOW);
  });
});

describe('buildPracticeQueue', () => {
  it('orders due items first, unseen items second, and future review items third', () => {
    const items = [
      { id: 'future-review' },
      { id: 'unseen-1' },
      { id: 'due-newer' },
      { id: 'unseen-2' },
      { id: 'due-older' },
    ];

    const srsMap: Record<string, SrsRecord> = {
      'future-review': {
        itemId: 'future-review',
        itemType: 'sentence',
        intervalDays: 7,
        dueAt: NOW + 5 * DAY_MS,
        reviewCount: 2,
        correctCount: 2,
        lastReviewedAt: NOW,
      },
      'due-newer': {
        itemId: 'due-newer',
        itemType: 'sentence',
        intervalDays: 1,
        dueAt: NOW - 1000,
        reviewCount: 1,
        correctCount: 1,
        lastReviewedAt: NOW - DAY_MS,
      },
      'due-older': {
        itemId: 'due-older',
        itemType: 'sentence',
        intervalDays: 0,
        dueAt: NOW - 50_000,
        reviewCount: 1,
        correctCount: 0,
        lastReviewedAt: NOW - 50_000,
      },
    };

    const queue = buildPracticeQueue(items, srsMap, NOW);
    expect(queue.map((i) => i.id)).toEqual([
      'due-older',
      'due-newer',
      'unseen-1',
      'unseen-2',
      'future-review',
    ]);
  });
});
