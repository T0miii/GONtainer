<template>
  <main>
    <img src="./assets/gontainer.svg" width="84" height="84" alt="GONtainer">
    <h1>Hello from the container</h1>
    <button @click="count++">
      <span aria-hidden="true">+</span> Count is {{ count }}
    </button>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const count = ref<number>(0)
</script>

<style>
* { box-sizing: border-box; }
body {
  margin: 0;
  color: #242135;
  font-family: system-ui, sans-serif;
  background: #faf9ff radial-gradient(#d8d1e8 0.8px, transparent 0.9px) 0 0 / 16px 16px;
}
main {
  min-height: 100vh;
  display: grid;
  place-content: center;
  justify-items: center;
  padding: 24px;
  text-align: center;
}
h1 { margin: 14px 0 22px; font-size: clamp(24px, 5vw, 36px); letter-spacing: -.05em; line-height: 1.15; }
button {
  background: #fff; border: 1px solid #dcd5ec; border-radius: 8px;
  padding: 9px 14px; color: #51416f; font: 600 14px/1.3 system-ui;
  cursor: pointer; box-shadow: 0 2px 3px #39235d0a;
}
button:hover { background: #f3edff; }
button span { margin-right: 5px; }
</style>
