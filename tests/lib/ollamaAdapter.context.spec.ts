import { describe, it, expect, vi, afterEach } from 'vitest'
import { z } from 'zod'
import {
  DEFAULT_NUM_CTX,
  generateJsonWithOllama,
  promptTokenLimit,
  resolveNumCtx,
} from '../../server/lib/llm/ollamaAdapter'

const AnswerSchema = z.object({ answer: z.string() })

function mockOllama(...replies: Array<{ response: string; prompt_eval_count?: number }>) {
  const fetchMock = vi.fn()
  for (const reply of replies) {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => reply })
  }
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function sentBody(fetchMock: ReturnType<typeof vi.fn>, call = 0) {
  const init = fetchMock.mock.calls[call]![1] as { body: string }
  return JSON.parse(init.body)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('Fix 0: context window (num_ctx)', () => {
  it('sends 8192 when nothing is configured', async () => {
    vi.stubEnv('OLLAMA_NUM_CTX', '')
    const fetchMock = mockOllama({ response: '{"answer":"x"}' })

    await generateJsonWithOllama({ schema: AnswerSchema, prompt: 'p' })

    expect(DEFAULT_NUM_CTX).toBe(8192)
    expect(sentBody(fetchMock).options.num_ctx).toBe(8192)
  })

  it('takes the value from OLLAMA_NUM_CTX', async () => {
    vi.stubEnv('OLLAMA_NUM_CTX', '16384')
    const fetchMock = mockOllama({ response: '{"answer":"x"}' })

    await generateJsonWithOllama({ schema: AnswerSchema, prompt: 'p' })

    expect(sentBody(fetchMock).options.num_ctx).toBe(16384)
  })

  it('prefers an explicit numCtx over the environment', async () => {
    vi.stubEnv('OLLAMA_NUM_CTX', '16384')
    const fetchMock = mockOllama({ response: '{"answer":"x"}' })

    await generateJsonWithOllama({
      schema: AnswerSchema,
      prompt: 'p',
      llmOptions: { numCtx: 12000 },
    })

    expect(sentBody(fetchMock).options.num_ctx).toBe(12000)
  })

  it.each(['abc', '0', '-5', '2.5'])(
    'rejects an invalid OLLAMA_NUM_CTX (%s) instead of guessing',
    (value) => {
      vi.stubEnv('OLLAMA_NUM_CTX', value)

      expect(() => resolveNumCtx()).toThrow(
        /OLLAMA_NUM_CTX must be a positive integer/
      )
    }
  )

  it('lets an explicit value win even when the environment is invalid', () => {
    vi.stubEnv('OLLAMA_NUM_CTX', 'abc')

    expect(resolveNumCtx(12000)).toBe(12000)
  })

  it('knows the prompt limit Ollama applies (half the window + 2)', () => {
    // Observed in server.log: num_ctx 4096 -> "truncating input prompt limit=2050"
    expect(promptTokenLimit(4096)).toBe(2050)
    expect(promptTokenLimit(8192)).toBe(4098)
  })

  it('warns when the prompt token count reaches the limit (likely cut)', async () => {
    vi.stubEnv('OLLAMA_NUM_CTX', '')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockOllama({ response: '{"answer":"x"}', prompt_eval_count: 4098 })

    await generateJsonWithOllama({ schema: AnswerSchema, prompt: 'p' })

    expect(warn).toHaveBeenCalledOnce()
    expect(String(warn.mock.calls[0]![0])).toContain('probably cut the prompt')
  })

  it('does not warn for a prompt that fits', async () => {
    vi.stubEnv('OLLAMA_NUM_CTX', '')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockOllama({ response: '{"answer":"x"}', prompt_eval_count: 2700 })

    await generateJsonWithOllama({ schema: AnswerSchema, prompt: 'p' })

    expect(warn).not.toHaveBeenCalled()
  })
})
