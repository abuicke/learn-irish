<script setup lang="ts">
import { computed, ref } from 'vue';
import type {
  Dialect,
  Difficulty,
  GrammarTag,
  PracticeMode,
  SessionFilters,
} from '../types/irish';
import type { DifficultyOption, TopicOption } from '../lib/decks';
import type { QueueCounts } from '../lib/srs';

const props = defineProps<{
  filters: SessionFilters;
  difficultyOptions: DifficultyOption[];
  topicOptions: TopicOption[];
  availableDialects: Dialect[];
  availableTags: GrammarTag[];
  allModeCounts: QueueCounts;
}>();

const emit = defineEmits<{
  'update:filters': [filters: SessionFilters];
}>();

const showSecondaryFilters = ref(false);

const MODE_OPTIONS: Array<{
  value: PracticeMode;
  label: string;
  shortLabel: string;
}> = [
  {
    value: 'irish-to-english',
    label: 'Irish → English',
    shortLabel: 'GA → EN',
  },
  {
    value: 'english-to-irish',
    label: 'English → Irish',
    shortLabel: 'EN → GA',
  },
  {
    value: 'mixed',
    label: 'Mixed Translation',
    shortLabel: 'Mixed',
  },
  {
    value: 'reading',
    label: 'Reading Comprehension',
    shortLabel: 'Reading',
  },
];

const DIALECT_LABELS: Record<Dialect, string> = {
  standard: 'An Caighdeán (Standard)',
  munster: 'Mumhain (Munster)',
  connacht: 'Connachta (Connacht)',
  ulster: 'Ulaidh (Ulster)',
};

const TAG_LABELS: Record<GrammarTag, string> = {
  everyday: 'Everyday Phrases',
  copula: 'Copula (Is vs. Tá)',
  'prepositional-pronouns': 'Prepositional Pronouns',
  mutations: 'Initial Mutations',
  'irregular-verbs': 'Irregular Verbs',
};

const activeSecondaryCount = computed(() => {
  let count = 0;
  if (props.filters.dialect !== 'ALL') count += 1;
  if (props.filters.tag !== 'ALL') count += 1;
  return count;
});

const itemNoun = computed(() =>
  props.filters.mode === 'reading' ? 'passages' : 'sentences'
);

function setMode(mode: PracticeMode) {
  if (mode === props.filters.mode) return;
  emit('update:filters', {
    ...props.filters,
    mode,
  });
}

function handleDifficultyChange(event: Event) {
  const nextDifficulty = (event.target as HTMLSelectElement).value as
    | Difficulty
    | 'ALL';
  emit('update:filters', {
    ...props.filters,
    difficulty: nextDifficulty,
    topicSlug: 'ALL',
  });
}

function handleTopicChange(event: Event) {
  const nextTopic = (event.target as HTMLSelectElement).value;
  emit('update:filters', {
    ...props.filters,
    topicSlug: nextTopic,
  });
}

function handleDialectChange(event: Event) {
  const nextDialect = (event.target as HTMLSelectElement).value as
    | Dialect
    | 'ALL';
  emit('update:filters', {
    ...props.filters,
    dialect: nextDialect,
  });
}

function handleTagChange(event: Event) {
  const nextTag = (event.target as HTMLSelectElement).value as
    | GrammarTag
    | 'ALL';
  emit('update:filters', {
    ...props.filters,
    tag: nextTag,
  });
}

function resetSecondaryFilters() {
  emit('update:filters', {
    ...props.filters,
    dialect: 'ALL',
    tag: 'ALL',
  });
}
</script>

<template>
  <section
    aria-label="Session Scope and Filters"
    class="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
  >
    <!-- Mode Tabs -->
    <div
      class="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-4 dark:bg-slate-800/80"
      role="tablist"
      aria-label="Practice Mode"
    >
      <button
        v-for="opt in MODE_OPTIONS"
        :key="opt.value"
        type="button"
        role="tab"
        :aria-selected="filters.mode === opt.value"
        :class="[
          'rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm',
          filters.mode === opt.value
            ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white',
        ]"
        @click="setMode(opt.value)"
      >
        <span class="hidden md:inline">{{ opt.label }}</span>
        <span class="md:hidden">{{ opt.shortLabel }}</span>
      </button>
    </div>

    <!-- Primary Selectors: Difficulty & Topic -->
    <div class="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-12">
      <div class="sm:col-span-5">
        <label
          for="scope-difficulty"
          class="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400"
        >
          CEFR Difficulty
        </label>
        <select
          id="scope-difficulty"
          :value="filters.difficulty"
          class="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-800 transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:border-emerald-500"
          @change="handleDifficultyChange"
        >
          <option value="ALL">
            All Levels ({{ allModeCounts.total }} {{ itemNoun }} ·
            {{ allModeCounts.actionable }} due/new)
          </option>
          <option
            v-for="opt in difficultyOptions"
            :key="opt.difficulty"
            :value="opt.difficulty"
          >
            {{ opt.difficulty }} ({{ opt.counts.total }} {{ itemNoun }} ·
            {{ opt.counts.actionable }} due/new)
          </option>
        </select>
      </div>

      <div class="sm:col-span-5">
        <label
          for="scope-topic"
          class="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400"
        >
          Topic
        </label>
        <select
          id="scope-topic"
          :value="filters.topicSlug"
          class="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-800 transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:border-emerald-500"
          @change="handleTopicChange"
        >
          <option value="ALL">
            All Topics ({{ topicOptions.length }}
            {{ topicOptions.length === 1 ? 'topic' : 'topics' }})
          </option>
          <option
            v-for="topicOpt in topicOptions"
            :key="topicOpt.topicSlug"
            :value="topicOpt.topicSlug"
          >
            {{
              filters.difficulty === 'ALL'
                ? `[${topicOpt.difficulty}] ${topicOpt.topic}`
                : topicOpt.topic
            }}
            ({{ topicOpt.counts.total }} · {{ topicOpt.counts.actionable }} due/new)
          </option>
        </select>
      </div>

      <div class="flex items-end sm:col-span-2">
        <button
          type="button"
          :aria-expanded="showSecondaryFilters"
          class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          @click="showSecondaryFilters = !showSecondaryFilters"
        >
          <span>Filters</span>
          <span
            v-if="activeSecondaryCount > 0"
            class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1.5 text-xs font-bold text-white"
          >
            {{ activeSecondaryCount }}
          </span>
          <svg
            :class="[
              'h-4 w-4 transition-transform',
              showSecondaryFilters ? 'rotate-180' : '',
            ]"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fill-rule="evenodd"
              d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
              clip-rule="evenodd"
            />
          </svg>
        </button>
      </div>
    </div>

    <!-- Collapsible Secondary Filters: Dialect & Grammar Tag -->
    <div
      v-if="showSecondaryFilters || activeSecondaryCount > 0"
      class="mt-3 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-3 sm:grid-cols-12 dark:border-slate-800"
    >
      <div class="sm:col-span-5">
        <label
          for="scope-dialect"
          class="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400"
        >
          Dialect
        </label>
        <select
          id="scope-dialect"
          :value="filters.dialect"
          class="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100"
          @change="handleDialectChange"
        >
          <option value="ALL">All Dialects</option>
          <option v-for="d in availableDialects" :key="d" :value="d">
            {{ DIALECT_LABELS[d] }}
          </option>
        </select>
      </div>

      <div class="sm:col-span-5">
        <label
          for="scope-tag"
          class="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400"
        >
          Grammar Focus
        </label>
        <select
          id="scope-tag"
          :value="filters.tag"
          class="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100"
          @change="handleTagChange"
        >
          <option value="ALL">All Grammar Tags</option>
          <option v-for="t in availableTags" :key="t" :value="t">
            {{ TAG_LABELS[t] }}
          </option>
        </select>
      </div>

      <div class="flex items-end sm:col-span-2">
        <button
          v-if="activeSecondaryCount > 0"
          type="button"
          class="w-full rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
          @click="resetSecondaryFilters"
        >
          Clear Filters
        </button>
      </div>
    </div>
  </section>
</template>
