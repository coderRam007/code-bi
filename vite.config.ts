import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.local/**'],
    },
    watch: { ignored: ['**/.local/**'] },
    proxy: { '/api': 'http://127.0.0.1:4174' },
  },
  build: {
    rollupOptions: {
      output: { manualChunks: { charts: ['recharts'] } },
    },
  },
})
