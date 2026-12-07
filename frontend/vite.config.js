import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Vite config for local development.
// - Tailwind plugin enables Tailwind v4.
// - The /api proxy forwards frontend calls to Flask during local dev,
//   so the browser can call /api/... without CORS issues.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
