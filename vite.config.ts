import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base: './' lets the same build work at a domain root or a sub-path (e.g. GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [react()],
})
