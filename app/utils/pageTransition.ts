import { animate } from 'animejs'
import type { TransitionProps } from 'vue'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The page, plus anything outside it marked with data-page-transition (e.g. the
 * footer in SiteFooter.vue). Those stay on screen between pages, so they can't
 * be part of Vue's transition, but they fade out and back in with the page.
 * This also hides the footer jumping up while there's briefly no page between
 * the old one leaving and the new one entering.
 */
const targets = (page: Element) => [page, ...document.querySelectorAll('[data-page-transition]')]

/**
 * Default page transition, animated with anime.js. Used on <NuxtPage> in app.vue.
 * The old page fades out, then the new one fades in while rising slightly.
 * With reduced motion, pages swap instantly.
 *
 * To change it per page, set `definePageMeta({ pageTransition: … })` in that page.
 */
export const pageTransition: TransitionProps = {
   mode: 'out-in',
   css: false,

   onLeave(el, done) {
      if (reducedMotion()) return done()
      // The page is removed afterwards. The other targets stay hidden (opacity 0)
      // until onEnter fades them back in.
      animate(targets(el), { opacity: [1, 0], duration: 180, ease: 'in(2)', onComplete: () => done() })
   },

   onEnter(el, done) {
      if (reducedMotion()) return done()
      const elements = targets(el) as HTMLElement[]
      animate(elements, {
         opacity: [0, 1],
         y: ['0.5rem', 0],
         duration: 320,
         ease: 'out(3)',
         onComplete: () => {
            // Remove the inline styles, so nothing is left with a `transform`
            // (which would break `position: fixed` inside it), and the opacity: 0
            // onLeave left on the elements outside the page.
            for (const element of elements) {
               element.style.removeProperty('opacity')
               element.style.removeProperty('transform')
            }
            done()
         },
      })
   },
}
