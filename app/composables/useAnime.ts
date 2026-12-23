import { createScope, type Scope } from 'animejs'
import type { MaybeRefOrGetter } from 'vue'

type ScopeSetup = (scope: Scope) => (() => void) | void

/**
 * anime.js (https://animejs.com) for a component, as an anime.js Scope:
 *
 * - Selectors inside the setup only match elements in `root`, so
 *   `animate('.title', …)` won't touch another component's `.title`.
 * - `scope.matches.reduceMotion` is true when the visitor prefers reduced motion.
 *   Use it to drop movement, not every animation: see REDUCED_MOTION in
 *   app/utils/motion.ts for where the line is.
 * - `scope.matches.desktop` is true below the desktop breakpoint (1024px), like
 *   `@include mq(desktop)`.
 *   The setup re-runs automatically if either of these changes.
 * - Everything is reverted (animations stopped, inline styles removed) when the
 *   component unmounts.
 * - Runs in the browser only, after mount, so it's safe with SSR.
 *
 * Import the animation functions you need from 'animejs' in the component:
 *
 *   import { animate, stagger } from 'animejs'
 *
 *   const root = useTemplateRef('root')
 *   const scope = useAnime(root, (scope) => {
 *     animate('.item', {
 *       opacity: { from: 0 },
 *       y: scope.matches.reduceMotion ? 0 : { from: '1rem' },
 *       delay: stagger(80),
 *     })
 *
 *     // Methods can be called later from event handlers: scope.value?.methods.pulse()
 *     scope.add('pulse', () => animate('.button', { scale: [1, 1.05, 1] }))
 *   })
 *
 * The setup may return a cleanup function for anything that isn't an anime.js
 * object (e.g. a manually added event listener).
 */
export function useAnime(root: MaybeRefOrGetter<HTMLElement | null | undefined>, setup: ScopeSetup) {
   const scope = shallowRef<Scope>()

   onMounted(() => {
      // anime.js types the scope argument as optional, but always passes it.
      scope.value = createScope({
         root: toValue(root) ?? undefined,
         mediaQueries: {
            reduceMotion: REDUCED_MOTION,
            // Same as @include mq(desktop) ($breakpoints in _variables.scss).
            desktop: '(width < 1024px)',
         },
      }).add((self) => setup(self!))
   })

   onBeforeUnmount(() => {
      scope.value?.revert()
      scope.value = undefined
   })

   return scope
}
