import { describe, expect, it } from 'vitest';
import type { ReadingQuestion, Sentence } from '../types/irish';
import {
  calculatePassagePotentialScore,
  calculatePassageScore,
  calculateSentenceEarnedScore,
  calculateSentencePotentialScore,
  gradeReadingQuestion,
  gradeSentenceAnswer,
} from './grading';

const sampleSentence: Sentence = {
  id: 'test-sentence-01',
  irish: 'Tá brón orm, ní thuigim.',
  english: 'I am sorry, I do not understand.',
  acceptedEnglish: ["I'm sorry, I don't understand.", 'Sorry, I do not understand.'],
  acceptedIrish: ['Tá brón orm ní thuigim'],
  dialect: 'standard',
  difficulty: 'A1',
  tags: ['prepositional-pronouns', 'mutations', 'everyday'],
  tokens: [
    { ga: 'Tá', gloss: 'is', lemma: 'bí' },
    { ga: 'brón', gloss: 'sorrow', lemma: 'brón' },
    { ga: 'orm', gloss: 'on me', lemma: 'ar', punctuation: ',' },
    { ga: 'ní', gloss: 'not', lemma: 'ní' },
    { ga: 'thuigim', gloss: 'I understand', lemma: 'tuig', punctuation: '.' },
  ],
};

describe('calculateSentencePotentialScore & calculateSentenceEarnedScore', () => {
  it('calculates 10 * unrevealed + 5 zero-hint bonus when 0 words are revealed', () => {
    expect(calculateSentencePotentialScore(5, 0)).toBe(55);
    expect(calculateSentencePotentialScore(4, 0)).toBe(45);
  });

  it('drops the +5 bonus as soon as 1 word is revealed and deducts 10 per reveal', () => {
    expect(calculateSentencePotentialScore(5, 1)).toBe(40);
    expect(calculateSentencePotentialScore(5, 3)).toBe(20);
    expect(calculateSentencePotentialScore(5, 4)).toBe(10);
  });

  it('returns 0 when all words are revealed', () => {
    expect(calculateSentencePotentialScore(5, 5)).toBe(0);
    expect(calculateSentencePotentialScore(5, 8)).toBe(0);
  });

  it('awards 80% rounded down on fada_warning and 0 on incorrect', () => {
    expect(calculateSentenceEarnedScore(55, 'correct')).toBe(55);
    expect(calculateSentenceEarnedScore(55, 'fada_warning')).toBe(44);
    expect(calculateSentenceEarnedScore(45, 'fada_warning')).toBe(36);
    expect(calculateSentenceEarnedScore(15, 'fada_warning')).toBe(12);
    expect(calculateSentenceEarnedScore(10, 'fada_warning')).toBe(8);
    expect(calculateSentenceEarnedScore(55, 'incorrect')).toBe(0);
  });
});

describe('gradeSentenceAnswer — Mode A (Irish -> English)', () => {
  it('grades exact normalized matches ignoring case, extra whitespace, and punctuation', () => {
    const res = gradeSentenceAnswer(
      sampleSentence,
      '  i am sorry,   i do not understand!  ',
      'irish-to-english',
      0
    );
    expect(res.status).toBe('correct');
    expect(res.earnedScore).toBe(55);
  });

  it('accepts English contractions and expanded equivalents (I am/I’m, don’t/do not, can’t/cannot, it’s/it is)', () => {
    const contractionSentence: Sentence = {
      ...sampleSentence,
      english: "It's late and I can't stay.",
      acceptedEnglish: [],
    };

    const expandedRes = gradeSentenceAnswer(
      contractionSentence,
      'It is late and I cannot stay',
      'irish-to-english',
      1
    );
    expect(expandedRes.status).toBe('correct');
    expect(expandedRes.earnedScore).toBe(40);

    const contractedRes = gradeSentenceAnswer(
      sampleSentence,
      "I'm sorry I don't understand",
      'irish-to-english',
      2
    );
    expect(contractedRes.status).toBe('correct');
    expect(contractedRes.earnedScore).toBe(30);
  });

  it('awards 0 points when all words were revealed while still marking correct', () => {
    const res = gradeSentenceAnswer(
      sampleSentence,
      'I am sorry, I do not understand.',
      'irish-to-english',
      5
    );
    expect(res.status).toBe('correct');
    expect(res.potentialScore).toBe(0);
    expect(res.earnedScore).toBe(0);
  });
});

describe('gradeSentenceAnswer — Mode B (English -> Irish)', () => {
  it('awards full points when Irish fadas match accurately', () => {
    const res = gradeSentenceAnswer(
      sampleSentence,
      'Tá brón orm, ní thuigim.',
      'english-to-irish',
      0
    );
    expect(res.status).toBe('correct');
    expect(res.earnedScore).toBe(55);
    expect(res.fadaDiffs).toHaveLength(0);
  });

  it('returns fada_warning with 80% points and pinpoints missing or misplaced fadas', () => {
    const res = gradeSentenceAnswer(
      sampleSentence,
      'Ta bron órm, ní thuigim.',
      'english-to-irish',
      0
    );
    expect(res.status).toBe('fada_warning');
    expect(res.potentialScore).toBe(55);
    expect(res.earnedScore).toBe(44);

    const flaggedWords = res.fadaDiffs.filter((d) => d.hasFadaIssue);
    expect(flaggedWords.map((d) => d.userWord)).toEqual(['Ta', 'bron', 'órm']);
    expect(flaggedWords.map((d) => d.expectedWord)).toEqual(['Tá', 'brón', 'orm']);
  });

  it('marks genuinely wrong Irish translations as incorrect with 0 points', () => {
    const res = gradeSentenceAnswer(
      sampleSentence,
      'Tá áthas orm inniu.',
      'english-to-irish',
      0
    );
    expect(res.status).toBe('incorrect');
    expect(res.earnedScore).toBe(0);
  });
});

describe('gradeReadingQuestion & calculatePassageScore (Mode C)', () => {
  const mcq: ReadingQuestion = {
    id: 'q1',
    type: 'mcq',
    prompt: 'Where is she going?',
    promptLanguage: 'en',
    options: ['Dublin', 'Galway', 'Cork'],
    correctOptionIndex: 1,
    explanation: 'She is going to Galway.',
    evidenceSentenceId: 's2',
  };

  const tfnm: ReadingQuestion = {
    id: 'q2',
    type: 'tfnm',
    prompt: 'The train was cancelled.',
    promptLanguage: 'en',
    correctAnswer: 'not-mentioned',
    explanation: 'Train cancellations are not mentioned.',
  };

  const evidence: ReadingQuestion = {
    id: 'q3',
    type: 'evidence',
    prompt: 'Click the proving sentence.',
    promptLanguage: 'en',
    correctSentenceIds: ['s3', 's4'],
    explanation: 'Sentences 3 and 4 prove this.',
  };

  it('grades mcq, tfnm, and evidence questions accurately', () => {
    expect(gradeReadingQuestion(mcq, { selectedOptionIndex: 1 }).correct).toBe(true);
    expect(gradeReadingQuestion(mcq, { selectedOptionIndex: 0 }).correct).toBe(false);

    expect(gradeReadingQuestion(tfnm, { tfnmAnswer: 'not-mentioned' }).correct).toBe(
      true
    );
    expect(gradeReadingQuestion(tfnm, { tfnmAnswer: 'false' }).correct).toBe(false);

    expect(
      gradeReadingQuestion(evidence, { selectedSentenceId: 's4' }).correct
    ).toBe(true);
    expect(
      gradeReadingQuestion(evidence, { selectedSentenceId: 's1' }).correct
    ).toBe(false);
  });

  it('awards +10 Zero-Lookup Bonus when all questions are correct with 0 lookups', () => {
    const score = calculatePassageScore(4, 4, 0);
    expect(score.basePoints).toBe(80);
    expect(score.zeroLookupBonus).toBe(10);
    expect(score.totalScore).toBe(90);
  });

  it('deducts 2 points per unique lookup and drops zero-lookup bonus', () => {
    const score = calculatePassageScore(4, 4, 3);
    expect(score.basePoints).toBe(80);
    expect(score.lookupDeduction).toBe(6);
    expect(score.zeroLookupBonus).toBe(0);
    expect(score.totalScore).toBe(74);
  });

  it('floors lookup deductions at 5 points per correct question and never goes negative', () => {
    const heavyLookup = calculatePassageScore(4, 3, 50);
    // 3 correct -> base 60, floor is 5 * 3 = 15
    expect(heavyLookup.totalScore).toBe(15);

    const zeroCorrect = calculatePassageScore(4, 0, 12);
    expect(zeroCorrect.totalScore).toBe(0);
  });

  it('updates live potential passage score as lookups and answers happen', () => {
    // 4 questions, 0 answered, 0 lookups -> 80 + 10 = 90
    expect(calculatePassagePotentialScore(4, 0, 0, 0)).toBe(90);
    // 4 questions, 0 answered, 1 lookup -> 80 - 2 = 78
    expect(calculatePassagePotentialScore(4, 0, 0, 1)).toBe(78);
    // 4 questions, 1 answered (wrong -> 0 correct so far), 1 lookup -> max 3 correct = 60 - 2 = 58
    expect(calculatePassagePotentialScore(4, 1, 0, 1)).toBe(58);
  });
});
