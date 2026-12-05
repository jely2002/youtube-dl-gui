<template>
  <article class="card card-side w-full max-w-175 h-48 bg-base-300 p-4 shadow-md" :class="[statusOutline]">
    <figure class="shrink-0 w-64 aspect-video rounded-md overflow-hidden bg-base-100">
      <img
          :src="group.thumbnail ?? placeholderUrl"
          :alt="t('media.view.thumbnailAlt', { title: group.title ?? '' })"
          class="object-cover w-full h-full"
          @error="setPlaceholderImage"
      />
    </figure>
    <component
        :is="activeStep"
        v-if="activeStep"
        v-bind="activeStepProps"
    >
      <template v-if="trimSection && trimDuration !== undefined" #trim>
        {{ t('media.steps.configure.metadata.duration', { duration: trimDuration }) }}
        <span
          class="inline-flex shrink-0 whitespace-nowrap rounded-full bg-base-200 px-2 py-0.5 text-xs font-medium"
          :title="t('media.card.trim.range', trimSection)"
        >
          {{ t('media.card.trim.badge') }}
        </span>
      </template>
    </component>
    <div class="divider divider-horizontal"></div>
    <media-card-actions
        @download="downloadGroup"
        @trim="trimOpen = true"
        @retry="retryGroup"
        @remove="removeGroup"
        @pause="pauseGroup"
        @resume="downloadGroup"
        :group="group"
        :can-trim="canTrim"
    />
    <media-trim-dialog
      v-if="trimOpen && canTrim && durationSeconds !== undefined"
      :group-id="group.id"
      :source-url="group.sourceUrl ?? group.url"
      :duration-seconds="durationSeconds"
      :section="trimSection"
      @close="trimOpen = false"
      @apply="applyTrim"
    />
  </article>
</template>

<script setup lang="ts">
import { computed, ComputedRef, PropType, ref } from 'vue';
import placeholderUrl from '../../assets/placeholder.png';
import { MediaState, useMediaStateStore } from '../../stores/media/state';
import { useMediaStore } from '../../stores/media/media';
import { useMediaOptionsStore } from '../../stores/media/options';
import { useSettingsStore } from '../../stores/settings';
import { appendTrimTimestamps, toSeconds } from '../../helpers/partialDownload';
import { formatDuration } from '../../composables/useDuration';
import FetchStep from './steps/FetchStep.vue';
import FetchListStep from './steps/FetchListStep.vue';
import MediaConfigureStep from './steps/MediaConfigureStep.vue';
import MediaDownloadStep from './steps/MediaDownloadStep.vue';
import MediaDoneStep from './steps/MediaDoneStep.vue';
import MediaErrorStep from './steps/MediaErrorStep.vue';
import MediaCardActions from './actions/MediaCardActions.vue';
import MediaTrimDialog from './MediaTrimDialog.vue';
import MediaDownloadListStep from './steps/MediaDownloadListStep.vue';
import PlaylistSelectionStep from './steps/PlaylistSelectionStep.vue';
import { useToastStore } from '../../stores/toast';
import { Group } from '../../tauri/types/group';
import { useI18n } from 'vue-i18n';
import MediaPausedStep from './steps/MediaPausedStep.vue';
import MediaPausedListStep from './steps/MediaPausedListStep.vue';
import { type Section, TrackType } from '../../tauri/types/media';

const stepMap = {
  [MediaState.fetching]: FetchStep,
  [MediaState.fetchingList]: FetchListStep,
  [MediaState.playlistSelection]: PlaylistSelectionStep,
  [MediaState.configure]: MediaConfigureStep,
  [MediaState.downloading]: MediaDownloadStep,
  [MediaState.downloadingList]: MediaDownloadListStep,
  [MediaState.paused]: MediaPausedStep,
  [MediaState.pausedList]: MediaPausedListStep,
  [MediaState.done]: MediaDoneStep,
  [MediaState.error]: MediaErrorStep,
} as const;

const stateStore = useMediaStateStore();
const mediaStore = useMediaStore();
const toastStore = useToastStore();
const optionsStore = useMediaOptionsStore();
const settingsStore = useSettingsStore();

const { t } = useI18n();

const { group } = defineProps({
  group: {
    type: Object as PropType<Group>,
    required: true,
  },
});

const groupState: ComputedRef<MediaState | undefined> = computed(() => stateStore.getGroupState(group.id));

const activeStep = computed(() => stepMap[groupState.value ?? MediaState.fetching]);

const activeStepProps = computed(() => ({ group }));
const trimOpen = ref(false);
const durationSeconds = computed(() => {
  const duration = group.duration;
  return duration !== undefined && Number.isFinite(duration) && duration >= 2 ? duration : undefined;
});
const canTrim = computed(() =>
  groupState.value === MediaState.configure
  && !group.isCombined
  && durationSeconds.value !== undefined
  && !!optionsStore.getOptions(group.id),
);
const trimSection = computed(() => optionsStore.getOverrides(group.id)?.output?.partialDownload?.section);
const trimDuration = computed(() => {
  const section = trimSection.value;
  if (!section) return undefined;

  const start = toSeconds(section.start);
  const end = toSeconds(section.end);
  return start !== null && end !== null && end > start ? formatDuration(end - start) : undefined;
});

function applyTrim(section: Section, includeTimestamps: boolean) {
  trimOpen.value = false;
  const options = optionsStore.getOptions(group.id);
  if (!canTrim.value || !options) return;

  const overrides = optionsStore.getOverrides(group.id);
  const output = { ...overrides?.output, partialDownload: { section } };
  if (includeTimestamps) {
    const key = options.trackType === TrackType.audio ? 'audioFileNameTemplate' : 'fileNameTemplate';
    output[key] = appendTrimTimestamps(output[key] ?? settingsStore.settings.output[key], section);
  }
  optionsStore.setOverrides(group.id, { ...overrides, output });
  void mediaStore.downloadGroup(group.id, options);
}

const downloadGroup = (): void => {
  const options = optionsStore.getOptions(group.id);
  if (!options) {
    // TODO show a toast?
    console.warn(`No options found for group: ${group.id}, cannot download.`);
    return;
  }
  void mediaStore.downloadGroup(group.id, options);
};

const pauseGroup = (): void => {
  void mediaStore.pauseGroup(group.id);
};

const retryGroup = (): void => {
  if (!group.url) {
    toastStore.showToast(t('media.card.toasts.retryError'), { style: 'error' });
    return;
  }
  mediaStore.dispatchMediaInfoFetch(group.url)
    .then(() => {
      toastStore.showToast(t('media.card.toasts.retry'));
    })
    .catch(() => {
      toastStore.showToast(t('media.card.toasts.retryError'), { style: 'error' });
    });
};

const removeGroup = (): void => {
  mediaStore.deleteGroup(group?.id);
};

const setPlaceholderImage = (event: Event): void => {
  if (event.target instanceof HTMLImageElement) {
    event.target.src = placeholderUrl;
  }
};

const statusOutline = computed(() => {
  switch (groupState.value) {
    case MediaState.error:
      return 'border border-error';
    case MediaState.paused:
    case MediaState.pausedList:
      return 'border border-warning';
    default:
      return '';
  }
});

</script>
