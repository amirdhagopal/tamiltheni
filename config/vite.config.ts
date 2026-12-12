/// <reference types="vitest" />
import crypto from 'node:crypto';
import fs from 'node:fs';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

function getAudioManifestVersion(): string {
    try {
        const manifestUrl = new URL('../public/assets/audio/ta/manifest.json', import.meta.url);
        const bytes = fs.readFileSync(manifestUrl);
        return crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    } catch {
        return 'dev';
    }
}

export default defineConfig(({ command, isPreview }) => ({
    // When running from root with --config, root defaults to CWD (root).
    // Use relative paths to support both local preview at root and production deployment
    base: './',
    define: {
        __AUDIO_MANIFEST_VERSION__: JSON.stringify(getAudioManifestVersion()),
    },
    build: {
        outDir: 'docs',
        emptyOutDir: true,
        rollupOptions: {
            input: {
                index: 'index.html',
                theni1: 'html/theni1.html',
                theni2: 'html/theni2.html',
                theni34: 'html/theni34.html',
                theni5: 'html/theni5.html',
            },
        },
    },
    plugins: [
        preact(),
        VitePWA({
            injectRegister: null, // Manual registration to handle relative paths correctly
            manifestFilename: 'manifest.webmanifest',
            // We specify the manifest content but disable injecting the link tag to HTML
            // because vite-plugin-pwa doesn't handle subdirectories correctly with relative base
            manifest: {
                name: 'TamilTheni - தமிழ்த்தேனி',
                short_name: 'TamilTheni',
                description: 'Tamil language learning app for the FETNA Tamil Theni competition',
                theme_color: '#667eea',
                icons: [
                    {
                        src: 'assets/icons/icon-192.png',
                        sizes: '192x192',
                        type: 'image/png',
                    },
                    {
                        src: 'assets/icons/icon-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                    },
                    {
                        src: 'assets/icons/icon-maskable-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable',
                    },
                ],
            },
            injectManifest: {
                injectionPoint: undefined, // Disable injection
            },
            workbox: {
                skipWaiting: true,
                clientsClaim: true,
                cleanupOutdatedCaches: true,
                // Multi-page app (index.html + html/theni*.html): never hijack subpage navigations with index.html
                navigateFallback: null,
                // Match precached HTML pages regardless of ?list=<id> query parameters
                ignoreURLParametersMatching: [/^list$/, /^utm_/, /^fbclid$/],
                // Cache all static assets including images
                globPatterns: ['**/*.{js,css,html,ico,png,svg,json}'],
                // Exclude icons, lazy-loaded audio, and manifest-scoped datasets from initial precache
                globIgnores: [
                    '**/assets/icons/**',
                    '**/assets/audio/**',
                    '**/assets/data/**',
                    '**/_audition/**',
                    '**/audio_audition.html',
                ],
                runtimeCaching: [
                    {
                        urlPattern: ({ url }) => url.pathname.includes('/assets/data/'),
                        handler: 'StaleWhileRevalidate',
                        options: {
                            cacheName: 'tamil-data-cache-v1',
                            expiration: {
                                maxEntries: 50,
                                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 Days
                            },
                        },
                    },
                    {
                        urlPattern: ({ url }) => url.pathname.includes('/images/'),
                        handler: 'StaleWhileRevalidate',
                        options: {
                            cacheName: 'images-cache-v4',
                            expiration: {
                                maxEntries: 1000,
                                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 Days
                            },
                        },
                    },
                    {
                        urlPattern: ({ url }) => url.pathname.endsWith('/assets/audio/ta/manifest.json'),
                        handler: 'NetworkFirst',
                        options: {
                            cacheName: 'tamil-audio-manifest-v1',
                            networkTimeoutSeconds: 3,
                            expiration: {
                                maxEntries: 5,
                                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 Days
                            },
                        },
                    },
                    {
                        urlPattern: ({ url }) =>
                            url.pathname.includes('/assets/audio/') && url.pathname.endsWith('.mp3'),
                        handler: 'CacheFirst',
                        options: {
                            cacheName: 'tamil-audio-cache-v2',
                            expiration: {
                                maxEntries: 2500,
                                maxAgeSeconds: 60 * 60 * 24 * 60, // 60 Days
                            },
                        },
                    },
                ],
            },
            devOptions: {
                enabled: true,
            },
        }),
    ],
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: [],
        exclude: ['node_modules', 'dist', 'test/e2e/**'],
    },
}));
