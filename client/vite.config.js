import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const words = (file) => fileURLToPath(new URL(`./src/i18n/${file}.js`, import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  // Every element is made by our own small runtime, which puts its words in the chosen language.
  plugins: [react({ jsxImportSource: 'town' }), tailwindcss()],
  resolve: { alias: { 'town/jsx-runtime': words('jsx-runtime'), 'town/jsx-dev-runtime': words('jsx-dev-runtime') } },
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
