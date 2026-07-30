import { describe, expect, it, vi } from 'vitest'
import {
  OpenAICompatibleModelAdapter,
  createModelAdapterFromEnvironment,
  FixtureModelAdapter,
  parseAgentPlan,
} from './modelAdapter'

describe('model adapters', () => {
  it('uses the OpenAI-compatible chat completions protocol and parses JSON plans', async () => {
    const request = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { model: string; response_format: unknown }
      expect(body.model).toBe('test-model')
      expect(body.response_format).toEqual({ type: 'json_object' })
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  tool: 'update_page',
                  reply: 'Updated the headline.',
                  operations: [{ op: 'set', path: 'hero.heading', value: 'New headline' }],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })
    const adapter = new OpenAICompatibleModelAdapter({
      baseUrl: 'https://models.example/v1',
      apiKey: 'secret-for-test',
      model: 'test-model',
      fetch: request as typeof fetch,
    })

    await expect(
      adapter.plan({ message: 'Change it', project: null, selectionPaths: [], conversation: [] }),
    ).resolves.toMatchObject({ tool: 'update_page', reply: 'Updated the headline.' })
    expect(request).toHaveBeenCalledWith(
      'https://models.example/v1/chat/completions',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('accepts fenced JSON and rejects unsupported tools', () => {
    expect(parseAgentPlan('```json\n{"tool":"read_project","reply":"It is ready."}\n```')).toEqual({
      tool: 'read_project',
      reply: 'It is ready.',
    })
    expect(() => parseAgentPlan('{"tool":"write_source","reply":"No"}')).toThrow(
      'unsupported tool',
    )
  })

  it('selects the deterministic fixture provider for automated tests', () => {
    expect(
      createModelAdapterFromEnvironment({ COPPERPLATE_MODEL_PROVIDER: 'fixture' }),
    ).toBeInstanceOf(FixtureModelAdapter)
  })
})

