import type { UIDRDocument, UIDRNode } from '../domain'
import type { PageSection, PageSpec } from './pageSpec'

export interface CompiledPage {
  uidr: UIDRDocument
  source: string
}

export class DesignEngine {
  compile(spec: PageSpec, revision: string, transactionId: string): CompiledPage {
    return {
      uidr: compileUidr(spec, revision, transactionId),
      source: compileSource(spec),
    }
  }
}

function compileSource(spec: PageSpec) {
  const serialized = JSON.stringify(spec, null, 2)
  return `import type { PageSpec } from '../agent/pageSpec'\nimport { PageRenderer } from './PageRenderer'\n\nconst pageSpec: PageSpec = ${serialized}\n\nexport function GeneratedPage() {\n  return <PageRenderer spec={pageSpec} />\n}\n`
}

function compileUidr(spec: PageSpec, revision: string, transactionId: string): UIDRDocument {
  const nodes: Record<string, UIDRNode> = {}
  const createNode = (
    id: string,
    role: UIDRNode['role'],
    children: string[],
    content: Record<string, string> = {},
    sourcePath?: string,
  ) => {
    nodes[id] = {
      id,
      role,
      children,
      content,
      source: sourcePath ? { pageSpecPath: sourcePath } : undefined,
      provenance: { createdBy: 'ai', transactionId },
    }
  }

  const headerChildren = ['page_header_brand', 'page_header_nav']
  if (spec.header.action) headerChildren.push('page_header_action')
  createNode('page_header', 'navbar', headerChildren, {}, 'header')
  createNode('page_header_brand', 'text', [], { text: spec.header.brand }, 'header.brand')
  const navChildren = spec.header.nav.map((_, index) => `page_header_nav_${index}`)
  createNode('page_header_nav', 'container', navChildren, {}, 'header.nav')
  spec.header.nav.forEach((item, index) => {
    createNode(`page_header_nav_${index}`, 'link', [], { text: item.label }, `header.nav.${index}`)
  })
  if (spec.header.action) {
    createNode('page_header_action', 'button', [], { text: spec.header.action.label }, 'header.action')
  }

  const heroChildren = ['page_hero_copy', 'page_hero_visual']
  createNode('page_hero', 'hero', heroChildren, {}, 'hero')
  const heroCopyChildren = ['page_hero_heading', 'page_hero_body', 'page_hero_actions']
  if (spec.hero.eyebrow) heroCopyChildren.unshift('page_hero_eyebrow')
  createNode('page_hero_copy', 'container', heroCopyChildren, {}, 'hero')
  if (spec.hero.eyebrow) {
    createNode('page_hero_eyebrow', 'text', [], { text: spec.hero.eyebrow }, 'hero.eyebrow')
  }
  createNode('page_hero_heading', 'heading', [], { heading: spec.hero.heading }, 'hero.heading')
  createNode('page_hero_body', 'text', [], { text: spec.hero.body }, 'hero.body')
  const actionChildren = ['page_hero_primary_action']
  if (spec.hero.secondaryAction) actionChildren.push('page_hero_secondary_action')
  createNode('page_hero_actions', 'container', actionChildren, {}, 'hero')
  createNode('page_hero_primary_action', 'button', [], { text: spec.hero.primaryAction.label }, 'hero.primaryAction')
  if (spec.hero.secondaryAction) {
    createNode('page_hero_secondary_action', 'link', [], { text: spec.hero.secondaryAction.label }, 'hero.secondaryAction')
  }
  createNode('page_hero_visual', 'image', [], { alt: spec.hero.image.alt, src: spec.hero.image.url }, 'hero.image')

  const sectionIds = spec.sections.map((section) => compileSection(nodes, section, transactionId))

  const footerChildren = ['page_footer_brand', 'page_footer_links', 'page_footer_copyright']
  createNode('page_footer', 'footer', footerChildren, {}, 'footer')
  createNode('page_footer_brand', 'container', [], { heading: spec.footer.brand, body: spec.footer.tagline }, 'footer')
  const footerLinkChildren = spec.footer.links.map((_, index) => `page_footer_link_${index}`)
  createNode('page_footer_links', 'container', footerLinkChildren, {}, 'footer.links')
  spec.footer.links.forEach((item, index) => {
    createNode(`page_footer_link_${index}`, 'link', [], { text: item.label }, `footer.links.${index}`)
  })
  createNode('page_footer_copyright', 'text', [], { text: spec.footer.copyright }, 'footer.copyright')

  createNode('page_root', 'page', ['page_header', 'page_hero', ...sectionIds, 'page_footer'])

  return {
    version: '0.1',
    revision,
    projectId: 'copperplate-agent-project',
    name: spec.title,
    pages: [{ id: 'desktop-page', name: spec.title, route: '/', root: 'page_root' }],
    nodes,
    tokens: {
      'viewport.width': 1180,
      'color.background': spec.theme.background,
      'color.surface': spec.theme.surface,
      'color.text': spec.theme.text,
      'color.muted': spec.theme.muted,
      'color.accent': spec.theme.accent,
    },
    breakpoints: [{ id: 'desktop', label: 'Desktop', width: 1180 }],
    provenance: { pageSpecSchemaVersion: spec.schemaVersion, transactionId },
  }
}

function compileSection(
  nodes: Record<string, UIDRNode>,
  section: PageSection,
  transactionId: string,
) {
  const rootId = `section_${section.id}`
  const add = (
    id: string,
    role: UIDRNode['role'],
    children: string[],
    content: Record<string, string> = {},
    sourcePath?: string,
  ) => {
    nodes[id] = {
      id,
      role,
      children,
      content,
      source: sourcePath ? { pageSpecPath: sourcePath } : undefined,
      provenance: { createdBy: 'ai', transactionId },
    }
  }
  const path = `sections.${section.id}`

  switch (section.type) {
    case 'features': {
      const children = [`${rootId}_heading_group`, `${rootId}_items`]
      add(rootId, 'section', children, {}, path)
      const headingChildren = [`${rootId}_heading`]
      if (section.body) headingChildren.push(`${rootId}_body`)
      add(`${rootId}_heading_group`, 'container', headingChildren, {}, path)
      add(`${rootId}_heading`, 'heading', [], { heading: section.heading }, `${path}.heading`)
      if (section.body) add(`${rootId}_body`, 'text', [], { text: section.body }, `${path}.body`)
      const items = section.items.map((_, index) => `${rootId}_item_${index}`)
      add(`${rootId}_items`, 'grid', items, {}, `${path}.items`)
      section.items.forEach((item, index) => {
        add(`${rootId}_item_${index}`, 'card', [], { heading: item.title, body: item.body }, `${path}.items.${index}`)
      })
      return rootId
    }
    case 'split':
      add(rootId, 'section', [`${rootId}_image`, `${rootId}_copy`], {}, path)
      add(`${rootId}_image`, 'image', [], { alt: section.image.alt, src: section.image.url }, `${path}.image`)
      add(`${rootId}_copy`, 'container', [`${rootId}_heading`, `${rootId}_body`], {}, path)
      add(`${rootId}_heading`, 'heading', [], { heading: section.heading }, `${path}.heading`)
      add(`${rootId}_body`, 'text', [], { text: section.body }, `${path}.body`)
      return rootId
    case 'stats': {
      const items = section.items.map((_, index) => `${rootId}_item_${index}`)
      add(rootId, 'section', items, section.heading ? { heading: section.heading } : {}, path)
      section.items.forEach((item, index) => {
        add(`${rootId}_item_${index}`, 'card', [], { heading: item.value, text: item.label }, `${path}.items.${index}`)
      })
      return rootId
    }
    case 'testimonials': {
      const items = section.items.map((_, index) => `${rootId}_item_${index}`)
      add(rootId, 'section', [`${rootId}_heading`, ...items], {}, path)
      add(`${rootId}_heading`, 'heading', [], { heading: section.heading }, `${path}.heading`)
      section.items.forEach((item, index) => {
        add(`${rootId}_item_${index}`, 'card', [], { body: item.quote, heading: item.name }, `${path}.items.${index}`)
      })
      return rootId
    }
    case 'cta':
      add(rootId, 'section', [`${rootId}_heading`, `${rootId}_body`, `${rootId}_action`], {}, path)
      add(`${rootId}_heading`, 'heading', [], { heading: section.heading }, `${path}.heading`)
      add(`${rootId}_body`, 'text', [], { text: section.body }, `${path}.body`)
      add(`${rootId}_action`, 'button', [], { text: section.action.label }, `${path}.action`)
      return rootId
  }
}

