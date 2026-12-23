import {defineConfig} from 'vite'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages serves the site from /<repo>/, so build with relative asset paths.
export default defineConfig({
  base: './',
  plugins: [tailwindcss()],
  build: {
    rolldownOptions: {
      // index.html is the player's table; the other two are extra pages.
      input: ['index.html', 'debug.html', 'p2p.html'],
    },
  },
})
