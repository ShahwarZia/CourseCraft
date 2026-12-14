import type { Mcq } from '~~/server/services/flashcards/schemas';

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

/**
 * Chat and flashcard state of one book's chapter page, shared by every
 * LLMChat instance on it (e.g. an inline panel and a slideover), so it
 * survives a component unmounting. Keyed by bookId: another book never sees
 * this state. The page calls reset() when it unmounts, so a later visit
 * starts empty, as before.
 */
export function useChapterChat(bookId: number) {
  const key = (name: string) => `chapter-chat:${bookId}:${name}`;

  const messages = useState<ChatMessage[]>(key('messages'), () => []);
  const loading = useState(key('loading'), () => false);
  const question = useState(key('question'), () => '');
  // The type comes from McqSchema, the same schema that validates what
  // /api/generate-mcq returns. Type-only import: nothing from the server ends
  // up in the browser bundle.
  const flashcard = useState<Mcq | null>(key('flashcard'), () => null);
  const flashcardLoading = useState(key('flashcardLoading'), () => false);

  function reset() {
    messages.value = [];
    loading.value = false;
    question.value = '';
    flashcard.value = null;
    flashcardLoading.value = false;
  }

  return { messages, loading, question, flashcard, flashcardLoading, reset };
}
