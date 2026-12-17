import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'

// In dev, /api/* is proxied to the backend so the browser never needs CORS.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: 'unit',
            environment: 'jsdom',
            setupFiles: './src/test/setup.js',
            globals: true,
            // dates.test.js uses node:test and is run by `npm run test:node`.
            // *.browser.test.jsx need real layout and pointer input (see test:browser).
            exclude: ['**/node_modules/**', 'src/dates.test.js', 'src/**/*.browser.test.*'],
          },
        },
        {
          extends: true,
          test: {
            name: 'browser',
            include: ['src/**/*.browser.test.jsx'],
            browser: {
              enabled: true,
              headless: true,
              provider: playwright(),
              instances: [{ browser: 'chromium' }],
            },
          },
        },
      ],
    },
    server: {
      host: true,
      // Docker Desktop on Windows doesn't forward file events, so poll for changes.
      watch: { usePolling: true },
      proxy: {
        '/api': {
          target: env.BACKEND_URL || 'http://localhost:8040',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, ''),
        },
      },
    },
  }
})
