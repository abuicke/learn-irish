import type {
  AppBackupData,
  DeckFile,
  IrishToken,
  LemmaStruggle,
  ScoreStats,
  SrsRecord,
  UserPreferences,
} from '../types/irish';
import { validateDeckFile } from './deckSchema';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEYS = {
  STATS: 'irish_trainer_stats_v1',
  SRS: 'irish_trainer_srs_v1',
  STRUGGLES: 'irish_trainer_struggles_v1',
  IMPORTED_DECKS: 'irish_trainer_imported_decks_v1',
  DISABLED_DECKS: 'irish_trainer_disabled_decks_v1',
  PREFERENCES: 'irish_trainer_preferences_v1',
} as const;

export const DEFAULT_STATS: ScoreStats = {
  sessionScore: 0,
  totalPoints: 0,
  currentStreak: 0,
  bestStreak: 0,
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  apostropheFada: true,
  theme: 'light',
};

function getBrowserStorage(custom?: StorageLike | null): StorageLike | null {
  if (custom !== undefined) return custom;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function readJson<T>(
  key: string,
  fallback: T,
  storage?: StorageLike | null
): T {
  const store = getBrowserStorage(storage);
  if (!store) return fallback;
  try {
    const raw = store.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(
  key: string,
  value: unknown,
  storage?: StorageLike | null
): void {
  const store = getBrowserStorage(storage);
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or private-mode write failures peacefully
  }
}

export function loadStats(storage?: StorageLike | null): ScoreStats {
  const raw = readJson<Partial<ScoreStats>>(KEYS.STATS, {}, storage);
  return {
    sessionScore:
      typeof raw.sessionScore === 'number' && Number.isFinite(raw.sessionScore)
        ? raw.sessionScore
        : 0,
    totalPoints:
      typeof raw.totalPoints === 'number' && Number.isFinite(raw.totalPoints)
        ? raw.totalPoints
        : 0,
    currentStreak:
      typeof raw.currentStreak === 'number' && Number.isFinite(raw.currentStreak)
        ? raw.currentStreak
        : 0,
    bestStreak:
      typeof raw.bestStreak === 'number' && Number.isFinite(raw.bestStreak)
        ? raw.bestStreak
        : 0,
  };
}

export function saveStats(
  stats: ScoreStats,
  storage?: StorageLike | null
): void {
  writeJson(KEYS.STATS, stats, storage);
}

export function loadSrsMap(
  storage?: StorageLike | null
): Record<string, SrsRecord> {
  const raw = readJson<Record<string, SrsRecord>>(KEYS.SRS, {}, storage);
  if (!raw || typeof raw !== 'object') return {};
  return raw;
}

export function saveSrsMap(
  srs: Record<string, SrsRecord>,
  storage?: StorageLike | null
): void {
  writeJson(KEYS.SRS, srs, storage);
}

export function loadStruggles(
  storage?: StorageLike | null
): Record<string, LemmaStruggle> {
  const raw = readJson<Record<string, LemmaStruggle>>(
    KEYS.STRUGGLES,
    {},
    storage
  );
  if (!raw || typeof raw !== 'object') return {};
  return raw;
}

export function saveStruggles(
  struggles: Record<string, LemmaStruggle>,
  storage?: StorageLike | null
): void {
  writeJson(KEYS.STRUGGLES, struggles, storage);
}

/**
 * Pure helper to increment struggle tracking for one or more tokens' lemmas.
 */
export function incrementTokenStruggles(
  current: Readonly<Record<string, LemmaStruggle>>,
  tokens: readonly IrishToken[],
  now: number = Date.now()
): Record<string, LemmaStruggle> {
  const next: Record<string, LemmaStruggle> = { ...current };
  for (const token of tokens) {
    const key = token.lemma.trim();
    if (!key) continue;
    const prev = next[key];
    next[key] = {
      lemma: key,
      surfaceSample: token.ga,
      glossSample: token.gloss,
      count: (prev?.count ?? 0) + 1,
      lastSeenAt: now,
    };
  }
  return next;
}

export function loadImportedDecks(
  storage?: StorageLike | null
): Array<{ filename: string; deck: DeckFile }> {
  const raw = readJson<Array<{ filename?: string; deck?: unknown }>>(
    KEYS.IMPORTED_DECKS,
    [],
    storage
  );
  if (!Array.isArray(raw)) return [];

  const validDecks: Array<{ filename: string; deck: DeckFile }> = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const validated = validateDeckFile(entry.deck);
    if (validated.valid) {
      const fallbackFilename = `${validated.deck.metadata.difficulty.toLowerCase()}-${validated.deck.metadata.topicSlug}.json`;
      validDecks.push({
        filename:
          typeof entry.filename === 'string' && entry.filename.trim()
            ? entry.filename.trim()
            : fallbackFilename,
        deck: validated.deck,
      });
    }
  }
  return validDecks;
}

export function saveImportedDecks(
  decks: ReadonlyArray<{ filename: string; deck: DeckFile }>,
  storage?: StorageLike | null
): void {
  writeJson(KEYS.IMPORTED_DECKS, decks, storage);
}

export function loadDisabledDeckIds(storage?: StorageLike | null): string[] {
  const raw = readJson<unknown>(KEYS.DISABLED_DECKS, [], storage);
  if (!Array.isArray(raw)) return [];
  return raw.filter((id): id is string => typeof id === 'string');
}

export function saveDisabledDeckIds(
  ids: readonly string[],
  storage?: StorageLike | null
): void {
  writeJson(KEYS.DISABLED_DECKS, Array.from(new Set(ids)), storage);
}

export function loadPreferences(
  storage?: StorageLike | null
): UserPreferences {
  const raw = readJson<Partial<UserPreferences>>(KEYS.PREFERENCES, {}, storage);
  return {
    apostropheFada:
      typeof raw.apostropheFada === 'boolean'
        ? raw.apostropheFada
        : DEFAULT_PREFERENCES.apostropheFada,
    theme:
      raw.theme === 'dark' || raw.theme === 'light'
        ? raw.theme
        : DEFAULT_PREFERENCES.theme,
  };
}

export function savePreferences(
  prefs: UserPreferences,
  storage?: StorageLike | null
): void {
  writeJson(KEYS.PREFERENCES, prefs, storage);
}

export function createBackupPayload(
  storage?: StorageLike | null
): AppBackupData {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    stats: loadStats(storage),
    srs: loadSrsMap(storage),
    struggles: loadStruggles(storage),
    importedDecks: loadImportedDecks(storage),
    disabledDeckIds: loadDisabledDeckIds(storage),
    preferences: loadPreferences(storage),
  };
}

export function parseAndValidateBackup(
  jsonText: string
): { valid: true; data: AppBackupData } | { valid: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { valid: false, error: 'Invalid JSON file format.' };
  }

  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    return {
      valid: false,
      error: `Unsupported backup schema version "${String(obj.version)}". Expected version 1.`,
    };
  }

  const rawStats = (obj.stats ?? {}) as Partial<ScoreStats>;
  const stats: ScoreStats = {
    sessionScore:
      typeof rawStats.sessionScore === 'number' ? rawStats.sessionScore : 0,
    totalPoints:
      typeof rawStats.totalPoints === 'number' ? rawStats.totalPoints : 0,
    currentStreak:
      typeof rawStats.currentStreak === 'number' ? rawStats.currentStreak : 0,
    bestStreak:
      typeof rawStats.bestStreak === 'number' ? rawStats.bestStreak : 0,
  };

  const srs =
    obj.srs && typeof obj.srs === 'object'
      ? (obj.srs as Record<string, SrsRecord>)
      : {};

  const struggles =
    obj.struggles && typeof obj.struggles === 'object'
      ? (obj.struggles as Record<string, LemmaStruggle>)
      : {};

  const importedDecks: Array<{ filename: string; deck: DeckFile }> = [];
  if (Array.isArray(obj.importedDecks)) {
    for (let i = 0; i < obj.importedDecks.length; i++) {
      const item = obj.importedDecks[i] as { filename?: string; deck?: unknown };
      const candidateDeck = item?.deck ?? item;
      const result = validateDeckFile(candidateDeck);
      if (!result.valid) {
        return {
          valid: false,
          error: `Invalid imported deck at index ${i}: ${result.errors.join('; ')}`,
        };
      }
      const expectedName = `${result.deck.metadata.difficulty.toLowerCase()}-${result.deck.metadata.topicSlug}.json`;
      importedDecks.push({
        filename:
          typeof item?.filename === 'string' && item.filename.trim()
            ? item.filename.trim()
            : expectedName,
        deck: result.deck,
      });
    }
  }

  const disabledDeckIds = Array.isArray(obj.disabledDeckIds)
    ? obj.disabledDeckIds.filter((x): x is string => typeof x === 'string')
    : [];

  const rawPrefs = (obj.preferences ?? {}) as Partial<UserPreferences>;
  const preferences: UserPreferences = {
    apostropheFada:
      typeof rawPrefs.apostropheFada === 'boolean'
        ? rawPrefs.apostropheFada
        : true,
    theme: rawPrefs.theme === 'dark' ? 'dark' : 'light',
  };

  return {
    valid: true,
    data: {
      version: 1,
      exportedAt:
        typeof obj.exportedAt === 'string'
          ? obj.exportedAt
          : new Date().toISOString(),
      stats,
      srs,
      struggles,
      importedDecks,
      disabledDeckIds,
      preferences,
    },
  };
}

export function restoreBackupPayload(
  data: AppBackupData,
  storage?: StorageLike | null
): void {
  saveStats(data.stats, storage);
  saveSrsMap(data.srs, storage);
  saveStruggles(data.struggles, storage);
  saveImportedDecks(data.importedDecks, storage);
  saveDisabledDeckIds(data.disabledDeckIds, storage);
  savePreferences(data.preferences, storage);
}
