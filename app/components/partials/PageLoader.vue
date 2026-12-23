<template>
   <!-- The loading screen, over the whole page on first load, from the
        server's HTML on (useIntro's loading step). Hidden without JavaScript
        (page-loader.scss). Screen readers skip it: the page under it is
        already there to read. -->
   <!-- --fade: how long its colours take to fade back (LOADER_FADE). -->
   <div
      v-if="intro === 'loading'"
      class="page-loader"
      :class="{ 'is-leaving': leaving }"
      :style="{ '--fade': `${LOADER_FADE}ms` }"
      aria-hidden="true"
   >
      <!-- The number only: "%" is drawn after it while there's a number
           (page-loader.scss), as anime reads "0%" as a number with a unit
           and adds the unit to everything it writes. Empty until the 0
           scrambles in. Until the app takes over, the number is in
           data-count, drawn by the stylesheet (>> BEFORE THE APP). -->
      <p ref="text" class="h2 page-loader-text"></p>
   </div>
</template>

<script setup lang="ts">
import { animate, splitText } from "animejs";
import {
   SCRAMBLE,
   scrambleTo,
   LOADER_FADE,
   useIntro,
   useLoaderLeaving,
} from "~/utils/scramble";
import { prefersReducedMotion } from "~/utils/motion";

// How it counts: 0% scrambles in (IN ms), then it counts up to HOLD over MIN
// ms however soon the page is ready. That much runs before the app has
// started (>> BEFORE THE APP), which takes over from there. It waits at HOLD until the page is ready
// (>> READY), then counts on to 100% (FINISH ms), waits PAUSE ms, scrambles
// out, its colours fade back to the page's (LOADER_FADE ms), and it goes: the
// page's own intro starts (useIntro). Only the 0 coming
// in and the 100 going out scramble, like the hero's text (SCRAMBLES); the count
// between is plain. The page is given up on after MAX_WAIT ms, so a stalled
// image can't keep the screen up.
const LOADER = {
   in: 400, // ms, the scramble in
   min: 1000,
   hold: 92,
   finish: 300, // ms, from HOLD to 100%
   pause: 200,
   out: 300, // ms, the scramble out
   maxWait: 10000,
} as const;

// Each character settles over half the scramble: anime's default (300ms) is
// longer than the quicker ones here, which would end before every character
// had landed. Its characters change faster than the hero's (settleRate, a
// second): with so few, at the hero's rate they'd barely change at all. And
// they settle in order, not jittered (perturbation): anime's jitter is the
// same every time, and it lands a lone 0 straight away.
const SCRAMBLES = (duration: number) => ({
   ...SCRAMBLE,
   duration,
   settleDuration: duration / 2,
   settleRate: 20,
   perturbation: 0,
});

// >> BEFORE THE APP =======================
// The scramble in and the count up to HOLD, from the page's first frame, not
// once the app has started (which can take a second or more on a slow
// phone): a small script in the page's HTML, after the loading screen, run
// as the HTML is read. It runs on its own, so it's written out here as plain
// JavaScript with its settings passed in, and put in the page by the server.
//
// It writes the number into data-count, which the stylesheet draws, not into
// the text: the app checks the text it starts up on against its own (empty),
// and would wipe it. It counts on through the app's start-up, but can't draw
// while the app is starting (both run on the page's one thread), so the
// count may jump there. At HOLD it sets __loader.held and sends
// "loader:held", and the app takes over (onMounted). Its scramble in is the
// same as SCRAMBLES' for a single character: a random character every
// 1000 / settleRate ms for the first half, then the 0.
type PreLoader = { held: boolean };
type PreLoaderWindow = Window & { __loader?: PreLoader };
// A string, not a function turned into one: the server's build of this
// component swaps window and document for undefined (there's no page there).
// `config`: the settings below.
const PRE_LOADER = `(function (config) {
   var el = document.querySelector(".page-loader-text");
   if (!el) return;
   var state = (window.__loader = { held: false });
   var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
   var start = 0, shown = "", step = -1, char = "";
   function frame(time) {
      start = start || time;
      var elapsed = time - start, text;
      if (elapsed >= config.in)
         text = String(Math.min(config.hold, Math.round(((elapsed - config.in) / config.min) * config.hold)));
      else if (still || elapsed >= config.in / 2) text = "0";
      else {
         // A new random character each step, not every frame.
         var now = Math.floor(elapsed / (1000 / config.rate));
         if (now !== step) {
            step = now;
            char = config.chars[Math.floor(Math.random() * config.chars.length)];
         }
         text = char;
      }
      if (text !== shown) el.setAttribute("data-count", (shown = text));
      if (elapsed < config.in + config.min) return requestAnimationFrame(frame);
      state.held = true;
      window.dispatchEvent(new Event("loader:held"));
   }
   requestAnimationFrame(frame);
})`;

// Its settings: the scramble's characters spelled out (anime's ranges, like
// A-Z, expanded), and its rate, as SCRAMBLES.
const expandChars = (chars: string) =>
   chars.replace(/(.)-(.)/g, (_, from: string, to: string) =>
      String.fromCharCode(
         ...Array.from(
            { length: to.charCodeAt(0) - from.charCodeAt(0) + 1 },
            (_, i) => from.charCodeAt(0) + i,
         ),
      ),
   );
if (import.meta.server)
   useHead({
      script: [
         {
            innerHTML: `${PRE_LOADER}(${JSON.stringify({
               in: LOADER.in,
               min: LOADER.min,
               hold: LOADER.hold,
               chars: expandChars(SCRAMBLE.chars),
               rate: SCRAMBLES(0).settleRate,
            })})`,
            tagPosition: "bodyClose",
         },
      ],
   });

const intro = useIntro();
const text = useTemplateRef("text");
// Fading back to the page's colours (page-loader.scss), with the trail over
// it (PixelRipple.vue).
const leaving = useLoaderLeaving();
const lenis = useLenis();

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// >> WARM UP: anime's first text split sets up the browser's text segmenter,
// which takes a while (~40ms, far longer on a slow phone). The page's first
// splits come as its intro plays (the hero's email, the showcase's
// headline), so one is done here first, on a spare element, while the
// loading screen stands at HOLD.
const warmUp = () => {
   const spare = document.createElement("span");
   spare.textContent = "warm up";
   splitText(spare, { words: true, chars: true }).revert();
};
const nextFrame = () => new Promise((done) => requestAnimationFrame(done));

// >> READY: the page has loaded (its scripts, styles and eager images, and by
// then any scroll position restored), its fonts too, and every image on
// screen then has loaded and decoded, so nothing pops in as the screen goes.
// Images further down load lazily as they come into view, as before. "On
// screen" by an IntersectionObserver, which leaves out hidden images (the
// other breakpoint's) and ones clipped out of sight (the showcase's other
// slides), which wouldn't load.
const imagesOnScreen = () =>
   new Promise<HTMLImageElement[]>((resolve) => {
      const images = [...document.images];
      if (!images.length) return resolve([]);
      const observer = new IntersectionObserver((entries) => {
         observer.disconnect();
         resolve(
            entries
               .filter((entry) => entry.isIntersecting)
               .map((entry) => entry.target as HTMLImageElement),
         );
      });
      images.forEach((image) => observer.observe(image));
   });
const pageReady = async () => {
   if (document.readyState !== "complete")
      await new Promise((done) =>
         window.addEventListener("load", done, { once: true }),
      );
   await document.fonts.ready;
   await nextFrame();
   const images = await imagesOnScreen();
   // decode: once it's loaded and ready to draw. Failed or replaced, it's
   // done anyway.
   await Promise.all(images.map((image) => image.decode().catch(() => {})));
};

onMounted(async () => {
   if (intro.value !== "loading") return;
   // No scrolling under it (Lenis's stop clips the page). It's started once
   // Lenis is, after this.
   const stopLenis = watch(
      lenis,
      (instance) => {
         if (!instance) return;
         instance.stop();
         queueMicrotask(() => stopLenis());
      },
      { immediate: true },
   );

   let ready = false;
   const readyOrNot = Promise.race([pageReady(), wait(LOADER.maxWait)]).then(
      () => (ready = true),
   );
   const reduceMotion = prefersReducedMotion();
   // Scrambled to `value` (just set, with reduced motion), resolving once
   // it's there.
   const scramble = (value: string, duration: number) => {
      const el = text.value;
      if (!el || reduceMotion) {
         if (el) el.textContent = value;
         return reduceMotion ? wait(duration) : Promise.resolve();
      }
      return new Promise<void>((done) =>
         scrambleTo(el, value, SCRAMBLES(duration), {
            onComplete: () => done(),
         }),
      );
   };
   // Counted up to `to`, in whole numbers, resolving once it's there.
   const counter = { value: 0 };
   const count = (to: number, duration: number) =>
      new Promise<void>((done) =>
         animate(counter, {
            value: to,
            duration,
            ease: "linear",
            onUpdate: () => {
               if (text.value)
                  text.value.textContent = `${Math.round(counter.value)}`;
            },
            onComplete: () => done(),
         }),
      );

   // From HOLD, where the script before the app leaves it (>> BEFORE THE
   // APP): the number moves from data-count into the text, in one go. Without
   // it (blocked, say), from the start.
   const pre = (window as PreLoaderWindow).__loader;
   if (pre && text.value) {
      if (!pre.held)
         await new Promise((done) =>
            window.addEventListener("loader:held", done, { once: true }),
         );
      text.value.textContent = `${LOADER.hold}`;
      text.value.removeAttribute("data-count");
      counter.value = LOADER.hold;
   }
   if (!pre || !text.value) {
      await scramble("0", LOADER.in);
      await count(LOADER.hold, LOADER.min);
   }
   // At HOLD, while the number stands still: a stall here can't be seen.
   warmUp();
   if (!ready) await readyOrNot;
   await count(100, LOADER.finish);
   await wait(LOADER.pause);
   await scramble("", LOADER.out);
   leaving.value = true;
   await wait(LOADER_FADE);
   leaving.value = false;
   stopLenis();
   lenis.value?.start();
   intro.value = "pending";
});
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/partials/page-loader.scss"
></style>
