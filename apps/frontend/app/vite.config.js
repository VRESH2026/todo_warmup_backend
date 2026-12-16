import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// In dev, /api/* is proxied to the backend so the browser never needs CORS.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.js',
      globals: true,
      // dates.test.js uses node:test and is run by `npm run test:node`.
      exclude: ['**/node_modules/**', 'src/dates.test.js'],
    },
    server: {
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
