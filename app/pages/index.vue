<template>
  <div class="flex flex-col items-center justify-center min-h-screen gap-6">
    <div class="text-center">
      <h1 class="text-4xl font-bold">{{ t('app_title') }}</h1>

      <p class="text-lg text-gray-500">
        {{ t('app_description') }}
      </p>
    </div>

    <BookUploader @book-uploaded="bookListRef?.refresh?.()" />
    <BookList ref="bookListRef" />
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();

const bookListRef = useTemplateRef('bookListRef');
</script>
