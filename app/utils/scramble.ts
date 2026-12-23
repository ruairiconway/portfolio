import { animate, scrambleText, type AnimationParams } from 'animejs'

/**
 * How text scrambles from one value to the next with anime.js's scrambleText:
 * the showcase's headline and bars, the hero's text and the contact headline.
 * See scrambleTo.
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

type ScrambleParams = NonNullable<Parameters<typeof scrambleText>[0]>

/**
 * Scrambles each element's text to the text at the same place in `texts`
 * (empty past its end, or for all of them with ''), as one animation, which
 * completes once every one has settled. `params`: anything else for
 * anime.js's animate, e.g. onComplete.
 *
 *   scrambleTo([title, url], ['Zirkulu', 'zirkulu.com'])
 *   scrambleTo(words, '', HANDOFF_SCRAMBLE, { onComplete })
 */
export const scrambleTo = (
   targets: Element | Element[],
   texts: string | string[],
   scramble: ScrambleParams = SCRAMBLE,
   params: AnimationParams = {},
) =>
   animate(targets, {
      innerHTML: scrambleText({
         text: (_target: unknown, i: number) => (typeof texts === 'string' ? texts : (texts[i] ?? '')),
         ...scramble,
      }),
      ...params,
   })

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
 * The page's intro, on first load (PageLoader.vue, Hero.vue, then
 * ProjectShowcase.vue):
 *
 *   loading  the loading screen covers the page, counting up to 100% (from
 *            the server's HTML on). Nothing on the page animates in yet: the
 *            showcase's headline and the contact section wait for the next step
 *   pending  until the hero's fonts have loaded: the hero's text and the showcase's
 *            frame are hidden (from the server's HTML on, so nothing flashes)
 *   hero     the hero's text scrambles in from empty
 *   frame    then the frame slides up from below the screen into its place
 *   done     everything as normal
 *
 * Straight to frame, skipping the hero's part, when the showcase takes over
 * first (the page opened, or its scroll position restored, on the showcase).
 * The frame doesn't slide below the showcase or with reduced motion: straight
 * to done. Only once: navigating back to the page doesn't replay it.
 */
export type IntroStep = 'loading' | 'pending' | 'hero' | 'frame' | 'done'
export const useIntro = () => useState<IntroStep>('intro', () => 'loading')

/**
 * Whether the loading screen is fading back to the page's colours, the last
 * part of the intro's loading step (PageLoader.vue). The pixel trail, drawn
 * over it while it's up, fades its colour with it (PixelRipple.vue).
 */
export const useLoaderLeaving = () => useState('loader-leaving', () => false)

/** How long that fade takes, in ms: the loading screen's and the trail's. */
export const LOADER_FADE = 300
