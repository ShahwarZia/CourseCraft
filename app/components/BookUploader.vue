<template>
  <UCard class="w-full max-w-md mx-auto mt-10">
    <template #header>
      <div class="text-center">
        <h2 class="text-xl font-semibold">Step 1: Add your Book</h2>
        <p class="text-sm text-gray-400">PDF or Text files only</p>
      </div>
    </template>

    <div class="flex flex-col items-center gap-4 py-6">
      <input
        type="file"
        id="file-upload"
        class="hidden"
        accept=".pdf,.txt"
        @change="handleFileUpload"
      />

      <UButton
        icon="i-heroicons-cloud-arrow-up"
        size="xl"
        color="primary"
        variant="solid"
        :loading="isUploading"
        @click="
          () => {
            const fileInput = document.getElementById(
              'file-upload'
            ) as HTMLInputElement;
            fileInput.click();
          }
        "
      >
        Select File
      </UButton>
    </div>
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
