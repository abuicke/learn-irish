<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type {
  IrishToken,
  PassageSentence,
  ReadingFormat,
  ReadingQuestion,
  TfnmAnswer,
} from '../types/irish';
import type { PassageWithDeck } from '../lib/decks';
import {
  calculatePassagePotentialScore,
  calculatePassageScore,
  gradeReadingQuestion,
  type PassageScoreBreakdown,
  type ReadingQuestionGradeResult,
} from '../lib/grading';
import TokenInspector from './TokenInspector.vue';

const props = defineProps<{
  passage: PassageWithDeck;
  queueLabel: string;
}>();

const emit = defineEmits<{
  wordLookedUp: [token: IrishToken];
  completed: [
    payload: {
      passage: PassageWithDeck;
      breakdown: PassageScoreBreakdown;
    },
  ];
  advance: [];
}>();

const FORMAT_LABELS: Record<ReadingFormat, string> = {
  dialogue: 'Dialogue',
  message: 'Text Thread',
  notice: 'Community Notice',
  story: 'Short Story',
  article: 'Mini-Article',
};

const TFNM_OPTIONS: Array<{ value: TfnmAnswer; label: string; gaLabel: string }> =
  [
    { value: 'true', label: 'True', gaLabel: 'Fíor' },
    { value: 'false', label: 'False', gaLabel: 'Bréagach' },
    {
      value: 'not-mentioned',
      label: 'Not Mentioned',
      gaLabel: 'Gan Lua',
    },
  ];

const lookedUpTokenKeys = ref<Set<string>>(new Set());
const activeGlossPopup = ref<{
  key: string;
  token: IrishToken;
} | null>(null);

const currentQuestionIndex = ref(0);
const questionResults = ref<Record<string, ReadingQuestionGradeResult>>({});
const userSelections = ref<
  Record<
    string,
    {
      mcqIndex?: number;
      tfnm?: TfnmAnswer;
      sentenceId?: string;
    }
  >
>({});

const stagedEvidenceSentenceId = ref<string | null>(null);
const lookupModeInEvidence = ref(false);

const isReviewUnlocked = ref(false);
const showAllTranslations = ref(true);
const revealedTranslationSentences = ref<Set<string>>(new Set());
const inspectedToken = ref<IrishToken | null>(null);

const totalQuestions = computed(() => props.passage.questions.length);

const activeQuestion = computed<ReadingQuestion | null>(() => {
  if (isReviewUnlocked.value) return null;
  return props.passage.questions[currentQuestionIndex.value] ?? null;
});

const activeQuestionResult = computed<ReadingQuestionGradeResult | null>(() => {
  if (!activeQuestion.value) return null;
  return questionResults.value[activeQuestion.value.id] ?? null;
});

const answeredCount = computed(() => Object.keys(questionResults.value).length);

const correctCountSoFar = computed(
  () =>
    Object.values(questionResults.value).filter((res) => res.correct).length
);

const uniqueLookupsCount = computed(() => lookedUpTokenKeys.value.size);

const livePotentialPassageScore = computed(() =>
  calculatePassagePotentialScore(
    totalQuestions.value,
    answeredCount.value,
    correctCountSoFar.value,
    uniqueLookupsCount.value
  )
);

const finalScoreBreakdown = computed<PassageScoreBreakdown>(() =>
  calculatePassageScore(
    totalQuestions.value,
    correctCountSoFar.value,
    uniqueLookupsCount.value
  )
);

const isEvidenceSelectionActive = computed(() => {
  if (isReviewUnlocked.value) return false;
  if (!activeQuestion.value || activeQuestion.value.type !== 'evidence') {
    return false;
  }
  if (activeQuestionResult.value) return false;
  return !lookupModeInEvidence.value;
});

const highlightedEvidenceSentenceIds = computed<Set<string>>(() => {
  const res = activeQuestionResult.value;
  if (!res) return new Set();
  return new Set(res.evidenceSentenceIds);
});

const stagedSentenceObject = computed<PassageSentence | null>(() => {
  if (!stagedEvidenceSentenceId.value) return null;
  return (
    props.passage.sentences.find(
      (s) => s.id === stagedEvidenceSentenceId.value
    ) ?? null
  );
});

function resetPassageState() {
  lookedUpTokenKeys.value = new Set();
  activeGlossPopup.value = null;
  currentQuestionIndex.value = 0;
  questionResults.value = {};
  userSelections.value = {};
  stagedEvidenceSentenceId.value = null;
  lookupModeInEvidence.value = false;
  isReviewUnlocked.value = false;
  showAllTranslations.value = true;
  revealedTranslationSentences.value = new Set();
  inspectedToken.value = null;
}

watch(
  () => props.passage.id,
  () => {
    resetPassageState();
  }
);

function tokenKey(sentenceId: string, tokenIndex: number): string {
  return `${sentenceId}:${tokenIndex}`;
}

function handleSentenceContainerClick(sentence: PassageSentence) {
  if (!isEvidenceSelectionActive.value) return;
  stagedEvidenceSentenceId.value =
    stagedEvidenceSentenceId.value === sentence.id ? null : sentence.id;
}

function handleWordTokenClick(
  sentence: PassageSentence,
  token: IrishToken,
  tokenIndex: number,
  event: MouseEvent
) {
  // In Post-Reading Review mode, clicking any token opens the Grammar & Mutation Inspector
  if (isReviewUnlocked.value) {
    event.stopPropagation();
    inspectedToken.value = token;
    return;
  }

  // If currently in Evidence Sentence Selection mode (and Lookup Words toggle is OFF),
  // let the click select/stage the proving sentence cleanly without lookup collision!
  if (isEvidenceSelectionActive.value) {
    return;
  }

  event.stopPropagation();
  const key = tokenKey(sentence.id, tokenIndex);
  if (!lookedUpTokenKeys.value.has(key)) {
    const next = new Set(lookedUpTokenKeys.value);
    next.add(key);
    lookedUpTokenKeys.value = next;
    emit('wordLookedUp', token);
  }

  activeGlossPopup.value =
    activeGlossPopup.value?.key === key ? null : { key, token };
}

function submitMcqOption(optionIndex: number) {
  const q = activeQuestion.value;
  if (!q || q.type !== 'mcq' || activeQuestionResult.value) return;

  userSelections.value = {
    ...userSelections.value,
    [q.id]: { mcqIndex: optionIndex },
  };
  questionResults.value = {
    ...questionResults.value,
    [q.id]: gradeReadingQuestion(q, { selectedOptionIndex: optionIndex }),
  };
}

function submitTfnmAnswer(answer: TfnmAnswer) {
  const q = activeQuestion.value;
  if (!q || q.type !== 'tfnm' || activeQuestionResult.value) return;

  userSelections.value = {
    ...userSelections.value,
    [q.id]: { tfnm: answer },
  };
  questionResults.value = {
    ...questionResults.value,
    [q.id]: gradeReadingQuestion(q, { tfnmAnswer: answer }),
  };
}

function confirmEvidenceSentence() {
  const q = activeQuestion.value;
  if (
    !q ||
    q.type !== 'evidence' ||
    activeQuestionResult.value ||
    !stagedEvidenceSentenceId.value
  ) {
    return;
  }

  const chosenId = stagedEvidenceSentenceId.value;
  userSelections.value = {
    ...userSelections.value,
    [q.id]: { sentenceId: chosenId },
  };
  questionResults.value = {
    ...questionResults.value,
    [q.id]: gradeReadingQuestion(q, { selectedSentenceId: chosenId }),
  };
}

function advanceQuestionOrFinish() {
  if (!activeQuestionResult.value) return;

  if (currentQuestionIndex.value + 1 < totalQuestions.value) {
    currentQuestionIndex.value += 1;
    stagedEvidenceSentenceId.value = null;
    lookupModeInEvidence.value = false;
    return;
  }

  // Unlock Post-Reading Translation & Grammar Review and emit passage completion
  isReviewUnlocked.value = true;
  stagedEvidenceSentenceId.value = null;
  lookupModeInEvidence.value = false;
  inspectedToken.value = props.passage.sentences[0]?.tokens[0] ?? null;

  emit('completed', {
    passage: props.passage,
    breakdown: finalScoreBreakdown.value,
  });
}

function isSentenceTranslationVisible(sentenceId: string): boolean {
  if (!isReviewUnlocked.value) return false;
  if (showAllTranslations.value) return true;
  return revealedTranslationSentences.value.has(sentenceId);
}

function toggleSingleSentenceTranslation(sentenceId: string) {
  if (showAllTranslations.value) {
    showAllTranslations.value = false;
    const allExcept = new Set(
      props.passage.sentences
        .map((s) => s.id)
        .filter((id) => id !== sentenceId)
    );
    revealedTranslationSentences.value = allExcept;
    return;
  }
  const next = new Set(revealedTranslationSentences.value);
  if (next.has(sentenceId)) {
    next.delete(sentenceId);
  } else {
    next.add(sentenceId);
  }
  revealedTranslationSentences.value = next;
}

function handleKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented) return;
  const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
    return;
  }

  if (isReviewUnlocked.value) {
    if (
      event.key === 'Enter' &&
      !event.repeat &&
      activeTag !== 'BUTTON' &&
      activeTag !== 'A'
    ) {
      event.preventDefault();
      emit('advance');
    }
    return;
  }

  if (
    activeQuestionResult.value &&
    event.key === 'Enter' &&
    !event.repeat &&
    activeTag !== 'BUTTON' &&
    activeTag !== 'A'
  ) {
    event.preventDefault();
    advanceQuestionOrFinish();
    return;
  }

  const q = activeQuestion.value;
  if (!q || activeQuestionResult.value) return;

  if (q.type === 'mcq') {
    const num = Number(event.key);
    if (Number.isInteger(num) && num >= 1 && num <= q.options.length) {
      event.preventDefault();
      submitMcqOption(num - 1);
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <article
    class="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-slate-900"
  >
    <!-- Top Header: Passage Meta + Live Lookups & Potential Score -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-slate-800"
    >
      <div class="flex flex-wrap items-center gap-2">
        <span
          class="inline-flex items-center rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white dark:bg-emerald-600"
        >
          {{ passage.difficulty }}
        </span>
        <span
          class="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {{ FORMAT_LABELS[passage.format] }}
        </span>
        <span
          class="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          {{ passage.topic }}
        </span>
        <span class="text-xs font-medium text-slate-400 dark:text-slate-500">
          {{ queueLabel }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <div
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          title="-2 points per unique word glossed during questions (floored at 5 pts per correct answer)"
        >
          <span>Word Lookups:</span>
          <span
            :class="
              uniqueLookupsCount === 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            "
          >
            {{ uniqueLookupsCount }}
          </span>
        </div>

        <div
          class="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-semibold text-emerald-900 tabular-nums dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <span>{{ isReviewUnlocked ? 'Final Score:' : 'Potential:' }}</span>
          <span class="text-sm font-bold">
            +{{
              isReviewUnlocked
                ? finalScoreBreakdown.totalScore
                : livePotentialPassageScore
            }}
            pts
          </span>
          <span
            v-if="uniqueLookupsCount === 0 && !isReviewUnlocked"
            class="rounded bg-emerald-700/15 px-1.5 py-0.5 text-[11px] text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
          >
            +10 0-lookup
          </span>
        </div>
      </div>
    </div>

    <!-- Split Layout: Left Passage Reader / Right Question Stepper or Review -->
    <div class="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <!-- LEFT PANE: Natural Connected Irish Prose -->
      <div class="lg:col-span-7">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-xl font-bold text-slate-900 dark:text-white">
              {{ passage.title }}
            </h2>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              <template v-if="isReviewUnlocked">
                Review mode active — click any Irish word for grammar &amp;
                Teanglann breakdown (no lookup penalty).
              </template>
              <template v-else-if="isEvidenceSelectionActive">
                Evidence mode — click the exact sentence in the passage that
                proves your answer.
              </template>
              <template v-else>
                Click any unfamiliar Irish word for a contextual gloss (-2 pts).
              </template>
            </p>
          </div>

          <!-- Evidence Mode Click-Collision Prevention Toggle -->
          <div
            v-if="
              !isReviewUnlocked &&
              activeQuestion?.type === 'evidence' &&
              !activeQuestionResult
            "
            class="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
            role="group"
            aria-label="Evidence question click mode"
          >
            <button
              type="button"
              :class="[
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                !lookupModeInEvidence
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
              ]"
              @click="lookupModeInEvidence = false"
            >
              Select Sentence
            </button>
            <button
              type="button"
              :class="[
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                lookupModeInEvidence
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
              ]"
              @click="lookupModeInEvidence = true"
            >
              Lookup Words
            </button>
          </div>

          <!-- Post-Reading Master Translation Toggle -->
          <button
            v-if="isReviewUnlocked"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
            @click="showAllTranslations = !showAllTranslations"
          >
            {{
              showAllTranslations
                ? 'Hide English Translations'
                : 'Show All English Translations'
            }}
          </button>
        </div>

        <!-- Active Word Gloss Callout Strip (During Reading) -->
        <div
          v-if="activeGlossPopup && !isReviewUnlocked"
          class="mb-3 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-sm dark:border-amber-800/70 dark:bg-amber-950/40"
        >
          <div class="flex flex-wrap items-baseline gap-2">
            <strong class="font-bold text-slate-900 dark:text-white">
              {{ activeGlossPopup.token.ga }}
            </strong>
            <span class="text-amber-900 dark:text-amber-200">
              → “{{ activeGlossPopup.token.gloss }}”
            </span>
            <span class="text-xs text-slate-500 dark:text-slate-400">
              (lemma: {{ activeGlossPopup.token.lemma }})
            </span>
          </div>
          <button
            type="button"
            class="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400"
            @click="activeGlossPopup = null"
          >
            Dismiss
          </button>
        </div>

        <!-- Connected Prose Surface -->
        <div
          :class="[
            'rounded-2xl border border-slate-200/90 bg-slate-50/60 p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-950/50',
            passage.format === 'dialogue' || passage.format === 'message'
              ? 'space-y-3.5'
              : 'space-y-2.5',
          ]"
        >
          <div
            v-for="(pSentence, sIdx) in passage.sentences"
            :key="pSentence.id"
            :role="isEvidenceSelectionActive ? 'button' : undefined"
            :tabindex="isEvidenceSelectionActive ? 0 : undefined"
            :class="[
              'rounded-xl px-3 py-2 transition',
              isEvidenceSelectionActive
                ? stagedEvidenceSentenceId === pSentence.id
                  ? 'cursor-pointer bg-emerald-100/90 ring-2 ring-emerald-600 dark:bg-emerald-950/70 dark:ring-emerald-500'
                  : 'cursor-pointer hover:bg-emerald-50/80 hover:ring-1 hover:ring-emerald-400 dark:hover:bg-slate-800/80'
                : highlightedEvidenceSentenceIds.has(pSentence.id)
                  ? 'bg-emerald-100/75 ring-1 ring-emerald-400 dark:bg-emerald-950/50 dark:ring-emerald-700'
                  : '',
            ]"
            @click="handleSentenceContainerClick(pSentence)"
            @keydown.enter.prevent="
              isEvidenceSelectionActive &&
                handleSentenceContainerClick(pSentence)
            "
          >
            <div class="text-base leading-8 text-slate-900 sm:text-[17px] dark:text-slate-100">
              <!-- Evidence sentence number badge when selecting or highlighted -->
              <span
                v-if="
                  isEvidenceSelectionActive ||
                  highlightedEvidenceSentenceIds.has(pSentence.id)
                "
                class="mr-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-emerald-700/15 px-1 text-[11px] font-bold text-emerald-800 align-middle dark:bg-emerald-400/15 dark:text-emerald-300"
              >
                S{{ sIdx + 1 }}
              </span>

              <!-- Speaker label for dialogues / message threads -->
              <span
                v-if="pSentence.speaker"
                class="mr-2 font-bold text-emerald-800 dark:text-emerald-400"
              >
                {{ pSentence.speaker }}:
              </span>

              <!-- Inline Prose Word Tokens -->
              <template
                v-for="(tok, tIdx) in pSentence.tokens"
                :key="`${pSentence.id}-t-${tIdx}`"
              >
                <span class="inline">
                  <ruby
                    v-if="
                      lookedUpTokenKeys.has(tokenKey(pSentence.id, tIdx)) &&
                      !isReviewUnlocked
                    "
                    class="rounded bg-amber-100/70 px-0.5 dark:bg-amber-900/40"
                  >
                    <button
                      type="button"
                      :class="[
                        'inline rounded px-0.5 font-medium text-slate-900 underline decoration-amber-500 decoration-dotted underline-offset-4 dark:text-slate-100',
                        isEvidenceSelectionActive ? 'pointer-events-none' : '',
                      ]"
                      @click="handleWordTokenClick(pSentence, tok, tIdx, $event)"
                    >
                      {{ tok.ga }}
                    </button>
                    <rt
                      class="px-0.5 text-[11px] font-semibold text-amber-800 select-none dark:text-amber-300"
                    >
                      {{ tok.gloss }}
                    </rt>
                  </ruby>

                  <button
                    v-else
                    type="button"
                    :class="[
                      'inline rounded px-0.5 transition',
                      isEvidenceSelectionActive
                        ? 'pointer-events-none'
                        : isReviewUnlocked
                          ? inspectedToken === tok
                            ? 'bg-emerald-700 font-semibold text-white'
                            : 'hover:bg-emerald-100 hover:text-emerald-950 dark:hover:bg-emerald-900/60 dark:hover:text-emerald-200'
                          : 'decoration-slate-300 underline-offset-4 hover:bg-amber-100/60 hover:underline dark:decoration-slate-600 dark:hover:bg-slate-800',
                    ]"
                    @click="handleWordTokenClick(pSentence, tok, tIdx, $event)"
                  >
                    {{ tok.ga }}
                  </button>
                  <span v-if="tok.punctuation" class="select-none">{{
                    tok.punctuation
                  }}</span>
                </span>
                <span v-if="tIdx < pSentence.tokens.length - 1">{{ ' ' }}</span>
              </template>

              <!-- Per-Sentence Translation Toggle in Post-Reading Review -->
              <button
                v-if="isReviewUnlocked"
                type="button"
                class="ml-2 inline-flex items-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-500 align-middle hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                title="Toggle English translation for this sentence"
                @click.stop="toggleSingleSentenceTranslation(pSentence.id)"
              >
                EN
              </button>
            </div>

            <!-- Sentence-by-Sentence English Translation (Post-Reading Review) -->
            <p
              v-if="isSentenceTranslationVisible(pSentence.id)"
              class="mt-1 border-l-2 border-emerald-500/60 pl-2.5 text-sm text-slate-600 italic dark:text-slate-300"
            >
              {{ pSentence.english }}
            </p>
          </div>
        </div>
      </div>

      <!-- RIGHT PANE: Active Comprehension Question OR Post-Reading Review -->
      <div class="lg:sticky lg:top-4 lg:col-span-5">
        <!-- ACTIVE QUESTION STEPPER -->
        <div
          v-if="!isReviewUnlocked && activeQuestion"
          class="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/40"
        >
          <!-- Question Progress Dots -->
          <div class="flex items-center justify-between gap-2">
            <span
              class="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400"
            >
              Question {{ currentQuestionIndex + 1 }} of {{ totalQuestions }}
            </span>

            <div class="flex items-center gap-1.5">
              <span
                v-if="activeQuestion.promptLanguage === 'ga'"
                class="rounded-md bg-emerald-700/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
              >
                Ceist as Gaeilge
              </span>
              <div class="flex items-center gap-1">
                <span
                  v-for="(q, dotIdx) in passage.questions"
                  :key="q.id"
                  :class="[
                    'h-2 w-5 rounded-full transition',
                    questionResults[q.id]
                      ? questionResults[q.id]?.correct
                        ? 'bg-emerald-600'
                        : 'bg-rose-500'
                      : dotIdx === currentQuestionIndex
                        ? 'bg-slate-700 dark:bg-slate-200'
                        : 'bg-slate-200 dark:bg-slate-700',
                  ]"
                />
              </div>
            </div>
          </div>

          <!-- Question Type Badge + Prompt -->
          <div class="mt-3">
            <span
              class="inline-block rounded-md bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {{
                activeQuestion.type === 'mcq'
                  ? 'Multiple Choice'
                  : activeQuestion.type === 'tfnm'
                    ? 'True / False / Not Mentioned'
                    : 'Evidence Highlighting'
              }}
            </span>
            <h3 class="mt-2 text-base font-bold text-slate-900 sm:text-lg dark:text-white">
              {{ activeQuestion.prompt }}
            </h3>
          </div>

          <!-- TYPE 1: Multiple Choice (mcq) -->
          <div
            v-if="activeQuestion.type === 'mcq'"
            class="mt-4 space-y-2.5"
          >
            <button
              v-for="(option, optIdx) in activeQuestion.options"
              :key="`${activeQuestion.id}-opt-${optIdx}`"
              type="button"
              :disabled="Boolean(activeQuestionResult)"
              :class="[
                'flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-sm font-medium transition',
                activeQuestionResult
                  ? optIdx === activeQuestion.correctOptionIndex
                    ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : userSelections[activeQuestion.id]?.mcqIndex === optIdx
                      ? 'border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-200'
                      : 'border-slate-200 bg-white/50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-emerald-500',
              ]"
              @click="submitMcqOption(optIdx)"
            >
              <span
                class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              >
                {{ optIdx + 1 }}
              </span>
              <span>{{ option }}</span>
            </button>
          </div>

          <!-- TYPE 2: True / False / Not Mentioned (tfnm) -->
          <div
            v-else-if="activeQuestion.type === 'tfnm'"
            class="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-1"
          >
            <button
              v-for="choice in TFNM_OPTIONS"
              :key="choice.value"
              type="button"
              :disabled="Boolean(activeQuestionResult)"
              :class="[
                'flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold transition',
                activeQuestionResult
                  ? choice.value === activeQuestion.correctAnswer
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : userSelections[activeQuestion.id]?.tfnm === choice.value
                      ? 'border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-200'
                      : 'border-slate-200 bg-white/50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-emerald-500',
              ]"
              @click="submitTfnmAnswer(choice.value)"
            >
              <span>
                {{
                  activeQuestion.promptLanguage === 'ga'
                    ? `${choice.gaLabel} (${choice.label})`
                    : choice.label
                }}
              </span>
            </button>
          </div>

          <!-- TYPE 3: Evidence Highlighting (evidence) -->
          <div v-else class="mt-4 space-y-3">
            <div
              v-if="!activeQuestionResult"
              class="rounded-xl border border-dashed border-slate-300 bg-white p-3.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <template v-if="lookupModeInEvidence">
                <p class="font-medium text-amber-800 dark:text-amber-300">
                  Word Lookup Mode is active. Click any word in the passage to
                  peek at its gloss, then switch back to
                  <button
                    type="button"
                    class="font-bold underline"
                    @click="lookupModeInEvidence = false"
                  >
                    Select Sentence
                  </button>
                  to choose your proving sentence.
                </p>
              </template>
              <template v-else-if="stagedSentenceObject">
                <div class="text-xs font-semibold text-emerald-700 uppercase dark:text-emerald-400">
                  Selected Evidence Sentence:
                </div>
                <p class="mt-1 font-medium text-slate-900 dark:text-slate-100">
                  “{{ stagedSentenceObject.irish }}”
                </p>
              </template>
              <template v-else>
                <p class="text-slate-500 dark:text-slate-400">
                  Click the proving sentence directly in the Irish passage on
                  the left (or above on mobile), then confirm below.
                </p>
              </template>
            </div>

            <button
              v-if="!activeQuestionResult"
              type="button"
              :disabled="!stagedEvidenceSentenceId"
              class="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              @click="confirmEvidenceSentence"
            >
              Confirm Sentence
            </button>
          </div>

          <!-- Per-Question Immediate Feedback -->
          <div
            v-if="activeQuestionResult"
            :class="[
              'mt-4 rounded-xl border p-3.5 text-sm',
              activeQuestionResult.correct
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100'
                : 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-100',
            ]"
          >
            <div class="flex items-center justify-between font-bold">
              <span>
                {{
                  activeQuestionResult.correct
                    ? '✓ Correct! (+20 base pts)'
                    : '✕ Incorrect'
                }}
              </span>
              <span
                v-if="activeQuestionResult.evidenceSentenceIds.length > 0"
                class="text-xs font-medium opacity-80"
              >
                Evidence highlighted in passage
              </span>
            </div>
            <p class="mt-1.5 text-sm leading-relaxed opacity-95">
              {{ activeQuestionResult.explanation }}
            </p>

            <button
              type="button"
              class="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              @click="advanceQuestionOrFinish"
            >
              <span>
                {{
                  currentQuestionIndex + 1 < totalQuestions
                    ? 'Next Question →'
                    : 'Complete Passage & Unlock Review →'
                }}
              </span>
            </button>
          </div>
        </div>

        <!-- POST-READING TRANSLATION & GRAMMAR REVIEW PANE -->
        <div
          v-else
          class="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5 dark:border-emerald-800/70 dark:bg-emerald-950/25"
        >
          <div class="flex items-center justify-between">
            <div>
              <span
                class="text-xs font-bold tracking-wide text-emerald-800 uppercase dark:text-emerald-400"
              >
                Translation &amp; Grammar Review
              </span>
              <h3 class="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                Passage Completed!
              </h3>
            </div>
            <span
              class="rounded-xl bg-emerald-700 px-3 py-1.5 text-base font-bold text-white tabular-nums"
            >
              +{{ finalScoreBreakdown.totalScore }} pts
            </span>
          </div>

          <!-- Score Breakdown Mini-Table -->
          <dl
            class="space-y-1.5 rounded-xl bg-white/90 p-3.5 text-xs sm:text-sm dark:bg-slate-900/80"
          >
            <div class="flex justify-between">
              <dt class="text-slate-600 dark:text-slate-400">
                Correct Questions ({{ finalScoreBreakdown.correctCount }} /
                {{ finalScoreBreakdown.totalQuestions }})
              </dt>
              <dd class="font-semibold text-slate-900 tabular-nums dark:text-white">
                +{{ finalScoreBreakdown.basePoints }} pts
              </dd>
            </div>
            <div
              v-if="finalScoreBreakdown.uniqueLookups > 0"
              class="flex justify-between"
            >
              <dt class="text-slate-600 dark:text-slate-400">
                Word Lookups ({{ finalScoreBreakdown.uniqueLookups }} unique,
                floored at 5 pts/correct)
              </dt>
              <dd class="font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                -{{ finalScoreBreakdown.lookupDeduction }} pts
              </dd>
            </div>
            <div
              v-if="finalScoreBreakdown.zeroLookupBonus > 0"
              class="flex justify-between"
            >
              <dt class="font-medium text-emerald-800 dark:text-emerald-400">
                Zero-Lookup Perfect Bonus
              </dt>
              <dd class="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                +{{ finalScoreBreakdown.zeroLookupBonus }} pts
              </dd>
            </div>
          </dl>

          <!-- Shared Grammar & Mutation Inspector -->
          <TokenInspector
            :token="inspectedToken"
            @close="inspectedToken = null"
          />

          <p
            v-if="!inspectedToken"
            class="rounded-xl border border-dashed border-emerald-300/80 bg-white/60 p-3 text-xs text-slate-600 dark:border-emerald-800 dark:bg-slate-900/50 dark:text-slate-300"
          >
            Click any Irish word in the passage to inspect its base lemma,
            contextual gloss, grammar/mutation notes, and Teanglann.ie link.
          </p>

          <button
            type="button"
            class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            @click="emit('advance')"
          >
            <span>Next Passage</span>
            <kbd
              class="rounded bg-emerald-800/80 px-1.5 py-0.5 font-mono text-[11px] text-emerald-100 dark:bg-emerald-700"
            >
              ↵
            </kbd>
          </button>
        </div>
      </div>
    </div>
  </article>
</template>
