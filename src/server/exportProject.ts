import { Buffer } from 'node:buffer'

interface ExportProjectInput {
  uidrSource: string
  generatedSource: string
  cssSource: string
}

export interface AgentExportProjectInput {
  title: string
  pageSpecSource: string
  uidrSource: string
  generatedSource: string
  rendererSource: string
  rendererCssSource: string
  pageSpecTypeSource: string
}

interface ArchiveEntry {
  name: string
  data: Buffer
  crc: number
  offset: number
}

const CRC_TABLE = Array.from({ length: 256 }, (_, value) => {
  let crc = value
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  }
  return crc >>> 0
})

function crc32(data: Buffer) {
  let crc = 0xffffffff
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function dosTimestamp(date: Date) {
  const year = Math.max(1980, date.getFullYear())
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return { time, day }
}

function localHeader(entry: ArchiveEntry, time: number, day: number) {
  const name = Buffer.from(entry.name)
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50, 0)
  header.writeUInt16LE(20, 4)
  header.writeUInt16LE(0, 6)
  header.writeUInt16LE(0, 8)
  header.writeUInt16LE(time, 10)
  header.writeUInt16LE(day, 12)
  header.writeUInt32LE(entry.crc, 14)
  header.writeUInt32LE(entry.data.length, 18)
  header.writeUInt32LE(entry.data.length, 22)
  header.writeUInt16LE(name.length, 26)
  header.writeUInt16LE(0, 28)
  return Buffer.concat([header, name, entry.data])
}

function centralHeader(entry: ArchiveEntry, time: number, day: number) {
  const name = Buffer.from(entry.name)
  const header = Buffer.alloc(46)
  header.writeUInt32LE(0x02014b50, 0)
  header.writeUInt16LE(20, 4)
  header.writeUInt16LE(20, 6)
  header.writeUInt16LE(0, 8)
  header.writeUInt16LE(0, 10)
  header.writeUInt16LE(time, 12)
  header.writeUInt16LE(day, 14)
  header.writeUInt32LE(entry.crc, 16)
  header.writeUInt32LE(entry.data.length, 20)
  header.writeUInt32LE(entry.data.length, 24)
  header.writeUInt16LE(name.length, 28)
  header.writeUInt16LE(0, 30)
  header.writeUInt16LE(0, 32)
  header.writeUInt16LE(0, 34)
  header.writeUInt16LE(0, 36)
  header.writeUInt32LE(0, 38)
  header.writeUInt32LE(entry.offset, 42)
  return Buffer.concat([header, name])
}

function zip(files: Record<string, string>) {
  const timestamp = dosTimestamp(new Date())
  const entries: ArchiveEntry[] = []
  const localParts: Buffer[] = []
  let offset = 0

  for (const [name, source] of Object.entries(files)) {
    const data = Buffer.from(source)
    const entry = { name, data, crc: crc32(data), offset }
    const local = localHeader(entry, timestamp.time, timestamp.day)
    entries.push(entry)
    localParts.push(local)
    offset += local.length
  }

  const centralParts = entries.map((entry) => centralHeader(entry, timestamp.time, timestamp.day))
  const centralSize = centralParts.reduce((size, part) => size + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, ...centralParts, end])
}

export function projectExportFilename(title: string) {
  return `${projectSlug(title)}-source.zip`
}

export function createAgentProjectArchive({
  title,
  pageSpecSource,
  uidrSource,
  generatedSource,
  rendererSource,
  rendererCssSource,
  pageSpecTypeSource,
}: AgentExportProjectInput) {
  const slug = projectSlug(title)
  const root = `${slug}/`
  const files: Record<string, string> = {
    [`${root}package.json`]: `${JSON.stringify(
      {
        name: slug,
        version: '0.1.0',
        private: true,
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'tsc -b && vite build',
          preview: 'vite preview',
        },
        dependencies: {
          react: '^18.3.1',
          'react-dom': '^18.3.1',
        },
        devDependencies: {
          '@types/react': '^18.3.0',
          '@types/react-dom': '^18.3.0',
          '@vitejs/plugin-react': '^4.5.0',
          typescript: '^5.8.3',
          vite: '^7.0.0',
        },
      },
      null,
      2,
    )}\n`,
    [`${root}index.html`]: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>
`,
    [`${root}src/main.tsx`]: `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GeneratedPage } from './preview/GeneratedPage'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')
createRoot(root).render(<StrictMode><GeneratedPage /></StrictMode>)
`,
    [`${root}src/styles.css`]: `html, body, #root { margin: 0; min-width: 1180px; min-height: 100%; }\n`,
    [`${root}src/preview/GeneratedPage.tsx`]: generatedSource,
    [`${root}src/preview/PageRenderer.tsx`]: rendererSource,
    [`${root}src/preview/agent-page.css`]: rendererCssSource,
    [`${root}src/agent/pageSpec.ts`]: pageSpecTypeSource,
    [`${root}src/page-spec.json`]: pageSpecSource,
    [`${root}src/uidr.json`]: uidrSource,
    [`${root}vite.config.ts`]: `import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [react()] })
`,
    [`${root}tsconfig.json`]: `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          lib: ['ES2022', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          moduleResolution: 'Bundler',
          resolveJsonModule: true,
          isolatedModules: true,
          noEmit: true,
          jsx: 'react-jsx',
          strict: true,
          skipLibCheck: true,
        },
        include: ['src', 'vite.config.ts'],
      },
      null,
      2,
    )}\n`,
    [`${root}README.md`]: `# ${title}\n\nExported by Copperplate.\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n`,
  }

  return zip(files)
}

function projectSlug(title: string) {
  const slug = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 60)
  return slug || 'copperplate-page'
}

function escapeHtml(value: string) {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;')
}

export function createExportProjectArchive({
  uidrSource,
  generatedSource,
  cssSource,
}: ExportProjectInput) {
  const root = 'morrow-coffee/'
  const files: Record<string, string> = {
    [`${root}package.json`]: `${JSON.stringify(
      {
        name: 'morrow-coffee',
        version: '0.1.0',
        private: true,
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'tsc -b && vite build',
          preview: 'vite preview',
        },
        dependencies: {
          react: '^18.3.1',
          'react-dom': '^18.3.1',
        },
        devDependencies: {
          '@types/node': '^22.15.0',
          '@types/react': '^18.3.0',
          '@types/react-dom': '^18.3.0',
          '@vitejs/plugin-react': '^4.5.0',
          autoprefixer: '^10.4.21',
          postcss: '^8.5.6',
          tailwindcss: '^3.4.17',
          typescript: '^5.8.3',
          vite: '^7.0.0',
        },
      },
      null,
      2,
    )}\n`,
    [`${root}index.html`]: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#f3eddf" />
    <title>Morrow Coffee</title>
  </head>
  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>
`,
    [`${root}src/main.tsx`]: `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GeneratedPage } from './GeneratedPage'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')
createRoot(root).render(<StrictMode><GeneratedPage /></StrictMode>)
`,
    [`${root}src/GeneratedPage.tsx`]: generatedSource,
    [`${root}src/styles.css`]: cssSource,
    [`${root}src/uidr.json`]: uidrSource,
    [`${root}vite.config.ts`]: `import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [react()] })
`,
    [`${root}tsconfig.json`]: `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          useDefineForClassFields: true,
          lib: ['ES2022', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          moduleResolution: 'Bundler',
          resolveJsonModule: true,
          isolatedModules: true,
          noEmit: true,
          jsx: 'react-jsx',
          strict: true,
          skipLibCheck: true,
        },
        include: ['src', 'vite.config.ts'],
      },
      null,
      2,
    )}\n`,
    [`${root}tailwind.config.ts`]: `import type { Config } from 'tailwindcss'

export default { content: ['./index.html', './src/**/*.{ts,tsx}'], theme: { extend: {} }, plugins: [] } satisfies Config
`,
    [`${root}postcss.config.cjs`]: `module.exports = { plugins: { tailwindcss: {}, autoprefixer: {} } }\n`,
    [`${root}README.md`]: `# Morrow Coffee\n\nExported by Copperplate.\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\nThe authoritative design snapshot is available at \`src/uidr.json\`.\n`,
    [`${root}design-decisions.md`]: `# Design decisions\n\n- Export revision: ${JSON.parse(uidrSource).revision}\n- Responsive targets: 390px mobile and 1180px desktop\n- Generated from UIDR; source edits are not synchronized back into Copperplate\n`,
  }

  return zip(files)
}
