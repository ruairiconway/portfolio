import type { MaybeRefOrGetter } from 'vue'

interface StretchOptions {
   /**
    * The lines inside `target` (e.g. the words from anime.js's splitText). Each
    * is stretched to the container's full width separately, and `target` itself
    * only vertically. Without this, `target` is stretched as one block in both
    * directions. A getter, so it can return elements created after mount.
    */
   lines?: () => Iterable<HTMLElement> | undefined
   /** The element to fill. Defaults to the target's parent. */
   container?: MaybeRefOrGetter<HTMLElement | null | undefined>
}

/**
 * Stretches `target` (e.g. a headline) to exactly fill its parent's content
 * box (inside any padding), scaling width and height separately, so the text
 * distorts to fit. Size the parent with CSS and the text follows:
 *
 *   const headline = useTemplateRef('headline')
 *   useStretchToFit(headline)
 *   useStretchToFit(headline, { lines: () => splitter?.words }) // every line full width
 *
 * - Uses the CSS `scale` property, not `transform`, so anime.js can still
 *   animate the elements' transforms without the two overwriting each other.
 * - Re-fits when the target or its parent resizes, when anything inside the
 *   target changes (new text, a re-split, each frame of a text scramble), and
 *   once web fonts have loaded. Scaling doesn't change an element's layout
 *   size, so re-fitting never triggers itself.
 * - Give the target `white-space: nowrap`, and center it in the parent (e.g.
 *   the parent is `display: flex; align-items: center`). With `lines`, give the
 *   target `width: 100%` and each line `display: block; width: max-content;
 *   transform-origin: left center`.
 */
export function useStretchToFit(
   target: MaybeRefOrGetter<HTMLElement | null | undefined>,
   { lines, container }: StretchOptions = {},
) {
   let resizeObserver: ResizeObserver | undefined
   let mutationObserver: MutationObserver | undefined

   const getContainer = () => toValue(container) ?? toValue(target)?.parentElement

   // An element's exact unscaled size: its on-screen size with its own `scale`
   // divided back out. (offsetWidth/offsetHeight round to whole pixels, which
   // leaves stretched text up to ~1% short of or past the edges.)
   const unscaledSize = (el: HTMLElement) => {
      const { width, height } = el.getBoundingClientRect()
      const [scaleX = 1, scaleY = scaleX] = (el.style.scale || '1').split(' ').map(Number)
      return { width: width / scaleX, height: height / scaleY }
   }

   // The space inside the container's padding.
   const contentSize = (el: HTMLElement) => {
      const style = getComputedStyle(el)
      const px = (value: string) => parseFloat(value) || 0
      return {
         width: el.clientWidth - px(style.paddingLeft) - px(style.paddingRight),
         height: el.clientHeight - px(style.paddingTop) - px(style.paddingBottom),
      }
   }

   const fit = () => {
      const el = toValue(target)
      const box = getContainer()
      if (!el || !box) return
      const size = unscaledSize(el)
      const space = contentSize(box)
      if (!size.width || !size.height) return
      const scaleY = space.height / size.height

      if (!lines) {
         el.style.scale = `${space.width / size.width} ${scaleY}`
         return
      }
      // Every size read before any scale is set: reading after a write makes
      // the browser lay out again, once per line. This runs on every frame of
      // a text scramble.
      const widths = [...(lines() ?? [])].map((line) => [line, unscaledSize(line).width] as const)
      el.style.scale = `1 ${scaleY}`
      for (const [line, width] of widths) {
         if (width) line.style.scale = `${space.width / width} 1`
      }
   }

   onMounted(() => {
      const el = toValue(target)
      const box = getContainer()
      if (!el || !box) return
      resizeObserver = new ResizeObserver(fit)
      resizeObserver.observe(el)
      resizeObserver.observe(box)
      // New text may not change the target's own size (e.g. same number of
      // lines), so watch the content too. Not attributes: fit() sets styles.
      mutationObserver = new MutationObserver(fit)
      mutationObserver.observe(el, { childList: true, subtree: true, characterData: true })
      document.fonts?.ready.then(fit)
   })

   onBeforeUnmount(() => {
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
   })

   return { fit }
}
