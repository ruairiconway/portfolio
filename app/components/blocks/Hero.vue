<template>
   <section ref="el" class="hero">
      <h1 class="h1 headline">{{ page.headline }}</h1>
      <p ref="desc" class="p desc">{{ page.desc }}</p>
   </section>
</template>

<script lang="ts" setup>
import type { PagesEntry } from "#cms";
import { onScroll, splitText } from "animejs";
import { flickerText } from "~/utils/flickerText";

defineProps<{
   page: PagesEntry;
}>();

const el = useTemplateRef("el");
const desc = useTemplateRef("desc");

// >> DESC FLICKER =======================
// The description keeps flickering, like the project URLs in the showcase
// (flickerText), while the hero is on screen.
useAnime(el, (self) => {
   if (self.matches.reduceMotion || !desc.value) return;
   const split = splitText(desc.value, { chars: true });
   let visible = true;
   onScroll({
      target: el.value!,
      onEnter: () => (visible = true),
      onLeave: () => (visible = false),
   });
   flickerText(() => (visible ? [split] : []));
   return () => split.revert();
});
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/hero.scss"
></style>
