<template>
   <section ref="el" class="hero">
      <h1 ref="headline" class="h1 headline">{{ page.headline }}</h1>
      <!-- A block per line: a newline in the text would be scrambled away
           mid-scramble, putting everything on one line until it settles. -->
      <p ref="desc" class="p desc">
         <span v-for="(line, i) in descLines" :key="i" class="desc-line">{{
            line
         }}</span>
      </p>
   </section>
</template>

<script lang="ts" setup>
import type { PagesEntry } from "#cms";
import { animate, scrambleText, splitText, type TextSplitter } from "animejs";
import { flickerText } from "~/utils/flickerText";
import { SCRAMBLE, useShowcaseActive } from "~/utils/scramble";

const props = defineProps<{
   page: PagesEntry;
}>();

const el = useTemplateRef("el");
const headline = useTemplateRef("headline");
const desc = useTemplateRef("desc");
const showcaseActive = useShowcaseActive();
const descLines = computed(() => props.page.desc.split("\n"));

// >> TEXT =======================
// While a showcase project is on screen the text scrambles away, and back
// when it's gone. instant: no scramble, for putting the text back when the
// scope setup re-runs.
let split: TextSplitter | undefined;

const setText = (show: boolean, instant = false) => {
   // Back to plain text, so the whole description scrambles (>> DESC FLICKER).
   split?.revert();
   split = undefined;
   const reduceMotion = !!scope.value?.matches.reduceMotion;
   // Queried each time: reverting a split replaces the line elements.
   const lines = [...(desc.value?.querySelectorAll(".desc-line") ?? [])];
   const texts: [Element | null, string][] = [
      [headline.value, show ? props.page.headline : ""],
      ...lines.map((line, i): [Element, string] => [
         line,
         show ? (descLines.value[i] ?? "") : "",
      ]),
   ];
   if (instant || reduceMotion) {
      for (const [node, text] of texts) if (node) node.textContent = text;
   } else {
      // One animation, so it completes once, when every line has settled.
      const targets = texts.map(([node]) => node).filter((node) => !!node);
      const next = texts.filter(([node]) => !!node).map(([, text]) => text);
      animate(targets, {
         innerHTML: scrambleText({
            text: (_target, i) => next[i] ?? "",
            ...SCRAMBLE,
         }),
         // Unless the text has been asked to go again since.
         onComplete: () => show && !showcaseActive.value && splitDesc(),
      });
   }
   if (show && (instant || reduceMotion)) splitDesc();
};

// Into characters for the flicker (none with reduced motion).
const splitDesc = () => {
   if (!desc.value || scope.value?.matches.reduceMotion) return;
   split?.revert();
   split = splitText(desc.value, { chars: true });
};

// >> DESC FLICKER =======================
// The description keeps flickering, like the project URLs in the showcase
// (flickerText), while the hero is on screen and its text is showing.
const scope = useAnime(el, (self) => {
   self.add("setText", setText);
   setText(!showcaseActive.value, true);
   if (self.matches.reduceMotion) return () => split?.revert();
   // An IntersectionObserver, not a scroll listener: the browser tells it when
   // the hero comes and goes, with no work on each scroll.
   let visible = true;
   const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
   });
   observer.observe(el.value!);
   flickerText(() => (visible && split ? [split] : []));
   return () => {
      observer.disconnect();
      split?.revert();
      split = undefined;
   };
});

// >> WATCH =======================
watch(showcaseActive, (active) => scope.value?.methods.setText?.(!active));
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/hero.scss"
></style>
