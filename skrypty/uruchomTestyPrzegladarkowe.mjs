import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createServer, preview } from 'vite'

const serwery = []
try {
  async function uruchomSerwer(tryb) {
    const serwer = await createServer({ mode: tryb, server: { host: '127.0.0.1', port: tryb === 'development' ? 47831 : 5173, strictPort: false, open: false }, logLevel: 'error' })
    serwery.push(serwer)
    await serwer.listen()
    const adres = serwer.httpServer.address()
    if (!adres || typeof adres === 'string') throw new Error('Nie można odczytać portu serwera testowego.')
    return `http://127.0.0.1:${adres.port}`
  }
  const adresDemo = await uruchomSerwer('demonstracyjny')
  const adresProdukcyjny = await uruchomSerwer('development')
  // Testy zbudowanego frontendu produkcyjnego (np. wersjaProduktu) wymagają podglądu katalogu dist,
  // zbudowanego wcześniej poleceniem „npm run build”; bez dist zmienna nie jest ustawiana.
  let adresPodgladuProdukcji = ''
  if (existsSync('dist/tryb-frontendu.json') && JSON.parse(readFileSync('dist/tryb-frontendu.json', 'utf8')).tryb === 'produkcyjny') {
    const podglad = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: false, open: false }, logLevel: 'error' })
    serwery.push(podglad)
    const adres = podglad.httpServer.address()
    if (!adres || typeof adres === 'string') throw new Error('Nie można odczytać portu podglądu produkcji.')
    adresPodgladuProdukcji = `http://127.0.0.1:${adres.port}`
  }
  const pliki = process.argv.slice(2)
  const proces = spawn(process.execPath, ['--test', ...(pliki.length ? pliki : ['testy/importMailaSzczegolow.przegladarka.test.mjs', 'testy/ochronaSzczegolow.przegladarka.test.mjs'])], {
    stdio: 'inherit',
    env: { ...process.env, POMAGIER_ADRES: adresDemo, POMAGIER_ADRES_PRODUKCYJNY: adresProdukcyjny, ...(adresPodgladuProdukcji ? { POMAGIER_ADRES_PODGLADU_PRODUKCJI: adresPodgladuProdukcji } : {}) },
  })
  process.exitCode = await new Promise((rozwiaz, odrzuc) => {
    proces.once('error', odrzuc)
    proces.once('exit', (kod) => rozwiaz(kod ?? 1))
  })
} finally {
  await Promise.all(serwery.map((serwer) => serwer.close()))
}
