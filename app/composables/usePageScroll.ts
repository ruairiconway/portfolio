/**
 * Following the page's scroll, for anything that depends on where an element
 * sits on the page (the showcase's peek and handoff, the contact form's fields):
 *
 *   const section = { top: 0, height: 0 }
 *   const stop = watchPageScroll({
 *      measure: () => Object.assign(section, pageBox(el)),  // layout reads here
 *      scroll: () => { const top = section.top - window.scrollY; ... },  // arithmetic only
 *   })
 *
 * - One scroll listener and one resize watcher for the whole page, shared by
 *   every caller, not one of each per component.
 * - `measure` runs when the layout may have moved: once at the start, when the
 *   window resizes and when the page's own size changes (fonts swapping in,
 *   content changing). Every caller's measure runs before any scroll, so one
 *   can use another's measurements.
 * - `scroll` runs on every scroll, and after each measure. Keep it to
 *   arithmetic on window.scrollY and what was measured: reading the layout
 *   there (getBoundingClientRect, offsetTop, ...) makes the browser lay the
 *   page out again on every scroll, often more than once a frame.
 *
 * Returns a function that stops it. In a component, usePageScroll does the
 * same, starting once it's mounted and stopping when it unmounts.
 */
type PageScroll = { measure?: () => void; scroll: () => void }

const watchers = new Set<PageScroll>()
let resizeObserver: ResizeObserver | undefined

const onScroll = () => {
   for (const watcher of watchers) watcher.scroll()
}
const onResize = () => {
   for (const watcher of watchers) watcher.measure?.()
   onScroll()
}

const listen = () => {
   window.addEventListener('scroll', onScroll, { passive: true })
   window.addEventListener('resize', onResize)
   // The page's own size: content above an element can change its place
   // without the window changing. (Reports once on observe as well.)
   resizeObserver = new ResizeObserver(onResize)
   resizeObserver.observe(document.body)
}
const unlisten = () => {
   window.removeEventListener('scroll', onScroll)
   window.removeEventListener('resize', onResize)
   resizeObserver?.disconnect()
   resizeObserver = undefined
}

/**
 * immediate (the default): measure and scroll straight away, as well as
 * whenever the page next scrolls or resizes.
 */
export function watchPageScroll(watcher: PageScroll, { immediate = true } = {}) {
   // Its own object, so the same handlers can be added twice and stopped apart.
   const entry = { ...watcher }
   if (!watchers.size) listen()
   watchers.add(entry)
   if (immediate) {
      entry.measure?.()
      entry.scroll()
   }
   return () => {
      watchers.delete(entry)
      if (!watchers.size) unlisten()
   }
}

/** watchPageScroll for a component: from mount to unmount. */
export function usePageScroll(watcher: PageScroll, options?: { immediate?: boolean }) {
   let stop: (() => void) | undefined
   onMounted(() => (stop = watchPageScroll(watcher, options)))
   onBeforeUnmount(() => stop?.())
}

/**
 * An element's box on the page (from the page's top, not the screen's): read
 * from the layout, so call it from a measure, not on every scroll.
 */
export function pageBox(el: Element) {
   const { top, height } = el.getBoundingClientRect()
   return { top: top + window.scrollY, height }
}
