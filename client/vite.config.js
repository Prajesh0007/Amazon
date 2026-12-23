import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The browser always calls /api on its own address, in development and on Vercel alike.
    // That is what lets the sign-in cookie stay SameSite=Strict.
    proxy: { '/api': process.env.API_URL || 'http://localhost:5000' },
  },
  build: {
    // three.js is one large file by nature. It loads on its own, after the page is readable.
    chunkSizeWarningLimit: 1000,
  },
})
