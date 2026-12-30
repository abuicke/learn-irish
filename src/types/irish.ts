export type Dialect = 'standard' | 'munster' | 'connacht' | 'ulster';
export type Difficulty = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export type GrammarTag =
  | 'irregular-verbs'
  | 'prepositional-pronouns'
  | 'copula'
  | 'mutations'
  | 'everyday';

export type ReadingFormat = 'dialogue' | 'message' | 'notice' | 'story' | 'article';
export type TfnmAnswer = 'true' | 'false' | 'not-mentioned';

export interface IrishToken {
  ga: string;           // Surface Irish word or multi-word unit (e.g., "ag rith")
  gloss: string;        // Contextual English meaning for this sentence
  lemma: string;        // Base dictionary form for Teanglann links & struggle tracking
  note?: string;        // Optional grammar/mutation explanation
  punctuation?: string; // Trailing punctuation rendered after the token (e.g., ".", "?", ",")
}

export interface Sentence {
  id: string;                 // Globally unique ID, e.g. "a1-everyday-essentials-01"
  irish: string;
  english: string;
  acceptedEnglish: string[];
  acceptedIrish: string[];
  dialect: Dialect;
  difficulty: Difficulty;
  tags: GrammarTag[];
  tokens: IrishToken[];
}

export interface PassageSentence {
  id: string;                 // Unique within the passage, e.g., "s1", "s2"
  speaker?: string;           // Optional speaker label for dialogues/messages (e.g., "Siobhán")
  irish: string;
  english: string;            // Revealed in post-reading translation review
  tokens: IrishToken[];       // Reuses IrishToken for click-to-gloss & grammar inspector
}

export type ReadingQuestion =
  | {
      id: string;
      type: 'mcq';
      prompt: string;
      promptLanguage: 'en' | 'ga';
      options: string[];          // 3–4 choices
      correctOptionIndex: number;
      explanation: string;
      evidenceSentenceId?: string;
    }
  | {
      id: string;
      type: 'tfnm';
      prompt: string;             // Statement to judge as True, False, or Not Mentioned
      promptLanguage: 'en' | 'ga';
      correctAnswer: TfnmAnswer;
      explanation: string;
      evidenceSentenceId?: string; // Omit when correctAnswer is "not-mentioned"
    }
  | {
      id: string;
      type: 'evidence';
      prompt: string;             // Question answered by tapping the proving sentence in the passage
      promptLanguage: 'en' | 'ga';
      correctSentenceIds: string[]; // One or more valid PassageSentence IDs
      explanation: string;
    };

export interface ReadingPassage {
  id: string;                 // Globally unique ID, e.g., "a1-everyday-essentials-p1"
  title: string;
  format: ReadingFormat;
  dialect: Dialect;
  difficulty: Difficulty;
  tags: GrammarTag[];
  sentences: PassageSentence[];
  questions: ReadingQuestion[];
}

export interface DeckMetadata {
  id: string;                 // Must match "<difficulty>-<topicSlug>"
  title: string;              // Human-readable title (e.g., "Everyday Essentials")
  description: string;
  difficulty: Difficulty;     // "A1" | "A2" | "B1" | "B2" | "C1"
  topic: string;              // Human-readable topic label (e.g., "Everyday Essentials", "Food & Drink")
  topicSlug: string;          // Kebab-case slug matching filename (e.g., "everyday-essentials")
  dialect: Dialect;
}

export interface DeckFile {
  version: number;            // Schema version (1)
  metadata: DeckMetadata;
  sentences: Sentence[];      // May be empty if passages is non-empty
  passages?: ReadingPassage[]; // Optional so sentence-only decks remain valid
}

export type PracticeMode =
  | 'irish-to-english'
  | 'english-to-irish'
  | 'mixed'
  | 'reading';

export type TranslationDirection = 'irish-to-english' | 'english-to-irish';

export interface LoadedDeck {
  deck: DeckFile;
  filename: string;
  source: 'builtin' | 'imported';
  enabled: boolean;
}

export interface SessionFilters {
  mode: PracticeMode;
  difficulty: Difficulty | 'ALL';
  topicSlug: string | 'ALL';
  dialect: Dialect | 'ALL';
  tag: GrammarTag | 'ALL';
}

export interface SrsRecord {
  itemId: string;
  itemType: 'sentence' | 'passage';
  intervalDays: number;
  dueAt: number; // Unix timestamp ms
  reviewCount: number;
  correctCount: number;
  lastReviewedAt: number;
}

export interface LemmaStruggle {
  lemma: string;
  surfaceSample: string;
  glossSample: string;
  count: number;
  lastSeenAt: number;
}

export interface ScoreStats {
  sessionScore: number;
  totalPoints: number;
  currentStreak: number;
  bestStreak: number;
}

export interface UserPreferences {
  apostropheFada: boolean;
  theme: 'light' | 'dark';
}

export interface AppBackupData {
  version: 1;
  exportedAt: string;
  stats: ScoreStats;
  srs: Record<string, SrsRecord>;
  struggles: Record<string, LemmaStruggle>;
  importedDecks: Array<{ filename: string; deck: DeckFile }>;
  disabledDeckIds: string[];
  preferences: UserPreferences;
}
