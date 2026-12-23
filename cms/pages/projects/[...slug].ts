// Mirrors app/pages/[...slug].vue: block-based pages.
import { blocks, defineCms, defineField } from "../../../modules/cms/define";
import { imageField } from "../../components/partials/CmsImage";
import { videoField } from "../../components/partials/CmsVideo";
import seo from "../../fields/seo";

export default defineCms({
   collections: [
      {
         name: "projects",
         label: "Projects",
         label_singular: "Project",
         folder: "content/projects",
         extension: "md",
         format: "frontmatter",
         create: true,
         // The URL comes from the `path` field below, not the filename, so the
         // sidebar Slug panel is turned off. Filenames are set from the title once.
         slug: {
            template: "{{slug}}",
            editable: false,
         },
         summary: "{{title}} — {{path}}",
         fields: [
            {
               name: "title",
               label: "Title",
               widget: "string",
               hint: "Used for the browser tab and search results.",
            },
            {
               name: "path",
               label: "URL path",
               widget: "string",
               required: true,
               unique: true,
               prefix: "/projects",
               pattern: [
                  "^/([a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*)?$",
                  "Use lowercase letters, numbers and hyphens, starting with / (e.g. /about or /services/design).",
               ],
               hint: "Where the page lives on the site, e.g. /about. Use / for the home page.",
            },
            {
               name: "details",
               label: "Project Details",
               widget: "object",
               fields: [
                  {
                     name: "projectUrl",
                     label: "URL",
                     widget: "string",
                     type: "url",
                     required: true,
                     pattern: [
                        "^https?://",
                        "Use the full address, starting with https:// (e.g. https://example.com).",
                     ],
                     hint: "Link to the live project on another site.",
                  },
                  imageField({
                     name: "desktopImage",
                     label: "Desktop",
                     required: true,
                  }),
                  imageField({
                     name: "mobileImage",
                     label: "Mobile",
                     required: true,
                  }),
                  videoField(),
                  {
                     name: "desc",
                     label: "Description",
                     widget: "text",
                     required: true,
                  },
                  {
                     name: "priColor",
                     label: "Primary Color",
                     widget: "color",
                     default: "#FFFFFF",
                     allowInput: true,
                     required: true,
                  },
                  {
                     name: "secColor",
                     label: "Secondary Color",
                     widget: "color",
                     default: "#000000",
                     allowInput: true,
                     required: true,
                  },
                  {
                     name: "tags",
                     label: "Tags",
                     label_singular: "Tag",
                     widget: "list",
                     required: true,
                  },
               ],
            },
            // {
            //    name: "blocks",
            //    label: "Page content",
            //    label_singular: "Block",
            //    widget: "list",
            //    // Always open: the list and every block in it start expanded.
            //    minimize_collapsed: false,
            //    collapsed: false,
            //    // Every block in cms/components/blocks/, filled in at build time.
            //    types: blocks,
            // },
            seo, // cms/fields/seo.ts
         ],
      },
   ],
});
