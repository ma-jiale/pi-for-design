import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { copperplateM0Plugin } from './src/server/m0Plugin'

const base = '/copper/'

export default defineConfig({
  base,
  plugins: [
    react(),
    copperplateM0Plugin({
      apiPrefix: `${base}api`,
      uidrPath: resolve(process.cwd(), 'src/preview/uidr.json'),
      sourcePath: resolve(process.cwd(), 'src/preview/GeneratedPage.tsx'),
      seedUidrPath: resolve(process.cwd(), 'src/preview/uidr.seed.json'),
      seedSourcePath: resolve(process.cwd(), 'src/preview/GeneratedPage.seed.tsx'),
      previewCssPath: resolve(process.cwd(), 'src/preview/preview.css'),
      sessionDataPath: process.env.COPPERPLATE_SESSION_DATA_PATH,
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: ['ixd.sjtu.edu.cn'],
  },
  build: {
    rollupOptions: {
      input: {
        studio: resolve(process.cwd(), 'index.html'),
        preview: resolve(process.cwd(), 'preview.html'),
      },
    },
  },
})
