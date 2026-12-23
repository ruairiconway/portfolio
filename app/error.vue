<template>
   <PixelRipple /><!-- the pixel trail behind the page -->
   <div class="layout">
      <h1 v-trail-pause>{{ error.status }}</h1>
      <p v-trail-pause>{{ error.message || "Something went wrong." }}</p>
      <NuxtLink
         v-scramble-hover
         to="/"
         class="button"
         @click.prevent="clearError({ redirect: '/' })"
         >Back to reality</NuxtLink
      >
   </div>
</template>

<script setup lang="ts">
import type { NuxtError } from "#app";

defineProps<{ error: NuxtError }>();
</script>

<style lang="scss" scoped>
div.layout {
   width: 100svw;
   height: 100svh;
   display: flex;
   flex-direction: column;
   justify-content: center;
   align-items: center;
}
</style>
