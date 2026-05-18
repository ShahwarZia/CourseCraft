<template>
  <UCard variant="soft" class="w-full max-w-md mx-auto mt-10">
    <UForm @submit.prevent="uploadBook">
        <UFileUpload
        :label="t('add_your_book')"
        :description="t('allowed_file_types')"
        v-model="selectedFile"
        accept=".pdf,.txt"
        :loading="isUploading"
        layout="list"
      />

      <UButton
:label="isUploading ? t('uploading') : t('upload_book_to_server')"
        :disabled="!selectedFile || isUploading"
        icon="i-heroicons-cloud-arrow-up"
        size="xl"
        color="primary"
        variant="solid"
        block
        type="submit"
      />
    </UForm>
  </UCard>
</template>

<script setup lang="ts">
// This keeps track of our loading spinner
const isUploading = ref(false);

async function handleFileUpload(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];

  if (!file) return;

  // Start the loading spinner
  isUploading.value = true;

  // Log the file name so we know it worked!
  console.log('File selected:', file.name);

  // A fake 1-second delay so you can see the loading animation,
  // then we show an alert. We will replace this with real upload code next!
  setTimeout(() => {
    isUploading.value = false;
    alert(`Ready to upload: ${file.name}`);
  }, 1000);
}
</script>
