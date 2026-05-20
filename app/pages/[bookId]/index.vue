<template>
  <div class="flex h-full bg-neutral-50 dark:bg-neutral-950">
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
      <UCard v-if="activeChapter" class="overflow-auto">
        <template #header>
          <h1 class="text-xl font-bold">
            {{ activeChapter.title }}
          </h1>
        </template>

        <div class="whitespace-pre-wrap leading-relaxed">
          {{ activeChapter.text }}
        </div>
      </UCard>

      <UCard v-else>
        <p>Select a chapter to start reading</p>
      </UCard>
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
const selectedChapterIndex = ref<number | null>(0);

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

onMounted(async () => {
  bookArtifacts.value = (await fetchBookArtifacts()).filter(
    (artifact) => artifact.title
  );

  // default select first chapter
  selectedChapterIndex.value = bookArtifacts.value?.[0]?.chapterIndex ?? 0;
});
</script>
