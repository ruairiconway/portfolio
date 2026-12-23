import { animate, createTimer, scrambleText, utils, type TextSplitter, type Timer } from 'animejs'

/**
 * Text that keeps flickering: characters scramble one at a time at random,
 * each for `scrambleMs` before settling back. Every `tickMs`, each text in
 * `chance` picks a random character that isn't already scrambling. After
 * `idleMs` with no pointer movement, scrolling, touch or key press, every
 * flicker pauses until the next (see >> IDLE).
 */
export const FLICKER = { scrambleMs: 200, tickMs: 150, chance: 0.5, idleMs: 5000 }

// >> IDLE =======================
// While the visitor does nothing, the flicker stops: every frame of it lays out
// the text again, which keeps the page from ever going idle (battery on
// phones). Paused timers leave anime.js's engine, so with nothing else
// animating, no frames are drawn. Shared by every flicker, so they stop and
// start together.
const ACTIVITY = ['pointermove', 'pointerdown', 'wheel', 'scroll', 'keydown', 'touchstart'] as const
const timers = new Set<Timer>()
let idle = false
let lastActivity = 0
let idleCheck: ReturnType<typeof setTimeout> | undefined

// Each timer, unless its scope has reverted it (cancelled): resuming one of
// those would start it again.
const eachTimer = (fn: (timer: Timer) => void) => {
   for (const timer of timers) {
      if (timer.cancelled) timers.delete(timer)
      else fn(timer)
   }
}

// Not a timeout reset on every event (pointermove fires up to 120 times a
// second): one check, which waits out whatever is left of idleMs since the
// last activity.
const checkIdle = () => {
   const quiet = performance.now() - lastActivity
   if (quiet < FLICKER.idleMs) {
      idleCheck = setTimeout(checkIdle, FLICKER.idleMs - quiet)
      return
   }
   idleCheck = undefined
   idle = true
   eachTimer((timer) => timer.pause())
}

const wake = () => {
   lastActivity = performance.now()
   idleCheck ??= setTimeout(checkIdle, FLICKER.idleMs)
   if (!idle) return
   idle = false
   eachTimer((timer) => timer.resume())
}

let listening = false
const listen = () => {
   if (listening) return
   listening = true
   // Capture: scroll doesn't bubble, so this also hears scrolling inside elements.
   for (const type of ACTIVITY) window.addEventListener(type, wake, { passive: true, capture: true })
   wake()
}

/**
 * Starts the flicker on texts split into characters with anime.js's splitText
 * (`splitText(el, { chars: true })`). Call it inside an anime.js scope (e.g. a
 * useAnime setup), so it stops when the scope reverts.
 *
 *   const split = splitText(el, { chars: true })
 *   flickerText(() => [split])
 *
 * `texts` is asked on every tick, so it can return only what's on screen: an
 * empty list changes nothing in the DOM.
 */
export function flickerText(
   texts: () => TextSplitter[],
   // Not idleMs: that's shared by every flicker (>> IDLE).
   options: Partial<Omit<typeof FLICKER, 'idleMs'>> = {},
) {
   const { scrambleMs, tickMs, chance } = { ...FLICKER, ...options }
   const busy = new WeakSet<Element>()
   const timer = createTimer({
      duration: tickMs,
      loop: true,
      onLoop: () => {
         for (const { chars } of texts()) {
            if (Math.random() > chance) continue
            const char = utils.randomPick(chars as HTMLElement[]) as HTMLElement | undefined
            if (!char || busy.has(char)) continue
            busy.add(char)
            animate(char, {
               innerHTML: scrambleText({ duration: scrambleMs, settleDuration: scrambleMs }),
               onComplete: () => busy.delete(char),
            })
         }
      },
   })
   timers.add(timer)
   listen()
   // Created while the visitor is idle (e.g. a scope re-running): wait too.
   if (idle) timer.pause()
   return timer
}
