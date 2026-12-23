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
            <h2 ref="headline" v-once class="project-headline">
               {{ activeProject?.title }}
            </h2>
         </div>
         <!-- intro-pending: hidden until it comes in with the intro (useIntro). -->
         <div
            class="project-frame"
            :class="{
               'is-empty': !activeProject,
               'intro-pending': intro === 'pending' || intro === 'hero',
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
   scrambleText,
   splitText,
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
const activeProject = ref<ProjectsEntry | null>(null);

// The hero scrambles its text away while a project is on screen. Reset on
// unmount, so the hero isn't left empty on another page.
const showcaseActive = useShowcaseActive();
onBeforeUnmount(() => (showcaseActive.value = false));

// >> HEADLINE =======================
let splitter: TextSplitter | undefined;
const splitHeadline = () =>
   (splitter = splitText(headline.value!, {
      words: { class: "project-headline-word" },
   }));

useStretchToFit(headline, {
   lines: () => splitter?.words,
});

// Resolves once the headline has gone, when it's cleared (>> HERO HANDOFF).
const setHeadline = (title: string): Promise<void> | void => {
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
         ...HANDOFF_SCRAMBLE,
      }),
   });
};

// instant: empty at once (the hero's text is coming in, >> HERO HANDOFF),
// leaving a scramble under way to finish on the words it's replaced.
const clearHeadline = (instant = false): Promise<void> => {
   const current = splitter;
   const empty = () => {
      if (splitter !== current || !headline.value) return;
      splitter?.revert();
      headline.value.textContent = "";
      splitHeadline();
   };
   if (instant || !current?.words.length || scope.value?.matches.reduceMotion) {
      empty();
      return Promise.resolve();
   }
   return new Promise((done) => {
      animate(current.words, {
         innerHTML: scrambleText({ text: "", ...HANDOFF_SCRAMBLE }),
         onComplete: () => {
            empty();
            done();
         },
      });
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
   // Short, and as long as the slide change: every frame of it restyles the
   // whole page (the colours are custom properties on the root).
   animate(document.documentElement, {
      "--color-bg": bg,
      "--color-fg": fg,
      duration: 300,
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
// Progress from the scroll position itself, on every scroll: not an onScroll
// observer, which only reports while the section is in its range, so a jump
// past the whole range (an anchor link, a restored position) would leave the
// frame where it was. Returns its cleanup.
const buildPeek = (self: Scope) => {
   const frame = self.data.frameEl as HTMLElement;
   const section = el.value;
   if (!section || self.matches.reduceMotion) return;
   // The section's top on the page (px from its top), measured with the
   // frame's offset and again on resize, not on every scroll.
   let sectionTop = 0;
   const measure = () => {
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      measurePeek(frame);
      peekProgress = -1;
      update();
   };
   const update = () => {
      const height = window.innerHeight;
      const top = sectionTop - window.scrollY;
      setPeek(frame, utils.clamp(1 - top / height, 0, 1));
   };
   window.addEventListener("scroll", update, { passive: true });
   window.addEventListener("resize", measure);
   measure();
   return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", measure);
   };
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
   const stopPeek = buildPeek(self);
   // headline
   splitHeadline();
   // external link
   if (!self.matches.reduceMotion) scrambleUrls(self);
   return () => {
      splitter?.revert();
      urlSplitters.forEach((split) => split.revert());
      urlSplitters = [];
      unsplitBarUrl();
      // Not anime's: back in place (>> PEEK), e.g. for reduced motion.
      stopPeek?.();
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
   // Here before the intro's done (e.g. the page's scroll position restored
   // as it loads): the rest of it is off, and the frame is simply there,
   // its slide ended where it's got to (>> INTRO).
   endIntro();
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
   if (headlineShown || !project) return;
   hideHero(true);
   headlineShown = true;
   scope.value?.methods.setHeadline?.(project.title);
};
const hideHeadline = (instant = false) => {
   headlineShown = false;
   clearHeadline(instant);
};

// The section's place on the page, measured on resize, not on every scroll.
let sectionTop = 0;
let sectionHeight = 0;
let lastCoverage = 0;
const measureSection = () => {
   if (!el.value) return;
   const rect = el.value.getBoundingClientRect();
   sectionTop = rect.top + window.scrollY;
   sectionHeight = rect.height;
};
const coverage = () => {
   const height = window.innerHeight;
   const top = sectionTop - window.scrollY;
   const visible = Math.min(top + sectionHeight, height) - Math.max(top, 0);
   return utils.clamp(visible / height, 0, 1);
};

// >> BELOW FOLD: at the showcase or past it (useBelowFold), checked with the
// handoff, from the same measurements. Setting the same value again changes
// nothing, so it only updates the hero when it flips.
const belowFold = useBelowFold();
onBeforeUnmount(() => (belowFold.value = false));
const updateBelowFold = () =>
   (belowFold.value = sectionTop - window.scrollY <= 0);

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

onMounted(() => {
   measureSection();
   lastCoverage = coverage();
   // Opened (or restored) with the showcase over half the screen: the hero's
   // text starts hidden. The headline comes in with its project (>> WATCH).
   if (lastCoverage >= HANDOFF.in) hideHero(true);
   updateBelowFold();
   window.addEventListener("scroll", onHandoffScroll, { passive: true });
   window.addEventListener("resize", measureSection);
});
onBeforeUnmount(() => {
   window.removeEventListener("scroll", onHandoffScroll);
   window.removeEventListener("resize", measureSection);
});

// >> INTRO =======================
// On first load at the top, once the hero's text has scrambled in (useIntro,
// Hero.vue), the frame slides up into its peek from just below the screen.
// Hidden until then (.intro-pending). On anime's y (transform), so it adds to
// the peek's translate (>> PEEK) rather than fighting it: scrolling during
// the slide still moves it.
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
   // At the showcase or below it (its top at or above the screen's top):
   // the frame is simply there. Checked now, not at load, as the browser can
   // restore a reloaded page's scroll position after the intro has begun.
   const atOrBelow = (el.value?.getBoundingClientRect().top ?? 0) <= 0;
   if (!frame || atOrBelow) return endIntro();
   // Its top to the screen's bottom edge, so it starts out of sight.
   const below = Math.max(
      0,
      window.innerHeight - frame.getBoundingClientRect().top,
   );
   introSlide = animate(frame, {
      y: { from: below, to: 0 },
      ...INTRO,
      onComplete: endIntro,
   });
});

// >> WATCH =======================
// A project becoming active is the headline coming in (>> HERO HANDOFF); none
// active, the headline's gone (snapped, if the hero's text hasn't already).
watch(activeProject, (project, previous) => {
   scope.value?.methods.setColors?.(project);
   scope.value?.methods.setBars?.(project);
   if (!project) return headlineShown && hideHeadline(true);
   if (!previous) return showHeadline();
   if (headlineShown) scope.value?.methods.setHeadline?.(project.title);
});
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/project-showcase.scss"
></style>
