import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // three.js 자체가 크므로 경고 기준만 올린다.
  build: { chunkSizeWarningLimit: 1600 },
})
