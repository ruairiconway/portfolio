// /robots.txt, written out by the static build (nitro.prerender.routes in
// nuxt.config.ts). Everything may be crawled; the CMS admin is kept out of
// search results by its X-Robots-Tag header (netlify.toml), and a page by its
// SEO settings' noindex. Points crawlers at the sitemap (sitemap.xml.ts).
export default defineEventHandler((event) => {
   const { siteUrl } = useRuntimeConfig(event).public
   setHeader(event, 'content-type', 'text/plain; charset=utf-8')
   return ['User-agent: *', 'Allow: /', '', `Sitemap: ${siteUrl}/sitemap.xml`, ''].join('\n')
})
