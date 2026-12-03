import assert from 'node:assert/strict'
import test from 'node:test'
import { access, readdir, readFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { setTimeout as odczekaj } from 'node:timers/promises'
import { przygotujSrodowiskoWebView2 } from './srodowiskoWebView2.mjs'
const wymagaj = createRequire(import.meta.url)
const { chromium } = wymagaj(process.env.POMAGIER_PLAYWRIGHT || 'playwright')

test('Windows WebView2: pierwsza konfiguracja offline, profile, trwałość, zmiana hasła i zapamiętana sesja', { timeout: 420000, skip: process.platform !== 'win32' }, async (kontekstTestu) => {
  const srodowisko = await przygotujSrodowiskoWebView2(kontekstTestu)
  const { katalog } = srodowisko
  const nazwaZadania = `Zadanie zapisane offline przed restartem (${basename(srodowisko.katalog)})`
  const polaczenia = new Map()
  let proces
  const plikAplikacji = resolve('src-tauri/target/konta-testy/debug/ultimate-pomagier.exe')
  await access(plikAplikacji).catch((blad) => {
    throw new Error(`Brak testowego Pomagiera (${plikAplikacji}). Uruchom npm run test:konta:desktop.`, { cause: blad })
  })
  function uruchom() {
    proces = srodowisko.uruchom(plikAplikacji)
  }
  async function znajdz(etykieta) {
    const koniec = Date.now() + 90000
    while (Date.now() < koniec) {
      if (!proces.pid || proces.exitCode !== null || proces.signalCode !== null) {
        throw new Error(srodowisko.opisz('Testowy proces Tauri nie otworzył widoku.'))
      }
      const pliki = await readdir(katalog, { recursive: true }).catch((blad) => {
        throw new Error(srodowisko.opisz(`Nie można odczytać danych WebView2: ${blad.message}`), { cause: blad })
      })
      for (const plik of pliki.filter((plik) => plik.endsWith('DevToolsActivePort'))) {
        const port = Number((await readFile(join(katalog, plik), 'utf8').catch(() => '')).split('\n')[0])
        if (!port) continue
        try {
          let polaczenie = polaczenia.get(port)
          if (!polaczenie?.isConnected()) { polaczenie = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 1000 }); polaczenia.set(port, polaczenie) }
          for (const kontekst of polaczenie.contexts()) for (const strona of kontekst.pages()) {
            if (await strona.getByRole('heading', { name: etykieta, exact: true }).isVisible().catch(() => false)) return strona
          }
        } catch { /* Środowisko poprzedniego okna może właśnie kończyć pracę. */ }
      }
      await odczekaj(200)
    }
    throw new Error(srodowisko.opisz(`Nie odnaleziono natywnego widoku: ${etykieta}.`))
  }
  async function zamknij(strona) {
    const przegladarka = strona.context().browser()
    const sesjaCDP = await przegladarka.newBrowserCDPSession()
    const { processInfo: procesyWebView2 } = await sesjaCDP.send('SystemInfo.getProcessInfo')
    await sesjaCDP.detach()
    const pidWebView2 = procesyWebView2.find(({ type }) => type === 'browser')?.id
    assert.ok(pidWebView2, 'Brak identyfikatora procesu WebView2 dla profilu testowego.')
    await strona.evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:window|close', { label: 'obszar' })).catch(() => undefined)
    for (let proba = 0; proba < 50 && proces.exitCode === null; proba++) await odczekaj(200)
    assert.equal(proces.exitCode, 0, srodowisko.opisz('Aplikacja Windows nie zamknęła się poprawnie.'))
    for (let proba = 0; proba < 50; proba++) {
      try {
        process.kill(pidWebView2, 0)
      } catch (blad) {
        if (blad.code === 'ESRCH') return
        throw blad
      }
      await odczekaj(200)
    }
    throw new Error(srodowisko.opisz(`Proces WebView2 (${pidWebView2}) nadal używa profilu.`))
  }
  async function operacja(strona, operacja, dane = {}) { return strona.evaluate(({ operacja, dane }) => window.__TAURI_INTERNALS__.invoke('operacja_konta', { operacja, dane }), { operacja, dane }) }
  const haslo = 'pierwsze-własne-hasło-testowe-123', nowe = 'zmienione-własne-hasło-testowe-456'
  try {
    uruchom()
    let strona = await znajdz('Pierwsza konfiguracja konta lokalnego')
    await strona.evaluate(() => localStorage.setItem('ultimatePomagier.daneMigracyjneTest', 'ORYGINALNE DANE DO PRZENIESIENIA'))
    await strona.reload()
    await strona.getByRole('heading', { name: 'Pierwsza konfiguracja konta lokalnego', exact: true }).waitFor()
    await strona.context().setOffline(true)
    await strona.getByLabel('Imię', { exact: true }).fill('Osoba')
    await strona.getByLabel('Nazwisko', { exact: true }).fill('Lokalna')
    await strona.getByLabel('Login lub adres e-mail').fill('wlasciciel')
    await strona.getByLabel('Nowe hasło', { exact: true }).fill(haslo)
    await strona.getByLabel('Powtórz nowe hasło', { exact: true }).fill(haslo)
    await strona.getByLabel(/Zapamiętaj sesję/).check()
    await strona.getByLabel(/Przenieś istniejące dane tego urządzenia/).check()
    await strona.getByRole('button', { name: 'Utwórz konto lokalne', exact: true }).click()
    strona = await znajdz('Pulpit')
    assert.deepEqual(await strona.evaluate(() => window.__TAURI_INTERNALS__.invoke('informacje_o_platformie')), { system: 'windows', architektura: 'x86_64', sklepMicrosoft: false })
    await access(join(katalog, 'konta', 'konta.sqlite3'))
    assert.equal(await strona.evaluate(() => window.__TAURI_INTERNALS__.invoke('czy_aktualizacje_dostepne')), false)
    assert.equal(await strona.evaluate(() => localStorage.getItem('ultimatePomagier.daneMigracyjneTest')), 'ORYGINALNE DANE DO PRZENIESIENIA')
    await strona.context().setOffline(true)
    await strona.getByRole('button', { name: '+ Dodaj zadanie', exact: true }).click()
    await strona.getByLabel('Nazwa zadania', { exact: true }).fill(nazwaZadania)
    await strona.locator('#pulpit-rodzaj-terminu-zadania').selectOption('BRAK_GODZINY')
    await strona.getByRole('button', { name: 'Zapisz', exact: true }).click()
    await strona.getByText(nazwaZadania, { exact: true }).first().waitFor()
    await strona.evaluate(() => { localStorage.setItem('ultimatePomagier.testTrwalosci', JSON.stringify({ dokument: 'DANE WŁAŚCICIELA', ustawienie: 73 })) })
    await zamknij(strona)
    uruchom()
    strona = await znajdz('Pulpit')
    assert.equal(await strona.evaluate(() => JSON.parse(localStorage.getItem('ultimatePomagier.testTrwalosci'))?.ustawienie), 73, 'Brak danych zapisanych w profilu przed restartem.')
    await strona.getByText(nazwaZadania, { exact: true }).waitFor()
    assert.equal(await strona.evaluate(() => window.__TAURI_INTERNALS__.metadata.currentWindow.label), 'obszar')
    await strona.getByRole('button', { name: 'Profil', exact: true }).click()
    await strona.getByRole('button', { name: 'Zmień własne hasło', exact: true }).click()
    await strona.getByLabel('Dotychczasowe hasło', { exact: true }).fill(haslo)
    await strona.getByLabel('Nowe hasło', { exact: true }).fill(nowe)
    await strona.getByLabel('Powtórz nowe hasło', { exact: true }).fill(nowe)
    await strona.getByRole('button', { name: 'Zapisz nowe hasło', exact: true }).click()
    await strona.getByRole('status').filter({ hasText: 'Hasło zostało zmienione.' }).waitFor()
    await operacja(strona, 'utworz-konto', { profil: { zwrot: '', tytulNaukowy: '', imie: 'Druga', nazwisko: 'Osoba', pseudonim: 'Druga', login: 'druga', emaile: ['druga@example.test'], telefony: [], rola: 'PRACOWNIK', organizacja: 'SEMPER', odznaki: [], status: 'AKTYWNY', kolorProfilu: '#334155', aliasyHistoryczne: [] } })
    const katalogKont = await operacja(strona, 'katalog')
    const druga = katalogKont.find((konto) => konto.login === 'druga')
    const wyniki = await operacja(strona, 'resetuj', { identyfikatory: [druga.id] })
    const kod = wyniki[0].kod
    await strona.getByRole('button', { name: 'Wyloguj', exact: true }).click()
    strona = await znajdz('Logowanie lokalne')
    assert.equal(await strona.evaluate(() => localStorage.getItem('ultimatePomagier.testTrwalosci')), null)
    await strona.getByLabel('Login lub adres e-mail').fill('druga')
    await strona.getByRole('button', { name: 'Dokończ resetowanie hasła', exact: true }).click()
    await strona.getByLabel('Kod jednorazowy', { exact: true }).fill(kod)
    await strona.getByRole('button', { name: 'Zweryfikuj kod', exact: true }).click()
    await strona.getByLabel('Nowe hasło', { exact: true }).fill(haslo)
    await strona.getByLabel('Powtórz nowe hasło', { exact: true }).fill(haslo)
    await strona.getByRole('button', { name: 'Ustaw hasło i zaloguj', exact: true }).click()
    strona = await znajdz('Pulpit')
    assert.equal(await strona.evaluate(() => localStorage.getItem('ultimatePomagier.testTrwalosci')), null)
    await strona.evaluate(() => localStorage.setItem('ultimatePomagier.testTrwalosci', 'DANE DRUGIEJ OSOBY'))
    await strona.getByRole('button', { name: 'Wyloguj', exact: true }).click()
    strona = await znajdz('Logowanie lokalne')
    await strona.getByLabel('Login lub adres e-mail').fill('wlasciciel')
    await strona.getByLabel('Hasło', { exact: true }).fill(haslo)
    await strona.getByRole('button', { name: 'Zaloguj', exact: true }).click()
    await strona.getByRole('alert').waitFor()
    await strona.getByLabel('Hasło', { exact: true }).fill(nowe)
    await strona.getByRole('button', { name: 'Zaloguj', exact: true }).click()
    strona = await znajdz('Pulpit')
    assert.equal(await strona.evaluate(() => JSON.parse(localStorage.getItem('ultimatePomagier.testTrwalosci')).ustawienie), 73)
    await zamknij(strona)
  } finally {
    for (const polaczenie of polaczenia.values()) await polaczenie.close().catch(() => undefined)
  }
})
