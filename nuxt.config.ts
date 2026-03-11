// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  app: {
    head: {
      title: 'Course Craft',
    },
  },

  compatibilityDate: '2026-03-11',
  devtools: { enabled: true },

  modules: ['@nuxt/ui', '@nuxtjs/supabase', '@nuxtjs/i18n'],

  ui: { content: true, colorMode: true },

  supabase: {
    redirect: false, // handling manually
  },

  i18n: {
    defaultLocale: 'en',
    locales: [
      { code: 'en', name: 'English', file: 'en.json' },
      { code: 'de', name: 'Deutsch', file: 'de.json' },
    ],
  },

  css: ['~/assets/css/main.css'],
});
