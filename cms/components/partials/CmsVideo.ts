// Shared field: a video, either uploaded (MP4/WebM) or linked from YouTube,
// Vimeo or Mux, played in Video.js (see app/utils/videoSource.ts). Add it to
// any block's fields:
//
//   import video from '../partials/CmsVideo'
//   fields: [..., video]
//
// or, to change its label, use the factory (the default export has to be
// plain data, so the function is a named export):
//
//   import { videoField } from '../partials/CmsVideo'
//   fields: [..., videoField({ label: 'Showreel' })]
//
// and render it with <CmsVideo :video="block.video">.
// Type: CmsVideoField from '#cms'. Mirrors app/components/partials/CmsVideo.vue.
//
// It's also a rich text embed (the `embed` export below): editors can insert a
// video into rich text (Insert → Video), rendered with <CmsVideo>.
//
// Uploads are committed to git like images, into public/videos/uploads. Each
// one stays in the repo's history for good, so keep them short and compressed
// (50 MB limit; GitHub refuses files over 100 MB). Use Mux, YouTube or Vimeo
// for long videos: they also stream at the right quality for each viewer.
import { defineEmbed, defineField } from "../../../modules/cms/define";

interface CmsVideoOpts {
   label?: string;
}

const fields = [
   defineField({
      name: "url",
      label: "Video",
      // Upload a file, or choose "Enter URL" to paste a link.
      widget: "file",
      required: false,
      accept: "video/mp4,video/webm",
      media_folder: "/public/videos/uploads",
      public_folder: "/videos/uploads",
      media_libraries: {
         default: { config: { max_file_size: 50 * 1024 * 1024 } },
      },
      hint: "Upload an MP4 or WebM (up to 50 MB; keep it short), or paste a YouTube, Vimeo or Mux link (stream.mux.com/….m3u8). Use a link for anything long.",
   }),
   defineField({
      name: "title",
      label: "Title",
      widget: "string",
      required: false,
      hint: "Describes the video for screen readers. Not shown on the page.",
   }),
   defineField({
      name: "poster",
      label: "Poster image",
      widget: "image",
      required: false,
      hint: "Shown until the video is played. Without one, the video host shows its own thumbnail (and its player loads with the page).",
   }),
   defineField({
      name: "aspectRatio",
      label: "Shape",
      widget: "select",
      default: "16/9",
      options: [
         { label: "Widescreen (16:9)", value: "16/9" },
         { label: "Standard (4:3)", value: "4/3" },
         { label: "Square (1:1)", value: "1/1" },
         { label: "Vertical (9:16)", value: "9/16" },
      ],
   }),
   defineField({
      name: "caption",
      label: "Caption",
      widget: "string",
      required: false,
   }),
];

export const videoField = (opts?: CmsVideoOpts) =>
   defineField({
      name: "video",
      label: opts?.label ?? "Video",
      widget: "object",
      required: false,
      collapsed: true,
      summary: "{{title}}",
      hint: "Optional. Upload a video or paste a link to show one.",
      fields,
   });

export default videoField();

// In rich text, the video is the whole point, so its fields start open.
export const embed = defineEmbed({
   label: "Video",
   icon: "smart_display",
   mode: "dialog",
   summary: "{{video.title}}",
   fields: [
      {
         ...videoField(),
         required: true,
         collapsed: false,
         hint: undefined,
      },
   ],
});
