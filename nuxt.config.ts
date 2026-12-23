// https://nuxt.com/docs/api/configuration/nuxt-config

// Video.js custom elements used in app/components/partials/VideoJsPlayer.client.vue.
// Vue leaves these tags to the browser instead of looking for
// components with those names. List only the exact tags used.
const videoJsElements = new Set(['video-player', 'video-neutral-skin', 'site-lazy-video'])

export default defineNuxtConfig({
   compatibilityDate: '2026-11-01',
   devtools: { enabled: true },

   // lenis/nuxt registers <VueLenis> and useLenis() (smooth scrolling, see app.vue).
   // @nuxt/image resizes images (see <CmsImage>): Netlify's Image CDN on Netlify
   // (detected automatically), IPX locally.
   // @nuxt/icon registers <Icon name="gg:external" /> (see icon below).
   modules: ['@nuxt/content', 'lenis/nuxt', '@nuxt/image', '@nuxt/fonts', '@nuxt/icon'],

   vue: {
      compilerOptions: {
         isCustomElement: (tag) => videoJsElements.has(tag),
      },
   },

   image: {
      quality: 80,
      // The breakpoint names for `sizes` (e.g. "phone:100vw tablet:720px").
      // Same as $breakpoints in app/assets/scss/abstracts/_variables.scss.
      screens: { phone: 480, tablet: 768, desktop: 1024, max: 1800 },
   },

   // Icons come only from the @iconify-json/* packages installed, never from
   // the Iconify API. Add a set with `pnpm add @iconify-json/<prefix>`. The
   // build scans components for the icon names used and bundles only those,
   // so the static site needs no icon server.
   icon: {
      provider: 'none',
      fallbackToApi: false,
      clientBundle: { scan: true },
   },

   // Fonts come only from files in app/assets/fonts/, never from an online
   // service. Use a family in SCSS (font-family: 'BrandSans') and @nuxt/fonts
   // writes its @font-face rules and a size-matched fallback from the filenames.
   fonts: {
      local: { dirs: ['app/assets/fonts'] },
      // Families with their own @font-face in app/assets/scss/base/_fonts.scss
      // (Redaction50's has ascent and descent overrides, which @nuxt/fonts
      // can't write). Without this, @nuxt/fonts adds a second rule for them,
      // from the same files but without the overrides, and the browser uses
      // that one: text-trim() then trims by the wrong metrics.
      families: [
         { name: 'Redaction50', provider: 'none' },
         { name: 'SpaceMono', provider: 'none' },
      ],
      providers: {
         google: false,
         googleicons: false,
         bunny: false,
         fontshare: false,
         fontsource: false,
         adobe: false,
         npm: false,
      },
   },

   // lenis.css: required base styles for Lenis. main.scss: tokens + reset.
   // app.scss: styles for app/app.vue (the root component can't use
   // <style src> without losing SSR inlining).
   css: ['lenis/dist/lenis.css', '~/assets/scss/main.scss', '~/assets/scss/app.scss'],

   // Page blocks are registered globally so <BlockRenderer> can resolve them by
   // name: app/components/blocks/Quote.vue -> <BlockQuote>. Partials keep their
   // own names: app/components/partials/CmsImage.vue -> <CmsImage>.
   components: [
      { path: '~/components/blocks', prefix: 'Block', global: true },
      { path: '~/components/partials', pathPrefix: false },
      '~/components',
   ],

   // Override with NUXT_PUBLIC_* env vars, e.g. NUXT_PUBLIC_SITE_URL.
   runtimeConfig: {
      public: {
         // Netlify sets URL on every build, so no env var is needed there.
         siteUrl: process.env.URL ?? 'http://localhost:3000',
      },
   },

   // Make SCSS variables & mixins available in every <style lang="scss"> block.
   vite: {
      // Pre-bundle client dependencies that Vite would otherwise only discover on
      // the first page load in dev, which triggers a full page reload.
      optimizeDeps: {
         include: ['animejs'],
      },
      css: {
         preprocessorOptions: {
            scss: {
               additionalData: '@use "~/assets/scss/abstracts" as *;\n',
            },
         },
      },
   },

   content: {
      // Use Node's built-in SQLite (Node >= 22.5) so no native module needs compiling.
      experimental: { sqliteConnector: 'native' },
   },

   // Static site generation. Every page and post is added to the prerender list
   // by modules/prerender-content.ts, and the crawler follows internal links
   // from there. Add any other unlinked routes here.
   nitro: {
      prerender: {
         crawlLinks: true,
         // robots.txt and sitemap.xml: server/routes/.
         routes: ['/', '/robots.txt', '/sitemap.xml'],
         // Never let the crawler write over the CMS admin page in public/admin.
         ignore: ['/admin'],
      },
   },

   app: {
      head: {
         htmlAttrs: { lang: 'en' },
         meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
      },
   },

   // Type-check the CMS config in cms/ (Node-side code, like modules/).
   typescript: {
      nodeTsConfig: { include: ['../cms/**/*'] },
   },

   hooks: {
      // Nuxt (4.7.1) still sets Vite's deprecated `css.devSourcemap`, which makes
      // Vite 8 warn on every start. Move it to `dev.sourcemap.css`, its
      // replacement, so CSS sourcemaps work the same without the warning.
      // Remove this once Nuxt sets dev.sourcemap itself.
      'vite:extendConfig'(config) {
         const css = config.css?.devSourcemap
         if (css === undefined) return
         delete config.css!.devSourcemap
         const current = config.dev?.sourcemap
         // Object.assign: Nuxt's type marks `dev` read-only, but the hook is
         // meant for changing the config.
         Object.assign(config, {
            dev: {
               ...config.dev,
               sourcemap: typeof current === 'object' ? { ...current, css } : { js: current ?? true, css },
            },
         })
      },
   },
})
