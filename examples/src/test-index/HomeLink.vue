<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';

import { HOME_TITLE, withBasePath } from './frameworkLinkShared';

// The "home" link of the bottom right bar (PageDevChrome): to the test pages
// index of the app. Not on the index itself, and hidden under automation.
const route = useRoute();

const href = computed(() => {
  if (typeof navigator !== 'undefined' && (navigator as any).webdriver) {
    return null;
  }
  return route.path === '/' ? null : withBasePath('/');
});
</script>

<template>
  <a
    v-if="href"
    :href="href"
    data-testid="infinite-page-home-link"
    :title="HOME_TITLE"
    :aria-label="HOME_TITLE"
    class="ex-chrome-item ex-chrome-icon"
  >
    ⌂
  </a>
</template>
