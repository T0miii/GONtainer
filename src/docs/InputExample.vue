<script setup lang="ts">
import TextInput from './TextInput.vue'
</script>

<template>
  <main class="input-stage">
    <TextInput />
  </main>
</template>

<style>
body { margin: 0; }
.input-stage {
  box-sizing: border-box;
  min-height: 100vh;
  display: grid;
  align-items: center;
  padding: 18px;
  background: #19201b radial-gradient(#38443b 1px, transparent 1px) 0 0 / 15px 15px;
}
</style>
