import { describe, it, expect, vi, afterEach } from 'vitest'
import { z } from 'zod'
import {
  generateJsonWithOllama,
  type AttemptInfo,
} from '../../server/lib/llm/ollamaAdapter'

const schema = z.object({ answer: z.string() })

type FakeResponse = {
  response: string
  prompt_eval_count?: number
  eval_count?: number
}

function mockFetch(responses: FakeResponse[]) {
  const fetchMock = vi.fn()
  for (const body of responses) {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => body,
      text: async () => JSON.stringify(body),
    })
  }
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function run(onAttempt?: (info: AttemptInfo) => void) {
  return generateJsonWithOllama({
    schema,
    prompt: 'Question?',
    llmOptions: { url: 'http://ollama.test', model: 'test-model' },
    onAttempt,
  })
}

describe('generateJsonWithOllama onAttempt', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports a single ok attempt when the first output is valid', async () => {
    const fetchMock = mockFetch([{ response: '{"answer":"42"}' }])
    const infos: AttemptInfo[] = []

    const result = await run((info) => infos.push(info))

    expect(result).toEqual({ answer: '42' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(infos).toHaveLength(1)
    expect(infos[0]).toMatchObject({ attempt: 0, ok: true })
    expect(infos[0]!.errorKind).toBeUndefined()
    expect(infos[0]!.errorMessage).toBeUndefined()
  })

  it('reports a parse error, then success', async () => {
    const fetchMock = mockFetch([
      { response: 'not json' },
      { response: '{"answer":"42"}' },
    ])
    const infos: AttemptInfo[] = []

    const result = await run((info) => infos.push(info))

    expect(result).toEqual({ answer: '42' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(infos).toHaveLength(2)
    expect(infos[0]).toMatchObject({
      attempt: 0,
      ok: false,
      errorKind: 'parse',
      raw: 'not json',
    })
    expect(infos[0]!.errorMessage).toBeTruthy()
    expect(infos[1]).toMatchObject({ attempt: 1, ok: true })
  })

  it('reports a schema error, then success', async () => {
    const fetchMock = mockFetch([
      { response: '{"answer":1}' },
      { response: '{"answer":"42"}' },
    ])
    const infos: AttemptInfo[] = []

    const result = await run((info) => infos.push(info))

    expect(result).toEqual({ answer: '42' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(infos).toHaveLength(2)
    expect(infos[0]).toMatchObject({ attempt: 0, ok: false, errorKind: 'schema' })
    expect(infos[0]!.errorMessage).toBeTruthy()
    expect(infos[1]).toMatchObject({ attempt: 1, ok: true })
  })

  it('copies token counts, raw text and duration from the response', async () => {
    mockFetch([
      { response: '{"answer":"42"}', prompt_eval_count: 123, eval_count: 45 },
    ])
    const infos: AttemptInfo[] = []

    await run((info) => infos.push(info))

    expect(infos[0]).toMatchObject({
      promptTokens: 123,
      outputTokens: 45,
      raw: '{"answer":"42"}',
    })
    expect(typeof infos[0]!.durationMs).toBe('number')
    expect(infos[0]!.durationMs).toBeGreaterThanOrEqual(0)
  })

  // Guards the request body against accidental changes. The hook itself adds
  // nothing; num_ctx (Fix 0, truncation) and format (Fix 2, constrained
  // decoding) are there on purpose.
  it('sends only the expected request fields', async () => {
    vi.stubEnv('OLLAMA_NUM_CTX', '')
    const fetchMock = mockFetch([{ response: '{"answer":"42"}' }])

    await run(() => {})

    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('http://ollama.test/api/generate')
    const body = JSON.parse(init.body)
    expect(Object.keys(body).sort()).toEqual(
      ['format', 'model', 'options', 'prompt', 'stream'],
    )
    expect(body.options).toEqual({ temperature: 0.2, num_ctx: 8192 })
    vi.unstubAllEnvs()
  })
})
