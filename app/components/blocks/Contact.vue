<template>
   <!-- In view, the headline's text scrambles in and each field slides up
        from the bottom of the window (>> IN VIEW). -->
   <section ref="el" class="contact" :class="{ 'is-pending': pending }">
      <!-- A Netlify form: Netlify finds it in the pre-rendered HTML at deploy
             (data-netlify) and stores each submission (Forms, in the Netlify
             dashboard). Sent with fetch, so the page doesn't reload; without
             JavaScript it still posts normally. bot-field is a honeypot: hidden
             from people, so anything in it marks the submission as spam. -->
      <div v-trail-pause class="headline-wrapper">
         <h2 class="h3 headline">Let's work together!</h2>
         <p class="p subheadline">All things big & small.</p>
         <p class="p subheadline">
            Find a home on the internet for your business, project, or
            portfolio.
         </p>
      </div>
      <!-- The form and, over its top once it's sent, the thanks (>> SENT). -->
      <div class="form-wrapper">
         <form
            ref="form"
            name="contact"
            method="POST"
            data-netlify="true"
            netlify-honeypot="bot-field"
            class="contact-form"
            :class="{ 'is-sent': status === 'sent' }"
            :inert="status === 'leaving' || status === 'sent'"
            @submit.prevent="submit"
         >
            <input type="hidden" name="form-name" value="contact" />
            <p class="bot-field" aria-hidden="true">
               <label>
                  Don't fill this in:
                  <input name="bot-field" tabindex="-1" autocomplete="off" />
               </label>
            </p>

            <!-- First and last name side by side (stacked on phones). -->
            <div class="field-row">
               <div class="field">
                  <label class="p-s" for="contact-first-name">First Name</label>
                  <input
                     id="contact-first-name"
                     name="first-name"
                     type="text"
                     autocomplete="given-name"
                     required
                  />
               </div>

               <div class="field">
                  <label class="p-s" for="contact-last-name">Last Name</label>
                  <input
                     id="contact-last-name"
                     name="last-name"
                     type="text"
                     autocomplete="family-name"
                     required
                  />
               </div>
            </div>

            <div class="field">
               <label class="p-s" for="contact-email">Email</label>
               <input
                  id="contact-email"
                  name="email"
                  type="email"
                  autocomplete="email"
                  required
               />
            </div>

            <div class="field">
               <label class="p-s" for="contact-company">
                  Company <span class="p-s optional">[optional]</span>
               </label>
               <input
                  id="contact-company"
                  name="company"
                  type="text"
                  autocomplete="organization"
               />
            </div>

            <div class="field">
               <label class="p-s" for="contact-budget">
                  Budget <span class="p-s optional">[optional]</span>
               </label>
               <input id="contact-budget" name="budget" type="text" />
            </div>

            <div class="field">
               <label class="p-s" for="contact-idea"
                  >Tell me about your idea</label
               >
               <textarea id="contact-idea" name="idea" rows="6" required />
            </div>

            <button
               v-scramble-hover
               type="submit"
               class="button"
               :disabled="status === 'sending'"
            >
               {{ buttonLabel }}
            </button>
            <p v-if="status === 'error'" class="error" role="alert">
               Something went wrong sending that. Please try again.
            </p>
         </form>

         <!-- Always there (empty) so screen readers announce the thanks when it
           arrives. They read the hidden copy, not the scrambling one. -->
         <p v-trail-pause class="p sent" role="status">
            <span ref="sentText" aria-hidden="true"></span>
            <span class="visually-hidden">{{ sentMessage }}</span>
         </p>
      </div>
   </section>
</template>

<script setup lang="ts">
import { animate, stagger, utils } from "animejs";
import { SCRAMBLE, scrambleTo, useIntro } from "~/utils/scramble";

const el = useTemplateRef("el");

// >> IN VIEW =======================
// The section starts with the headline's text empty and every field (and the
// button) below the bottom of the window: from the server's HTML on
// (.is-pending), so nothing shows before this takes over. Then, once each:
// - the headline's text (heading and lines) scrambles in, like the hero's,
//   once the headline's top is 20% up the screen. Each keeps its height while
//   empty, so the form doesn't jump.
// - each field slides up from the bottom edge of the window once its place in
//   the form is all in view (not further up the screen: the button, at the
//   very end of the page, never gets far up it). Fields coming in together go
//   one after another, top first. Focusing one (tabbing to it) brings it in.
// Any of them scrolled past without coming in (a jump to below it) is simply
// there, no scramble or slide: the headline once over half of it is above the
// screen (>> PASSED), a field once any of it is.
// Remembered across re-runs of the setup (on crossing the desktop breakpoint),
// so what's in stays in. With reduced motion the fields don't slide (they're
// simply there), but the headline still scrambles in (motion.ts). None of it starts
// under the loading screen (opened on the contact section): the setup runs
// again once it's gone.
const pending = ref(true);
const intro = useIntro();
const IN_VIEW = { rootMargin: "0px 0px -20% 0px" };
// >> PASSED: an observer can't see a jump from below the screen to above it
// (neither end is in its area, so nothing's reported). This one's area is
// everything above the screen instead (a margin far up past the top, and none
// of the screen): anything that lands over half up there is reported.
const PASSED = { rootMargin: "1000000px 0px -100% 0px", threshold: 0.5 };
const SLIDE = { duration: 800, ease: "out(4)", stagger: 80 };
const TEXTS =
   "div.headline-wrapper .headline, div.headline-wrapper .subheadline";
const FIELDS = "form.contact-form .field, form.contact-form button.button";
let headlineIn = false;
const fieldsIn = new WeakSet<Element>();
// The text as written, read once (later, it may be part-scrambled).
let texts: string[] | undefined;

const scope = useAnime(el, (self) => {
   if (intro.value === "loading") return;
   pending.value = false;
   if (!el.value) return;
   const wrapper = utils.$("div.headline-wrapper")[0]!;
   const textEls = utils.$(TEXTS) as HTMLElement[];
   texts ??= textEls.map((text) => text.textContent ?? "");

   // >> HEADLINE: an IntersectionObserver, as it doesn't move: the browser
   // says when it comes in, with no work on each scroll.
   const headlineIsIn = () => {
      headlineIn = true;
      inView.disconnect();
      passed.disconnect();
   };
   const inView = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      headlineIsIn();
      scrambleTo(textEls, texts ?? [], SCRAMBLE, {
         onComplete: () => utils.set(textEls, { minHeight: "" }),
      });
   }, IN_VIEW);
   const passed = new IntersectionObserver(([entry]) => {
      if ((entry?.intersectionRatio ?? 0) < 0.5) return;
      headlineIsIn();
      textEls.forEach((text, i) => (text.textContent = texts?.[i] ?? ""));
      utils.set(textEls, { minHeight: "" });
   }, PASSED);
   if (!headlineIn) {
      textEls.forEach((text) => {
         // Exact, not rounded (offsetHeight): the form mustn't move at all.
         utils.set(text, {
            minHeight: `${text.getBoundingClientRect().height}px`,
         });
         text.textContent = "";
      });
      inView.observe(wrapper);
      passed.observe(wrapper);
   }

   // >> FIELDS: checked against their places in the form on scroll, while
   // any is waiting (usePageScroll): one moved below the window never meets
   // an IntersectionObserver's screen. The places are measured when the
   // layout may have moved (offsetTop, which a transform doesn't change), so
   // each scroll is only arithmetic. The watching stops once all are in.
   // None waiting with reduced motion: they're in place already.
   const waiting = new Set(
      self.matches.reduceMotion
         ? []
         : (utils.$(FIELDS) as HTMLElement[]).filter(
              (field) => !fieldsIn.has(field),
           ),
   );
   const places = new Map<HTMLElement, { top: number; height: number }>();
   const measure = () => {
      for (const field of waiting) {
         if (!field.offsetParent) continue;
         places.set(field, {
            top: pageBox(field.offsetParent).top + field.offsetTop,
            height: field.offsetHeight,
         });
      }
      // Below the window, at its current height.
      utils.set([...waiting], { y: window.innerHeight });
   };
   const fieldIsIn = (field: HTMLElement) => {
      waiting.delete(field);
      fieldsIn.add(field);
   };
   const slide = (field: HTMLElement, top: number, i: number) => {
      fieldIsIn(field);
      // To its top on the bottom edge (both out of sight), then up.
      utils.set(field, { y: Math.max(0, window.innerHeight - top) });
      animate(field, {
         y: 0,
         duration: SLIDE.duration,
         ease: SLIDE.ease,
         delay: i * SLIDE.stagger,
      });
   };
   // Where its top would be on screen, in place.
   const screenTop = (field: HTMLElement) =>
      (places.get(field)?.top ?? 0) - window.scrollY;
   const check = () => {
      let arriving = 0;
      for (const field of waiting) {
         const place = places.get(field);
         if (!field.isConnected || !place) {
            waiting.delete(field);
            continue;
         }
         const top = screenTop(field);
         if (top < 0) {
            fieldIsIn(field);
            utils.set(field, { y: 0 });
         } else if (top + place.height <= window.innerHeight)
            slide(field, top, arriving++);
      }
      if (!waiting.size) stop();
   };
   // Tabbed to: in now (the page can't scroll to it down there).
   const onFocus = (event: FocusEvent) => {
      const field = [...waiting].find((f) => f.contains(event.target as Node));
      if (field) slide(field, screenTop(field), 0);
   };
   let stopWatching: (() => void) | undefined;
   let stopped = false;
   const stop = () => {
      stopped = true;
      stopWatching?.();
      el.value?.removeEventListener("focusin", onFocus);
   };
   el.value.addEventListener("focusin", onFocus);
   stopWatching = watchPageScroll({ measure, scroll: check });
   // All in already, on the first check (before there was anything to stop).
   if (stopped) stopWatching();

   return () => {
      inView.disconnect();
      passed.disconnect();
      stop();
      // Back to the text, in or not: anime's revert stops a scramble and
      // takes off the held heights (and the fields' moves), and a re-run
      // empties it again if it isn't in yet (measuring it with the text).
      textEls.forEach((text, i) => (text.textContent = texts?.[i] ?? ""));
   };
});

watch(intro, (step, previous) => {
   if (previous === "loading") scope.value?.refresh();
});

// >> SENT =======================
// Once it's sent, each field's box (and the button) collapses from right to
// left while its label scrambles out, top first. Then the thanks scrambles in
// over the top of the form. The form keeps its place (only hidden), so the
// page doesn't get shorter and jump while you're at the bottom of it. The same
// with reduced motion: nothing here travels (motion.ts).
const SENT = "Thanks! I'll be in touch soon.";
const COLLAPSE = { duration: 600, ease: "inOut(3)", stagger: 60 };
const form = useTemplateRef("form");
const sentText = useTemplateRef("sentText");
// What screen readers announce (the visible copy scrambles in).
const sentMessage = ref("");

const showSent = () => {
   status.value = "sent";
   sentMessage.value = SENT;
   if (sentText.value) scrambleTo(sentText.value, SENT);
};

const leave = async () => {
   if (!form.value) return showSent();
   status.value = "leaving";
   const boxes = [
      ...form.value.querySelectorAll<HTMLElement>(
         ".field input, .field textarea, button.button",
      ),
   ];
   const labels = [...form.value.querySelectorAll<HTMLElement>(".field label")];
   // Emptied, a label would lose its height and the fields would move up.
   labels.forEach((label) =>
      utils.set(label, {
         minHeight: `${label.getBoundingClientRect().height}px`,
      }),
   );
   await Promise.all([
      animate(boxes, {
         clipPath: ["inset(0% 0% 0% 0%)", "inset(0% 100% 0% 0%)"],
         duration: COLLAPSE.duration,
         ease: COLLAPSE.ease,
         delay: stagger(COLLAPSE.stagger),
      }),
      scrambleTo(labels, "", SCRAMBLE, { delay: stagger(COLLAPSE.stagger) }),
   ]);
   showSent();
};

// >> SUBMIT =======================
// Netlify takes the fields url-encoded, posted to any static page (here the
// home page), with form-name saying which form.
const status = ref<"idle" | "sending" | "leaving" | "sent" | "error">("idle");
const buttonLabel = computed(() =>
   status.value === "sending"
      ? "Sending…"
      : status.value === "leaving" || status.value === "sent"
        ? "Sent"
        : "Send",
);
const submit = async (event: Event) => {
   const form = event.target as HTMLFormElement;
   status.value = "sending";
   try {
      const body = new URLSearchParams(
         new FormData(form) as unknown as Record<string, string>,
      );
      const response = await fetch("/", {
         method: "POST",
         headers: { "Content-Type": "application/x-www-form-urlencoded" },
         body: body.toString(),
      });
      if (!response.ok) throw new Error(`${response.status}`);
   } catch {
      status.value = "error";
      return;
   }
   leave();
};
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/contact.scss"
></style>
