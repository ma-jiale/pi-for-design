import { randomUUID } from 'node:crypto'
import { DesignEngine } from './designEngine'
import { applyPageSpecOperations, type PageSpec, type PageSpecOperation } from './pageSpec'
import {
  currentSnapshot,
  type PageSpecTransaction,
  type ProjectRepository,
  type ProjectSession,
  type ProjectSnapshot,
} from './projectRepository'
import { ValidationService, type ValidationReport } from './validationService'

export interface AgentToolResult {
  session: ProjectSession
  project: ProjectSnapshot | null
  validation?: ValidationReport
}

export class AgentTools {
  constructor(
    private readonly repository: ProjectRepository,
    private readonly designEngine = new DesignEngine(),
    private readonly validation = new ValidationService(),
  ) {}

  async readProject(sessionId: string): Promise<AgentToolResult> {
    const session = await this.repository.getSession(sessionId)
    return { session, project: currentSnapshot(session) }
  }

  async createPage(sessionId: string, prompt: string, spec: PageSpec): Promise<AgentToolResult> {
    const session = await this.repository.getSession(sessionId)
    return this.commit(session, prompt, spec, [], ['page_root'], 'Created the website.')
  }

  async updatePage(
    sessionId: string,
    prompt: string,
    operations: PageSpecOperation[],
    scope: string[],
  ): Promise<AgentToolResult> {
    const session = await this.repository.getSession(sessionId)
    const current = currentSnapshot(session)
    if (!current) throw new Error('Create a website before trying to modify it.')
    const nextSpec = applyPageSpecOperations(current.spec, operations)
    return this.commit(
      session,
      prompt,
      nextSpec,
      operations,
      scope.length > 0 ? scope : ['page_root'],
      'Updated the website.',
    )
  }

  async validatePage(sessionId: string): Promise<AgentToolResult> {
    const session = await this.repository.getSession(sessionId)
    const project = currentSnapshot(session)
    if (!project) throw new Error('There is no generated website to validate yet.')
    return {
      session,
      project,
      validation: this.validation.validate(project.spec, {
        uidr: project.uidr,
        source: project.source,
      }),
    }
  }

  async restoreVersion(sessionId: string): Promise<AgentToolResult> {
    const session = await this.repository.restorePreviousVersion(sessionId)
    return { session, project: currentSnapshot(session) }
  }

  async clearPage(sessionId: string): Promise<AgentToolResult> {
    const session = await this.repository.clearProject(sessionId)
    return { session, project: null }
  }

  private async commit(
    session: ProjectSession,
    prompt: string,
    spec: PageSpec,
    operations: PageSpecOperation[],
    scope: string[],
    summary: string,
  ): Promise<AgentToolResult> {
    const transactionId = `tx_${randomUUID()}`
    const version = `v_${randomUUID()}`
    const compiled = this.designEngine.compile(spec, version, transactionId)
    const report = this.validation.validate(spec, compiled)
    if (!report.valid) {
      const error = new Error(report.errors.join(' '))
      error.name = 'PageValidationError'
      throw error
    }
    const transaction: PageSpecTransaction = {
      id: transactionId,
      baseVersion: session.currentVersion,
      prompt,
      scope,
      operations,
      acceptance: ['valid_page_spec', 'valid_uidr', 'valid_react', 'desktop_no_overflow'],
      status: 'applied',
    }
    const snapshot: ProjectSnapshot = {
      version,
      createdAt: new Date().toISOString(),
      summary,
      spec,
      uidr: compiled.uidr,
      source: compiled.source,
      transaction,
    }
    const nextSession = await this.repository.commitProject(session.id, {
      expectedVersion: session.currentVersion,
      snapshot,
    })
    return { session: nextSession, project: currentSnapshot(nextSession), validation: report }
  }
}
