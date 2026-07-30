import type { PageSpec, PageSpecOperation } from './pageSpec'
import { createFixturePageSpec } from './pageSpecFixtures'

export interface AgentConversationMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AgentModelInput {
  message: string
  project: PageSpec | null
  selectionPaths: string[]
  conversation: AgentConversationMessage[]
}

export type AgentPlan =
  | { tool: 'create_page'; reply: string; page: PageSpec }
  | { tool: 'update_page'; reply: string; operations: PageSpecOperation[] }
  | { tool: 'read_project'; reply: string }
  | { tool: 'validate_page'; reply: string }
  | { tool: 'restore_version'; reply: string }

export interface ModelAdapter {
  plan(input: AgentModelInput): Promise<AgentPlan>
}

export interface OpenAICompatibleModelOptions {
  baseUrl: string
  apiKey: string
  model: string
  fetch?: typeof fetch
}

export class ModelAdapterError extends Error {
  constructor(message: string, readonly details?: unknown) {
    super(message)
    this.name = 'ModelAdapterError'
  }
}

export class OpenAICompatibleModelAdapter implements ModelAdapter {
  private readonly request: typeof fetch

  constructor(private readonly options: OpenAICompatibleModelOptions) {
    this.request = options.fetch ?? fetch
  }

  async plan(input: AgentModelInput): Promise<AgentPlan> {
    const endpoint = `${this.options.baseUrl.replace(/\/+$/u, '')}/chat/completions`
    const response = await this.request(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.options.model,
        messages: [
          { role: 'system', content: AGENT_SYSTEM_PROMPT },
          ...input.conversation.slice(-10),
          { role: 'user', content: buildUserPrompt(input) },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 8000,
      }),
      signal: AbortSignal.timeout(120_000),
    })

    const source = await response.text()
    let body: unknown
    try {
      body = JSON.parse(source)
    } catch {
      throw new ModelAdapterError('The model service returned an unreadable response.')
    }

    if (!response.ok) {
      const error = isRecord(body) && isRecord(body.error) ? body.error.message : undefined
      throw new ModelAdapterError(
        typeof error === 'string' ? error : `The model service returned HTTP ${response.status}.`,
      )
    }

    const content = extractChatContent(body)
    if (!content) throw new ModelAdapterError('The model service returned no planning result.')
    return parseAgentPlan(content)
  }
}

export class FixtureModelAdapter implements ModelAdapter {
  async plan(input: AgentModelInput): Promise<AgentPlan> {
    if (!input.project) {
      return {
        tool: 'create_page',
        reply: 'Created a complete desktop website from your description.',
        page: createFixturePageSpec(input.message),
      }
    }

    if (/\b(undo|revert|restore)\b|撤销|恢复上.{0,3}版/iu.test(input.message)) {
      return { tool: 'restore_version', reply: 'Restored the previous version.' }
    }

    const quoted = input.message.match(/[“"]([^”"]+)[”"]/)?.[1]
    if (quoted) {
      return {
        tool: 'update_page',
        reply: `Changed the main headline to “${quoted}”.`,
        operations: [{ op: 'set', path: 'hero.heading', value: quoted }],
      }
    }

    return {
      tool: 'update_page',
      reply: 'Refined the hero message while preserving the rest of the website.',
      operations: [
        {
          op: 'set',
          path: 'hero.body',
          value: 'A clearer, more focused introduction shaped around your latest direction.',
        },
      ],
    }
  }
}

export function createModelAdapterFromEnvironment(
  environment: NodeJS.ProcessEnv = process.env,
): ModelAdapter {
  if (environment.COPPERPLATE_MODEL_PROVIDER === 'fixture') return new FixtureModelAdapter()

  const apiKey = environment.COPPERPLATE_MODEL_API_KEY
  const baseUrl = environment.COPPERPLATE_MODEL_BASE_URL
  const model = environment.COPPERPLATE_MODEL_NAME
  if (!apiKey || !baseUrl || !model) {
    throw new ModelAdapterError(
      'The model service is not configured. Set COPPERPLATE_MODEL_API_KEY, COPPERPLATE_MODEL_BASE_URL, and COPPERPLATE_MODEL_NAME.',
    )
  }
  const normalizedBaseUrl = /\/v1\/?$/u.test(baseUrl) ? baseUrl : `${baseUrl.replace(/\/+$/u, '')}/v1`
  return new OpenAICompatibleModelAdapter({ apiKey, baseUrl: normalizedBaseUrl, model })
}

export function parseAgentPlan(source: string): AgentPlan {
  const cleaned = source.trim().replace(/^```(?:json)?\s*/u, '').replace(/\s*```$/u, '')
  let value: unknown
  try {
    value = JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start < 0 || end <= start) throw new ModelAdapterError('The model did not return valid JSON.')
    try {
      value = JSON.parse(cleaned.slice(start, end + 1))
    } catch {
      throw new ModelAdapterError('The model did not return valid JSON.')
    }
  }
  if (!isRecord(value) || typeof value.tool !== 'string' || typeof value.reply !== 'string') {
    throw new ModelAdapterError('The model plan is missing its tool or reply.')
  }
  switch (value.tool) {
    case 'create_page':
      if (!isRecord(value.page)) throw new ModelAdapterError('create_page requires a page object.')
      return { tool: 'create_page', reply: value.reply, page: value.page as unknown as PageSpec }
    case 'update_page':
      if (!Array.isArray(value.operations) || value.operations.length === 0) {
        throw new ModelAdapterError('update_page requires at least one operation.')
      }
      return {
        tool: 'update_page',
        reply: value.reply,
        operations: value.operations as PageSpecOperation[],
      }
    case 'read_project':
    case 'validate_page':
    case 'restore_version':
      return { tool: value.tool, reply: value.reply }
    default:
      throw new ModelAdapterError(`The model requested unsupported tool "${value.tool}".`)
  }
}

function buildUserPrompt(input: AgentModelInput) {
  return JSON.stringify(
    {
      request: input.message,
      selectedPageSpecPaths: input.selectionPaths,
      currentProject: input.project,
    },
    null,
    2,
  )
}

function extractChatContent(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.choices)) return undefined
  const first = value.choices[0]
  if (!isRecord(first) || !isRecord(first.message)) return undefined
  const content = first.message.content
  return typeof content === 'string' ? content : undefined
}

function isRecord(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

const AGENT_SYSTEM_PROMPT = `You are the planning model inside a desktop website design agent.

Goal:
- Create or modify one fixed-width 1180px desktop website from the user's request.
- Return exactly one JSON object. Never return markdown or source code.
- Choose one tool: create_page, update_page, read_project, validate_page, restore_version.

Rules:
- When currentProject is null, use create_page and provide a complete PageSpec.
- For normal changes, use update_page with the smallest useful operations.
- Use create_page on an existing project only for a full replacement; the application will ask the user to confirm.
- Use restore_version when the user asks to undo or restore the prior version.
- Use read_project for questions about the current site that do not require a change.
- Use validate_page when the user explicitly asks to check the page.
- Do not generate React, CSS, HTML, JavaScript, UIDR, patches, or implementation details.
- Use concise natural language in reply. Do not mention PageSpec, tools, UIDR, JSON, validation internals, or source code.
- Use HTTPS image URLs that depict the actual subject, product, place, or work. Do not use atmospheric gradients or abstract SVGs.
- PageSpec section ids use lowercase letters, digits, and hyphens.

PageSpec shape for create_page:
{
  "tool":"create_page",
  "reply":"natural language result",
  "page":{
    "schemaVersion":"1",
    "title":"1-100 chars",
    "description":"1-300 chars",
    "theme":{"background":"#ffffff","surface":"#f4f4f4","text":"#111111","muted":"#666666","accent":"#245c45","accentText":"#ffffff","font":"sans|serif|editorial"},
    "header":{"brand":"name","nav":[{"label":"Work","href":"#work"},{"label":"About","href":"#about"}],"action":{"label":"Contact","href":"#contact"}},
    "hero":{"eyebrow":"optional","heading":"headline","body":"supporting copy","primaryAction":{"label":"...","href":"#..."},"secondaryAction":{"label":"...","href":"#..."},"image":{"url":"https://...","alt":"specific description"}},
    "sections":[
      {"id":"work","type":"features","eyebrow":"optional","heading":"...","body":"optional","items":[{"title":"...","body":"...","image":{"url":"https://...","alt":"..."}}]},
      {"id":"approach","type":"split","eyebrow":"optional","heading":"...","body":"...","image":{"url":"https://...","alt":"..."},"action":{"label":"...","href":"#..."},"imagePosition":"left|right"},
      {"id":"proof","type":"stats","heading":"optional","items":[{"value":"12+","label":"Years"}]},
      {"id":"voices","type":"testimonials","eyebrow":"optional","heading":"...","items":[{"quote":"...","name":"...","role":"optional"}]},
      {"id":"contact","type":"cta","heading":"...","body":"...","action":{"label":"...","href":"mailto:..."}}
    ],
    "footer":{"brand":"name","tagline":"...","links":[{"label":"Email","href":"mailto:..."}],"copyright":"..."}
  }
}

Use 2-6 sections. features has 2-3 items; stats has 2-4; testimonials has 1-2.

update_page operations:
- {"op":"set","path":"hero.heading","value":"New heading"}
- {"op":"set","path":"theme.accent","value":"#123456"}
- {"op":"set","path":"header.nav","value":[...]}
- {"op":"set","path":"sections.work.heading","value":"New section heading"}
- {"op":"add_section","section":{complete section},"index":2}
- {"op":"replace_section","sectionId":"work","section":{complete section}}
- {"op":"remove_section","sectionId":"work"}

Return only the JSON object.`
