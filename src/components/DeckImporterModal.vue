<script setup lang="ts">
import { computed, ref } from 'vue';
import type { DeckFile, LoadedDeck } from '../types/irish';
import {
  DECK_NAMING_RULE_NOTE,
  expectedDeckFilename,
  getDeckSchemaClipboardText,
  validateDeckCollectionUniqueness,
  validateDeckFile,
} from '../lib/deckSchema';

const props = defineProps<{
  open: boolean;
  loadedDecks: LoadedDeck[];
}>();

const emit = defineEmits<{
  close: [];
  importDecks: [entries: Array<{ filename: string; deck: DeckFile }>];
  toggleDeck: [deckId: string, enabled: boolean];
  deleteImportedDeck: [deckId: string];
}>();

interface StagedDeck {
  filename: string;
  deck: DeckFile;
}

const isDragging = ref(false);
const rawJsonText = ref('');
const pasteFilename = ref('');
const validationErrors = ref<string[]>([]);
const stagedDecks = ref<StagedDeck[]>([]);
const copiedSchema = ref(false);
const importSuccessMessage = ref('');

const existingEntries = computed(() =>
  props.loadedDecks.map((d) => ({ filename: d.filename, deck: d.deck }))
);

function clearMessages() {
  validationErrors.value = [];
  importSuccessMessage.value = '';
}

function stageValidatedCandidates(
  candidates: Array<{ rawText: string; filename?: string }>
) {
  clearMessages();
  const nextErrors: string[] = [];
  const parsedBatch: StagedDeck[] = [];

  for (const item of candidates) {
    const cleaned = item.rawText
      .replace(/^\s*\/\/.*$/gm, '')
      .trim();
    if (!cleaned) continue;

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(cleaned);
    } catch {
      nextErrors.push(
        `${item.filename ? `${item.filename}: ` : ''}Invalid JSON syntax.`
      );
      continue;
    }

    const res = validateDeckFile(parsedJson, item.filename);
    if (!res.valid) {
      for (const err of res.errors) {
        nextErrors.push(`${item.filename ? `${item.filename} — ` : ''}${err}`);
      }
      continue;
    }

    const finalFilename =
      item.filename ?? expectedDeckFilename(res.deck.metadata);
    parsedBatch.push({
      filename: finalFilename,
      deck: res.deck,
    });
  }

  if (parsedBatch.length > 0) {
    const combined = [
      ...existingEntries.value,
      ...stagedDecks.value,
      ...parsedBatch,
    ];
    const uniqueness = validateDeckCollectionUniqueness(combined);
    if (!uniqueness.valid) {
      nextErrors.push(...uniqueness.errors);
    } else {
      stagedDecks.value = [...stagedDecks.value, ...parsedBatch];
    }
  }

  validationErrors.value = nextErrors;
}

async function processFiles(fileList: FileList | null) {
  if (!fileList || fileList.length === 0) return;
  const candidates: Array<{ rawText: string; filename: string }> = [];

  for (const file of Array.from(fileList)) {
    const text = await file.text();
    candidates.push({
      rawText: text,
      filename: file.name,
    });
  }

  stageValidatedCandidates(candidates);
}

function handleDrop(event: DragEvent) {
  isDragging.value = false;
  processFiles(event.dataTransfer?.files ?? null);
}

function handleFileInput(event: Event) {
  const input = event.target as HTMLInputElement;
  processFiles(input.files);
  input.value = '';
}

function handleValidatePaste() {
  if (!rawJsonText.value.trim()) return;
  const trimmedName = pasteFilename.value.trim();
  stageValidatedCandidates([
    {
      rawText: rawJsonText.value,
      filename: trimmedName ? trimmedName : undefined,
    },
  ]);
  if (validationErrors.value.length === 0) {
    rawJsonText.value = '';
    pasteFilename.value = '';
  }
}

function removeStaged(index: number) {
  stagedDecks.value = stagedDecks.value.filter((_, idx) => idx !== index);
}

function confirmSaveStaged() {
  if (stagedDecks.value.length === 0) return;
  const count = stagedDecks.value.length;
  emit('importDecks', [...stagedDecks.value]);
  stagedDecks.value = [];
  validationErrors.value = [];
  importSuccessMessage.value = `Successfully imported ${count} ${count === 1 ? 'deck' : 'decks'} into browser storage.`;
}

async function copySchemaToClipboard() {
  const header = `// Filename rule: ${DECK_NAMING_RULE_NOTE}\n`;
  const text = `${header}${getDeckSchemaClipboardText()}`;
  try {
    await navigator.clipboard.writeText(text);
    copiedSchema.value = true;
    setTimeout(() => {
      copiedSchema.value = false;
    }, 2400);
  } catch {
    rawJsonText.value = getDeckSchemaClipboardText();
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deck-modal-title"
    >
      <!-- Backdrop -->
      <div
        class="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        @click="emit('close')"
      />

      <!-- Modal Content -->
      <div
        class="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <!-- Header -->
        <div
          class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800"
        >
          <div>
            <h2
              id="deck-modal-title"
              class="text-lg font-bold text-slate-900 dark:text-white"
            >
              Deck Manager &amp; JSON Importer
            </h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Naming contract:
              <code class="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-slate-800">
                &lt;difficulty&gt;-&lt;topicSlug&gt;.json
              </code>
            </p>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              @click="copySchemaToClipboard"
            >
              <span>{{
                copiedSchema ? '✓ Schema Copied!' : 'Copy Deck Schema'
              }}</span>
            </button>

            <button
              type="button"
              class="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Close modal"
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
        </div>

        <!-- Scrollable Body -->
        <div class="space-y-6 overflow-y-auto p-6">
          <!-- Success Banner -->
          <div
            v-if="importSuccessMessage"
            class="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            {{ importSuccessMessage }}
          </div>

          <!-- Validation Errors -->
          <div
            v-if="validationErrors.length > 0"
            class="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <div class="font-bold">Deck Validation Failed:</div>
            <ul class="mt-1.5 list-disc space-y-1 pl-5 text-xs">
              <li v-for="(err, idx) in validationErrors" :key="idx">
                {{ err }}
              </li>
            </ul>
          </div>

          <!-- Drag & Drop Zone -->
          <div
            :class="[
              'rounded-2xl border-2 border-dashed p-6 text-center transition',
              isDragging
                ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
                : 'border-slate-300 bg-slate-50/60 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-950/40',
            ]"
            @dragover.prevent="isDragging = true"
            @dragleave.prevent="isDragging = false"
            @drop.prevent="handleDrop"
          >
            <p class="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Drag &amp; drop one or more
              <code class="font-mono text-emerald-700 dark:text-emerald-400"
                >&lt;difficulty&gt;-&lt;topicSlug&gt;.json</code
              >
              files here
            </p>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Validates schema, token arrays, passage references, ID uniqueness,
              and filename parity.
            </p>
            <label
              class="mt-3 inline-flex cursor-pointer items-center rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <span>Choose JSON File(s)</span>
              <input
                type="file"
                accept=".json,application/json"
                multiple
                class="sr-only"
                @change="handleFileInput"
              />
            </label>
          </div>

          <!-- Raw JSON Paste -->
          <details
            class="rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-950/30"
          >
            <summary
              class="cursor-pointer text-sm font-semibold text-slate-800 select-none dark:text-slate-200"
            >
              Or Paste Raw Deck JSON
            </summary>
            <div class="mt-3 space-y-3">
              <div>
                <label
                  for="paste-filename"
                  class="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Optional Filename (to verify
                  <code>&lt;difficulty&gt;-&lt;topicSlug&gt;.json</code> parity)
                </label>
                <input
                  id="paste-filename"
                  v-model="pasteFilename"
                  type="text"
                  placeholder="e.g. a1-food-and-drink.json"
                  class="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <textarea
                v-model="rawJsonText"
                rows="5"
                placeholder='{"version": 1, "metadata": { ... }, "sentences": [ ... ]}'
                class="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                :disabled="!rawJsonText.trim()"
                class="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-900 disabled:opacity-40 dark:bg-slate-700 dark:hover:bg-slate-600"
                @click="handleValidatePaste"
              >
                Validate &amp; Preview Pasted JSON
              </button>
            </div>
          </details>

          <!-- Staged Deck Preview Panel -->
          <div
            v-if="stagedDecks.length > 0"
            class="rounded-2xl border border-emerald-300 bg-emerald-50/60 p-4 dark:border-emerald-800 dark:bg-emerald-950/35"
          >
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                Validated Preview ({{ stagedDecks.length }} ready to save)
              </h3>
              <button
                type="button"
                class="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                @click="confirmSaveStaged"
              >
                Save to Browser Library
              </button>
            </div>

            <div class="mt-3 space-y-2">
              <div
                v-for="(item, idx) in stagedDecks"
                :key="item.deck.metadata.id"
                class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 text-xs shadow-2xs dark:bg-slate-900"
              >
                <div>
                  <div class="flex items-center gap-2">
                    <span
                      class="rounded bg-emerald-700 px-2 py-0.5 font-bold text-white"
                    >
                      {{ item.deck.metadata.difficulty }}
                    </span>
                    <strong class="text-sm text-slate-900 dark:text-white">
                      {{ item.deck.metadata.topic }}
                    </strong>
                    <span class="text-slate-500 dark:text-slate-400">
                      ({{ item.deck.metadata.dialect }})
                    </span>
                  </div>
                  <div class="mt-1 text-slate-500 dark:text-slate-400">
                    <code>{{ item.filename }}</code> ·
                    {{ item.deck.sentences.length }} sentences ·
                    {{ item.deck.passages?.length ?? 0 }} reading passages
                  </div>
                </div>
                <button
                  type="button"
                  class="text-rose-600 hover:underline dark:text-rose-400"
                  @click="removeStaged(idx)"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>

          <!-- Active Loaded Decks Manager -->
          <div>
            <h3
              class="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400"
            >
              Loaded Decks ({{ loadedDecks.length }})
            </h3>

            <div class="mt-2.5 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              <div
                v-for="entry in loadedDecks"
                :key="entry.deck.metadata.id"
                class="flex flex-wrap items-center justify-between gap-3 p-3.5"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      class="rounded-md bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white"
                    >
                      {{ entry.deck.metadata.difficulty }}
                    </span>
                    <span class="text-sm font-bold text-slate-900 dark:text-white">
                      {{ entry.deck.metadata.topic }}
                    </span>
                    <span
                      :class="[
                        'rounded-md px-2 py-0.5 text-[11px] font-semibold',
                        entry.source === 'builtin'
                          ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-300',
                      ]"
                    >
                      {{ entry.source === 'builtin' ? 'Built-in' : 'Imported' }}
                    </span>
                  </div>
                  <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <code class="font-mono">{{ entry.filename }}</code> ·
                    {{ entry.deck.sentences.length }} sentences ·
                    {{ entry.deck.passages?.length ?? 0 }} passages ·
                    {{ entry.deck.metadata.dialect }}
                  </p>
                </div>

                <div class="flex items-center gap-3">
                  <label
                    class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 select-none dark:text-slate-300"
                  >
                    <input
                      type="checkbox"
                      :checked="entry.enabled"
                      class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      @change="
                        emit(
                          'toggleDeck',
                          entry.deck.metadata.id,
                          ($event.target as HTMLInputElement).checked
                        )
                      "
                    />
                    <span>{{ entry.enabled ? 'Enabled' : 'Off' }}</span>
                  </label>

                  <button
                    v-if="entry.source === 'imported'"
                    type="button"
                    class="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    @click="emit('deleteImportedDeck', entry.deck.metadata.id)"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
