/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // The backend (ASP.NET Core) runs on port 5080 in development.
      '/api': {
        target: 'http://localhost:5080',
        changeOrigin: true,
      },
      // Uploaded images are served by the backend too.
      '/uploads': {
        target: 'http://localhost:5080',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
