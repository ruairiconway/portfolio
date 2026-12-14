<template>
   <!-- The player shares state between the skin's controls and the media. -->
   <video-player :poster="poster">
      <!-- The skin is the whole UI. Layout goes on the skin, not the player. -->
      <video-neutral-skin :style="{ aspectRatio }">
         <!-- Renders the media element that plays src, without UI. -->
         <site-lazy-video :src="src" :preload="preload" playsinline />
      </video-neutral-skin>
   </video-player>
</template>

<script setup lang="ts">
/**
 * Video.js 10 player with the neutral skin (https://videojs.org), for the
 * sources in PLAYER_SOURCES (app/utils/videoSource.ts): uploaded video files
 * (MP4/WebM), YouTube, Vimeo and Mux.
 *
 *   <LazyVideoJsPlayer src="https://vimeo.com/76979871" poster="/poster.jpg" aspect-ratio="16/9" />
 *
 * Pass a src from resolveVideoSource(), which rewrites links Video.js doesn't
 * take as they are. CmsVideo does this for you.
 *
 * Loading:
 * - Client-only (.client.vue): the custom elements only work in the browser.
 *   Use it as <LazyVideoJsPlayer> so the player is a separate chunk, loaded only
 *   on pages with a video.
 * - <site-lazy-video> picks the media for the source and loads only that
 *   media's code (nothing for an MP4, the YouTube embed for YouTube, Mux's
 *   streaming engine for Mux). Each is its own chunk, downloaded only when a
 *   video needs it.
 *
 * Tags used in this template must be listed in videoJsElements in
 * nuxt.config.ts. The media elements <site-lazy-video> creates don't need to be.
 */
import '@videojs/html/video/player'
import '@videojs/html/video/neutral-skin'
import { createLazyVideoElement } from '@videojs/html/media/lazy/create'
import { muxVideo } from '@videojs/html/media/lazy/mux-video'
import { video } from '@videojs/html/media/lazy/video'
import { vimeoVideo } from '@videojs/html/media/lazy/vimeo-video'
import { youtubeVideo } from '@videojs/html/media/lazy/youtube-video'

// Like Video.js's own <lazy-video>, but with only the media we use, so only
// their packages need installing. To add one (e.g. Wistia), install its package
// (@videojs/wistia-video), import it from '@videojs/html/media/lazy/wistia-video',
// add it here and to PLAYER_SOURCES in app/utils/videoSource.ts.
if (!customElements.get('site-lazy-video')) {
   customElements.define('site-lazy-video', createLazyVideoElement([video, muxVideo, youtubeVideo, vimeoVideo]))
}

withDefaults(
   defineProps<{
      src: string
      /** Image URL shown before playback. */
      poster?: string
      /** CSS aspect-ratio, e.g. "16/9". */
      aspectRatio?: string
      /**
       * How much loads before play. 'none' fetches nothing from the host until
       * someone presses play (embeds then show an empty frame, so give a poster);
       * 'metadata' loads the host's player straight away, with its thumbnail.
       */
      preload?: 'none' | 'metadata'
   }>(),
   { poster: undefined, aspectRatio: '16/9', preload: 'none' },
)
</script>

<style lang="scss" scoped src="../../assets/scss/components/partials/video-js-player.scss"></style>
