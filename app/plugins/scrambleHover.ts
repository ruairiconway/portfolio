import { createTimer, utils, type Timer } from 'animejs'
import type { ObjectDirective } from 'vue'
import { FLICKER } from '~/utils/flickerText'

/**
 * Hover flicker: while a mouse is over the element, its text flickers like the
 * hero's description (flickerText, app/utils/flickerText.ts): every
 * FLICKER.tickMs, with FLICKER.chance, a random character scrambles for
 * FLICKER.scrambleMs, then settles. When the mouse leaves, the characters
 * still scrambling finish and it stops.
 *
 * On anything with the class in SELECTOR (e.g. links in CMS rich text, which
 * can't take a directive), or with the directive:
 *
 *   <a class="text-link" href="…">…</a>
 *   <button v-scramble-hover type="submit">{{ label }}</button>
 *
 * Not flickerText itself: that needs the text split into a span per character
 * (splitText), which replaces the text node Vue updates. This writes the
 * characters into the element's first text node instead (its other children
 * are left alone), so Vue can still change the text, even mid-hover. Not on
 * touch (no hover) or with reduced motion.
 */
const SELECTOR = '.text-link'

// As flickerText's scramble (anime.js scrambleText's defaults): these
// characters, a new one SETTLE_RATE times a second.
const CHARS = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!%#_']
const SETTLE_RATE = 30

type State = {
   node?: Text
   label: string
   // What was last written: if the node says something else, Vue changed it.
   written?: string
   hovering: boolean
   // Scrambling characters: index -> when it settles (performance.now()).
   busy: Map<number, number>
   // Each scrambling character's current stand-in.
   shown: Map<number, string>
   step: number
   timer?: Timer
}

const states = new WeakMap<HTMLElement, State>()
const stateOf = (el: HTMLElement) => {
   let state = states.get(el)
   if (!state) states.set(el, (state = { label: '', hovering: false, busy: new Map(), shown: new Map(), step: -1 }))
   return state
}

const firstText = (el: HTMLElement) =>
   [...el.childNodes].find((node): node is Text => node.nodeType === Node.TEXT_NODE && !!(node as Text).data.trim())

// One more character starts scrambling, if one's free (not a space, not
// already scrambling).
const pick = (state: State) => {
   if (Math.random() > FLICKER.chance) return
   const free = [...state.label].flatMap((char, i) => (char.trim() && !state.busy.has(i) ? [i] : []))
   const i = utils.randomPick(free) as number | undefined
   if (i !== undefined) state.busy.set(i, performance.now() + FLICKER.scrambleMs)
}

// Writes the label with each scrambling character swapped for a random one
// (a new one every 1 / SETTLE_RATE s). Stops once nothing is scrambling and
// the mouse has left.
const render = (el: HTMLElement, state: State) => {
   // Gone from the page mid-hover (no pointerout comes then).
   if (!el.isConnected) return stop(el, state)
   // Vue changed the text (or replaced its node): flicker the new text.
   const node = firstText(el)
   if (node && (node !== state.node || node.data !== state.written)) {
      state.node = node
      state.label = state.written = node.data
      state.busy.clear()
      state.shown.clear()
   }
   const now = performance.now()
   const step = Math.floor((now * SETTLE_RATE) / 1000)
   const refresh = step !== state.step
   state.step = step
   for (const [i, end] of state.busy) {
      if (now >= end || i >= state.label.length) {
         state.busy.delete(i)
         state.shown.delete(i)
      } else if (refresh || !state.shown.has(i)) state.shown.set(i, utils.randomPick(CHARS) as string)
   }
   const text = [...state.label].map((char, i) => state.shown.get(i) ?? char).join('')
   if (state.node && text !== state.node.data) state.node.data = state.written = text
   if (!state.hovering && !state.busy.size) stop(el, state)
}

const stop = (el: HTMLElement, state: State) => {
   state.timer?.cancel()
   state.timer = undefined
   state.busy.clear()
   state.shown.clear()
   if (state.node) state.node.data = state.written = state.label
   // Keeps the width it had while flickering until now (see hoverStart).
   el.style.minWidth = ''
}

const hoverStart = (el: HTMLElement, event: PointerEvent) => {
   if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
   const state = stateOf(el)
   if (!state.timer) {
      // Not still settling from the last hover (when the node holds stand-ins).
      state.node = firstText(el)
      if (!state.node) return
      state.label = state.written = state.node.data
      // Stand-ins are wider or narrower than the characters they replace:
      // hold the width so the element doesn't jitter. (No effect on an inline
      // element, e.g. a link in text; the body font is monospaced anyway.)
      el.style.minWidth = `${el.getBoundingClientRect().width}px`
      state.timer = createTimer({
         duration: FLICKER.tickMs,
         loop: true,
         onLoop: () => state.hovering && pick(state),
         onUpdate: () => render(el, state),
      })
   }
   state.hovering = true
   // The first straight away, so the hover answers at once.
   pick(state)
}

const hoverEnd = (el: HTMLElement) => {
   const state = states.get(el)
   if (state) state.hovering = false
}

// >> CLASS =======================
// One pair of listeners on the document for every SELECTOR element, present
// or future. pointerover/out bubble (enter/leave don't), so they also fire
// moving between an element's own children: only a move in from outside it,
// or out to outside it, counts.
const DIRECTIVE = 'data-scramble-hover'
const fromEvent = (event: PointerEvent) => {
   const el = (event.target as Element | null)?.closest?.(SELECTOR) as HTMLElement | null
   // The directive handles its own (an element could have both).
   if (!el || el.hasAttribute(DIRECTIVE)) return
   const related = event.relatedTarget as Node | null
   return related && el.contains(related) ? undefined : el
}
const listen = () => {
   document.addEventListener('pointerover', (event) => {
      const el = fromEvent(event)
      if (el) hoverStart(el, event)
   })
   document.addEventListener('pointerout', (event) => {
      const el = fromEvent(event)
      if (el) hoverEnd(el)
   })
}

// >> DIRECTIVE =======================
const listeners = new WeakMap<HTMLElement, { enter: (event: PointerEvent) => void; leave: () => void }>()
const scrambleHover: ObjectDirective<HTMLElement> = {
   mounted(el) {
      const handlers = { enter: (event: PointerEvent) => hoverStart(el, event), leave: () => hoverEnd(el) }
      listeners.set(el, handlers)
      el.setAttribute(DIRECTIVE, '')
      el.addEventListener('pointerenter', handlers.enter)
      el.addEventListener('pointerleave', handlers.leave)
   },
   beforeUnmount(el) {
      states.get(el)?.timer?.cancel()
      states.delete(el)
      const handlers = listeners.get(el)
      if (!handlers) return
      el.removeEventListener('pointerenter', handlers.enter)
      el.removeEventListener('pointerleave', handlers.leave)
      listeners.delete(el)
   },
   // Nothing to render on the server.
   getSSRProps: () => ({}),
}

export default defineNuxtPlugin((nuxtApp) => {
   nuxtApp.vueApp.directive('scramble-hover', scrambleHover)
   if (import.meta.client) listen()
})
