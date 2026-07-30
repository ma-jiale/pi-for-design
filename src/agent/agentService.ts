import { randomUUID } from 'node:crypto'
import type { AgentPlan, ModelAdapter } from './modelAdapter'
import { AgentTools } from './agentTools'
import {
  currentSnapshot,
  type ProjectRepository,
  type ProjectSession,
  type StoredAgentMessage,
} from './projectRepository'

export interface ProjectSummary {
  version: string
  title: string
  description: string
  updatedAt: string
}

export interface SessionView {
  id: string
  createdAt: string
  updatedAt: string
  messages: StoredAgentMessage[]
  project: ProjectSummary | null
}

export type AgentStreamEvent =
  | { type: 'status'; messageId: string; message: string }
  | { type: 'text.delta'; messageId: string; delta: string }
  | { type: 'message.completed'; message: StoredAgentMessage }
  | { type: 'project.updated'; project: ProjectSummary }
  | { type: 'error'; message: StoredAgentMessage }

export interface SendAgentMessageInput {
  message: string
  selection?: string[]
}

export class AgentService {
  private readonly tools: AgentTools

  constructor(
    private readonly repository: ProjectRepository,
    private readonly model: ModelAdapter,
    tools?: AgentTools,
  ) {
    this.tools = tools ?? new AgentTools(repository)
  }

  async createSession() {
    return sessionView(await this.repository.createSession())
  }

  async getSession(sessionId: string) {
    return sessionView(await this.repository.getSession(sessionId, true))
  }

  async *sendMessage(
    sessionId: string,
    input: SendAgentMessageInput,
  ): AsyncGenerator<AgentStreamEvent> {
    const text = input.message.trim()
    if (!text) throw new Error('Message cannot be empty.')

    const userMessage = await this.repository.appendMessage(sessionId, {
      role: 'user',
      text,
    })
    const messageId = `message_${randomUUID()}`

    try {
      let session = await this.repository.getSession(sessionId)
      const pending = session.pendingConfirmation
      if (pending && isAffirmative(text)) {
        yield { type: 'status', messageId, message: 'Replacing the website and checking the result…' }
        const result = await this.tools.createPage(sessionId, pending.prompt, pending.plan.page)
        yield { type: 'project.updated', project: projectSummary(result.session) as ProjectSummary }
        yield* this.completeMessage(sessionId, messageId, pending.plan.reply)
        return
      }
      if (pending && isNegative(text)) {
        await this.repository.setPendingConfirmation(sessionId)
        yield* this.completeMessage(sessionId, messageId, 'Kept the current website unchanged.')
        return
      }
      if (pending) await this.repository.setPendingConfirmation(sessionId)

      const project = currentSnapshot(session)
      const selection = input.selection ?? []
      const selectionPaths = await this.repository.selectionPaths(sessionId, selection)
      yield {
        type: 'status',
        messageId,
        message: project ? 'Reading the current website…' : 'Planning the website…',
      }

      const plan = await this.model.plan({
        message: text,
        project: project?.spec ?? null,
        selectionPaths,
        conversation: session.messages
          .filter((message) => message.id !== userMessage.id && message.role !== 'error')
          .map((message) => ({
            role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
            content: message.text,
          })),
      })

      session = await this.repository.getSession(sessionId)
      const current = currentSnapshot(session)

      if (plan.tool === 'create_page' && current) {
        await this.repository.setPendingConfirmation(sessionId, {
          plan,
          prompt: text,
          createdAt: new Date().toISOString(),
        })
        yield* this.completeMessage(
          sessionId,
          messageId,
          'This will replace the current website. Reply “confirm” to continue, or “cancel” to keep it.',
        )
        return
      }

      const result = await this.executePlan(sessionId, text, plan, selection)
      if (result.projectChanged) {
        const updatedSession = await this.repository.getSession(sessionId)
        const summary = projectSummary(updatedSession)
        if (summary) yield { type: 'project.updated', project: summary }
      }
      yield* this.completeMessage(sessionId, messageId, result.reply)
    } catch (error) {
      const message = await this.repository.appendMessage(sessionId, {
        id: messageId,
        role: 'error',
        text: naturalError(error),
      })
      yield { type: 'error', message }
    }
  }

  private async executePlan(
    sessionId: string,
    prompt: string,
    plan: AgentPlan,
    selection: string[],
  ) {
    switch (plan.tool) {
      case 'create_page':
        await this.tools.createPage(sessionId, prompt, plan.page)
        return { reply: plan.reply, projectChanged: true }
      case 'update_page':
        await this.tools.updatePage(sessionId, prompt, plan.operations, selection)
        return { reply: plan.reply, projectChanged: true }
      case 'restore_version':
        await this.tools.restoreVersion(sessionId)
        return { reply: plan.reply, projectChanged: true }
      case 'validate_page': {
        const result = await this.tools.validatePage(sessionId)
        return {
          reply: result.validation?.valid
            ? 'The website passed its structure, source, and desktop overflow checks.'
            : 'I found a problem in the website and left the current version unchanged.',
          projectChanged: false,
        }
      }
      case 'read_project':
        await this.tools.readProject(sessionId)
        return { reply: plan.reply, projectChanged: false }
    }
  }

  private async *completeMessage(
    sessionId: string,
    messageId: string,
    text: string,
  ): AsyncGenerator<AgentStreamEvent> {
    for (const delta of chunkText(text)) {
      yield { type: 'text.delta', messageId, delta }
      await new Promise((resolve) => setTimeout(resolve, 8))
    }
    const message = await this.repository.appendMessage(sessionId, {
      id: messageId,
      role: 'assistant',
      text,
    })
    yield { type: 'message.completed', message }
  }
}

export function sessionView(session: ProjectSession): SessionView {
  return {
    id: session.id,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    messages: session.messages,
    project: projectSummary(session),
  }
}

function projectSummary(session: ProjectSession): ProjectSummary | null {
  const project = currentSnapshot(session)
  if (!project) return null
  return {
    version: project.version,
    title: project.spec.title,
    description: project.spec.description,
    updatedAt: session.updatedAt,
  }
}

function* chunkText(text: string) {
  const matches = text.match(/.{1,12}(?:\s+|$)/gu)
  if (!matches) {
    yield text
    return
  }
  for (const chunk of matches) yield chunk
}

function isAffirmative(value: string) {
  return /^(?:confirm|yes|proceed|replace|确认|继续|替换|是的)[.!。！\s]*$/iu.test(value.trim())
}

function isNegative(value: string) {
  return /^(?:cancel|no|stop|keep|取消|不要|保留|停止)[.!。！\s]*$/iu.test(value.trim())
}

function naturalError(error: unknown) {
  const message = error instanceof Error ? error.message : ''
  if (/model service is not configured/iu.test(message)) {
    return 'The design agent is not connected right now. Please try again shortly.'
  }
  if (/earlier version/iu.test(message)) return 'There is no earlier version to restore yet.'
  if (/timed? ?out|abort/iu.test(message)) {
    return 'The design request took too long. The current website was left unchanged.'
  }
  if (/validation|PageSpec|UIDR|React source|desktop/iu.test(message)) {
    return 'The generated result did not pass its checks, so the current website was left unchanged.'
  }
  return message || 'The website could not be updated. The current version was left unchanged.'
}

