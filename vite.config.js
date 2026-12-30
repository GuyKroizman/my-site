import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    base: '/',
    build: {
        outDir: 'dist',
        rollupOptions: {
            // Both audio test pages ship unlisted, accessible by direct URL.
            input: {
                main: fileURLToPath(new URL('./index.html', import.meta.url)),
                soundTest: fileURLToPath(new URL('./sound-test.html', import.meta.url)),
                musicTest: fileURLToPath(new URL('./music-test.html', import.meta.url)),
            },
            output: {
                manualChunks: function (id) {
                    // Separate vendor libraries into their own chunks
                    // The soundfont loader is imported dynamically by the music engine.
                    // Keep it out of the eager vendor chunk so it stays a lazy chunk.
                    if (id.includes('node_modules/soundfont-player') ||
                        id.includes('node_modules/audio-loader') ||
                        id.includes('node_modules/sample-player')) {
                        return 'soundfont-player';
                    }
                    // React and React Router
                    if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
                        return 'react-vendor';
                    }
                    // Three.js
                    if (id.includes('three') || id.includes('@types/three')) {
                        return 'three-vendor';
                    }
                    // Phaser
                    if (id.includes('phaser')) {
                        return 'phaser-vendor';
                    }
                    // Pathfinding
                    if (id.includes('pathfinding')) {
                        return 'pathfinding-vendor';
                    }
                    // Node modules (other dependencies)
                    if (id.includes('node_modules')) {
                        return 'vendor';
                    }
                },
            },
        },
        chunkSizeWarningLimit: 1500, // Phaser is a large library (~1.2MB), acceptable for lazy-loaded chunks
    },
});
