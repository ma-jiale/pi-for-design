import { copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = process.cwd()

await Promise.all([
  copyFile(
    resolve(root, 'src/preview/uidr.seed.json'),
    resolve(root, 'src/preview/uidr.json'),
  ),
  copyFile(
    resolve(root, 'src/preview/GeneratedPage.seed.tsx'),
    resolve(root, 'src/preview/GeneratedPage.tsx'),
  ),
])

process.stdout.write('Preview reset to the checked-in UIDR/source seed.\n')
