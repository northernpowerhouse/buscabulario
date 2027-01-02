/// <reference types="vitest/config" />
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/buscabulario/',
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Buscabulario',
        short_name: 'Buscabulario',
        description: 'Free Spanish–English dictionary that turns your lookups into flashcards.',
        theme_color: '#b3261e',
        background_color: '#f7f6f3',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // The app itself only. Dictionary files are kept by src/lib/sources/offline.ts.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'], globIgnores: ['data/**'] },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
