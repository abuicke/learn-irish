import { describe, expect, it } from 'vitest';
import { SAMPLE_DECK_TEMPLATE } from './deckSchema';
import { applyApostropheShorthand, insertAtCursor } from './fadaInput';
import {
  type StorageLike,
  createBackupPayload,
  incrementTokenStruggles,
  loadStats,
  parseAndValidateBackup,
  restoreBackupPayload,
  saveImportedDecks,
  saveStats,
  saveStruggles,
} from './storage';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

describe('fadaInput helpers', () => {
  it('inserts fada characters at cursor selection and updates cursor index', () => {
    const res = insertAtCursor('T bron orm', 1, 1, 'á');
    expect(res.value).toBe('Tá bron orm');
    expect(res.cursorIndex).toBe(2);
  });

  it('converts apostrophe vowel shorthand in place while preserving mid-string cursor position', () => {
    const mid = applyApostropheShorthand("Ta' bron orm", 3);
    expect(mid.value).toBe('Tá bron orm');
    expect(mid.cursorIndex).toBe(2);
    expect(mid.replaced).toBe(true);

    const upper = applyApostropheShorthand("E'ire agus U'na");
    expect(upper.value).toBe('Éire agus Úna');

    // Preserves consonant apostrophes in Irish such as m'athair and d'ith
    const consonantElision = applyApostropheShorthand("m'athair agus d'ith");
    expect(consonantElision.value).toBe("m'athair agus d'ith");
    expect(consonantElision.replaced).toBe(false);
  });
});

describe('storage & JSON backup roundtrip', () => {
  it('persists stats, struggles, and imported decks and round-trips backup JSON', () => {
    const memA = createMemoryStorage();
    saveStats(
      {
        sessionScore: 120,
        totalPoints: 540,
        currentStreak: 4,
        bestStreak: 9,
      },
      memA
    );

    const struggles = incrementTokenStruggles(
      {},
      [{ ga: 'orm', gloss: 'on me', lemma: 'ar' }],
      1000
    );
    saveStruggles(struggles, memA);
    saveImportedDecks(
      [{ filename: 'a1-food-and-drink.json', deck: SAMPLE_DECK_TEMPLATE }],
      memA
    );

    const exported = JSON.stringify(createBackupPayload(memA));
    const parsed = parseAndValidateBackup(exported);
    expect(parsed.valid).toBe(true);
    if (!parsed.valid) return;

    const memB = createMemoryStorage();
    restoreBackupPayload(parsed.data, memB);
    expect(loadStats(memB)).toEqual({
      sessionScore: 120,
      totalPoints: 540,
      currentStreak: 4,
      bestStreak: 9,
    });
  });
});
