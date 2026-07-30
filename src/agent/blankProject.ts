import type { UIDRDocument } from '../domain'

export const BLANK_UIDR: UIDRDocument = {
  version: '0.1',
  revision: 'blank',
  projectId: 'copperplate-empty-project',
  name: 'Blank desktop page',
  pages: [{ id: 'desktop-page', name: 'Blank desktop page', route: '/', root: 'page_root' }],
  nodes: {
    page_root: {
      id: 'page_root',
      role: 'page',
      children: [],
      provenance: { createdBy: 'system' },
    },
  },
  tokens: { 'viewport.width': 1180 },
  breakpoints: [{ id: 'desktop', label: 'Desktop', width: 1180 }],
  provenance: { empty: true },
}

export const BLANK_SOURCE = `export function GeneratedPage() {
  return (
    <div
      data-uidr="page_root"
      aria-hidden="true"
      style={{ width: 1180, minHeight: 760, background: '#ffffff' }}
    />
  )
}
`

