/**
 * The media query for visitors who've asked for less motion.
 *
 * What it turns off: movement, the things that bother people sensitive to
 * motion. Things sliding or travelling across the screen (the contact
 * fields, the showcase's overlays and bars, the rise on a page change)
 * and the touch screens' lines that cross the screen by themselves
 * (PixelRipple).
 *
 * What it leaves on: text changing in place (every scramble and flicker),
 * fades (colours, the loading screen, pages), the contact form's sent
 * collapse, and the trail, which only follows the visitor's own pointer.
 * Also some that move, kept on purpose as part of the site's feel: smooth
 * scrolling (Lenis, respectReducedMotion: false in app.vue), and the showcase
 * frame's slide in on first load (ProjectShowcase.vue, >> INTRO) with the peek
 * it slides into (>> PEEK), which moves only as the page is scrolled.
 */
export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/**
 * Whether the visitor prefers reduced motion, right now. Inside an anime.js
 * scope (useAnime), use scope.matches.reduceMotion instead: the scope re-runs
 * its setup when the setting changes.
 */
export const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches
