<template>
   <!-- A pixel grid fixed behind the whole page, lighting up in shaded squares
          as the pointer moves (app/utils/pixelRipple.ts). On touch screens,
          where there's no pointer to follow, lines move across it on their own
          instead. Decorative only, and transparent at rest. Mounted once, in
          app.vue: fixed to the screen, so the pointer's screen position is its
          position on the canvas, however the page scrolls (sticky sections
          included). -->
   <div class="pixel-ripple" aria-hidden="true">
      <canvas ref="canvas" />
   </div>
</template>

<script setup lang="ts">
import { createPixelRipple, LOOK } from "~/utils/pixelRipple";
import { useShowcaseActive } from "~/utils/scramble";

// Touch screens: one line at a time, straight across the canvas,
// horizontally or vertically, at a random speed (px per ms), with a random
// pause (ms) before the next. Where they run, as fractions of the canvas:
// vertical lines within `verticalX` (across), horizontal lines within one of
// `horizontalY`'s bands (down).
const LINES = {
   minDelay: 300,
   maxDelay: 1200,
   minSpeed: 0.6,
   maxSpeed: 1.2,
   verticalX: [2 / 3, 1], // the right third
   horizontalY: [
      [0, 1 / 3], // the top third
      [2 / 3, 1], // the bottom third
   ],
} as const;

const canvas = useTemplateRef("canvas");
// Paused while a showcase project is on screen: its background covers the
// canvas, so nothing drawn would be seen. (So the squares' colour can be read
// once: see pixelRipple.ts.)
const showcaseActive = useShowcaseActive();
let cleanup: (() => void) | undefined;

const between = (min: number, max: number) => min + Math.random() * (max - min);

onMounted(() => {
   const el = canvas.value;
   const area = el?.parentElement; // the fixed, full-screen wrapper
   if (!el || !area) return;
   if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
   const renderer = createPixelRipple(el);
   if (!renderer) return;
   const cleanups: (() => void)[] = [];

   // >> TRAIL (devices that hover) =======================
   // Lights squares every LOOK.spacing px the pointer moves, anywhere on the
   // page, so a move leaves a trail and a still pointer leaves nothing. The
   // speed is measured since the last lighting. The canvas is fixed at the
   // screen's top-left, so the pointer's clientX, clientY are its place on it.
   const touchOnly = window.matchMedia("(hover: none)").matches;
   if (!touchOnly) {
      let last: { x: number; y: number; time: number } | undefined;
      const move = (event: PointerEvent) => {
         if (event.pointerType === "touch") return;
         if (showcaseActive.value) return void (last = undefined);
         const x = event.clientX;
         const y = event.clientY;
         const time = event.timeStamp;
         const distance = last ? Math.hypot(x - last.x, y - last.y) : 0;
         if (last && distance < LOOK.spacing) return;
         const elapsed = last ? Math.max(time - last.time, 1) : 1;
         const speed = last ? distance / elapsed / LOOK.fastSpeed : 0;
         last = { x, y, time };
         renderer.light(x, y, speed);
      };
      // Leaving the window: start afresh on the way back in, rather than
      // measuring one long, fast move across the gap.
      const leave = () => (last = undefined);
      const root = document.documentElement;
      window.addEventListener("pointermove", move, { passive: true });
      root.addEventListener("pointerleave", leave);
      cleanups.push(() => {
         window.removeEventListener("pointermove", move);
         root.removeEventListener("pointerleave", leave);
      });
   }

   // >> LINES (touch screens) =======================
   // A line is a mimicked pointer moving straight across the canvas, lighting
   // squares every LOOK.spacing px as the trail does. Only while the page is
   // showing and no showcase project covers it: otherwise a line under way
   // stops, and the next waits until it's back.
   if (touchOnly) {
      let timer = 0;
      let frame = 0;
      let waiting = false; // a line was due while paused
      const paused = () => document.hidden || showcaseActive.value;

      const runLine = () => {
         if (paused()) {
            waiting = true;
            return;
         }
         const width = area.clientWidth;
         const height = area.clientHeight;
         const vertical = Math.random() < 0.5;
         const forward = Math.random() < 0.5;
         const length = vertical ? height : width;
         const [from, to] = vertical
            ? LINES.verticalX
            : LINES.horizontalY[
                 Math.floor(Math.random() * LINES.horizontalY.length)
              ]!;
         const across = between(from, to) * (vertical ? width : height);
         const speed = between(LINES.minSpeed, LINES.maxSpeed);
         let travelled = 0;
         let lit = -LOOK.spacing; // so the first lighting is at the start
         let lastTime: number | undefined;

         const step = (time: number) => {
            if (paused()) {
               waiting = true;
               return;
            }
            travelled += (time - (lastTime ?? time)) * speed;
            lastTime = time;
            // Every spacing px passed this frame, so fast lines stay even.
            while (lit + LOOK.spacing <= Math.min(travelled, length)) {
               lit += LOOK.spacing;
               const along = forward ? lit : length - lit;
               const [x, y] = vertical ? [across, along] : [along, across];
               renderer.light(x, y, speed / LOOK.fastSpeed);
            }
            if (travelled < length) frame = requestAnimationFrame(step);
            else schedule();
         };
         frame = requestAnimationFrame(step);
      };
      const schedule = () => {
         timer = window.setTimeout(
            runLine,
            between(LINES.minDelay, LINES.maxDelay),
         );
      };

      const resume = () => {
         if (paused() || !waiting) return;
         waiting = false;
         schedule();
      };
      document.addEventListener("visibilitychange", resume);
      const stopWatch = watch(showcaseActive, resume);
      schedule();
      cleanups.push(() => {
         clearTimeout(timer);
         cancelAnimationFrame(frame);
         document.removeEventListener("visibilitychange", resume);
         stopWatch();
      });
   }

   cleanup = () => {
      cleanups.forEach((fn) => fn());
      renderer.destroy();
   };
});

onBeforeUnmount(() => cleanup?.());
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/partials/pixel-ripple.scss"
></style>
