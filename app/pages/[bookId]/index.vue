<template>
  <div
    class="flex h-full items-center justify-center bg-neutral-50 dark:bg-neutral-950"
  >
    <div v-if="activeChapter" class="flex h-full w-full">
      <!-- 📚 Sidebar -->
      <USidebar
        v-model:open="open"
        variant="inset"
        :ui="{
          gap: 'h-[calc(100%-var(--ui-header-height))]',
          container:
            'absolute top-(--ui-header-height) bottom-0 h-[calc(100%-var(--ui-header-height))]',
        }"
      >
        <!-- optional header -->
        <template #header>
          <div class="flex items-center gap-2 p-2">
            <UIcon name="i-lucide-book-open" class="size-5" />
            <span class="font-semibold">Chapters</span>
          </div>
        </template>

        <!-- 📖 Navigation Menu -->
        <UNavigationMenu
          orientation="vertical"
          :items="chapterItems"
          :ui="{
            link: 'w-full justify-start gap-2 p-2',
          }"
          @select="onSelectChapter"
        />
      </USidebar>

      <!-- 📖 Reader -->
      <div
        class="flex-1 flex flex-col lg:m-4 lg:ms-0 rounded-xl shadow-sm ring ring-default bg-default"
      >
        <UCard
          class="h-full"
          :ui="{ body: 'flex flex-1 h-full overflow-auto' }"
        >
          <template #header>
            <h1 class="text-xl font-bold">
              {{ activeChapter.title }}
            </h1>
          </template>

          <div class="whitespace-pre-wrap leading-relaxed flex">
            {{ activeChapter.text }}
          </div>
        </UCard>
      </div>
    </div>
    <div
      v-else-if="isLoading"
      class="space-y-2 h-full items-center justify-center flex-col flex w-full max-w-4xl"
    >
      <!-- show a loading spinner while chapters are loading -->
      <div class="flex flex-col items-center justify-center gap-4">
        <div
          class="h-20 w-20 rounded-full border-8 border-l-neutral-300 border-neutral-400 border-t-neutral-500 border-r-neutral-600 dark:border-l-primary-300 dark:border-primary-400 dark:border-t-primary-500 dark:border-r-primary-600 animate-spin"
        ></div>
        <p>Loading chapters…</p>
      </div>
    </div>
    <div
      v-else
      class="space-y-2 h-full items-center justify-center flex-col flex w-full max-w-4xl"
    >
      <p class="text-center text-neutral">
        No chapters available for this book.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui';

const open = ref(true);

const supabaseClient = useSupabaseClient();
const user = useSupabaseUser();
const route = useRoute();

const bookId = Number(route.params.bookId);

const bookArtifacts = ref<any[]>([]);
const selectedChapterIndex = ref<number | null>(null);
const isLoading = ref(true);

const chapterItems = computed<NavigationMenuItem[]>(() => {
  return bookArtifacts.value.map((chapter) => ({
    label: chapter.title,
    icon: 'i-lucide-book',
    active: selectedChapterIndex.value === chapter.chapterIndex,
    onSelect: () => {
      selectedChapterIndex.value = chapter.chapterIndex;
    },
  }));
});

const activeChapter = computed(() => {
  return bookArtifacts.value.find(
    (c) => c.chapterIndex === selectedChapterIndex.value
  );
});

function onSelectChapter(item: NavigationMenuItem) {
  const chapter = bookArtifacts.value.find((c) => c.title === item.label);
  if (!chapter) return;
  selectedChapterIndex.value = chapter.chapterIndex;
}
async function fetchBookArtifacts() {
  const basePath = `${user.value?.email}/artifacts/${bookId}/chapters`;

  const { data: files, error } = await supabaseClient.storage
    .from('books')
    .list(basePath, {
      limit: 100,
      offset: 0,
      sortBy: { column: 'name', order: 'asc' },
    });

  if (error || !files) return [];

  const chapters = await Promise.all(
    files
      .filter((f) => f.name.endsWith('.json'))
      .map(async (file) => {
        const { data, error } = await supabaseClient.storage
          .from('books')
          .download(`${basePath}/${file.name}`);

        if (error || !data) return null;

        const text = await data.text();
        return JSON.parse(text);
      })
  );

  return chapters.filter(Boolean);
}

async function loadChapters() {
  isLoading.value = true;
  bookArtifacts.value = (await fetchBookArtifacts()).filter(
    (artifact) => artifact.title
  );
  selectedChapterIndex.value = bookArtifacts.value?.[0]?.chapterIndex ?? null;
  isLoading.value = false;
}

onMounted(loadChapters);
</script>
