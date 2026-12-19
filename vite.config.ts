import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// PAGES_BASE is set for GitHub Pages builds (project site subpath),
// e.g. PAGES_BASE=/PWAReader/
const base = process.env.PAGES_BASE ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'BookReader',
        short_name: 'BookReader',
        description: 'Offline-first FB2 book reader',
        theme_color: '#1c1917',
        background_color: '#f7f2e9',
        display: 'standalone',
        start_url: base,
        icons: [
          { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
          {
            src: `${base}icons/icon-512-maskable.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: [
          '**/*.{js,css,html,woff,woff2,ttf,png,svg}',
        ],
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
  server: { port: 5173 },
  build: { chunkSizeWarningLimit: 1600 },
})