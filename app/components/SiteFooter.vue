<template>
   <!-- data-page-transition: fades out and in with the page (app/utils/pageTransition.ts). -->
   <footer class="site-footer" data-page-transition>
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
