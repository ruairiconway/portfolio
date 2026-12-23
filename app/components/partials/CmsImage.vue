<template>
   <!-- One root element (a v-if chain, not a wrapping <template>), so a class
          or other attribute passed to <CmsImage> lands on the root: the image
          (an SVG), or the <picture> around it (anything else). -->
   <img
      v-if="image?.src && isSvg"
      :class="classes"
      :src="image.src"
      :alt="alt"
      :width="image.width"
      :height="image.height"
      :loading="loading"
      :fetchpriority="fetchpriority"
      decoding="async"
   />
   <picture
      v-else-if="image?.src && sources"
      :class="['cms-picture', fit && 'cms-picture--fill']"
   >
      <source
         v-if="sources.avif"
         type="image/avif"
         :srcset="sources.avif.srcset"
         :sizes="sources.avif.sizes"
      />
      <img
         :class="classes"
         :src="sources.webp.src"
         :srcset="sources.webp.srcset"
         :sizes="sources.webp.sizes"
         :alt="alt"
         :width="image.width"
         :height="image.height"
         :loading="loading"
         :fetchpriority="fetchpriority"
         decoding="async"
      />
   </picture>
</template>

<script setup lang="ts">
/**
 * Renders a CMS image field (CmsImage from #cms). Dimensions are read at build
 * time (modules/cms/transform.ts), so the browser reserves the right space and
 * nothing shifts as the image loads.
 *
 *   <CmsImage :image="post.image" :alt="post.imageAlt" />
 *   <CmsImage v-bind="block.image" />   the shared field (cms/components/partials/CmsImage.ts)
 *
 * - Resized and converted by @nuxt/image: Netlify's Image CDN when deployed on
 *   Netlify, IPX locally. `sizes` controls which widths are offered.
 * - AVIF, in a <picture> with WebP for browsers without it (Safari before
 *   16.4): smaller for the same look (>> FORMATS). A class passed to
 *   <CmsImage> goes on the <picture>; with `fit`, it fills its container and
 *   the image fills it.
 * - `priority` for the main above-the-fold image (e.g. a hero): loads eagerly at
 *   high priority. Everything else lazy-loads.
 * - SVGs are used as-is: they don't need resizing.
 * - `fit` ('cover' or 'contain') makes the image fill its container, cropped
 *   or letterboxed (object-fit). Give the container a size, e.g. aspect-ratio.
 */
import type { CmsImage } from '#cms'

const props = withDefaults(
   defineProps<{
      image?: CmsImage
      /** Describe the image. Empty (the default) marks it as purely decorative. */
      alt?: string
      /**
       * Rendered width from each breakpoint up, e.g. "phone:100vw tablet:400px". Always
       * prefix sizes with a breakpoint: an unprefixed size makes @nuxt/image add
       * 1px-wide variants. The layout is at most ~704px wide (44rem).
       */
      sizes?: string
      priority?: boolean
      /**
       * Fill the container (width and height 100%) with object-fit: 'cover' crops
       * to fill it, 'contain' fits the whole image inside it. Without `fit`, the
       * image keeps its own proportions.
       */
      fit?: 'cover' | 'contain'
   }>(),
   { alt: '', sizes: 'phone:100vw tablet:720px', priority: false },
)

// >> FORMATS =======================
// The same widths (`sizes`) in each format, each at its own quality: AVIF's
// scale isn't WebP's, and at the WebP quality (80, nuxt.config.ts) AVIF files
// came out larger than WebP's. At 50 they look the same and are 30-58%
// smaller here. Not <NuxtPicture>, which has one quality for every format.
// (@nuxt/image tells the static build about every URL made here.)
//
// Not in dev, where the image server encodes on every request, unsaved: AVIF
// takes over twice as long (~2.4s for a 2560px cover, against ~1s), so every
// page load waits on it. The build encodes each once; the <img> is WebP there
// too, for browsers without AVIF.
const AVIF_QUALITY = 50
const $img = useImage()
const sources = computed(() => {
   const { src, width, height } = props.image ?? {}
   if (!src) return
   const variant = (format: string, quality?: number) =>
      $img.getSizes(src, { sizes: props.sizes, modifiers: { format, quality, width, height } })
   return {
      avif: import.meta.dev ? undefined : variant('avif', AVIF_QUALITY),
      webp: variant('webp', $img.options.quality),
   }
})

const isSvg = computed(() => /\.svg(\?|$)/i.test(props.image?.src ?? ''))
const loading = computed(() => (props.priority ? 'eager' : 'lazy'))
const fetchpriority = computed(() => (props.priority ? 'high' : undefined))
const classes = computed(() => ['cms-image', props.fit && `cms-image--${props.fit}`])
</script>

<style lang="scss" scoped src="../../assets/scss/components/partials/cms-image.scss"></style>
