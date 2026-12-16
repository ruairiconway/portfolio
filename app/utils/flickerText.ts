import { animate, createTimer, scrambleText, utils, type TextSplitter } from 'animejs'

/**
 * Text that keeps flickering: characters scramble one at a time at random,
 * each for `scrambleMs` before settling back. Every `tickMs`, each text in
 * `chance` picks a random character that isn't already scrambling.
 */
export const FLICKER = { scrambleMs: 200, tickMs: 150, chance: 0.5 }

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
export function flickerText(texts: () => TextSplitter[], options: Partial<typeof FLICKER> = {}) {
   const { scrambleMs, tickMs, chance } = { ...FLICKER, ...options }
   const busy = new WeakSet<Element>()
   return createTimer({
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
}
