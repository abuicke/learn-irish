<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import type {
  AppBackupData,
  DeckFile,
  IrishToken,
  LemmaStruggle,
  ScoreStats,
  SessionFilters,
  SrsRecord,
  TranslationDirection,
  UserPreferences,
} from '../types/irish';
import {
  filterPassages,
  filterSentences,
  getAvailableDialects,
  getAvailableGrammarTags,
  getDifficultyOptions,
  getEnabledDecks,
  getTopicOptions,
  mergeDecks,
  type PassageWithDeck,
  type SentenceWithDeck,
} from '../lib/decks';
import type {
  PassageScoreBreakdown,
  SentenceGradeResult,
} from '../lib/grading';
import {
  buildPracticeQueue,
  getQueueCounts,
  isItemDue,
  schedulePassageReview,
  scheduleSentenceReview,
} from '../lib/srs';
import {
  DEFAULT_PREFERENCES,
  DEFAULT_STATS,
  incrementTokenStruggles,
  loadDisabledDeckIds,
  loadImportedDecks,
  loadPreferences,
  loadSrsMap,
  loadStats,
  loadStruggles,
  restoreBackupPayload,
  saveDisabledDeckIds,
  saveImportedDecks,
  savePreferences,
  saveSrsMap,
  saveStats,
  saveStruggles,
} from '../lib/storage';
import DeckImporterModal from './DeckImporterModal.vue';
import ProgressDrawer from './ProgressDrawer.vue';
import ReadingCard from './ReadingCard.vue';
import SentenceCard from './SentenceCard.vue';
import SessionScopeBar from './SessionScopeBar.vue';

const props = defineProps<{
  builtInDecks: DeckFile[];
}>();

// SSR-safe initial defaults (hydrated from localStorage inside onMounted)
const stats = ref<ScoreStats>({ ...DEFAULT_STATS });
const srsMap = ref<Record<string, SrsRecord>>({});
const struggles = ref<Record<string, LemmaStruggle>>({});
const importedDecks = ref<Array<{ filename: string; deck: DeckFile }>>([]);
const disabledDeckIds = ref<string[]>([]);
const preferences = ref<UserPreferences>({ ...DEFAULT_PREFERENCES });

const filters = ref<SessionFilters>({
  mode: 'irish-to-english',
  difficulty: 'ALL',
  topicSlug: 'ALL',
  dialect: 'ALL',
  tag: 'ALL',
});

const showDeckModal = ref(false);
const showProgressDrawer = ref(false);

const activeSentence = ref<SentenceWithDeck | null>(null);
const activePassage = ref<PassageWithDeck | null>(null);
const mixedDirection = ref<TranslationDirection>('irish-to-english');
const sessionStepCounter = ref(1);

const loadedDecks = computed(() =>
  mergeDecks(props.builtInDecks, importedDecks.value, disabledDeckIds.value)
);

const enabledDecks = computed(() => getEnabledDecks(loadedDecks.value));

const difficultyOptions = computed(() =>
  getDifficultyOptions(
    enabledDecks.value,
    filters.value.mode,
    srsMap.value
  )
);

const topicOptions = computed(() =>
  getTopicOptions(
    enabledDecks.value,
    filters.value.mode,
    filters.value.difficulty,
    srsMap.value
  )
);

const availableDialects = computed(() =>
  getAvailableDialects(enabledDecks.value)
);

const availableTags = computed(() =>
  getAvailableGrammarTags(enabledDecks.value)
);

const allItemsForActiveMode = computed(() => {
  if (filters.value.mode === 'reading') {
    return enabledDecks.value.flatMap((d) => d.passages ?? []);
  }
  return enabledDecks.value.flatMap((d) => d.sentences);
});

const allModeCounts = computed(() =>
  getQueueCounts(allItemsForActiveMode.value, srsMap.value)
);

const matchingSentences = computed(() =>
  filterSentences(enabledDecks.value, {
    difficulty: filters.value.difficulty,
    topicSlug: filters.value.topicSlug,
    dialect: filters.value.dialect,
    tag: filters.value.tag,
  })
);

const matchingPassages = computed(() =>
  filterPassages(enabledDecks.value, {
    difficulty: filters.value.difficulty,
    topicSlug: filters.value.topicSlug,
    dialect: filters.value.dialect,
    tag: filters.value.tag,
  })
);

const activeDirection = computed<TranslationDirection>(() => {
  if (filters.value.mode === 'english-to-irish') return 'english-to-irish';
  if (filters.value.mode === 'irish-to-english') return 'irish-to-english';
  return mixedDirection.value;
});

const activeQueueLabel = computed(() => {
  if (filters.value.mode === 'reading') {
    const p = activePassage.value;
    if (!p) return '';
    const rec = srsMap.value[p.id];
    const state = !rec ? 'New' : isItemDue(rec) ? 'Due' : `SRS ${rec.intervalDays}d`;
    return `${matchingPassages.value.length} matching · ${state}`;
  }
  const s = activeSentence.value;
  if (!s) return '';
  const rec = srsMap.value[s.id];
  const state = !rec ? 'New' : isItemDue(rec) ? 'Due' : `SRS ${rec.intervalDays}d`;
  return `${matchingSentences.value.length} matching · ${state}`;
});

const struggledWordCount = computed(
  () => Object.values(struggles.value).filter((s) => s.count > 0).length
);

function pickNextDirection(): TranslationDirection {
  return Math.random() < 0.5 ? 'irish-to-english' : 'english-to-irish';
}

function selectNextQueueItem(previousId?: string) {
  const now = Date.now();
  if (filters.value.mode === 'reading') {
    const queue = buildPracticeQueue(matchingPassages.value, srsMap.value, now);
    if (queue.length === 0) {
      activePassage.value = null;
      return;
    }
    const candidate =
      queue.length > 1 && queue[0]?.id === previousId ? queue[1] : queue[0];
    activePassage.value = candidate ?? queue[0] ?? null;
    return;
  }

  const queue = buildPracticeQueue(matchingSentences.value, srsMap.value, now);
  if (queue.length === 0) {
    activeSentence.value = null;
    return;
  }
  const candidate =
    queue.length > 1 && queue[0]?.id === previousId ? queue[1] : queue[0];
  activeSentence.value = candidate ?? queue[0] ?? null;
  if (filters.value.mode === 'mixed') {
    mixedDirection.value = pickNextDirection();
  }
}

// Initialize initial SSR-safe item from builtInDecks immediately
selectNextQueueItem();

function applyThemeClass(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

onMounted(() => {
  stats.value = loadStats();
  srsMap.value = loadSrsMap();
  struggles.value = loadStruggles();
  importedDecks.value = loadImportedDecks();
  disabledDeckIds.value = loadDisabledDeckIds();

  const storedPrefs = loadPreferences();
  // Sync with any pre-hydrated dark class applied by Layout.astro inline script
  const hasDarkOnDom = document.documentElement.classList.contains('dark');
  preferences.value = {
    ...storedPrefs,
    theme: hasDarkOnDom ? 'dark' : 'light',
  };

  selectNextQueueItem();
});

// Rebuild active queue immediately whenever filters or enabled decks change
watch(
  () => [
    filters.value.mode,
    filters.value.difficulty,
    filters.value.topicSlug,
    filters.value.dialect,
    filters.value.tag,
    enabledDecks.value.map((d) => d.metadata.id).join(','),
  ],
  () => {
    // Verify topicSlug is still available under current difficulty
    if (filters.value.topicSlug !== 'ALL') {
      const exists = topicOptions.value.some(
        (t) => t.topicSlug === filters.value.topicSlug
      );
      if (!exists) {
        filters.value = { ...filters.value, topicSlug: 'ALL' };
        return;
      }
    }
    selectNextQueueItem();
  }
);

function toggleTheme() {
  const nextTheme = preferences.value.theme === 'dark' ? 'light' : 'dark';
  preferences.value = {
    ...preferences.value,
    theme: nextTheme,
  };
  applyThemeClass(nextTheme);
  savePreferences(preferences.value);
}

function updateApostrophePreference(enabled: boolean) {
  preferences.value = {
    ...preferences.value,
    apostropheFada: enabled,
  };
  savePreferences(preferences.value);
}

function recordStruggleTokens(tokens: readonly IrishToken[]) {
  struggles.value = incrementTokenStruggles(struggles.value, tokens);
  saveStruggles(struggles.value);
}

function handleSentenceTokenRevealed(
  token: IrishToken,
  direction: TranslationDirection
) {
  // Log word struggle when user peeks at a token gloss in Mode A
  if (direction === 'irish-to-english') {
    recordStruggleTokens([token]);
  }
}

function handleSentenceCompleted(payload: {
  sentence: SentenceWithDeck;
  direction: TranslationDirection;
  result: SentenceGradeResult;
  revealedCount: number;
  skipped: boolean;
}) {
  const isSuccess =
    !payload.skipped &&
    (payload.result.status === 'correct' ||
      payload.result.status === 'fada_warning');

  const nextStreak = isSuccess ? stats.value.currentStreak + 1 : 0;
  stats.value = {
    sessionScore: stats.value.sessionScore + payload.result.earnedScore,
    totalPoints: stats.value.totalPoints + payload.result.earnedScore,
    currentStreak: nextStreak,
    bestStreak: Math.max(stats.value.bestStreak, nextStreak),
  };
  saveStats(stats.value);

  const nextRecord = scheduleSentenceReview(srsMap.value[payload.sentence.id], {
    itemId: payload.sentence.id,
    status: payload.skipped ? 'skipped' : payload.result.status,
    revealedCount: payload.revealedCount,
    totalTokens: payload.sentence.tokens.length,
  });
  srsMap.value = {
    ...srsMap.value,
    [payload.sentence.id]: nextRecord,
  };
  saveSrsMap(srsMap.value);

  if (!isSuccess) {
    recordStruggleTokens(payload.sentence.tokens);
  }
}

function handlePassageWordLookedUp(token: IrishToken) {
  recordStruggleTokens([token]);
}

function handlePassageCompleted(payload: {
  passage: PassageWithDeck;
  breakdown: PassageScoreBreakdown;
}) {
  const accuracy =
    payload.breakdown.totalQuestions > 0
      ? payload.breakdown.correctCount / payload.breakdown.totalQuestions
      : 0;
  const isSuccess = accuracy >= 0.7;
  const nextStreak = isSuccess ? stats.value.currentStreak + 1 : 0;

  stats.value = {
    sessionScore: stats.value.sessionScore + payload.breakdown.totalScore,
    totalPoints: stats.value.totalPoints + payload.breakdown.totalScore,
    currentStreak: nextStreak,
    bestStreak: Math.max(stats.value.bestStreak, nextStreak),
  };
  saveStats(stats.value);

  const nextRecord = schedulePassageReview(srsMap.value[payload.passage.id], {
    itemId: payload.passage.id,
    correctCount: payload.breakdown.correctCount,
    totalQuestions: payload.breakdown.totalQuestions,
    uniqueLookups: payload.breakdown.uniqueLookups,
  });
  srsMap.value = {
    ...srsMap.value,
    [payload.passage.id]: nextRecord,
  };
  saveSrsMap(srsMap.value);
}

function advanceToNextItem() {
  sessionStepCounter.value += 1;
  if (filters.value.mode === 'reading') {
    selectNextQueueItem(activePassage.value?.id);
  } else {
    selectNextQueueItem(activeSentence.value?.id);
  }
}

function handleImportDecks(
  entries: Array<{ filename: string; deck: DeckFile }>
) {
  importedDecks.value = [...importedDecks.value, ...entries];
  saveImportedDecks(importedDecks.value);
}

function handleToggleDeck(deckId: string, enabled: boolean) {
  if (enabled) {
    disabledDeckIds.value = disabledDeckIds.value.filter((id) => id !== deckId);
  } else if (!disabledDeckIds.value.includes(deckId)) {
    disabledDeckIds.value = [...disabledDeckIds.value, deckId];
  }
  saveDisabledDeckIds(disabledDeckIds.value);
}

function handleDeleteImportedDeck(deckId: string) {
  importedDecks.value = importedDecks.value.filter(
    (entry) => entry.deck.metadata.id !== deckId
  );
  disabledDeckIds.value = disabledDeckIds.value.filter((id) => id !== deckId);
  saveImportedDecks(importedDecks.value);
  saveDisabledDeckIds(disabledDeckIds.value);
}

function buildLiveBackupPayload(): AppBackupData {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    stats: stats.value,
    srs: srsMap.value,
    struggles: struggles.value,
    importedDecks: importedDecks.value,
    disabledDeckIds: disabledDeckIds.value,
    preferences: preferences.value,
  };
}

function handleRestoreBackup(data: AppBackupData) {
  restoreBackupPayload(data);
  stats.value = data.stats;
  srsMap.value = data.srs;
  struggles.value = data.struggles;
  importedDecks.value = data.importedDecks;
  disabledDeckIds.value = data.disabledDeckIds;
  preferences.value = data.preferences;
  applyThemeClass(data.preferences.theme);
  selectNextQueueItem();
}

function handleResetSessionScore() {
  stats.value = {
    ...stats.value,
    sessionScore: 0,
  };
  saveStats(stats.value);
}

function resetAllFilters() {
  filters.value = {
    ...filters.value,
    difficulty: 'ALL',
    topicSlug: 'ALL',
    dialect: 'ALL',
    tag: 'ALL',
  };
}
</script>

<template>
  <div class="min-h-screen pb-14">
    <!-- Top Application Header -->
    <header
      class="border-b border-slate-200/90 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div
        class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6"
      >
        <!-- Brand -->
        <div class="flex items-center gap-3">
          <div
            class="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-sm font-extrabold tracking-tight text-emerald-50 shadow-xs dark:bg-emerald-700"
          >
            GA
          </div>
          <div>
            <h1 class="text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-white">
              Foclóir &amp; Abairt
            </h1>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Irish Sentence &amp; Reading Trainer
            </p>
          </div>
        </div>

        <!-- Score Pills + Actions -->
        <div class="flex flex-wrap items-center gap-2 sm:gap-3">
          <div
            class="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold tabular-nums dark:border-slate-800 dark:bg-slate-800/80"
          >
            <div title="Current session points">
              <span class="text-slate-500 dark:text-slate-400">Session:</span>
              <span class="ml-1 font-bold text-emerald-700 dark:text-emerald-400">
                {{ stats.sessionScore }}
              </span>
            </div>
            <span class="text-slate-300 dark:text-slate-700">|</span>
            <div title="All-time points">
              <span class="text-slate-500 dark:text-slate-400">Total:</span>
              <span class="ml-1 font-bold text-slate-900 dark:text-white">
                {{ stats.totalPoints }}
              </span>
            </div>
            <span class="text-slate-300 dark:text-slate-700">|</span>
            <div :title="`Best streak: ${stats.bestStreak}`">
              <span class="text-slate-500 dark:text-slate-400">Streak:</span>
              <span class="ml-1 font-bold text-amber-700 dark:text-amber-400">
                {{ stats.currentStreak }}
              </span>
            </div>
          </div>

          <!-- Deck Manager / Importer Button -->
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-500 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:text-emerald-300"
            @click="showDeckModal = true"
          >
            <span>Decks ({{ enabledDecks.length }})</span>
          </button>

          <!-- Progress & Tricky Words Drawer Button -->
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-500 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:text-emerald-300"
            @click="showProgressDrawer = true"
          >
            <span>Progress</span>
            <span
              v-if="struggledWordCount > 0"
              class="rounded-full bg-amber-100 px-1.5 py-0.2 text-[11px] font-bold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200"
            >
              {{ struggledWordCount }}
            </span>
          </button>

          <!-- Light/Dark Theme Toggle -->
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 transition hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-emerald-300"
            :aria-label="
              preferences.theme === 'dark'
                ? 'Switch to light mode'
                : 'Switch to dark mode'
            "
            :title="
              preferences.theme === 'dark'
                ? 'Switch to light mode'
                : 'Switch to dark mode'
            "
            @click="toggleTheme"
          >
            <svg
              v-if="preferences.theme === 'dark'"
              class="h-4 w-4"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fill-rule="evenodd"
                d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
                clip-rule="evenodd"
              />
            </svg>
            <svg
              v-else
              class="h-4 w-4"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z"
              />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <!-- Main Study Workspace -->
    <main class="mx-auto mt-6 max-w-6xl space-y-6 px-4 sm:px-6">
      <!-- Dynamic Scope & Filter Bar -->
      <SessionScopeBar
        v-model:filters="filters"
        :difficulty-options="difficultyOptions"
        :topic-options="topicOptions"
        :available-dialects="availableDialects"
        :available-tags="availableTags"
        :all-mode-counts="allModeCounts"
      />

      <!-- READING COMPREHENSION WORKSPACE (Mode C) -->
      <template v-if="filters.mode === 'reading'">
        <ReadingCard
          v-if="activePassage"
          :key="`${activePassage.id}-${sessionStepCounter}`"
          :passage="activePassage"
          :queue-label="activeQueueLabel"
          @word-looked-up="handlePassageWordLookedUp"
          @completed="handlePassageCompleted"
          @advance="advanceToNextItem"
        />

        <!-- Empty State for Reading Mode -->
        <div
          v-else
          class="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 class="text-lg font-bold text-slate-900 dark:text-white">
            No Reading Passages Match Current Scope
          </h2>
          <p class="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
            This difficulty, topic, or secondary filter combination has no
            graded reading passages (for example, a sentence-only deck or narrow
            dialect filter).
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              class="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              @click="resetAllFilters"
            >
              Show All Levels &amp; Topics
            </button>
            <button
              type="button"
              class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              @click="showDeckModal = true"
            >
              Import or Enable a Reading Deck
            </button>
          </div>
        </div>
      </template>

      <!-- SENTENCE TRANSLATION WORKSPACE (Mode A, Mode B, Mixed) -->
      <template v-else>
        <SentenceCard
          v-if="activeSentence"
          :key="`${activeSentence.id}-${activeDirection}-${sessionStepCounter}`"
          :sentence="activeSentence"
          :direction="activeDirection"
          :apostrophe-fada="preferences.apostropheFada"
          :queue-label="activeQueueLabel"
          @update:apostrophe-fada="updateApostrophePreference"
          @token-revealed="handleSentenceTokenRevealed"
          @completed="handleSentenceCompleted"
          @advance="advanceToNextItem"
        />

        <!-- Empty State for Sentence Modes -->
        <div
          v-else
          class="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 class="text-lg font-bold text-slate-900 dark:text-white">
            No Sentences Match Current Scope
          </h2>
          <p class="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Try clearing active filters, enabling decks in the Deck Manager, or
            switching to Reading Comprehension if this deck only contains
            passages.
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              class="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              @click="resetAllFilters"
            >
              Reset Filters
            </button>
            <button
              type="button"
              class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              @click="showDeckModal = true"
            >
              Manage Decks
            </button>
          </div>
        </div>
      </template>
    </main>

    <!-- Modals & Slide-Over Drawers -->
    <DeckImporterModal
      :open="showDeckModal"
      :loaded-decks="loadedDecks"
      @close="showDeckModal = false"
      @import-decks="handleImportDecks"
      @toggle-deck="handleToggleDeck"
      @delete-imported-deck="handleDeleteImportedDeck"
    />

    <ProgressDrawer
      :open="showProgressDrawer"
      :stats="stats"
      :srs-map="srsMap"
      :struggles="struggles"
      :loaded-decks="loadedDecks"
      :export-payload-factory="buildLiveBackupPayload"
      @close="showProgressDrawer = false"
      @restore-backup="handleRestoreBackup"
      @reset-session-score="handleResetSessionScore"
    />
  </div>
</template>
