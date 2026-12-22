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
 * Whether the project showcase has a project on screen (it covers the hero
 * then, so the hero scrambles its text away). Set by ProjectShowcase.
 */
export const useShowcaseActive = () => useState('showcase-active', () => false)
