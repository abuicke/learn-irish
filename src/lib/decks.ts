import type {
  DeckFile,
  Dialect,
  Difficulty,
  GrammarTag,
  LoadedDeck,
  PracticeMode,
  ReadingPassage,
  Sentence,
  SessionFilters,
  SrsRecord,
} from '../types/irish';
import {
  DIFFICULTIES,
  extractBasename,
  validateDeckCollectionUniqueness,
  validateDeckFile,
} from './deckSchema';
import { getQueueCounts, type QueueCounts } from './srs';

const rawDeckModules = import.meta.glob('../data/decks/*.json', {
  eager: true,
});

export interface RawDeckEntry {
  filename: string;
  deck: DeckFile;
}

/**
 * Discovers, validates, and returns all built-in starter decks from `src/data/decks/*.json`.
 * Throws an error at build/test time if any file violates the schema, filename convention,
 * or cross-deck ID uniqueness rules.
 */
export function loadBuiltInDeckEntries(): RawDeckEntry[] {
  const entries: RawDeckEntry[] = [];
  const sortedPaths = Object.keys(rawDeckModules).sort();

  for (const globPath of sortedPaths) {
    const mod = rawDeckModules[globPath] as { default?: unknown } | unknown;
    const rawJson =
      mod && typeof mod === 'object' && 'default' in mod
        ? (mod as { default: unknown }).default
        : mod;
    const filename = extractBasename(globPath);
    const result = validateDeckFile(rawJson, filename);

    if (!result.valid) {
      throw new Error(
        `Invalid built-in deck "${filename}":\n  - ${result.errors.join('\n  - ')}`
      );
    }

    entries.push({
      filename,
      deck: result.deck,
    });
  }

  const uniqueness = validateDeckCollectionUniqueness(entries);
  if (!uniqueness.valid) {
    throw new Error(
      `Duplicate IDs across built-in decks:\n  - ${uniqueness.errors.join('\n  - ')}`
    );
  }

  return entries;
}

export function loadBuiltInDecks(): DeckFile[] {
  return loadBuiltInDeckEntries().map((entry) => entry.deck);
}

/**
 * Merges built-in decks and localStorage-imported decks into a unified list with enabled state.
 */
export function mergeDecks(
  builtInDecks: readonly DeckFile[],
  importedDecks: ReadonlyArray<{ filename: string; deck: DeckFile }>,
  disabledDeckIds: readonly string[]
): LoadedDeck[] {
  const disabledSet = new Set(disabledDeckIds);
  const result: LoadedDeck[] = [];
  const seenDeckIds = new Set<string>();

  for (const deck of builtInDecks) {
    seenDeckIds.add(deck.metadata.id);
    result.push({
      deck,
      filename: `${deck.metadata.difficulty.toLowerCase()}-${deck.metadata.topicSlug}.json`,
      source: 'builtin',
      enabled: !disabledSet.has(deck.metadata.id),
    });
  }

  for (const entry of importedDecks) {
    if (seenDeckIds.has(entry.deck.metadata.id)) {
      continue;
    }
    seenDeckIds.add(entry.deck.metadata.id);
    result.push({
      deck: entry.deck,
      filename: entry.filename,
      source: 'imported',
      enabled: !disabledSet.has(entry.deck.metadata.id),
    });
  }

  result.sort((a, b) => {
    const diffOrder =
      DIFFICULTIES.indexOf(a.deck.metadata.difficulty) -
      DIFFICULTIES.indexOf(b.deck.metadata.difficulty);
    if (diffOrder !== 0) return diffOrder;
    return a.deck.metadata.topic.localeCompare(b.deck.metadata.topic);
  });

  return result;
}

export function getEnabledDecks(loadedDecks: readonly LoadedDeck[]): DeckFile[] {
  return loadedDecks.filter((d) => d.enabled).map((d) => d.deck);
}

export interface DifficultyOption {
  difficulty: Difficulty;
  counts: QueueCounts;
}

export interface TopicOption {
  topicSlug: string;
  topic: string;
  difficulty: Difficulty;
  counts: QueueCounts;
}

function getItemsForMode(
  deck: DeckFile,
  mode: PracticeMode
): Array<{ id: string; difficulty: Difficulty; dialect: Dialect; tags: GrammarTag[] }> {
  if (mode === 'reading') {
    return deck.passages ?? [];
  }
  return deck.sentences;
}

/**
 * Dynamically derives all CEFR difficulties present across active decks,
 * ordered A1 -> C1, along with mode-appropriate item & due counts.
 */
export function getDifficultyOptions(
  decks: readonly DeckFile[],
  mode: PracticeMode,
  srsMap: Readonly<Record<string, SrsRecord>>,
  now: number = Date.now()
): DifficultyOption[] {
  const presentLevels = new Set<Difficulty>();
  const itemsByLevel = new Map<Difficulty, Array<{ id: string }>>();

  for (const deck of decks) {
    presentLevels.add(deck.metadata.difficulty);
    for (const item of getItemsForMode(deck, mode)) {
      presentLevels.add(item.difficulty);
      const list = itemsByLevel.get(item.difficulty) ?? [];
      list.push(item);
      itemsByLevel.set(item.difficulty, list);
    }
  }

  return DIFFICULTIES.filter((lvl) => presentLevels.has(lvl)).map((difficulty) => ({
    difficulty,
    counts: getQueueCounts(itemsByLevel.get(difficulty) ?? [], srsMap, now),
  }));
}

/**
 * Dynamically derives available Topics for the selected Difficulty (or ALL),
 * showing available and actionable/due counts for the active practice mode.
 */
export function getTopicOptions(
  decks: readonly DeckFile[],
  mode: PracticeMode,
  selectedDifficulty: Difficulty | 'ALL',
  srsMap: Readonly<Record<string, SrsRecord>>,
  now: number = Date.now()
): TopicOption[] {
  const topicMap = new Map<
    string,
    {
      topicSlug: string;
      topic: string;
      difficulty: Difficulty;
      items: Array<{ id: string }>;
    }
  >();

  for (const deck of decks) {
    const deckMatchesDiff =
      selectedDifficulty === 'ALL' ||
      deck.metadata.difficulty === selectedDifficulty;

    const matchingItems = getItemsForMode(deck, mode).filter(
      (item) =>
        selectedDifficulty === 'ALL' || item.difficulty === selectedDifficulty
    );

    if (!deckMatchesDiff && matchingItems.length === 0) {
      continue;
    }

    const existing = topicMap.get(deck.metadata.topicSlug);
    if (existing) {
      existing.items.push(...matchingItems);
    } else {
      topicMap.set(deck.metadata.topicSlug, {
        topicSlug: deck.metadata.topicSlug,
        topic: deck.metadata.topic,
        difficulty: deck.metadata.difficulty,
        items: [...matchingItems],
      });
    }
  }

  return Array.from(topicMap.values())
    .sort((a, b) => {
      const diffCmp =
        DIFFICULTIES.indexOf(a.difficulty) - DIFFICULTIES.indexOf(b.difficulty);
      if (diffCmp !== 0) return diffCmp;
      return a.topic.localeCompare(b.topic);
    })
    .map((entry) => ({
      topicSlug: entry.topicSlug,
      topic: entry.topic,
      difficulty: entry.difficulty,
      counts: getQueueCounts(entry.items, srsMap, now),
    }));
}

export function getAvailableDialects(decks: readonly DeckFile[]): Dialect[] {
  const order: Dialect[] = ['standard', 'munster', 'connacht', 'ulster'];
  const present = new Set<Dialect>();
  for (const deck of decks) {
    present.add(deck.metadata.dialect);
    for (const s of deck.sentences) present.add(s.dialect);
    for (const p of deck.passages ?? []) present.add(p.dialect);
  }
  return order.filter((d) => present.has(d));
}

export function getAvailableGrammarTags(
  decks: readonly DeckFile[]
): GrammarTag[] {
  const order: GrammarTag[] = [
    'everyday',
    'copula',
    'prepositional-pronouns',
    'mutations',
    'irregular-verbs',
  ];
  const present = new Set<GrammarTag>();
  for (const deck of decks) {
    for (const s of deck.sentences) {
      for (const t of s.tags) present.add(t);
    }
    for (const p of deck.passages ?? []) {
      for (const t of p.tags) present.add(t);
    }
  }
  return order.filter((t) => present.has(t));
}

export interface SentenceWithDeck extends Sentence {
  deckId: string;
  topic: string;
  topicSlug: string;
}

export interface PassageWithDeck extends ReadingPassage {
  deckId: string;
  topic: string;
  topicSlug: string;
}

export function filterSentences(
  decks: readonly DeckFile[],
  filters: Omit<SessionFilters, 'mode'>
): SentenceWithDeck[] {
  const results: SentenceWithDeck[] = [];
  for (const deck of decks) {
    if (
      filters.topicSlug !== 'ALL' &&
      deck.metadata.topicSlug !== filters.topicSlug
    ) {
      continue;
    }
    for (const sentence of deck.sentences) {
      if (
        filters.difficulty !== 'ALL' &&
        sentence.difficulty !== filters.difficulty
      ) {
        continue;
      }
      if (filters.dialect !== 'ALL' && sentence.dialect !== filters.dialect) {
        continue;
      }
      if (filters.tag !== 'ALL' && !sentence.tags.includes(filters.tag)) {
        continue;
      }
      results.push({
        ...sentence,
        deckId: deck.metadata.id,
        topic: deck.metadata.topic,
        topicSlug: deck.metadata.topicSlug,
      });
    }
  }
  return results;
}

export function filterPassages(
  decks: readonly DeckFile[],
  filters: Omit<SessionFilters, 'mode'>
): PassageWithDeck[] {
  const results: PassageWithDeck[] = [];
  for (const deck of decks) {
    if (
      filters.topicSlug !== 'ALL' &&
      deck.metadata.topicSlug !== filters.topicSlug
    ) {
      continue;
    }
    for (const passage of deck.passages ?? []) {
      if (
        filters.difficulty !== 'ALL' &&
        passage.difficulty !== filters.difficulty
      ) {
        continue;
      }
      if (filters.dialect !== 'ALL' && passage.dialect !== filters.dialect) {
        continue;
      }
      if (filters.tag !== 'ALL' && !passage.tags.includes(filters.tag)) {
        continue;
      }
      results.push({
        ...passage,
        deckId: deck.metadata.id,
        topic: deck.metadata.topic,
        topicSlug: deck.metadata.topicSlug,
      });
    }
  }
  return results;
}
