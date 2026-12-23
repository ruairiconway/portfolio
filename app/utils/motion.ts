/** The media query for visitors who've asked for less motion. */
export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/**
 * Whether the visitor prefers reduced motion, right now. Inside an anime.js
 * scope (useAnime), use scope.matches.reduceMotion instead: the scope re-runs
 * its setup when the setting changes.
 */
export const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches
