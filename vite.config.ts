import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { pobierzInformacjeOWersji } from './skrypty/informacjeOWersji.mjs'
import { okreslTrybFrontendu } from './skrypty/kontrolaTrybuFrontendu.mjs'
import { zasobyOcr } from './skrypty/zasobyOcr.mjs'

const informacjeOWersji = pobierzInformacjeOWersji()

// https://vite.dev/config/
export default defineConfig(({ mode: trybVite, command: polecenie, isPreview: czyPodglad }) => {
  if (polecenie === 'build' && trybVite === 'demonstracyjny') throw new Error('Demonstracja jest dostępna wyłącznie w serwerze deweloperskim: npm run dev:demo.')
  const trybFrontendu = okreslTrybFrontendu(trybVite, loadEnv(trybVite, process.cwd(), 'VITE_'))
  return {
    // Jedna kopia Reacta w trybie deweloperskim: Tiptap (leniwy generator programów) bywa odkrywany dopiero w trakcie pracy,
    // co przebudowuje cache zależności i tworzy drugą kopię Reacta ("Invalid hook call").
    resolve: { dedupe: ['react', 'react-dom'] },
    optimizeDeps: { include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-dev-runtime', '@tiptap/react', '@tiptap/starter-kit', '@tiptap/extension-placeholder', '@tiptap/extension-underline'] },
    server: { watch: { ignored: ['**/src-tauri/target/**', '**/src-tauri/konta/target/**', '**/src-tauri/gen/**', '**/tmp/wv-*/**', '**/.desktop-tools/**', '**/.desktop-icons/**', '**/wydanie-desktop/**', '**/wydanie-android/**', '**/wydanie-web/**', '**/wydanie-publikacja/**'] } },
    define: {
      __INFORMACJE_O_WERSJI__: JSON.stringify(informacjeOWersji),
      'import.meta.env.POMAGIER_SERWER_DEMONSTRACYJNY': JSON.stringify(polecenie === 'serve' && !czyPodglad && trybFrontendu.tryb === 'demonstracyjny'),
    },
    plugins: [react(), zasobyOcr(), {
      name: 'informacje-o-wydaniu',
      transformIndexHtml(html) {
        return html.replace('%NAZWA_PRODUKTU%', informacjeOWersji.nazwaProduktu)
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'wersja.json', source: JSON.stringify(informacjeOWersji, null, 2) })
        this.emitFile({ type: 'asset', fileName: 'tryb-frontendu.json', source: JSON.stringify(trybFrontendu, null, 2) })
      },
    }, {
      name: 'identyfikacja-launchera',
      configureServer(serwer) {
        const identyfikator = createHash('sha256').update(resolve(serwer.config.root).toLowerCase()).digest('hex')
        serwer.middlewares.use('/__ultimate_pomagier_launcher', (_zadanie, odpowiedz) => {
          odpowiedz.setHeader('Content-Type', 'application/json')
          odpowiedz.setHeader('Cache-Control', 'no-store')
          odpowiedz.end(JSON.stringify({ identyfikator }))
        })
      },
    }],
  }
})
