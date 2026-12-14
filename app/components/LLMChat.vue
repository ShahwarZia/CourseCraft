<template>
  <div class="flex flex-col h-full min-h-0 border-r border-default bg-default">
    <!-- Header -->
    <div class="p-4 border-b border-default">
      <h3 class="font-semibold">Ask this Chapter</h3>
      <p class="text-sm text-muted">
        Questions are answered using the current chapter only.
      </p>
    </div>

    <!-- Scroll area: messages and flashcard -->
    <div class="min-h-0 flex-1 overflow-y-auto">
      <!-- Messages -->
      <div class="p-4 space-y-4">
        <div
          v-for="message in messages"
          :key="message.id"
          class="flex"
          :class="message.role === 'user' ? 'justify-end' : 'justify-start'"
        >
          <div
            class="max-w-[85%] rounded-lg px-4 py-3"
            :class="
              message.role === 'user' ? 'bg-primary text-white' : 'bg-muted'
            "
          >
            {{ message.content }}
          </div>
        </div>

        <div v-if="loading" class="bg-muted rounded-lg px-4 py-3 max-w-[85%]">
          Thinking...
        </div>
      </div>

      <div v-if="flashcard" class="mx-4 mb-4 rounded-lg border p-4">
        <h3 class="font-semibold mb-2">Flashcard</h3>

        <p class="mb-4">
          {{ flashcard.question }}
        </p>

        <ul class="space-y-2">
          <li
            v-for="(option, key) in flashcard.options"
            :key="key"
            class="p-2 rounded bg-muted"
          >
            {{ option }}
          </li>
        </ul>
      </div>
    </div>

    <!-- Input -->
    <form class="p-4 border-t border-default" @submit.prevent="sendMessage">
      <div class="flex gap-2">
        <UInput
          v-model="question"
          class="flex-1"
          placeholder="Ask a question about this chapter..."
          :disabled="loading"
        />

        <UButton type="submit" :loading="loading" :disabled="!question.trim()">
          Send
        </UButton>
      </div>
    </form>
    <div class="w-full block">
      <UButton
        @click="generateFlashcard"
        class="block"
        :loading="flashcardLoading"
      >
        Generate MCQ Flashcard
      </UButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Mcq } from '~~/server/services/flashcards/schemas';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

type AskChapterResponse = {
  answer: string;
};

const props = defineProps<{
  bookId: number;
  chapterIndex: number;
}>();

const loading = ref(false);
const question = ref('');

const messages = ref<ChatMessage[]>([]);

async function sendMessage() {
  const text = question.value.trim();

  if (!text || loading.value) return;

  messages.value.push({
    id: crypto.randomUUID(),
    role: 'user',
    content: text,
  });

  question.value = '';
  loading.value = true;

  try {
    const response: AskChapterResponse = await $fetch('/api/ask-chapter', {
      method: 'POST',
      body: {
        bookId: props.bookId,
        chapterIndex: props.chapterIndex,
        question: text,
      },
    });

    messages.value.push({
      id: crypto.randomUUID(),
      role: 'assistant',
      content: response.answer,
    });
  } catch (error) {
    messages.value.push({
      id: crypto.randomUUID(),
      role: 'assistant',
      content: 'Sorry, an error occurred while generating an answer.',
    });

    console.error(error);
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.chapterIndex,
  () => {
    messages.value = [];
  }
);

// -- Flashcard Generation --

const flashcardLoading = ref(false);

// The type comes from McqSchema, the same schema that validates what
// /api/generate-mcq returns. Type-only import: nothing from the server ends up
// in the browser bundle.
const flashcard = ref<Mcq | null>(null);

async function generateFlashcard() {
  flashcardLoading.value = true;

  try {
    flashcard.value = await $fetch('/api/generate-mcq', {
      method: 'POST',
      body: {
        bookId: props.bookId,
        chapterIndex: props.chapterIndex,
      },
    });
  } finally {
    flashcardLoading.value = false;
  }
}
</script>
