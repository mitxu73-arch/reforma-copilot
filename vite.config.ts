import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type UserConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Decodificadores que necesitan algunos PDF escaneados (JBIG2, JPEG 2000). Se sirven desde la propia app.
for (const c of ['wasm', 'standard_fonts']) cpSync(`node_modules/pdfjs-dist/${c}`, `public/pdfjs/${c}`, { recursive: true });

/** Política de seguridad: solo código propio. connect-src queda abierto porque la dirección de la IA la elige el usuario. */
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", "font-src 'self' data:",
  "connect-src 'self' http: https: blob: data:", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'none'",
].join('; ');

const VERSION = JSON.parse(readFileSync('package.json', 'utf8')).version as string;
const BUSCAR = 'Aplicación para planificar la reforma de una vivienda: plano 2D y vista 3D, electricidad, fontanería, presupuesto, lista de materiales, plan de obra y documentos. Tiene un copiloto con Claude que responde sobre el proyecto y cita sus fuentes. Se usa con barra de secciones y planos interactivos. También: planificador de reformas, home renovation planner.';

/** Junta las licencias de pdf.js y mediabunny en un archivo y quita lo que la versión de Claude no usa. */
function soloLoNecesario() {
  const d = 'dist-claude', l: string[] = [];
  for (const c of ['wasm', 'standard_fonts']) for (const n of readdirSync(`${d}/pdfjs/${c}`)) {
    const f = `${d}/pdfjs/${c}/${n}`;
    if (n.startsWith('LICENSE')) { l.push(`${n}\n\n${readFileSync(f, 'utf8')}`); rmSync(f); } else if (n.startsWith('quickjs')) rmSync(f);
  }
  l.push(`mediabunny (assets/src.js), sin modificar. Código fuente: https://github.com/Vanilagy/mediabunny\n\n${readFileSync('node_modules/mediabunny/LICENSE', 'utf8')}`);
  writeFileSync(`${d}/pdfjs/licencias.txt`, l.join('\n\n----\n\n'));
  for (const n of ['icono-192.png', 'icono-512.png', 'icono-mascara-512.png', 'apple-touch-icon.png']) rmSync(`${d}/${n}`, { force: true });
}

export default defineConfig(({ mode }) => ({
  base: './', define: { __VERSION__: JSON.stringify(VERSION) },
  plugins: [
    react(),
    // Dentro de Claude la política la pone el visor.
    mode === 'claude' ? { name: 'claude', closeBundle: soloLoNecesario, transformIndexHtml: (h: string) => h.replace('</title>', `</title>\n    <meta name="claude:search" content="${BUSCAR}" />`).replace(' Tus datos no salen del dispositivo.', '').replace(/\s*<link rel="(icon|apple-touch-icon)"[^>]*>/g, '') } : { name: 'csp', apply: 'build' as const, transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] },
    VitePWA({
      // En el APK los archivos ya van dentro: el service worker solo serviría copias viejas.
      disable: mode === 'android' || mode === 'claude', registerType: 'prompt', includeAssets: ['icono.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'ReformaCopilot', short_name: 'Reforma', description: 'Tu copiloto de reforma: plano, instalaciones, presupuesto, obra e IA con fuentes.', lang: 'es',
        start_url: './', scope: './', display: 'standalone', background_color: '#f3f5f4', theme_color: '#16404a', categories: ['productivity', 'utilities'],
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-mascara-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,wasm,pfb,ttf}'], maximumFileSizeToCacheInBytes: 6 * 1024 * 1024 },
    }),
  ],
  build: { target: 'es2022', outDir: mode === 'claude' ? 'dist-claude' : 'dist',
    // Dentro de Claude se publican archivo a archivo: menos trozos y nombres estables.
    ...(mode === 'claude' ? { rolldownOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]', codeSplitting: { groups: [{ name: 'comun', minShareCount: 2 }] } } } } : {}), chunkSizeWarningLimit: 1300 },
  test: { include: ['src/**/*.test.ts'] },
}) as UserConfig);
