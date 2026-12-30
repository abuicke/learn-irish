import type {
  ReadingQuestion,
  Sentence,
  TfnmAnswer,
  TranslationDirection,
} from '../types/irish';

export type SentenceGradeStatus = 'correct' | 'fada_warning' | 'incorrect';

export interface FadaWordDiff {
  userWord: string;
  expectedWord: string;
  hasFadaIssue: boolean;
}

export interface SentenceGradeResult {
  status: SentenceGradeStatus;
  matchedReference: string | null;
  potentialScore: number;
  earnedScore: number;
  fadaDiffs: FadaWordDiff[];
}

export interface ReadingQuestionSubmission {
  selectedOptionIndex?: number;
  tfnmAnswer?: TfnmAnswer;
  selectedSentenceId?: string;
}

export interface ReadingQuestionGradeResult {
  correct: boolean;
  explanation: string;
  evidenceSentenceIds: string[];
}

export interface PassageScoreBreakdown {
  totalQuestions: number;
  correctCount: number;
  uniqueLookups: number;
  basePoints: number;
  lookupDeduction: number;
  flooredPoints: number;
  zeroLookupBonus: number;
  totalScore: number;
}

const ENGLISH_CONTRACTION_RULES: Array<[RegExp, string]> = [
  [/\bi'm\b/g, 'i am'],
  [/\byou're\b/g, 'you are'],
  [/\bwe're\b/g, 'we are'],
  [/\bthey're\b/g, 'they are'],
  [/\bhe's\b/g, 'he is'],
  [/\bshe's\b/g, 'she is'],
  [/\bit's\b/g, 'it is'],
  [/\bthat's\b/g, 'that is'],
  [/\bthere's\b/g, 'there is'],
  [/\bhere's\b/g, 'here is'],
  [/\bwhat's\b/g, 'what is'],
  [/\bwho's\b/g, 'who is'],
  [/\bwhere's\b/g, 'where is'],
  [/\bhow's\b/g, 'how is'],
  [/\blet's\b/g, 'let us'],
  [/\bcan't\b/g, 'can not'],
  [/\bcannot\b/g, 'can not'],
  [/\bwon't\b/g, 'will not'],
  [/\bshan't\b/g, 'shall not'],
  [/\bdon't\b/g, 'do not'],
  [/\bdoesn't\b/g, 'does not'],
  [/\bdidn't\b/g, 'did not'],
  [/\bisn't\b/g, 'is not'],
  [/\baren't\b/g, 'are not'],
  [/\bwasn't\b/g, 'was not'],
  [/\bweren't\b/g, 'were not'],
  [/\bhaven't\b/g, 'have not'],
  [/\bhasn't\b/g, 'has not'],
  [/\bhadn't\b/g, 'had not'],
  [/\bwouldn't\b/g, 'would not'],
  [/\bcouldn't\b/g, 'could not'],
  [/\bshouldn't\b/g, 'should not'],
  [/\bmustn't\b/g, 'must not'],
  [/\bi've\b/g, 'i have'],
  [/\byou've\b/g, 'you have'],
  [/\bwe've\b/g, 'we have'],
  [/\bthey've\b/g, 'they have'],
  [/\bi'll\b/g, 'i will'],
  [/\byou'll\b/g, 'you will'],
  [/\bhe'll\b/g, 'he will'],
  [/\bshe'll\b/g, 'she will'],
  [/\bit'll\b/g, 'it will'],
  [/\bwe'll\b/g, 'we will'],
  [/\bthey'll\b/g, 'they will'],
  [/\bi'd\b/g, 'i would'],
  [/\byou'd\b/g, 'you would'],
  [/\bhe'd\b/g, 'he would'],
  [/\bshe'd\b/g, 'she would'],
  [/\bwe'd\b/g, 'we would'],
  [/\bthey'd\b/g, 'they would'],
];

/**
 * Strips acute accents / diacritics (á -> a, É -> E, etc.).
 */
export function stripFadas(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normalizes text for answer comparison:
 * - Unifies curly quotes/apostrophes
 * - Lowercases
 * - Strips leading/trailing punctuation and non-lexical sentence punctuation
 * - Collapses extra whitespace
 */
export function normalizeText(input: string): string {
  return input
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
    .replace(/^[.,!?;:"'()[\]{}—–-\s]+/, '')
    .replace(/[.,!?;:"'()[\]{}—–-\s]+$/, '')
    .replace(/[.,!?;:"()[\]{}—–]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes English text and expands common contractions so equivalents
 * like "I'm" / "I am", "don't" / "do not", "can't" / "cannot" match.
 */
export function normalizeEnglishWithContractions(input: string): string {
  let normalized = normalizeText(input);
  for (const [pattern, replacement] of ENGLISH_CONTRACTION_RULES) {
    normalized = normalized.replace(pattern, replacement);
  }
  return normalized.replace(/\s+/g, ' ').trim();
}

function cleanWordToken(word: string): string {
  return word
    .replace(/[’‘`]/g, "'")
    .replace(/^[.,!?;:"()[\]{}—–]+/, '')
    .replace(/[.,!?;:"()[\]{}—–]+$/, '');
}

/**
 * Builds a word-by-word diff showing which words had missing or misplaced fadas.
 */
export function buildFadaWordDiffs(userAnswer: string, expectedIrish: string): FadaWordDiff[] {
  const userTokens = userAnswer
    .trim()
    .split(/\s+/)
    .map(cleanWordToken)
    .filter((w) => w.length > 0);
  const expectedTokens = expectedIrish
    .trim()
    .split(/\s+/)
    .map(cleanWordToken)
    .filter((w) => w.length > 0);

  const length = Math.max(userTokens.length, expectedTokens.length);
  const diffs: FadaWordDiff[] = [];

  for (let i = 0; i < length; i++) {
    const userWord = userTokens[i] ?? '';
    const expectedWord = expectedTokens[i] ?? '';
    const exactMatch = userWord.toLowerCase() === expectedWord.toLowerCase();
    diffs.push({
      userWord,
      expectedWord,
      hasFadaIssue: !exactMatch,
    });
  }

  return diffs;
}

/**
 * Live potential score for Sentence Modes (Mode A & Mode B):
 * - If all words were revealed: 0 points
 * - Otherwise: 10 * (unrevealed tokens) + (+5 Zero-Hint Bonus if 0 revealed)
 */
export function calculateSentencePotentialScore(
  totalTokens: number,
  revealedCount: number
): number {
  if (totalTokens <= 0) return 0;
  const clampedRevealed = Math.max(0, Math.min(revealedCount, totalTokens));
  const unrevealedCount = totalTokens - clampedRevealed;

  if (unrevealedCount <= 0) {
    return 0;
  }

  const base = 10 * unrevealedCount;
  const zeroHintBonus = clampedRevealed === 0 ? 5 : 0;
  return base + zeroHintBonus;
}

/**
 * Final earned score for a sentence submission:
 * - 'correct': 100% of potentialScore
 * - 'fada_warning': 80% of potentialScore (rounded down)
 * - 'incorrect': 0
 */
export function calculateSentenceEarnedScore(
  potentialScore: number,
  status: SentenceGradeStatus
): number {
  if (status === 'incorrect' || potentialScore <= 0) {
    return 0;
  }
  if (status === 'fada_warning') {
    return Math.floor((potentialScore * 80) / 100);
  }
  return potentialScore;
}

function uniqueCandidates(primary: string, extras: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of [primary, ...extras]) {
    const trimmed = item.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * Grades a user answer in Mode A (irish-to-english) or Mode B (english-to-irish).
 */
export function gradeSentenceAnswer(
  sentence: Sentence,
  userAnswer: string,
  direction: TranslationDirection,
  revealedCount: number
): SentenceGradeResult {
  const potentialScore = calculateSentencePotentialScore(
    sentence.tokens.length,
    revealedCount
  );

  const normalizedInput = normalizeText(userAnswer);
  if (!normalizedInput) {
    return {
      status: 'incorrect',
      matchedReference: null,
      potentialScore,
      earnedScore: 0,
      fadaDiffs: [],
    };
  }

  if (direction === 'irish-to-english') {
    const candidates = uniqueCandidates(sentence.english, sentence.acceptedEnglish);
    const expandedInput = normalizeEnglishWithContractions(userAnswer);

    for (const candidate of candidates) {
      if (
        normalizeText(candidate) === normalizedInput ||
        normalizeEnglishWithContractions(candidate) === expandedInput
      ) {
        return {
          status: 'correct',
          matchedReference: candidate,
          potentialScore,
          earnedScore: calculateSentenceEarnedScore(potentialScore, 'correct'),
          fadaDiffs: [],
        };
      }
    }

    return {
      status: 'incorrect',
      matchedReference: null,
      potentialScore,
      earnedScore: 0,
      fadaDiffs: [],
    };
  }

  // Mode B: English -> Irish
  const irishCandidates = uniqueCandidates(sentence.irish, sentence.acceptedIrish);

  // 1. Exact normalized match (fadas intact)
  for (const candidate of irishCandidates) {
    if (normalizeText(candidate) === normalizedInput) {
      return {
        status: 'correct',
        matchedReference: candidate,
        potentialScore,
        earnedScore: calculateSentenceEarnedScore(potentialScore, 'correct'),
        fadaDiffs: [],
      };
    }
  }

  // 2. Diacritic-stripped fada check
  const strippedInput = stripFadas(normalizedInput);
  for (const candidate of irishCandidates) {
    if (stripFadas(normalizeText(candidate)) === strippedInput) {
      return {
        status: 'fada_warning',
        matchedReference: candidate,
        potentialScore,
        earnedScore: calculateSentenceEarnedScore(potentialScore, 'fada_warning'),
        fadaDiffs: buildFadaWordDiffs(userAnswer, candidate),
      };
    }
  }

  return {
    status: 'incorrect',
    matchedReference: null,
    potentialScore,
    earnedScore: 0,
    fadaDiffs: [],
  };
}

/**
 * Grades a single Reading Comprehension question (mcq, tfnm, or evidence).
 */
export function gradeReadingQuestion(
  question: ReadingQuestion,
  submission: ReadingQuestionSubmission
): ReadingQuestionGradeResult {
  if (question.type === 'mcq') {
    const correct = submission.selectedOptionIndex === question.correctOptionIndex;
    return {
      correct,
      explanation: question.explanation,
      evidenceSentenceIds: question.evidenceSentenceId ? [question.evidenceSentenceId] : [],
    };
  }

  if (question.type === 'tfnm') {
    const correct = submission.tfnmAnswer === question.correctAnswer;
    return {
      correct,
      explanation: question.explanation,
      evidenceSentenceIds: question.evidenceSentenceId ? [question.evidenceSentenceId] : [],
    };
  }

  // question.type === 'evidence'
  const selected = submission.selectedSentenceId ?? '';
  const correct = question.correctSentenceIds.includes(selected);
  return {
    correct,
    explanation: question.explanation,
    evidenceSentenceIds: question.correctSentenceIds,
  };
}

/**
 * Computes full passage score breakdown for Mode C (Reading Comprehension):
 * - +20 points per correctly answered question
 * - -2 points per unique word token looked up via click-to-gloss
 *   (only deducted against earned points, floored at 5 points per correct question)
 * - +10 Zero-Lookup Bonus if ALL questions are answered correctly with 0 lookups
 */
export function calculatePassageScore(
  totalQuestions: number,
  correctCount: number,
  uniqueLookups: number
): PassageScoreBreakdown {
  const safeTotal = Math.max(0, totalQuestions);
  const safeCorrect = Math.max(0, Math.min(correctCount, safeTotal));
  const safeLookups = Math.max(0, uniqueLookups);

  if (safeCorrect === 0) {
    return {
      totalQuestions: safeTotal,
      correctCount: 0,
      uniqueLookups: safeLookups,
      basePoints: 0,
      lookupDeduction: 0,
      flooredPoints: 0,
      zeroLookupBonus: 0,
      totalScore: 0,
    };
  }

  const basePoints = 20 * safeCorrect;
  const rawDeduction = 2 * safeLookups;
  const floorPoints = 5 * safeCorrect;
  const flooredPoints = Math.max(floorPoints, basePoints - rawDeduction);
  const effectiveDeduction = basePoints - flooredPoints;
  const zeroLookupBonus =
    safeTotal > 0 && safeCorrect === safeTotal && safeLookups === 0 ? 10 : 0;

  return {
    totalQuestions: safeTotal,
    correctCount: safeCorrect,
    uniqueLookups: safeLookups,
    basePoints,
    lookupDeduction: effectiveDeduction,
    flooredPoints,
    zeroLookupBonus,
    totalScore: flooredPoints + zeroLookupBonus,
  };
}

/**
 * Live potential score while reading / answering passage questions,
 * assuming all remaining unanswered questions are answered correctly.
 */
export function calculatePassagePotentialScore(
  totalQuestions: number,
  answeredCount: number,
  correctSoFar: number,
  uniqueLookups: number
): number {
  const safeTotal = Math.max(0, totalQuestions);
  const safeAnswered = Math.max(0, Math.min(answeredCount, safeTotal));
  const remaining = safeTotal - safeAnswered;
  const maxPossibleCorrect = Math.min(safeTotal, Math.max(0, correctSoFar) + remaining);
  return calculatePassageScore(safeTotal, maxPossibleCorrect, uniqueLookups).totalScore;
}
