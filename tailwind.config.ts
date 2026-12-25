import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'sans-serif'],
        mono: ['Monaco', 'Consolas', 'monospace'],
      },
      colors: {
        'gray': {
          200: '#e5e5e5',
          400: '#a3a3a3',
        }
      },
    },
  },
}
export default config
