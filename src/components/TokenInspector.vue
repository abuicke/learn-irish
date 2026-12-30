<script setup lang="ts">
import { computed } from 'vue';
import type { IrishToken } from '../types/irish';

const props = defineProps<{
  token: IrishToken | null;
}>();

const emit = defineEmits<{
  close: [];
}>();

const teanglannUrl = computed(() => {
  if (!props.token) return '#';
  return `https://www.teanglann.ie/en/fgb/${encodeURIComponent(props.token.lemma.trim())}`;
});
</script>

<template>
  <div
    v-if="token"
    class="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm transition-all dark:border-emerald-800/70 dark:bg-emerald-950/40"
    role="region"
    aria-label="Grammar and Mutation Inspector"
  >
    <div class="flex items-start justify-between gap-3">
      <div>
        <span
          class="inline-flex items-center gap-1.5 rounded-md bg-emerald-700/10 px-2 py-0.5 text-xs font-semibold tracking-wide text-emerald-800 uppercase dark:bg-emerald-400/15 dark:text-emerald-300"
        >
          Grammar &amp; Mutation Inspector
        </span>
        <div class="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h4 class="text-xl font-bold text-slate-900 dark:text-white">
            {{ token.ga }}
          </h4>
          <span class="text-sm font-medium text-emerald-800 dark:text-emerald-300">
            “{{ token.gloss }}”
          </span>
        </div>
      </div>

      <button
        type="button"
        class="rounded-lg p-1.5 text-slate-500 hover:bg-emerald-200/50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-emerald-900/50 dark:hover:text-slate-100"
        aria-label="Close token inspector"
        @click="emit('close')"
      >
        <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
          <path
            fill-rule="evenodd"
            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
            clip-rule="evenodd"
          />
        </svg>
      </button>
    </div>

    <dl class="mt-3 grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
      <div class="rounded-lg bg-white/80 px-3 py-2 dark:bg-slate-900/70">
        <dt class="text-xs font-medium text-slate-500 dark:text-slate-400">
          Dictionary Base Form (Lemma)
        </dt>
        <dd class="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
          {{ token.lemma }}
        </dd>
      </div>

      <div class="rounded-lg bg-white/80 px-3 py-2 dark:bg-slate-900/70">
        <dt class="text-xs font-medium text-slate-500 dark:text-slate-400">
          Dictionary Lookup
        </dt>
        <dd class="mt-0.5">
          <a
            :href="teanglannUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 font-semibold text-emerald-700 underline decoration-emerald-500/50 underline-offset-2 hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            Look up “{{ token.lemma }}” on Teanglann.ie
            <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path
                d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z"
              />
              <path
                d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z"
              />
            </svg>
          </a>
        </dd>
      </div>
    </dl>

    <div class="mt-2.5 rounded-lg bg-white/80 px-3 py-2 text-sm dark:bg-slate-900/70">
      <div class="text-xs font-medium text-slate-500 dark:text-slate-400">
        Grammar &amp; Mutation Note
      </div>
      <p class="mt-0.5 text-slate-800 dark:text-slate-200">
        {{
          token.note ||
          'Unmutated form in this context. Compare surface form with the base lemma on Teanglann.'
        }}
      </p>
    </div>
  </div>
</template>
