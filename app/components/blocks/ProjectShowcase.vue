<template>
   <section ref="el" class="project-showcase">
      <div class="project-stage">
         <div class="project-headline-wrapper">
            <h2 ref="headline" v-once class="project-headline">
               {{ activeProject?.title }}
            </h2>
         </div>
         <!-- The hover state is on the wrapper, shared by every slide (>> OVERLAY). -->
         <div
            class="project-media-wrapper"
            @pointermove="moveOverlayGap"
            @pointerleave="closeOverlay"
         >
            <nuxt-link
               v-for="(p, i) in projects"
               :key="i"
               :to="p.details.projectUrl"
               target="_blank"
               rel="noreferrer"
               class="project-media"
            >
               <CmsImage
                  :="p.details.image"
                  fit="cover"
                  class="project-cover"
               />
               <div class="project-overlay">
                  <div class="project-overlay-top">
                     <h3 class="p">{{ p.title }}</h3>
                     <h4 class="p-s ext-text">
                        <Icon name="gg:external" class="ext-icon" />
                        <span class="ext-url">{{ p.details.projectUrl }}</span>
                     </h4>
                  </div>
                  <div class="project-overlay-bottom">
                     <h4 class="p-s">{{ p.details.tags }}</h4>
                     <h4 class="p-s">{{ p.details.secColor }}</h4>
                  </div>
               </div>
            </nuxt-link>
         </div>
      </div>
      <div class="project-detail-wrapper">
         <div v-for="(p, i) in projects" :key="i" class="project-meta">
            <h2 class="project-meta-headline">{{ p.title }}</h2>
            <p class="project-meta-desc">{{ p.details.tags }}</p>
         </div>
      </div>
   </section>
</template>

<script setup lang="ts">
import type { ProjectsEntry } from "#cms";
import {
   animate,
   createAnimatable,
   createTimer,
   onScroll,
   scrambleText,
   splitText,
   utils,
   type DOMTarget,
   type TextSplitter,
} from "animejs";

const props = defineProps<{ projects: ProjectsEntry[] }>();

const el = useTemplateRef("el");
const headline = useTemplateRef("headline");
const activeProject = ref<ProjectsEntry | null>(null);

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
         chars: "A-Z0-9!%#",
         perturbation: 1,
         settleRate: 6,
         duration: 600,
         override: " ",
         from: "random",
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
      innerHTML: scrambleText({
         text: "",
         chars: "A-Z0-9!%#",
         perturbation: 1,
         settleRate: 6,
         duration: 600,
         override: " ",
         from: "random",
      }),
      onComplete: empty,
   });
};

// >> COLOURS =======================
// The background changes with a watercolour wash (useColorWash), the text
// colour with a plain fade.
const { wash } = useColorWash();
const defaultColors = { bg: "", fg: "" };
const setColors = (project: ProjectsEntry | null) => {
   const bg = project?.details.priColor || defaultColors.bg;
   const fg = project?.details.secColor || defaultColors.fg;
   if (!bg || !fg) return;
   // wash(bg);
   animate(document.documentElement, { "--color-bg": bg });
   animate(document.documentElement, { "--color-fg": fg });
};

// >> SCROLL =======================
const scrollMedia = (curInd: number) => {
   if (!scope.value!.data?.mediaEl) return;
   animate(scope.value!.data.mediaEl.children, {
      y: `-${curInd * 100}%`,
      overwrite: true,
      ease: "inOutQuad",
      duration: 300,
   });
};

const buildScroll = () => {
   scope.value!.data.projectDetails.forEach((target: DOMTarget, i: number) => {
      onScroll({
         target,
         enter: "center top",
         leave: "center bottom",
         onEnter: () => {
            activeProject.value = props.projects[i] ?? null;
            scope.value!.methods?.scrollMedia?.(i);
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
const gapRatio = (event: PointerEvent) => {
   const wrapper = scope.value?.data.mediaEl as HTMLElement | undefined;
   const overlayEl = scope.value?.data.overlayEl as HTMLElement | undefined;
   if (!wrapper || !overlayEl) return 0.5;
   const top = wrapper.getBoundingClientRect().top + wrapper.clientTop;
   const height = wrapper.clientHeight;
   const gap = parseFloat(getComputedStyle(overlayEl).rowGap) || 0;
   return utils.clamp((event.clientY - top - gap / 2) / (height - gap), 0, 1);
};

let overlayOpen = false;

const moveOverlayGap = (event: PointerEvent) => {
   const overlay = scope.value?.data.overlay;
   if (!overlay) return;
   if (!overlayOpen) {
      if (!event.movementX && !event.movementY) return;
      overlayOpen = true;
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
const EXT = { scrambleMs: 200, tickMs: 60, chance: 0.5 };
let urlSplitters: TextSplitter[] = [];
const scrambleUrls = () => {
   urlSplitters = utils
      .$(".ext-url")
      .map((url) => splitText(url as HTMLElement, { chars: true }));
   const busy = new WeakSet<Element>();
   return createTimer({
      duration: EXT.tickMs,
      loop: true,
      onLoop: () => {
         for (const { chars } of urlSplitters) {
            if (Math.random() > EXT.chance) continue;
            const char = utils.randomPick(chars as HTMLElement[]) as HTMLElement;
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
   self.data.projectDetails = utils.$(".project-meta");
   self.data.mediaDrift = self.matches.reduceMotion
      ? undefined
      : createAnimatable(self.data.mediaEl, {
           y: { unit: "px" },
           duration: 400,
           ease: "out(4)",
        });
   // One eased follower for the overlays' shared gap and how open they are,
   // set on the media wrapper so every slide inherits it (>> OVERLAY).
   self.data.overlayEl = utils.$(".project-overlay")[0];
   self.data.overlay = createAnimatable(self.data.mediaEl, {
      "--gap-y": { unit: "" },
      "--open": { unit: "" },
      duration: self.matches.reduceMotion ? 0 : 350,
      ease: "out(3)",
   });
   // methods
   self.add("buildScroll", buildScroll);
   self.add("scrollMedia", scrollMedia);
   self.add("setHeadline", setHeadline);
   self.add("setColors", setColors);
   const root = getComputedStyle(document.documentElement);
   defaultColors.bg = root.getPropertyValue("--color-bg").trim();
   defaultColors.fg = root.getPropertyValue("--color-fg").trim();
   // headline
   splitHeadline();
   // external link
   if (!self.matches.reduceMotion) scrambleUrls();
   return () => {
      splitter?.revert();
      urlSplitters.forEach((split) => split.revert());
      urlSplitters = [];
      // The wash sets --color-bg outside anime's scope, so reset it here.
      document.documentElement.style.removeProperty("--color-bg");
   };
});

// >> LENIS =======================
useLenis((lenis) => {
   const drift = scope.value?.data.mediaDrift;
   drift?.y(utils.clamp(lenis.velocity * DRIFT.factor, -DRIFT.max, DRIFT.max));
});

// >> LIFECYCLE =======================
onMounted(() => {
   scope.value?.methods.buildScroll?.();
});

// >> WATCH =======================
watch(activeProject, (project) => {
   scope.value?.methods.setHeadline?.(project?.title ?? "");
   scope.value?.methods.setColors?.(project);
});
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/project-showcase.scss"
></style>
