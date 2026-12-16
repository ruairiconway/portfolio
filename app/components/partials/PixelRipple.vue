<template>
   <!-- A pixel grid that lights up in shaded squares as the pointer moves
          over the parent element, and sends a ring across it on a click or
          tap (app/utils/pixelRipple.ts). On touch screens, where there's no
          pointer to follow, lines move across it on their own instead.
          Decorative only: it fills the parent, behind its content, and is
          transparent at rest. Give the parent `position: relative`,
          `isolation: isolate` (so the canvas stays above the parent's own
          background) and `overflow: clip` (the canvas can be up to one dot
          bigger). -->
   <canvas ref="canvas" class="pixel-ripple" aria-hidden="true" />
</template>

<script setup lang="ts">
import { createPixelRipple, LOOK } from "~/utils/pixelRipple";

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
let cleanup: (() => void) | undefined;

const between = (min: number, max: number) => min + Math.random() * (max - min);

onMounted(() => {
   const el = canvas.value;
   const area = el?.parentElement;
   if (!el || !area) return;
   if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
   const renderer = createPixelRipple(el);
   if (!renderer) return;
   const cleanups: (() => void)[] = [];
   const listen = <K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (event: HTMLElementEventMap[K]) => void,
      options?: AddEventListenerOptions,
   ) => {
      area.addEventListener(type, handler, options);
      cleanups.push(() => area.removeEventListener(type, handler));
   };

   // The canvas's position, read as the pointer enters or presses (in page
   // coordinates, so scrolling doesn't change it), not on every move: a
   // layout read per move can force a reflow.
   let origin = { left: 0, top: 0 };
   const measure = () => {
      const rect = el.getBoundingClientRect();
      origin = { left: rect.left + scrollX, top: rect.top + scrollY };
   };

   // >> TRAIL (devices that hover) =======================
   // Lights squares every LOOK.spacing px the pointer moves, so a move leaves
   // a trail and a still pointer leaves nothing. The speed is measured since
   // the last lighting.
   const touchOnly = window.matchMedia("(hover: none)").matches;
   if (!touchOnly) {
      let last: { x: number; y: number; time: number } | undefined;
      listen("pointerenter", () => {
         measure();
         last = undefined;
      });
      listen(
         "pointermove",
         (event) => {
            const x = event.pageX - origin.left;
            const y = event.pageY - origin.top;
            const time = event.timeStamp;
            const distance = last ? Math.hypot(x - last.x, y - last.y) : 0;
            if (last && distance < LOOK.spacing) return;
            const elapsed = last ? Math.max(time - last.time, 1) : 1;
            const speed = last ? distance / elapsed / LOOK.fastSpeed : 0;
            last = { x, y, time };
            renderer.light(x, y, speed);
         },
         { passive: true },
      );
   }

   // >> LINES (touch screens) =======================
   // A line is a mimicked pointer moving straight across the canvas, lighting
   // squares every LOOK.spacing px as the trail does. Only while the parent is
   // on screen: off screen, the next line waits until it's back.
   if (touchOnly) {
      let timer = 0;
      let frame = 0;
      let visible = true;
      let waiting = false; // a line was due while off screen

      const runLine = () => {
         if (!visible) {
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

      const observer = new IntersectionObserver(([entry]) => {
         visible = !!entry?.isIntersecting;
         if (visible && waiting) {
            waiting = false;
            schedule();
         }
      });
      observer.observe(area);
      schedule();
      cleanups.push(() => {
         clearTimeout(timer);
         cancelAnimationFrame(frame);
         observer.disconnect();
      });
   }

   // >> RING (click or tap) =======================
   // A click or tap sends a ring out across the whole canvas. Detected from
   // pointer events, not `click`: iOS Safari doesn't fire click on elements
   // that aren't links or buttons. A tap is a press and release close together
   // in place and time; a touch that scrolls is cancelled by the browser
   // (pointercancel, no pointerup), so it never counts.
   const TAP = { distance: 10, ms: 500 };
   let press: { x: number; y: number; time: number } | undefined;
   listen("pointerdown", (event) => {
      if (!event.isPrimary) return;
      measure(); // a touch has no hover first, so measure here
      press = { x: event.pageX, y: event.pageY, time: event.timeStamp };
   });
   listen("pointerup", (event) => {
      if (!press || !event.isPrimary) return;
      const moved = Math.hypot(event.pageX - press.x, event.pageY - press.y);
      const tap = moved < TAP.distance && event.timeStamp - press.time < TAP.ms;
      press = undefined;
      if (tap)
         renderer.ring(event.pageX - origin.left, event.pageY - origin.top);
   });
   listen("pointercancel", () => (press = undefined));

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
