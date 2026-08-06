export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'error'
  text: string
  createdAt: string
}

export interface ProjectSummary {
  version: string
  title: string
  description: string
  updatedAt: string
}

export interface ChatSession {
  id: string
  createdAt: string
  updatedAt: string
  messages: ChatMessage[]
  project: ProjectSummary | null
}

export type ChatStreamEvent =
  | { type: 'status'; messageId: string; message: string }
  | { type: 'text.delta'; messageId: string; delta: string }
  | { type: 'message.completed'; message: ChatMessage }
  | { type: 'project.updated'; project: ProjectSummary }
  | { type: 'project.cleared'; revision: string }
  | { type: 'export.ready'; url: string; filename: string }
  | { type: 'error'; message: ChatMessage }

export interface SendMessageInput {
  prompt: string
  selectedIds: string[]
}

export interface ChatClient {
  connect(): Promise<ChatSession>
  send(input: SendMessageInput, onEvent: (event: ChatStreamEvent) => void): Promise<void>
}

const SESSION_STORAGE_KEY = 'copperplate.agent-session'

function appUrl(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`
}

class SessionChatClient implements ChatClient {
  private sessionId: string | null = null

  async connect(): Promise<ChatSession> {
    const storedSessionId = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (storedSessionId) {
      const restored = await fetch(appUrl(`api/sessions/${storedSessionId}`))
      if (restored.ok) {
        const body = (await restored.json()) as { session: ChatSession }
        this.sessionId = body.session.id
        return body.session
      }
      if (restored.status !== 404) throw new Error('Workspace unavailable')
      window.localStorage.removeItem(SESSION_STORAGE_KEY)
    }

    const response = await fetch(appUrl('api/sessions'), { method: 'POST' })
    if (!response.ok) throw new Error('Workspace unavailable')
    const body = (await response.json()) as { session: ChatSession }
    this.sessionId = body.session.id
    window.localStorage.setItem(SESSION_STORAGE_KEY, body.session.id)
    return body.session
  }

  async send(input: SendMessageInput, onEvent: (event: ChatStreamEvent) => void) {
    if (!this.sessionId) throw new Error('Workspace unavailable')
    const response = await fetch(appUrl(`api/sessions/${this.sessionId}/messages`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: input.prompt, selection: input.selectedIds }),
    })
    if (!response.ok || !response.body) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error ?? 'The change could not be applied.')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        const event = parseSseEvent(block)
        if (event) {
          onEvent(
            event.type === 'export.ready'
              ? {
                  ...event,
                  url: appUrl(`api/sessions/${this.sessionId}/export`),
                }
              : event,
          )
        }
        boundary = buffer.indexOf('\n\n')
      }
      if (done) break
    }
  }
}

function parseSseEvent(block: string): ChatStreamEvent | null {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
    .join('\n')
  if (!data) return null
  try {
    return JSON.parse(data) as ChatStreamEvent
  } catch {
    return null
  }
}

export const studioChatClient: ChatClient = new SessionChatClient()
