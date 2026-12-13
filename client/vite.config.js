import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // Allow Vite to transform .jsx inside @openscaffold/room-3d cleanly in dev mode
    exclude: ['@openscaffold/room-3d'],
  },
  server: {
    port: 5197,
    proxy: { '/api': 'http://localhost:3029' }
  }
})
