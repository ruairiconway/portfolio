import { animate, scrambleText, type JSAnimation } from 'animejs'
import type { ObjectDirective } from 'vue'
import { SCRAMBLE } from '~/utils/scramble'

/**
 * v-scramble-hover: the element's text keeps scrambling while a mouse is over
 * it, and settles back to its text when the mouse leaves.
 *
 *   <button v-scramble-hover type="submit">{{ label }}</button>
 *
 * Only the element's first text node changes (its other children are left
 * alone), and only its characters are written, never the node itself, so Vue
 * can still update the text: if it changes mid-hover, the scramble carries on
 * towards the new text. Not on touch (no hover) or with reduced motion.
 */

// How long one scramble lasts. While hovering it repeats, each time starting
// fully scrambled (override: true); leaving settles it in SETTLE_MS.
const LOOP_MS = 600
const SETTLE_MS = 300

type State = {
   node?: Text
   label: string
   // What the scramble last wrote: if the node says something else, Vue changed it.
   written?: string
   hovering: boolean
   animation?: JSAnimation
   enter: (event: PointerEvent) => void
   leave: () => void
}

const states = new WeakMap<HTMLElement, State>()

const firstText = (el: HTMLElement) =>
   [...el.childNodes].find((node): node is Text => node.nodeType === Node.TEXT_NODE && !!(node as Text).data.trim())

// scrambleText reads and writes `textContent`: this points it at the text node.
const proxyFor = (state: State) => ({
   get textContent() {
      return state.node?.data ?? ''
   },
   set textContent(value: string) {
      state.written = value
      if (state.node) state.node.data = value
   },
})

const scramble = (el: HTMLElement, state: State) => {
   state.animation?.cancel()
   state.node = firstText(el)
   if (!state.node) return
   state.animation = animate(proxyFor(state), {
      textContent: scrambleText({
         ...SCRAMBLE,
         text: state.label,
         override: true,
         duration: state.hovering ? LOOP_MS : SETTLE_MS,
      }),
      loop: state.hovering,
      onComplete: () => {
         state.animation = undefined
         // Keeps the width it had while scrambling until now (see enter).
         el.style.minWidth = ''
      },
   })
}

const scrambleHover: ObjectDirective<HTMLElement> = {
   mounted(el) {
      const state: State = {
         label: '',
         hovering: false,
         enter: (event) => {
            if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
            const node = firstText(el)
            if (!node) return
            // Mid-settle, the node holds scrambled characters: keep the label.
            if (!state.animation) state.label = node.data
            state.hovering = true
            // Scrambled characters are wider or narrower than the text: hold
            // the width so the element doesn't jitter.
            el.style.minWidth = `${el.getBoundingClientRect().width}px`
            scramble(el, state)
         },
         leave: () => {
            if (!state.hovering) return
            state.hovering = false
            scramble(el, state)
         },
      }
      states.set(el, state)
      el.addEventListener('pointerenter', state.enter)
      el.addEventListener('pointerleave', state.leave)
   },

   updated(el) {
      const state = states.get(el)
      if (!state?.animation) return
      // Vue replaced the text (or its node): scramble to the new text instead.
      const node = firstText(el)
      if (!node || (node === state.node && node.data === state.written)) return
      state.label = node.data
      scramble(el, state)
   },

   beforeUnmount(el) {
      const state = states.get(el)
      if (!state) return
      state.animation?.cancel()
      el.removeEventListener('pointerenter', state.enter)
      el.removeEventListener('pointerleave', state.leave)
      states.delete(el)
   },

   // Nothing to render on the server.
   getSSRProps: () => ({}),
}

export default defineNuxtPlugin((nuxtApp) => {
   nuxtApp.vueApp.directive('scramble-hover', scrambleHover)
})
