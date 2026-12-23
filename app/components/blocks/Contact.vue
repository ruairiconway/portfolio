<template>
   <section class="contact">
      <!-- A Netlify form: Netlify finds it in the pre-rendered HTML at deploy
             (data-netlify) and stores each submission (Forms, in the Netlify
             dashboard). Sent with fetch, so the page doesn't reload; without
             JavaScript it still posts normally. bot-field is a honeypot: hidden
             from people, so anything in it marks the submission as spam. -->
      <div v-trail-pause class="headline-wrapper">
         <h2 class="h3 headline">Let's work together!</h2>
         <p class="p subheadline">All things big & small.</p>
         <p class="p subheadline">
            Find a home on the internet for your business, project, or
            portfolio.
         </p>
      </div>
      <form
         v-if="status !== 'sent'"
         name="contact"
         method="POST"
         data-netlify="true"
         netlify-honeypot="bot-field"
         class="contact-form"
         @submit.prevent="submit"
      >
         <input type="hidden" name="form-name" value="contact" />
         <p class="bot-field" aria-hidden="true">
            <label>
               Don't fill this in:
               <input name="bot-field" tabindex="-1" autocomplete="off" />
            </label>
         </p>

         <!-- First and last name side by side (stacked on phones). -->
         <div class="field-row">
            <div class="field">
               <label class="p-s" for="contact-first-name">First Name</label>
               <input
                  id="contact-first-name"
                  name="first-name"
                  type="text"
                  autocomplete="given-name"
                  required
               />
            </div>

            <div class="field">
               <label class="p-s" for="contact-last-name">Last Name</label>
               <input
                  id="contact-last-name"
                  name="last-name"
                  type="text"
                  autocomplete="family-name"
                  required
               />
            </div>
         </div>

         <div class="field">
            <label class="p-s" for="contact-email">Email</label>
            <input
               id="contact-email"
               name="email"
               type="email"
               autocomplete="email"
               required
            />
         </div>

         <div class="field">
            <label class="p-s" for="contact-company">
               Company <span class="p-s optional">[optional]</span>
            </label>
            <input
               id="contact-company"
               name="company"
               type="text"
               autocomplete="organization"
            />
         </div>

         <div class="field">
            <label class="p-s" for="contact-budget">
               Budget <span class="p-s optional">[optional]</span>
            </label>
            <input id="contact-budget" name="budget" type="text" />
         </div>

         <div class="field">
            <label class="p-s" for="contact-idea"
               >Tell me about your idea</label
            >
            <textarea id="contact-idea" name="idea" rows="6" required />
         </div>

         <button
            v-scramble-hover
            type="submit"
            class="button"
            :disabled="status === 'sending'"
         >
            {{ status === "sending" ? "Sending…" : "Send" }}
         </button>
         <p v-if="status === 'error'" class="error" role="alert">
            Something went wrong sending that. Please try again.
         </p>
      </form>

      <p v-else class="sent" role="status">Thanks! I'll be in touch soon.</p>
   </section>
</template>

<script setup lang="ts">
// >> SUBMIT =======================
// Netlify takes the fields url-encoded, posted to any static page (here the
// home page), with form-name saying which form.
const status = ref<"idle" | "sending" | "sent" | "error">("idle");
const submit = async (event: Event) => {
   const form = event.target as HTMLFormElement;
   status.value = "sending";
   try {
      const body = new URLSearchParams(
         new FormData(form) as unknown as Record<string, string>,
      );
      const response = await fetch("/", {
         method: "POST",
         headers: { "Content-Type": "application/x-www-form-urlencoded" },
         body: body.toString(),
      });
      if (!response.ok) throw new Error(`${response.status}`);
      status.value = "sent";
   } catch {
      status.value = "error";
   }
};
</script>

<style
   lang="scss"
   scoped
   src="../../assets/scss/components/blocks/contact.scss"
></style>
