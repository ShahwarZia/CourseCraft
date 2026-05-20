<template>
  <UTheme
    :ui="{
      button: {
        base: 'rounded-full',
      },
      input: {
        base: 'rounded-full',
      },
      select: {
        base: 'rounded-full',
      },
      form: {
        base: 'space-y-6',
      },
      prose: {
        h1: { base: 'text-4xl font-bold text-slate-700' },
      },
    }"
  >
    <UHeader :title="t('app_title')">
      <template #right>
        <UColorModeButton />

        <UButton
          color="neutral"
          variant="ghost"
          to="/login"
          aria-label="login"
          icon="i-heroicons-user"
        />
      </template>
    </UHeader>
    <UApp>
      <UMain class="h-[calc(100lvh-var(--ui-header-height))]">
        <NuxtLayout>
          <NuxtPage />
        </NuxtLayout>
      </UMain>
    </UApp>
  </UTheme>
</template>

<script setup lang="ts">
const { t } = useI18n();
</script>
