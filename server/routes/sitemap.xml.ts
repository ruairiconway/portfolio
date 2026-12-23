// /sitemap.xml, written out by the static build (nitro.prerender.routes in
// nuxt.config.ts): every page in content/pages, except any its SEO settings
// mark noindex. Absolute URLs from the site's URL (runtimeConfig.public.siteUrl,
// Netlify's URL on Netlify).
import { queryCollection } from '@nuxt/content/server'

export default defineEventHandler(async (event) => {
   const { siteUrl } = useRuntimeConfig(event).public
   const pages = await queryCollection(event, 'pages').all()
   const urls = pages
      .filter((page) => !page.seo?.noindex)
      .map((page) => `   <url><loc>${siteUrl}${page.path === '/' ? '' : page.path}</loc></url>`)
   setHeader(event, 'content-type', 'application/xml; charset=utf-8')
   return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls,
      '</urlset>',
      '',
   ].join('\n')
})
