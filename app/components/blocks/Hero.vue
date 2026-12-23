<template>
   <!-- below-fold: scrolled to the showcase or past it (useBelowFold). -->
   <!-- intro-pending: the text is hidden until the intro starts (useIntro). -->
   <section
      ref="el"
      class="hero"
      :class="{
         'below-fold': belowFold,
         'intro-pending': intro === 'loading' || intro === 'pending',
      }"
   >
      <!-- v-trail-pause: no pixel trail over the text (app/plugins/trailPause.ts). -->
      <!-- --words: its height, a line a word (hero.scss). -->
      <h1
         ref="headline"
         v-trail-pause
         class="h1 headline"
         :style="{ '--words': headlineWords }"
      >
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
import { splitText, type JSAnimation, type TextSplitter } from "animejs";
import { flickerText } from "~/utils/flickerText";
import {
   HANDOFF_SCRAMBLE,
   SCRAMBLE,
   registerHeroText,
   scrambleTo,
   useBelowFold,
   useIntro,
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
const intro = useIntro();
const headlineWords = computed(
   () => props.page.headline.trim().split(/\s+/).length,
);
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
// re-runs. scramble: how, the handoff's quicker one unless given (the intro's
// is the full length). Resolves once the text has settled, or once another
// call takes over (which stops this one's scramble where it is).
let splits: TextSplitter[] = [];
let running: { animation: JSAnimation; done: () => void } | undefined;

// >> HELD WIDTHS: the headline and the description are centred, each as wide
// as its text (the headline its longest word, the description its widest
// line, the email line its link), so as the letters scramble each would
// change width every frame and everything centred would move: a layout shift
// to the browser (CLS). For the length of a scramble each is held at its
// width with the text in: measured just before, by putting the text in for a
// moment (one layout, no paint). The scramble may run past it for a frame or
// two (a wider stand-in letter), but nothing moves.
const held = () =>
   [
      headline.value,
      desc.value,
      ...(desc.value?.querySelectorAll<HTMLElement>("a.desc-part") ?? []),
   ].filter((node): node is HTMLElement => !!node);
const holdWidths = (texts: [Element | null, string][]) => {
   releaseWidths();
   const before = texts.map(([node]) => node?.textContent ?? "");
   texts.forEach(([node], i) => {
      if (!node) return;
      node.textContent =
         i === 0 ? props.page.headline : (descParts.value[i - 1]?.text ?? "");
   });
   const widths = held().map((node) => node.getBoundingClientRect().width);
   texts.forEach(([node], i) => node && (node.textContent = before[i] ?? ""));
   held().forEach((node, i) => (node.style.width = `${widths[i]}px`));
};
const releaseWidths = () => held().forEach((node) => (node.style.width = ""));

const setText = (
   show: boolean,
   instant = false,
   scramble: typeof HANDOFF_SCRAMBLE = HANDOFF_SCRAMBLE,
): Promise<void> => {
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
      releaseWidths();
      for (const [node, text] of texts) if (node) node.textContent = text;
      if (show) splitDesc();
      return Promise.resolve();
   }
   holdWidths(texts);
   // One animation, so it completes once, when every line has settled.
   const targets = texts.map(([node]) => node).filter((node) => !!node);
   const next = texts.filter(([node]) => !!node).map(([, text]) => text);
   return new Promise((done) => {
      const animation = scrambleTo(targets, next, scramble, {
         onComplete: () => {
            running = undefined;
            releaseWidths();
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
   // Empty while the intro is still to come (it scrambles the text in, >>
   // INTRO), not filled in (and the email split for its flicker) only to be
   // emptied: it's hidden till then anyway, and splitting is slow-ish as the
   // page starts (which holds up the loading screen, PageLoader.vue). With
   // reduced motion there's no intro: filled in now.
   const introToCome =
      (intro.value === "loading" || intro.value === "pending") &&
      !self.matches.reduceMotion;
   setText(!showcaseActive.value && !introToCome, true);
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

// >> INTRO =======================
// On first load, once the loading screen has gone (PageLoader.vue) and the
// text's fonts have loaded (so the scramble never starts in a fallback font),
// the text scrambles in from empty, then the showcase's frame comes in
// (useIntro). The text sits hidden (.intro-pending) until then. Opened on the
// showcase (it took over under the loading screen), straight to the frame. If
// the showcase takes over mid-scramble, its hide stops this scramble and
// skips straight to the frame.
const introPending = () =>
   new Promise<void>((resolve) => {
      const stop = watch(
         intro,
         (step) => {
            if (step === "loading") return;
            queueMicrotask(() => stop());
            resolve();
         },
         { immediate: true },
      );
   });
onMounted(async () => {
   if (intro.value !== "loading" && intro.value !== "pending") return;
   await introPending();
   if (intro.value !== "pending") return;
   // Each font the text uses (by its computed font), loaded or failed.
   await Promise.all(
      [headline.value, desc.value]
         .filter((el) => !!el)
         .map((el) => document.fonts.load(getComputedStyle(el).font)),
   );
   if (intro.value !== "pending") return;
   const methods = scope.value?.methods;
   if (!methods?.setText || scope.value?.matches.reduceMotion) {
      intro.value = "done";
      return;
   }
   if (showcaseActive.value) {
      intro.value = "frame";
      return;
   }
   await methods.setText(false, true);
   intro.value = "hero";
   await methods.setText(true, false, SCRAMBLE);
   if (intro.value === "hero") intro.value = "frame";
});
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/hero.scss"
></style>
