<template>
   <!-- The title (for screen readers) labels the video and its controls. -->
   <figure v-if="source" class="video" :aria-label="video.title || undefined">
      <!-- Reserves the video's space before the player loads in the browser. -->
      <div class="video__frame" :style="{ aspectRatio }">
         <LazyVideoJsPlayer
            :src="source.src"
            :poster="posterSrc"
            :aspect-ratio="aspectRatio"
            :preload="posterSrc ? 'none' : 'metadata'"
         />
      </div>
      <figcaption v-if="video.caption">{{ video.caption }}</figcaption>
   </figure>
</template>

<script setup lang="ts">
/**
 * Renders the shared video field (cms/components/partials/CmsVideo.ts,
 * CmsVideoField from #cms). Use it in any block that has that field in its
 * fields (import video from '../partials/CmsVideo'):
 *
 *   <CmsVideo v-if="block.video?.url" :video="block.video" />
 *
 * Plays uploaded videos (MP4/WebM), YouTube, Vimeo and Mux in the Video.js
 * player (<VideoJsPlayer>, neutral skin; see app/utils/videoSource.ts).
 * Renders nothing for anything else, so check first if something should show
 * in its place.
 *
 * - The player's scripts load only on pages with a video, and only the code
 *   for that kind of source.
 * - Poster: the poster image, or YouTube's thumbnail. With one, nothing is
 *   fetched until someone presses play. Without one, the video's metadata (or
 *   Vimeo's player) loads straight away to show its first frame or thumbnail.
 */
import type { CmsVideoField } from '#cms' // generated from cms/components/partials/CmsVideo.ts

const props = defineProps<{ video: CmsVideoField }>()

const source = computed(() => resolveVideoSource(props.video.url))
const aspectRatio = computed(() => props.video.aspectRatio ?? '16/9')

// The poster image, resized for the player (SVGs are used as they are), or
// the source's own thumbnail (YouTube).
const img = useImage()
const posterSrc = computed(() => {
   const src = props.video.poster?.src
   if (!src) return source.value?.thumbnail
   return /\.svg$/i.test(src) ? src : img(src, { width: 1440, format: 'webp' })
})
</script>

<style lang="scss" scoped src="../../assets/scss/components/partials/cms-video.scss"></style>
