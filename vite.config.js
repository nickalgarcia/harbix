import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite doesn't run the serverless functions in api/, so in `npm run dev`
// every /api request goes to the live site instead. They use the live
// data, just as the local dashboard already does. API_PROXY picks another
// deployment; previews won't work, because they're behind Vercel's login.
const API_PROXY = process.env.API_PROXY || 'https://harbix.vercel.app'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: API_PROXY, changeOrigin: true },
    },
  },
})
