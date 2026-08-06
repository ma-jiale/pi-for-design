import { describe, expect, it } from 'vitest'
import {
  createAgentProjectArchive,
  projectExportFilename,
} from './exportProject'

describe('Agent project export', () => {
  it('packages the generated page with its renderer, schema, and styles', () => {
    const archive = createAgentProjectArchive({
      title: 'Academic Profile',
      pageSpecSource: '{"title":"Academic Profile"}\n',
      uidrSource: '{"revision":"v_test"}\n',
      generatedSource: 'export function GeneratedPage() { return null }\n',
      rendererSource: 'export function PageRenderer() { return null }\n',
      rendererCssSource: '.generated-site { width: 1180px; }\n',
      pageSpecTypeSource: 'export interface PageSpec { title: string }\n',
    })
    const contents = archive.toString('utf8')

    expect(projectExportFilename('Academic Profile')).toBe('academic-profile-source.zip')
    expect(contents).toContain('academic-profile/src/preview/GeneratedPage.tsx')
    expect(contents).toContain('academic-profile/src/preview/PageRenderer.tsx')
    expect(contents).toContain('academic-profile/src/preview/agent-page.css')
    expect(contents).toContain('academic-profile/src/agent/pageSpec.ts')
    expect(contents).toContain('Academic Profile')
  })
})
