import type { ObjectDirective } from 'vue'

/**
 * v-trail-pause: the pixel trail (<PixelRipple>) ignores the pointer while
 * it's over this element (or anything inside it), and starts afresh once it
 * leaves, so no trail is drawn across it.
 *
 *   <h1 v-trail-pause>…</h1>
 *
 * Only a marker (TRAIL_PAUSE, an attribute), which PixelRipple looks for
 * from the element under the pointer. Also rendered on the server, so it
 * holds from the first paint. Touch screens' lines don't follow the pointer,
 * so they carry on.
 */
export const TRAIL_PAUSE = 'data-trail-pause'

const trailPause: ObjectDirective<HTMLElement> = {
   // Set on the server; again in the browser for elements Vue creates there.
   created: (el) => el.setAttribute(TRAIL_PAUSE, ''),
   getSSRProps: () => ({ [TRAIL_PAUSE]: '' }),
}

export default defineNuxtPlugin((nuxtApp) => {
   nuxtApp.vueApp.directive('trail-pause', trailPause)
})
