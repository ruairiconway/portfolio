<template>
   <!-- A pixel grid fixed behind the whole page, lighting up in shaded squares
          as the pointer moves (app/utils/pixelRipple.ts). On touch screens,
          where there's no pointer to follow, lines move across it on their own
          instead. Decorative only, and transparent at rest. Mounted once, in
          app.vue: fixed to the screen, so the pointer's screen position is its
          position on the canvas, however the page scrolls (sticky sections
          included). Over the loading screen while it's up (is-loading),
          in its colours, fading back with it (is-leaving). -->
   <div
      class="pixel-ripple"
      :class="{ 'is-loading': intro === 'loading', 'is-leaving': leaving }"
      :style="{ '--fade': `${LOADER_FADE}ms` }"
      aria-hidden="true"
   >
      <canvas ref="canvas" />
   </div>
</template>

<script setup lang="ts">
import { createPixelRipple, LOOK } from "~/utils/pixelRipple";
import {
   LOADER_FADE,
   useIntro,
   useLoaderLeaving,
   useShowcaseActive,
} from "~/utils/scramble";
import { TRAIL_PAUSE } from "~/plugins/trailPause";

// Touch screens: one line at a time, across the canvas from edge to edge,
// mostly horizontally or vertically, at a random speed (px per ms), with a
// random pause (ms) before the next. Each is a random arc: where it starts,
// where it ends and where it bows out to (its middle) are each picked at
// random within its band, as fractions of the canvas: vertical lines within
// `verticalX` (across), horizontal lines within one of `horizontalY`'s bands
// (down). So it may bow either way, or run on a slant, or nearly straight.
const LINES = {
   minDelay: 300,
   maxDelay: 1200,
   minSpeed: 0.6,
   maxSpeed: 1.2,
   // Points along each arc, joined by straight pieces: plenty for a smooth
   // curve at any screen size (it's lit every LOOK.spacing px along them).
   arcPoints: 48,
   verticalX: [2 / 3, 1], // the right third
   horizontalY: [
      [0, 1 / 3], // the top third
      [2 / 3, 1], // the bottom third
   ],
} as const;

const canvas = useTemplateRef("canvas");
// The touch lines pause while a showcase project is on screen: its background
// covers the canvas, so nothing drawn would be seen. (The pointer trail is
// paused over the whole showcase instead, with v-trail-pause. Between them,
// the squares' colour can be read once: see pixelRipple.ts.)
const showcaseActive = useShowcaseActive();
// The loading screen (PageLoader.vue): the trail is over it while it's up,
// in its text colour, and nothing on the page under it is showing yet, so
// nothing pauses the trail.
const intro = useIntro();
const loading = computed(() => intro.value === "loading");
const leaving = useLoaderLeaving();
let cleanup: (() => void) | undefined;

const between = (min: number, max: number) => min + Math.random() * (max - min);

// Set up once the browser is next idle (at most IDLE ms on), not as the app
// starts: setting up WebGL (compiling its shaders) takes a while on a slow
// phone, and the app's start-up holds up the loading screen's count
// (PageLoader.vue). Until then there's no trail.
const IDLE = 1000;
let idle = 0;
onMounted(() => {
   const start = () => {
      idle = 0;
      setUp();
   };
   idle =
      typeof requestIdleCallback === "function"
         ? requestIdleCallback(start, { timeout: IDLE })
         : window.setTimeout(start, 200);
});
onBeforeUnmount(() => {
   if (!idle) return;
   if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle);
   else clearTimeout(idle);
});

const setUp = () => {
   const el = canvas.value;
   const area = el?.parentElement; // the fixed, full-screen wrapper
   if (!el || !area) return;
   // With reduced motion, the trail still follows a mouse (the visitor's own
   // movement), but touch screens' lines, which cross by themselves, don't
   // run: there's nothing to draw (motion.ts).
   const touchOnly = window.matchMedia("(hover: none)").matches;
   if (touchOnly && prefersReducedMotion()) return;
   const renderer = createPixelRipple(el);
   if (!renderer) return;
   const cleanups: (() => void)[] = [];

   // >> COLOUR =======================
   // Read again as the wrapper's colour changes: inverted over the loading
   // screen, fading back with it (a CSS transition, read each frame), and
   // back to normal once it's gone.
   renderer.readColor();
   let fading = 0;
   const followFade = () => {
      renderer.readColor();
      fading = leaving.value ? requestAnimationFrame(followFade) : 0;
   };
   const stopColour = watch([loading, leaving], () => {
      cancelAnimationFrame(fading);
      followFade();
   });
   cleanups.push(() => {
      cancelAnimationFrame(fading);
      stopColour();
   });

   // >> TRAIL (devices that hover) =======================
   // Lights squares every LOOK.spacing px the pointer moves, anywhere on the
   // page, so a move leaves a trail and a still pointer leaves nothing. The
   // speed is measured since the last lighting. The canvas is fixed at the
   // screen's top-left, so the pointer's clientX, clientY are its place on it.
   // Not over an element with v-trail-pause (app/plugins/trailPause.ts): there
   // it stops, and starts afresh once the pointer is off it. The showcase has
   // it, so the trail stops there, including while a project covers the page.
   if (!touchOnly) {
      let last: { x: number; y: number; time: number } | undefined;
      const move = (event: PointerEvent) => {
         if (event.pointerType === "touch") return;
         const target = event.target as Element | null;
         if (target?.closest?.(`[${TRAIL_PAUSE}]`))
            return void (last = undefined);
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
      const paused = () =>
         document.hidden || (showcaseActive.value && !loading.value);

      // Not over an element with v-trail-pause (the hero's text), as the
      // pointer trail isn't: a line keeps its path, but lights nothing while
      // it's over one. Squares already lit nearby still spread a little way
      // in, as the trail's do from the pointer outside. The canvas is fixed
      // at the screen's top-left, so the elements' on-screen boxes are in its
      // coordinates. Read when a line starts and again only once the page has
      // scrolled since: reading them makes the browser lay the page out.
      let areas: DOMRect[] = [];
      let areasAt = Number.NaN; // the scroll position they were read at
      const overPaused = (x: number, y: number) => {
         if (loading.value) return false;
         if (window.scrollY !== areasAt) {
            areas = [...document.querySelectorAll(`[${TRAIL_PAUSE}]`)].map(
               (el) => el.getBoundingClientRect(),
            );
            areasAt = window.scrollY;
         }
         return areas.some(
            (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
         );
      };

      const runLine = () => {
         if (paused()) {
            waiting = true;
            return;
         }
         const width = area.clientWidth;
         const height = area.clientHeight;
         areasAt = Number.NaN; // read afresh: the text may have changed
         const vertical = Math.random() < 0.5;
         const forward = Math.random() < 0.5;
         const length = vertical ? height : width;
         const [from, to] = vertical
            ? LINES.verticalX
            : LINES.horizontalY[
                 Math.floor(Math.random() * LINES.horizontalY.length)
              ]!;
         const size = vertical ? width : height; // of the canvas, across
         const pick = () => between(from, to) * size;
         // The arc, a quadratic curve across from `start` to `end`, through
         // `middle` halfway (so its control point is 2 * middle less the
         // average of the ends), as points along it, with the distance to
         // each (so it's lit evenly, however it bends).
         const [start, end, middle] = [pick(), pick(), pick()];
         const control = 2 * middle - (start + end) / 2;
         const points: [number, number][] = [];
         const distances: number[] = [];
         for (let k = 0; k <= LINES.arcPoints; k++) {
            const t = k / LINES.arcPoints;
            const along = (forward ? t : 1 - t) * length;
            const across =
               (1 - t) ** 2 * start + 2 * t * (1 - t) * control + t ** 2 * end;
            const point: [number, number] = vertical
               ? [across, along]
               : [along, across];
            const previous = points[k - 1];
            distances.push(
               previous
                  ? distances[k - 1]! +
                       Math.hypot(
                          point[0] - previous[0],
                          point[1] - previous[1],
                       )
                  : 0,
            );
            points.push(point);
         }
         const total = distances[LINES.arcPoints]!;
         // The point `distance` px along the arc. Lightings only move forward,
         // so the piece it's on is followed rather than searched for.
         let piece = 0;
         const pointAt = (distance: number): [number, number] => {
            while (
               piece < LINES.arcPoints - 1 &&
               distances[piece + 1]! < distance
            )
               piece++;
            const [x0, y0] = points[piece]!;
            const [x1, y1] = points[piece + 1]!;
            const span = distances[piece + 1]! - distances[piece]!;
            const f = span ? (distance - distances[piece]!) / span : 0;
            return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
         };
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
            while (lit + LOOK.spacing <= Math.min(travelled, total)) {
               lit += LOOK.spacing;
               const [x, y] = pointAt(lit);
               if (!overPaused(x, y))
                  renderer.light(x, y, speed / LOOK.fastSpeed);
            }
            if (travelled < total) frame = requestAnimationFrame(step);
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
};

onBeforeUnmount(() => cleanup?.());
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/partials/pixel-ripple.scss"
></style>
