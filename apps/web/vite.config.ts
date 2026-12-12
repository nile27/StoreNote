import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // /api 요청은 로컬 API 서버(:3000)로 전달
    proxy: { '/api': 'http://localhost:3000' },
  },
})
