import { z } from 'zod';
import type {
  DeckFile,
  DeckMetadata,
  Dialect,
  Difficulty,
  GrammarTag,
  ReadingFormat,
  TfnmAnswer,
} from '../types/irish';

export const DIALECTS: readonly Dialect[] = [
  'standard',
  'munster',
  'connacht',
  'ulster',
];

export const DIFFICULTIES: readonly Difficulty[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export const GRAMMAR_TAGS: readonly GrammarTag[] = [
  'irregular-verbs',
  'prepositional-pronouns',
  'copula',
  'mutations',
  'everyday',
];

export const READING_FORMATS: readonly ReadingFormat[] = [
  'dialogue',
  'message',
  'notice',
  'story',
  'article',
];

export const TFNM_ANSWERS: readonly TfnmAnswer[] = [
  'true',
  'false',
  'not-mentioned',
];

const KEBAB_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const DialectSchema = z.enum(['standard', 'munster', 'connacht', 'ulster']);
export const DifficultySchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1']);
export const GrammarTagSchema = z.enum([
  'irregular-verbs',
  'prepositional-pronouns',
  'copula',
  'mutations',
  'everyday',
]);
export const ReadingFormatSchema = z.enum([
  'dialogue',
  'message',
  'notice',
  'story',
  'article',
]);
export const TfnmAnswerSchema = z.enum(['true', 'false', 'not-mentioned']);

export const IrishTokenSchema = z.object({
  ga: z.string().trim().min(1, 'Token "ga" must be non-empty'),
  gloss: z.string().trim().min(1, 'Token "gloss" must be non-empty'),
  lemma: z.string().trim().min(1, 'Token "lemma" must be non-empty'),
  note: z.string().optional(),
  punctuation: z.string().optional(),
});

export const SentenceSchema = z.object({
  id: z.string().trim().min(1, 'Sentence "id" must be non-empty'),
  irish: z.string().trim().min(1, 'Sentence "irish" must be non-empty'),
  english: z.string().trim().min(1, 'Sentence "english" must be non-empty'),
  acceptedEnglish: z.array(z.string()),
  acceptedIrish: z.array(z.string()),
  dialect: DialectSchema,
  difficulty: DifficultySchema,
  tags: z.array(GrammarTagSchema),
  tokens: z
    .array(IrishTokenSchema)
    .min(1, 'Every Sentence must contain at least one IrishToken'),
});

export const PassageSentenceSchema = z.object({
  id: z.string().trim().min(1, 'PassageSentence "id" must be non-empty'),
  speaker: z.string().trim().min(1).optional(),
  irish: z.string().trim().min(1, 'PassageSentence "irish" must be non-empty'),
  english: z.string().trim().min(1, 'PassageSentence "english" must be non-empty'),
  tokens: z
    .array(IrishTokenSchema)
    .min(1, 'Every PassageSentence must contain at least one IrishToken'),
});

const McqQuestionSchema = z.object({
  id: z.string().trim().min(1),
  type: z.literal('mcq'),
  prompt: z.string().trim().min(1),
  promptLanguage: z.enum(['en', 'ga']),
  options: z
    .array(z.string().trim().min(1))
    .min(3, 'MCQ must provide 3–4 options')
    .max(4, 'MCQ must provide 3–4 options'),
  correctOptionIndex: z.number().int(),
  explanation: z.string().trim().min(1),
  evidenceSentenceId: z.string().trim().min(1).optional(),
});

const TfnmQuestionSchema = z.object({
  id: z.string().trim().min(1),
  type: z.literal('tfnm'),
  prompt: z.string().trim().min(1),
  promptLanguage: z.enum(['en', 'ga']),
  correctAnswer: TfnmAnswerSchema,
  explanation: z.string().trim().min(1),
  evidenceSentenceId: z.string().trim().min(1).optional(),
});

const EvidenceQuestionSchema = z.object({
  id: z.string().trim().min(1),
  type: z.literal('evidence'),
  prompt: z.string().trim().min(1),
  promptLanguage: z.enum(['en', 'ga']),
  correctSentenceIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Evidence question must specify at least one correctSentenceId'),
  explanation: z.string().trim().min(1),
});

export const ReadingQuestionSchema = z.discriminatedUnion('type', [
  McqQuestionSchema,
  TfnmQuestionSchema,
  EvidenceQuestionSchema,
]);

export const ReadingPassageSchema = z
  .object({
    id: z.string().trim().min(1),
    title: z.string().trim().min(1),
    format: ReadingFormatSchema,
    dialect: DialectSchema,
    difficulty: DifficultySchema,
    tags: z.array(GrammarTagSchema),
    sentences: z
      .array(PassageSentenceSchema)
      .min(1, 'ReadingPassage must contain at least one sentence'),
    questions: z
      .array(ReadingQuestionSchema)
      .min(1, 'ReadingPassage must contain at least one question'),
  })
  .superRefine((passage, ctx) => {
    const sentenceIds = new Set<string>();
    passage.sentences.forEach((sentence, idx) => {
      if (sentenceIds.has(sentence.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sentences', idx, 'id'],
          message: `Duplicate PassageSentence ID "${sentence.id}" in passage "${passage.id}"`,
        });
      }
      sentenceIds.add(sentence.id);
    });

    const questionIds = new Set<string>();
    passage.questions.forEach((question, qIdx) => {
      if (questionIds.has(question.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['questions', qIdx, 'id'],
          message: `Duplicate question ID "${question.id}" in passage "${passage.id}"`,
        });
      }
      questionIds.add(question.id);

      if (question.type === 'mcq') {
        if (
          question.correctOptionIndex < 0 ||
          question.correctOptionIndex >= question.options.length
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['questions', qIdx, 'correctOptionIndex'],
            message: `MCQ "${question.id}" correctOptionIndex (${question.correctOptionIndex}) is out of bounds for ${question.options.length} options`,
          });
        }
        if (
          question.evidenceSentenceId &&
          !sentenceIds.has(question.evidenceSentenceId)
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['questions', qIdx, 'evidenceSentenceId'],
            message: `MCQ "${question.id}" references unknown evidenceSentenceId "${question.evidenceSentenceId}"`,
          });
        }
      } else if (question.type === 'tfnm') {
        if (
          question.correctAnswer === 'not-mentioned' &&
          question.evidenceSentenceId !== undefined
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['questions', qIdx, 'evidenceSentenceId'],
            message: `TFNM question "${question.id}" has correctAnswer "not-mentioned" and must omit evidenceSentenceId`,
          });
        }
        if (
          question.evidenceSentenceId &&
          !sentenceIds.has(question.evidenceSentenceId)
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['questions', qIdx, 'evidenceSentenceId'],
            message: `TFNM "${question.id}" references unknown evidenceSentenceId "${question.evidenceSentenceId}"`,
          });
        }
      } else if (question.type === 'evidence') {
        question.correctSentenceIds.forEach((sid, sIdx) => {
          if (!sentenceIds.has(sid)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['questions', qIdx, 'correctSentenceIds', sIdx],
              message: `Evidence question "${question.id}" references unknown sentence ID "${sid}"`,
            });
          }
        });
      }
    });
  });

export const DeckMetadataSchema = z
  .object({
    id: z.string().trim().min(1),
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    difficulty: DifficultySchema,
    topic: z.string().trim().min(1),
    topicSlug: z
      .string()
      .regex(
        KEBAB_SLUG_REGEX,
        'topicSlug must be lowercase kebab-case (e.g. "everyday-essentials")'
      ),
    dialect: DialectSchema,
  })
  .superRefine((meta, ctx) => {
    const expectedId = `${meta.difficulty.toLowerCase()}-${meta.topicSlug}`;
    if (meta.id !== expectedId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['id'],
        message: `metadata.id "${meta.id}" must match "<difficulty>-<topicSlug>" ("${expectedId}")`,
      });
    }
  });

export const DeckFileSchema = z
  .object({
    version: z.literal(1),
    metadata: DeckMetadataSchema,
    sentences: z.array(SentenceSchema),
    passages: z.array(ReadingPassageSchema).optional(),
  })
  .superRefine((deck, ctx) => {
    const passageCount = deck.passages?.length ?? 0;
    if (deck.sentences.length === 0 && passageCount === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sentences'],
        message:
          'Deck must contain at least one sentence or at least one reading passage',
      });
    }

    const seenSentenceIds = new Set<string>();
    deck.sentences.forEach((sentence, idx) => {
      if (seenSentenceIds.has(sentence.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sentences', idx, 'id'],
          message: `Duplicate sentence ID "${sentence.id}" within deck "${deck.metadata.id}"`,
        });
      }
      seenSentenceIds.add(sentence.id);
    });

    const seenPassageIds = new Set<string>();
    (deck.passages ?? []).forEach((passage, idx) => {
      if (seenPassageIds.has(passage.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['passages', idx, 'id'],
          message: `Duplicate passage ID "${passage.id}" within deck "${deck.metadata.id}"`,
        });
      }
      if (seenSentenceIds.has(passage.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['passages', idx, 'id'],
          message: `Passage ID "${passage.id}" collides with a sentence ID in deck "${deck.metadata.id}"`,
        });
      }
      seenPassageIds.add(passage.id);
    });
  });

export function expectedDeckFilename(
  metadata: Pick<DeckMetadata, 'difficulty' | 'topicSlug'>
): string {
  return `${metadata.difficulty.toLowerCase()}-${metadata.topicSlug}.json`;
}

export function extractBasename(filePathOrName: string): string {
  const normalized = filePathOrName.replace(/\\/g, '/');
  const segments = normalized.split('/');
  return segments[segments.length - 1] ?? filePathOrName;
}

export interface FilenameParityResult {
  valid: boolean;
  expectedFilename: string;
  actualFilename: string;
  error?: string;
}

/**
 * Verifies that a deck filename matches `${metadata.difficulty.toLowerCase()}-${metadata.topicSlug}.json`.
 */
export function validateFilenameMatchesMetadata(
  filename: string,
  deck: Pick<DeckFile, 'metadata'>
): FilenameParityResult {
  const actualFilename = extractBasename(filename);
  const expectedFilename = expectedDeckFilename(deck.metadata);

  if (actualFilename !== expectedFilename) {
    return {
      valid: false,
      expectedFilename,
      actualFilename,
      error: `Filename "${actualFilename}" does not match deck metadata: expected "${expectedFilename}" (difficulty "${deck.metadata.difficulty}", topicSlug "${deck.metadata.topicSlug}").`,
    };
  }

  return {
    valid: true,
    expectedFilename,
    actualFilename,
  };
}

export type DeckValidationResult =
  | { valid: true; deck: DeckFile; warnings: string[] }
  | { valid: false; errors: string[] };

/**
 * Validates raw JSON data against DeckFileSchema and (when filename is provided)
 * enforces strict `<difficulty>-<topicSlug>.json` filename parity.
 */
export function validateDeckFile(
  raw: unknown,
  filename?: string
): DeckValidationResult {
  const parsed = DeckFileSchema.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const pathStr = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return `${pathStr}${issue.message}`;
    });
    return { valid: false, errors };
  }

  const deck = parsed.data as DeckFile;

  if (filename !== undefined) {
    const parity = validateFilenameMatchesMetadata(filename, deck);
    if (!parity.valid && parity.error) {
      return { valid: false, errors: [parity.error] };
    }
  }

  return { valid: true, deck, warnings: [] };
}

/**
 * Checks zero duplicate deck IDs, sentence IDs, or passage IDs across a collection of loaded decks.
 */
export function validateDeckCollectionUniqueness(
  entries: ReadonlyArray<{ filename: string; deck: DeckFile }>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const deckIdOrigins = new Map<string, string>();
  const sentenceIdOrigins = new Map<string, string>();
  const passageIdOrigins = new Map<string, string>();

  for (const { filename, deck } of entries) {
    const label = `${extractBasename(filename)} (${deck.metadata.id})`;

    const existingDeckOrigin = deckIdOrigins.get(deck.metadata.id);
    if (existingDeckOrigin) {
      errors.push(
        `Duplicate deck ID "${deck.metadata.id}" found in ${label} and ${existingDeckOrigin}`
      );
    } else {
      deckIdOrigins.set(deck.metadata.id, label);
    }

    for (const sentence of deck.sentences) {
      const prevSentenceOrigin = sentenceIdOrigins.get(sentence.id);
      if (prevSentenceOrigin) {
        errors.push(
          `Duplicate sentence ID "${sentence.id}" found in ${label} and ${prevSentenceOrigin}`
        );
      } else {
        sentenceIdOrigins.set(sentence.id, label);
      }

      const collidingPassage = passageIdOrigins.get(sentence.id);
      if (collidingPassage) {
        errors.push(
          `Sentence ID "${sentence.id}" in ${label} collides with passage ID in ${collidingPassage}`
        );
      }
    }

    for (const passage of deck.passages ?? []) {
      const prevPassageOrigin = passageIdOrigins.get(passage.id);
      if (prevPassageOrigin) {
        errors.push(
          `Duplicate passage ID "${passage.id}" found in ${label} and ${prevPassageOrigin}`
        );
      } else {
        passageIdOrigins.set(passage.id, label);
      }

      const collidingSentence = sentenceIdOrigins.get(passage.id);
      if (collidingSentence) {
        errors.push(
          `Passage ID "${passage.id}" in ${label} collides with sentence ID in ${collidingSentence}`
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export const SAMPLE_DECK_TEMPLATE: DeckFile = {
  version: 1,
  metadata: {
    id: 'a1-food-and-drink',
    title: 'Food & Drink',
    description: 'Ordering food, café phrases, and everyday mealtime Irish.',
    difficulty: 'A1',
    topic: 'Food & Drink',
    topicSlug: 'food-and-drink',
    dialect: 'standard',
  },
  sentences: [
    {
      id: 'a1-food-and-drink-01',
      irish: 'Ba mhaith liom cupán tae, le do thoil.',
      english: 'I would like a cup of tea, please.',
      acceptedEnglish: [
        "I'd like a cup of tea, please.",
        'I would like a cup of tea please.',
      ],
      acceptedIrish: ['Ba mhaith liom cupán tae le do thoil.'],
      dialect: 'standard',
      difficulty: 'A1',
      tags: ['prepositional-pronouns', 'mutations', 'everyday'],
      tokens: [
        {
          ga: 'Ba mhaith',
          gloss: 'would be good',
          lemma: 'maith',
          note: 'Conditional copula "ba" triggers séimhiú on "maith"',
        },
        {
          ga: 'liom',
          gloss: 'with me',
          lemma: 'le',
          note: 'Prepositional pronoun: le + mé ("ba mhaith liom" = I would like)',
        },
        {
          ga: 'cupán',
          gloss: 'a cup',
          lemma: 'cupán',
        },
        {
          ga: 'tae',
          gloss: 'of tea',
          lemma: 'tae',
          punctuation: ',',
        },
        {
          ga: 'le do thoil',
          gloss: 'please',
          lemma: 'toil',
          note: 'Literally "with your will"; "do" causes séimhiú on "toil" → "thoil"',
          punctuation: '.',
        },
      ],
    },
  ],
  passages: [
    {
      id: 'a1-food-and-drink-p1',
      title: 'Sa Chaifé',
      format: 'dialogue',
      dialect: 'standard',
      difficulty: 'A1',
      tags: ['everyday', 'prepositional-pronouns'],
      sentences: [
        {
          id: 's1',
          speaker: 'Freastalaí',
          irish: 'Dia duit! Cad ba mhaith leat?',
          english: 'Hello! What would you like?',
          tokens: [
            { ga: 'Dia duit', gloss: 'Hello', lemma: 'Dia', punctuation: '!' },
            { ga: 'Cad', gloss: 'what', lemma: 'cad' },
            { ga: 'ba mhaith', gloss: 'would be good', lemma: 'maith' },
            {
              ga: 'leat',
              gloss: 'with you',
              lemma: 'le',
              note: 'Prepositional pronoun: le + tú',
              punctuation: '?',
            },
          ],
        },
        {
          id: 's2',
          speaker: 'Niamh',
          irish: 'Ba mhaith liom caife dubh agus píosa cáca.',
          english: 'I would like a black coffee and a piece of cake.',
          tokens: [
            { ga: 'Ba mhaith', gloss: 'would like', lemma: 'maith' },
            { ga: 'liom', gloss: 'with me', lemma: 'le' },
            { ga: 'caife', gloss: 'coffee', lemma: 'caife' },
            { ga: 'dubh', gloss: 'black', lemma: 'dubh' },
            { ga: 'agus', gloss: 'and', lemma: 'agus' },
            { ga: 'píosa', gloss: 'a piece', lemma: 'píosa' },
            { ga: 'cáca', gloss: 'of cake', lemma: 'cáca', punctuation: '.' },
          ],
        },
      ],
      questions: [
        {
          id: 'q1',
          type: 'mcq',
          prompt: 'What drink does Niamh order?',
          promptLanguage: 'en',
          options: ['Tea with milk', 'Black coffee', 'Orange juice'],
          correctOptionIndex: 1,
          explanation: 'Niamh orders "caife dubh" (black coffee).',
          evidenceSentenceId: 's2',
        },
        {
          id: 'q2',
          type: 'tfnm',
          prompt: 'The café is out of cake today.',
          promptLanguage: 'en',
          correctAnswer: 'not-mentioned',
          explanation: 'Niamh asks for cake, and the passage does not mention whether any is left.',
        },
        {
          id: 'q3',
          type: 'evidence',
          prompt: 'Click the sentence where the server asks Niamh for her order.',
          promptLanguage: 'en',
          correctSentenceIds: ['s1'],
          explanation: '"Cad ba mhaith leat?" means "What would you like?".',
        },
      ],
    },
  ],
};

export function getDeckSchemaClipboardText(): string {
  return JSON.stringify(SAMPLE_DECK_TEMPLATE, null, 2);
}

export const DECK_NAMING_RULE_NOTE =
  'Save deck files using lowercase kebab-case "<difficulty>-<topicSlug>.json" (for example: "a1-food-and-drink.json") matching metadata.difficulty.toLowerCase() and metadata.topicSlug.';
