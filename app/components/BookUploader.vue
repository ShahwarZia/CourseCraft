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
const { t } = useI18n();
const supabaseClient = useSupabaseClient();
const user = useSupabaseUser();
const toast = useToast();

const emits = defineEmits<{
  (e: 'book-uploaded'): void;
}>();

// This keeps track of our loading spinner
const isUploading = ref(false);
const selectedFile = ref<File>();

// TODO: upload book to storage and insert record into database from backend
// This is a temporary solution to upload the book to the storage and insert the record into the database
// We will replace this with a backend function in the future
async function uploadBook() {
  if (!selectedFile.value) return;

  try {
    isUploading.value = true;

    // Generate a unique file path (e.g., user_id/timestamp-filename.pdf)
    // This prevents files with the same name from overwriting each other
    const fileExt = selectedFile.value.name.split('.').pop();
    const fileName = `${Date.now()}.${fileExt}`;
    const filePath = `${user.value?.email || 'anonymous'}/${fileName}`;

    // STEP 1: Upload the file to Supabase Storage
    const { error } = await supabaseClient.storage
      .from('books')
      .upload(filePath, selectedFile.value);

    if (error) throw error;

    // STEP 2: Insert a record into our 'books' table
    const { error: dbError } = await supabaseClient.from('books').insert({
      name: selectedFile.value.name,
      storage_path: filePath,
      status: 'uploaded',
    });

    if (dbError) throw dbError;

    toast.add({
      title: t('upload_successful'),
      description: t('book_uploaded_successfully'),
      color: 'success',
    });
    selectedFile.value = undefined; // reset the file input
    emits('book-uploaded');
  } catch (error: any) {
    console.error('Error uploading book:', error);
    toast.add({
      title: t('upload_failed'),
      description: `${error?.message ?? ''}`,
      color: 'error',
    });

    // reset the file input so the user can try again
    selectedFile.value = undefined;
  } finally {
    isUploading.value = false;
  }
}
</script>
