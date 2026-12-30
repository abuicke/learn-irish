<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import {
  FADA_CHARS,
  applyApostropheShorthand,
  insertAtCursor,
} from '../lib/fadaInput';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    placeholder?: string;
    disabled?: boolean;
    showFadaBar?: boolean;
    apostropheFada?: boolean;
    focusTrigger?: string | number;
    inputLabel?: string;
  }>(),
  {
    placeholder: 'Type your translation...',
    disabled: false,
    showFadaBar: false,
    apostropheFada: true,
    focusTrigger: '',
    inputLabel: 'Translation answer',
  }
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'update:apostropheFada': [enabled: boolean];
  submit: [];
}>();

const inputRef = ref<HTMLInputElement | null>(null);

function focusInput() {
  nextTick(() => {
    if (!props.disabled && inputRef.value) {
      inputRef.value.focus();
    }
  });
}

onMounted(() => {
  focusInput();
});

watch(
  () => props.focusTrigger,
  () => {
    focusInput();
  }
);

watch(
  () => props.disabled,
  (isDisabled) => {
    if (isDisabled && inputRef.value) {
      inputRef.value.blur();
    }
  }
);

function handleInput(event: Event) {
  const el = event.target as HTMLInputElement;
  const rawValue = el.value;
  const cursor = el.selectionStart ?? rawValue.length;

  if (props.showFadaBar && props.apostropheFada) {
    const converted = applyApostropheShorthand(rawValue, cursor);
    emit('update:modelValue', converted.value);
    if (converted.replaced) {
      nextTick(() => {
        if (inputRef.value) {
          inputRef.value.value = converted.value;
          inputRef.value.setSelectionRange(
            converted.cursorIndex,
            converted.cursorIndex
          );
        }
      });
    }
    return;
  }

  emit('update:modelValue', rawValue);
}

function handleQuickInsert(char: string) {
  if (props.disabled) return;
  const el = inputRef.value;
  const current = props.modelValue;
  const start = el?.selectionStart ?? current.length;
  const end = el?.selectionEnd ?? start;

  const result = insertAtCursor(current, start, end, char);
  emit('update:modelValue', result.value);

  nextTick(() => {
    if (inputRef.value) {
      inputRef.value.focus();
      inputRef.value.setSelectionRange(result.cursorIndex, result.cursorIndex);
    }
  });
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    event.stopPropagation();
    emit('submit');
  }
}

defineExpose({
  focusInput,
});
</script>

<template>
  <div class="space-y-2.5">
    <div class="relative">
      <label class="sr-only" for="trainer-answer-input">{{ inputLabel }}</label>
      <input
        id="trainer-answer-input"
        ref="inputRef"
        type="text"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        class="w-full rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-base font-medium text-slate-900 shadow-xs transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/25 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
        @input="handleInput"
        @keydown="handleKeydown"
      />
    </div>

    <div
      v-if="showFadaBar"
      class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-100/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Quick-insert Irish fada characters">
        <span class="mr-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
          Fadas:
        </span>
        <button
          v-for="ch in FADA_CHARS"
          :key="ch"
          type="button"
          :disabled="disabled"
          class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 shadow-2xs transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800 active:scale-95 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300"
          :title="`Insert ${ch}`"
          @mousedown.prevent
          @click="handleQuickInsert(ch)"
        >
          {{ ch }}
        </button>
      </div>

      <label
        class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 select-none dark:text-slate-300"
      >
        <input
          type="checkbox"
          :checked="apostropheFada"
          class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-800"
          @change="
            emit(
              'update:apostropheFada',
              ($event.target as HTMLInputElement).checked
            )
          "
        />
        <span>
          Apostrophe Fada Shorthand
          <code class="rounded bg-slate-200/80 px-1 py-0.5 text-[11px] dark:bg-slate-800">
            a' → á
          </code>
        </span>
      </label>
    </div>
  </div>
</template>
