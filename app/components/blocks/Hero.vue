<template>
   <!-- below-fold: scrolled to the showcase or past it (useBelowFold). -->
   <section ref="el" class="hero" :class="{ 'below-fold': belowFold }">
      <!-- v-trail-pause: no pixel trail over the text (app/plugins/trailPause.ts). -->
      <h1 ref="headline" v-trail-pause class="h1 headline">
         {{ page.headline }}
      </h1>
      <!-- A block per line: a newline in the text would be scrambled away
           mid-scramble, putting everything on one line until it settles.
           Each line is in parts (.desc-part), plain text or a link, so the
           scramble sets each part's text and the link stays a link. -->
      <p ref="desc" v-trail-pause class="p desc">
         <span
            v-for="(line, i) in descLines"
            :key="i"
            class="desc-line"
            :class="{ 'has-icon': line.some((part) => part.icon) }"
         >
            <template v-for="(part, j) in line" :key="j">
               <!-- Before the part, outside it, so the scramble and the
                    flicker leave it alone. Written out here, not passed in as
                    a name: the build bundles only the icons it finds written
                    in components (icon in nuxt.config.ts). -->
               <Icon v-if="part.icon" name="gg:mail" class="desc-icon" />
               <a
                  v-if="part.href"
                  :href="part.href"
                  class="desc-part text-link"
                  >{{ part.text }}</a
               >
               <span v-else class="desc-part">{{ part.text }}</span>
            </template>
         </span>
      </p>
   </section>
</template>

<script lang="ts" setup>
import type { PagesEntry } from "#cms";
import {
   animate,
   scrambleText,
   splitText,
   type JSAnimation,
   type TextSplitter,
} from "animejs";
import { flickerText } from "~/utils/flickerText";
import {
   HANDOFF_SCRAMBLE,
   registerHeroText,
   useBelowFold,
   useShowcaseActive,
} from "~/utils/scramble";

const props = defineProps<{
   page: PagesEntry;
}>();

const el = useTemplateRef("el");
const headline = useTemplateRef("headline");
const desc = useTemplateRef("desc");
const showcaseActive = useShowcaseActive();
const belowFold = useBelowFold();
// >> DESC =======================
// The page's description, a line per line, then the email, as a link after a
// mail icon, the only part that flickers (>> DESC FLICKER).
const EMAIL = "hi@ruairiconway.com";
// icon: a mail icon goes before the part (the only icon so far).
type DescPart = { text: string; href?: string; icon?: true };
const descLines = computed((): DescPart[][] => [
   ...props.page.desc.split("\n").map((text) => [{ text }]),
   [{ text: EMAIL, href: `mailto:${EMAIL}`, icon: true }],
]);
const descParts = computed(() => descLines.value.flat());

// >> TEXT =======================
// While a showcase project is on screen the text scrambles away, and back
// when it's gone, when the showcase says (setHeroText, app/utils/scramble.ts).
// instant: no scramble, e.g. for putting the text back when the scope setup
// re-runs. Resolves once the text has settled, or once another call takes
// over (which stops this one's scramble where it is).
let splits: TextSplitter[] = [];
let running: { animation: JSAnimation; done: () => void } | undefined;

const setText = (show: boolean, instant = false): Promise<void> => {
   running?.animation.cancel();
   running?.done();
   running = undefined;
   // Back to plain text, so the whole description scrambles (>> DESC FLICKER).
   unsplitDesc();
   const reduceMotion = !!scope.value?.matches.reduceMotion;
   // Queried each time: reverting a split replaces the parts' contents.
   const parts = [...(desc.value?.querySelectorAll(".desc-part") ?? [])];
   const texts: [Element | null, string][] = [
      [headline.value, show ? props.page.headline : ""],
      ...parts.map((part, i): [Element, string] => [
         part,
         show ? (descParts.value[i]?.text ?? "") : "",
      ]),
   ];
   if (instant || reduceMotion) {
      for (const [node, text] of texts) if (node) node.textContent = text;
      if (show) splitDesc();
      return Promise.resolve();
   }
   // One animation, so it completes once, when every line has settled.
   const targets = texts.map(([node]) => node).filter((node) => !!node);
   const next = texts.filter(([node]) => !!node).map(([, text]) => text);
   return new Promise((done) => {
      const animation = animate(targets, {
         innerHTML: scrambleText({
            text: (_target, i) => next[i] ?? "",
            ...HANDOFF_SCRAMBLE,
         }),
         onComplete: () => {
            running = undefined;
            if (show) splitDesc();
            done();
         },
      });
      running = { animation, done };
   });
};

// Into characters for the flicker (none with reduced motion): only the email
// link flickers (>> DESC FLICKER), so only it is split. Split, it has no
// plain text left for the .text-link hover flicker to write into, so that
// one stays off here: this flicker carries on under the pointer instead.
const splitDesc = () => {
   if (!desc.value || scope.value?.matches.reduceMotion) return;
   unsplitDesc();
   splits = [...desc.value.querySelectorAll<HTMLElement>(".desc-part")]
      .filter((part) => part.matches(".text-link"))
      .map((part) => splitText(part, { chars: true }));
};
const unsplitDesc = () => {
   splits.forEach((split) => split.revert());
   splits = [];
};

// >> DESC FLICKER =======================
// The email in the description keeps flickering, like the project URLs in
// the showcase (flickerText), while the hero is on screen and its text is
// showing. The rest of the description stays still.
const scope = useAnime(el, (self) => {
   self.add("setText", setText);
   setText(!showcaseActive.value, true);
   if (self.matches.reduceMotion) return unsplitDesc;
   // An IntersectionObserver, not a scroll listener: the browser tells it when
   // the hero comes and goes, with no work on each scroll.
   let visible = true;
   const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
   });
   observer.observe(el.value!);
   flickerText(() => (visible ? splits : []));
   return () => {
      observer.disconnect();
      unsplitDesc();
   };
});

// >> HANDOFF =======================
// The showcase decides when the text goes and comes back (setHeroText).
let unregister: (() => void) | undefined;
onMounted(() => {
   unregister = registerHeroText(
      (show, instant) =>
         scope.value?.methods.setText?.(show, instant) ?? Promise.resolve(),
   );
});
onBeforeUnmount(() => unregister?.());
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/hero.scss"
></style>
