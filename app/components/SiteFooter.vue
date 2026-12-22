<template>
   <!-- data-page-transition: fades out and in with the page (app/utils/pageTransition.ts). -->
   <footer class="site-footer" data-page-transition>
      <!-- <nav v-if="nav?.items.length" aria-label="Footer">
         <NuxtLink v-for="item in nav.items" :key="item.url" :to="item.url">
            {{ item.label }}
         </NuxtLink>
      </nav> -->
      <p class="p-s">
         {{ site?.title
         }}<template v-if="nav?.copyright"> // {{ nav.copyright }}</template>
      </p>
   </footer>
</template>

<script setup lang="ts">
// CMS fields: cms/components/SiteFooter.ts
const { data: site } = await useSiteSettings();
const { data: nav } = await useAsyncData("footer-nav", () =>
   queryCollection("footerNav").first(),
);
</script>

<style
   lang="scss"
   scoped
   src="../assets/scss/components/site-footer.scss"
></style>
