import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, nextTick } from 'vue'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import BookList from '../../app/components/BookList.vue'

// Prevent Nuxt Supabase plugin from throwing during test app initialization.
process.env.SUPABASE_URL ??= 'https://example.supabase.co'
process.env.SUPABASE_KEY ??= 'test-publishable-key'

function getProcessButton(wrapper: any) {
  const buttons = wrapper.findAll('button')
  return buttons.find((b: any) => (b.text() ?? '').toLowerCase().includes('process'))
}

describe('BookList UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('enables Process only for uploaded rows and calls API + refresh on click', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    const books = [
      {
        id: 1,
        name: 'Book 1',
        status: 'uploaded',
        created_at: new Date().toISOString(),
        storage_path: 'user@example.com/file.pdf',
      },
    ]

    ;(globalThis as any).__BOOKLIST_TEST_BOOKS__ = books
    ;(globalThis as any).__BOOKLIST_TEST_REFRESH__ = refresh

    mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
    mockNuxtImport('useSupabaseClient', () => () => ({ from: vi.fn() }))
    mockNuxtImport('useAsyncData', () => () => ({
      data: ref((globalThis as any).__BOOKLIST_TEST_BOOKS__),
      status: ref('success'),
      refresh: (globalThis as any).__BOOKLIST_TEST_REFRESH__,
    }))

    const fetchMock = vi
      .fn()
      .mockResolvedValue({ success: true, preview: 'x', fullLength: 1, updatedStatus: 'extracted' })
    vi.stubGlobal('$fetch', fetchMock)

    const wrapper = await mountSuspended(BookList)

    const processButton = getProcessButton(wrapper)
    expect(processButton).toBeTruthy()
    expect((processButton!.element as HTMLButtonElement).disabled).toBe(false)

    await processButton!.trigger('click')
    await nextTick()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/process-book',
      expect.objectContaining({
        method: 'POST',
        body: { bookId: 1 },
      }),
    )
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('disables Process for non-uploaded rows', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    const books = [
      {
        id: 2,
        name: 'Book 2',
        status: 'processed',
        created_at: new Date().toISOString(),
        storage_path: 'user@example.com/file.pdf',
      },
    ]

    ;(globalThis as any).__BOOKLIST_TEST_BOOKS__ = books
    ;(globalThis as any).__BOOKLIST_TEST_REFRESH__ = refresh

    mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
    mockNuxtImport('useSupabaseClient', () => () => ({ from: vi.fn() }))
    mockNuxtImport('useAsyncData', () => () => ({
      data: ref((globalThis as any).__BOOKLIST_TEST_BOOKS__),
      status: ref('success'),
      refresh: (globalThis as any).__BOOKLIST_TEST_REFRESH__,
    }))

    const fetchMock = vi.fn().mockResolvedValue({
      success: true,
      preview: 'x',
      fullLength: 1,
      updatedStatus: 'extracted',
    })
    vi.stubGlobal('$fetch', fetchMock)

    const wrapper = await mountSuspended(BookList)

    const processButton = getProcessButton(wrapper)
    expect(processButton).toBeTruthy()
    expect((processButton!.element as HTMLButtonElement).disabled).toBe(true)

    await processButton!.trigger('click')
    await nextTick()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('disables Process for chapters_created rows', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    const books = [
      {
        id: 3,
        name: 'Book 3',
        status: 'chapters_created',
        created_at: new Date().toISOString(),
        storage_path: 'user@example.com/file.pdf',
      },
    ]

    ;(globalThis as any).__BOOKLIST_TEST_BOOKS__ = books
    ;(globalThis as any).__BOOKLIST_TEST_REFRESH__ = refresh

    mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }))
    mockNuxtImport('useSupabaseClient', () => () => ({ from: vi.fn() }))
    mockNuxtImport('useAsyncData', () => () => ({
      data: ref((globalThis as any).__BOOKLIST_TEST_BOOKS__),
      status: ref('success'),
      refresh: (globalThis as any).__BOOKLIST_TEST_REFRESH__,
    }))

    const fetchMock = vi.fn().mockResolvedValue({
      success: true,
      preview: 'x',
      fullLength: 1,
      updatedStatus: 'extracted',
    })
    vi.stubGlobal('$fetch', fetchMock)

    const wrapper = await mountSuspended(BookList)

    const processButton = getProcessButton(wrapper)
    expect(processButton).toBeTruthy()
    expect((processButton!.element as HTMLButtonElement).disabled).toBe(true)

    await processButton!.trigger('click')
    await nextTick()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })
})

