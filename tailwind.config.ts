import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './preview.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        copper: {
          50: '#fff8f3',
          100: '#fce9dc',
          400: '#c97943',
          500: '#ad5f30',
          700: '#71391e',
          950: '#24130d'
        }
      }
    }
  },
  plugins: []
} satisfies Config
