<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { testIndexRoutes } from 'virtual:test-index-routes';

import { nearestIndexFolder, withBasePath } from './frameworkLinkShared';

const props = withDefaults(
  defineProps<{
    embedded?: boolean;
  }>(),
  { embedded: false },
);

const route = useRoute();

const parentHref = computed(() => {
  if (typeof navigator !== 'undefined' && (navigator as any).webdriver) {
    return null;
  }
  // the closest folder above the page that has an index (route.path is the
  // path in the app), with the /vue base path of dev
  const parent = nearestIndexFolder(route.path, testIndexRoutes);
  return parent === null ? null : withBasePath(parent);
});
</script>

<template>
  <a
    v-if="parentHref"
    :href="parentHref"
    data-testid="infinite-page-back-link"
    :title="`Back to ${parentHref}`"
    :aria-label="`Back to ${parentHref}`"
    class="ex-chrome-item ex-chrome-icon"
  >
    ←
  </a>
</template>
