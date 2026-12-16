<template>
   <section ref="el" class="hero">
      <PixelRipple />
      <h1 class="h1 headline">{{ page.headline }}</h1>
      <p ref="desc" class="p desc">{{ page.desc }}</p>
   </section>
</template>

<script lang="ts" setup>
import type { PagesEntry } from "#cms";
import { splitText } from "animejs";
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
   // An IntersectionObserver, not a scroll listener: the browser tells it when
   // the hero comes and goes, with no work on each scroll.
   let visible = true;
   const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
   });
   observer.observe(el.value!);
   flickerText(() => (visible ? [split] : []));
   return () => {
      observer.disconnect();
      split.revert();
   };
});
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/hero.scss"
></style>
