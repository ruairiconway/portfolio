<template>
   <div v-if="page" id="page">
      <BlockHero :page="page" />
      <BlockProjectShowcase :projects="page.projects" />
      <BlockContact />
   </div>
</template>

<script setup lang="ts">
// CMS fields: cms/pages/[...slug].ts

// >> QUERY =======================
// The home page only: content/pages/index.md (path: /), with every project.
const { data: page } = await useAsyncData("page-home", async () => {
   const [page, projects] = await Promise.all([
      queryCollection("pages").path("/").first(),
      queryCollection("projects").order("title", "ASC").all(),
   ]);
   return page ? { ...page, projects } : null;
});

// >> ERRORS =======================
if (!page.value) {
   throw createError({
      statusCode: 404,
      statusMessage: "Page not found",
      fatal: true,
   });
}

// >> SEO =======================
usePageSeo({ title: page.value.title, overrides: page.value.seo });
</script>
