import type { PageSpec } from './pageSpec'

export function createFixturePageSpec(prompt = 'Create a modern creative studio website'): PageSpec {
  const normalized = prompt.toLowerCase()
  const isArchitecture = /architect|architecture|interior|空间|建筑/u.test(normalized)
  const isTechnology = /software|technology|saas|platform|科技|软件/u.test(normalized)
  const brand = isArchitecture ? 'FORM / FIELD' : isTechnology ? 'NORTHSTAR' : 'COMMON GROUND'
  const title = isArchitecture
    ? 'Form / Field Architecture'
    : isTechnology
      ? 'Northstar Operations Platform'
      : 'Common Ground Creative Studio'

  return {
    schemaVersion: '1',
    title,
    description: `A focused desktop website generated from: ${prompt.slice(0, 180)}`,
    theme: {
      background: '#f7f7f4',
      surface: '#ffffff',
      text: '#171717',
      muted: '#62625d',
      accent: isTechnology ? '#155eef' : '#1d4438',
      accentText: '#ffffff',
      font: isArchitecture ? 'editorial' : 'sans',
    },
    header: {
      brand,
      nav: [
        { label: 'Work', href: '#work' },
        { label: 'Approach', href: '#approach' },
        { label: 'About', href: '#about' },
      ],
      action: { label: 'Start a project', href: '#contact' },
    },
    hero: {
      eyebrow: isTechnology ? 'Operational clarity, built in' : 'Independent practice · Shanghai',
      heading: isArchitecture
        ? 'Spaces shaped around how life actually unfolds.'
        : isTechnology
          ? 'One calm system for complex operational work.'
          : 'Clear ideas, made tangible and useful.',
      body: isArchitecture
        ? 'We design enduring homes, workplaces, and public interiors with close attention to material, light, and everyday movement.'
        : isTechnology
          ? 'Northstar brings planning, handoffs, and live project signals into one workspace your whole team can trust.'
          : 'Common Ground partners with thoughtful teams to shape identities, digital products, and campaigns with lasting character.',
      primaryAction: { label: isTechnology ? 'Request a demo' : 'View selected work', href: '#work' },
      secondaryAction: { label: 'Our approach', href: '#approach' },
      image: {
        url: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1400&q=85',
        alt: 'A bright contemporary studio workspace',
      },
    },
    sections: [
      {
        id: 'work',
        type: 'features',
        eyebrow: 'Selected work',
        heading: 'Built with purpose, not decoration.',
        body: 'A small selection of projects where strategy, form, and careful execution meet.',
        items: [
          {
            title: isTechnology ? 'Live planning' : 'Harbour House',
            body: isTechnology
              ? 'Shared plans stay connected to the work as priorities change.'
              : 'A quiet coastal retreat organized around shade, wind, and long views.',
            image: {
              url: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=900&q=80',
              alt: 'A refined contemporary interior',
            },
          },
          {
            title: isTechnology ? 'Clear handoffs' : 'Material Library',
            body: isTechnology
              ? 'Every decision carries its context into the next stage.'
              : 'A flexible workplace and archive built for a growing creative team.',
            image: {
              url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=900&q=80',
              alt: 'A collaborative modern office',
            },
          },
          {
            title: isTechnology ? 'Trusted signals' : 'Civic Room',
            body: isTechnology
              ? 'Leaders see progress and risk without chasing status reports.'
              : 'A warm public interior designed for meetings, making, and exchange.',
            image: {
              url: 'https://images.unsplash.com/photo-1497366753844-1d2f702344c7?auto=format&fit=crop&w=900&q=80',
              alt: 'A warm meeting space with natural light',
            },
          },
        ],
      },
      {
        id: 'approach',
        type: 'split',
        eyebrow: 'How we work',
        heading: 'Close collaboration from first question to final detail.',
        body: 'We begin by making the problem clear. Research, prototypes, and direct conversation keep decisions grounded as the work develops.',
        image: {
          url: 'https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=1400&q=85',
          alt: 'A team collaborating around a shared table',
        },
        action: { label: 'Learn about the process', href: '#about' },
        imagePosition: 'left',
      },
      {
        id: 'proof',
        type: 'stats',
        heading: 'Small enough to stay close. Experienced enough to deliver.',
        items: [
          { value: '12+', label: 'Years in practice' },
          { value: '48', label: 'Projects delivered' },
          { value: '7', label: 'Long-term partners' },
          { value: '4', label: 'Design disciplines' },
        ],
      },
      {
        id: 'about',
        type: 'testimonials',
        eyebrow: 'In partnership',
        heading: 'Work that feels considered at every stage.',
        items: [
          {
            quote: 'They brought uncommon clarity to a complicated brief and made every decision feel deliberate.',
            name: 'Maya Chen',
            role: 'Founder, Field Notes',
          },
          {
            quote: 'The process was direct, generous, and rigorous. The result feels unmistakably ours.',
            name: 'Jon Bell',
            role: 'Director, Assembly',
          },
        ],
      },
      {
        id: 'contact',
        type: 'cta',
        heading: 'Have a project worth making well?',
        body: 'Tell us what you are working through, where things stand, and what a useful outcome would look like.',
        action: { label: 'Start a conversation', href: 'mailto:hello@example.com' },
      },
    ],
    footer: {
      brand,
      tagline: 'Independent, collaborative, and committed to work with lasting value.',
      links: [
        { label: 'Instagram', href: 'https://www.instagram.com/' },
        { label: 'LinkedIn', href: 'https://www.linkedin.com/' },
        { label: 'Email', href: 'mailto:hello@example.com' },
      ],
      copyright: `© ${new Date().getFullYear()} ${brand}. All rights reserved.`,
    },
  }
}

