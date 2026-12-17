import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

/**
 * Schreibt nach dem Build alle erzeugten Dateien in die Precache-Liste des
 * Service Workers (public/sw.js → dist/sw.js) und versioniert den Cache.
 * So funktioniert die App nach dem ersten Öffnen komplett offline.
 */
function precacheManifest(): Plugin {
  let files: string[] = [];
  let outDir = 'dist';
  return {
    name: 'fitquest-precache',
    apply: 'build',
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    generateBundle(_opts, bundle) {
      files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
    },
    closeBundle() {
      const swPath = join(outDir, 'sw.js');
      const list = ['./', './index.html', './manifest.webmanifest', ...files.filter((f) => f !== 'index.html').map((f) => `./${f}`), './icons/icon-192.png', './icons/apple-touch-icon.png'];
      const version = createHash('sha1').update(list.join('|')).digest('hex').slice(0, 10);
      const sw = readFileSync(swPath, 'utf8')
        .replace("const CACHE = 'fitquest-v1';", `const CACHE = 'fitquest-${version}';`)
        .replace(/const SHELL = \[[^\]]*\];/, `const SHELL = ${JSON.stringify([...new Set(list)])};`);
      writeFileSync(swPath, sw);
    },
  };
}

// base './' = relative Pfade → läuft auf GitHub Pages (Unterordner), Netlify, Vercel oder lokal.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), precacheManifest()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
  },
});
