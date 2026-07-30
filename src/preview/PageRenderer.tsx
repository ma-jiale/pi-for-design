import type { CSSProperties } from 'react'
import type { PageSection, PageSpec } from '../agent/pageSpec'
import './agent-page.css'

interface PageRendererProps {
  spec: PageSpec
}

const FONT_STACKS: Record<PageSpec['theme']['font'], string> = {
  sans: 'Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  editorial: '"Arial Narrow", "Helvetica Neue", Arial, sans-serif',
}

export function PageRenderer({ spec }: PageRendererProps) {
  const theme = {
    '--page-background': spec.theme.background,
    '--page-surface': spec.theme.surface,
    '--page-text': spec.theme.text,
    '--page-muted': spec.theme.muted,
    '--page-accent': spec.theme.accent,
    '--page-accent-text': spec.theme.accentText,
    '--page-font': FONT_STACKS[spec.theme.font],
  } as CSSProperties

  return (
    <div className="generated-site" data-uidr="page_root" style={theme}>
      <header className="generated-header" data-uidr="page_header">
        <a className="generated-brand" data-uidr="page_header_brand" href="#top">
          {spec.header.brand}
        </a>
        <nav className="generated-nav" data-uidr="page_header_nav" aria-label="Primary navigation">
          {spec.header.nav.map((item, index) => (
            <a data-uidr={`page_header_nav_${index}`} href={item.href} key={`${item.label}-${item.href}`}>
              {item.label}
            </a>
          ))}
        </nav>
        {spec.header.action && (
          <ActionLink action={spec.header.action} className="generated-button generated-button--small" uidr="page_header_action" />
        )}
      </header>

      <main id="top">
        <section className="generated-hero" data-uidr="page_hero">
          <div className="generated-hero__copy" data-uidr="page_hero_copy">
            {spec.hero.eyebrow && <p className="generated-eyebrow" data-uidr="page_hero_eyebrow">{spec.hero.eyebrow}</p>}
            <h1 data-uidr="page_hero_heading">{spec.hero.heading}</h1>
            <p className="generated-hero__body" data-uidr="page_hero_body">{spec.hero.body}</p>
            <div className="generated-actions" data-uidr="page_hero_actions">
              <ActionLink action={spec.hero.primaryAction} className="generated-button" uidr="page_hero_primary_action" />
              {spec.hero.secondaryAction && (
                <ActionLink action={spec.hero.secondaryAction} className="generated-text-link" uidr="page_hero_secondary_action" />
              )}
            </div>
          </div>
          <div className="generated-hero__visual" data-uidr="page_hero_visual">
            <img src={spec.hero.image.url} alt={spec.hero.image.alt} />
          </div>
        </section>

        {spec.sections.map((section) => (
          <PageSectionView section={section} key={section.id} />
        ))}
      </main>

      <footer className="generated-footer" data-uidr="page_footer">
        <div data-uidr="page_footer_brand">
          <strong>{spec.footer.brand}</strong>
          <p>{spec.footer.tagline}</p>
        </div>
        <nav data-uidr="page_footer_links" aria-label="Footer navigation">
          {spec.footer.links.map((item, index) => (
            <a data-uidr={`page_footer_link_${index}`} href={item.href} key={`${item.label}-${item.href}`}>
              {item.label}
            </a>
          ))}
        </nav>
        <small data-uidr="page_footer_copyright">{spec.footer.copyright}</small>
      </footer>
    </div>
  )
}

function PageSectionView({ section }: { section: PageSection }) {
  switch (section.type) {
    case 'features':
      return (
        <section className="generated-section generated-features" data-uidr={`section_${section.id}`} id={section.id}>
          <SectionHeading section={section} />
          <div className="generated-feature-grid" data-uidr={`section_${section.id}_items`}>
            {section.items.map((item, index) => (
              <article data-uidr={`section_${section.id}_item_${index}`} key={`${item.title}-${index}`}>
                {item.image && <img src={item.image.url} alt={item.image.alt} />}
                <div>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )
    case 'split':
      return (
        <section
          className={`generated-section generated-split generated-split--${section.imagePosition}`}
          data-uidr={`section_${section.id}`}
          id={section.id}
        >
          <div className="generated-split__image" data-uidr={`section_${section.id}_image`}>
            <img src={section.image.url} alt={section.image.alt} />
          </div>
          <div className="generated-split__copy" data-uidr={`section_${section.id}_copy`}>
            {section.eyebrow && <p className="generated-eyebrow">{section.eyebrow}</p>}
            <h2>{section.heading}</h2>
            <p>{section.body}</p>
            {section.action && <ActionLink action={section.action} className="generated-text-link" uidr={`section_${section.id}_action`} />}
          </div>
        </section>
      )
    case 'stats':
      return (
        <section className="generated-section generated-stats" data-uidr={`section_${section.id}`} id={section.id}>
          {section.heading && <h2 data-uidr={`section_${section.id}_heading`}>{section.heading}</h2>}
          <div data-uidr={`section_${section.id}_items`}>
            {section.items.map((item, index) => (
              <article data-uidr={`section_${section.id}_item_${index}`} key={`${item.value}-${index}`}>
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </article>
            ))}
          </div>
        </section>
      )
    case 'testimonials':
      return (
        <section className="generated-section generated-testimonials" data-uidr={`section_${section.id}`} id={section.id}>
          <SectionHeading section={section} />
          <div data-uidr={`section_${section.id}_items`}>
            {section.items.map((item, index) => (
              <figure data-uidr={`section_${section.id}_item_${index}`} key={`${item.name}-${index}`}>
                <blockquote>“{item.quote}”</blockquote>
                <figcaption>
                  <strong>{item.name}</strong>
                  {item.role && <span>{item.role}</span>}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )
    case 'cta':
      return (
        <section className="generated-section generated-cta" data-uidr={`section_${section.id}`} id={section.id}>
          <div>
            <h2 data-uidr={`section_${section.id}_heading`}>{section.heading}</h2>
            <p data-uidr={`section_${section.id}_body`}>{section.body}</p>
          </div>
          <ActionLink action={section.action} className="generated-button" uidr={`section_${section.id}_action`} />
        </section>
      )
  }
}

function SectionHeading({ section }: { section: Extract<PageSection, { type: 'features' | 'testimonials' }> }) {
  return (
    <div className="generated-section-heading" data-uidr={`section_${section.id}_heading_group`}>
      <div>
        {section.eyebrow && <p className="generated-eyebrow">{section.eyebrow}</p>}
        <h2 data-uidr={`section_${section.id}_heading`}>{section.heading}</h2>
      </div>
      {'body' in section && section.body && <p data-uidr={`section_${section.id}_body`}>{section.body}</p>}
    </div>
  )
}

function ActionLink({ action, className, uidr }: { action: { label: string; href: string }; className: string; uidr: string }) {
  return <a className={className} data-uidr={uidr} href={action.href}>{action.label}</a>
}

