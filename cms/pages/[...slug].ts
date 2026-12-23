// Mirrors app/pages/[...slug].vue: block-based pages.
import { blocks, defineCms } from "../../modules/cms/define";
import seo from "../fields/seo";

export default defineCms({
   collections: [
      {
         name: "pages",
         label: "Pages",
         label_singular: "Page",
         folder: "content/pages",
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
               readonly: true,
               pattern: [
                  "^/([a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*)?$",
                  "Use lowercase letters, numbers and hyphens, starting with / (e.g. /about or /services/design).",
               ],
               hint: "Where the page lives on the site, e.g. /about. Use / for the home page.",
            },
            {
               name: "headline",
               label: "Headline",
               widget: "string",
               required: true,
            },
            {
               name: "desc",
               label: "Description",
               widget: "text",
               required: true,
            },
            seo, // cms/fields/seo.ts
         ],
      },
   ],
});
