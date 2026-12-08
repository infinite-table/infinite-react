<script setup lang="ts">
import { ref, watchEffect } from 'vue';

const theme = ref<'light' | 'dark'>('light');

watchEffect(() => {
  document.documentElement.dataset.theme = theme.value;
});

function toggleTheme() {
  theme.value = theme.value === 'light' ? 'dark' : 'light';
}
</script>

<template>
  <header class="app-header">
    <h1>Orders</h1>
    <button type="button" @click="toggleTheme">
      {{ theme === 'light' ? 'Dark mode' : 'Light mode' }}
    </button>
  </header>
  <main class="app-main">
    <p>No orders to show yet.</p>
  </main>
</template>
