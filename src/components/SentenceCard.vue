<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { IrishToken, TranslationDirection } from '../types/irish';
import type { SentenceWithDeck } from '../lib/decks';
import {
  calculateSentencePotentialScore,
  gradeSentenceAnswer,
  type SentenceGradeResult,
} from '../lib/grading';
import FadaInput from './FadaInput.vue';
import TokenInspector from './TokenInspector.vue';

const props = defineProps<{
  sentence: SentenceWithDeck;
  direction: TranslationDirection;
  apostropheFada: boolean;
  queueLabel: string;
}>();

const emit = defineEmits<{
  'update:apostropheFada': [enabled: boolean];
  tokenRevealed: [token: IrishToken, direction: TranslationDirection];
  completed: [
    payload: {
      sentence: SentenceWithDeck;
      direction: TranslationDirection;
      result: SentenceGradeResult;
      revealedCount: number;
      skipped: boolean;
    },
  ];
  advance: [];
}>();

const revealedIndices = ref<Set<number>>(new Set());
const answerText = ref('');
const gradeResult = ref<SentenceGradeResult | null>(null);
const wasSkipped = ref(false);
const inspectedTokenIndex = ref<number | null>(null);

const isSubmitted = computed(
  () => gradeResult.value !== null || wasSkipped.value
);

const totalTokens = computed(() => props.sentence.tokens.length);
const revealedCount = computed(() => revealedIndices.value.size);
const allTokensRevealed = computed(
  () => revealedCount.value >= totalTokens.value
);

const livePotentialScore = computed(() =>
  calculateSentencePotentialScore(totalTokens.value, revealedCount.value)
);

const hasZeroHintBonusActive = computed(
  () => revealedCount.value === 0 && totalTokens.value > 0
);

const inspectedToken = computed<IrishToken | null>(() => {
  if (inspectedTokenIndex.value === null) return null;
  return props.sentence.tokens[inspectedTokenIndex.value] ?? null;
});

const DIALECT_BADGES: Record<string, string> = {
  standard: 'Caighdeán',
  munster: 'Munster',
  connacht: 'Connacht',
  ulster: 'Ulster',
};

function resetCardState() {
  revealedIndices.value = new Set();
  answerText.value = '';
  gradeResult.value = null;
  wasSkipped.value = false;
  inspectedTokenIndex.value = null;
}

watch(
  () => [props.sentence.id, props.direction],
  () => {
    resetCardState();
  }
);

function revealTokenAt(index: number) {
  if (isSubmitted.value) {
    inspectedTokenIndex.value =
      inspectedTokenIndex.value === index ? null : index;
    return;
  }

  if (revealedIndices.value.has(index)) return;
  const token = props.sentence.tokens[index];
  if (!token) return;

  const next = new Set(revealedIndices.value);
  next.add(index);
  revealedIndices.value = next;
  emit('tokenRevealed', token, props.direction);
}

function revealRandomWord() {
  if (isSubmitted.value || allTokensRevealed.value) return;
  const unrevealed: number[] = [];
  for (let i = 0; i < props.sentence.tokens.length; i++) {
    if (!revealedIndices.value.has(i)) {
      unrevealed.push(i);
    }
  }
  if (unrevealed.length === 0) return;
  const randomIdx =
    unrevealed[Math.floor(Math.random() * unrevealed.length)] ?? unrevealed[0];
  revealTokenAt(randomIdx);
}

function handleSubmit() {
  if (isSubmitted.value) {
    emit('advance');
    return;
  }

  if (!answerText.value.trim()) {
    return;
  }

  const result = gradeSentenceAnswer(
    props.sentence,
    answerText.value,
    props.direction,
    revealedCount.value
  );

  gradeResult.value = result;
  emit('completed', {
    sentence: props.sentence,
    direction: props.direction,
    result,
    revealedCount: revealedCount.value,
    skipped: false,
  });
}

function handleSkip() {
  if (isSubmitted.value) return;
  const skippedResult: SentenceGradeResult = {
    status: 'incorrect',
    matchedReference: null,
    potentialScore: livePotentialScore.value,
    earnedScore: 0,
    fadaDiffs: [],
  };
  wasSkipped.value = true;
  gradeResult.value = skippedResult;
  emit('completed', {
    sentence: props.sentence,
    direction: props.direction,
    result: skippedResult,
    revealedCount: revealedCount.value,
    skipped: true,
  });
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented) return;

  if (
    (event.altKey || event.ctrlKey) &&
    (event.key === 'h' || event.key === 'H')
  ) {
    if (!isSubmitted.value && !allTokensRevealed.value) {
      event.preventDefault();
      revealRandomWord();
    }
    return;
  }

  if (event.key === 'Enter' && !event.repeat && isSubmitted.value) {
    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    if (
      activeTag !== 'BUTTON' &&
      activeTag !== 'A' &&
      activeTag !== 'SELECT' &&
      activeTag !== 'INPUT' &&
      activeTag !== 'TEXTAREA'
    ) {
      event.preventDefault();
      emit('advance');
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown);
});
</script>

<template>
  <article
    class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-slate-900"
  >
    <!-- Card Metadata & Live Score Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <span
          class="inline-flex items-center rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white dark:bg-emerald-600"
        >
          {{ sentence.difficulty }}
        </span>
        <span
          class="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {{
            direction === 'irish-to-english'
              ? 'Mode A · Irish → English'
              : 'Mode B · English → Irish'
          }}
        </span>
        <span
          class="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          {{ sentence.topic }}
        </span>
        <span
          v-if="sentence.dialect !== 'standard'"
          class="inline-flex items-center rounded-lg bg-amber-100/80 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-300"
        >
          {{ DIALECT_BADGES[sentence.dialect] ?? sentence.dialect }}
        </span>
        <span class="text-xs font-medium text-slate-400 dark:text-slate-500">
          {{ queueLabel }}
        </span>
      </div>

      <!-- Live Potential Score Pill -->
      <div
        class="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 dark:border-emerald-800/70 dark:bg-emerald-950/40"
      >
        <span class="text-xs font-medium text-slate-600 dark:text-slate-300">
          Potential Score:
        </span>
        <span
          class="text-sm font-bold text-emerald-800 tabular-nums dark:text-emerald-300"
        >
          +{{ livePotentialScore }} pts
        </span>
        <span
          v-if="hasZeroHintBonusActive && !isSubmitted"
          class="rounded-md bg-emerald-700/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
          title="Includes +5 Zero-Hint Bonus when answered with 0 revealed words"
        >
          +5 no-hint
        </span>
      </div>
    </div>

    <!-- MODE A: Irish -> English Interactive Word Tokens -->
    <div v-if="direction === 'irish-to-english'" class="mt-6">
      <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {{
          isSubmitted
            ? 'Click any Irish word below to inspect its lemma, grammar & Teanglann entry:'
            : 'Translate into English — click any Irish word to peek at its gloss (-10 pts):'
        }}
      </p>

      <div
        class="mt-3 flex flex-wrap items-start gap-x-2.5 gap-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/50"
      >
        <div
          v-for="(token, idx) in sentence.tokens"
          :key="`${sentence.id}-tok-${idx}`"
          class="inline-flex flex-col items-center"
        >
          <div class="inline-flex items-baseline">
            <button
              type="button"
              :class="[
                'rounded-lg px-2.5 py-1.5 text-lg font-semibold transition sm:text-xl',
                isSubmitted
                  ? inspectedTokenIndex === idx
                    ? 'bg-emerald-700 text-white ring-2 ring-emerald-500/40'
                    : 'bg-white text-slate-900 shadow-2xs hover:bg-emerald-50 hover:text-emerald-800 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-emerald-950/70 dark:hover:text-emerald-300'
                  : revealedIndices.has(idx)
                    ? 'bg-amber-100/90 text-amber-950 ring-1 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-700/70'
                    : 'bg-white text-slate-900 shadow-2xs hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-50/70 hover:text-emerald-900 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
              ]"
              :title="
                isSubmitted
                  ? `Inspect '${token.ga}'`
                  : revealedIndices.has(idx)
                    ? token.gloss
                    : 'Click to reveal contextual gloss'
              "
              @click="revealTokenAt(idx)"
            >
              {{ token.ga }}
            </button>
            <span
              v-if="token.punctuation"
              class="ml-0.5 text-lg font-semibold text-slate-700 select-none sm:text-xl dark:text-slate-300"
            >
              {{ token.punctuation }}
            </span>
          </div>

          <span
            v-if="revealedIndices.has(idx) || isSubmitted"
            class="mt-1 max-w-36 rounded-md bg-emerald-800/10 px-2 py-0.5 text-center text-xs font-medium text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-300"
          >
            {{ token.gloss }}
          </span>
        </div>
      </div>
    </div>

    <!-- MODE B: English -> Irish Prompt + Blank Structural Word Slots -->
    <div v-else class="mt-6">
      <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
        Translate into Irish (watch VSO word order &amp; fadas):
      </p>

      <div
        class="mt-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/50"
      >
        <p class="text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
          {{ sentence.english }}
        </p>

        <!-- Structural Irish Word Slots -->
        <div class="mt-4 border-t border-slate-200/80 pt-3.5 dark:border-slate-800">
          <div class="mb-2 flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500 dark:text-slate-400">
              {{
                isSubmitted
                  ? 'Click any Irish token below to open the Grammar & Mutation Inspector:'
                  : `Irish structure (${totalTokens} ${totalTokens === 1 ? 'unit' : 'units'}) — click a slot or Reveal Random Word:`
              }}
            </span>
            <span class="text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
              {{ revealedCount }} / {{ totalTokens }} revealed
            </span>
          </div>

          <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-2.5">
            <div
              v-for="(token, idx) in sentence.tokens"
              :key="`${sentence.id}-slot-${idx}`"
              class="inline-flex items-baseline"
            >
              <button
                type="button"
                :class="[
                  'rounded-lg px-2.5 py-1.5 text-sm font-semibold transition sm:text-base',
                  isSubmitted
                    ? inspectedTokenIndex === idx
                      ? 'bg-emerald-700 text-white ring-2 ring-emerald-500/40'
                      : 'bg-white text-emerald-900 ring-1 ring-emerald-300 hover:bg-emerald-50 dark:bg-slate-800 dark:text-emerald-300 dark:ring-emerald-800'
                    : revealedIndices.has(idx)
                      ? 'bg-amber-100 text-amber-950 ring-1 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-700'
                      : 'border border-dashed border-slate-300 bg-white/80 font-mono text-slate-400 hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500 dark:hover:border-emerald-500 dark:hover:text-emerald-400',
                ]"
                :title="
                  isSubmitted
                    ? `Inspect '${token.ga}'`
                    : revealedIndices.has(idx)
                      ? `Hint: ${token.gloss}`
                      : 'Click to reveal this word slot'
                "
                @click="revealTokenAt(idx)"
              >
                {{
                  revealedIndices.has(idx) || isSubmitted
                    ? token.ga
                    : '_____'
                }}
              </button>
              <span
                v-if="token.punctuation"
                class="ml-0.5 text-base font-semibold text-slate-500 select-none dark:text-slate-400"
              >
                {{ token.punctuation }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Hint Controls Bar (Before Submission) -->
    <div
      v-if="!isSubmitted"
      class="mt-4 flex flex-wrap items-center justify-between gap-2"
    >
      <button
        type="button"
        :disabled="allTokensRevealed"
        class="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-amber-400 hover:bg-amber-50/70 hover:text-amber-900 disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-amber-600 dark:hover:bg-amber-950/40 dark:hover:text-amber-200"
        @click="revealRandomWord"
      >
        <svg class="h-4 w-4 text-amber-600 dark:text-amber-400" viewBox="0 0 20 20" fill="currentColor">
          <path
            d="M11 3a1 1 0 10-2 0v1a1 1 0 102 0V3zM15.657 5.757a1 1 0 00-1.414-1.414l-.707.707a1 1 0 001.414 1.414l.707-.707zM18 10a1 1 0 01-1 1h-1a1 1 0 110-2h1a1 1 0 011 1zM5.05 6.464A1 1 0 106.464 5.05l-.707-.707a1 1 0 00-1.414 1.414l.707.707zM5 10a1 1 0 01-1 1H3a1 1 0 110-2h1a1 1 0 011 1zM8 16v-1h4v1a2 2 0 11-4 0zM12 14c.015-.34.208-.646.477-.859a4 4 0 10-4.954 0c.27.213.462.519.476.859h4.002z"
          />
        </svg>
        <span>
          {{
            allTokensRevealed
              ? 'All Words Revealed'
              : 'Reveal Random Word'
          }}
        </span>
        <kbd
          class="hidden rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-500 sm:inline-block dark:bg-slate-700 dark:text-slate-300"
        >
          Alt+H
        </kbd>
      </button>

      <span class="text-xs text-slate-500 dark:text-slate-400">
        {{
          revealedCount === 0
            ? '0 hints used — +5 Zero-Hint Bonus active'
            : `${revealedCount} of ${totalTokens} revealed`
        }}
      </span>
    </div>

    <!-- Answer Input -->
    <div class="mt-4">
      <FadaInput
        v-model="answerText"
        :disabled="isSubmitted"
        :show-fada-bar="direction === 'english-to-irish'"
        :apostrophe-fada="apostropheFada"
        :focus-trigger="`${sentence.id}-${direction}`"
        :placeholder="
          direction === 'irish-to-english'
            ? 'Type the English translation and press Enter...'
            : 'Scríobh an Ghaeilge anseo (type the Irish translation)...'
        "
        :input-label="
          direction === 'irish-to-english'
            ? 'English translation answer'
            : 'Irish translation answer'
        "
        @update:apostrophe-fada="emit('update:apostropheFada', $event)"
        @submit="handleSubmit"
      />
    </div>

    <!-- Action Buttons (Before Submission) -->
    <div
      v-if="!isSubmitted"
      class="mt-4 flex flex-wrap items-center justify-between gap-3"
    >
      <button
        type="button"
        class="rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        @click="handleSkip"
      >
        Skip &amp; Show Answer
      </button>

      <button
        type="button"
        :disabled="!answerText.trim()"
        class="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        @click="handleSubmit"
      >
        <span>Check Answer</span>
        <kbd
          class="rounded bg-emerald-800/80 px-1.5 py-0.5 font-mono text-[11px] text-emerald-100 dark:bg-emerald-700"
        >
          ↵
        </kbd>
      </button>
    </div>

    <!-- Post-Submission Feedback Banner -->
    <div v-if="isSubmitted && gradeResult" class="mt-5 space-y-4">
      <!-- Correct Banner -->
      <div
        v-if="gradeResult.status === 'correct'"
        class="rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/50"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span
              class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white"
            >
              ✓
            </span>
            <h3 class="text-base font-bold text-emerald-950 dark:text-emerald-200">
              Maith thú! Correct!
            </h3>
          </div>
          <span
            class="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white tabular-nums"
          >
            +{{ gradeResult.earnedScore }} pts
          </span>
        </div>

        <p class="mt-2 text-sm text-emerald-900 dark:text-emerald-200/90">
          <strong class="font-semibold">
            {{
              direction === 'irish-to-english'
                ? sentence.english
                : sentence.irish
            }}
          </strong>
          <span
            v-if="revealedCount === 0 && gradeResult.earnedScore > 0"
            class="ml-2 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          >
            (Includes +5 Zero-Hint Bonus!)
          </span>
          <span
            v-else-if="allTokensRevealed"
            class="ml-2 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          >
            (All hints revealed — 0 pts awarded)
          </span>
        </p>
      </div>

      <!-- Fada Warning Banner (Mode B 80% Score) -->
      <div
        v-else-if="gradeResult.status === 'fada_warning'"
        class="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700/80 dark:bg-amber-950/45"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span
              class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-white"
            >
              !
            </span>
            <h3 class="text-base font-bold text-amber-950 dark:text-amber-200">
              Correct wording — check your fadas!
            </h3>
          </div>
          <span
            class="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-bold text-white tabular-nums"
          >
            +{{ gradeResult.earnedScore }} pts (80%)
          </span>
        </div>

        <p class="mt-1.5 text-xs text-amber-800 dark:text-amber-300/90">
          Irish fadas change vowel length and word meaning. Words with missing or
          misplaced fadas are highlighted below:
        </p>

        <div class="mt-3 flex flex-wrap items-center gap-2">
          <span
            v-for="(diff, dIdx) in gradeResult.fadaDiffs"
            :key="`diff-${dIdx}`"
            :class="[
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm',
              diff.hasFadaIssue
                ? 'border border-amber-400 bg-amber-100 font-semibold text-amber-950 dark:border-amber-600 dark:bg-amber-900/60 dark:text-amber-100'
                : 'bg-white/70 text-slate-700 dark:bg-slate-900/60 dark:text-slate-300',
            ]"
          >
            <template v-if="diff.hasFadaIssue">
              <span class="line-through opacity-70">{{ diff.userWord }}</span>
              <span aria-hidden="true">→</span>
              <strong class="font-bold underline decoration-amber-600 decoration-2">
                {{ diff.expectedWord }}
              </strong>
            </template>
            <template v-else>
              {{ diff.expectedWord }}
            </template>
          </span>
        </div>
      </div>

      <!-- Incorrect / Skipped Banner -->
      <div
        v-else
        class="rounded-xl border border-rose-300 bg-rose-50/90 p-4 dark:border-rose-800/80 dark:bg-rose-950/40"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-base font-bold text-rose-950 dark:text-rose-200">
            {{ wasSkipped ? 'Answer Revealed' : 'Not quite — review the translation' }}
          </h3>
          <span
            class="rounded-lg bg-rose-200/80 px-2.5 py-1 text-xs font-bold text-rose-900 dark:bg-rose-900/60 dark:text-rose-200"
          >
            +0 pts · Queued for review
          </span>
        </div>

        <div class="mt-2.5 space-y-1 text-sm">
          <div>
            <span class="font-medium text-slate-600 dark:text-slate-400">Irish: </span>
            <strong class="font-semibold text-slate-900 dark:text-white">
              {{ sentence.irish }}
            </strong>
          </div>
          <div>
            <span class="font-medium text-slate-600 dark:text-slate-400">English: </span>
            <strong class="font-semibold text-slate-900 dark:text-white">
              {{ sentence.english }}
            </strong>
          </div>
        </div>
      </div>

      <!-- Shared Token Grammar & Mutation Inspector -->
      <TokenInspector
        :token="inspectedToken"
        @close="inspectedTokenIndex = null"
      />

      <div class="flex items-center justify-between pt-1">
        <p class="text-xs text-slate-500 dark:text-slate-400">
          Tip: Click any Irish token above to inspect mutations &amp; open Teanglann.ie.
        </p>

        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          @click="emit('advance')"
        >
          <span>Next Sentence</span>
          <kbd
            class="rounded bg-emerald-800/80 px-1.5 py-0.5 font-mono text-[11px] text-emerald-100 dark:bg-emerald-700"
          >
            ↵
          </kbd>
        </button>
      </div>
    </div>
  </article>
</template>
