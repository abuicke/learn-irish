<script setup lang="ts">
import { computed, ref } from 'vue';
import type {
  AppBackupData,
  LemmaStruggle,
  LoadedDeck,
  ScoreStats,
  SrsRecord,
} from '../types/irish';
import { getQueueCounts } from '../lib/srs';
import { parseAndValidateBackup } from '../lib/storage';

const props = defineProps<{
  open: boolean;
  stats: ScoreStats;
  srsMap: Record<string, SrsRecord>;
  struggles: Record<string, LemmaStruggle>;
  loadedDecks: LoadedDeck[];
  exportPayloadFactory: () => AppBackupData;
}>();

const emit = defineEmits<{
  close: [];
  restoreBackup: [data: AppBackupData];
  resetSessionScore: [];
}>();

const backupFeedback = ref<{ type: 'success' | 'error'; message: string } | null>(
  null
);

const topStruggledLemmas = computed(() => {
  return Object.values(props.struggles)
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || b.lastSeenAt - a.lastSeenAt)
    .slice(0, 25);
});

const deckMasteryRows = computed(() => {
  const now = Date.now();
  return props.loadedDecks.map((entry) => {
    const sentenceCounts = getQueueCounts(
      entry.deck.sentences,
      props.srsMap,
      now
    );
    const passageCounts = getQueueCounts(
      entry.deck.passages ?? [],
      props.srsMap,
      now
    );
    const reviewedSentences = sentenceCounts.total - sentenceCounts.unseen;
    const reviewedPassages = passageCounts.total - passageCounts.unseen;

    return {
      id: entry.deck.metadata.id,
      difficulty: entry.deck.metadata.difficulty,
      topic: entry.deck.metadata.topic,
      enabled: entry.enabled,
      sentenceCounts,
      passageCounts,
      reviewedSentences,
      reviewedPassages,
    };
  });
});

const totalDueItems = computed(() =>
  deckMasteryRows.value.reduce(
    (sum, r) => sum + r.sentenceCounts.due + r.passageCounts.due,
    0
  )
);

const totalMasteredItems = computed(() =>
  deckMasteryRows.value.reduce(
    (sum, r) => sum + r.sentenceCounts.mastered + r.passageCounts.mastered,
    0
  )
);

function teanglannLink(lemma: string): string {
  return `https://www.teanglann.ie/en/fgb/${encodeURIComponent(lemma.trim())}`;
}

function handleExportBackup() {
  const payload = props.exportPayloadFactory();
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `irish-trainer-backup-${dateStamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  backupFeedback.value = {
    type: 'success',
    message: 'Exported full progress, SRS history, struggles, and imported decks.',
  };
}

async function handleImportBackup(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  const text = await file.text();
  const validated = parseAndValidateBackup(text);
  if (!validated.valid) {
    backupFeedback.value = {
      type: 'error',
      message: validated.error,
    };
    return;
  }

  emit('restoreBackup', validated.data);
  backupFeedback.value = {
    type: 'success',
    message: 'Progress backup restored successfully!',
  };
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-drawer-title"
    >
      <div
        class="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
        @click="emit('close')"
      />

      <aside
        class="relative z-10 flex h-full w-full max-w-lg flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <!-- Drawer Header -->
        <div
          class="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800"
        >
          <div>
            <h2
              id="progress-drawer-title"
              class="text-lg font-bold text-slate-900 dark:text-white"
            >
              Progress &amp; Tricky Words
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Spaced repetition mastery, word struggles &amp; JSON backup
            </p>
          </div>

          <button
            type="button"
            class="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close drawer"
            @click="emit('close')"
          >
            <svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path
                fill-rule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clip-rule="evenodd"
              />
            </svg>
          </button>
        </div>

        <!-- Drawer Body -->
        <div class="flex-1 space-y-6 overflow-y-auto p-6">
          <!-- Overall Summary Grid -->
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <div class="text-xs text-slate-500 dark:text-slate-400">Total Points</div>
              <div class="mt-0.5 text-xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {{ stats.totalPoints }}
              </div>
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Session</span>
                <button
                  v-if="stats.sessionScore > 0"
                  type="button"
                  class="text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                  @click="emit('resetSessionScore')"
                >
                  Reset
                </button>
              </div>
              <div class="mt-0.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {{ stats.sessionScore }}
              </div>
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <div class="text-xs text-slate-500 dark:text-slate-400">
                Streak (Best {{ stats.bestStreak }})
              </div>
              <div class="mt-0.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {{ stats.currentStreak }}
              </div>
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <div class="text-xs text-slate-500 dark:text-slate-400">Due Now</div>
              <div class="mt-0.5 text-xl font-bold text-amber-700 tabular-nums dark:text-amber-400">
                {{ totalDueItems }}
              </div>
            </div>

            <div class="col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:col-span-2 dark:border-slate-800 dark:bg-slate-800/60">
              <div class="text-xs text-slate-500 dark:text-slate-400">
                Mastered Items (SRS ≥ 7d interval)
              </div>
              <div class="mt-0.5 text-xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {{ totalMasteredItems }}
              </div>
            </div>
          </div>

          <!-- Mastery Breakdown per Difficulty / Topic -->
          <section>
            <h3
              class="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400"
            >
              Mastery by Difficulty &amp; Topic
            </h3>

            <div class="mt-2.5 space-y-3">
              <div
                v-for="row in deckMasteryRows"
                :key="row.id"
                class="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span
                      class="rounded bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white"
                    >
                      {{ row.difficulty }}
                    </span>
                    <span class="text-sm font-bold text-slate-900 dark:text-white">
                      {{ row.topic }}
                    </span>
                  </div>
                  <span
                    v-if="row.sentenceCounts.due + row.passageCounts.due > 0"
                    class="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-300"
                  >
                    {{ row.sentenceCounts.due + row.passageCounts.due }} due
                  </span>
                </div>

                <!-- Sentences Progress -->
                <div v-if="row.sentenceCounts.total > 0" class="mt-2.5">
                  <div class="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Sentences</span>
                    <span class="tabular-nums">
                      {{ row.reviewedSentences }}/{{ row.sentenceCounts.total }}
                      practiced · {{ row.sentenceCounts.mastered }} mastered
                    </span>
                  </div>
                  <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      class="h-full rounded-full bg-emerald-600 transition-all"
                      :style="{
                        width: `${Math.round((row.reviewedSentences / row.sentenceCounts.total) * 100)}%`,
                      }"
                    />
                  </div>
                </div>

                <!-- Reading Passages Progress -->
                <div v-if="row.passageCounts.total > 0" class="mt-2.5">
                  <div class="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Reading Passages</span>
                    <span class="tabular-nums">
                      {{ row.reviewedPassages }}/{{ row.passageCounts.total }}
                      completed · {{ row.passageCounts.mastered }} mastered
                    </span>
                  </div>
                  <div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      class="h-full rounded-full bg-emerald-500 transition-all"
                      :style="{
                        width: `${Math.round((row.reviewedPassages / row.passageCounts.total) * 100)}%`,
                      }"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- Tricky Words (Unified Word-Level Struggle Tracking) -->
          <section>
            <h3
              class="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400"
            >
              Tricky Words (Glossed or Missed Lemmas)
            </h3>

            <div
              v-if="topStruggledLemmas.length === 0"
              class="mt-2.5 rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400"
            >
              No tricky lemmas logged yet. Words you peek at in Mode A / Reading
              mode or miss in sentences will appear here with direct Teanglann
              dictionary links.
            </div>

            <div
              v-else
              class="mt-2.5 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800"
            >
              <div
                v-for="item in topStruggledLemmas"
                :key="item.lemma"
                class="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <div class="min-w-0">
                  <div class="flex items-baseline gap-2">
                    <strong class="font-bold text-slate-900 dark:text-white">
                      {{ item.lemma }}
                    </strong>
                    <span class="truncate text-xs text-slate-500 dark:text-slate-400">
                      (e.g. “{{ item.surfaceSample }}” → {{ item.glossSample }})
                    </span>
                  </div>
                </div>

                <div class="flex shrink-0 items-center gap-2.5">
                  <span
                    class="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900 tabular-nums dark:bg-amber-900/50 dark:text-amber-300"
                  >
                    {{ item.count }}×
                  </span>
                  <a
                    :href="teanglannLink(item.lemma)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    Teanglann ↗
                  </a>
                </div>
              </div>
            </div>
          </section>

          <!-- Backup & Restore -->
          <section
            class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
          >
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">
              Backup &amp; Restore Progress
            </h3>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Export or restore your SRS schedule, scores, tricky words, and
              imported JSON decks.
            </p>

            <div
              v-if="backupFeedback"
              :class="[
                'mt-2.5 rounded-lg px-3 py-2 text-xs font-medium',
                backupFeedback.type === 'success'
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                  : 'bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-200',
              ]"
            >
              {{ backupFeedback.message }}
            </div>

            <div class="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                class="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                @click="handleExportBackup"
              >
                Export Progress JSON
              </button>

              <label
                class="inline-flex cursor-pointer items-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Import Progress JSON</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  class="sr-only"
                  @change="handleImportBackup"
                />
              </label>
            </div>
          </section>
        </div>
      </aside>
    </div>
  </Teleport>
</template>
