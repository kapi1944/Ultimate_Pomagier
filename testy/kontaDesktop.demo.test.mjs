import assert from 'node:assert/strict'
import test from 'node:test'
import { execFile } from 'node:child_process'
import { readdir, readFile, writeFile, mkdir, access, copyFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as odczekaj } from 'node:timers/promises'
import { createRequire } from 'node:module'
import { promisify } from 'node:util'
import { createServer } from 'vite'
import { przygotujSrodowiskoWebView2 } from './srodowiskoWebView2.mjs'
const wymagaj = createRequire(import.meta.url)
const { chromium } = wymagaj(process.env.POMAGIER_PLAYWRIGHT || 'playwright')

test('natywne desktop:demo używa wyłącznie demonstracyjnego profilu i odrzuca rzeczywiste uwierzytelnianie', { timeout: 660000, skip: process.platform !== 'win32' }, async (kontekstTestu) => {
  const identyfikator = 'pl.ultimatepomagier.desktop.demo'
  let serwer
  kontekstTestu.after(() => serwer?.close())
  const srodowisko = await przygotujSrodowiskoWebView2(kontekstTestu, identyfikator)
  const katalog = srodowisko.katalog
  const katalogDemo = join(katalog, identyfikator)
  const katalogNormalny = join(katalog, 'pl.ultimatepomagier.desktop')
  await mkdir(katalogNormalny)
  const znacznik = join(katalogNormalny, 'dane-chronione.txt')
  await writeFile(znacznik, 'NIE ZMIENIAJ DANYCH NORMALNEJ APLIKACJI')
  serwer = await createServer({
    mode: 'demonstracyjny',
    cacheDir: join(katalog, 'vite'),
    server: { host: 'localhost', port: 0 },
  })
  await serwer.listen()
  const konfiguracja = JSON.parse(await readFile('src-tauri/tauri.demo.conf.json', 'utf8'))
  konfiguracja.build.devUrl = `http://localhost:${serwer.httpServer.address().port}`
  const katalogKompilacji = resolve('src-tauri/target/demo-testy')
  const lokalneCargo = join(process.env.CARGO_HOME || join(homedir(), '.cargo'), 'bin', 'cargo.exe')
  const cargo = await access(lokalneCargo).then(() => lokalneCargo, () => 'cargo')
  await promisify(execFile)(cargo, [
    'build', '--manifest-path', 'src-tauri/Cargo.toml', '--features', 'demo-desktop', '--target-dir', katalogKompilacji, '--locked',
  ], {
    env: { ...process.env, TAURI_CONFIG: JSON.stringify(konfiguracja) },
    windowsHide: true,
    timeout: 540000,
  })
  const aplikacja = join(katalog, 'demo.exe')
  await copyFile(join(katalogKompilacji, 'debug', 'ultimate-pomagier.exe'), aplikacja)
  const proces = srodowisko.uruchom(aplikacja)
  let polaczenie
  try {
    const koniec = Date.now() + 90000
    let strona
    while (Date.now() < koniec && !strona) {
      if (!proces.pid || proces.exitCode !== null || proces.signalCode !== null) {
        throw new Error(srodowisko.opisz('Nie uruchomiono natywnej demonstracji.'))
      }
      const pliki = await readdir(katalogDemo, { recursive: true })
      for (const plik of pliki.filter((plik) => plik.endsWith('DevToolsActivePort'))) {
        const port = Number((await readFile(join(katalogDemo, plik), 'utf8').catch(() => '')).split('\n')[0])
        if (!port) continue
        try {
          if (!polaczenie?.isConnected()) polaczenie = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 1000 })
          for (const kontekst of polaczenie.contexts()) for (const kandydat of kontekst.pages()) {
            if (await kandydat.getByRole('button', { name: 'Otwórz demonstrację Architekta', exact: true }).isVisible()) strona = kandydat
          }
        } catch { /* WebView2 może jeszcze inicjalizować stronę demonstracji. */ }
      }
      if (!strona) await odczekaj(300)
    }
    assert.ok(strona, srodowisko.opisz('Nie odnaleziono natywnej demonstracji.'))
    await strona.getByRole('button', { name: 'Otwórz demonstrację Architekta', exact: true }).click()
    await strona.getByRole('heading', { name: 'Pulpit', exact: true }).waitFor()
    assert.match(await strona.locator('.naglowek-aplikacji').innerText(), /Demonstracja lokalna/)
    const odmowa = await strona.evaluate(async () => { try { await window.__TAURI_INTERNALS__.invoke('operacja_konta', { operacja: 'sesja', dane: {} }); return false } catch (blad) { return String(blad).includes('demonstracja') } })
    assert.equal(odmowa, true)
    assert.equal(await readFile(znacznik, 'utf8'), 'NIE ZMIENIAJ DANYCH NORMALNEJ APLIKACJI')
    await assert.rejects(access(join(katalogDemo, 'konta', 'konta.sqlite3')), { code: 'ENOENT' })
    await strona.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:window|close', { label: 'main' })).catch(() => undefined)
    for (let proba = 0; proba < 50 && proces.exitCode === null; proba++) await odczekaj(200)
    assert.equal(proces.exitCode, 0, srodowisko.opisz('Demonstracja nie zamknęła się poprawnie.'))
  } finally {
    await polaczenie?.close().catch(() => undefined)
  }
})
