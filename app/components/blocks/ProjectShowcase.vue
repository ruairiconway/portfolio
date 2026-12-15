<template>
   <section ref="el" class="project-showcase">
      <div class="project-stage" :style="mediaRatios">
         <div class="project-headline-wrapper">
            <h2 ref="headline" v-once class="project-headline">
               {{ activeProject?.title }}
            </h2>
         </div>
         <div class="project-frame" :class="{ 'is-empty': !activeProject }">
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
                  <CmsImage
                     :="p.details.desktopImage"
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
                  <CmsImage
                     :="p.details.mobileImage"
                     fit="cover"
                     sizes="phone:100vw tablet:480px"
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
   createTimer,
   onScroll,
   scrambleText,
   splitText,
   utils,
   type DOMTarget,
   type Scope,
   type TextSplitter,
} from "animejs";

const props = defineProps<{ projects: ProjectsEntry[] }>();

const el = useTemplateRef("el");
const headline = useTemplateRef("headline");
const barTitle = useTemplateRef("barTitle");
const barUrl = useTemplateRef("barUrl");
const activeProject = ref<ProjectsEntry | null>(null);

// >> SCRAMBLE =======================
// How the headline and the bars scramble from one project's text to the next.
const SCRAMBLE = {
   chars: "A-Z0-9!%#",
   perturbation: 1,
   settleRate: 6,
   duration: 600,
   override: " ",
   from: "random",
} as const;

// >> HEADLINE =======================
let splitter: TextSplitter | undefined;
const splitHeadline = () =>
   (splitter = splitText(headline.value!, {
      words: { class: "project-headline-word" },
   }));

useStretchToFit(headline, {
   lines: () => splitter?.words,
});

const setHeadline = (title: string) => {
   if (!headline.value) return;
   if (!title) return clearHeadline();
   const previous = splitter?.words.map((word) => word.textContent ?? "") ?? [];
   splitter?.revert();
   headline.value.textContent = title;
   const words: HTMLElement[] = splitHeadline().words;
   if (scope.value?.matches.reduceMotion) return;

   const next = words.map((word) => word.textContent ?? "");
   words.forEach((word, i) => (word.textContent = previous[i] ?? ""));
   animate(words, {
      innerHTML: scrambleText({
         text: (_target, i) => next[i] ?? "",
         ...SCRAMBLE,
      }),
   });
};

const clearHeadline = () => {
   const current = splitter;
   const empty = () => {
      if (splitter !== current || !headline.value) return;
      splitter?.revert();
      headline.value.textContent = "";
      splitHeadline();
   };
   if (!current?.words.length || scope.value?.matches.reduceMotion)
      return empty();
   animate(current.words, {
      innerHTML: scrambleText({ text: "", ...SCRAMBLE }),
      onComplete: empty,
   });
};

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
      if (instant || scope.value?.matches.reduceMotion) {
         bar.textContent = text;
         if (isUrl) splitBarUrl();
         continue;
      }
      animate(bar, {
         innerHTML: scrambleText({ text, ...SCRAMBLE }),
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
   animate(document.documentElement, { "--color-bg": bg, "--color-fg": fg });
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
const buildScroll = (self: Scope) => {
   self.data.projectDetails.forEach((target: DOMTarget, i: number) => {
      onScroll({
         target,
         enter: "center top",
         leave: "center bottom",
         onEnter: () => {
            activeProject.value = props.projects[i] ?? null;
            self.methods.scrollMedia?.(i);
         },
         onLeaveBackward: () => {
            if (i != 0) return;
            activeProject.value = null;
         },
         onLeaveForward: () => {
            if (i != props.projects.length - 1) return;
            activeProject.value = null;
         },
      });
   });
};

// >> SCROLL DRIFT =======================
const DRIFT = {
   factor: -1,
   max: 200,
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
// Characters of the URL scramble one at a time at random, each for
// EXT.scrambleMs before settling back. Every EXT.tickMs, one URL in
// EXT.chance picks a random character that isn't already scrambling.
// Only URLs on screen: the active slide's overlay while it's open (from
// desktop up), or the URL under the media (below desktop). Off screen there's
// no active project and no open overlay, so nothing changes in the DOM.
const EXT = { scrambleMs: 200, tickMs: 60, chance: 0.5 };
let urlSplitters: TextSplitter[] = [];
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
   const overlayUrl = overlayOpen ? urlSplitters[mediaIndex] : undefined;
   return overlayUrl ? [overlayUrl] : [];
};
const scrambleUrls = (self: Scope) => {
   urlSplitters = utils
      .$(".ext-url")
      .map((url) => splitText(url as HTMLElement, { chars: true }));
   const busy = new WeakSet<Element>();
   return createTimer({
      duration: EXT.tickMs,
      loop: true,
      onLoop: () => {
         for (const { chars } of visibleUrls(self)) {
            if (Math.random() > EXT.chance) continue;
            const char = utils.randomPick(
               chars as HTMLElement[],
            ) as HTMLElement;
            if (!char || busy.has(char)) continue;
            busy.add(char);
            animate(char, {
               innerHTML: scrambleText({
                  duration: EXT.scrambleMs,
                  settleDuration: EXT.scrambleMs,
               }),
               onComplete: () => busy.delete(char),
            });
         }
      },
   });
};

// >> SCOPE =======================
const scope = useAnime(el, (self) => {
   // targets
   self.data.mediaEl = utils.$(".project-media-wrapper")[0];
   self.data.frameEl = utils.$(".project-frame")[0];
   self.data.projectDetails = utils.$(".project-meta");
   // On the frame, so the title and URL drift with the media (>> SCROLL DRIFT).
   self.data.mediaDrift = self.matches.reduceMotion
      ? undefined
      : createAnimatable(self.data.frameEl, {
           y: { unit: "px" },
           duration: 400,
           ease: "out(4)",
        });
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
   // headline
   splitHeadline();
   // external link
   if (!self.matches.reduceMotion) scrambleUrls(self);
   return () => {
      splitter?.revert();
      urlSplitters.forEach((split) => split.revert());
      urlSplitters = [];
      unsplitBarUrl();
      // Not left to anime's revert: back to the stylesheet's colours.
      document.documentElement.style.removeProperty("--color-bg");
      document.documentElement.style.removeProperty("--color-fg");
   };
});

// >> LENIS =======================
// Every frame, so only when the value changes (at rest it stays 0).
let lastDrift = 0;
useLenis((lenis) => {
   const drift = scope.value?.data.mediaDrift;
   const y = utils.clamp(lenis.velocity * DRIFT.factor, -DRIFT.max, DRIFT.max);
   if (!drift || y === lastDrift) return;
   lastDrift = y;
   drift.y(y);
});

// >> WATCH =======================
watch(activeProject, (project) => {
   scope.value?.methods.setHeadline?.(project?.title ?? "");
   scope.value?.methods.setColors?.(project);
   scope.value?.methods.setBars?.(project);
});
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/project-showcase.scss"
></style>
