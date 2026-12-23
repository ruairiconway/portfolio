// Shared field: an image with its description. Add it to any fields list:
//
//   import image from '../partials/CmsImage'
//   fields: [..., image]
//
// or, to change its label, use the factory (the default export has to be
// plain data, so the function is a named export):
//
//   import { imageField } from '../partials/CmsImage'
//   fields: [..., imageField({ label: 'Cover' })]
//
// and render it with <CmsImage v-bind="project.image" /> (its fields are
// CmsImage's props, so v-bind passes them straight through). It's resized,
// lazy-loaded and has its dimensions, like any CMS image.
// Type: CmsImageField from '#cms'. Mirrors app/components/partials/CmsImage.vue.
import { defineField } from "../../../modules/cms/define";

interface CmsImageOpts {
   name?: string;
   label?: string;
   required?: boolean;
}

// The image and its description, named after CmsImage's props.
const fields = [
   defineField({ name: "image", label: "Image", widget: "image" }),
   defineField({
      name: "alt",
      label: "Description",
      widget: "string",
      required: false,
      hint: "Describe the image for screen readers and search engines. Leave empty if it's purely decorative.",
   }),
];

export const imageField = (opts?: CmsImageOpts) =>
   defineField({
      name: opts?.name ?? "image",
      label: opts?.label ?? "Image",
      widget: "object",
      required: opts?.required ?? false,
      summary: "{{alt}}",
      fields,
   });

export default imageField();
