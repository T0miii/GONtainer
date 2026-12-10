<script setup lang="ts">
defineProps<{ preview?: { srcdoc: string; revision: number } }>()
</script>
<template>
  <iframe v-if="preview" :key="preview.revision" :srcdoc="preview.srcdoc" title="Component preview" sandbox="allow-scripts" />
  <p v-else role="status">Run the project to open its preview.</p>
</template>
<style scoped>
iframe { display: block; width: 100%; height: 100%; min-height: 10rem; border: 0; }
</style>
