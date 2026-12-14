<template>
   <div v-if="page" id="page">
      <section class="spacer" :style="{ height: `100svh` }">
         <h1>RUAIRí CONWAY</h1>
      </section>
      <BlockProjectShowcase :projects="page.projects" />
      <section class="spacer" :style="{ height: `100svh` }">
         <h2>SAY Hí</h2>
      </section>
   </div>
</template>

<script setup lang="ts">
// CMS fields: cms/pages/[...slug].ts
const route = useRoute();

// >> QUERY =======================
const { data: page } = await useAsyncData(`page-${route.path}`, async () => {
   const [page, projects] = await Promise.all([
      queryCollection("pages").path(route.path).first(),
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
