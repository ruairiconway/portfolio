import { animate } from 'animejs'
import { createColorWash, type ColorWashOptions, type ColorWashRenderer } from '~/utils/colorWash'

/**
 * Changes the site's background colour (--color-bg, used by clr(bg)) with a
 * watercolour wash: several washes bloom from random points across the screen
 * and merge until the new colour covers it.
 *
 *   const { wash } = useColorWash()
 *   wash('#1e3a5f')
 *   wash('#1e3a5f', { duration: 2000 })
 *   wash('#1e3a5f', { origins: [{ x: 200, y: 400 }, { x: 900, y: 150 }] }) // chosen points, in px
 *
 * The number of washes, their stagger and the rest of the look are set in
 * LOOK in app/utils/colorWash.ts.
 *
 * The wash is drawn by <ColorWash> (mounted once in app.vue) behind the page.
 * When it has covered the screen, --color-bg is set to the new colour and the
 * canvas is hidden, so the rest of the CSS matches.
 *
 * With reduced motion, without WebGL, or before <ColorWash> has mounted, the
 * colour fades instead.
 */

// One renderer for the whole site, registered by <ColorWash>.
let renderer: ColorWashRenderer | null = null

/** Used by <ColorWash> only. */
export function registerColorWash(canvas: HTMLCanvasElement) {
   renderer = createColorWash(canvas)
   return () => {
      renderer?.destroy()
      renderer = null
   }
}

export function useColorWash() {
   const wash = async (color: string, options: ColorWashOptions = {}) => {
      const root = document.documentElement
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

      if (!renderer || reduceMotion) {
         animate(root, { '--color-bg': color, duration: 600 })
         return
      }

      const current = getComputedStyle(root).getPropertyValue('--color-bg').trim()
      const covered = await renderer.wash(current, color, options)
      if (!covered) return // another wash took over
      root.style.setProperty('--color-bg', color)
      renderer.hide()
   }

   return { wash }
}
