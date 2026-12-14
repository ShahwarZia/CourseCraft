<template>
  <div
    class="flex h-full items-center justify-center bg-neutral-50 dark:bg-neutral-950"
  >
    <!-- Loading -->
    <div
      v-if="isLoading"
      class="flex h-full w-full flex-col items-center justify-center gap-4"
    >
      <div
        class="h-20 w-20 animate-spin rounded-full border-8 border-l-neutral-300 border-neutral-400 border-r-neutral-600 border-t-neutral-500 dark:border-l-primary-300 dark:border-primary-400 dark:border-r-primary-600 dark:border-t-primary-500"
      />
      <p>Loading chapters…</p>
    </div>

    <!-- No Chapters -->
    <div
      v-else-if="!activeChapter"
      class="flex h-full w-full flex-col items-center justify-center"
    >
      <p class="text-center text-neutral">
        No chapters available for this book.
      </p>
    </div>

    <!-- Reader -->
    <div v-else class="flex h-full w-full min-w-0">
      <!-- Sidebar -->
      <USidebar
        v-model:open="open"
        variant="inset"
        :ui="{
          gap: 'h-[calc(100%-var(--ui-header-height))]',
          container:
            'absolute top-(--ui-header-height) bottom-0 h-[calc(100%-var(--ui-header-height))]',
        }"
      >
        <template #header>
          <div class="flex items-center gap-2 p-2">
            <UIcon name="i-lucide-book-open" class="size-5" />
            <span class="font-semibold">Chapters</span>
          </div>
        </template>

        <UNavigationMenu
          orientation="vertical"
          :items="chapterItems"
          :ui="{
            link: 'w-full justify-start gap-2 p-2',
          }"
        />
      </USidebar>

      <!-- PDF Viewer -->
      <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
        <UButton
          class="self-start lg:hidden"
          icon="i-lucide-book-open"
          label="Chapters"
          color="neutral"
          variant="outline"
          @click="() => { open = true; }"
        />
        <div
          class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto lg:flex-row lg:overflow-hidden"
        >
          <UCard
            class="flex h-[75dvh] min-w-0 shrink-0 flex-col lg:h-auto lg:flex-1 lg:shrink"
            :ui="{ body: 'min-h-0 flex-1 overflow-y-auto' }"
          >
            <template #header>
              <h1 class="text-xl font-bold">
                {{ activeChapter.title }}
              </h1>
            </template>
            <PdfChapterViewer
              :key="`${activeChapter.chapterIndex}-${activeChapter.startPage}-${activeChapter.endPage}`"
              :pdf-url="pdfUrl"
              :start-page="activeChapter.startPage + 1"
              :end-page="activeChapter.endPage"
            />
          </UCard>
          <UCard
            class="flex h-[75dvh] shrink-0 flex-col lg:h-auto lg:w-80 xl:w-100"
            :ui="{ body: 'flex min-h-0 flex-1 flex-col p-0 sm:p-0' }"
          >
            <template #header>
              <h1 class="text-xl font-bold">
                {{ activeChapter.title }}
              </h1>
            </template>
            <!-- LEFT -->
            <LLMChat
              :book-id="bookId"
              :chapter-index="activeChapter.chapterIndex"
            />
          </UCard>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui';

const open = ref(true);

const supabase = useSupabaseClient();
const user = useSupabaseUser();
const route = useRoute();

const bookId = Number(route.params.bookId);

const isLoading = ref(true);

const pdfUrl = ref<string>('');

const chapters = ref<any[]>([]);
const selectedChapterIndex = ref<number | null>(null);

const activeChapter = computed(() =>
  chapters.value.find(
    (chapter) => chapter.chapterIndex === selectedChapterIndex.value
  )
);

const chapterItems = computed<NavigationMenuItem[]>(() =>
  chapters.value.map((chapter) => ({
    label: chapter.title,
    icon: 'i-lucide-book',
    active: selectedChapterIndex.value === chapter.chapterIndex,
    onSelect: () => {
      selectedChapterIndex.value = chapter.chapterIndex;
      // Mirrors USidebar's lg breakpoint: below it the sidebar is a slideover,
      // which should close after a pick. Above it, keep the sidebar open.
      if (window.matchMedia('(max-width: 1023px)').matches) open.value = false;
    },
  }))
);

async function loadBookPdf() {
  const { data: book, error } = await supabase
    .from('books')
    .select('storage_path')
    .eq('id', bookId)
    .single();

  if (error || !book?.storage_path) {
    console.error('Failed to load book pdf', error);
    return;
  }

  const { data } = await supabase.storage
    .from('books')
    .createSignedUrl(book.storage_path, 3600);

  pdfUrl.value = data?.signedUrl ?? '';
}

async function loadChapters() {
  const basePath = `${user.value?.email}/artifacts/${bookId}/chapters`;

  const { data: files, error } = await supabase.storage
    .from('books')
    .list(basePath, {
      limit: 100,
      offset: 0,
      sortBy: {
        column: 'name',
        order: 'asc',
      },
    });

  if (error || !files) {
    console.error('Failed to load chapter files', error);
    return;
  }

  const loadedChapters = await Promise.all(
    files
      .filter((file) => file.name.endsWith('.json'))
      .map(async (file) => {
        const { data, error } = await supabase.storage
          .from('books')
          .download(`${basePath}/${file.name}`);

        if (error || !data) return null;

        const text = await data.text();

        return JSON.parse(text);
      })
  );

  chapters.value = loadedChapters.filter((chapter) => chapter?.title);

  selectedChapterIndex.value = chapters.value?.[0]?.chapterIndex ?? null;
}

async function init() {
  isLoading.value = true;

  await Promise.all([loadBookPdf(), loadChapters()]);

  isLoading.value = false;
}

onMounted(init);

// The chat state outlives LLMChat; end it with the page, so a later visit to
// this book starts with an empty chat, as before.
const { reset: resetChapterChat } = useChapterChat(bookId);
onBeforeUnmount(resetChapterChat);
</script>
