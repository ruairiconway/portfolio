<template>
   <!-- v-trail-pause: no pixel trail over the showcase (app/plugins/trailPause.ts). -->
   <section
      ref="el"
      v-trail-pause
      class="project-showcase"
      :class="{ 'is-active': activeProject }"
   >
      <div class="project-stage" :style="mediaRatios">
         <div class="project-headline-wrapper">
            <!-- aria-hidden: the active project's title, copied to fill the
                 stage, scrambling as it changes (>> HEADLINE): each project's
                 title is already a heading below (.project-meta-headline), so
                 screen readers skip this one, and its empty state isn't an
                 empty heading to them. Its lines are added by the script. -->
            <h2 ref="headline" class="project-headline" aria-hidden="true"></h2>
         </div>
         <!-- intro-pending: hidden until it comes in with the intro (useIntro). -->
         <div
            ref="frame"
            class="project-frame"
            :class="{
               'is-empty': !activeProject,
               'intro-pending': ['loading', 'pending', 'hero'].includes(intro),
            }"
         >
            <div class="m-title">
               <h3 ref="barTitle" class="p project-title"></h3>
            </div>
            <div class="m-url">
               <h4 class="p-s ext-text">
                  <Icon name="gg:external" class="ext-icon" />
                  <span ref="barUrl" class="m-url-text"></span>
               </h4>
            </div>
            <div
               class="project-media-wrapper"
               @pointermove="moveOverlayGap"
               @pointerleave="closeOverlay"
            >
               <nuxt-link
                  v-for="p in projects"
                  :key="p.path"
                  :to="p.details.projectUrl"
                  target="_blank"
                  rel="noreferrer"
                  class="project-media"
               >
                  <!-- alt: the image's Description in the CMS, or its file
                       name (app/utils/imageAlt.ts): the link's only name on
                       smaller screens, where the overlay is hidden. -->
                  <CmsImage
                     :="p.details.desktopImage"
                     :alt="imageAlt(p.details.desktopImage)"
                     fit="cover"
                     sizes="phone:100vw desktop:90vw max:1600px"
                     class="project-cover-desktop"
                  />
                  <div class="project-overlay">
                     <div class="project-overlay-top">
                        <h3 class="p project-title">{{ p.title }}</h3>
                        <h4 class="p-s ext-text">
                           <Icon name="gg:external" class="ext-icon" />
                           <span class="ext-url">{{
                              p.details.projectUrl
                           }}</span>
                        </h4>
                     </div>
                     <div class="project-overlay-bottom">
                        <p class="p-s project-desc">{{ p.details.desc }}</p>
                        <ul class="project-tags">
                           <li v-for="t in p.details.tags" class="project-tag">
                              <p class="p-s">{{ t }}</p>
                           </li>
                        </ul>
                     </div>
                  </div>
                  <!-- sizes: the mobile image is narrower than the screen (its
                       height, at most 70svh, sets its width: ~250-370px on a
                       phone, ~400-470px on a tablet), and @nuxt/image can't
                       express that, so these are fixed widths close to it.
                       They also give the browser 360, 480, 720 and 960px
                       files to choose from. -->
                  <CmsImage
                     :="p.details.mobileImage"
                     :alt="imageAlt(p.details.mobileImage)"
                     fit="cover"
                     sizes="phone:360px tablet:480px"
                     class="project-cover-mobile"
                  />
               </nuxt-link>
            </div>
         </div>
      </div>
      <div class="project-detail-wrapper">
         <div v-for="p in projects" :key="p.path" class="project-meta">
            <h2 class="project-meta-headline">{{ p.title }}</h2>
            <p class="project-meta-desc">{{ p.details.desc }}</p>
            <p class="project-meta-tags">{{ p.details.tags?.join(", ") }}</p>
         </div>
      </div>
   </section>
</template>

<script setup lang="ts">
import type { CmsImageField, ProjectsEntry } from "#cms";
import {
   animate,
   createAnimatable,
   onScroll,
   splitText,
   stagger,
   utils,
   type DOMTarget,
   type JSAnimation,
   type Scope,
   type TextSplitter,
} from "animejs";
import { flickerText } from "~/utils/flickerText";
import {
   HANDOFF_SCRAMBLE,
   SCRAMBLE,
   scrambleTo,
   setHeroText,
   useBelowFold,
   useIntro,
   useShowcaseActive,
} from "~/utils/scramble";

const props = defineProps<{ projects: ProjectsEntry[] }>();

const el = useTemplateRef("el");
const headline = useTemplateRef("headline");
const barTitle = useTemplateRef("barTitle");
const barUrl = useTemplateRef("barUrl");
const frame = useTemplateRef("frame");
const activeProject = ref<ProjectsEntry | null>(null);

// The hero scrambles its text away while a project is on screen. Reset on
// unmount, so the hero isn't left empty on another page.
const showcaseActive = useShowcaseActive();
onBeforeUnmount(() => (showcaseActive.value = false));

// >> HEADLINE =======================
// The active project's title, one word to a row, centred in the stage and
// repeated above and below to fill it: an odd number of times, so a whole
// copy is always in the middle. Every row is the same height, as many rows
// as come nearest HEADLINE.row each (whole copies only), sized to fill the
// height exactly: the font size sets it, so no letter is stretched up or
// down. Each word is stretched across the full width (useStretchToFit,
// which re-fits every frame of a scramble). Changing project, every row
// scrambles out, then the new title's rows scramble in, staggered out from
// the middle both ways. Laid out again, already in, when the stage changes
// size.
const HEADLINE = {
   row: 12.5, // rem: the height a row aims for, gap included
   gap: 0.25, // between rows, of a row's height
   stagger: 40, // ms between rows, from the middle out
};
// Its capitals' height in em (cap-height in $font-metrics): each row is
// trimmed to them (project-showcase.scss).
const CAP_HEIGHT = 0.7;
let lines: HTMLElement[] = [];
// Each row's word, in order.
let lineWords: string[] = [];
let headlineTitle = ""; // what's coming in or in, '' once it's going or gone
// Each change takes a number, so a step left over from an older one (after
// awaiting a scramble) sees it's been overtaken and stops.
let headlineRun = 0;
let headlineScramble: { animation: JSAnimation; done: () => void } | undefined;

useStretchToFit(headline, { lines: () => lines });

// The rows for `title`, each showing its word, or empty to scramble in.
const layoutHeadline = (title: string, filled: boolean) => {
   const box = headline.value;
   const space = box?.parentElement?.clientHeight ?? 0;
   const words = title.split(/\s+/).filter(Boolean);
   lines = [];
   lineWords = [];
   if (!box) return;
   if (!words.length || !space) return box.replaceChildren();
   const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
   // Copies: the odd number nearest to filling it with rows of HEADLINE.row.
   const copies = space / (HEADLINE.row * rem) / words.length;
   const count = Math.max(1, Math.round((copies - 1) / 2) * 2 + 1);
   const rows = count * words.length;
   // rows * height + (rows - 1) * gap * height = space
   const height = space / (rows + (rows - 1) * HEADLINE.gap);
   box.style.fontSize = `${height / CAP_HEIGHT}px`;
   lineWords = Array.from({ length: count }, () => words).flat();
   lines = lineWords.map((word) => {
      const line = document.createElement("span");
      line.className = "project-headline-line";
      line.style.height = `${height}px`;
      line.textContent = filled ? word : "";
      return line;
   });
   box.replaceChildren(...lines);
};

// Stops a scramble under way where it is (its promise resolves).
const stopHeadlineScramble = () => {
   headlineScramble?.animation.cancel();
   headlineScramble?.done();
   headlineScramble = undefined;
};

// Every row scrambles in to its word, or out, staggered from the middle out.
const scrambleHeadline = (into: boolean) =>
   new Promise<void>((done) => {
      stopHeadlineScramble();
      if (!lines.length) return done();
      const texts = into ? lineWords : "";
      // scrambleText's own delay: it doesn't follow the animation's.
      const scramble = {
         ...HANDOFF_SCRAMBLE,
         delay: stagger(HEADLINE.stagger, { from: "center" }),
      };
      const animation = scrambleTo(lines, texts, scramble, {
         onComplete: () => {
            headlineScramble = undefined;
            done();
         },
      });
      headlineScramble = { animation, done };
   });

// Resolves once the new title is in.
const setHeadline = async (title: string): Promise<void> => {
   if (!title) return clearHeadline();
   const run = ++headlineRun;
   if (lines.length) {
      headlineTitle = "";
      await scrambleHeadline(false);
      if (run !== headlineRun) return;
   }
   headlineTitle = title;
   layoutHeadline(title, false);
   await scrambleHeadline(true);
};

// Resolves once the headline has gone (>> HERO HANDOFF). instant: empty at
// once (the hero's text is coming in).
const clearHeadline = async (instant = false): Promise<void> => {
   const run = ++headlineRun;
   headlineTitle = "";
   if (instant) stopHeadlineScramble();
   else {
      await scrambleHeadline(false);
      if (run !== headlineRun) return;
   }
   layoutHeadline("", false);
};

// Laid out again, in, at the new size: a scramble under way stops there.
const relayoutHeadline = () => {
   if (!headlineTitle) return;
   stopHeadlineScramble();
   layoutHeadline(headlineTitle, true);
};
let headlineSize = "";
let headlineResize: ResizeObserver | undefined;
onMounted(() => {
   const wrapper = headline.value?.parentElement;
   if (!wrapper) return;
   headlineResize = new ResizeObserver(() => {
      // Not the first report, on observing, or anything but a new size.
      const size = `${wrapper.clientWidth}x${wrapper.clientHeight}`;
      if (size === headlineSize) return;
      const first = !headlineSize;
      headlineSize = size;
      if (!first) relayoutHeadline();
   });
   headlineResize.observe(wrapper);
});
onBeforeUnmount(() => {
   headlineResize?.disconnect();
   stopHeadlineScramble();
});

// >> BARS =======================
// The title above the media and the URL below it scramble from the last
// project's to the next. instant: no scramble, for putting the text back when
// the scope setup re-runs (it reverts the scrambles). With no project they
// slide behind the media as the text scrambles away (.is-empty in the
// stylesheet).
const setBars = (project: ProjectsEntry | null, instant = false) => {
   // Back to plain text, so the change scrambles the whole URL (>> EXTERNAL LINK).
   unsplitBarUrl();
   const bars: [HTMLElement | null, string][] = [
      [barTitle.value, project?.title ?? ""],
      [barUrl.value, project?.details.projectUrl ?? ""],
   ];
   for (const [bar, text] of bars) {
      if (!bar) continue;
      const isUrl = bar === barUrl.value;
      if (instant) {
         bar.textContent = text;
         if (isUrl) splitBarUrl();
         continue;
      }
      scrambleTo(bar, text, SCRAMBLE, {
         // Unless the next project's scramble has taken over.
         onComplete: () => isUrl && bar.textContent === text && splitBarUrl(),
      });
   }
};

// >> COLOURS =======================
// Both colours fade together, in one animation.
const defaultColors = { bg: "", fg: "" };
// instant: no fade, for putting the colours back when the scope setup re-runs.
const setColors = (project: ProjectsEntry | null, instant = false) => {
   const bg = project?.details.priColor || defaultColors.bg;
   const fg = project?.details.secColor || defaultColors.fg;
   if (!bg || !fg) return;
   if (instant)
      return utils.set(document.documentElement, {
         "--color-bg": bg,
         "--color-fg": fg,
      });
   // Short, shorter than the slide change: every frame of it restyles the
   // whole page (the colours are custom properties on the root), ~10-19ms a
   // frame on a slow phone.
   animate(document.documentElement, {
      "--color-bg": bg,
      "--color-fg": fg,
      duration: 200,
   });
};

// >> SCROLL =======================
// The slide showing, kept so the setup can put the slides back when it re-runs
// (a breakpoint or reduced-motion change reverts their offsets).
let mediaIndex = 0;
const scrollMedia = (curInd: number) => {
   mediaIndex = curInd;
   // A scope method, so the selector only looks inside this component. (Not
   // scope.value: onScroll can call this during the first setup, before it's set.)
   const mediaEl = utils.$(".project-media-wrapper")[0];
   if (!mediaEl) return;
   animate(mediaEl.children, {
      y: `-${curInd * 100}%`,
      overwrite: true,
      ease: "inOutQuad",
      duration: 300,
   });
};

// >> MEDIA SIZE =======================
// Every desktop image shares one size, and every mobile image another, so the
// wrapper takes its shape from the first project's (width / height, as
// --ratio-desktop and --ratio-mobile; the stylesheet picks one per breakpoint).
const ratio = (field?: CmsImageField) => {
   const { width, height } = field?.image ?? {};
   return width && height ? width / height : undefined;
};
const mediaRatios = computed(() => {
   const details = props.projects[0]?.details;
   return {
      "--ratio-desktop": ratio(details?.desktopImage),
      "--ratio-mobile": ratio(details?.mobileImage),
   };
});

// Called from the scope setup, so the observers are rebuilt each time it re-runs.
// The active project is whichever is in view, or none, checked after every
// enter and leave. Not set from the events themselves: a jump (an anchor link,
// a restored scroll position) can leave one project and land outside the
// section without passing the first or last, so no event says "none". Checked
// once all the observers have handled the scroll (a microtask), so going from
// one project to the next never passes through none.
//
// Which one is in view is read from the page, not the observers: each counts
// both its ends as out of view, so at the exact pixel where one project hands
// over to the next, neither would be. Here a project is the one whose box has
// the middle of the screen in it, top edge in, bottom edge out. The boxes
// meet edge to edge, so in the showcase there's always exactly one.
const projectAtCentre = (details: HTMLElement[]) => {
   const centre = window.innerHeight / 2;
   return details.findIndex((detail) => {
      const { top, bottom } = detail.getBoundingClientRect();
      return top <= centre && centre < bottom;
   });
};

const buildScroll = (self: Scope) => {
   let queued = false;
   const sync = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
         queued = false;
         const i = projectAtCentre(self.data.projectDetails);
         const project = props.projects[i] ?? null;
         if (project === activeProject.value) return;
         activeProject.value = project;
         if (project) self.methods.scrollMedia?.(i);
      });
   };
   // Only for when to check: projectAtCentre says what's in view.
   self.data.projectDetails.forEach((target: DOMTarget) =>
      onScroll({
         target,
         enter: "center top",
         leave: "center bottom",
         onEnter: sync,
         onLeave: sync,
      }),
   );
};

// >> SCROLL DRIFT =======================
// Off for now (felt jumpy): the frame lagged behind fast scrolling, offset by
// the scroll velocity. Uncomment this, the animatable in the scope setup and
// the useLenis callback (>> LENIS) to bring it back.
// const DRIFT = {
//    factor: -1,
//    max: 200,
// };

// >> PEEK =======================
// Before the showcase scrolls in (e.g. at the hero), the frame peeks up from
// the bottom of the screen by PEEK of its height, then slides up to its place
// (centred in the stage) as the section scrolls in, getting there as the
// section's top reaches the top of the screen. Progress p: 0 with the
// section's top at the bottom of the screen, 1 at the top.
//
// The frame's natural top is the section's top plus its offset in the stage
// (offsetTop), so at p = 0 it sits at the screen's height plus that offset;
// moving it up by the offset plus PEEK of the screen puts its top PEEK above
// the bottom. That distance shrinks to 0 at p = 1.
//
// Set as the CSS translate property, which adds to the transform the scroll
// drift animates (>> SCROLL DRIFT, off for now) instead of replacing it.
const PEEK = 0.1; // of the screen's height (the stage is 100svh)
let peekDistance = 0;
let peekProgress = 1;
const measurePeek = (frame: HTMLElement) => {
   const stage = frame.offsetParent as HTMLElement | null;
   peekDistance = frame.offsetTop + (stage?.clientHeight ?? 0) * PEEK;
};
const setPeek = (frame: HTMLElement, p: number) => {
   if (p === peekProgress) return;
   peekProgress = p;
   frame.style.translate = p >= 1 ? "" : `0 ${-(1 - p) * peekDistance}px`;
};
// Progress from the scroll position itself, on every scroll (with the
// handoff, from the same measurements, >> PAGE SCROLL): not an onScroll
// observer, which only reports while the section is in its range, so a jump
// past the whole range (an anchor link, a restored position) would leave the
// frame where it was. With reduced motion too: it only moves as the page is
// scrolled, and the intro slides the frame into it (app/utils/motion.ts).
const updatePeek = () => {
   if (!frame.value || !measured) return;
   const top = section.top - window.scrollY;
   setPeek(frame.value, utils.clamp(1 - top / window.innerHeight, 0, 1));
};

// >> OVERLAY =======================
// The overlay's row-gap in px, measured when it opens (not on every move). A
// percentage gap reads back as "50%", so it's resolved against the height.
let overlayGap = 0;
const measureGap = () => {
   const wrapper = scope.value?.data.mediaEl as HTMLElement | undefined;
   const overlayEl = scope.value?.data.overlayEl as HTMLElement | undefined;
   if (!wrapper || !overlayEl) return;
   const rowGap = getComputedStyle(overlayEl).rowGap;
   const value = parseFloat(rowGap) || 0;
   overlayGap = rowGap.endsWith("%")
      ? (value / 100) * overlayEl.clientHeight
      : value;
};

const gapRatio = (event: PointerEvent) => {
   const wrapper = scope.value?.data.mediaEl as HTMLElement | undefined;
   if (!wrapper) return 0.5;
   // The rect every move: the frame drifts while scrolling.
   const top = wrapper.getBoundingClientRect().top + wrapper.clientTop;
   const height = wrapper.clientHeight;
   const gap = overlayGap;
   return utils.clamp((event.clientY - top - gap / 2) / (height - gap), 0, 1);
};

let overlayOpen = false;

const moveOverlayGap = (event: PointerEvent) => {
   const overlay = scope.value?.data.overlay;
   if (!overlay) return;
   if (!overlayOpen) {
      if (!event.movementX && !event.movementY) return;
      overlayOpen = true;
      measureGap();
      overlay["--gap-y"](gapRatio(event), 0);
      overlay["--open"](1);
      return;
   }
   overlay["--gap-y"](gapRatio(event));
};

const closeOverlay = () => {
   overlayOpen = false;
   scope.value?.data.overlay?.["--open"](0);
};

// >> EXTERNAL LINK =======================
// The URLs keep flickering (flickerText, app/utils/flickerText.ts), but only
// the URLs on screen: the active slide's overlay while it's open (from
// desktop up), or the URL under the media (below desktop). Off screen there's
// no active project and no open overlay, so nothing changes in the DOM.
// Each overlay's URL is split into characters the first time its overlay
// opens, not all of them as the page starts (splitting is slow-ish, and the
// page's start-up holds up the loading screen, PageLoader.vue).
let urlEls: HTMLElement[] = [];
let urlSplitters: (TextSplitter | undefined)[] = [];
// The URL under the media changes with the project (>> BARS), so it's split
// again each time its new text has scrambled in.
let barUrlSplitter: TextSplitter | undefined;
const splitBarUrl = () => {
   unsplitBarUrl();
   if (barUrl.value?.textContent)
      barUrlSplitter = splitText(barUrl.value, { chars: true });
};
const unsplitBarUrl = () => {
   barUrlSplitter?.revert();
   barUrlSplitter = undefined;
};
const visibleUrls = (self: Scope) => {
   if (self.matches.desktop) return barUrlSplitter ? [barUrlSplitter] : [];
   const url = overlayOpen ? urlEls[mediaIndex] : undefined;
   if (!url) return [];
   const split = (urlSplitters[mediaIndex] ??= splitText(url, { chars: true }));
   return [split];
};
const scrambleUrls = (self: Scope) => {
   urlEls = utils.$(".ext-url") as HTMLElement[];
   return flickerText(() => visibleUrls(self));
};

// >> SCOPE =======================
const scope = useAnime(el, (self) => {
   // targets
   self.data.mediaEl = utils.$(".project-media-wrapper")[0];
   self.data.frameEl = utils.$(".project-frame")[0];
   self.data.projectDetails = utils.$(".project-meta");
   // On the frame, so the title and URL drift with the media (>> SCROLL DRIFT).
   // self.data.mediaDrift = self.matches.reduceMotion
   //    ? undefined
   //    : createAnimatable(self.data.frameEl, {
   //         y: { unit: "px" },
   //         duration: 400,
   //         ease: "out(4)",
   //      });
   // One eased follower for the overlays' shared gap and how open they are,
   // set on the media wrapper so every slide inherits it (>> OVERLAY).
   // Not below desktop: without it the pointer handlers do nothing.
   self.data.overlayEl = utils.$(".project-overlay")[0];
   overlayOpen = false;
   self.data.overlay = self.matches.desktop
      ? undefined
      : createAnimatable(self.data.mediaEl, {
           "--gap-y": { unit: "" },
           "--open": { unit: "" },
           duration: self.matches.reduceMotion ? 0 : 350,
           ease: "out(3)",
        });
   // methods
   self.add("scrollMedia", scrollMedia);
   self.add("setHeadline", setHeadline);
   self.add("setColors", setColors);
   self.add("setBars", setBars);
   setBars(activeProject.value, true);
   // colours: read the defaults (the reverted inline values are gone by now),
   // then put back the active project's, which a re-run of this setup reverts
   const root = getComputedStyle(document.documentElement);
   defaultColors.bg = root.getPropertyValue("--color-bg").trim();
   defaultColors.fg = root.getPropertyValue("--color-fg").trim();
   if (activeProject.value) setColors(activeProject.value, true);
   // scroll: put the slides back where they were, then watch for the next one
   utils.set(self.data.mediaEl.children, { y: `-${mediaIndex * 100}%` });
   buildScroll(self);
   updatePeek();
   // headline: back in, if it was (a re-run of this setup reverts scrambles)
   relayoutHeadline();
   // external link
   scrambleUrls(self);
   return () => {
      stopHeadlineScramble();
      urlSplitters.forEach((split) => split?.revert());
      urlSplitters = [];
      unsplitBarUrl();
      // Not anime's: back in place (>> PEEK), for the re-run to set again.
      (self.data.frameEl as HTMLElement).style.translate = "";
      peekProgress = 1;
      // Not left to anime's revert: back to the stylesheet's colours.
      document.documentElement.style.removeProperty("--color-bg");
      document.documentElement.style.removeProperty("--color-fg");
   };
});

// >> LENIS =======================
// The scroll drift (off, see >> SCROLL DRIFT). Every frame, so only when the
// value changes (at rest it stays 0).
// let lastDrift = 0;
// useLenis((lenis) => {
//    const drift = scope.value?.data.mediaDrift;
//    const y = utils.clamp(lenis.velocity * DRIFT.factor, -DRIFT.max, DRIFT.max);
//    if (!drift || y === lastDrift) return;
//    lastDrift = y;
//    drift.y(y);
// });

// >> HERO HANDOFF =======================
// The hero's text and the headline take turns, and the section being scrolled
// into comes first. Coverage: how much of the screen the showcase covers,
// from 0 to 1, against the section it's swapping with (the hero above it, or
// the contact form below: the same either way).
//
// - Coming in (coverage rising): the hero's text starts to go once the
//   showcase covers HANDOFF.out of the screen; the headline comes in at
//   HANDOFF.in, as its project becomes active.
// - Going out (coverage falling): the headline starts to go once the next
//   section covers HANDOFF.out (coverage below 1 - out); the hero's text comes
//   back at HANDOFF.in.
// - Whichever is coming in snaps whichever is going out to its end if it's
//   still going, so it can scramble in cleanly. Scrolling fast or jumping,
//   that's what happens: the outgoing text barely starts.
//
// Which text leaves depends on the direction, so stopping between the two
// thresholds leaves things as they are.
const HANDOFF = { out: 0.25, in: 0.5 };

// Where things stand: each true from when it starts to come in to when it
// starts to go.
let heroShown = true;
let headlineShown = false;

const hideHero = (instant = false) => {
   // Here during the hero's part of the intro (scrolled, or its scroll
   // position restored, mid-scramble): the rest of it is skipped, and the
   // frame comes in now (>> INTRO). Here before it starts (opened on the
   // showcase), the hero skips its part itself (Hero.vue).
   if (intro.value === "hero") intro.value = "frame";
   heroShown = false;
   showcaseActive.value = true;
   setHeroText(false, instant);
};
// Coming in: the headline gives way at once, whether it's showing or already
// scrambling away (headlineShown is false from when it starts to go).
const showHero = () => {
   hideHeadline(true);
   heroShown = true;
   showcaseActive.value = false;
   setHeroText(true);
};
// Coming in: the hero's text gives way at once (straight to empty, whether
// its scramble is still going or hasn't started, e.g. after a jump).
const showHeadline = () => {
   const project = activeProject.value;
   // Not under the loading screen: once it's gone (>> WATCH).
   if (headlineShown || !project || intro.value === "loading") return;
   hideHero(true);
   headlineShown = true;
   scope.value?.methods.setHeadline?.(project.title);
};
const hideHeadline = (instant = false) => {
   headlineShown = false;
   clearHeadline(instant);
};

let lastCoverage = 0;
const coverage = () => {
   const height = window.innerHeight;
   const top = section.top - window.scrollY;
   const visible = Math.min(top + section.height, height) - Math.max(top, 0);
   return utils.clamp(visible / height, 0, 1);
};

// >> BELOW FOLD: at the showcase or past it (useBelowFold), checked with the
// handoff, from the same measurements. Setting the same value again changes
// nothing, so it only updates the hero when it flips.
const belowFold = useBelowFold();
onBeforeUnmount(() => (belowFold.value = false));
const updateBelowFold = () =>
   (belowFold.value = section.top - window.scrollY <= 0);

const onHandoffScroll = () => {
   updateBelowFold();
   const c = coverage();
   const rising = c > lastCoverage;
   const falling = c < lastCoverage;
   lastCoverage = c;
   // Going first, so what comes in after can snap it.
   if (rising && heroShown && c >= HANDOFF.out) hideHero();
   if (falling && headlineShown && c < 1 - HANDOFF.out) hideHeadline();
   if (falling && !heroShown && c < HANDOFF.in) showHero();
   // Back in after turning round between the thresholds, with its project
   // still active (no new one to bring it in, see >> WATCH).
   if (rising && c >= HANDOFF.in) showHeadline();
};

// >> PAGE SCROLL =======================
// The peek and the handoff both follow the section's place on the page,
// measured when the layout may have moved, not on every scroll (usePageScroll).
const section = { top: 0, height: 0 };
let measured = false;
const measure = () => {
   if (!el.value) return;
   Object.assign(section, pageBox(el.value));
   measured = true;
   if (frame.value) measurePeek(frame.value);
   peekProgress = -1; // set again, even at the same progress
};
let stopPageScroll: (() => void) | undefined;
onMounted(() => {
   measure();
   lastCoverage = coverage();
   // Opened (or restored) with the showcase over half the screen: the hero's
   // text starts hidden. The headline comes in with its project (>> WATCH).
   if (lastCoverage >= HANDOFF.in) hideHero(true);
   updateBelowFold();
   updatePeek();
   stopPageScroll = watchPageScroll(
      {
         measure,
         scroll: () => {
            updatePeek();
            onHandoffScroll();
         },
      },
      // Already measured and set up just now.
      { immediate: false },
   );
});
onBeforeUnmount(() => stopPageScroll?.());

// >> INTRO =======================
// On first load, the frame slides up from just below the screen into its
// place (useIntro):
// - at the top (the hero), once the hero's text has scrambled in (Hero.vue),
//   into its peek
// - on the showcase, as soon as the loading screen has gone: the hero's text
//   is hidden there, so its part is skipped (Hero.vue, or hideHero if it's
//   scrolled to mid-scramble)
// - below the showcase (under half the screen still showing it, as in the
//   handoff), not at all: it's simply there.
// Hidden until then (.intro-pending). On anime's y (transform), so it adds to
// the peek's translate (>> PEEK) rather than fighting it: scrolling during
// the slide still moves it. With reduced motion too (app/utils/motion.ts).
const intro = useIntro();
const INTRO = { duration: 800, ease: "out(4)" };
let introSlide: JSAnimation | undefined;
const endIntro = () => {
   if (intro.value === "done") return;
   intro.value = "done";
   introSlide?.cancel();
   introSlide = undefined;
   const frame = scope.value?.data.frameEl as HTMLElement | undefined;
   if (frame) frame.style.transform = "";
};
watch(intro, (step) => {
   if (step !== "frame") return;
   const frame = scope.value?.data.frameEl as HTMLElement | undefined;
   // Checked now, not at load: the browser can restore a reloaded page's
   // scroll position after the intro has begun.
   const below =
      (el.value?.getBoundingClientRect().bottom ?? 0) < window.innerHeight / 2;
   if (!frame || below) return endIntro();
   // Its top to the screen's bottom edge, so it starts out of sight.
   const distance = Math.max(
      0,
      window.innerHeight - frame.getBoundingClientRect().top,
   );
   introSlide = animate(frame, {
      y: { from: distance, to: 0 },
      ...INTRO,
      onComplete: endIntro,
   });
});

// >> WATCH =======================
// A project becoming active is the headline coming in (>> HERO HANDOFF); none
// active, the headline's gone (snapped, if the hero's text hasn't already).
// Under the loading screen (opened on the showcase), nothing changes until
// it's gone: then the project showing comes in, colours, bars and headline.
watch(intro, (step, previous) => {
   if (previous === "loading" && activeProject.value)
      onProject(activeProject.value, null);
});
watch(activeProject, (project, previous) => {
   if (intro.value !== "loading") onProject(project, previous);
});
const onProject = (
   project: ProjectsEntry | null,
   previous: ProjectsEntry | null,
) => {
   scope.value?.methods.setColors?.(project);
   scope.value?.methods.setBars?.(project);
   if (!project) return headlineShown && hideHeadline(true);
   if (!previous) return showHeadline();
   if (headlineShown) scope.value?.methods.setHeadline?.(project.title);
};
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/project-showcase.scss"
></style>
