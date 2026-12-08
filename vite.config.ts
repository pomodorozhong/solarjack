import {defineConfig} from 'vite'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages serves the site from /<repo>/, so build with relative asset paths.
export default defineConfig({
  base: './',
  plugins: [tailwindcss()],
})
