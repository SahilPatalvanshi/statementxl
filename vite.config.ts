import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // pdf.js and the Excel writer are large but load only when a file is converted
  build: { chunkSizeWarningLimit: 1500 },
})
