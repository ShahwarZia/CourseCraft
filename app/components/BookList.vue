<template>
  <div class="w-full max-w-4xl mt-10">
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-2xl font-semibold">{{ t('my_books') }}</h2>
      <UButton
        icon="i-heroicons-arrow-path"
        variant="ghost"
        :loading="status === 'pending'"
        @click="refresh()"
      />
    </div>

    <div v-if="status === 'pending' && !books?.length" class="space-y-2">
      <USkeleton class="h-12 w-full" v-for="i in 3" :key="i" />
    </div>

    <UCard v-else-if="!books?.length" class="text-center py-10">
      <p class="text-gray-500">{{ t('no_books_found') }}</p>
    </UCard>

    <UCard v-else>
      <UTable :data="books" :columns />
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { type TableColumn } from '@nuxt/ui';

const UButton = resolveComponent('UButton');
const UBadge = resolveComponent('UBadge');

const { t } = useI18n();
const db = useSupabaseClient();

type bookColumns = {
  created_at: string;
  id: number;
  name: string | null;
  status: string | null;
  storage_path: string | null;
  actions?: any;
};

let columns: TableColumn<bookColumns>[] = [
  {
    header: t('name'),
    accessorKey: 'name',
    // restrict cell max width and truncate overflow
    cell: ({ row }) => {
      const v = row.original.name;
      return h(
        'div',
        {
          class:
            'max-w-xs truncate overflow-hidden text-ellipsis whitespace-nowrap',
        },
        v || ''
      );
    },
  },
  {
    header: t('status'),
    accessorKey: 'status',
    cell: ({ row }) => {
      const statusValue = row.getValue('status') as string | null | undefined;
      const label =
        statusValue === 'uploaded'
          ? t('uploaded')
          : statusValue === 'processed'
            ? t('processed')
            : statusValue === 'extracted'
              ? t('extracted')
              : statusValue === 'chapters_created'
                ? t('chapters_created')
                : statusValue === 'concepts_created'
                  ? t('concepts_created')
                  : statusValue === 'lessons_created'
                    ? t('lessons_created')
                    : (statusValue ?? '');

      const color =
        statusValue === 'uploaded'
          ? 'primary'
          : statusValue === 'failed'
            ? 'error'
            : statusValue === 'processed' || statusValue === 'extracted'
              ? 'neutral'
              : statusValue === 'chapters_created' ||
                  statusValue === 'concepts_created' ||
                  statusValue === 'lessons_created'
                ? 'neutral'
                : 'success';

      return h(
        UBadge,
        { class: 'capitalize', variant: 'subtle', color },
        () => label
      );
    },
  },
  {
    header: t('created_at'),
    accessorKey: 'created_at',
    cell: ({ row }) => {
      const v = row.getValue('created_at') as string | Date | null | undefined;
      return v ? new Date(v).toLocaleString() : '';
    },
  },
  {
    header: t('actions'),
    accessorKey: 'actions',
    cell: ({ row }) => {
      const rowId = Number(row.original.id);
      const rowStatus = row.getValue('status') as string | null | undefined;
      const storagePath = row.original.storage_path;
      const isProcessing = processingId.value === rowId;
      const disabled =
        rowStatus !== 'uploaded' ||
        (processingId.value !== null && !isProcessing);

      return h(
        'div',
        {
          class: 'flex items-center gap-2',
        },
        [
          h(
        UButton,
        {
          size: 'sm',
          color: 'primary',
          variant: 'solid',
          label: t('process'),
          loading: isProcessing,
          disabled,
          onClick: () => processBook(rowId),
        },
        undefined
          ),
          h(
            UButton,
            {
              size: 'sm',
              color: 'error',
              variant: 'outline',
              icon: 'i-heroicons-trash',
              onClick: () => deleteBook(rowId, storagePath),
            },
            undefined
          ),
        ]
      );
    },
  },
];

// Fetch books belonging to the current user
const {
  data: books,
  status,
  refresh,
} = await useAsyncData('books', async () => {
  const { data, error } = await db
    .from('books')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
});

// Track which book is currently being processed
const processingId = ref<number | null>(null);

async function processBook(id: number) {
  processingId.value = id;
  console.log(`Processing book with ID: ${id}`);

  try {
    type ProcessBookSuccess = {
      success: true;
      preview: string;
      fullLength: number;
      updatedStatus?: string | null;
    };
    type ProcessBookFailure = {
      success: false;
      error: string;
    };

    // $fetch is Nuxt's built-in tool for making standard API requests
    const response = await $fetch<ProcessBookSuccess | ProcessBookFailure>(
      '/api/process-book',
      {
        method: 'POST',
        body: { bookId: id },
      }
    );

    if (response.success) {
      console.log('Success! Extracted Text Preview:\n', response.preview);
      console.log('Total characters extracted:', response.fullLength);
      console.log('Updated status (API):', response.updatedStatus);

      // Refresh the table so the status updates to 'processed' (or 'extracted')
      await refresh();
    } else {
      console.error('Extraction Error:', response.error);
      alert(`Failed to process book: ${response.error}`);
    }
  } catch (error) {
    console.error('Network or Server Error:', error);
  } finally {
    processingId.value = null; // Turn off the loading spinner
  }
}

// Refresh the list whenever a new book is uploaded
// We'll listen for a custom event we can emit from the uploader later
defineExpose({ refresh });
</script>
