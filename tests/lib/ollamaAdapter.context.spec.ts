import { describe, it, expect, vi, afterEach } from 'vitest'
import { z } from 'zod'
import {
  DEFAULT_NUM_CTX,
  generateJsonWithOllama,
  promptTokenLimit,
  resolveNumCtx,
  schemaToFormat,
} from '../../server/lib/llm/ollamaAdapter'
import { McqSchema } from '../../server/services/flashcards/schemas'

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

describe('Fix 2: Ollama format and think', () => {
  it('sends the schema as format, without the $schema draft line', async () => {
    const fetchMock = mockOllama({ response: '{"answer":"x"}' })

    await generateJsonWithOllama({ schema: AnswerSchema, prompt: 'p' })

    const body = sentBody(fetchMock)
    expect(body.format).toEqual(schemaToFormat(AnswerSchema))
    expect(body.format.properties.answer).toEqual({ type: 'string' })
    expect(body.format.required).toEqual(['answer'])
    expect(body.format.$schema).toBeUndefined()
  })

  it('describes the input shape: fields with defaults stay optional', () => {
    const WithDefault = z.object({ id: z.string().default('x'), t: z.string() })

    expect(schemaToFormat(WithDefault).required).toEqual(['t'])
  })

  it('sends no format when structuredOutput is false', async () => {
    const fetchMock = mockOllama({ response: '{"answer":"x"}' })

    await generateJsonWithOllama({
      schema: AnswerSchema,
      prompt: 'p',
      structuredOutput: false,
    })

    expect(sentBody(fetchMock)).not.toHaveProperty('format')
  })

  it('sends think only when it is set', async () => {
    const fetchMock = mockOllama({ response: '{"answer":"x"}' }, { response: '{"answer":"y"}' })

    await generateJsonWithOllama({ schema: AnswerSchema, prompt: 'p' })
    await generateJsonWithOllama({
      schema: AnswerSchema,
      prompt: 'p',
      llmOptions: { think: false },
    })

    expect(sentBody(fetchMock, 0)).not.toHaveProperty('think')
    expect(sentBody(fetchMock, 1).think).toBe(false)
  })
})

describe('content checks inside the retry loop', () => {
  it('retries with the message when the JSON fits the format but options repeat', async () => {
    const duplicate =
      '{"question":"q","options":{"A":"x","B":"X","C":"y","D":"z"},"correctAnswer":"A"}'
    const valid =
      '{"question":"q","options":{"A":"w","B":"x","C":"y","D":"z"},"correctAnswer":"A"}'
    const fetchMock = mockOllama({ response: duplicate }, { response: valid })

    const mcq = await generateJsonWithOllama({ schema: McqSchema, prompt: 'p' })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(sentBody(fetchMock, 1).prompt).toContain('four different answers')
    expect(mcq.options.A).toBe('w')
  })
})
