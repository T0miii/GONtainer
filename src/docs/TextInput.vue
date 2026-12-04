<script setup lang="ts">
import { ref } from 'vue'

const name = ref('')
const limit = 32
</script>

<template>
  <div class="name-field">
    <label for="display-name">Display name</label>
    <input id="display-name" v-model="name" type="text"
      :maxlength="limit" placeholder="Enter your name"
      aria-describedby="name-hint" autocomplete="off">
    <div class="field-details">
      <small id="name-hint">Up to {{ limit }} characters.</small>
      <output for="display-name">{{ name.length }} / {{ limit }}</output>
    </div>
  </div>
</template>

<style>
.name-field {
  box-sizing: border-box;
  width: min(100%, 340px);
  margin: 0 auto;
  padding: 22px;
  border: 1px solid #444d49;
  border-radius: 12px;
  background: #232925;
  color: #f0f4f1;
  font: 15px/1.5 system-ui, sans-serif;
}
.name-field label { display: block; font-weight: 600; }
.name-field input {
  box-sizing: border-box;
  width: 100%;
  margin: 8px 0;
  padding: 10px 12px;
  border: 1px solid #637068;
  border-radius: 6px;
  background: #171c19;
  color: inherit;
  font: inherit;
}
.name-field input::placeholder { color: #a4aea7; }
.name-field input:focus { outline: 2px solid #8ad6aa; outline-offset: 2px; }
.field-details { display: flex; justify-content: space-between; gap: 12px; }
.field-details small, .field-details output { color: #bbc6be; font-size: 12px; }
.field-details output { font-variant-numeric: tabular-nums; }
</style>
