/**
 * How text scrambles from one value to the next with anime.js's scrambleText:
 * the showcase's headline and bars, and the hero's text.
 *
 *   animate(el, { innerHTML: scrambleText({ text, ...SCRAMBLE }) })
 */
export const SCRAMBLE = {
   chars: 'A-Z0-9!%#',
   perturbation: 1,
   settleRate: 6,
   duration: 600,
   override: ' ',
   from: 'random',
} as const

/**
 * SCRAMBLE, quicker: the hero's text and the showcase's headline, which take
 * turns as the page scrolls (see setHeroText), so each is half as long.
 */
export const HANDOFF_SCRAMBLE = { ...SCRAMBLE, duration: SCRAMBLE.duration / 2 } as const

/**
 * Whether the project showcase has a project on screen, as far as the rest of
 * the page is concerned: true from when the hero's text starts to go, false
 * from when it starts to come back (see setHeroText). Set by ProjectShowcase.
 */
export const useShowcaseActive = () => useState('showcase-active', () => false)

/**
 * Whether the page is scrolled to the showcase or past it: true once the
 * showcase's top reaches the top of the screen, and on down through the
 * sections below it. The hero has the class below-fold then. Set by
 * ProjectShowcase.
 */
export const useBelowFold = () => useState('below-fold', () => false)

/**
 * The hero's text, shown or scrambled away. The showcase hands over between
 * it and its headline as either scrolls in (see >> HERO HANDOFF in
 * ProjectShowcase.vue): whichever is leaving starts first, and is snapped to
 * its end (instant) if it's still going when the other comes in. Resolves
 * once the text has settled (straight away with instant, or if another call
 * takes over first).
 * Registered by Hero.vue while it's mounted; without it, nothing happens.
 */
type HeroText = (show: boolean, instant?: boolean) => Promise<void>
let heroText: HeroText | undefined
export const setHeroText: HeroText = (show, instant) => heroText?.(show, instant) ?? Promise.resolve()
export const registerHeroText = (fn: HeroText) => {
   heroText = fn
   return () => {
      if (heroText === fn) heroText = undefined
   }
}

/**
 * The page's intro, on first load at the top of the page (Hero.vue, then
 * ProjectShowcase.vue):
 *
 *   pending  until the page has loaded: the hero's text and the showcase's
 *            frame are hidden (from the server's HTML on, so nothing flashes)
 *   hero     the hero's text scrambles in from empty
 *   frame    then the frame slides up from below the screen into its peek
 *   done     everything as normal
 *
 * Straight to done, with no intro, when the showcase takes over first (the
 * page opened, or was scrolled, down to it before the intro got going) or
 * with reduced motion. Only once: navigating back to the page doesn't replay it.
 */
export type IntroStep = 'pending' | 'hero' | 'frame' | 'done'
export const useIntro = () => useState<IntroStep>('intro', () => 'pending')
