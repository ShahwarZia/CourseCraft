// server/services/rag/contextBuilder.ts

export function buildChapterContext(chapter: any) {
  return `
CHAPTER TITLE: ${chapter.title}

CONTENT:
"""
${chapter.text}
"""
`;
}
