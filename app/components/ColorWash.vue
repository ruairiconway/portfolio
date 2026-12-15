<template>
   <!-- Draws background colour changes as a watercolour wash (useColorWash).
          Decorative only, and hidden whenever no wash is running. -->
   <canvas ref="canvas" class="color-wash" aria-hidden="true" />
</template>

<script setup lang="ts">
// Mounted once, in app.vue. Not a .client.vue: Nuxt runs a client-only
// component's onMounted before its template renders, so the canvas wouldn't exist
// yet. Rendering the (hidden) canvas on the server is harmless, and all the
// WebGL code runs in onMounted, in the browser.
const canvas = useTemplateRef("canvas");
let unregister: (() => void) | undefined;

onMounted(() => {
   if (canvas.value) unregister = registerColorWash(canvas.value);
});

onBeforeUnmount(() => unregister?.());
</script>

<style
   lang="scss"
   scoped
   src="../assets/scss/components/color-wash.scss"
></style>
