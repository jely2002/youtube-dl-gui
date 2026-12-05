<template>
  <dialog
    ref="dialog"
    class="modal"
    :aria-labelledby="`${fieldId}-title`"
    :aria-describedby="`${fieldId}-hint`"
    @close="emit('close')"
  >
    <form class="modal-box max-w-md" @submit.prevent="apply">
      <h2 :id="`${fieldId}-title`" class="text-lg font-semibold">{{ t('media.card.trim.title') }}</h2>
      <p :id="`${fieldId}-hint`" class="mt-1 text-sm text-base-content/70">
        {{ t('media.card.trim.hint', bounds) }}
      </p>
      <div class="mt-4 grid grid-cols-2 gap-3">
        <div v-for="field in fields" :key="field.key">
          <label :for="`${fieldId}-${field.key}`" class="mb-1 block font-semibold">
            {{ t(field.label) }}
          </label>
          <input
            :id="`${fieldId}-${field.key}`"
            v-model="draft[field.key]"
            type="text"
            class="input w-full"
            :class="{ 'input-error': errors[field.key] }"
            :autofocus="field.key === 'start'"
            :aria-invalid="!!errors[field.key]"
            :aria-describedby="errors[field.key] ? `${fieldId}-${field.key}-error` : undefined"
            @blur="normalizeField(field.key)"
          />
          <p v-if="errors[field.key]" :id="`${fieldId}-${field.key}-error`" class="mt-1 text-sm text-error">
            {{ t(`settings.output.partialDownload.errors.${errors[field.key]}`) }}
          </p>
          <button
            v-if="linkTimestamp"
            type="button"
            class="btn btn-accent btn-outline btn-xs mt-2"
            :disabled="!canUseLinkTimestamp(field.key, linkTimestamp)"
            @click="draft[field.key] = linkTimestamp"
          >
            {{ t(field.linkLabel, { timestamp: linkTimestamp }) }}
          </button>
        </div>
      </div>
      <p v-if="isFullRange" class="mt-2 text-sm text-base-content/70">
        {{ t('media.card.trim.fullRange') }}
      </p>
      <label class="mt-4 flex items-center gap-2 text-sm">
        <input v-model="includeTimestamps" type="checkbox" class="checkbox checkbox-sm" />
        {{ t('media.card.trim.includeTimestamps') }}
      </label>
      <div class="modal-action">
        <button type="button" class="btn btn-soft" @click="dialog?.close()">{{ t('media.card.trim.cancel') }}</button>
        <button type="submit" class="btn btn-primary" :disabled="!validSection">{{ t('media.card.trim.apply') }}</button>
      </div>
    </form>
  </dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useId, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  createDefaultSection,
  formatSecondsAsClock,
  isDefaultTimeRange,
  normalizeTimestampInput,
  normalizeValidSection,
  validateSelection,
} from '../../helpers/partialDownload';
import { getYouTubeTimestamp } from '../../helpers/url';
import type { Section } from '../../tauri/types/media';

const props = defineProps<{
  groupId: string;
  sourceUrl: string;
  durationSeconds: number;
  section?: Section;
}>();
const emit = defineEmits<{
  close: [];
  apply: [section: Section, includeTimestamps: boolean];
}>();
const { t } = useI18n();
const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const fieldId = useId();
const fields = [
  { key: 'start', label: 'settings.output.partialDownload.startAt', linkLabel: 'media.card.trim.useAsStart' },
  { key: 'end', label: 'settings.output.partialDownload.stopAt', linkLabel: 'media.card.trim.useAsEnd' },
] as const;
const bounds = computed(() => createDefaultSection(props.groupId, props.durationSeconds));
const draft = ref<Section>({ ...(props.section ?? bounds.value) });
const includeTimestamps = ref(true);
const linkTimestamp = computed(() => {
  const seconds = getYouTubeTimestamp(props.sourceUrl);
  return seconds !== undefined && seconds <= props.durationSeconds ? formatSecondsAsClock(seconds) : undefined;
});
const errors = computed(() => validateSelection(draft.value, props.durationSeconds));
const normalizedSection = computed(() => normalizeValidSection(draft.value));
const isFullRange = computed(() =>
  !!normalizedSection.value && isDefaultTimeRange(normalizedSection.value, props.durationSeconds),
);
const validSection = computed(() =>
  errors.value.start || errors.value.end || isFullRange.value ? null : normalizedSection.value,
);

onMounted(() => dialog.value?.showModal());

function canUseLinkTimestamp(key: 'start' | 'end', timestamp: string): boolean {
  const next = { ...draft.value, [key]: timestamp };
  const { start, end } = validateSelection(next, props.durationSeconds);
  return !start && !end && draft.value[key] !== timestamp;
}

function normalizeField(key: 'start' | 'end') {
  const timestamp = normalizeTimestampInput(draft.value[key]);
  if (timestamp) draft.value[key] = timestamp;
}

function apply() {
  const section = validSection.value;
  if (!section) return;
  dialog.value?.close();
  emit('apply', section, includeTimestamps.value);
}
</script>
