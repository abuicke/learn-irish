import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  SAMPLE_DECK_TEMPLATE,
  validateDeckCollectionUniqueness,
  validateDeckFile,
  validateFilenameMatchesMetadata,
} from './deckSchema';
import { loadBuiltInDeckEntries } from './decks';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DECKS_DIR = path.resolve(__dirname, '../data/decks');

describe('Built-in JSON Decks in src/data/decks/', () => {
  const jsonFiles = fs
    .readdirSync(DECKS_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  it('discovers all starter JSON deck files via both filesystem and import.meta.glob', () => {
    expect(jsonFiles.length).toBeGreaterThanOrEqual(3);
    expect(jsonFiles).toEqual(
      expect.arrayContaining([
        'a1-everyday-essentials.json',
        'a2-daily-life-and-verbs.json',
        'b1-idioms-and-mutations.json',
      ])
    );

    const globEntries = loadBuiltInDeckEntries();
    expect(globEntries.map((e) => e.filename)).toEqual(jsonFiles);
  });

  it('validates schema, <difficulty>-<topicSlug>.json filename parity, non-empty tokens, and exact token-to-sentence fidelity', () => {
    const validatedEntries = [];
    let totalSentences = 0;
    let totalPassages = 0;

    for (const filename of jsonFiles) {
      const fullPath = path.join(DECKS_DIR, filename);
      const raw = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));

      const validation = validateDeckFile(raw, filename);
      expect(
        validation.valid,
        validation.valid ? '' : validation.errors.join('\n')
      ).toBe(true);
      if (!validation.valid) continue;

      const { deck } = validation;
      const parity = validateFilenameMatchesMetadata(filename, deck);
      expect(parity.valid, parity.error).toBe(true);
      expect(filename).toBe(
        `${deck.metadata.difficulty.toLowerCase()}-${deck.metadata.topicSlug}.json`
      );

      totalSentences += deck.sentences.length;
      totalPassages += deck.passages?.length ?? 0;

      const isLegacyStarter =
        deck.metadata.id === 'a1-everyday-essentials' ||
        deck.metadata.id === 'a2-daily-life-and-verbs' ||
        deck.metadata.id === 'b1-idioms-and-mutations';

      if (!isLegacyStarter) {
        expect(deck.sentences.length).toBeGreaterThanOrEqual(12);
        expect(deck.sentences.length).toBeLessThanOrEqual(15);
      }

      const syntheticDoublingRegex =
        /\b\p{L}+(?:im|aim|ím|amar|eamar|imid|aimid|faimid|fimid)\s+(?:mé|muid|sinn)\b/iu;

      // Check every Sentence has non-empty tokens that reconstruct sentence.irish
      for (const sentence of deck.sentences) {
        expect(sentence.tokens.length).toBeGreaterThan(0);
        const reconstructed = sentence.tokens
          .map((t) => `${t.ga}${t.punctuation ?? ''}`)
          .join(' ');
        expect(reconstructed).toBe(sentence.irish);
        expect(sentence.irish).not.toMatch(syntheticDoublingRegex);
        for (const variant of sentence.acceptedIrish) {
          expect(variant).not.toMatch(syntheticDoublingRegex);
        }
      }

      // Check every ReadingPassage has valid question types, bounds, and sentence references
      const passages = deck.passages ?? [];
      expect(passages.length).toBe(2);
      const formatsInDeck = new Set(passages.map((p) => p.format));
      expect(formatsInDeck.size).toBe(2);

      const questionTypesInDeck = new Set<string>();
      let notMentionedCountInDeck = 0;

      for (const passage of passages) {
        const len = passage.sentences.length;
        if (deck.metadata.difficulty === 'A1') {
          expect(len).toBeGreaterThanOrEqual(5);
          expect(len).toBeLessThanOrEqual(6);
        } else if (deck.metadata.difficulty === 'A2') {
          expect(len).toBeGreaterThanOrEqual(6);
          expect(len).toBeLessThanOrEqual(7);
        } else if (
          deck.metadata.difficulty === 'B1' ||
          deck.metadata.difficulty === 'B2'
        ) {
          expect(len).toBeGreaterThanOrEqual(6);
          expect(len).toBeLessThanOrEqual(8);
        } else if (deck.metadata.difficulty === 'C1') {
          expect(len).toBeGreaterThanOrEqual(7);
          expect(len).toBeLessThanOrEqual(9);
        }

        expect(passage.questions.length).toBeGreaterThanOrEqual(3);
        expect(passage.questions.length).toBeLessThanOrEqual(4);

        const passageSentenceIds = new Set(passage.sentences.map((s) => s.id));
        expect(passageSentenceIds.size).toBe(passage.sentences.length);

        for (const pSentence of passage.sentences) {
          expect(pSentence.tokens.length).toBeGreaterThan(0);
          const reconstructed = pSentence.tokens
            .map((t) => `${t.ga}${t.punctuation ?? ''}`)
            .join(' ');
          expect(reconstructed).toBe(pSentence.irish);
          expect(pSentence.irish).not.toMatch(syntheticDoublingRegex);
        }

        for (const q of passage.questions) {
          questionTypesInDeck.add(q.type);

          if (
            deck.metadata.difficulty === 'A1' ||
            deck.metadata.difficulty === 'A2'
          ) {
            expect(q.promptLanguage).toBe('en');
          } else {
            expect(q.promptLanguage).toBe('ga');
          }

          if (q.type === 'mcq') {
            expect(q.correctOptionIndex).toBeGreaterThanOrEqual(0);
            expect(q.correctOptionIndex).toBeLessThan(q.options.length);
            if (q.evidenceSentenceId) {
              expect(passageSentenceIds.has(q.evidenceSentenceId)).toBe(true);
            }
          } else if (q.type === 'tfnm') {
            if (q.correctAnswer === 'not-mentioned') {
              notMentionedCountInDeck += 1;
              expect(q.evidenceSentenceId).toBeUndefined();
            } else if (q.evidenceSentenceId) {
              expect(passageSentenceIds.has(q.evidenceSentenceId)).toBe(true);
            }
          } else if (q.type === 'evidence') {
            expect(q.correctSentenceIds.length).toBeGreaterThan(0);
            for (const sid of q.correctSentenceIds) {
              expect(passageSentenceIds.has(sid)).toBe(true);
            }
          }
        }
      }

      if (passages.length > 0) {
        expect(Array.from(questionTypesInDeck).sort()).toEqual([
          'evidence',
          'mcq',
          'tfnm',
        ]);
        expect(notMentionedCountInDeck).toBeGreaterThanOrEqual(1);
      }

      validatedEntries.push({ filename, deck });
    }

    expect(totalSentences).toBeGreaterThanOrEqual(30);
    expect(totalPassages).toBeGreaterThanOrEqual(6);

    const uniqueness = validateDeckCollectionUniqueness(validatedEntries);
    expect(uniqueness.valid, uniqueness.errors.join('\n')).toBe(true);
  });
});

describe('Deck Schema Runtime Guard Negative Tests', () => {
  it('rejects filename mismatches against metadata.difficulty and metadata.topicSlug', () => {
    const mismatch = validateDeckFile(
      SAMPLE_DECK_TEMPLATE,
      'b2-wrong-filename.json'
    );
    expect(mismatch.valid).toBe(false);
    if (!mismatch.valid) {
      expect(mismatch.errors[0]).toContain('a1-food-and-drink.json');
    }
  });

  it('rejects decks with zero sentences and zero passages', () => {
    const emptyDeck = {
      ...SAMPLE_DECK_TEMPLATE,
      sentences: [],
      passages: [],
    };
    const res = validateDeckFile(emptyDeck);
    expect(res.valid).toBe(false);
  });

  it('rejects invalid passage question references (out-of-bounds MCQ or unknown evidenceSentenceId)', () => {
    const brokenPassage = structuredClone(SAMPLE_DECK_TEMPLATE);
    const firstPassage = brokenPassage.passages![0]!;
    firstPassage.questions = [
      {
        id: 'bad-mcq',
        type: 'mcq',
        prompt: 'Broken?',
        promptLanguage: 'en',
        options: ['A', 'B', 'C'],
        correctOptionIndex: 5,
        explanation: 'Out of bounds',
        evidenceSentenceId: 'non-existent-s99',
      },
    ];

    const res = validateDeckFile(brokenPassage);
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.errors.join(' ')).toContain('out of bounds');
      expect(res.errors.join(' ')).toContain('non-existent-s99');
    }
  });

  it('detects duplicate sentence or passage IDs across decks', () => {
    const copyA = structuredClone(SAMPLE_DECK_TEMPLATE);
    const copyB = structuredClone(SAMPLE_DECK_TEMPLATE);
    copyB.metadata.topicSlug = 'second-topic';
    copyB.metadata.id = 'a1-second-topic';
    // Leave copyB sentence ID identical to copyA to trigger cross-deck duplicate error

    const check = validateDeckCollectionUniqueness([
      { filename: 'a1-food-and-drink.json', deck: copyA },
      { filename: 'a1-second-topic.json', deck: copyB },
    ]);
    expect(check.valid).toBe(false);
    expect(check.errors.join(' ')).toContain('Duplicate sentence ID');
  });
});
