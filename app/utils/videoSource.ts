/**
 * Works out how a video from the CMS plays. Used by CmsVideo.vue.
 *
 * resolveVideoSource(value) returns the video as Video.js wants it, and the
 * kind of source it is, or null if it isn't one we play. It's a string check:
 * nothing is fetched, and it runs on the server too.
 *
 * Supported: uploaded files (/videos/uploads/….mp4 or .webm) and other video
 * file URLs, YouTube, Vimeo and Mux (stream.mux.com). To add a source Video.js
 * supports (https://videojs.org/docs/framework/html/reference/api/resolve-adapter-type),
 * add it to PLAYER_SOURCES and to the media list in VideoJsPlayer.client.vue.
 */
import { resolveAdapterType, type AdapterType } from '@videojs/media'

/** The kinds of source <VideoJsPlayer> plays (see VideoJsPlayer.client.vue). */
export const PLAYER_SOURCES = ['video', 'youtube', 'vimeo', 'mux'] as const satisfies readonly AdapterType[]

export type PlayerSource = (typeof PLAYER_SOURCES)[number]

export interface VideoSource {
   /** The URL or site path to give the player. */
   src: string
   type: PlayerSource
   /** A thumbnail URL, for sources that have a predictable one (YouTube). */
   thumbnail?: string
}

// Vimeo collection links (channels, groups, showcases, albums) that point at
// one video. Video.js only takes the video's own link, so they're rewritten.
// abc123def0 = an unlisted video's hash.
//   vimeo.com/channels/<channel>/123, vimeo.com/groups/<group>/videos/123,
//   vimeo.com/showcase/<id>/video/123, vimeo.com/album/<id>/video/123
const VIMEO_COLLECTION = /^\/(?:channels|groups|album|showcase)\/[^/]+\/(?:videos?\/)?(\d+)(?:\/([\da-f]+))?\/?$/

const YOUTUBE_ID = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/

function normalize(value: string): string | null {
   // An uploaded file: a site path, e.g. /videos/uploads/clip.mp4.
   if (value.startsWith('/') && !value.startsWith('//')) return value

   if (!value.startsWith('https://')) return null
   let url: URL
   try {
      url = new URL(value)
   } catch {
      return null
   }

   if (/(^|\.)vimeo\.com$/.test(url.hostname)) {
      const match = url.pathname.match(VIMEO_COLLECTION)
      if (match) return `https://vimeo.com/${match[1]}${match[2] ? `/${match[2]}` : ''}`
   }

   // YouTube videos play in privacy-enhanced mode (no cookies until playback),
   // which the player uses when given a youtube-nocookie.com link. Playlists
   // are left as they are.
   const isYouTube = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(url.hostname)
   const youtube = isYouTube && !url.searchParams.has('list') && url.toString().match(YOUTUBE_ID)
   if (youtube) {
      const start = url.searchParams.get('t')
      return `https://www.youtube-nocookie.com/embed/${youtube[1]}${start ? `?t=${encodeURIComponent(start)}` : ''}`
   }

   return url.toString()
}

export function resolveVideoSource(value: string | undefined): VideoSource | null {
   const src = normalize(value?.trim() ?? '')
   if (!src) return null

   const type = resolveAdapterType(src)
   if (!type || !(PLAYER_SOURCES as readonly string[]).includes(type)) return null

   const youtube = type === 'youtube' ? src.match(YOUTUBE_ID) : null
   return {
      src,
      type: type as PlayerSource,
      thumbnail: youtube ? `https://i.ytimg.com/vi/${youtube[1]}/hqdefault.jpg` : undefined,
   }
}
