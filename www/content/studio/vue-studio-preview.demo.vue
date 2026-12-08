<script setup lang="ts">
/**
 * The page of Studio's Vue preview (/studio, the Vue framework). Studio shows
 * it in an iframe and sends it the component it generates, compiled like an
 * edited docs demo (src/components/studio/FramePreview.tsx): the preview runs
 * the code that Export shows.
 *
 * What this page itself renders is only there until the first component
 * arrives. Its imports matter: they put the library and every theme in the
 * page, so the generated code finds them.
 */
import '@infinite-table/infinite-vue/index.css';
// the default theme is in index.css
import '@infinite-table/infinite-vue/theme/balsam.css';
import '@infinite-table/infinite-vue/theme/minimalist.css';
import '@infinite-table/infinite-vue/theme/ocean.css';
import '@infinite-table/infinite-vue/theme/paper.css';
import '@infinite-table/infinite-vue/theme/shadcn.css';
import '@infinite-table/infinite-vue/theme/sheet.css';
import '@infinite-table/infinite-vue/theme/terminal.css';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-vue';

// referenced, so the build keeps the library in the page
const library = [DataSource, InfiniteTable];
</script>

<template>
  <div class="studio-preview-waiting" :data-library="library.length" />
</template>
